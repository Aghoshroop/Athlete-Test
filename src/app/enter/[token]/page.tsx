'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  ALL_COMPETITION_GROUPS,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
} from '@/types/athlete';
import {
  TrialAthleteEntry,
  TrialCustomEvent,
  TrialMeet,
  TrialPerformanceEntry,
  TrialPerformanceStatus,
} from '@/types/trials';
import {
  buildTrialEventCatalog,
  expandSelectedEventIds,
  formatDobDisplay,
  formatTrialMark,
  getTrialEventDisplayName,
  isTrialEventAllowedForCategory,
  parseTrialMarkInput,
} from '@/lib/scoring/trial-ranking';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';

interface DelegateWorkspaceResponse {
  success: boolean;
  message?: string;
  coachName?: string;
  link?: {
    label: string;
    canEnroll: boolean;
    meetId?: string;
    entriesCount: number;
    lastUsedAt?: string;
  };
  trials?: {
    meets: TrialMeet[];
    athletes: TrialAthleteEntry[];
    performances: TrialPerformanceEntry[];
    customEvents: TrialCustomEvent[];
    athleteOrderByCategory: Record<string, string[]>;
    activeMeetId?: string;
  };
}

function focusNextDelegateScoreInput(currentEl: HTMLInputElement) {
  const inputs = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[data-score-input="true"]')
  ).filter((el) => !el.disabled && el.offsetParent !== null);
  const idx = inputs.indexOf(currentEl);
  if (idx >= 0 && idx + 1 < inputs.length) {
    const next = inputs[idx + 1];
    next.focus();
    next.select?.();
  }
}

export default function DelegateEntryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <div className="flex items-center gap-3 text-sm font-semibold text-slate-300">
            <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
            Opening Data-Entry Workspace...
          </div>
        </div>
      }
    >
      <DelegateEntryContent />
    </Suspense>
  );
}

