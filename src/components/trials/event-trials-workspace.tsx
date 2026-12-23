'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AgeDivision,
  AthleteProfile,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
  getCategoryForDivisionAndSex,
  resolveAthleteCompetitionCategory,
  SexGroup,
} from '@/types/athlete';
import {
  AthleteMultiEventSummarySheet,
  RankedTrialRow,
  RankedTrialSheet,
  TrialAthleteEntry,
  TrialCustomEvent,
  TrialMeet,
  TrialPerformanceEntry,
  TrialPerformanceStatus,
  U14TriathlonComparisonSheet,
} from '@/types/trials';
import { db } from '@/lib/storage/local-storage-db';
import {
  BOYS_MEN_GROUP_ORDER,
  buildAthleteMultiEventSummaries,
  buildGroupWiseEventSheets,
  buildTrialEventCatalog,
  buildU14TriathlonComparisonSheets,
  deriveBestFromEntry,
  expandSelectedEventIds,
  exportAllTrialSheetsToCsv,
  exportAthleteMultiEventSummaryToCsv,
  exportCombinedStandingsToCsv,
  exportTrialSheetToCsv,
  exportU14TriathlonComparisonToCsv,
  formatDobDisplay,
  formatTrialMark,
  getTrialEventDisplayName,
  GIRLS_WOMEN_GROUP_ORDER,
  importTrialsFromCsv,
  isTrialEventAllowedForCategory,
  parseTrialMarkInput,
  resolveDisplayClub,
  TrialCatalogEvent,
} from '@/lib/scoring/trial-ranking';
import { evaluateCategoryPerformance, TimingMethod } from '@/lib/scoring/wa-points';
import { TrialResultSheetCard } from './trial-result-sheet-card';
import { TrialAthleteSummaryCard } from './trial-athlete-summary-card';
import { TrialCombinedStandingsCard } from './trial-combined-standings-card';
import { TrialU14TriathlonCard } from './trial-u14-triathlon-card';
import { DelegateAccessModal } from './delegate-access-modal';
import {
  ArrowUpDown,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  GripVertical,
  ListOrdered,
  MapPin,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

export interface EventTrialsWorkspaceProps {
  existingAthletes: AthleteProfile[];
  clubName?: string;
  theme?: 'bright' | 'light' | 'dark';
  onOpenPrintModal: (
    meet: TrialMeet,
    sheets: RankedTrialSheet[],
    initialSheetKey?: string | null
  ) => void;
}

const AGE_DIVISIONS: Array<{ id: AgeDivision; label: string; short: string; rule: string }> = [
  { id: 'senior', label: 'Senior (20+)', short: 'Senior', rule: '20+ yrs' },
  { id: 'u20', label: 'Junior U20', short: 'U20', rule: '18–19 yrs' },
  { id: 'u18', label: 'Youth U18', short: 'U18', rule: '16–17 yrs' },
  { id: 'u16', label: 'Sub-Junior U16', short: 'U16', rule: '14–15 yrs' },
  { id: 'u14', label: 'Sub-Junior U14', short: 'U14', rule: '< 14 yrs' },
];

type EventCategoryFilter =
  | 'all'
  | 'sprints_hurdles'
  | 'distance'
  | 'jumps'
  | 'throws'
  | 'u14_combined'
  | 'custom';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function focusNextAthleteScoreInput(currentEl: HTMLInputElement) {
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

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeCsvDob(raw: string): string | undefined {
  const cleaned = raw.trim();
  if (!cleaned) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;
  const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }
  return cleaned;
}

interface ParsedCsvAthleteRow {
  fullName: string;
  dateOfBirth?: string;
  clubOrSquad?: string;
  eventTokens: string[];
}

function parseTrialRosterCsv(text: string): { rows: ParsedCsvAthleteRow[]; skippedCount: number } {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rawLines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return { rows: [], skippedCount: 0 };
  }

  const firstCells = splitCsvLine(rawLines[0]);
  const lowerHeaders = firstCells.map((c) => c.toLowerCase().replace(/\s+/g, ' ').trim());

  const isHeaderRow = lowerHeaders.some((h) =>
    /^(athlete\s*name|full\s*name|name|athlete|player\s*name|student\s*name|dob|date\s*of\s*birth|birth\s*date|birthdate|club|squad|club\s*\/\s*squad|school|academy|team|event|events)$/.test(
      h
    )
  );

  let nameIdx = 0;
  let dobIdx = -1;
  let clubIdx = -1;
  let eventsIdx = -1;
  let startRow = 0;

  if (isHeaderRow) {
    startRow = 1;
    const foundNameIdx = lowerHeaders.findIndex((h) =>
      /^(athlete\s*name|full\s*name|name|athlete|player(\s*name)?|student(\s*name)?)$/.test(h)
    );
    nameIdx = foundNameIdx >= 0 ? foundNameIdx : 0;
    dobIdx = lowerHeaders.findIndex((h) => /^(dob|date\s*of\s*birth|birth\s*date|birthdate)$/.test(h));
    clubIdx = lowerHeaders.findIndex((h) =>
      /^(club|squad|club\s*\/\s*squad|school|academy|team|unit)$/.test(h)
    );
    eventsIdx = lowerHeaders.findIndex((h) => /^(event|events|trial\s*events)$/.test(h));
  }

  const rows: ParsedCsvAthleteRow[] = [];
  let skippedCount = 0;

  for (let i = startRow; i < rawLines.length; i++) {
    const cells = splitCsvLine(rawLines[i]);
    const fullName = (cells[nameIdx] || '').trim();
    if (!fullName) {
      skippedCount++;
      continue;
    }
    const rawDob = dobIdx >= 0 ? cells[dobIdx] || '' : '';
    const rawClub = clubIdx >= 0 ? (cells[clubIdx] || '').trim() : '';
    const rawEvents = eventsIdx >= 0 ? cells[eventsIdx] || '' : '';
    const eventTokens = rawEvents
      ? rawEvents
          .split(/[;|]+/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    rows.push({
      fullName,
      dateOfBirth: rawDob ? normalizeCsvDob(rawDob) : undefined,
      clubOrSquad: rawClub || undefined,
      eventTokens,
    });
  }

  return { rows, skippedCount };
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function matchesEventCategoryFilter(
  evt: TrialCatalogEvent,
  filter: EventCategoryFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'custom') return Boolean(evt.isCustom);
  if (filter === 'sprints_hurdles') {
    return evt.eventGroup === 'sprints' || evt.eventGroup === 'hurdles';
  }
  if (filter === 'distance') {
    return (
      evt.eventGroup === 'middle_distance' ||
      evt.eventGroup === 'long_distance' ||
      evt.eventGroup === 'race_walk'
    );
  }
  if (filter === 'jumps') return evt.category === 'jumps';
  if (filter === 'throws') return evt.category === 'throws';
  if (filter === 'u14_combined') {
    return (
      evt.category === 'combined' ||
      evt.id === 'evt-long-jump-5m' ||
      evt.id === 'evt-kids-javelin-u14' ||
      evt.id === 'evt-kids-javelin-5m' ||
      evt.id === 'evt-kids-javelin-10m' ||
      evt.id === 'evt-back-throw-1kg' ||
      evt.id === 'evt-60m' ||
      evt.id === 'evt-600m-trial'
    );
  }
  return true;
}

interface RosterGroupBucket {
  category: CompetitionGroupCategory;
  meta: (typeof COMPETITION_GROUPS_INFO)[CompetitionGroupCategory];
  athletes: TrialAthleteEntry[];
}

interface RosterSectionCardProps {
  sectionTitle: string;
  sex: SexGroup;
  groups: RosterGroupBucket[];
  emptyMessage: string;
  isLight: boolean;
  cardCls: string;
  mutedTextCls: string;
  eventById: Map<string, TrialCatalogEvent>;
  meetPerformances: TrialPerformanceEntry[];
  onJumpToScoreSheet: (category: CompetitionGroupCategory, eventId: string) => void;
  onEditAthlete: (ath: TrialAthleteEntry) => void;
  onDeleteAthlete: (athId: string) => void;
  selectedIds: Set<string>;
  onToggleSelectAthlete: (athId: string) => void;
}

function RosterSectionCard({
  sectionTitle,
  sex,
  groups,
  emptyMessage,
  isLight,
  cardCls,
  mutedTextCls,
  eventById,
  meetPerformances,
  onJumpToScoreSheet,
  onEditAthlete,
  onDeleteAthlete,
  selectedIds,
  onToggleSelectAthlete,
}: RosterSectionCardProps) {
  const isFemale = sex === 'female';
  const totalCount = groups.reduce((sum, g) => sum + g.athletes.length, 0);

  return (
    <div className={`rounded-2xl overflow-hidden ${cardCls}`}>
      <div
        className={`${isFemale
          ? 'bg-rose-950/85 border-b border-rose-800/60'
          : 'bg-indigo-950/85 border-b border-indigo-800/60'
          } px-4 py-3 flex items-center justify-between`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${isFemale ? 'bg-rose-400' : 'bg-indigo-400'}`}
          />
          <h4
            className={`font-black text-xs sm:text-sm uppercase tracking-wider ${isFemale ? 'text-rose-100' : 'text-indigo-100'
              }`}
          >
            {sectionTitle}
          </h4>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${isFemale
            ? 'bg-rose-500/25 border-rose-400/30 text-rose-200'
            : 'bg-indigo-500/25 border-indigo-400/30 text-indigo-200'
            }`}
        >
          {totalCount} Athlete(s)
        </span>
      </div>

      {groups.length === 0 ? (
        <div className={`p-5 text-xs text-center ${mutedTextCls}`}>{emptyMessage}</div>
      ) : (
        <div className="divide-y divide-slate-800/60">
          {groups.map((group) => (
            <div key={group.category} className="p-3 sm:p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-black uppercase tracking-wider ${isFemale
                    ? isLight
                      ? 'text-rose-700'
                      : 'text-rose-300'
                    : isLight
                      ? 'text-indigo-700'
                      : 'text-indigo-300'
                    }`}
                >
                  {group.meta.label} ({group.athletes.length})
                </span>
                <span className={`text-[10px] ${mutedTextCls}`}>{group.meta.ageRule}</span>
              </div>

              <div className="space-y-2">
                {group.athletes.map((ath) => {
                  const isChecked = selectedIds.has(ath.id);
                  return (
                  <div
                    key={ath.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                      isChecked
                        ? isLight
                          ? 'bg-amber-50 border-amber-400'
                          : 'bg-amber-500/10 border-amber-500/50'
                        : isLight
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => onToggleSelectAthlete(ath.id)}
                            aria-label={`Select ${ath.fullName}`}
                            className="w-4 h-4 rounded accent-amber-400 cursor-pointer shrink-0"
                          />
                          {ath.dateOfBirth?.trim() && (
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-xs font-black ${isFemale
                                ? isLight
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-rose-500/20 text-rose-300'
                                : isLight
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-indigo-500/20 text-indigo-300'
                                }`}
                            >
                              DOB: {formatDobDisplay(ath.dateOfBirth)}
                            </span>
                          )}
                          <span className="font-bold text-sm sm:text-sm truncate">
                            {ath.fullName}
                          </span>
                          {resolveDisplayClub(ath.clubOrSquad) && (
                            <span className={`text-[11px] truncate ${mutedTextCls}`}>
                              ({resolveDisplayClub(ath.clubOrSquad)})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {ath.selectedEventIds.length === 0 ? (
                          <span className={`text-[11px] italic ${mutedTextCls}`}>
                            No events assigned yet — select athlete above or add in Trials
                          </span>
                        ) : (
                          ath.selectedEventIds.map((evtId) => {
                          const evt = eventById.get(evtId);
                          if (!evt) return null;
                          const perf = meetPerformances.find(
                            (p) => p.trialAthleteId === ath.id && p.eventId === evtId
                          );
                          const { bestMark } = deriveBestFromEntry(
                            perf,
                            evt.measurementDirection
                          );
                          const markStr =
                            perf && (perf.status !== 'OK' || bestMark !== undefined)
                              ? formatTrialMark(bestMark, evt.unit, perf.status)
                              : null;

                          return (
                            <button
                              key={evtId}
                              type="button"
                              onClick={() => onJumpToScoreSheet(ath.competitionCategory, evtId)}
                              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[36px] sm:min-h-0 sm:py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors active:scale-95 ${markStr
                                ? isLight
                                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                : isLight
                                  ? 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100'
                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                                }`}
                              title="Tap to enter mark for this event"
                            >
                              <span>{getTrialEventDisplayName(evt)}</span>
                              {markStr ? (
                                <span className="font-mono text-[11px] font-black opacity-95">
                                  • {markStr}
                                </span>
                              ) : (
                                <span className="text-[10px] opacity-75">• Enter</span>
                              )}
                            </button>
                          );
                        }))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0 pt-1 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => onEditAthlete(ath)}
                        className={`inline-flex items-center justify-center gap-1 px-3 min-h-[40px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg border text-xs font-bold cursor-pointer active:scale-95 ${isLight
                          ? 'border-slate-300 bg-white hover:border-amber-500 text-slate-800'
                          : 'border-slate-700 hover:border-amber-400 text-slate-200'
                          }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAthlete(ath.id)}
                        aria-label={`Remove ${ath.fullName}`}
                        className="inline-flex items-center justify-center gap-1 px-3 min-h-[40px] sm:min-h-0 sm:p-1.5 rounded-xl sm:rounded-lg text-rose-400 border border-rose-500/20 sm:border-transparent hover:bg-rose-500/15 text-xs font-bold cursor-pointer active:scale-95"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span className="sm:hidden">Remove</span>
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EventTrialsWorkspace({
  existingAthletes,
  clubName = 'National Athletics Performance Academy',
  theme = 'dark',
  onOpenPrintModal,
}: EventTrialsWorkspaceProps) {
  const isLight = theme === 'bright' || theme === 'light';

  // Persistent State initialized safely from LocalStorageDB
  const [meets, setMeets] = useState<TrialMeet[]>(() => {
    const saved = db.getTrialMeets();
    if (saved.length > 0) return saved;
    const today = getTodayIsoDate();
    const initialMeet: TrialMeet = {
      id: 'trial-meet-default',
      name: `Selection & Timing Trials ${today.slice(0, 4)}`,
      venue: 'Synthetic 400m Track Arena',
      date: today,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveTrialMeet(initialMeet);
    return [initialMeet];
  });

  const [selectedMeetId, setSelectedMeetId] = useState<string>(() => {
    const saved = db.getTrialMeets();
    return saved[0]?.id || 'trial-meet-default';
  });

  const [trialAthletes, setTrialAthletes] = useState<TrialAthleteEntry[]>(() =>
    db.getTrialAthletes()
  );
  const [trialPerformances, setTrialPerformances] = useState<TrialPerformanceEntry[]>(() =>
    db.getTrialPerformances()
  );

  const activeMeet: TrialMeet = useMemo(() => {
    return (
      meets.find((m) => m.id === selectedMeetId) ||
      meets[0] || {
        id: 'trial-meet-default',
        name: 'Selection Trials',
        venue: 'Track Arena',
        date: getTodayIsoDate(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );
  }, [meets, selectedMeetId]);

  const [subView, setSubView] = useState<'register' | 'score' | 'results'>('register');

  // --- Meet creation / editing UI ---
  const [isNewMeetOpen, setIsNewMeetOpen] = useState(false);
  const [newMeetName, setNewMeetName] = useState('');
  const [newMeetVenue, setNewMeetVenue] = useState('');
  const [newMeetDate, setNewMeetDate] = useState(getTodayIsoDate());
  const [isEditingMeet, setIsEditingMeet] = useState(false);
  const [editMeetName, setEditMeetName] = useState('');
  const [editMeetVenue, setEditMeetVenue] = useState('');
  const [editMeetDate, setEditMeetDate] = useState('');

  // --- Registration Form State ---
  const [editingAthleteId, setEditingAthleteId] = useState<string | null>(null);
  const [regName, setRegName] = useState('');
  const [regDob, setRegDob] = useState('');
  const [regClub, setRegClub] = useState('');
  const [regSex, setRegSex] = useState<SexGroup>('male');
  const [regDivision, setRegDivision] = useState<AgeDivision>('u18');
  const [regEventIds, setRegEventIds] = useState<string[]>([]);
  const [regSourceAthleteId, setRegSourceAthleteId] = useState<string | undefined>(undefined);
  const [regEventFilter, setRegEventFilter] = useState<EventCategoryFilter>('all');
  const [regEventQuery, setRegEventQuery] = useState('');
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [importQuery, setImportQuery] = useState('');
  const [regNotice, setRegNotice] = useState<string | null>(null);

  // --- CSV Bulk Enroll State ---
  const [csvSex, setCsvSex] = useState<SexGroup | ''>('');
  const [csvDivision, setCsvDivision] = useState<AgeDivision | ''>('');
  const [csvNotice, setCsvNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // --- Roster Bulk Event Assignment State ---
  const [selectedRosterIds, setSelectedRosterIds] = useState<string[]>([]);
  const [rosterAssignEventIds, setRosterAssignEventIds] = useState<string[]>([]);

  // --- Score Tab: Take Trial / Assign Roster Athletes State ---
  const [showTrialAssignDrawer, setShowTrialAssignDrawer] = useState(false);
  const [trialAssignSex, setTrialAssignSex] = useState<SexGroup>('male');
  const [trialAssignDivision, setTrialAssignDivision] = useState<AgeDivision>('u18');
  const [trialAssignEventId, setTrialAssignEventId] = useState<string>('evt-100m');
  const [trialAssignAthleteIds, setTrialAssignAthleteIds] = useState<string[]>([]);

  // --- Custom Trial Events State ---
  const [customEvents, setCustomEvents] = useState<TrialCustomEvent[]>(() =>
    db.getTrialCustomEvents()
  );
  const [showCustomEventDrawer, setShowCustomEventDrawer] = useState(false);
  const [customEvtName, setCustomEvtName] = useState('');
  const [customEvtUnit, setCustomEvtUnit] = useState<'seconds' | 'meters' | 'points'>('seconds');
  const [customEvtAllowedSex, setCustomEvtAllowedSex] = useState<'all' | 'male' | 'female'>('all');
  const [customEvtWind, setCustomEvtWind] = useState(false);

  // --- Roster Search & Filter State ---
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterDivisionFilter, setRosterDivisionFilter] = useState<AgeDivision | 'all'>('all');
  const [rosterEventFilter, setRosterEventFilter] = useState<string>('all');
  const [rosterSexTab, setRosterSexTab] = useState<'all' | 'male' | 'female'>('all');

  // --- Mobile & Multi-Attempt Ergonomics State ---
  const [showMobileMeetActions, setShowMobileMeetActions] = useState(false);
  const [mobileRegPanel, setMobileRegPanel] = useState<'form' | 'roster'>('form');
  const [sheetExtraSlots, setSheetExtraSlots] = useState<Record<string, number>>({});
  const [savedFlashKey, setSavedFlashKey] = useState<string | null>(null);

  // --- Score Entry State ---
  const [selectedSheetKey, setSelectedSheetKey] = useState<string>('');
  const [scoreSearchQuery, setScoreSearchQuery] = useState('');
  const [groupEntryOrder, setGroupEntryOrder] = useState<Record<string, string[]>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem('athletics_trial_group_order');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [draggedAthleteId, setDraggedAthleteId] = useState<string | null>(null);
  const [dragOverAthleteId, setDragOverAthleteId] = useState<string | null>(null);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderPickedIds, setReorderPickedIds] = useState<string[]>([]);
  const [scoreInputMode, setScoreInputMode] = useState<'compact' | 'cards'>('compact');
  const [editingScoreNameId, setEditingScoreNameId] = useState<string | null>(null);
  const [editingScoreNameValue, setEditingScoreNameValue] = useState('');
  // Draft strings keyed by `${trialAthleteId}::${eventId}` so cursor never jumps while typing
  const [draftMarks, setDraftMarks] = useState<
    Record<
      string,
      {
        mark?: string;
        attempts?: Record<number, string>;
        wind?: string;
      }
    >
  >({});

  // --- Result View State ---
  const [resultsReportMode, setResultsReportMode] = useState<
    'events' | 'athlete-summary' | 'combined-standings' | 'u14-triathlon'
  >('events');
  const [isSummaryPrintOpen, setIsSummaryPrintOpen] = useState(false);
  const [isDelegateModalOpen, setIsDelegateModalOpen] = useState(false);
  const [resultsSectionFilter, setResultsSectionFilter] = useState<'all' | 'male' | 'female'>('all');
  const [resultsDivisionFilter, setResultsDivisionFilter] = useState<AgeDivision | 'all'>('all');
  const [resultsSearch, setResultsSearch] = useState('');
  const [resultsViewMode, setResultsViewMode] = useState<'stacked' | 'single'>('stacked');
  const [focusedResultSheetKey, setFocusedResultSheetKey] = useState<string>('');

  // Auto-refresh Trials workspace immediately whenever cross-device cloud sync pulls newer data
  useEffect(() => {
    const handleCloudSyncUpdate = () => {
      const nextMeets = db.getTrialMeets();
      const nextAthletes = db.getTrialAthletes();
      setMeets(nextMeets);
      setTrialAthletes(nextAthletes);
      setTrialPerformances(db.getTrialPerformances());
      setCustomEvents(db.getTrialCustomEvents());
      // If current meet has 0 athletes but another synced meet has athletes, switch automatically
      setSelectedMeetId((curr) => {
        const currCount = nextAthletes.filter((a) => a.meetId === curr).length;
        if (currCount > 0) return curr;
        const withData = nextMeets.find((m) => nextAthletes.some((a) => a.meetId === m.id));
        return withData ? withData.id : curr || nextMeets[0]?.id || '';
      });
    };
    window.addEventListener('wellperform-cloud-data-updated', handleCloudSyncUpdate);
    return () => {
      window.removeEventListener('wellperform-cloud-data-updated', handleCloudSyncUpdate);
    };
  }, []);

  // Derived Collections for Active Meet
  const meetAthletes = useMemo(
    () => trialAthletes.filter((a) => a.meetId === activeMeet.id),
    [trialAthletes, activeMeet.id]
  );

  const meetPerformances = useMemo(
    () => trialPerformances.filter((p) => p.meetId === activeMeet.id),
    [trialPerformances, activeMeet.id]
  );

  const allEventCatalog = useMemo(
    () => buildTrialEventCatalog(customEvents),
    [customEvents]
  );

  const allRankedSheets = useMemo(
    () =>
      buildGroupWiseEventSheets(
        activeMeet.id,
        meetAthletes,
        meetPerformances,
        allEventCatalog
      ),
    [activeMeet.id, meetAthletes, meetPerformances, allEventCatalog]
  );

  const eventById = useMemo(() => {
    const map = new Map<string, TrialCatalogEvent>();
    allEventCatalog.forEach((e) => map.set(e.id, e));
    return map;
  }, [allEventCatalog]);

  const regCategory: CompetitionGroupCategory = useMemo(
    () => getCategoryForDivisionAndSex(regDivision, regSex),
    [regDivision, regSex]
  );

  // Compatible events for registration picker based on sex/division
  const compatibleRegEvents = useMemo(() => {
    const q = regEventQuery.trim().toLowerCase();
    return allEventCatalog.filter((evt) => {
      if (!isTrialEventAllowedForCategory(evt, regCategory)) return false;
      if (!matchesEventCategoryFilter(evt, regEventFilter)) return false;
      const cleanLabel = getTrialEventDisplayName(evt).toLowerCase();
      if (q && !cleanLabel.includes(q) && !evt.name.toLowerCase().includes(q) && !evt.code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allEventCatalog, regCategory, regEventFilter, regEventQuery]);

  // --- Handlers: Custom Event Builder ---
  const handleAddCustomEvent = () => {
    const trimmed = customEvtName.trim();
    if (!trimmed) return;
    const isSeconds = customEvtUnit === 'seconds';
    const isMeters = customEvtUnit === 'meters';
    const newEvt: TrialCustomEvent = {
      id: generateId('evt-custom'),
      code: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'custom_event',
      name: trimmed,
      category: isSeconds ? 'track' : isMeters ? 'throws' : 'combined',
      eventGroup: isSeconds ? 'sprints' : isMeters ? 'throws' : 'combined',
      unit: customEvtUnit,
      measurementDirection: isSeconds ? 'lower_is_better' : 'higher_is_better',
      isWindApplicable: customEvtWind,
      isCombinedEvent: customEvtUnit === 'points',
      description: 'Coach-customized selection trial event',
      genderParameters: { male: {}, female: {} },
      isCustom: true,
      allowedSex: customEvtAllowedSex,
      createdAt: new Date().toISOString(),
    };
    db.saveTrialCustomEvent(newEvt);
    setCustomEvents(db.getTrialCustomEvents());
    if (isTrialEventAllowedForCategory(newEvt, regCategory)) {
      setRegEventIds((prev) => Array.from(new Set([...prev, newEvt.id])));
    }
    setCustomEvtName('');
    setCustomEvtWind(false);
    setShowCustomEventDrawer(false);
    setRegNotice(`Added custom event "${newEvt.name}" to the event list and selected it.`);
  };

  const handleDeleteCustomEvent = (evtId: string) => {
    const evt = customEvents.find((e) => e.id === evtId);
    const label = evt ? evt.name : 'this custom event';
    if (!window.confirm(`Delete custom event "${label}"? This will remove it from athletes and results.`)) {
      return;
    }
    db.deleteTrialCustomEvent(evtId);
    setCustomEvents(db.getTrialCustomEvents());
    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    setRegEventIds((prev) => prev.filter((id) => id !== evtId));
  };

  // --- Handlers: Meet Lifecycle ---
  const handleCreateMeet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMeetName.trim()) return;
    const now = new Date().toISOString();
    const created: TrialMeet = {
      id: generateId('trial-meet'),
      name: newMeetName.trim(),
      venue: newMeetVenue.trim() || 'Athletics Track Arena',
      date: newMeetDate || getTodayIsoDate(),
      createdAt: now,
      updatedAt: now,
    };
    db.saveTrialMeet(created);
    setMeets(db.getTrialMeets());
    setSelectedMeetId(created.id);
    setIsNewMeetOpen(false);
    setNewMeetName('');
    setNewMeetVenue('');
  };

  const handleSaveMeetMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMeetName.trim()) return;
    const updated: TrialMeet = {
      ...activeMeet,
      name: editMeetName.trim(),
      venue: editMeetVenue.trim(),
      date: editMeetDate || activeMeet.date,
      updatedAt: new Date().toISOString(),
    };
    db.saveTrialMeet(updated);
    setMeets(db.getTrialMeets());
    setIsEditingMeet(false);
  };

  const handleDeleteMeet = () => {
    if (meets.length <= 1) return;
    db.deleteTrialMeet(activeMeet.id);
    const updated = db.getTrialMeets();
    setMeets(updated);
    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    if (updated[0]) setSelectedMeetId(updated[0].id);
  };

  // --- Handlers: Registration & Group/Sex Switching ---
  const handleChangeRegSex = (nextSex: SexGroup) => {
    setRegSex(nextSex);
    const nextCat = getCategoryForDivisionAndSex(regDivision, nextSex);
    setRegEventIds((prev) =>
      prev
        .map((id) => {
          // Smart swap 110mH <-> 100mH or Decathlon <-> Heptathlon when toggling Boys/Girls!
          if (nextSex === 'female' && id === 'evt-110mh') return 'evt-100mh';
          if (nextSex === 'male' && id === 'evt-100mh') return 'evt-110mh';
          if (nextSex === 'female' && id === 'evt-decathlon') return 'evt-heptathlon';
          if (nextSex === 'male' && id === 'evt-heptathlon') return 'evt-decathlon';
          return id;
        })
        .filter((id) => {
          const evt = eventById.get(id);
          return evt ? isTrialEventAllowedForCategory(evt, nextCat) : false;
        })
    );
  };

  const handleChangeRegDivision = (nextDiv: AgeDivision) => {
    setRegDivision(nextDiv);
    const nextCat = getCategoryForDivisionAndSex(nextDiv, regSex);
    setRegEventIds((prev) =>
      prev.filter((id) => {
        const evt = eventById.get(id);
        return evt ? isTrialEventAllowedForCategory(evt, nextCat) : false;
      })
    );
    if (nextDiv === 'u14') {
      setRegEventFilter('u14_combined');
    } else if (regEventFilter === 'u14_combined') {
      setRegEventFilter('all');
    }
  };

  const toggleRegEvent = (eventId: string) => {
    setRegEventIds((prev) => {
      if (prev.includes(eventId)) return prev.filter((id) => id !== eventId);
      const expanded = expandSelectedEventIds([...prev, eventId], regCategory);
      return expanded.filter((id) => {
        const evt = eventById.get(id);
        return evt ? isTrialEventAllowedForCategory(evt, regCategory) : true;
      });
    });
  };

  const applyPresetEvents = (ids: string[]) => {
    const valid = expandSelectedEventIds(ids, regCategory).filter((id) => {
      const evt = eventById.get(id);
      return evt ? isTrialEventAllowedForCategory(evt, regCategory) : false;
    });
    if (valid.length > 0) setRegEventIds(valid);
  };

  const handleImportExistingAthlete = (athlete: AthleteProfile) => {
    const cat = resolveAthleteCompetitionCategory(athlete);
    const meta = COMPETITION_GROUPS_INFO[cat];
    setRegName(athlete.fullName);
    setRegDob(athlete.dateOfBirth || '');
    setRegClub(resolveDisplayClub(athlete.club));
    setRegSex(meta.sex);
    setRegDivision(meta.division);
    setRegSourceAthleteId(athlete.id);
    const candidateIds = [athlete.primaryEventId, ...(athlete.secondaryEventIds || [])].filter(
      (id) => {
        const evt = eventById.get(id);
        return Boolean(evt && isTrialEventAllowedForCategory(evt, cat));
      }
    );
    setRegEventIds(candidateIds.length > 0 ? Array.from(new Set(candidateIds)) : ['evt-100m']);
    setShowImportDrawer(false);
    setRegNotice(`Loaded "${athlete.fullName}" into ${meta.label}. Confirm trial events and save.`);
  };

  const resetRegForm = () => {
    setEditingAthleteId(null);
    setRegName('');
    setRegDob('');
    setRegClub('');
    setRegSourceAthleteId(undefined);
    setRegEventIds([]);
  };

  const handleSaveTrialAthlete = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = regName.trim();
    if (!cleanName) return;

    const now = new Date().toISOString();
    const existing = editingAthleteId
      ? trialAthletes.find((a) => a.id === editingAthleteId)
      : undefined;

    const entry: TrialAthleteEntry = {
      id: existing?.id || generateId('trial-ath'),
      meetId: activeMeet.id,
      dateOfBirth: regDob.trim() || undefined,
      fullName: cleanName,
      ageDivision: regDivision,
      sex: regSex,
      competitionCategory: regCategory,
      clubOrSquad: regClub.trim() || undefined,
      selectedEventIds: expandSelectedEventIds(regEventIds, regCategory),
      sourceAthleteId: regSourceAthleteId ?? existing?.sourceAthleteId,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    db.saveTrialAthlete(entry);
    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    setRegNotice(
      existing
        ? `Updated ${entry.fullName} (${COMPETITION_GROUPS_INFO[entry.competitionCategory].label}) • ${entry.selectedEventIds.length} event(s).`
        : `Registered ${entry.fullName}${entry.dateOfBirth ? ` (DOB: ${formatDobDisplay(entry.dateOfBirth)})` : ''} in ${COMPETITION_GROUPS_INFO[entry.competitionCategory].label} for ${entry.selectedEventIds.length} trial event(s).`
    );
    resetRegForm();
  };

  const handleStartEditAthlete = (ath: TrialAthleteEntry) => {
    setEditingAthleteId(ath.id);
    setRegName(ath.fullName);
    setRegDob(ath.dateOfBirth || '');
    setRegClub(resolveDisplayClub(ath.clubOrSquad));
    setRegSex(ath.sex);
    setRegDivision(ath.ageDivision);
    setRegEventIds(ath.selectedEventIds);
    setRegSourceAthleteId(ath.sourceAthleteId);
    setMobileRegPanel('form');
    setSubView('register');
  };

  const handleDeleteTrialAthlete = (athId: string) => {
    const ath = trialAthletes.find((a) => a.id === athId);
    const label = ath ? ath.fullName : 'this athlete';
    if (!window.confirm(`Delete "${label}" and all of their trial marks?`)) {
      return;
    }
    db.deleteTrialAthlete(athId);
    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    if (editingAthleteId === athId) resetRegForm();
  };

  // --- CSV Bulk Enroll Handlers ---
  const csvCategory: CompetitionGroupCategory | null = useMemo(() => {
    if (!csvSex || !csvDivision) return null;
    return getCategoryForDivisionAndSex(csvDivision, csvSex);
  }, [csvDivision, csvSex]);

  const handleSelectCsvSex = (nextSex: SexGroup) => {
    setCsvSex(nextSex);
    setCsvNotice(null);
  };

  const handleSelectCsvDivision = (nextDiv: AgeDivision) => {
    setCsvDivision(nextDiv);
    setCsvNotice(null);
  };

  const resolveCsvEventTokens = (
    tokens: string[],
    targetCat: CompetitionGroupCategory
  ): string[] => {
    if (tokens.length === 0) return [];
    const allowed = allEventCatalog.filter((evt) =>
      isTrialEventAllowedForCategory(evt, targetCat)
    );
    const matchedIds: string[] = [];
    for (const token of tokens) {
      const norm = token.toLowerCase().trim();
      const hit = allowed.find(
        (evt) =>
          evt.id.toLowerCase() === norm ||
          evt.code.toLowerCase() === norm ||
          evt.name.toLowerCase() === norm ||
          getTrialEventDisplayName(evt).toLowerCase() === norm
      );
      if (hit && !matchedIds.includes(hit.id)) matchedIds.push(hit.id);
    }
    return matchedIds;
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!csvSex || !csvDivision || !csvCategory) {
      setCsvNotice({
        type: 'error',
        text: 'Please select Section (Boys/Girls) and Age Group Category before uploading a CSV.',
      });
      return;
    }

    try {
      const text = await file.text();
      const { rows, skippedCount } = parseTrialRosterCsv(text);
      if (rows.length === 0) {
        setCsvNotice({
          type: 'error',
          text: 'No athlete names found in the uploaded CSV file.',
        });
        return;
      }

      const now = new Date().toISOString();
      let addedCount = 0;

      for (const row of rows) {
        const rowEvents = resolveCsvEventTokens(row.eventTokens, csvCategory);
        const entry: TrialAthleteEntry = {
          id: generateId('trial-ath'),
          meetId: activeMeet.id,
          dateOfBirth: row.dateOfBirth,
          fullName: row.fullName,
          ageDivision: csvDivision,
          sex: csvSex,
          competitionCategory: csvCategory,
          clubOrSquad: row.clubOrSquad,
          selectedEventIds: Array.from(new Set(rowEvents)),
          createdAt: now,
          updatedAt: now,
        };
        db.saveTrialAthlete(entry);
        addedCount++;
      }

      setTrialAthletes(db.getTrialAthletes());
      setTrialPerformances(db.getTrialPerformances());
      const catLabel = COMPETITION_GROUPS_INFO[csvCategory].label;
      setCsvNotice({
        type: 'success',
        text: `Added ${addedCount} athlete(s) into ${catLabel}${
          skippedCount > 0 ? ` (${skippedCount} empty row(s) skipped)` : ''
        }. Select athletes in Roster or go to Score Entry to assign trial events.`,
      });
      setRegNotice(`CSV Import: Added ${addedCount} athlete(s) into ${catLabel}.`);
    } catch {
      setCsvNotice({
        type: 'error',
        text: 'Could not read the CSV file. Ensure it is a valid .csv text file.',
      });
    }
  };

  // --- Bulk Assign Events to Selected Roster Athletes ---
  const selectedRosterSet = useMemo(() => new Set(selectedRosterIds), [selectedRosterIds]);

  const toggleSelectRosterAthlete = (athId: string) => {
    setSelectedRosterIds((prev) =>
      prev.includes(athId) ? prev.filter((id) => id !== athId) : [...prev, athId]
    );
  };

  const handleAssignEventsToSelectedRoster = () => {
    if (selectedRosterIds.length === 0 || rosterAssignEventIds.length === 0) return;
    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const ath of meetAthletes) {
      if (!selectedRosterSet.has(ath.id)) continue;
      const validToAdd = rosterAssignEventIds.filter((evtId) => {
        const evt = eventById.get(evtId);
        return evt ? isTrialEventAllowedForCategory(evt, ath.competitionCategory) : false;
      });
      if (validToAdd.length === 0) continue;
      const merged = Array.from(new Set([...ath.selectedEventIds, ...validToAdd]));
      db.saveTrialAthlete({
        ...ath,
        selectedEventIds: merged,
        updatedAt: now,
      });
      updatedCount++;
    }

    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    setRegNotice(
      `Assigned ${rosterAssignEventIds.length} event(s) to ${updatedCount} selected athlete(s).`
    );
    setSelectedRosterIds([]);
    setRosterAssignEventIds([]);
  };

  // --- Score Tab: Add Selected Roster Athletes to a Trial Event ---
  const trialAssignCategory = useMemo(
    () => getCategoryForDivisionAndSex(trialAssignDivision, trialAssignSex),
    [trialAssignDivision, trialAssignSex]
  );

  const trialAssignCompatibleEvents = useMemo(
    () =>
      allEventCatalog.filter((evt) =>
        isTrialEventAllowedForCategory(evt, trialAssignCategory)
      ),
    [allEventCatalog, trialAssignCategory]
  );

  const trialAssignGroupAthletes = useMemo(
    () =>
      meetAthletes.filter((a) => a.competitionCategory === trialAssignCategory),
    [meetAthletes, trialAssignCategory]
  );

  const handleStartTrialForSelected = () => {
    if (!trialAssignEventId || trialAssignAthleteIds.length === 0) return;
    const now = new Date().toISOString();
    const idSet = new Set(trialAssignAthleteIds);

    for (const ath of trialAssignGroupAthletes) {
      if (!idSet.has(ath.id)) continue;
      if (!ath.selectedEventIds.includes(trialAssignEventId)) {
        db.saveTrialAthlete({
          ...ath,
          selectedEventIds: [...ath.selectedEventIds, trialAssignEventId],
          updatedAt: now,
        });
      }
    }

    setTrialAthletes(db.getTrialAthletes());
    setTrialPerformances(db.getTrialPerformances());
    setSelectedSheetKey(`${trialAssignCategory}__${trialAssignEventId}`);
    setTrialAssignAthleteIds([]);
    setShowTrialAssignDrawer(false);
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Athlete Name,DOB,Club / Squad',
      'Rohan Kumar,2009-04-12,Speed Track Club',
      'Aarav Singh,2009-08-25,Metro Athletics',
    ].join('\r\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-roster-enroll.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportRosterCsv = () => {
    const escapeCell = (val: string | undefined) => {
      const s = val || '';
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const headers = ['Athlete Name', 'DOB', 'Section', 'Age Group', 'Category', 'Club / Squad', 'Events'];
    const lines = [
      headers.join(','),
      ...filteredRoster.map((ath) => {
        const eventNames = ath.selectedEventIds
          .map((id) => {
            const evt = eventById.get(id);
            return evt ? getTrialEventDisplayName(evt) : id;
          })
          .join('; ');
        return [
          escapeCell(ath.fullName),
          escapeCell(formatDobDisplay(ath.dateOfBirth)),
          escapeCell(ath.sex === 'female' ? 'Girls / Women' : 'Boys / Men'),
          escapeCell(ath.ageDivision.toUpperCase()),
          escapeCell(COMPETITION_GROUPS_INFO[ath.competitionCategory].label),
          escapeCell(resolveDisplayClub(ath.clubOrSquad)),
          escapeCell(eventNames),
        ].join(',');
      }),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeMeet = activeMeet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${safeMeet}-roster.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // --- Filtering Roster (Search Bar + Boys/Girls Strict Separation) ---
  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return meetAthletes.filter((ath) => {
      if (rosterDivisionFilter !== 'all' && ath.ageDivision !== rosterDivisionFilter) return false;
      if (rosterEventFilter !== 'all' && !ath.selectedEventIds.includes(rosterEventFilter)) {
        return false;
      }
      if (!q) return true;
      const eventNames = ath.selectedEventIds
        .map((id) => eventById.get(id)?.name.toLowerCase() || '')
        .join(' ');
      return (
        ath.fullName.toLowerCase().includes(q) ||
        (ath.dateOfBirth || '').toLowerCase().includes(q) ||
        (ath.clubOrSquad || '').toLowerCase().includes(q) ||
        COMPETITION_GROUPS_INFO[ath.competitionCategory].label.toLowerCase().includes(q) ||
        eventNames.includes(q)
      );
    });
  }, [meetAthletes, rosterDivisionFilter, rosterEventFilter, rosterSearch, eventById]);

  const boysRosterByGroup = useMemo(() => {
    return BOYS_MEN_GROUP_ORDER.map((cat) => ({
      category: cat,
      meta: COMPETITION_GROUPS_INFO[cat],
      athletes: filteredRoster
        .filter((a) => a.competitionCategory === cat)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    })).filter((g) => g.athletes.length > 0);
  }, [filteredRoster]);

  const girlsRosterByGroup = useMemo(() => {
    return GIRLS_WOMEN_GROUP_ORDER.map((cat) => ({
      category: cat,
      meta: COMPETITION_GROUPS_INFO[cat],
      athletes: filteredRoster
        .filter((a) => a.competitionCategory === cat)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    })).filter((g) => g.athletes.length > 0);
  }, [filteredRoster]);

  // All events present in the current meet (for roster event filter dropdown)
  const activeMeetEventIds = useMemo(() => {
    const ids = new Set<string>();
    meetAthletes.forEach((a) => a.selectedEventIds.forEach((id) => ids.add(id)));
    return Array.from(ids)
      .map((id) => eventById.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
  }, [meetAthletes, eventById]);

  // --- Score Entry Active Sheet Resolution ---
  const activeScoreSheets = useMemo(() => {
    const q = scoreSearchQuery.trim().toLowerCase();
    if (!q) return allRankedSheets;
    return allRankedSheets.filter(
      (s) =>
        s.eventName.toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q) ||
        s.rows.some(
          (r) =>
            r.athlete.fullName.toLowerCase().includes(q) ||
            (r.athlete.dateOfBirth || '').toLowerCase().includes(q)
        )
    );
  }, [allRankedSheets, scoreSearchQuery]);

  const resolvedScoreSheet: RankedTrialSheet | undefined = useMemo(() => {
    if (selectedSheetKey) {
      const exact = allRankedSheets.find((s) => s.sheetKey === selectedSheetKey);
      if (exact) return exact;
    }
    return activeScoreSheets[0] || allRankedSheets[0];
  }, [allRankedSheets, activeScoreSheets, selectedSheetKey]);

  const activeGroupAthletesOrdered = useMemo(() => {
    if (!resolvedScoreSheet) return [];
    const cat = resolvedScoreSheet.competitionCategory;
    const groupAthletes = meetAthletes.filter((a) => a.competitionCategory === cat);
    const defaultSorted = [...groupAthletes].sort((a, b) => {
      const tDiff = a.createdAt.localeCompare(b.createdAt);
      return tDiff !== 0 ? tDiff : a.fullName.localeCompare(b.fullName);
    });
    const customOrder = groupEntryOrder[cat];
    if (!customOrder || customOrder.length === 0) return defaultSorted;

    const athMap = new Map(groupAthletes.map((a) => [a.id, a]));
    const ordered: TrialAthleteEntry[] = [];
    const seen = new Set<string>();
    for (const id of customOrder) {
      const hit = athMap.get(id);
      if (hit && !seen.has(id)) {
        ordered.push(hit);
        seen.add(id);
      }
    }
    for (const a of defaultSorted) {
      if (!seen.has(a.id)) ordered.push(a);
    }
    return ordered;
  }, [resolvedScoreSheet, meetAthletes, groupEntryOrder]);

  const scoreEntryRows = useMemo(() => {
    if (!resolvedScoreSheet) return [];
    const cat = resolvedScoreSheet.competitionCategory;
    const customOrder = groupEntryOrder[cat];
    const rowMap = new Map(resolvedScoreSheet.rows.map((r) => [r.athlete.id, r]));

    // Default stable order: registration order (createdAt, then fullName) — never jumps on rank change
    const defaultSorted = [...resolvedScoreSheet.rows].sort((a, b) => {
      const tDiff = a.athlete.createdAt.localeCompare(b.athlete.createdAt);
      return tDiff !== 0 ? tDiff : a.athlete.fullName.localeCompare(b.athlete.fullName);
    });

    if (!customOrder || customOrder.length === 0) {
      return defaultSorted;
    }

    const ordered: RankedTrialRow[] = [];
    const seen = new Set<string>();
    for (const id of customOrder) {
      const hit = rowMap.get(id);
      if (hit && !seen.has(id)) {
        ordered.push(hit);
        seen.add(id);
      }
    }
    for (const r of defaultSorted) {
      if (!seen.has(r.athlete.id)) {
        ordered.push(r);
      }
    }
    return ordered;
  }, [resolvedScoreSheet, groupEntryOrder]);

  const updateGroupOrder = (category: CompetitionGroupCategory, nextIds: string[]) => {
    setGroupEntryOrder((prev) => {
      const next = { ...prev, [category]: nextIds };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('athletics_trial_group_order', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const handleReorderScoreRow = (fromId: string, toId: string) => {
    if (!resolvedScoreSheet || fromId === toId) return;
    const ids = activeGroupAthletesOrdered.map((a) => a.id);
    const fromIdx = ids.indexOf(fromId);
    const toIdx = ids.indexOf(toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    updateGroupOrder(resolvedScoreSheet.competitionCategory, nextIds);
  };

  const handleMoveScoreRowStep = (athId: string, direction: -1 | 1) => {
    if (!resolvedScoreSheet) return;
    const sheetIds = scoreEntryRows.map((r) => r.athlete.id);
    const sheetIdx = sheetIds.indexOf(athId);
    const targetSheetIdx = sheetIdx + direction;
    if (sheetIdx < 0 || targetSheetIdx < 0 || targetSheetIdx >= sheetIds.length) return;
    const swapTargetId = sheetIds[targetSheetIdx];
    const groupIds = activeGroupAthletesOrdered.map((a) => a.id);
    const fromIdx = groupIds.indexOf(athId);
    const toIdx = groupIds.indexOf(swapTargetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const nextIds = [...groupIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    updateGroupOrder(resolvedScoreSheet.competitionCategory, nextIds);
  };

  const jumpToScoreSheet = (category: CompetitionGroupCategory, eventId: string) => {
    setSelectedSheetKey(`${category}__${eventId}`);
    setSubView('score');
  };

  const handleSaveInlineAthleteName = (ath: TrialAthleteEntry) => {
    const trimmed = editingScoreNameValue.trim();
    if (!trimmed) {
      setEditingScoreNameId(null);
      return;
    }
    db.saveTrialAthlete({
      ...ath,
      fullName: trimmed,
      updatedAt: new Date().toISOString(),
    });
    setTrialAthletes(db.getTrialAthletes());
    setEditingScoreNameId(null);
  };

  // Save/update performance entry cleanly
  const commitPerformanceUpdate = (
    sheet: RankedTrialSheet,
    row: RankedTrialRow,
    patch: {
      rawMark?: number;
      attempts?: Array<number | null>;
      windMps?: number;
      timingMethod?: TimingMethod;
      status?: TrialPerformanceStatus;
      clearMark?: boolean;
    }
  ) => {
    const existing = row.entry;
    const nextStatus = patch.status ?? existing?.status ?? 'OK';
    const nextAttempts = patch.attempts !== undefined ? patch.attempts : existing?.attempts;
    let nextRaw = patch.clearMark
      ? undefined
      : patch.rawMark !== undefined
        ? patch.rawMark
        : existing?.rawMark;

    // If attempts updated, compute best mark from valid attempts
    if (patch.attempts !== undefined) {
      const valid = patch.attempts.filter(
        (n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
      );
      if (valid.length > 0) {
        nextRaw =
          sheet.measurementDirection === 'lower_is_better'
            ? Math.min(...valid)
            : Math.max(...valid);
      } else if (patch.rawMark === undefined) {
        nextRaw = undefined;
      }
    }

    const updated: TrialPerformanceEntry = {
      id: existing?.id || generateId('trial-perf'),
      meetId: activeMeet.id,
      trialAthleteId: row.athlete.id,
      eventId: sheet.eventId,
      competitionCategory: sheet.competitionCategory,
      attempts: nextAttempts,
      rawMark: nextRaw,
      timingMethod: patch.timingMethod ?? existing?.timingMethod ?? 'FAT',
      windMps: patch.windMps !== undefined ? patch.windMps : existing?.windMps,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };

    db.saveTrialPerformance(updated);
    setTrialPerformances(db.getTrialPerformances());
    const flashId = `${row.athlete.id}::${sheet.eventId}`;
    setSavedFlashKey(flashId);
    setTimeout(() => {
      setSavedFlashKey((prev) => (prev === flashId ? null : prev));
    }, 1500);
  };

  const handleSetAllTimingForSheet = (sheet: RankedTrialSheet, method: TimingMethod) => {
    const now = new Date().toISOString();
    for (const row of sheet.rows) {
      const existing = row.entry;
      const updated: TrialPerformanceEntry = {
        id: existing?.id || generateId('trial-perf'),
        meetId: activeMeet.id,
        trialAthleteId: row.athlete.id,
        eventId: sheet.eventId,
        competitionCategory: sheet.competitionCategory,
        attempts: existing?.attempts,
        rawMark: existing?.rawMark,
        timingMethod: method,
        windMps: existing?.windMps,
        status: existing?.status ?? 'OK',
        notes: existing?.notes,
        updatedAt: now,
      };
      db.saveTrialPerformance(updated);
    }
    setTrialPerformances(db.getTrialPerformances());
  };

  // --- Result View Filtered Sheets ---
  const filteredResultSheets = useMemo(() => {
    const q = resultsSearch.trim().toLowerCase();
    return allRankedSheets.filter((s) => {
      if (resultsSectionFilter !== 'all' && s.sex !== resultsSectionFilter) return false;
      if (resultsDivisionFilter !== 'all' && s.ageDivision !== resultsDivisionFilter) return false;
      if (!q) return true;
      return (
        s.eventName.toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q) ||
        s.rows.some(
          (r) =>
            r.athlete.fullName.toLowerCase().includes(q) ||
            (r.athlete.dateOfBirth || '').toLowerCase().includes(q)
        )
      );
    });
  }, [allRankedSheets, resultsDivisionFilter, resultsSearch, resultsSectionFilter]);

  const resolvedFocusedResultSheet = useMemo(() => {
    if (focusedResultSheetKey) {
      const found = filteredResultSheets.find((s) => s.sheetKey === focusedResultSheetKey);
      if (found) return found;
    }
    return filteredResultSheets[0];
  }, [filteredResultSheets, focusedResultSheetKey]);

  const boysSheets = useMemo(
    () => allRankedSheets.filter((s) => s.sex === 'male'),
    [allRankedSheets]
  );
  const girlsSheets = useMemo(
    () => allRankedSheets.filter((s) => s.sex === 'female'),
    [allRankedSheets]
  );

  // Download CSV helpers
  const downloadCsv = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllCsv = () => {
    if (allRankedSheets.length === 0) return;
    const csv = exportAllTrialSheetsToCsv(allRankedSheets, activeMeet);
    const slug = (activeMeet.name || 'trials').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}-all-group-ranked-results.csv`, csv);
  };

  const handleExportSingleSheetCsv = (sheet: RankedTrialSheet) => {
    const csv = exportTrialSheetToCsv(sheet, activeMeet);
    const slug = `${sheet.categoryCode}-${sheet.eventCode}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}-ranked-results.csv`, csv);
  };

  const athleteSummarySheets = useMemo(
    () => buildAthleteMultiEventSummaries(meetAthletes, allRankedSheets),
    [meetAthletes, allRankedSheets]
  );

  const filteredSummarySheets = useMemo(() => {
    const q = resultsSearch.trim().toLowerCase();
    return athleteSummarySheets.filter((s) => {
      if (resultsSectionFilter !== 'all' && s.sex !== resultsSectionFilter) return false;
      if (resultsDivisionFilter !== 'all' && s.ageDivision !== resultsDivisionFilter) return false;
      if (!q) return true;
      return (
        s.categoryLabel.toLowerCase().includes(q) ||
        s.events.some((e) => e.eventName.toLowerCase().includes(q)) ||
        s.rows.some(
          (r) =>
            r.athlete.fullName.toLowerCase().includes(q) ||
            (r.athlete.dateOfBirth || '').toLowerCase().includes(q)
        )
      );
    });
  }, [athleteSummarySheets, resultsDivisionFilter, resultsSearch, resultsSectionFilter]);

  const handleExportSummaryCsv = (sheet: AthleteMultiEventSummarySheet) => {
    const csv = exportAthleteMultiEventSummaryToCsv(sheet, activeMeet);
    const slug = `${sheet.categoryShortLabel}-multi-event-points`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}.csv`, csv);
  };

  const handleExportCombinedStandingsCsv = (sheet: AthleteMultiEventSummarySheet) => {
    const csv = exportCombinedStandingsToCsv(sheet, activeMeet);
    const slug = `${sheet.categoryShortLabel}-combined-points-standings`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}.csv`, csv);
  };

  const u14TriathlonSheets = useMemo(
    () => buildU14TriathlonComparisonSheets(meetAthletes, allRankedSheets),
    [meetAthletes, allRankedSheets]
  );

  const filteredU14TriathlonSheets = useMemo(() => {
    const q = resultsSearch.trim().toLowerCase();
    return u14TriathlonSheets.filter((s) => {
      if (resultsSectionFilter !== 'all' && s.sex !== resultsSectionFilter) return false;
      if (resultsDivisionFilter !== 'all' && resultsDivisionFilter !== 'u14') return false;
      if (!q) return true;
      return (
        s.categoryLabel.toLowerCase().includes(q) ||
        s.rows.some(
          (r) =>
            r.athlete.fullName.toLowerCase().includes(q) ||
            (r.athlete.dateOfBirth || '').toLowerCase().includes(q)
        )
      );
    });
  }, [u14TriathlonSheets, resultsDivisionFilter, resultsSearch, resultsSectionFilter]);

  const handleExportU14TriathlonCsv = (sheet: U14TriathlonComparisonSheet) => {
    const csv = exportU14TriathlonComparisonToCsv(sheet, activeMeet);
    const slug = `${sheet.categoryShortLabel}-triathlon-abc`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}.csv`, csv);
  };

  // Surface styling tokens matching dashboard dark/light theme
  const cardCls = isLight
    ? 'bg-white border border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/80 border border-slate-800 text-slate-100';
  const mutedTextCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputCls = isLight
    ? 'bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-amber-500'
    : 'bg-slate-950/90 border border-slate-700 text-white placeholder:text-slate-500 focus:border-amber-400';

  const enrolledAcademySet = useMemo(() => {
    const set = new Set<string>();
    meetAthletes.forEach((a) => {
      if (a.sourceAthleteId) set.add(a.sourceAthleteId);
    });
    return set;
  }, [meetAthletes]);

  const filteredImportCandidates = useMemo(() => {
    const q = importQuery.trim().toLowerCase();
    return existingAthletes.filter((a) => {
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        (a.athleteCode || '').toLowerCase().includes(q) ||
        (a.primaryEventName || '').toLowerCase().includes(q)
      );
    });
  }, [existingAthletes, importQuery]);

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 md:pb-4">
      {/* Top Meet Command Header */}
      <div className={`rounded-2xl p-3.5 sm:p-5 ${cardCls}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[11px] font-black uppercase tracking-wider">
                  Event-Wise Trials
                </span>
                <span className={`hidden sm:inline text-xs font-medium ${mutedTextCls}`}>
                  All Age Groups (Senior · U20 · U18 · U16 · U14) • Boys & Girls Separate • Auto-Ranked
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMeetActions((v) => !v)}
                className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${isLight
                  ? 'border-slate-300 bg-slate-50 text-slate-800'
                  : 'border-slate-700 bg-slate-800 text-slate-200'
                  }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                {showMobileMeetActions ? 'Hide Tools' : 'Meet & Print'}
              </button>
            </div>

            {isEditingMeet ? (
              <form onSubmit={handleSaveMeetMeta} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={editMeetName}
                  onChange={(e) => setEditMeetName(e.target.value)}
                  placeholder="Trial Meet Name"
                  className={`px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-sm font-bold flex-1 min-w-[200px] ${inputCls}`}
                  required
                />
                <input
                  type="text"
                  value={editMeetVenue}
                  onChange={(e) => setEditMeetVenue(e.target.value)}
                  placeholder="Venue"
                  className={`px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-medium flex-1 min-w-[160px] ${inputCls}`}
                />
                <input
                  type="date"
                  value={editMeetDate}
                  onChange={(e) => setEditMeetDate(e.target.value)}
                  className={`px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-medium ${inputCls}`}
                />
                <button
                  type="submit"
                  className="px-4 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingMeet(false)}
                  className="px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg border border-slate-600 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeMeet.id}
                  onChange={(e) => {
                    setSelectedMeetId(e.target.value);
                    setSelectedSheetKey('');
                    setFocusedResultSheetKey('');
                  }}
                  className={`rounded-xl px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 text-base sm:text-lg font-black cursor-pointer max-w-full flex-1 sm:flex-initial ${inputCls}`}
                >
                  {meets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.date})
                    </option>
                  ))}
                </select>
                <div className={`${showMobileMeetActions ? 'flex' : 'hidden'} md:flex flex-wrap items-center gap-2`}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditMeetName(activeMeet.name);
                      setEditMeetVenue(activeMeet.venue);
                      setEditMeetDate(activeMeet.date);
                      setIsEditingMeet(true);
                    }}
                    title="Edit trial meet details"
                    className={`p-2 sm:p-1.5 rounded-xl sm:rounded-lg border min-h-[40px] sm:min-h-0 ${isLight
                      ? 'border-slate-200 hover:bg-slate-100 text-slate-600'
                      : 'border-slate-700 hover:bg-slate-800 text-slate-300'
                      } cursor-pointer`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNewMeetOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 min-h-[40px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-400 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Trial Meet
                  </button>
                  {meets.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDeleteMeet}
                      title="Delete current trial meet"
                      className="p-2 sm:p-1.5 min-h-[40px] sm:min-h-0 rounded-xl sm:rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${mutedTextCls}`}>
              <span className="hidden sm:inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                {activeMeet.venue || 'Athletics Arena'}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                {activeMeet.date}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                {meetAthletes.length} Athlete{meetAthletes.length === 1 ? '' : 's'}
              </span>
              <span className="text-indigo-400 font-semibold">
                {boysSheets.length} Boys Sheets
              </span>
              <span className="text-rose-400 font-semibold">
                {girlsSheets.length} Girls Sheets
              </span>
            </div>
          </div>

          <div className={`${showMobileMeetActions ? 'grid' : 'hidden'} md:flex grid-cols-2 items-center gap-2 shrink-0`}>
            <button
              type="button"
              onClick={() => setIsDelegateModalOpen(true)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${isLight
                ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                : 'border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300'
                }`}
            >
              <UserPlus className="w-4 h-4" />
              Share Entry
            </button>
            <label
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${isLight
                ? 'border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800'
                : 'border-sky-500/40 bg-sky-950/40 hover:bg-sky-900/50 text-sky-300'
                }`}
              title="Restore athletes, age groups, events, and performances from an exported trial CSV"
            >
              <Upload className="w-4 h-4" />
              Import CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const text = String(reader.result || '');
                    if (!text.trim()) return;
                    const res = importTrialsFromCsv(
                      text,
                      activeMeet.id,
                      db.getTrialAthletes(),
                      db.getTrialPerformances(),
                      allEventCatalog
                    );
                    if (res.importedAthletesCount === 0 && res.importedMarksCount === 0) {
                      setRegNotice(
                        `No trial records could be imported from "${file.name}".${
                          res.unmatchedEvents.length > 0
                            ? ` Unmatched events: ${res.unmatchedEvents.join(', ')}.`
                            : ''
                        }`
                      );
                      return;
                    }
                    // Save merged records into db (auto-syncs to cloud)
                    const prevAthMap = new Map(db.getTrialAthletes().map((a) => [a.id, a]));
                    for (const ath of res.athletes) {
                      const prev = prevAthMap.get(ath.id);
                      if (!prev || prev.updatedAt !== ath.updatedAt) {
                        db.saveTrialAthlete(ath);
                      }
                    }
                    const prevPerfMap = new Map(db.getTrialPerformances().map((p) => [p.id, p]));
                    for (const perf of res.performances) {
                      const prev = prevPerfMap.get(perf.id);
                      if (!prev || prev.updatedAt !== perf.updatedAt) {
                        db.saveTrialPerformance(perf);
                      }
                    }
                    setTrialAthletes(db.getTrialAthletes());
                    setTrialPerformances(db.getTrialPerformances());
                    setRegNotice(
                      `Restored from CSV "${file.name}": ${res.importedAthletesCount} new athlete(s) and ${res.importedMarksCount} performance(s) imported${
                        res.unmatchedEvents.length > 0
                          ? ` (unmatched: ${res.unmatchedEvents.join(', ')})`
                          : ''
                      }!`
                    );
                    if (res.importedMarksCount > 0) {
                      setSubView('results');
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
            <button
              type="button"
              disabled={allRankedSheets.length === 0}
              onClick={handleExportAllCsv}
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isLight
                ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                : 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                }`}
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={allRankedSheets.length === 0}
              onClick={() => onOpenPrintModal(activeMeet, allRankedSheets, null)}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Print Packet
            </button>
          </div>
        </div>

        {/* New Trial Meet Inline Drawer */}
        {isNewMeetOpen && (
          <form
            onSubmit={handleCreateMeet}
            className={`mt-4 pt-4 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'
              } flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3`}
          >
            <div className="flex-1 min-w-[200px]">
              <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>
                Trial Meet Title *
              </label>
              <input
                type="text"
                value={newMeetName}
                onChange={(e) => setNewMeetName(e.target.value)}
                placeholder="e.g. District State Selection Trials"
                className={`w-full px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-semibold ${inputCls}`}
                required
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>Venue</label>
              <input
                type="text"
                value={newMeetVenue}
                onChange={(e) => setNewMeetVenue(e.target.value)}
                placeholder="Stadium / Track"
                className={`w-full px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-semibold ${inputCls}`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>Date</label>
              <input
                type="date"
                value={newMeetDate}
                onChange={(e) => setNewMeetDate(e.target.value)}
                className={`w-full px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-semibold ${inputCls}`}
              />
            </div>
            <div className="grid grid-cols-2 sm:flex gap-2">
              <button
                type="submit"
                className="px-4 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl sm:rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                Create Meet
              </button>
              <button
                type="button"
                onClick={() => setIsNewMeetOpen(false)}
                className="px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl sm:rounded-lg border border-slate-600 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Sub-view Switcher (Full Labels on Desktop, 3-Across Clean Thumb Tabs on Mobile) */}
        <div
          className={`mt-3 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'
            } grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2`}
        >
          <button
            type="button"
            onClick={() => setSubView('register')}
            className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer ${subView === 'register'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : isLight
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">1. Roster ({meetAthletes.length})</span>
            <span className="hidden sm:inline">1. Register & Roster ({meetAthletes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('score')}
            className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer ${subView === 'score'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : isLight
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">2. Scores ({allRankedSheets.length})</span>
            <span className="hidden sm:inline">2. Event Score Entry ({allRankedSheets.length} Sheets)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('results')}
            className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-[11px] sm:text-xs font-black transition-all cursor-pointer ${subView === 'results'
              ? 'bg-amber-400 text-slate-950 shadow-sm'
              : isLight
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
          >
            <ListOrdered className="w-4 h-4 shrink-0" />
            <span className="sm:hidden">3. Results</span>
            <span className="hidden sm:inline">3. Ranked Result Pages (1 Page = 1 Event + 1 Group)</span>
          </button>
        </div>
      </div>

      {/* =========================================================
          SUB-VIEW 1: REGISTER ATHLETES + SEARCH & BOYS/GIRLS ROSTER
          ========================================================= */}
      {subView === 'register' && (
        <div className="space-y-4">
          {/* Mobile Sub-panel Switcher (< xl): flip cleanly between Register Form & Searchable Roster */}
          <div className="xl:hidden grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMobileRegPanel('form')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${mobileRegPanel === 'form'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                : isLight
                  ? 'bg-white border-slate-300 text-slate-700'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
            >
              <UserPlus className="w-4 h-4" />
              {editingAthleteId ? 'Editing Athlete' : '+ Register Athlete'}
            </button>
            <button
              type="button"
              onClick={() => setMobileRegPanel('roster')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${mobileRegPanel === 'roster'
                ? 'bg-indigo-500 text-white border-indigo-400 shadow-sm'
                : isLight
                  ? 'bg-white border-slate-300 text-slate-700'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
            >
              <Search className="w-4 h-4" />
              Search Roster ({meetAthletes.length})
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left Column: Registration / Edit Form + CSV Bulk Enroll */}
            <div
              className={`${mobileRegPanel === 'form' ? 'block' : 'hidden xl:block'
                } xl:col-span-5 space-y-4`}
            >
            <form
              onSubmit={handleSaveTrialAthlete}
              className={`rounded-2xl p-4 sm:p-5 space-y-4 ${cardCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-amber-400" />
                    {editingAthleteId ? 'Edit Trial Athlete Entry' : 'Register Athlete for Trials'}
                  </h3>
                  <p className={`text-[11px] ${mutedTextCls}`}>
                    Only the selected trial events below will include this athlete.
                  </p>
                </div>
                {existingAthletes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowImportDrawer((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-400 text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Load Academy Athlete
                  </button>
                )}
              </div>

              {regNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300 font-semibold">
                  <span className="flex-1 min-w-[180px]">{regNotice}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMobileRegPanel('roster')}
                      className="xl:hidden px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-black cursor-pointer"
                    >
                      View Roster &rarr;
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegNotice(null)}
                      className="p-1 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Import Drawer from Existing Roster */}
              {showImportDrawer && existingAthletes.length > 0 && (
                <div
                  className={`rounded-xl p-3 border space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-700'
                    }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Quick Pick from Academy Roster
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowImportDrawer(false)}
                      className={`text-xs ${mutedTextCls} hover:text-white cursor-pointer`}
                    >
                      Close
                    </button>
                  </div>
                  <input
                    type="text"
                    value={importQuery}
                    onChange={(e) => setImportQuery(e.target.value)}
                    placeholder="Search saved athlete name or event..."
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs ${inputCls}`}
                  />
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {filteredImportCandidates.slice(0, 25).map((a) => {
                      const already = enrolledAcademySet.has(a.id);
                      const meta = COMPETITION_GROUPS_INFO[resolveAthleteCompetitionCategory(a)];
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => handleImportExistingAthlete(a)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${isLight
                            ? 'hover:bg-slate-200 text-slate-800'
                            : 'hover:bg-slate-800 text-slate-200'
                            }`}
                        >
                          <div className="min-w-0">
                            <span className="font-bold truncate">{a.fullName}</span>{' '}
                            <span className={`text-[10px] ${mutedTextCls}`}>
                              • {meta.shortLabel} • {a.primaryEventName}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${already
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-sky-500/20 text-sky-300'
                              }`}
                          >
                            {already ? 'In Meet' : 'Load'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section Toggle: Boys/Men vs Girls/Women */}
              <div>
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider mb-1.5 ${mutedTextCls}`}>
                  Section (Boys & Girls Strictly Separate)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleChangeRegSex('male')}
                    className={`min-h-[46px] sm:min-h-0 py-2.5 px-3 rounded-xl text-xs font-black border transition-all cursor-pointer active:scale-95 ${regSex === 'male'
                      ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                      : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                  >
                    Boys / Men Section
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeRegSex('female')}
                    className={`min-h-[46px] sm:min-h-0 py-2.5 px-3 rounded-xl text-xs font-black border transition-all cursor-pointer active:scale-95 ${regSex === 'female'
                      ? 'bg-rose-600 text-white border-rose-400 shadow-sm'
                      : isLight
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                  >
                    Girls / Women Section
                  </button>
                </div>
              </div>

              {/* Age Group Selection (Senior, U20, U18, U16, U14) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={`text-[11px] font-extrabold uppercase tracking-wider ${mutedTextCls}`}>
                    Age Group Category
                  </label>
                  <span className="text-[11px] font-black text-amber-400">
                    {COMPETITION_GROUPS_INFO[regCategory].label}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {AGE_DIVISIONS.map((div) => (
                    <button
                      key={div.id}
                      type="button"
                      onClick={() => handleChangeRegDivision(div.id)}
                      className={`min-h-[46px] sm:min-h-0 py-1.5 px-2 rounded-xl sm:rounded-lg text-center border transition-all cursor-pointer active:scale-95 ${regDivision === div.id
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                        : isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                    >
                      <div className="text-xs font-black">{div.short}</div>
                      <div className="text-[9px] opacity-80">{div.rule}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Athlete Identity Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
                <div className="col-span-2 sm:col-span-6">
                  <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>
                    Athlete Full Name *
                  </label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Rohan Kumar"
                    required
                    className={`w-full px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-base sm:text-xs font-semibold ${inputCls}`}
                  />
                </div>
                <div className="col-span-1 sm:col-span-3">
                  <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>
                    DOB (Optional)
                  </label>
                  <input
                    type="date"
                    value={regDob}
                    onChange={(e) => setRegDob(e.target.value)}
                    className={`w-full px-2.5 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-base sm:text-xs font-mono font-bold ${inputCls}`}
                  />
                </div>
                <div className="col-span-1 sm:col-span-3">
                  <label className={`block text-[11px] font-bold mb-1 ${mutedTextCls}`}>
                    Club / Squad
                  </label>
                  <input
                    type="text"
                    value={regClub}
                    onChange={(e) => setRegClub(e.target.value)}
                    placeholder="Optional"
                    className={`w-full px-3 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-base sm:text-xs font-semibold ${inputCls}`}
                  />
                </div>
              </div>

              {/* Event Multi-Select Picker (Strictly ONLY chosen events apply!) */}
              <div
                className={`rounded-xl border p-3 space-y-2.5 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                  }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black">
                    Trial Event(s) — Optional (Can Assign Later in Trials)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowCustomEventDrawer((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-400 text-[10px] font-black cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Custom Event
                    </button>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-black">
                      {regEventIds.length} Selected
                    </span>
                  </div>
                </div>

                {/* Inline Custom Event Creator (Saved permanently into the event list) */}
                {showCustomEventDrawer && (
                  <div
                    className={`rounded-xl border p-3 space-y-2.5 ${isLight ? 'bg-white border-sky-300' : 'bg-slate-900 border-sky-500/40'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                        Add Custom Trial Event to Event List
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCustomEventDrawer(false)}
                        className={`text-xs ${mutedTextCls} cursor-pointer`}
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-6">
                        <label className={`block text-[10px] font-bold mb-1 ${mutedTextCls}`}>
                          Event Name *
                        </label>
                        <input
                          type="text"
                          value={customEvtName}
                          onChange={(e) => setCustomEvtName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomEvent();
                            }
                          }}
                          placeholder="e.g. 80m, 30m Flying, Medicine Ball Throw"
                          className={`w-full px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-semibold ${inputCls}`}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className={`block text-[10px] font-bold mb-1 ${mutedTextCls}`}>
                          Scoring Type
                        </label>
                        <select
                          value={customEvtUnit}
                          onChange={(e) =>
                            setCustomEvtUnit(e.target.value as 'seconds' | 'meters' | 'points')
                          }
                          className={`w-full px-2.5 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-bold ${inputCls}`}
                        >
                          <option value="seconds">Time (sec — low #1)</option>
                          <option value="meters">Dist / Ht (m — high #1)</option>
                          <option value="points">Points (high #1)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className={`block text-[10px] font-bold mb-1 ${mutedTextCls}`}>
                          For Section
                        </label>
                        <select
                          value={customEvtAllowedSex}
                          onChange={(e) =>
                            setCustomEvtAllowedSex(e.target.value as 'all' | 'male' | 'female')
                          }
                          className={`w-full px-2.5 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-bold ${inputCls}`}
                        >
                          <option value="all">Boys &amp; Girls</option>
                          <option value="male">Boys / Men Only</option>
                          <option value="female">Girls / Women Only</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={customEvtWind}
                          onChange={(e) => setCustomEvtWind(e.target.checked)}
                          className="rounded"
                        />
                        Track wind reading (m/s)
                      </label>
                      <button
                        type="button"
                        onClick={handleAddCustomEvent}
                        disabled={!customEvtName.trim()}
                        className="px-4 min-h-[40px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40"
                      >
                        Add to Event List &amp; Select
                      </button>
                    </div>
                  </div>
                )}

                {/* Selected event summary chips */}
                {regEventIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {regEventIds.map((id) => {
                      const evt = eventById.get(id);
                      if (!evt) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleRegEvent(id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer hover:bg-amber-300"
                        >
                          {getTrialEventDisplayName(evt)}
                          <X className="w-3 h-3" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Quick trial presets */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className={mutedTextCls}>Quick Combos:</span>
                  <button
                    type="button"
                    onClick={() =>
                      applyPresetEvents(['evt-100m', regSex === 'female' ? 'evt-100mh' : 'evt-110mh'])
                    }
                    className="px-2 py-0.5 rounded border border-slate-600/60 hover:border-amber-400 text-amber-300 font-bold cursor-pointer"
                  >
                    100m + Sprint Hurdles
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetEvents(['evt-100m', 'evt-200m'])}
                    className="px-2 py-0.5 rounded border border-slate-600/60 hover:border-amber-400 text-amber-300 font-bold cursor-pointer"
                  >
                    100m + 200m
                  </button>
                  {regDivision === 'u14' && (
                    <>
                      <button
                        type="button"
                        onClick={() => applyPresetEvents(['evt-u14-triathlon-a'])}
                        className="px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                      >
                        U14 Triathlon A
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPresetEvents(['evt-u14-triathlon-b', 'evt-back-throw-1kg'])}
                        className="px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                      >
                        U14 Triathlon B + 1kg Back Throw
                      </button>
                    </>
                  )}
                </div>

                {/* Event filter pills + search */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['sprints_hurdles', 'Sprints & Hurdles'],
                      ['distance', 'Distance'],
                      ['jumps', 'Jumps'],
                      ['throws', 'Throws'],
                      ['u14_combined', 'U14 / Combined'],
                      ...(customEvents.length > 0
                        ? ([['custom', `Custom (${customEvents.length})`]] as Array<
                          [EventCategoryFilter, string]
                        >)
                        : []),
                    ] as Array<[EventCategoryFilter, string]>
                  ).map(([fid, label]) => (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => setRegEventFilter(fid)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${regEventFilter === fid
                        ? 'bg-slate-700 text-white'
                        : isLight
                          ? 'bg-white text-slate-600 border border-slate-200'
                          : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className={`w-4 h-4 absolute left-3 top-3 sm:top-2.5 ${mutedTextCls}`} />
                  <input
                    type="text"
                    value={regEventQuery}
                    onChange={(e) => setRegEventQuery(e.target.value)}
                    placeholder="Search events (e.g. 100m, hurdles, long jump, custom)..."
                    className={`w-full pl-9 pr-3 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs ${inputCls}`}
                  />
                </div>

                <div className="max-h-60 sm:max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-1.5 pr-1">
                  {compatibleRegEvents.map((evt) => {
                    const isSelected = regEventIds.includes(evt.id);
                    const cleanLabel = getTrialEventDisplayName(evt);
                    return (
                      <div
                        key={evt.id}
                        className={`rounded-xl sm:rounded-lg border flex items-center justify-between gap-1 overflow-hidden transition-all ${isSelected
                          ? isLight
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : isLight
                            ? 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                            : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleRegEvent(evt.id)}
                          className="flex-1 min-w-0 text-left px-3 min-h-[44px] sm:min-h-0 py-2 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer active:scale-95"
                        >
                          <span className="truncate flex items-center gap-1.5">
                            <span className="truncate">{cleanLabel}</span>
                            {evt.isCustom && (
                              <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-400 text-[9px] font-black shrink-0 uppercase">
                                Custom
                              </span>
                            )}
                          </span>
                          {isSelected && (
                            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0" />
                          )}
                        </button>
                        {evt.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomEvent(evt.id)}
                            title={`Delete custom event ${cleanLabel}`}
                            aria-label={`Delete custom event ${cleanLabel}`}
                            className="px-2 min-h-[44px] sm:min-h-0 py-2 text-rose-400 hover:bg-rose-500/15 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] sm:min-h-0 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer transition-colors shadow-sm active:scale-95"
                >
                  {editingAthleteId
                    ? 'Save Athlete Trial Changes'
                    : `Register in ${COMPETITION_GROUPS_INFO[regCategory].shortLabel}`}
                </button>
                {editingAthleteId && (
                  <button
                    type="button"
                    onClick={resetRegForm}
                    className="min-h-[48px] sm:min-h-0 py-2.5 px-4 rounded-xl border border-slate-600 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* CSV Bulk Enroll Card */}
            <div className={`rounded-2xl p-4 sm:p-5 space-y-3.5 ${cardCls}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                    Bulk CSV Roster Enroll
                  </h3>
                  <p className={`text-[11px] mt-0.5 ${mutedTextCls}`}>
                    Select the Category &amp; Age Group first, then upload a CSV file to automatically add all athlete names.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-[11px] font-bold cursor-pointer shrink-0"
                  title="Download sample CSV template"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sample CSV
                </button>
              </div>

              {csvNotice && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold border ${
                    csvNotice.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  }`}
                >
                  <span>{csvNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setCsvNotice(null)}
                    className="p-0.5 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Step 1: Required Section */}
              <div>
                <label className={`block text-[11px] font-extrabold uppercase tracking-wider mb-1.5 ${mutedTextCls}`}>
                  1. Select Section *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectCsvSex('male')}
                    className={`min-h-[42px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                      csvSex === 'male'
                        ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                        : isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    Boys / Men
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectCsvSex('female')}
                    className={`min-h-[42px] sm:min-h-0 py-2 px-3 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                      csvSex === 'female'
                        ? 'bg-rose-600 text-white border-rose-400 shadow-sm'
                        : isLight
                          ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    Girls / Women
                  </button>
                </div>
              </div>

              {/* Step 2: Required Age Group Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className={`text-[11px] font-extrabold uppercase tracking-wider ${mutedTextCls}`}>
                    2. Select Age Group Category *
                  </label>
                  {csvCategory && (
                    <span className="text-[11px] font-black text-amber-400">
                      {COMPETITION_GROUPS_INFO[csvCategory].label}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {AGE_DIVISIONS.map((div) => (
                    <button
                      key={`csv-div-${div.id}`}
                      type="button"
                      onClick={() => handleSelectCsvDivision(div.id)}
                      className={`min-h-[42px] sm:min-h-0 py-1.5 px-2 rounded-xl sm:rounded-lg text-center border transition-all cursor-pointer ${
                        csvDivision === div.id
                          ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                          : isLight
                            ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-black">{div.short}</div>
                      <div className="text-[9px] opacity-80">{div.rule}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 3: Upload CSV (No Events Required Upfront) */}
              <div>
                <label
                  className={`w-full flex items-center justify-center gap-2 min-h-[46px] py-2.5 px-4 rounded-xl text-xs font-black border-2 border-dashed transition-all ${
                    csvCategory
                      ? 'border-emerald-500/60 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 cursor-pointer'
                      : isLight
                        ? 'border-slate-300 bg-slate-100 text-slate-400 cursor-not-allowed'
                        : 'border-slate-800 bg-slate-950/50 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {csvCategory
                      ? `Upload CSV to Add Athletes to ${COMPETITION_GROUPS_INFO[csvCategory].shortLabel}`
                      : 'Select Section & Age Group Above First'}
                  </span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    disabled={!csvCategory}
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
                <p className={`text-[10px] mt-1.5 ${mutedTextCls}`}>
                  Adds all athlete names from CSV into the selected Age Group (with optional <span className="font-mono">DOB</span> &amp; <span className="font-mono">Club / Squad</span>). Assign events later when taking trials!
                </p>
              </div>
            </div>
            </div>

            {/* Right Panel: Live Search Bar + Boys / Men & Girls / Women Separate Roster */}
            <div
              className={`${mobileRegPanel === 'roster' ? 'block' : 'hidden xl:block'
                } xl:col-span-7 space-y-4`}
            >
              {/* Search Bar & Filters */}
              <div className={`rounded-2xl p-3.5 sm:p-4 space-y-3 ${cardCls}`}>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className={`w-4 h-4 absolute left-3 top-3 sm:top-2.5 ${mutedTextCls}`} />
                    <input
                      type="text"
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      placeholder="Search athlete name, DOB, or event..."
                      className={`w-full pl-9 pr-9 min-h-[44px] sm:min-h-0 sm:py-2 rounded-xl text-base sm:text-sm font-medium ${inputCls}`}
                    />
                    {rosterSearch && (
                      <button
                        type="button"
                        onClick={() => setRosterSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:flex gap-2">
                    <select
                      value={rosterDivisionFilter}
                      onChange={(e) =>
                        setRosterDivisionFilter(e.target.value as AgeDivision | 'all')
                      }
                      className={`rounded-xl px-3 min-h-[44px] sm:min-h-0 sm:py-2 text-base sm:text-xs font-bold ${inputCls}`}
                    >
                      <option value="all">All Age Groups</option>
                      {AGE_DIVISIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rosterEventFilter}
                      onChange={(e) => setRosterEventFilter(e.target.value)}
                      className={`rounded-xl px-3 min-h-[44px] sm:min-h-0 sm:py-2 text-base sm:text-xs font-bold sm:max-w-[200px] ${inputCls}`}
                    >
                      <option value="all">All Events</option>
                      {activeMeetEventIds.map((evt) => (
                        <option key={evt.id} value={evt.id}>
                          {getTrialEventDisplayName(evt)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Section Quick Filter Tabs (Boys / Men vs Girls / Women) */}
                <div className="grid grid-cols-3 sm:flex items-center gap-1.5 text-xs font-black">
                  {(
                    [
                      ['all', `Both (${filteredRoster.length})`],
                      [
                        'male',
                        `Boys (${boysRosterByGroup.reduce((s, g) => s + g.athletes.length, 0)})`,
                      ],
                      [
                        'female',
                        `Girls (${girlsRosterByGroup.reduce((s, g) => s + g.athletes.length, 0)})`,
                      ],
                    ] as const
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setRosterSexTab(tabKey)}
                      className={`min-h-[40px] sm:min-h-0 sm:py-1.5 px-3 rounded-xl border transition-colors cursor-pointer ${rosterSexTab === tabKey
                        ? tabKey === 'female'
                          ? 'bg-rose-600 text-white border-rose-500'
                          : tabKey === 'male'
                            ? 'bg-indigo-600 text-white border-indigo-500'
                            : 'bg-amber-400 text-slate-950 border-amber-300'
                        : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                        }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Selected Events Across All Athletes (One-Tap Bulk Deselect) */}
                {(() => {
                  const counts = new Map<string, number>();
                  for (const ath of filteredRoster) {
                    const expanded = expandSelectedEventIds(ath.selectedEventIds);
                    for (const eid of expanded) {
                      counts.set(eid, (counts.get(eid) || 0) + 1);
                    }
                  }
                  const selectedEntries = Array.from(counts.entries())
                    .map(([id, count]) => ({
                      id,
                      count,
                      label: eventById.get(id)
                        ? getTrialEventDisplayName(eventById.get(id)!)
                        : id,
                    }))
                    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

                  if (selectedEntries.length === 0) return null;

                  const handleBulkDeselectEvent = (eventId: string, label: string, count: number) => {
                    if (
                      !window.confirm(
                        `Deselect "${label}" from ${count} athlete(s)? Saved mark history stays safe.`
                      )
                    ) {
                      return;
                    }
                    const now = new Date().toISOString();
                    let changed = 0;
                    for (const ath of filteredRoster) {
                      const expanded = expandSelectedEventIds(ath.selectedEventIds);
                      const hasEvent =
                        ath.selectedEventIds.includes(eventId) || expanded.includes(eventId);
                      if (!hasEvent) continue;
                      const nextEvents = expanded.filter((id) => id !== eventId);
                      db.saveTrialAthlete({
                        ...ath,
                        selectedEventIds: nextEvents,
                        updatedAt: now,
                      });
                      changed++;
                    }
                    if (changed > 0) {
                      setTrialAthletes(db.getTrialAthletes());
                      setRegNotice(`Deselected "${label}" from ${changed} athlete(s).`);
                      if (rosterEventFilter === eventId) setRosterEventFilter('all');
                    } else if (count > 0) {
                      setTrialAthletes(db.getTrialAthletes());
                    }
                  };

                  const handleBulkClearAllEvents = () => {
                    if (
                      !window.confirm(
                        `Deselect ALL events from ${filteredRoster.length} athlete(s)? Athlete names & marks history stay safe.`
                      )
                    ) {
                      return;
                    }
                    const now = new Date().toISOString();
                    let changed = 0;
                    for (const ath of filteredRoster) {
                      if (ath.selectedEventIds.length === 0) continue;
                      db.saveTrialAthlete({
                        ...ath,
                        selectedEventIds: [],
                        updatedAt: now,
                      });
                      changed++;
                    }
                    setTrialAthletes(db.getTrialAthletes());
                    setRosterEventFilter('all');
                    setRegNotice(`Deselected all events from ${changed} athlete(s).`);
                  };

                  return (
                    <div
                      className={`p-2.5 rounded-xl border space-y-2 ${
                        isLight
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-[10px] font-black uppercase tracking-wider ${mutedTextCls}`}>
                          Selected Events ({selectedEntries.length}) — Tap × to Deselect From All
                        </span>
                        <button
                          type="button"
                          onClick={handleBulkClearAllEvents}
                          className="text-[10px] font-black text-rose-400 hover:text-rose-300 underline cursor-pointer"
                        >
                          Deselect All Events
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedEntries.map((item) => (
                          <button
                            key={`bulk-desel-${item.id}`}
                            type="button"
                            onClick={() =>
                              handleBulkDeselectEvent(item.id, item.label, item.count)
                            }
                            title={`Click to deselect ${item.label} from all ${item.count} athlete(s)`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              isLight
                                ? 'bg-white border-slate-300 text-slate-800 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700'
                                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-rose-950/60 hover:border-rose-500/50 hover:text-rose-200'
                            }`}
                          >
                            <span>{item.label}</span>
                            <span
                              className={`px-1 rounded text-[10px] font-mono ${
                                isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {item.count}
                            </span>
                            <X className="w-3 h-3 text-rose-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className={`text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 ${mutedTextCls}`}>
                  <span>
                    Tap any event badge on an athlete to jump directly to Mark Entry
                  </span>
                  <div className="flex items-center gap-3">
                    {filteredRoster.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportRosterCsv}
                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export Roster CSV
                      </button>
                    )}
                    {allRankedSheets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubView('score')}
                        className="text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                      >
                        Go to Score Entry &rarr;
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {meetAthletes.length === 0 ? (
                <div className={`rounded-2xl p-8 text-center space-y-3 ${cardCls}`}>
                  <Users className="w-8 h-8 mx-auto text-amber-400 opacity-80" />
                  <h4 className="font-black text-base">No Athletes Registered in This Trial Yet</h4>
                  <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>
                    Add new trial athletes by Age Group (Senior, U20, U18, U16, U14) or upload a CSV to add names in bulk.
                  </p>
                  <button
                    type="button"
                    onClick={() => setMobileRegPanel('form')}
                    className="xl:hidden inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    + Register First Athlete
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Bulk Assign Events to Selected Athletes Bar */}
                  <div className={`rounded-2xl p-3.5 space-y-2.5 ${cardCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-black">
                        {selectedRosterIds.length > 0
                          ? `${selectedRosterIds.length} Athlete(s) Selected — Assign Trial Event(s)`
                          : 'Select athletes below (checkbox) to assign trial events in bulk'}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        {filteredRoster.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedRosterIds(filteredRoster.map((a) => a.id))}
                            className="text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            Select All Visible ({filteredRoster.length})
                          </button>
                        )}
                        {selectedRosterIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedRosterIds([])}
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {selectedRosterIds.length > 0 && (
                      <div className="space-y-2 pt-1 border-t border-slate-800/70">
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {allEventCatalog.map((evt) => {
                            const active = rosterAssignEventIds.includes(evt.id);
                            return (
                              <button
                                key={`bulk-assign-${evt.id}`}
                                type="button"
                                onClick={() =>
                                  setRosterAssignEventIds((prev) =>
                                    prev.includes(evt.id)
                                      ? prev.filter((id) => id !== evt.id)
                                      : [...prev, evt.id]
                                  )
                                }
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                    : isLight
                                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                                      : 'bg-slate-950 border-slate-800 text-slate-400'
                                }`}
                              >
                                {getTrialEventDisplayName(evt)}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={rosterAssignEventIds.length === 0}
                          onClick={handleAssignEventsToSelectedRoster}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40"
                        >
                          Add {rosterAssignEventIds.length} Event(s) to {selectedRosterIds.length} Athlete(s)
                        </button>
                      </div>
                    )}
                  </div>

                  {rosterSexTab !== 'female' && (
                    <RosterSectionCard
                      sectionTitle="Boys / Men Section"
                      sex="male"
                      groups={boysRosterByGroup}
                      emptyMessage="No Boys / Men athletes match your current filter."
                      isLight={isLight}
                      cardCls={cardCls}
                      mutedTextCls={mutedTextCls}
                      eventById={eventById}
                      meetPerformances={meetPerformances}
                      onJumpToScoreSheet={jumpToScoreSheet}
                      onEditAthlete={handleStartEditAthlete}
                      onDeleteAthlete={handleDeleteTrialAthlete}
                      selectedIds={selectedRosterSet}
                      onToggleSelectAthlete={toggleSelectRosterAthlete}
                    />
                  )}
                  {rosterSexTab !== 'male' && (
                    <RosterSectionCard
                      sectionTitle="Girls / Women Section"
                      sex="female"
                      groups={girlsRosterByGroup}
                      emptyMessage="No Girls / Women athletes match your current filter."
                      isLight={isLight}
                      cardCls={cardCls}
                      mutedTextCls={mutedTextCls}
                      eventById={eventById}
                      meetPerformances={meetPerformances}
                      onJumpToScoreSheet={jumpToScoreSheet}
                      onEditAthlete={handleStartEditAthlete}
                      onDeleteAthlete={handleDeleteTrialAthlete}
                      selectedIds={selectedRosterSet}
                      onToggleSelectAthlete={toggleSelectRosterAthlete}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          SUB-VIEW 2: EVENT SCORE ENTRY WITH LIVE AUTO-RANKING
          ========================================================= */}
      {subView === 'score' && (
        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-5 items-start">
          {/* Mobile Quick Sheet Bar (< lg): Prev / Dropdown / Next without vertical scroll */}
          <div className={`lg:hidden rounded-2xl p-3 space-y-2.5 ${cardCls}`}>
            {activeScoreSheets.length === 0 ? (
              <div className={`py-3 text-center text-xs ${mutedTextCls}`}>
                No event sheets yet. Add athletes in Roster first.
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className={`w-4 h-4 absolute left-3 top-3 ${mutedTextCls}`} />
                  <input
                    type="text"
                    value={scoreSearchQuery}
                    onChange={(e) => setScoreSearchQuery(e.target.value)}
                    placeholder="Find event, group, or athlete..."
                    className={`w-full pl-9 pr-3 min-h-[42px] rounded-xl text-base ${inputCls}`}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous sheet"
                    onClick={() => {
                      const idx = activeScoreSheets.findIndex(
                        (s) => s.sheetKey === resolvedScoreSheet?.sheetKey
                      );
                      const prevIdx = idx > 0 ? idx - 1 : activeScoreSheets.length - 1;
                      if (activeScoreSheets[prevIdx]) {
                        setSelectedSheetKey(activeScoreSheets[prevIdx].sheetKey);
                      }
                    }}
                    className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95 ${isLight ? 'border-slate-300 bg-white' : 'border-slate-700 bg-slate-950'
                      }`}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <select
                    value={resolvedScoreSheet?.sheetKey || ''}
                    onChange={(e) => setSelectedSheetKey(e.target.value)}
                    className={`flex-1 min-w-0 min-h-[44px] px-3 rounded-xl text-base font-black ${inputCls}`}
                  >
                    {(['male', 'female'] as const).map((sexKey) => {
                      const grp = activeScoreSheets.filter((s) => s.sex === sexKey);
                      if (grp.length === 0) return null;
                      return (
                        <optgroup
                          key={sexKey}
                          label={sexKey === 'male' ? 'Boys / Men' : 'Girls / Women'}
                        >
                          {grp.map((s) => (
                            <option key={s.sheetKey} value={s.sheetKey}>
                              {s.categoryShortLabel} — {s.eventName} ({s.scoredCount}/
                              {s.totalRegistered})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    aria-label="Next sheet"
                    onClick={() => {
                      const idx = activeScoreSheets.findIndex(
                        (s) => s.sheetKey === resolvedScoreSheet?.sheetKey
                      );
                      const nextIdx =
                        idx >= 0 && idx < activeScoreSheets.length - 1 ? idx + 1 : 0;
                      if (activeScoreSheets[nextIdx]) {
                        setSelectedSheetKey(activeScoreSheets[nextIdx].sheetKey);
                      }
                    }}
                    className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95 ${isLight ? 'border-slate-300 bg-white' : 'border-slate-700 bg-slate-950'
                      }`}
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Desktop Left Sheet Directory (Boys / Men vs Girls / Women) */}
          <div className={`hidden lg:block lg:col-span-4 rounded-2xl p-4 space-y-3 ${cardCls}`}>
            <div>
              <h3 className="text-sm font-black">Select Event + Age Group Sheet</h3>
              <p className={`text-[11px] ${mutedTextCls}`}>
                Only registered events per group appear here.
              </p>
            </div>

            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${mutedTextCls}`} />
              <input
                type="text"
                value={scoreSearchQuery}
                onChange={(e) => setScoreSearchQuery(e.target.value)}
                placeholder="Search event, age group, or athlete..."
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs ${inputCls}`}
              />
            </div>

            {activeScoreSheets.length === 0 ? (
              <div className={`py-6 text-center text-xs ${mutedTextCls}`}>
                No event sheets yet. Register athletes and select events in Step 1.
              </div>
            ) : (
              <div className="space-y-4 max-h-[62vh] overflow-y-auto pr-1">
                {(['male', 'female'] as const).map((sexKey) => {
                  const groupSheets = activeScoreSheets.filter((s) => s.sex === sexKey);
                  if (groupSheets.length === 0) return null;
                  return (
                    <div key={sexKey} className="space-y-1.5">
                      <div
                        className={`text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded ${sexKey === 'male'
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-rose-500/20 text-rose-300'
                          }`}
                      >
                        {sexKey === 'male' ? 'Boys / Men Sheets' : 'Girls / Women Sheets'} (
                        {groupSheets.length})
                      </div>
                      {groupSheets.map((sheet) => {
                        const isSelected = resolvedScoreSheet?.sheetKey === sheet.sheetKey;
                        const allScored =
                          sheet.totalRegistered > 0 && sheet.scoredCount === sheet.totalRegistered;
                        return (
                          <button
                            key={sheet.sheetKey}
                            type="button"
                            onClick={() => setSelectedSheetKey(sheet.sheetKey)}
                            className={`w-full text-left px-3 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${isSelected
                              ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                              : isLight
                                ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                                : 'bg-slate-950/70 border-slate-800 text-slate-200 hover:border-slate-700'
                              }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black truncate">{sheet.eventName}</div>
                              <div
                                className={`text-[10px] truncate ${isSelected ? 'text-slate-800 font-bold' : mutedTextCls
                                  }`}
                              >
                                {sheet.categoryLabel}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${isSelected
                                ? 'bg-slate-950 text-amber-300'
                                : allScored
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-300'
                                }`}
                            >
                              {allScored && <CheckCircle2 className="w-3 h-3" />}
                              {sheet.scoredCount}/{sheet.totalRegistered}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Score Entry Table */}
          <div className={`lg:col-span-8 rounded-2xl p-4 sm:p-5 space-y-4 ${cardCls}`}>
            {/* Take Trial / Select Roster Athletes for an Event */}
            <div
              className={`rounded-xl border p-3 space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                    Take Trial: Select Athletes &amp; Add Event
                  </div>
                  <p className={`text-[11px] ${mutedTextCls}`}>
                    Pick the Age Group &amp; Trial Event, check the athletes taking this trial, and add them to the sheet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTrialAssignDrawer((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer shrink-0"
                >
                  {showTrialAssignDrawer ? 'Close Picker' : '+ Select Athletes for Trial'}
                </button>
              </div>

              {(showTrialAssignDrawer || !resolvedScoreSheet) && meetAthletes.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-800/60">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={trialAssignSex}
                      onChange={(e) => {
                        setTrialAssignSex(e.target.value as SexGroup);
                        setTrialAssignAthleteIds([]);
                      }}
                      className={`rounded-xl px-2.5 py-2 text-xs font-bold ${inputCls}`}
                    >
                      <option value="male">Boys / Men</option>
                      <option value="female">Girls / Women</option>
                    </select>
                    <select
                      value={trialAssignDivision}
                      onChange={(e) => {
                        setTrialAssignDivision(e.target.value as AgeDivision);
                        setTrialAssignAthleteIds([]);
                      }}
                      className={`rounded-xl px-2.5 py-2 text-xs font-bold ${inputCls}`}
                    >
                      {AGE_DIVISIONS.map((d) => (
                        <option key={`ta-div-${d.id}`} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={trialAssignEventId}
                      onChange={(e) => setTrialAssignEventId(e.target.value)}
                      className={`rounded-xl px-2.5 py-2 text-xs font-bold ${inputCls}`}
                    >
                      {trialAssignCompatibleEvents.map((evt) => (
                        <option key={`ta-evt-${evt.id}`} value={evt.id}>
                          {getTrialEventDisplayName(evt)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {trialAssignGroupAthletes.length === 0 ? (
                    <div className={`text-xs py-2 ${mutedTextCls}`}>
                      No athletes in {COMPETITION_GROUPS_INFO[trialAssignCategory].label} yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span>
                          {COMPETITION_GROUPS_INFO[trialAssignCategory].label} ({trialAssignGroupAthletes.length})
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setTrialAssignAthleteIds(trialAssignGroupAthletes.map((a) => a.id))
                            }
                            className="text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            Select All
                          </button>
                          {trialAssignAthleteIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setTrialAssignAthleteIds([])}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
                        {trialAssignGroupAthletes.map((ath) => {
                          const checked = trialAssignAthleteIds.includes(ath.id);
                          const alreadyInEvent = ath.selectedEventIds.includes(trialAssignEventId);
                          return (
                            <label
                              key={`ta-ath-${ath.id}`}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                                checked
                                  ? 'bg-emerald-500/15 border-emerald-500/40'
                                  : isLight
                                    ? 'bg-white border-slate-200'
                                    : 'bg-slate-900 border-slate-800'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setTrialAssignAthleteIds((prev) =>
                                      prev.includes(ath.id)
                                        ? prev.filter((id) => id !== ath.id)
                                        : [...prev, ath.id]
                                    )
                                  }
                                  className="rounded accent-emerald-500"
                                />
                                <span className="font-bold truncate">{ath.fullName}</span>
                              </span>
                              {alreadyInEvent && (
                                <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                                  In Event
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={trialAssignAthleteIds.length === 0}
                        onClick={handleStartTrialForSelected}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40"
                      >
                        Add {trialAssignAthleteIds.length} Selected Athlete(s) to Trial &amp; Open Sheet
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {!resolvedScoreSheet ? (
              <div className={`py-8 text-center text-sm ${mutedTextCls}`}>
                Select or add athletes to an event sheet above to record marks.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${resolvedScoreSheet.sex === 'female'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                          }`}
                      >
                        {resolvedScoreSheet.categoryLabel}
                      </span>
                      <span className="text-[11px] font-bold text-amber-400">
                        {resolvedScoreSheet.scoredCount} of {resolvedScoreSheet.totalRegistered} Ranked
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mt-1">
                      {resolvedScoreSheet.eventName}
                    </h3>
                    {resolvedScoreSheet.implementOrHurdleLabel && (
                      <p className="text-xs text-amber-300 font-semibold mt-0.5">
                        Spec: {resolvedScoreSheet.implementOrHurdleLabel}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {resolvedScoreSheet.unit === 'seconds' && resolvedScoreSheet.rows.length > 0 && (() => {
                      const allFat = resolvedScoreSheet.rows.every(
                        (r) => (r.timingMethod || 'FAT') === 'FAT'
                      );
                      const allHand = resolvedScoreSheet.rows.every(
                        (r) => r.timingMethod === 'hand'
                      );
                      return (
                        <div className="col-span-2 sm:col-span-1 inline-flex items-center rounded-xl border border-slate-700 bg-slate-950/60 p-0.5 text-[11px] font-bold">
                          <span className={`px-2 ${mutedTextCls}`}>All Timing:</span>
                          <button
                            type="button"
                            onClick={() => handleSetAllTimingForSheet(resolvedScoreSheet, 'FAT')}
                            className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                              allFat
                                ? 'bg-amber-400 text-slate-950 font-black'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            FAT
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllTimingForSheet(resolvedScoreSheet, 'hand')}
                            className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                              allHand
                                ? 'bg-sky-400 text-slate-950 font-black'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Hand
                          </button>
                        </div>
                      );
                    })()}
                    {(() => {
                      const maxSlots = Math.max(
                        sheetExtraSlots[resolvedScoreSheet.sheetKey] ?? 0,
                        ...resolvedScoreSheet.rows.map(
                          (r) => r.entry?.attempts?.length ?? 0
                        )
                      );
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const key = resolvedScoreSheet.sheetKey;
                              const nextCount =
                                maxSlots === 0
                                  ? resolvedScoreSheet.unit === 'meters'
                                    ? 3
                                    : 2
                                  : maxSlots + 1;
                              const now = new Date().toISOString();
                              for (const r of resolvedScoreSheet.rows) {
                                const existingAtts = r.entry?.attempts ?? [];
                                const base = Array.from({ length: nextCount }, (_, i) => {
                                  if (i < existingAtts.length) return existingAtts[i] ?? null;
                                  if (i === 0 && existingAtts.length === 0 && r.entry?.rawMark) {
                                    return r.entry.rawMark;
                                  }
                                  return null;
                                });
                                db.saveTrialPerformance({
                                  id: r.entry?.id || generateId('trial-perf'),
                                  meetId: activeMeet.id,
                                  trialAthleteId: r.athlete.id,
                                  eventId: resolvedScoreSheet.eventId,
                                  competitionCategory: resolvedScoreSheet.competitionCategory,
                                  attempts: base,
                                  rawMark: r.entry?.rawMark,
                                  timingMethod: r.entry?.timingMethod ?? 'FAT',
                                  windMps: r.entry?.windMps,
                                  status: r.entry?.status ?? 'OK',
                                  notes: r.entry?.notes,
                                  updatedAt: now,
                                });
                              }
                              setTrialPerformances(db.getTrialPerformances());
                              setSheetExtraSlots((prev) => {
                                const next = { ...prev };
                                delete next[key];
                                return next;
                              });
                            }}
                            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-black cursor-pointer active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {maxSlots === 0
                              ? 'Enable Multi-Attempts'
                              : `Add Round A${maxSlots + 1} (All)`}
                          </button>
                          {maxSlots >= 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const key = resolvedScoreSheet.sheetKey;
                                const now = new Date().toISOString();
                                for (const r of resolvedScoreSheet.rows) {
                                  const existingAtts = r.entry?.attempts ?? [];
                                  if (existingAtts.length < 2) continue;
                                  const trimmed = existingAtts.slice(0, existingAtts.length - 1);
                                  if (trimmed.length <= 1) {
                                    const rem = trimmed[0];
                                    const hasNum = typeof rem === 'number' && Number.isFinite(rem) && rem > 0;
                                    db.saveTrialPerformance({
                                      id: r.entry?.id || generateId('trial-perf'),
                                      meetId: activeMeet.id,
                                      trialAthleteId: r.athlete.id,
                                      eventId: resolvedScoreSheet.eventId,
                                      competitionCategory: resolvedScoreSheet.competitionCategory,
                                      attempts: [],
                                      rawMark: hasNum ? rem : undefined,
                                      timingMethod: r.entry?.timingMethod ?? 'FAT',
                                      windMps: r.entry?.windMps,
                                      status: r.entry?.status ?? 'OK',
                                      notes: r.entry?.notes,
                                      updatedAt: now,
                                    });
                                  } else {
                                    const valid = trimmed.filter(
                                      (n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
                                    );
                                    const best =
                                      valid.length > 0
                                        ? resolvedScoreSheet.measurementDirection === 'lower_is_better'
                                          ? Math.min(...valid)
                                          : Math.max(...valid)
                                        : undefined;
                                    db.saveTrialPerformance({
                                      id: r.entry?.id || generateId('trial-perf'),
                                      meetId: activeMeet.id,
                                      trialAthleteId: r.athlete.id,
                                      eventId: resolvedScoreSheet.eventId,
                                      competitionCategory: resolvedScoreSheet.competitionCategory,
                                      attempts: trimmed,
                                      rawMark: best,
                                      timingMethod: r.entry?.timingMethod ?? 'FAT',
                                      windMps: r.entry?.windMps,
                                      status: r.entry?.status ?? 'OK',
                                      notes: r.entry?.notes,
                                      updatedAt: now,
                                    });
                                  }
                                }
                                setDraftMarks({});
                                setTrialPerformances(db.getTrialPerformances());
                                setSheetExtraSlots((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                              }}
                              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-black cursor-pointer active:scale-95"
                              title="Remove last attempt round from all athletes (keeps at least 1 attempt)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove Round (All)
                            </button>
                          )}
                        </>
                      );
                    })()}
                    <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-950/60 p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setScoreInputMode('compact')}
                        className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                          scoreInputMode === 'compact'
                            ? 'bg-emerald-500 text-slate-950 font-black'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Compact
                      </button>
                      <button
                        type="button"
                        onClick={() => setScoreInputMode('cards')}
                        className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                          scoreInputMode === 'cards'
                            ? 'bg-emerald-500 text-slate-950 font-black'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Cards
                      </button>
                    </div>
                    {activeGroupAthletesOrdered.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReorderPickedIds([]);
                          setIsReorderModalOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-black cursor-pointer active:scale-95"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                        Reorder {resolvedScoreSheet.categoryShortLabel} (1, 2, 3)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDraftMarks({});
                        setFocusedResultSheetKey(resolvedScoreSheet.sheetKey);
                        setResultsViewMode('single');
                        setSubView('results');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      View Ranked Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPrintModal(
                          activeMeet,
                          allRankedSheets,
                          resolvedScoreSheet.sheetKey
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl border border-slate-700 hover:border-amber-400 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print 1 Page
                    </button>
                  </div>
                </div>

                <p className={`text-[11px] ${mutedTextCls}`}>
                  Drag &amp; drop (or use arrows) to arrange athletes in your preferred entry order — rows stay fixed while entering marks, and the final report automatically sorts Rank #1 to last.
                </p>

                <div className="space-y-2.5">
                  {scoreEntryRows.map((row, rowIdx) => {
                    const draftKey = `${row.athlete.id}::${resolvedScoreSheet.eventId}`;
                    const draft = draftMarks[draftKey] || {};
                    const isField = resolvedScoreSheet.unit === 'meters';
                    const sheetMinSlots = sheetExtraSlots[resolvedScoreSheet.sheetKey] ?? 0;
                    const existingAttempts = row.entry?.attempts ?? [];
                    const slotCount = Math.max(sheetMinSlots, existingAttempts.length);
                    const hasMultipleAttempts = slotCount >= 2;

                    // Preserve first rawMark as Attempt 1 visually if multi-attempt sheet expanded
                    const resolvedAttemptsBase: Array<number | null> = Array.from(
                      { length: slotCount },
                      (_, idx) => {
                        if (idx < existingAttempts.length) {
                          return existingAttempts[idx] ?? null;
                        }
                        if (idx === 0 && existingAttempts.length === 0 && row.entry?.rawMark) {
                          return row.entry.rawMark;
                        }
                        return null;
                      }
                    );

                    const savedMarkString =
                      row.bestMark !== undefined && row.bestMark > 0
                        ? resolvedScoreSheet.unit === 'points'
                          ? String(Math.round(row.bestMark))
                          : resolvedScoreSheet.unit === 'seconds' && row.bestMark >= 60
                            ? formatTrialMark(row.bestMark, 'seconds', 'OK')
                            : String(row.bestMark)
                        : '';

                    const displayMarkVal =
                      draft.mark !== undefined ? draft.mark : savedMarkString;
                    const displayWindVal =
                      draft.wind !== undefined
                        ? draft.wind
                        : row.entry?.windMps !== undefined
                          ? String(row.entry.windMps)
                          : '';

                    // Live preview WA points even from unsaved draft if valid
                    const previewNumeric =
                      draft.mark !== undefined
                        ? parseTrialMarkInput(draft.mark, resolvedScoreSheet.unit)
                        : row.bestMark;
                    const previewEval =
                      previewNumeric && row.status === 'OK'
                        ? evaluateCategoryPerformance(
                          resolvedScoreSheet.eventCode,
                          previewNumeric,
                          resolvedScoreSheet.competitionCategory,
                          row.windMps,
                          row.timingMethod || 'FAT'
                        )
                        : undefined;

                    const canEditMark = row.status === 'OK' || row.status === 'DQ';
                    const preservedActiveStatus: TrialPerformanceStatus =
                      row.status === 'DQ' ? 'DQ' : 'OK';

                    const commitSingleMark = (rawStr: string) => {
                      const trimmed = rawStr.trim();
                      setDraftMarks((prev) => {
                        const next = { ...prev };
                        if (next[draftKey]) {
                          const rest = { ...next[draftKey] };
                          delete rest.mark;
                          next[draftKey] = rest;
                        }
                        return next;
                      });
                      if (!trimmed) {
                        commitPerformanceUpdate(resolvedScoreSheet, row, {
                          attempts: [],
                          clearMark: true,
                        });
                        return;
                      }
                      const parsed = parseTrialMarkInput(trimmed, resolvedScoreSheet.unit);
                      if (parsed !== undefined) {
                        commitPerformanceUpdate(resolvedScoreSheet, row, {
                          attempts: [],
                          rawMark: parsed,
                          status: preservedActiveStatus,
                        });
                      }
                    };

                    const commitAttemptSlot = (slotIdx: number, valStr: string) => {
                      const nextArr = [...resolvedAttemptsBase];
                      for (let i = 0; i < nextArr.length; i++) {
                        const slotDraft = draft.attempts?.[i];
                        if (slotDraft !== undefined && i !== slotIdx) {
                          nextArr[i] = slotDraft.trim()
                            ? parseTrialMarkInput(slotDraft, resolvedScoreSheet.unit) ?? null
                            : null;
                        }
                      }
                      nextArr[slotIdx] = valStr.trim()
                        ? parseTrialMarkInput(valStr, resolvedScoreSheet.unit) ?? null
                        : null;

                      setDraftMarks((prev) => {
                        const next = { ...prev };
                        if (next[draftKey]) {
                          const rest = { ...next[draftKey] };
                          delete rest.attempts;
                          delete rest.mark;
                          next[draftKey] = rest;
                        }
                        return next;
                      });

                      commitPerformanceUpdate(resolvedScoreSheet, row, {
                        attempts: nextArr,
                        status: preservedActiveStatus,
                      });
                    };

                    const handleAddAttemptForAthlete = () => {
                      const nextLen = Math.max(2, slotCount + 1);
                      const nextArr = Array.from({ length: nextLen }, (_, idx) => {
                        const slotDraft = draft.attempts?.[idx];
                        if (slotDraft !== undefined) {
                          return slotDraft.trim()
                            ? parseTrialMarkInput(slotDraft, resolvedScoreSheet.unit) ?? null
                            : null;
                        }
                        if (idx < resolvedAttemptsBase.length) {
                          return resolvedAttemptsBase[idx];
                        }
                        if (idx === 0 && existingAttempts.length === 0 && row.entry?.rawMark) {
                          return row.entry.rawMark;
                        }
                        return null;
                      });
                      setDraftMarks((prev) => {
                        const next = { ...prev };
                        if (next[draftKey]) {
                          const rest = { ...next[draftKey] };
                          delete rest.attempts;
                          delete rest.mark;
                          next[draftKey] = rest;
                        }
                        return next;
                      });
                      commitPerformanceUpdate(resolvedScoreSheet, row, {
                        attempts: nextArr,
                        status: preservedActiveStatus,
                      });
                    };

                    const handleDeleteAttemptAt = (targetIdx: number) => {
                      if (slotCount <= 1) return;
                      const currentArr = resolvedAttemptsBase.map((val, idx) => {
                        const slotDraft = draft.attempts?.[idx];
                        if (slotDraft !== undefined) {
                          return slotDraft.trim()
                            ? parseTrialMarkInput(slotDraft, resolvedScoreSheet.unit) ?? null
                            : null;
                        }
                        return val;
                      });
                      const trimmedArr = currentArr.filter((_, idx) => idx !== targetIdx);
                      setDraftMarks((prev) => {
                        const next = { ...prev };
                        if (next[draftKey]) {
                          const rest = { ...next[draftKey] };
                          delete rest.attempts;
                          delete rest.mark;
                          next[draftKey] = rest;
                        }
                        return next;
                      });
                      if (trimmedArr.length <= 1) {
                        const remaining = trimmedArr[0];
                        commitPerformanceUpdate(resolvedScoreSheet, row, {
                          attempts: [],
                          rawMark:
                            typeof remaining === 'number' && Number.isFinite(remaining)
                              ? remaining
                              : undefined,
                          clearMark: !(typeof remaining === 'number' && Number.isFinite(remaining)),
                          status: preservedActiveStatus,
                        });
                      } else {
                        commitPerformanceUpdate(resolvedScoreSheet, row, {
                          attempts: trimmedArr,
                          status: preservedActiveStatus,
                        });
                      }
                    };

                    const commitWind = (wStr: string) => {
                      const wNum = wStr.trim() ? Number(wStr.trim()) : undefined;
                      setDraftMarks((prev) => {
                        const next = { ...prev };
                        if (next[draftKey]) {
                          const rest = { ...next[draftKey] };
                          delete rest.wind;
                          next[draftKey] = rest;
                        }
                        return next;
                      });
                      commitPerformanceUpdate(resolvedScoreSheet, row, {
                        windMps: wNum !== undefined && Number.isFinite(wNum) ? wNum : undefined,
                      });
                    };

                    const isFlashed = savedFlashKey === draftKey;
                    const isDragged = draggedAthleteId === row.athlete.id;
                    const isDropTarget =
                      dragOverAthleteId === row.athlete.id &&
                      draggedAthleteId !== null &&
                      draggedAthleteId !== row.athlete.id;

                    return (
                      <div
                        key={row.athlete.id}
                        draggable
                        onDragStart={(e) => {
                          const targetTag = (e.target as HTMLElement)?.tagName;
                          if (targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA') {
                            e.preventDefault();
                            return;
                          }
                          setDraggedAthleteId(row.athlete.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', row.athlete.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverAthleteId !== row.athlete.id) {
                            setDragOverAthleteId(row.athlete.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverAthleteId === row.athlete.id) {
                            setDragOverAthleteId(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromId = draggedAthleteId || e.dataTransfer.getData('text/plain');
                          if (fromId) {
                            handleReorderScoreRow(fromId, row.athlete.id);
                          }
                          setDraggedAthleteId(null);
                          setDragOverAthleteId(null);
                        }}
                        onDragEnd={() => {
                          setDraggedAthleteId(null);
                          setDragOverAthleteId(null);
                        }}
                        className={`rounded-xl border transition-all ${
                          scoreInputMode === 'compact'
                            ? 'px-2.5 py-2 flex flex-col gap-1.5'
                            : 'p-3.5 sm:p-3 flex flex-col gap-3 sm:gap-2.5'
                        } ${
                          isDropTarget
                            ? 'border-amber-400 ring-2 ring-amber-400/50 scale-[1.01]'
                            : isDragged
                              ? 'opacity-50 border-sky-400'
                              : isFlashed
                                ? 'bg-emerald-500/20 border-emerald-400'
                                : row.rank === 1
                                  ? isLight
                                    ? 'bg-amber-50 border-amber-300'
                                    : 'bg-amber-500/10 border-amber-500/40'
                                  : isLight
                                    ? 'bg-slate-50 border-slate-200'
                                    : 'bg-slate-950/70 border-slate-800'
                        }`}
                      >
                        {scoreInputMode === 'compact' ? (
                          <>
                            {/* Compact Testing-Zone-Style Header: Full Name + Rank/Pts + Quick Actions */}
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <span
                                  title="Drag to reorder"
                                  className={`hidden sm:inline-flex p-0.5 cursor-grab active:cursor-grabbing ${mutedTextCls} hover:text-amber-400 shrink-0`}
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>
                                <span
                                  className={`min-w-[1.8rem] text-center px-1.5 py-0.5 rounded text-[11px] font-black shrink-0 ${
                                    row.rank === 1
                                      ? 'bg-amber-400 text-slate-950'
                                      : row.rank === 2
                                        ? 'bg-slate-300 text-slate-900'
                                        : row.rank === 3
                                          ? 'bg-orange-400 text-slate-950'
                                          : row.rank !== null
                                            ? 'bg-slate-800 text-slate-100'
                                            : 'bg-slate-800/60 text-slate-400'
                                  }`}
                                >
                                  {row.rank !== null ? `#${row.rankDisplay}` : row.rankDisplay}
                                </span>
                                {editingScoreNameId === row.athlete.id ? (
                                  <div className="flex items-center gap-1 flex-1 min-w-0">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editingScoreNameValue}
                                      onChange={(e) => setEditingScoreNameValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleSaveInlineAthleteName(row.athlete);
                                        if (e.key === 'Escape') setEditingScoreNameId(null);
                                      }}
                                      className={`flex-1 min-w-0 px-2 py-0.5 rounded text-xs font-bold ${inputCls}`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSaveInlineAthleteName(row.athlete)}
                                      aria-label="Save athlete name"
                                      className="p-1 rounded bg-emerald-500 text-slate-950 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingScoreNameId(null)}
                                      aria-label="Cancel rename"
                                      className="p-1 rounded bg-slate-700 text-slate-200 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <span className="font-extrabold text-sm truncate">
                                      {row.athlete.fullName}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingScoreNameId(row.athlete.id);
                                        setEditingScoreNameValue(row.athlete.fullName);
                                      }}
                                      title="Edit athlete name"
                                      aria-label={`Edit name for ${row.athlete.fullName}`}
                                      className={`p-0.5 rounded hover:text-amber-400 cursor-pointer shrink-0 ${mutedTextCls}`}
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                                {row.athlete.dateOfBirth?.trim() && (
                                  <span className="hidden sm:inline font-mono text-[10px] font-bold text-amber-400 shrink-0">
                                    {formatDobDisplay(row.athlete.dateOfBirth)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {isFlashed && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-black text-[10px]">
                                    ✓
                                  </span>
                                )}
                                {previewEval && previewEval.waPoints > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold text-[10px] tabular-nums">
                                    {previewEval.waPoints}p
                                  </span>
                                )}
                                {hasMultipleAttempts && row.status === 'OK' && row.bestMark !== undefined && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-mono font-black text-[10px]">
                                    {row.bestMarkFormatted}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={!canEditMark}
                                  onClick={handleAddAttemptForAthlete}
                                  title="Add extra attempt"
                                  className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-300 text-[10px] font-black cursor-pointer disabled:opacity-40"
                                >
                                  +Att
                                </button>
                                <button
                                  type="button"
                                  disabled={rowIdx === 0}
                                  onClick={() => handleMoveScoreRowStep(row.athlete.id, -1)}
                                  aria-label={`Move ${row.athlete.fullName} up`}
                                  className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={rowIdx === scoreEntryRows.length - 1}
                                  onClick={() => handleMoveScoreRowStep(row.athlete.id, 1)}
                                  aria-label={`Move ${row.athlete.fullName} down`}
                                  className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Compact Testing-Zone-Style Entry Bar */}
                            {hasMultipleAttempts ? (
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                                  {resolvedAttemptsBase.map((attVal, idx) => {
                                    const slotDraftStr = draft.attempts?.[idx];
                                    const slotValStr =
                                      slotDraftStr !== undefined
                                        ? slotDraftStr
                                        : attVal != null
                                          ? resolvedScoreSheet.unit === 'points'
                                            ? String(Math.round(attVal))
                                            : resolvedScoreSheet.unit === 'seconds' && attVal >= 60
                                              ? formatTrialMark(attVal, 'seconds', 'OK')
                                              : String(attVal)
                                          : '';
                                    return (
                                      <div key={`c-att-${idx}`} className="relative">
                                        <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 mb-0.5 px-0.5">
                                          <span>A{idx + 1}</span>
                                          {slotCount > 1 && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteAttemptAt(idx)}
                                              aria-label={`Delete Attempt ${idx + 1}`}
                                              className="text-rose-400 hover:text-rose-300 font-black cursor-pointer"
                                            >
                                              &times;
                                            </button>
                                          )}
                                        </div>
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          disabled={!canEditMark}
                                          value={slotValStr}
                                          onChange={(e) =>
                                            setDraftMarks((p) => ({
                                              ...p,
                                              [draftKey]: {
                                                ...p[draftKey],
                                                attempts: {
                                                  ...(p[draftKey]?.attempts || {}),
                                                  [idx]: e.target.value,
                                                },
                                              },
                                            }))
                                          }
                                          data-score-input="true"
                                          enterKeyHint="next"
                                          onBlur={(e) => commitAttemptSlot(idx, e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              const el = e.currentTarget;
                                              commitAttemptSlot(idx, el.value);
                                              requestAnimationFrame(() => focusNextAthleteScoreInput(el));
                                            }
                                          }}
                                          placeholder={`A${idx + 1}`}
                                          className={`w-full px-2 h-9 rounded-lg text-sm font-mono font-bold ${inputCls} disabled:opacity-40`}
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {resolvedScoreSheet.isWindApplicable && (
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={displayWindVal}
                                      onChange={(e) =>
                                        setDraftMarks((p) => ({
                                          ...p,
                                          [draftKey]: { ...p[draftKey], wind: e.target.value },
                                        }))
                                      }
                                      onBlur={(e) => commitWind(e.target.value)}
                                      placeholder="Wind"
                                      className={`w-16 px-2 h-9 rounded-lg text-xs font-mono ${inputCls}`}
                                    />
                                  )}
                                  {resolvedScoreSheet.unit === 'seconds' && (
                                    <select
                                      value={row.timingMethod || 'FAT'}
                                      onChange={(e) =>
                                        commitPerformanceUpdate(resolvedScoreSheet, row, {
                                          timingMethod: e.target.value as TimingMethod,
                                        })
                                      }
                                      className={`h-9 px-2 rounded-lg text-xs font-bold ${inputCls}`}
                                    >
                                      <option value="FAT">FAT</option>
                                      <option value="hand">Hand</option>
                                    </select>
                                  )}
                                  <select
                                    value={row.status}
                                    onChange={(e) =>
                                      commitPerformanceUpdate(resolvedScoreSheet, row, {
                                        status: e.target.value as TrialPerformanceStatus,
                                      })
                                    }
                                    className={`h-9 px-2 rounded-lg text-xs font-bold ${inputCls}`}
                                  >
                                    <option value="OK">OK</option>
                                    <option value="DNS">DNS</option>
                                    <option value="DNF">DNF</option>
                                    <option value="DQ">DQ</option>
                                    <option value="NM">NM</option>
                                  </select>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!canEditMark}
                                  value={displayMarkVal}
                                  onChange={(e) =>
                                    setDraftMarks((p) => ({
                                      ...p,
                                      [draftKey]: { ...p[draftKey], mark: e.target.value },
                                    }))
                                  }
                                  data-score-input="true"
                                  enterKeyHint="next"
                                  onBlur={(e) => commitSingleMark(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const el = e.currentTarget;
                                      commitSingleMark(el.value);
                                      requestAnimationFrame(() => focusNextAthleteScoreInput(el));
                                    }
                                  }}
                                  placeholder={
                                    resolvedScoreSheet.unit === 'seconds'
                                      ? '11.12'
                                      : isField
                                        ? '6.45'
                                        : '1450'
                                  }
                                  className={`flex-1 min-w-[76px] px-2.5 h-10 rounded-lg text-sm font-mono font-black ${inputCls} disabled:opacity-40`}
                                />
                                {resolvedScoreSheet.isWindApplicable && (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={displayWindVal}
                                    onChange={(e) =>
                                      setDraftMarks((p) => ({
                                        ...p,
                                        [draftKey]: { ...p[draftKey], wind: e.target.value },
                                      }))
                                    }
                                    onBlur={(e) => commitWind(e.target.value)}
                                    placeholder="+0.8"
                                    className={`w-14 px-2 h-10 rounded-lg text-xs font-mono ${inputCls}`}
                                  />
                                )}
                                {resolvedScoreSheet.unit === 'seconds' && (
                                  <select
                                    value={row.timingMethod || 'FAT'}
                                    onChange={(e) =>
                                      commitPerformanceUpdate(resolvedScoreSheet, row, {
                                        timingMethod: e.target.value as TimingMethod,
                                      })
                                    }
                                    className={`h-10 px-1.5 rounded-lg text-xs font-bold shrink-0 ${inputCls}`}
                                  >
                                    <option value="FAT">FAT</option>
                                    <option value="hand">Hand</option>
                                  </select>
                                )}
                                <select
                                  value={row.status}
                                  onChange={(e) =>
                                    commitPerformanceUpdate(resolvedScoreSheet, row, {
                                      status: e.target.value as TrialPerformanceStatus,
                                    })
                                  }
                                  className={`h-10 px-1.5 rounded-lg text-xs font-bold shrink-0 ${inputCls}`}
                                >
                                  <option value="OK">OK</option>
                                  <option value="DNS">DNS</option>
                                  <option value="DNF">DNF</option>
                                  <option value="DQ">DQ</option>
                                  <option value="NM">NM</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={!canEditMark}
                                  onClick={() => commitSingleMark(displayMarkVal)}
                                  aria-label={`Save mark for ${row.athlete.fullName}`}
                                  className="h-10 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95 disabled:opacity-40"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                title="Drag to reorder athlete"
                                className={`p-1 rounded-md cursor-grab active:cursor-grabbing ${mutedTextCls} hover:text-amber-400`}
                              >
                                <GripVertical className="w-4 h-4" />
                              </span>
                              <div className="flex flex-col">
                                <button
                                  type="button"
                                  disabled={rowIdx === 0}
                                  onClick={() => handleMoveScoreRowStep(row.athlete.id, -1)}
                                  title="Move up"
                                  aria-label={`Move ${row.athlete.fullName} up`}
                                  className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={rowIdx === scoreEntryRows.length - 1}
                                  onClick={() => handleMoveScoreRowStep(row.athlete.id, 1)}
                                  title="Move down"
                                  aria-label={`Move ${row.athlete.fullName} down`}
                                  className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronDown className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <span
                              className={`min-w-[2.5rem] text-center px-2 py-1 rounded-lg text-xs font-black ${row.rank === 1
                                ? 'bg-amber-400 text-slate-950'
                                : row.rank === 2
                                  ? 'bg-slate-300 text-slate-900'
                                  : row.rank === 3
                                    ? 'bg-orange-400 text-slate-950'
                                    : row.rank !== null
                                      ? 'bg-slate-800 text-slate-100'
                                      : 'bg-slate-800/60 text-slate-400'
                                }`}
                            >
                              {row.rank !== null ? `#${row.rankDisplay}` : row.rankDisplay}
                            </span>
                            {row.athlete.dateOfBirth?.trim() && (
                              <span className="font-mono text-xs font-bold text-amber-400">
                                DOB: {formatDobDisplay(row.athlete.dateOfBirth)}
                              </span>
                            )}
                            {editingScoreNameId === row.athlete.id ? (
                              <div className="flex items-center gap-1 min-w-0">
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingScoreNameValue}
                                  onChange={(e) => setEditingScoreNameValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveInlineAthleteName(row.athlete);
                                    if (e.key === 'Escape') setEditingScoreNameId(null);
                                  }}
                                  className={`px-2 py-0.5 rounded text-xs font-bold ${inputCls}`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveInlineAthleteName(row.athlete)}
                                  aria-label="Save athlete name"
                                  className="p-1 rounded bg-emerald-500 text-slate-950 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingScoreNameId(null)}
                                  aria-label="Cancel rename"
                                  className="p-1 rounded bg-slate-700 text-slate-200 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="font-extrabold text-sm sm:text-sm truncate">
                                  {row.athlete.fullName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingScoreNameId(row.athlete.id);
                                    setEditingScoreNameValue(row.athlete.fullName);
                                  }}
                                  title="Edit athlete name"
                                  aria-label={`Edit name for ${row.athlete.fullName}`}
                                  className={`p-0.5 rounded hover:text-amber-400 cursor-pointer shrink-0 ${mutedTextCls}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {resolveDisplayClub(row.athlete.clubOrSquad) && (
                              <span className={`hidden sm:inline text-[11px] truncate ${mutedTextCls}`}>
                                • {resolveDisplayClub(row.athlete.clubOrSquad)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {isFlashed && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-black text-[11px]">
                                Saved &amp; Ranked ✓
                              </span>
                            )}
                            {row.status === 'DQ' && row.bestMark !== undefined && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono font-black text-[11px]">
                                DQ ({formatTrialMark(row.bestMark, resolvedScoreSheet.unit, 'OK')})
                              </span>
                            )}
                            {hasMultipleAttempts && row.status === 'OK' && row.bestMark !== undefined && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-300 font-mono font-black text-[11px]">
                                Best: {row.bestMarkFormatted}
                              </span>
                            )}
                            {previewEval && previewEval.waPoints > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-[11px]">
                                {previewEval.waPoints} pts
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={!canEditMark}
                              onClick={handleAddAttemptForAthlete}
                              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-[11px] font-black cursor-pointer active:scale-95 disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                              {hasMultipleAttempts ? `Add A${slotCount + 1}` : '+ Attempt'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-2 items-end">
                          {hasMultipleAttempts ? (
                            <>
                              {resolvedAttemptsBase.map((attVal, idx) => {
                                const slotDraftStr = draft.attempts?.[idx];
                                const slotValStr =
                                  slotDraftStr !== undefined
                                    ? slotDraftStr
                                    : attVal != null
                                      ? resolvedScoreSheet.unit === 'points'
                                        ? String(Math.round(attVal))
                                        : resolvedScoreSheet.unit === 'seconds' && attVal >= 60
                                          ? formatTrialMark(attVal, 'seconds', 'OK')
                                          : String(attVal)
                                      : '';

                                return (
                                  <div key={`att-slot-${idx}`} className="col-span-1 sm:col-span-3">
                                    <div className="flex items-center justify-between mb-0.5">
                                      <label className={`text-[10px] font-bold ${mutedTextCls}`}>
                                        Attempt {idx + 1} (
                                        {resolvedScoreSheet.unit === 'seconds'
                                          ? 's'
                                          : isField
                                            ? 'm'
                                            : 'pts'}
                                        )
                                      </label>
                                      {slotCount > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteAttemptAt(idx)}
                                          title={`Delete Attempt ${idx + 1} (keeps at least 1 attempt)`}
                                          aria-label={`Delete Attempt ${idx + 1}`}
                                          className="text-rose-400 hover:text-rose-300 text-xs font-black px-1 cursor-pointer"
                                        >
                                          &times;
                                        </button>
                                      )}
                                    </div>
                                    <div className="flex items-stretch gap-1">
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        disabled={!canEditMark}
                                        value={slotValStr}
                                        onChange={(e) =>
                                          setDraftMarks((p) => ({
                                            ...p,
                                            [draftKey]: {
                                              ...p[draftKey],
                                              attempts: {
                                                ...(p[draftKey]?.attempts || {}),
                                                [idx]: e.target.value,
                                              },
                                            },
                                          }))
                                        }
                                        data-score-input="true"
                                        enterKeyHint="next"
                                        onBlur={(e) => commitAttemptSlot(idx, e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            const el = e.currentTarget;
                                            commitAttemptSlot(idx, el.value);
                                            requestAnimationFrame(() => focusNextAthleteScoreInput(el));
                                          }
                                        }}
                                        placeholder={
                                          resolvedScoreSheet.unit === 'seconds'
                                            ? 'sec'
                                            : isField
                                              ? 'm'
                                              : 'pts'
                                        }
                                        className={`flex-1 min-w-0 px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-mono font-bold ${inputCls} disabled:opacity-40`}
                                      />
                                      <button
                                        type="button"
                                        disabled={!canEditMark}
                                        onClick={() => commitAttemptSlot(idx, slotValStr)}
                                        aria-label={`Save Attempt ${idx + 1} for ${row.athlete.fullName}`}
                                        className="sm:hidden px-2.5 min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95 disabled:opacity-40"
                                      >
                                        <Check className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </>
                          ) : (
                            <div className="col-span-2 sm:col-span-4">
                              <label className={`block text-[10px] font-bold mb-0.5 ${mutedTextCls}`}>
                                {resolvedScoreSheet.unit === 'seconds'
                                  ? row.status === 'DQ'
                                    ? 'Time Recorded (DQ)'
                                    : 'Time (sec or MM:SS.xx)'
                                  : isField
                                    ? row.status === 'DQ'
                                      ? 'Mark Recorded (DQ)'
                                      : 'Best Mark (m)'
                                    : 'Total Points'}
                              </label>
                              <div className="flex items-stretch gap-1.5">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!canEditMark}
                                  value={displayMarkVal}
                                  onChange={(e) =>
                                    setDraftMarks((p) => ({
                                      ...p,
                                      [draftKey]: { ...p[draftKey], mark: e.target.value },
                                    }))
                                  }
                                  data-score-input="true"
                                  enterKeyHint="next"
                                  onBlur={(e) => commitSingleMark(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const el = e.currentTarget;
                                      commitSingleMark(el.value);
                                      requestAnimationFrame(() => focusNextAthleteScoreInput(el));
                                    }
                                  }}
                                  placeholder={
                                    resolvedScoreSheet.unit === 'seconds'
                                      ? 'e.g. 11.12'
                                      : isField
                                        ? 'e.g. 6.45'
                                        : 'e.g. 1450'
                                  }
                                  className={`flex-1 min-w-0 px-3 min-h-[46px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-mono font-black ${inputCls} disabled:opacity-40`}
                                />
                                <button
                                  type="button"
                                  disabled={!canEditMark}
                                  onClick={() => commitSingleMark(displayMarkVal)}
                                  aria-label={`Save mark for ${row.athlete.fullName}`}
                                  className="sm:hidden px-3.5 min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 disabled:opacity-40"
                                >
                                  <Check className="w-4 h-4" />
                                  Save
                                </button>
                              </div>
                            </div>
                          )}

                          {resolvedScoreSheet.isWindApplicable && (
                            <div className="col-span-1 sm:col-span-2">
                              <label className={`block text-[10px] font-bold mb-0.5 ${mutedTextCls}`}>
                                Wind (m/s)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={displayWindVal}
                                onChange={(e) =>
                                  setDraftMarks((p) => ({
                                    ...p,
                                    [draftKey]: { ...p[draftKey], wind: e.target.value },
                                  }))
                                }
                                onBlur={(e) => commitWind(e.target.value)}
                                placeholder="+0.8"
                                className={`w-full px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-mono ${inputCls}`}
                              />
                            </div>
                          )}

                          {resolvedScoreSheet.unit === 'seconds' && (
                            <div className="col-span-1 sm:col-span-3">
                              <label className={`block text-[10px] font-bold mb-0.5 ${mutedTextCls}`}>
                                Timing
                              </label>
                              <select
                                value={row.timingMethod || 'FAT'}
                                onChange={(e) =>
                                  commitPerformanceUpdate(resolvedScoreSheet, row, {
                                    timingMethod: e.target.value as TimingMethod,
                                  })
                                }
                                className={`w-full px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-bold ${inputCls}`}
                              >
                                <option value="FAT">FAT (Auto)</option>
                                <option value="hand">Hand Timed</option>
                              </select>
                            </div>
                          )}

                          <div className="col-span-1 sm:col-span-2">
                            <label className={`block text-[10px] font-bold mb-0.5 ${mutedTextCls}`}>
                              Status
                            </label>
                            <select
                              value={row.status}
                              onChange={(e) =>
                                commitPerformanceUpdate(resolvedScoreSheet, row, {
                                  status: e.target.value as TrialPerformanceStatus,
                                })
                              }
                              className={`w-full px-2.5 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl sm:rounded-lg text-base sm:text-xs font-bold ${inputCls}`}
                            >
                              <option value="OK">OK (Legal)</option>
                              <option value="DNS">DNS</option>
                              <option value="DNF">DNF</option>
                              <option value="DQ">DQ</option>
                              <option value="NM">NM</option>
                            </select>
                          </div>
                        </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          SUB-VIEW 3: RANKED RESULT SHEETS (1 PAGE = 1 EVENT + 1 GROUP)
          ========================================================= */}
      {subView === 'results' && (
        <div className="space-y-4">
          {/* Controls Strip */}
          <div className={`rounded-2xl p-4 space-y-3 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                  {resultsReportMode === 'events'
                    ? 'Official Group-Wise Ranked Result Pages (1 Page = 1 Event + 1 Age Group)'
                    : resultsReportMode === 'athlete-summary'
                      ? 'Athlete Multi-Event Performance & Official Points Report'
                      : resultsReportMode === 'combined-standings'
                        ? 'Combined Total Points Standings (All Events Per Age Group)'
                        : 'U14 Triathlon A / B / C Comparison (50m → 60m Dash Conversion)'}
                </h3>
                <p className={`text-[11px] ${mutedTextCls}`}>
                  {resultsReportMode === 'events'
                    ? 'Every sheet contains ONLY athletes in that Age Group who registered for that exact event, automatically sorted Rank #1 to Last Performer.'
                    : resultsReportMode === 'athlete-summary'
                      ? 'Side-by-side matrix of each athlete’s performances across all their events with official WA / AFI points and total points.'
                      : resultsReportMode === 'combined-standings'
                        ? 'Official A4 report showing each athlete’s name, all contested events & points, and combined total points ranked #1 to last.'
                        : 'U14-only sheet converting 50m Sprint to 60m Dash and showing Triathlon A (+HJ), Triathlon B (+Back Throw), and Triathlon C (+600m) totals side-by-side.'}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="col-span-2 inline-flex flex-wrap rounded-xl border border-slate-700 bg-slate-950/60 p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setResultsReportMode('events')}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      resultsReportMode === 'events'
                        ? 'bg-amber-400 text-slate-950 font-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Event-Wise Sheets
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsReportMode('athlete-summary')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      resultsReportMode === 'athlete-summary'
                        ? 'bg-emerald-400 text-slate-950 font-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    Athlete Points Matrix
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultsReportMode('combined-standings')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      resultsReportMode === 'combined-standings'
                        ? 'bg-sky-400 text-slate-950 font-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Combined Points
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResultsReportMode('u14-triathlon');
                      if (resultsDivisionFilter !== 'all' && resultsDivisionFilter !== 'u14') {
                        setResultsDivisionFilter('all');
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                      resultsReportMode === 'u14-triathlon'
                        ? 'bg-indigo-400 text-slate-950 font-black'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    U14 Tri A/B/C
                  </button>
                </div>

                {resultsReportMode === 'events' && (
                  <button
                    type="button"
                    onClick={() =>
                      setResultsViewMode((m) => (m === 'stacked' ? 'single' : 'stacked'))
                    }
                    className={`px-3 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${isLight
                      ? 'border-slate-300 bg-white text-slate-800'
                      : 'border-slate-700 bg-slate-800 text-slate-100'
                      }`}
                  >
                    {resultsViewMode === 'stacked' ? 'Mode: All Pages' : 'Mode: 1 Page'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    resultsReportMode === 'events'
                      ? filteredResultSheets.length === 0
                      : resultsReportMode === 'u14-triathlon'
                        ? filteredU14TriathlonSheets.length === 0
                        : filteredSummarySheets.length === 0
                  }
                  onClick={() => {
                    if (resultsReportMode === 'events') {
                      onOpenPrintModal(activeMeet, allRankedSheets, null);
                    } else {
                      setIsSummaryPrintOpen(true);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] sm:min-h-0 sm:py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  <Printer className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  Print A4 Packet
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className={`w-4 h-4 absolute left-3 top-3 sm:top-2 ${mutedTextCls}`} />
                <input
                  type="text"
                  value={resultsSearch}
                  onChange={(e) => setResultsSearch(e.target.value)}
                  placeholder="Search event, age group, or athlete..."
                  className={`w-full pl-9 pr-3 min-h-[44px] sm:min-h-0 sm:py-1.5 rounded-xl text-base sm:text-xs font-medium ${inputCls}`}
                />
              </div>

              <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-slate-950/50 border border-slate-800 rounded-xl p-1 text-[11px] font-bold">
                {(
                  [
                    ['all', 'All'],
                    ['male', 'Boys / Men'],
                    ['female', 'Girls / Women'],
                  ] as const
                ).map(([sec, label]) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setResultsSectionFilter(sec)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 sm:py-1 rounded-lg cursor-pointer transition-colors ${resultsSectionFilter === sec
                      ? sec === 'female'
                        ? 'bg-rose-600 text-white'
                        : sec === 'male'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-amber-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
                <select
                  value={resultsDivisionFilter}
                  onChange={(e) =>
                    setResultsDivisionFilter(e.target.value as AgeDivision | 'all')
                  }
                  className={`w-full sm:w-auto rounded-xl px-3 min-h-[44px] sm:min-h-0 sm:py-1.5 text-base sm:text-xs font-bold ${inputCls}`}
                >
                  <option value="all">All Age Groups</option>
                  {AGE_DIVISIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Single-Page Pager + Scrollable Picker Pills when in single mode */}
            {filteredResultSheets.length > 0 && resultsViewMode === 'single' && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2 sm:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = filteredResultSheets.findIndex(
                        (s) => s.sheetKey === resolvedFocusedResultSheet?.sheetKey
                      );
                      const prev = idx > 0 ? idx - 1 : filteredResultSheets.length - 1;
                      if (filteredResultSheets[prev]) {
                        setFocusedResultSheetKey(filteredResultSheets[prev].sheetKey);
                      }
                    }}
                    className="min-w-[44px] min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <select
                    value={resolvedFocusedResultSheet?.sheetKey || ''}
                    onChange={(e) => setFocusedResultSheetKey(e.target.value)}
                    className={`flex-1 min-w-0 min-h-[42px] px-3 rounded-xl text-base font-bold ${inputCls}`}
                  >
                    {filteredResultSheets.map((s) => (
                      <option key={s.sheetKey} value={s.sheetKey}>
                        {s.categoryShortLabel} — {s.eventName} ({s.rows.length})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = filteredResultSheets.findIndex(
                        (s) => s.sheetKey === resolvedFocusedResultSheet?.sheetKey
                      );
                      const next =
                        idx >= 0 && idx < filteredResultSheets.length - 1 ? idx + 1 : 0;
                      if (filteredResultSheets[next]) {
                        setFocusedResultSheetKey(filteredResultSheets[next].sheetKey);
                      }
                    }}
                    className="min-w-[44px] min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                <div className="hidden sm:flex flex-wrap gap-1.5">
                  {filteredResultSheets.map((s) => (
                    <button
                      key={s.sheetKey}
                      type="button"
                      onClick={() => setFocusedResultSheetKey(s.sheetKey)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${resolvedFocusedResultSheet?.sheetKey === s.sheetKey
                        ? 'bg-amber-400 text-slate-950 border-amber-300 font-black'
                        : s.sex === 'female'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                          : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                        }`}
                    >
                      {s.categoryShortLabel} — {s.eventName} ({s.rows.length})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {resultsReportMode === 'u14-triathlon' ? (
            filteredU14TriathlonSheets.length === 0 ? (
              <div className={`rounded-2xl p-10 text-center space-y-2 ${cardCls}`}>
                <Sparkles className="w-8 h-8 mx-auto text-indigo-400 opacity-80" />
                <h4 className="font-black text-base">No U14 Triathlon Data Yet</h4>
                <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>
                  Register U14 Boys or U14 Girls athletes and record marks (50m/60m, Long Jump, High Jump, Back Throw, 600m) to compare Triathlon A, B, and C totals.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredU14TriathlonSheets.map((sheet, idx) => (
                  <TrialU14TriathlonCard
                    key={sheet.sheetKey}
                    sheet={sheet}
                    meet={activeMeet}
                    clubName={clubName}
                    pageNumber={idx + 1}
                    totalPages={filteredU14TriathlonSheets.length}
                    onExportCsv={handleExportU14TriathlonCsv}
                    onPrint={() => setIsSummaryPrintOpen(true)}
                  />
                ))}
              </div>
            )
          ) : resultsReportMode === 'combined-standings' ? (
            filteredSummarySheets.length === 0 ? (
              <div className={`rounded-2xl p-10 text-center space-y-2 ${cardCls}`}>
                <Trophy className="w-8 h-8 mx-auto text-sky-400 opacity-80" />
                <h4 className="font-black text-base">No Combined Points Standings Yet</h4>
                <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>
                  Assign trial events to athletes and record their marks to generate the ranked combined total points report for each age group.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredSummarySheets.map((sheet, idx) => (
                  <TrialCombinedStandingsCard
                    key={`comb-${sheet.sheetKey}`}
                    sheet={sheet}
                    meet={activeMeet}
                    clubName={clubName}
                    pageNumber={idx + 1}
                    totalPages={filteredSummarySheets.length}
                    onExportCsv={handleExportCombinedStandingsCsv}
                    onPrintStandings={() => setIsSummaryPrintOpen(true)}
                  />
                ))}
              </div>
            )
          ) : resultsReportMode === 'athlete-summary' ? (
            filteredSummarySheets.length === 0 ? (
              <div className={`rounded-2xl p-10 text-center space-y-2 ${cardCls}`}>
                <Award className="w-8 h-8 mx-auto text-emerald-400 opacity-80" />
                <h4 className="font-black text-base">No Multi-Event Athlete Summary Yet</h4>
                <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>
                  Assign trial events to athletes and record their marks to view the side-by-side multi-event performance &amp; official points matrix.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {filteredSummarySheets.map((sheet, idx) => (
                  <TrialAthleteSummaryCard
                    key={sheet.sheetKey}
                    sheet={sheet}
                    meet={activeMeet}
                    clubName={clubName}
                    pageNumber={idx + 1}
                    totalPages={filteredSummarySheets.length}
                    onExportCsv={handleExportSummaryCsv}
                    onPrintSummary={() => setIsSummaryPrintOpen(true)}
                  />
                ))}
              </div>
            )
          ) : filteredResultSheets.length === 0 ? (
            <div className={`rounded-2xl p-10 text-center space-y-2 ${cardCls}`}>
              <ListOrdered className="w-8 h-8 mx-auto text-amber-400 opacity-80" />
              <h4 className="font-black text-base">No Ranked Result Sheets Yet</h4>
              <p className={`text-xs max-w-md mx-auto ${mutedTextCls}`}>
                Register athletes with their trial events in Step 1, then enter times or field
                marks in Step 2 to view ranked pages here.
              </p>
            </div>
          ) : resultsViewMode === 'single' && resolvedFocusedResultSheet ? (
            <TrialResultSheetCard
              sheet={resolvedFocusedResultSheet}
              meet={activeMeet}
              clubName={clubName}
              pageNumber={
                filteredResultSheets.findIndex(
                  (s) => s.sheetKey === resolvedFocusedResultSheet.sheetKey
                ) + 1
              }
              totalPages={filteredResultSheets.length}
              onPrintSingleSheet={(sheet) =>
                onOpenPrintModal(activeMeet, allRankedSheets, sheet.sheetKey)
              }
              onExportCsv={handleExportSingleSheetCsv}
            />
          ) : (
            <div className="space-y-6">
              {filteredResultSheets.map((sheet, idx) => (
                <TrialResultSheetCard
                  key={sheet.sheetKey}
                  sheet={sheet}
                  meet={activeMeet}
                  clubName={clubName}
                  pageNumber={idx + 1}
                  totalPages={filteredResultSheets.length}
                  onPrintSingleSheet={(s) =>
                    onOpenPrintModal(activeMeet, allRankedSheets, s.sheetKey)
                  }
                  onExportCsv={handleExportSingleSheetCsv}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Printable Multi-Event Athlete Summary / U14 Triathlon Modal (portaled to body so print CSS never hides it inside <main>) */}
      {isSummaryPrintOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="printable-modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-1 sm:p-4 overflow-y-auto w-full max-w-full">
          <div className="printable-modal-card bg-slate-100 rounded-xl sm:rounded-2xl shadow-2xl max-w-6xl w-full border border-slate-300 overflow-hidden my-1 sm:my-4 max-h-[96vh] sm:max-h-[92vh] flex flex-col">
            <div className="bg-slate-900 text-white px-4 sm:px-6 py-3 flex items-center justify-between gap-2 no-print shrink-0 border-b border-slate-800">
              <div className="min-w-0">
                <h3 className="font-bold text-xs sm:text-sm text-white truncate">
                  {resultsReportMode === 'u14-triathlon'
                    ? 'U14 Triathlon A / B / C Comparison — Print Preview'
                    : resultsReportMode === 'combined-standings'
                      ? 'Combined Total Points Standings — Print Preview'
                      : 'Multi-Event Athlete Points Summary — Print Preview'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {activeMeet.name} •{' '}
                  {resultsReportMode === 'u14-triathlon'
                    ? filteredU14TriathlonSheets.length
                    : filteredSummarySheets.length}{' '}
                  Page(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setIsSummaryPrintOpen(false)}
                  aria-label="Close summary print preview"
                  className="p-2 rounded-xl text-slate-300 hover:text-white bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="printable-scroll-body overflow-y-auto p-3 sm:p-6 space-y-6 print:space-y-0 bg-white">
              {resultsReportMode === 'u14-triathlon'
                ? filteredU14TriathlonSheets.map((sheet, idx) => (
                    <TrialU14TriathlonCard
                      key={`print-${sheet.sheetKey}`}
                      sheet={sheet}
                      meet={activeMeet}
                      clubName={clubName}
                      pageNumber={idx + 1}
                      totalPages={filteredU14TriathlonSheets.length}
                      forPrint
                    />
                  ))
                : filteredSummarySheets.map((sheet, idx) =>
                resultsReportMode === 'combined-standings' ? (
                  <TrialCombinedStandingsCard
                    key={`print-comb-${sheet.sheetKey}`}
                    sheet={sheet}
                    meet={activeMeet}
                    clubName={clubName}
                    pageNumber={idx + 1}
                    totalPages={filteredSummarySheets.length}
                    forPrint
                  />
                ) : (
                  <TrialAthleteSummaryCard
                    key={sheet.sheetKey}
                    sheet={sheet}
                    meet={activeMeet}
                    clubName={clubName}
                    pageNumber={idx + 1}
                    totalPages={filteredSummarySheets.length}
                    forPrint
                  />
                )
              )}
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* Tap-to-Order (1, 2, 3...) Reorder Athletes Modal */}
      {isReorderModalOpen && resolvedScoreSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div
            className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-900 border-slate-700 text-slate-100'
            }`}
          >
            <div className="px-4 py-3.5 border-b border-slate-800/70 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
                  <ListOrdered className="w-4 h-4 text-amber-400" />
                  Reorder {resolvedScoreSheet.categoryLabel} (All Events)
                </h3>
                <p className={`text-[11px] ${mutedTextCls}`}>
                  Tap #1 first, then #2, #3... Applies to ALL events in{' '}
                  {resolvedScoreSheet.categoryLabel} ({reorderPickedIds.length} of{' '}
                  {activeGroupAthletesOrdered.length} numbered)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReorderModalOpen(false)}
                aria-label="Close reorder modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto">
              {activeGroupAthletesOrdered.map((ath) => {
                const pickedIndex = reorderPickedIds.indexOf(ath.id);
                const isPicked = pickedIndex >= 0;
                return (
                  <button
                    key={`reorder-pick-${ath.id}`}
                    type="button"
                    onClick={() =>
                      setReorderPickedIds((prev) =>
                        prev.includes(ath.id)
                          ? prev.filter((id) => id !== ath.id)
                          : [...prev, ath.id]
                      )
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.99] ${
                      isPicked
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                          : 'bg-slate-950/70 border-slate-800 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm truncate">{ath.fullName}</div>
                      {(ath.dateOfBirth || resolveDisplayClub(ath.clubOrSquad)) && (
                        <div className={`text-[11px] truncate ${mutedTextCls}`}>
                          {ath.dateOfBirth ? `DOB: ${formatDobDisplay(ath.dateOfBirth)}` : ''}
                          {ath.dateOfBirth && resolveDisplayClub(ath.clubOrSquad)
                            ? ' • '
                            : ''}
                          {resolveDisplayClub(ath.clubOrSquad)}
                        </div>
                      )}
                    </div>
                    <span
                      className={`min-w-[2.4rem] h-8 px-2 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${
                        isPicked
                          ? 'bg-amber-400 text-slate-950'
                          : isLight
                            ? 'bg-slate-200 text-slate-500'
                            : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {isPicked ? `#${pickedIndex + 1}` : 'Tap'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="px-4 py-3 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setReorderPickedIds([])}
                disabled={reorderPickedIds.length === 0}
                className="px-3 py-2 rounded-xl border border-slate-700 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Clear All
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsReorderModalOpen(false)}
                  className="px-3 py-2 rounded-xl border border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reorderPickedIds.length === 0}
                  onClick={() => {
                    const pickedSet = new Set(reorderPickedIds);
                    const remaining = activeGroupAthletesOrdered
                      .map((a) => a.id)
                      .filter((id) => !pickedSet.has(id));
                    updateGroupOrder(resolvedScoreSheet.competitionCategory, [
                      ...reorderPickedIds,
                      ...remaining,
                    ]);
                    setIsReorderModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  Apply to All Events
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Thumb Dock (md:hidden no-print) */}
      <div
        className={`md:hidden no-print fixed bottom-3 inset-x-3 z-40 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl grid grid-cols-3 gap-1 ${isLight
          ? 'bg-white/95 border-slate-300 text-slate-800'
          : 'bg-slate-950/95 border-slate-700/80 text-white'
          }`}
      >
        <button
          type="button"
          onClick={() => setSubView('register')}
          className={`flex flex-col items-center justify-center py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer active:scale-95 ${subView === 'register'
            ? 'bg-amber-400 text-slate-950'
            : isLight
              ? 'text-slate-600'
              : 'text-slate-300'
            }`}
        >
          <UserPlus className="w-4 h-4 mb-0.5" />
          Roster ({meetAthletes.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView('score')}
          className={`flex flex-col items-center justify-center py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer active:scale-95 ${subView === 'score'
            ? 'bg-amber-400 text-slate-950'
            : isLight
              ? 'text-slate-600'
              : 'text-slate-300'
            }`}
        >
          <ClipboardList className="w-4 h-4 mb-0.5" />
          Enter Scores
        </button>
        <button
          type="button"
          onClick={() => setSubView('results')}
          className={`flex flex-col items-center justify-center py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer active:scale-95 ${subView === 'results'
            ? 'bg-amber-400 text-slate-950'
            : isLight
              ? 'text-slate-600'
              : 'text-slate-300'
            }`}
        >
          <ListOrdered className="w-4 h-4 mb-0.5" />
          Results ({allRankedSheets.length})
        </button>
      </div>

      <DelegateAccessModal
        isOpen={isDelegateModalOpen}
        onClose={() => setIsDelegateModalOpen(false)}
        meetId={activeMeet.id}
        meetName={activeMeet.name}
        onSyncAssistantData={() => {
          setMeets(db.getTrialMeets());
          setTrialAthletes(db.getTrialAthletes());
          setTrialPerformances(db.getTrialPerformances());
          setCustomEvents(db.getTrialCustomEvents());
        }}
      />
    </div>
  );
}
