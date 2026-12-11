'use client';

import React, { useState } from 'react';
import {
  ALL_COMPETITION_GROUPS,
  AthleteProfile,
  AthleteStatus,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
  DominantSide,
  SexGroup,
  calculateAge,
  getSexFromCompetitionCategory,
  resolveAthleteCompetitionCategory,
  suggestCompetitionCategory,
} from '@/types/athlete';
import { getAthleteZone, MULTI_SPORTS_CATALOG } from '@/types/zone';
import { SEED_ATHLETICS_EVENTS } from '@/lib/data/seed-events';
import { resolveEventCategoryParameters } from '@/lib/data/event-category-helpers';
import { db } from '@/lib/storage/local-storage-db';
import { X, UserCheck, AlertCircle, Save, Sparkles, User, Calendar, MapPin, Trophy, Shield } from 'lucide-react';

interface AthleteBioEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  athlete: AthleteProfile;
  onSave: (updated: AthleteProfile) => void;
}

export function AthleteBioEditModal({
  isOpen,
  onClose,
  athlete,
  onSave,
}: AthleteBioEditModalProps) {
  const [fullName, setFullName] = useState(athlete.fullName);
  const [athleteCode, setAthleteCode] = useState(athlete.athleteCode);
  const [dateOfBirth, setDateOfBirth] = useState(athlete.dateOfBirth);
  const [competitionCategory, setCompetitionCategory] = useState<CompetitionGroupCategory>(() =>
    resolveAthleteCompetitionCategory(athlete)
  );
  const sex: SexGroup = getSexFromCompetitionCategory(competitionCategory);
  const activeGroupMeta = COMPETITION_GROUPS_INFO[competitionCategory];
  const [club, setClub] = useState(athlete.club || 'National Athletics High Performance Centre');
  const [coachName, setCoachName] = useState(() => {
    if (athlete.coachName) return athlete.coachName;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('athletics_active_coach') || '';
    }
    return '';
  });
  const athleteZone = getAthleteZone(athlete);
  const isMulti = athleteZone === 'multi_sports';
  const [trainingSquad, setTrainingSquad] = useState(athlete.trainingSquad || '');
  const [availableGroups, setAvailableGroups] = useState<string[]>(() => {
    try {
      return db.getGroups(athleteZone);
    } catch {
      return [];
    }
  });
  const [sportName, setSportName] = useState(athlete.sportName || MULTI_SPORTS_CATALOG[0].name);
  const [sportRole, setSportRole] = useState(athlete.primaryEventName || '');
  const [dominantHand, setDominantHand] = useState<DominantSide>(athlete.dominantHand || 'right');
  const [dominantFoot, setDominantFoot] = useState<DominantSide>(athlete.dominantFoot || 'left');

  // Primary Event
  const initialEvent =
    SEED_ATHLETICS_EVENTS.find((e) => e.name === athlete.primaryEventName) ||
    SEED_ATHLETICS_EVENTS[0];
  const [primaryEventId, setPrimaryEventId] = useState(initialEvent?.id || 'evt-100m');
  const [secondaryEventIds, setSecondaryEventIds] = useState<string[]>(
    athlete.secondaryEventNames
      ? SEED_ATHLETICS_EVENTS.filter((e) => athlete.secondaryEventNames?.includes(e.name)).map(
          (e) => e.id
        )
      : []
  );

  const [status, setStatus] = useState<AthleteStatus>(athlete.status);
  const [notes, setNotes] = useState(athlete.notes || '');
  const [emergencyContactName, setEmergencyContactName] = useState(
    athlete.emergencyContact?.name || ''
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    athlete.emergencyContact?.phone || ''
  );
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const calculatedAge = calculateAge(dateOfBirth);
  const selectedPrimaryEvent = SEED_ATHLETICS_EVENTS.find((e) => e.id === primaryEventId);

  const handleToggleSecondary = (eventId: string) => {
    if (eventId === primaryEventId) return;
    if (secondaryEventIds.includes(eventId)) {
      setSecondaryEventIds(secondaryEventIds.filter((id) => id !== eventId));
    } else {
      setSecondaryEventIds([...secondaryEventIds, eventId]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Athlete legal full name cannot be empty.');
      return;
    }
    if (!dateOfBirth) {
      setError('Date of birth is required for scientific age-group norm calibration.');
      return;
    }

    const secondaryEventNames = secondaryEventIds
      .map((id) => SEED_ATHLETICS_EVENTS.find((e) => e.id === id)?.name)
      .filter((n): n is string => Boolean(n));

    if (trainingSquad.trim()) {
      db.saveGroup(trainingSquad.trim(), athleteZone);
      if (typeof window !== 'undefined') {
        const lastKey = isMulti ? 'athletics_last_used_group_multi' : 'athletics_last_used_group';
        localStorage.setItem(lastKey, trainingSquad.trim());
      }
    }

    const updatedAthlete: AthleteProfile = {
      ...athlete,
      fullName: fullName.trim(),
      athleteCode: athleteCode.trim(),
      dateOfBirth,
      sex,
      competitionCategory,
      club,
      coachName,
      trainingSquad: trainingSquad.trim(),
      dominantHand,
      dominantFoot,
      sportZone: athleteZone,
      sportName: isMulti ? sportName.trim() || 'Multi-Sport' : 'Track & Field',
      primaryEventName: isMulti
        ? sportRole.trim() || sportName.trim() || athlete.primaryEventName
        : selectedPrimaryEvent?.name || athlete.primaryEventName,
      eventGroup: isMulti ? 'combined' : selectedPrimaryEvent?.eventGroup || athlete.eventGroup,
      secondaryEventNames: isMulti ? athlete.secondaryEventNames : secondaryEventNames,
      status,
      notes: notes.trim(),
      emergencyContact:
        emergencyContactName || emergencyContactPhone
          ? {
              name: emergencyContactName.trim(),
              relationship: athlete.emergencyContact?.relationship || 'Guardian / Emergency Contact',
              phone: emergencyContactPhone.trim(),
            }
          : athlete.emergencyContact,
      updatedAt: new Date().toISOString(),
    };

    db.saveAthlete(updatedAthlete);
    onSave(updatedAthlete);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto no-print"
    >
      <div className="bg-slate-900 border border-slate-800 text-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-950 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 text-white flex items-center justify-center font-black shadow-md shadow-red-950/40 shrink-0">
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white">Edit Athlete Bio Data & Profile</h3>
                <span className="text-[10px] uppercase font-black px-1.5 sm:px-2 py-0.5 rounded bg-red-600 text-white">
                  {athlete.athleteCode}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Update legal name, primary discipline, date of birth, squad placement and bio info
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 text-xs flex-1">
          {error && (
            <div className="p-3 bg-red-500/20 border border-red-500/40 rounded-xl text-rose-300 flex items-center gap-2 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Core Bio Data */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <User className="w-4 h-4" /> 1. Athlete Legal Identity & Demographics
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Full Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Athlete System Code *
                </label>
                <input
                  type="text"
                  required
                  value={athleteCode}
                  onChange={(e) => setAthleteCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                  <span>Date of Birth *</span>
                  <span className="text-[10px] text-rose-400 font-mono">
                    Age: {calculatedAge} years
                  </span>
                </label>
                <input
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-300 font-semibold">
                    Competition Group Category *
                  </label>
                  <button
                    type="button"
                    onClick={() => setCompetitionCategory(suggestCompetitionCategory(sex, dateOfBirth))}
                    className="text-[10px] text-rose-400 hover:underline font-semibold"
                  >
                    Suggest from DOB ({calculatedAge}y)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALL_COMPETITION_GROUPS.map((grp) => {
                    const info = COMPETITION_GROUPS_INFO[grp];
                    const selected = competitionCategory === grp;
                    return (
                      <button
                        key={grp}
                        type="button"
                        onClick={() => setCompetitionCategory(grp)}
                        className={`py-2 px-2.5 rounded-lg border font-bold text-[11px] transition text-left ${
                          selected
                            ? 'bg-red-600 border-red-500 text-white shadow-xs'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="truncate">{info.label}</div>
                        <div className={`text-[9px] font-normal ${selected ? 'text-rose-100' : 'text-slate-500'}`}>
                          {info.ageRule}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Discipline & Squad */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <Trophy className="w-4 h-4" /> 2. Athletics Event & Training Placement
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {isMulti ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Sport Discipline *
                    </label>
                    <input
                      type="text"
                      list="wellperform-sports-list"
                      value={sportName}
                      onChange={(e) => setSportName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold"
                    />
                    <datalist id="wellperform-sports-list">
                      {MULTI_SPORTS_CATALOG.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">
                      Position / Role Specialization
                    </label>
                    <input
                      type="text"
                      value={sportRole}
                      onChange={(e) => setSportRole(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-medium"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Primary Athletics Event *
                  </label>
                  {activeGroupMeta.division === 'u14' && (
                    <div className="mb-2 p-2.5 rounded-lg bg-cyan-950/50 border border-cyan-800/70 text-[11px] text-cyan-200 space-y-1.5">
                      <div className="font-bold text-cyan-300">
                        AFI NIDJAM U14 Triathlon Presets:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'evt-u14-triathlon-a', label: 'Triathlon A (60m+LJ+HJ)' },
                          { id: 'evt-u14-triathlon-b', label: 'Triathlon B (60m+LJ+1kg)' },
                          { id: 'evt-u14-triathlon-c', label: 'Triathlon C (60m+LJ+600m)' },
                        ].map((tri) => (
                          <button
                            key={tri.id}
                            type="button"
                            onClick={() => setPrimaryEventId(tri.id)}
                            className={`px-2 py-1 rounded border text-[10px] font-bold transition ${
                              primaryEventId === tri.id
                                ? 'bg-cyan-600 border-cyan-500 text-white'
                                : 'bg-slate-950 border-cyan-800 text-cyan-300 hover:text-white'
                            }`}
                          >
                            {tri.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <select
                    value={primaryEventId}
                    onChange={(e) => setPrimaryEventId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500 font-semibold"
                  >
                    {activeGroupMeta.division === 'u14' && (
                      <optgroup label="AFI NIDJAM U14 Triathlons & Events">
                        {SEED_ATHLETICS_EVENTS.filter((ev) =>
                          ['evt-u14-triathlon-a', 'evt-u14-triathlon-b', 'evt-u14-triathlon-c', 'evt-kids-javelin-u14', 'evt-back-throw-1kg', 'evt-60m', 'evt-600m-trial'].includes(ev.id)
                        ).map((ev) => (
                          <option key={`u14-${ev.id}`} value={ev.id}>
                            [U14 NIDJAM] {ev.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="All Athletics Disciplines">
                      {SEED_ATHLETICS_EVENTS.map((e) => (
                        <option key={e.id} value={e.id}>
                          [{e.category.toUpperCase()}] {e.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  {/* Category-Specific Parameter Preview */}
                  {selectedPrimaryEvent && (() => {
                    const catParams = resolveEventCategoryParameters(selectedPrimaryEvent, competitionCategory);
                    if (!catParams) return null;
                    return (
                      <div className="mt-2 p-2 bg-slate-950 border border-slate-800 rounded-lg text-[11px] text-slate-300 space-y-1">
                        <div className="flex items-center justify-between font-semibold text-slate-200">
                          <span>Parameters for {activeGroupMeta.label}:</span>
                          <span className="text-[10px] text-rose-400 uppercase font-mono">{selectedPrimaryEvent.category}</span>
                        </div>
                        {catParams.implementSpec && (
                          <p><strong className="text-slate-400">Implement:</strong> {catParams.implementSpec}</p>
                        )}
                        {catParams.hurdleHeightM && (
                          <p><strong className="text-slate-400">Hurdles:</strong> {catParams.hurdleHeightM}m ({catParams.barrierCount || 10} barriers) {catParams.hurdleSpacing && `• ${catParams.hurdleSpacing}`}</p>
                        )}
                        {catParams.worldRecord && (
                          <p><strong className="text-slate-400">WR:</strong> {catParams.worldRecord.mark} ({catParams.worldRecord.athlete})</p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Athlete Status *
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AthleteStatus)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500 font-semibold"
                >
                  <option value="active">Active Competitor</option>
                  <option value="injured">Injured (Medical Hold)</option>
                  <option value="rehabilitation">Rehabilitation</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-300 font-semibold">
                    Training Squad / Group *
                  </label>
                  {availableGroups.includes(trainingSquad.trim()) ? (
                    <span className="text-[10px] text-emerald-400 font-semibold">✓ Registered Squad</span>
                  ) : trainingSquad.trim() ? (
                    <span className="text-[10px] text-amber-400 font-semibold">✦ New Squad</span>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  {availableGroups.length > 0 && (
                    <select
                      value={availableGroups.includes(trainingSquad.trim()) ? trainingSquad.trim() : '__new__'}
                      onChange={(e) => {
                        if (e.target.value === '__new__') setTrainingSquad('');
                        else setTrainingSquad(e.target.value);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-red-500"
                    >
                      <option value="__new__">+ Write / Create new squad name below...</option>
                      {availableGroups.map((grp) => (
                        <option key={grp} value={grp}>
                          📁 {grp}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={trainingSquad}
                    onChange={(e) => setTrainingSquad(e.target.value)}
                    placeholder="e.g. Senior Sprint & Hurdle Group A"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Supervising Coach *
                </label>
                <input
                  type="text"
                  value={coachName}
                  onChange={(e) => setCoachName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {/* Secondary Events Chips */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">
                Secondary Events / Multi-Event Specialties
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 bg-slate-950 rounded-lg border border-slate-800">
                {SEED_ATHLETICS_EVENTS.filter((e) => e.id !== primaryEventId).map((e) => {
                  const isSelected = secondaryEventIds.includes(e.id);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => handleToggleSecondary(e.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition border ${
                        isSelected
                          ? 'bg-red-600/30 border-red-500 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {e.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 3: Biomechanical Profile & Contact */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <Shield className="w-4 h-4" /> 3. Biomechanics & Emergency Contacts
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Dominant Hand</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDominantHand('left')}
                    className={`py-1.5 px-3 rounded-lg border font-semibold transition ${
                      dominantHand === 'left'
                        ? 'bg-slate-800 border-red-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() => setDominantHand('right')}
                    className={`py-1.5 px-3 rounded-lg border font-semibold transition ${
                      dominantHand === 'right'
                        ? 'bg-slate-800 border-red-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Right
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Dominant Foot</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDominantFoot('left')}
                    className={`py-1.5 px-3 rounded-lg border font-semibold transition ${
                      dominantFoot === 'left'
                        ? 'bg-slate-800 border-red-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() => setDominantFoot('right')}
                    className={`py-1.5 px-3 rounded-lg border font-semibold transition ${
                      dominantFoot === 'right'
                        ? 'bg-slate-800 border-red-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    Right
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Emergency Contact Name
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Parent / Guardian Name"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Emergency Contact Phone
                </label>
                <input
                  type="text"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="+91 / +44 Phone Number"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-hidden focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Athlete Bio, Training Notes & Medical Remarks
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document training history, past injuries, physical screening notes..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-white focus:outline-hidden focus:ring-2 focus:ring-red-500 text-xs"
              />
            </div>
          </div>

          {/* Footer Submit */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-bold text-xs shadow-md shadow-red-950/40 inline-flex items-center gap-2 transition"
            >
              <Save className="w-4 h-4" />
              Save Athlete Bio Data
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