function DelegateEntryContent() {
  const params = useParams<{ token: string }>();
  const token = (params?.token || '').toString();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [coachName, setCoachName] = useState('Coach');
  const [linkLabel, setLinkLabel] = useState('');
  const [canEnroll, setCanEnroll] = useState(true);
  const [meets, setMeets] = useState<TrialMeet[]>([]);
  const [athletes, setAthletes] = useState<TrialAthleteEntry[]>([]);
  const [performances, setPerformances] = useState<TrialPerformanceEntry[]>([]);
  const [customEvents, setCustomEvents] = useState<TrialCustomEvent[]>([]);
  const [selectedMeetId, setSelectedMeetId] = useState('');

  const [tab, setTab] = useState<'scores' | 'enroll'>('scores');
  const [selectedCategory, setSelectedCategory] = useState<CompetitionGroupCategory>(
    'sub_junior_boys_u14'
  );
  const [selectedEventId, setSelectedEventId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Draft mark state per athlete id
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [draftAttempts, setDraftAttempts] = useState<Record<string, string[]>>({});
  const [draftTiming, setDraftTiming] = useState<Record<string, 'FAT' | 'hand'>>({});
  const [draftStatus, setDraftStatus] = useState<Record<string, TrialPerformanceStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedFlashId, setSavedFlashId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Enroll form state
  const [enrollName, setEnrollName] = useState('');
  const [enrollDob, setEnrollDob] = useState('');
  const [enrollClub, setEnrollClub] = useState('');
  const [enrollCategory, setEnrollCategory] = useState<CompetitionGroupCategory>(
    'sub_junior_boys_u14'
  );
  const [enrollEventIds, setEnrollEventIds] = useState<string[]>([]);
  const [enrolling, setEnrolling] = useState(false);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3200);
  };

  const loadWorkspace = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/delegate/entry?token=${encodeURIComponent(token)}&_ts=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data: DelegateWorkspaceResponse = await res.json();
      if (!res.ok || !data.success || !data.trials) {
        setError(data.message || 'This data-entry link is invalid or has been revoked.');
        return;
      }

      setCoachName(data.coachName || 'Coach');
      setLinkLabel(data.link?.label || 'Assistant');
      setCanEnroll(data.link?.canEnroll !== false);
      setMeets(data.trials.meets || []);
      setAthletes(data.trials.athletes || []);
      setPerformances(data.trials.performances || []);
      setCustomEvents(data.trials.customEvents || []);

      const nextMeetId =
        data.trials.activeMeetId || data.trials.meets?.[0]?.id || '';
      setSelectedMeetId((prev) => prev || nextMeetId);

      // Default category to first category that actually has athletes
      if (data.trials.athletes.length > 0) {
        const firstCat = data.trials.athletes[0].competitionCategory;
        setSelectedCategory((prev) => {
          const hasPrev = data.trials?.athletes.some((a) => a.competitionCategory === prev);
          return hasPrev ? prev : firstCat;
        });
      }
    } catch {
      setError('Network error loading data-entry workspace.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const eventCatalog = useMemo(
    () => buildTrialEventCatalog(customEvents),
    [customEvents]
  );

  const allowedEvents = useMemo(
    () =>
      eventCatalog.filter((e) =>
        isTrialEventAllowedForCategory(e, selectedCategory)
      ),
    [eventCatalog, selectedCategory]
  );

  const enrollAllowedEvents = useMemo(
    () =>
      eventCatalog.filter((e) =>
        isTrialEventAllowedForCategory(e, enrollCategory)
      ),
    [eventCatalog, enrollCategory]
  );

  useEffect(() => {
    if (allowedEvents.length === 0) return;
    setSelectedEventId((prev) =>
      allowedEvents.some((e) => e.id === prev) ? prev : allowedEvents[0].id
    );
  }, [allowedEvents]);

  const activeEvent = useMemo(
    () => allowedEvents.find((e) => e.id === selectedEventId) || allowedEvents[0],
    [allowedEvents, selectedEventId]
  );

  const isFieldEvent = activeEvent?.measurementDirection === 'higher_is_better';
  const isTrackEvent = activeEvent?.unit === 'seconds';

  const activeAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return athletes.filter((a) => {
      if (selectedMeetId && a.meetId !== selectedMeetId) return false;
      if (a.competitionCategory !== selectedCategory) return false;
      if (q) {
        const nameMatch = a.fullName.toLowerCase().includes(q);
        const dobMatch = formatDobDisplay(a.dateOfBirth).toLowerCase().includes(q);
        if (!nameMatch && !dobMatch) return false;
      }
      return true;
    });
  }, [athletes, selectedMeetId, selectedCategory, searchQuery]);

  const perfByAthleteId = useMemo(() => {
    const map = new Map<string, TrialPerformanceEntry>();
    if (!activeEvent) return map;
    for (const p of performances) {
      if (p.eventId !== activeEvent.id) continue;
      if (selectedMeetId && p.meetId !== selectedMeetId) continue;
      map.set(p.trialAthleteId, p);
    }
    return map;
  }, [performances, activeEvent, selectedMeetId]);

  const getDraftKey = (athleteId: string) =>
    `${selectedMeetId}|${selectedEventId}|${athleteId}`;

  const handleSaveAthlete = async (ath: TrialAthleteEntry) => {
    if (!activeEvent) return;
    const key = getDraftKey(ath.id);
    const existing = perfByAthleteId.get(ath.id);
    const status: TrialPerformanceStatus =
      draftStatus[key] || existing?.status || 'OK';
    const timingMethod: 'FAT' | 'hand' =
      draftTiming[key] || (existing?.timingMethod === 'hand' ? 'hand' : 'FAT');

    let rawMark: number | null = null;
    let attemptsPayload: Array<number | null> | undefined;

    if (isFieldEvent) {
      const existingAtts =
        existing?.attempts && existing.attempts.length > 0
          ? existing.attempts.map((v) => (v !== null && v !== undefined ? String(v) : ''))
          : [''];
      const rawAtts = draftAttempts[key] ?? existingAtts;
      const parsedAtts: Array<number | null> = rawAtts.map((str) => {
        const trimmed = (str || '').trim();
        if (!trimmed) return null;
        const parsed = parseTrialMarkInput(trimmed, activeEvent.unit);
        return parsed !== undefined && parsed >= 0 ? parsed : null;
      });
      attemptsPayload = parsedAtts;
      const valid = parsedAtts.filter((v): v is number => v !== null);
      rawMark = valid.length > 0 ? Math.max(...valid) : null;
    } else {
      const str =
        draftMarks[key] !== undefined
          ? draftMarks[key]
          : existing?.rawMark !== undefined
            ? String(existing.rawMark)
            : '';
      const trimmed = str.trim();
      if (trimmed) {
        const parsed = parseTrialMarkInput(trimmed, activeEvent.unit);
        if (parsed === undefined) {
          showToast('err', `Invalid mark "${trimmed}" for ${ath.fullName}.`);
          return;
        }
        rawMark = parsed;
      }
    }

    setSavingId(ath.id);
    try {
      const res = await fetch('/api/delegate/entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          action: 'save_mark',
          meetId: ath.meetId,
          trialAthleteId: ath.id,
          eventId: activeEvent.id,
          competitionCategory: ath.competitionCategory,
          rawMark,
          attempts: attemptsPayload,
          timingMethod,
          status,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.entry) {
        showToast('err', data.message || 'Failed to save mark.');
        return;
      }

      setPerformances((prev) => {
        const idx = prev.findIndex((p) => p.id === data.entry.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = data.entry;
          return next;
        }
        return [...prev, data.entry];
      });
      setAthletes((prev) =>
        prev.map((a) =>
          a.id === ath.id && !a.selectedEventIds.includes(activeEvent.id)
            ? { ...a, selectedEventIds: [...a.selectedEventIds, activeEvent.id] }
            : a
        )
      );
      setSavedFlashId(ath.id);
      setTimeout(() => setSavedFlashId((curr) => (curr === ath.id ? null : curr)), 1800);
      showToast('ok', `Saved under ${coachName}: ${ath.fullName}`);
    } catch {
      showToast('err', 'Network error saving mark.');
    } finally {
      setSavingId(null);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollName.trim()) {
      showToast('err', 'Please enter athlete full name.');
      return;
    }

    setEnrolling(true);
    try {
      const res = await fetch('/api/delegate/entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          action: 'enroll_athlete',
          meetId: selectedMeetId || undefined,
          fullName: enrollName.trim(),
          dateOfBirth: enrollDob.trim() || undefined,
          clubOrSquad: enrollClub.trim() || undefined,
          competitionCategory: enrollCategory,
          selectedEventIds: enrollEventIds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.athlete) {
        showToast('err', data.message || 'Failed to enroll athlete.');
        return;
      }

      setAthletes((prev) => [...prev, data.athlete]);
      setEnrollName('');
      setEnrollDob('');
      setEnrollClub('');
      setEnrollEventIds([]);
      setSelectedCategory(data.athlete.competitionCategory);
      showToast('ok', `Enrolled ${data.athlete.fullName} under ${coachName}!`);
    } catch {
      showToast('err', 'Network error enrolling athlete.');
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-300">
          <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
          Opening Data-Entry Workspace...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-rose-500/40 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-black text-white">Access Unavailable</h1>
          <p className="text-sm text-slate-300">{error}</p>
          <p className="text-xs text-slate-500">
            Ask your coach to send you a fresh active link.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24">
      {/* Clean Dedicated Header (No Login, No App Nav, Entry Only) */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-6 py-3 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shrink-0">
                Field Entry
              </span>
              <h1 className="text-sm sm:text-base font-black truncate">
                {coachName}
              </h1>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {linkLabel} • No login needed • Saves directly to coach account
            </p>
          </div>
          <button
            type="button"
            onClick={loadWorkspace}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 cursor-pointer"
            title="Refresh data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full shadow-xl text-xs font-bold flex items-center gap-2 bg-slate-900 text-white border border-slate-700">
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400" />
          )}
          {toast.text}
        </div>
      )}

      <main className="max-w-3xl mx-auto p-3 sm:p-5 space-y-4">
        {/* Meet selector (if multiple meets exist) */}
        {meets.length > 1 && (
          <select
            value={selectedMeetId}
            onChange={(e) => setSelectedMeetId(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900"
          >
            {meets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.date ? `(${m.date})` : ''}
              </option>
            ))}
          </select>
        )}

        {/* SCORES TAB */}
        {tab === 'scores' && (
          <div className="space-y-3">
            {/* Category + Event pickers */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Age Group / Category
                  </label>
                  <select
                    value={selectedCategory}
                    onChange={(e) =>
                      setSelectedCategory(e.target.value as CompetitionGroupCategory)
                    }
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900"
                  >
                    {ALL_COMPETITION_GROUPS.map((cat) => (
                      <option key={cat} value={cat}>
                        {COMPETITION_GROUPS_INFO[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Event
                  </label>
                  <select
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900"
                  >
                    {allowedEvents.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {getTrialEventDisplayName(evt)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search athlete name or DOB..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Athlete Score Cards */}
            {activeAthletes.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-2">
                <p className="font-bold text-slate-700 text-sm">
                  No athletes found in {COMPETITION_GROUPS_INFO[selectedCategory].label}.
                </p>
                {canEnroll && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnrollCategory(selectedCategory);
                      setTab('enroll');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Enroll Athlete Now
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeAthletes.map((ath) => {
                  const key = getDraftKey(ath.id);
                  const existing = perfByAthleteId.get(ath.id);
                  const currentStatus = draftStatus[key] || existing?.status || 'OK';
                  const currentTiming =
                    draftTiming[key] || (existing?.timingMethod === 'hand' ? 'hand' : 'FAT');
                  const currentMark =
                    draftMarks[key] !== undefined
                      ? draftMarks[key]
                      : existing?.rawMark !== undefined
                        ? String(existing.rawMark)
                        : '';
                  const currentAtts =
                    draftAttempts[key] ??
                    (existing?.attempts && existing.attempts.length > 0
                      ? existing.attempts.map((v) => (v !== null && v !== undefined ? String(v) : ''))
                      : ['']);
                  const isSaved = savedFlashId === ath.id;
                  const isSaving = savingId === ath.id;

                  return (
                    <div
                      key={ath.id}
                      className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-black text-base text-slate-900 truncate">
                            {ath.fullName}
                          </div>
                          {ath.dateOfBirth && (
                            <div className="text-xs font-mono font-semibold text-amber-600">
                              DOB: {formatDobDisplay(ath.dateOfBirth)}
                            </div>
                          )}
                        </div>
                        {existing?.rawMark !== undefined && activeEvent && (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs font-black shrink-0">
                            Best: {formatTrialMark(existing.rawMark, activeEvent.unit)}
                          </span>
                        )}
                      </div>

                      {isFieldEvent ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-3 gap-2">
                            {currentAtts.map((val, idx) => (
                              <div key={idx} className="relative">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  data-score-input="true"
                                  enterKeyHint="next"
                                  value={val}
                                  placeholder={`Att ${idx + 1}`}
                                  onChange={(e) => {
                                    const next = [...currentAtts];
                                    next[idx] = e.target.value;
                                    setDraftAttempts((prev) => ({ ...prev, [key]: next }));
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const el = e.currentTarget;
                                      handleSaveAthlete(ath);
                                      requestAnimationFrame(() => focusNextDelegateScoreInput(el));
                                    }
                                  }}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2.5 text-sm font-mono font-bold text-slate-900 pr-7"
                                />
                                {currentAtts.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = currentAtts.filter((_, i) => i !== idx);
                                      setDraftAttempts((prev) => ({ ...prev, [key]: next }));
                                    }}
                                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-0.5 cursor-pointer"
                                    aria-label="Remove attempt"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                          {currentAtts.length < 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftAttempts((prev) => ({
                                  ...prev,
                                  [key]: [...currentAtts, ''],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Attempt
                            </button>
                          )}
                        </div>
                      ) : (
                        <input
                          type="text"
                          inputMode="decimal"
                          data-score-input="true"
                          enterKeyHint="next"
                          value={currentMark}
                          placeholder={
                            isTrackEvent ? 'Time (e.g. 8.33 or 1:52.26)' : 'Mark'
                          }
                          onChange={(e) =>
                            setDraftMarks((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const el = e.currentTarget;
                              handleSaveAthlete(ath);
                              requestAnimationFrame(() => focusNextDelegateScoreInput(el));
                            }
                          }}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-3 text-base font-mono font-bold text-slate-900"
                        />
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {isTrackEvent && (
                          <select
                            value={currentTiming}
                            onChange={(e) =>
                              setDraftTiming((prev) => ({
                                ...prev,
                                [key]: e.target.value as 'FAT' | 'hand',
                              }))
                            }
                            className="flex-1 min-w-[110px] bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800"
                          >
                            <option value="FAT">FAT (Auto)</option>
                            <option value="hand">Hand Timing</option>
                          </select>
                        )}
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [key]: e.target.value as TrialPerformanceStatus,
                            }))
                          }
                          className="flex-1 min-w-[105px] bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800"
                        >
                          <option value="OK">OK (Legal)</option>
                          <option value="NM">NM / Foul</option>
                          <option value="DNS">DNS</option>
                          <option value="DNF">DNF</option>
                          <option value="DQ">DQ</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleSaveAthlete(ath)}
                          disabled={isSaving}
                          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0 ${
                            isSaved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          } disabled:opacity-50`}
                        >
                          {isSaving ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          {isSaved ? 'Saved' : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ENROLL TAB */}
        {tab === 'enroll' && canEnroll && (
          <form
            onSubmit={handleEnroll}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4"
          >
            <div>
              <h2 className="text-base font-black text-slate-900">
                Enroll New Athlete
              </h2>
              <p className="text-xs text-slate-500">
                Saves directly into {coachName}&apos;s roster.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Athlete Full Name *
              </label>
              <input
                type="text"
                required
                value={enrollName}
                onChange={(e) => setEnrollName(e.target.value)}
                placeholder="e.g. Aarav Das"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Age Group / Category *
                </label>
                <select
                  value={enrollCategory}
                  onChange={(e) =>
                    setEnrollCategory(e.target.value as CompetitionGroupCategory)
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold"
                >
                  {ALL_COMPETITION_GROUPS.map((cat) => (
                    <option key={cat} value={cat}>
                      {COMPETITION_GROUPS_INFO[cat].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  DOB (DD/MM/YYYY or pick)
                </label>
                <input
                  type="date"
                  value={enrollDob}
                  onChange={(e) => setEnrollDob(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Club / School / Squad (optional)
              </label>
              <input
                type="text"
                value={enrollClub}
                onChange={(e) => setEnrollClub(e.target.value)}
                placeholder="e.g. City Athletics Club"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Events (optional — can also be entered later)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                {enrollAllowedEvents.map((evt) => {
                  const selected = enrollEventIds.includes(evt.id);
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() =>
                        setEnrollEventIds((prev) =>
                          prev.includes(evt.id)
                            ? prev.filter((id) => id !== evt.id)
                            : expandSelectedEventIds([...prev, evt.id], enrollCategory)
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {getTrialEventDisplayName(evt)}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={enrolling}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {enrolling ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              Enroll Athlete Under {coachName}
            </button>
          </form>
        )}
      </main>

      {/* Bottom Sticky Tab Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-3 py-2 shadow-lg">
        <div className="max-w-3xl mx-auto grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('scores')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-black cursor-pointer ${
              tab === 'scores'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Enter Scores ({activeAthletes.length})
          </button>
          {canEnroll ? (
            <button
              type="button"
              onClick={() => setTab('enroll')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-black cursor-pointer ${
                tab === 'enroll'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Enroll Athlete
            </button>
          ) : (
            <div className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-400">
              <Lock className="w-3.5 h-3.5" />
              Enroll Disabled
            </div>
          )}
        </div>
      </nav>
    </div>
  );
}
