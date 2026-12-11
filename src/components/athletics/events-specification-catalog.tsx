'use client';

import React, { useState } from 'react';
import { SEED_ATHLETICS_EVENTS } from '@/lib/data/seed-events';
import { INDIAN_RECORDS_BY_CODE, INDIAN_NATIONAL_RECORDS, IndianNationalRecord } from '@/lib/data/indian-athletics-standards';
import {
  AgeDivision,
  ALL_COMPETITION_GROUPS,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
  getCategoryForDivisionAndSex,
  getSexFromCompetitionCategory,
} from '@/types/athlete';
import {
  filterEventForCategory,
  resolveEventCategoryParameters,
} from '@/lib/data/event-category-helpers';
import {
  Trophy,
  Search,
  Filter,
  Flame,
  Clock,
  Ruler,
  Compass,
  Award,
  Layers,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

interface EventsSpecificationCatalogProps {
  theme?: 'bright' | 'dark';
}

export function EventsSpecificationCatalog({ theme = 'bright' }: EventsSpecificationCatalogProps) {
  const isBright = theme === 'bright';
  const [selectedGroup, setSelectedGroup] = useState<CompetitionGroupCategory>('senior_men');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'comparison'>('cards');
  const [comparisonPreset, setComparisonPreset] = useState<'men_progression' | 'women_progression' | 'division_pair'>('men_progression');

  // Helper to match Indian National Records
  const getIndianRecord = (evt: { code: string; name: string; genderParameters?: any }): IndianNationalRecord | undefined => {
    const codeLower = evt.code.toLowerCase();
    const codeKey = codeLower.replace(/[^a-z0-9]/g, '');
    const nameKey = evt.name.toLowerCase();
    
    if (INDIAN_RECORDS_BY_CODE[codeLower]) return INDIAN_RECORDS_BY_CODE[codeLower];
    if (INDIAN_RECORDS_BY_CODE[codeKey]) return INDIAN_RECORDS_BY_CODE[codeKey];
    
    // Check if event has indianRecord attached directly to genderParameters
    const maleInd = evt.genderParameters?.male?.indianRecord;
    const femaleInd = evt.genderParameters?.female?.indianRecord;
    if (maleInd || femaleInd) {
      return {
        eventCode: evt.code,
        eventName: evt.name,
        category: 'track',
        men: maleInd
          ? {
              mark: maleInd.mark,
              numericValue: parseFloat(maleInd.mark) || 0,
              unit: maleInd.mark.includes('s') ? 's' : maleInd.mark.includes('m') ? 'm' : 'pts',
              athlete: maleInd.athlete,
              stateOrUnit: '',
              year: maleInd.year,
              competition: maleInd.notes || 'Indian National Record',
              venue: '',
            }
          : ({} as any),
        women: femaleInd
          ? {
              mark: femaleInd.mark,
              numericValue: parseFloat(femaleInd.mark) || 0,
              unit: femaleInd.mark.includes('s') ? 's' : femaleInd.mark.includes('m') ? 'm' : 'pts',
              athlete: femaleInd.athlete,
              stateOrUnit: '',
              year: femaleInd.year,
              competition: femaleInd.notes || 'Indian National Record',
              venue: '',
            }
          : ({} as any),
      };
    }

    return INDIAN_NATIONAL_RECORDS.find((r) => {
      const rEvent = r.eventName.toLowerCase();
      const rCode = r.eventCode.toLowerCase();
      return nameKey.includes(rEvent) || rEvent.includes(nameKey) || codeKey.includes(rCode);
    });
  };

  const categories = [
    { id: 'all', label: 'All Disciplines' },
    { id: 'sprints', label: 'Sprints' },
    { id: 'hurdles', label: 'Hurdles' },
    { id: 'middle_distance', label: 'Middle Distance' },
    { id: 'long_distance', label: 'Long Distance & Steeple' },
    { id: 'jumps', label: 'Jumps' },
    { id: 'throws', label: 'Throws' },
    { id: 'race_walk', label: 'Road & Race Walk' },
    { id: 'combined', label: 'Combined Events' },
  ];

  const filteredEvents = SEED_ATHLETICS_EVENTS.filter((evt) => {
    const matchSearch =
      evt.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      evt.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      evt.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchCat =
      selectedCategory === 'all' ||
      evt.eventGroup === selectedCategory ||
      (selectedCategory === 'race_walk' && (evt.category === 'road_and_walk' || evt.eventGroup === 'race_walk'));

    // In single-group cards view, filter out exclusive disciplines of the opposite sex
    if (viewMode !== 'comparison' && !filterEventForCategory(evt, selectedGroup)) {
      return false;
    }

    return matchSearch && matchCat;
  });

  return (
    <div
      className={`rounded-2xl border transition-colors p-3.5 sm:p-6 space-y-4 sm:space-y-6 w-full max-w-full min-w-0 overflow-hidden ${
        isBright
          ? 'bg-white border-slate-200/90 shadow-sm'
          : 'bg-[#0e0e13] border-slate-800 text-white'
      }`}
    >
      {/* Top Header & Gender Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-red-600 text-white">
              <Trophy className="w-4 h-4" />
            </span>
            <h3 className={`font-black text-lg ${isBright ? 'text-slate-900' : 'text-white'}`}>
              World Athletics Events & Technical Parameters
            </h3>
          </div>
          <p className={`text-xs mt-1 ${isBright ? 'text-slate-500' : 'text-slate-400'}`}>
            Official World Athletics, Youth &amp; AFI specs across Senior (20+), Junior U20, Youth U18, U16 &amp; U14
          </p>
        </div>

        {/* 10-Group Toggle & Comparison Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className={`p-1 rounded-xl flex flex-wrap items-center gap-1 border ${
            isBright ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}>
            {ALL_COMPETITION_GROUPS.map((grp) => {
              const info = COMPETITION_GROUPS_INFO[grp];
              const isSelected = selectedGroup === grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 ${
                    isSelected
                      ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-xs'
                      : isBright
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'cards' ? 'comparison' : 'cards')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
              viewMode === 'comparison'
                ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400 font-bold'
                : isBright
                ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {viewMode === 'comparison' ? '✓ Comparing Divisions' : 'Compare Sr / U20 / U18 / U16 / U14'}
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search event (e.g. shot put, hurdles, 100m, steeplechase, decathlon)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full pl-9 pr-3 py-2 text-xs rounded-xl border focus:outline-hidden focus:ring-2 focus:ring-red-500 font-medium ${
                isBright
                  ? 'bg-white border-slate-200 text-slate-800 placeholder-slate-400'
                  : 'bg-slate-950 border-slate-800 text-white placeholder-slate-600'
              }`}
            />
          </div>
          <span className={`text-xs flex items-center px-3 py-1.5 rounded-xl font-mono ${
            isBright ? 'bg-slate-100 text-slate-600' : 'bg-slate-900 text-slate-400'
          }`}>
            {filteredEvents.length} Events
          </span>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`text-xs px-3 py-1 rounded-lg font-medium transition whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-red-600 text-white font-bold shadow-xs'
                  : isBright
                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Events Grid / Comparison Table */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEvents.map((evt) => {
            const isFemaleExclusive = evt.id === 'evt-100mh' || evt.code === '100m_hurdles' || evt.name.toLowerCase().includes('(women)') || evt.code === 'heptathlon';
            const isMaleExclusive = evt.id === 'evt-110mh' || evt.code === '110m_hurdles' || evt.name.toLowerCase().includes('(men)') || evt.code === 'decathlon';
            const selectedMeta = COMPETITION_GROUPS_INFO[selectedGroup];

            const effectiveGroup: CompetitionGroupCategory = isFemaleExclusive
              ? getCategoryForDivisionAndSex(selectedMeta.division, 'female')
              : isMaleExclusive
              ? getCategoryForDivisionAndSex(selectedMeta.division, 'male')
              : selectedGroup;

            const effectiveGender: 'male' | 'female' = getSexFromCompetitionCategory(effectiveGroup);
            const groupMeta = COMPETITION_GROUPS_INFO[effectiveGroup];
            const params = resolveEventCategoryParameters(evt, effectiveGroup);

            return (
              <div
                key={evt.id}
                className={`p-4 rounded-xl border flex flex-col justify-between transition hover:border-red-500/40 hover:shadow-md ${
                  isBright
                    ? 'bg-white border-slate-200/90 text-slate-900'
                    : 'bg-[#121218] border-slate-800/90 text-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                      {evt.category} • {evt.eventGroup}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      groupMeta.division === 'u14'
                        ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300'
                        : groupMeta.division === 'u16'
                        ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300'
                        : groupMeta.division === 'u18'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : groupMeta.division === 'u20'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        : effectiveGender === 'male'
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
                        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                    }`}>
                      {groupMeta.label}
                    </span>
                  </div>

                  <h4 className="font-bold text-sm leading-tight text-slate-900 dark:text-white">
                    {evt.name}
                  </h4>
                  <p className={`text-xs mt-1.5 leading-relaxed line-clamp-2 ${
                    isBright ? 'text-slate-500' : 'text-slate-400'
                  }`}>
                    {evt.description}
                  </p>

                  {/* Technical Specifications */}
                  <div className={`mt-3 p-2.5 rounded-lg text-xs space-y-1.5 border ${
                    isBright ? 'bg-slate-50 border-slate-200/80' : 'bg-slate-950/70 border-slate-800'
                  }`}>
                    {params?.implementSpec && (
                      <div className="flex items-start justify-between gap-2">
                        <span className={`font-semibold flex items-center gap-1 shrink-0 ${
                          isBright ? 'text-slate-600' : 'text-slate-400'
                        }`}>
                          <Layers className="w-3.5 h-3.5 text-red-500" /> Implement:
                        </span>
                        <span className="font-bold text-right text-slate-900 dark:text-white">
                          {params.implementSpec}
                        </span>
                      </div>
                    )}

                    {params?.hurdleHeightM && (
                      <div className="flex items-start justify-between gap-2">
                        <span className={`font-semibold flex items-center gap-1 shrink-0 ${
                          isBright ? 'text-slate-600' : 'text-slate-400'
                        }`}>
                          <Ruler className="w-3.5 h-3.5 text-red-500" /> Barrier Height:
                        </span>
                        <span className="font-bold text-right text-slate-900 dark:text-white">
                          {params.hurdleHeightM}m ({params.barrierCount || 10} barriers)
                        </span>
                      </div>
                    )}

                    {params?.hurdleSpacing && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Spacing: </span>
                        {params.hurdleSpacing}
                      </div>
                    )}

                    {params?.worldRecord && (
                      <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/80">
                        <span className={`font-semibold flex items-center gap-1 shrink-0 ${
                          isBright ? 'text-slate-600' : 'text-slate-400'
                        }`}>
                          <Award className="w-3.5 h-3.5 text-amber-500" /> World Record:
                        </span>
                        <span className="font-bold text-right text-amber-600 dark:text-amber-400">
                          {params.worldRecord.mark} <span className="font-normal text-[10px] text-slate-500 dark:text-slate-400">({params.worldRecord.athlete})</span>
                        </span>
                      </div>
                    )}

                    {/* 🇮🇳 Indian Record */}
                    {(() => {
                      if (groupMeta.isYouthOrJunior) {
                        if (!params?.indianRecord) return null;
                        return (
                          <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/80">
                            <span className="font-semibold flex items-center gap-1 shrink-0 text-amber-500">
                              <span className="text-xs">🇮🇳</span> India {groupMeta.division.toUpperCase()}:
                            </span>
                            <span className="font-bold text-right text-amber-600 dark:text-amber-400">
                              {params.indianRecord.mark} <span className="font-normal text-[10px] text-slate-500 dark:text-slate-400">({params.indianRecord.athlete}, {params.indianRecord.year})</span>
                            </span>
                          </div>
                        );
                      }
                      const indRec = getIndianRecord(evt);
                      const indGenderRec = indRec ? (effectiveGender === 'male' ? indRec.men : indRec.women) : undefined;
                      if (!indGenderRec) return null;
                      if (!indGenderRec.mark || indGenderRec.mark.startsWith('—')) {
                        return (
                          <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/80">
                            <span className="font-semibold flex items-center gap-1 shrink-0 text-slate-400">
                              <span className="text-xs">🇮🇳</span> Indian NR:
                            </span>
                            <span className="font-medium text-right text-slate-400 text-[11px] italic">
                              No Official AFI Record
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-200/50 dark:border-slate-800/80">
                          <span className="font-semibold flex items-center gap-1 shrink-0 text-amber-500">
                            <span className="text-xs">🇮🇳</span> Indian NR:
                          </span>
                          <span className="font-bold text-right text-amber-600 dark:text-amber-400">
                            {indGenderRec.mark} <span className="font-normal text-[10px] text-slate-500 dark:text-slate-400">({indGenderRec.athlete}, {indGenderRec.year})</span>
                          </span>
                        </div>
                      );
                    })()}

                    {params?.qualifyingStandard && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">Olympic Standard:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {params.qualifyingStandard}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Benchmark Footer */}
                {params?.benchmarks && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/60 grid grid-cols-3 gap-1 text-center">
                    <div className="p-1 rounded bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Elite</div>
                      <div className="text-[11px] font-mono font-bold text-emerald-900 dark:text-emerald-300">{params.benchmarks.elite}</div>
                    </div>
                    <div className="p-1 rounded bg-blue-50 dark:bg-blue-950/30">
                      <div className="text-[9px] font-bold uppercase text-blue-700 dark:text-blue-400">National</div>
                      <div className="text-[11px] font-mono font-bold text-blue-900 dark:text-blue-300">{params.benchmarks.national}</div>
                    </div>
                    <div className="p-1 rounded bg-slate-100 dark:bg-slate-900">
                      <div className="text-[9px] font-bold uppercase text-slate-600 dark:text-slate-400">Club</div>
                      <div className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-300">{params.benchmarks.club}</div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (() => {
        /* Comparison View across All 10 Categories (Men/Boys Progression, Women/Girls Progression, or M vs F within Active Division) */
          const activeDiv: AgeDivision = COMPETITION_GROUPS_INFO[selectedGroup].division;
          const activeCols: Array<{
            cat: CompetitionGroupCategory;
            label: string;
            badge: string;
            accent: 'blue' | 'rose' | 'amber' | 'emerald' | 'purple' | 'cyan';
            indSex?: 'men' | 'women';
          }> =
            comparisonPreset === 'men_progression'
              ? [
                  { cat: 'senior_men', label: 'Senior Men', badge: 'SR-M', accent: 'blue', indSex: 'men' },
                  { cat: 'junior_men_u20', label: 'Junior Men U20', badge: 'U20-M', accent: 'amber' },
                  { cat: 'youth_boys_u18', label: 'Youth Boys U18', badge: 'U18-B', accent: 'emerald' },
                  { cat: 'sub_junior_boys_u16', label: 'Boys U16', badge: 'U16-B', accent: 'purple' },
                  { cat: 'sub_junior_boys_u14', label: 'Boys U14', badge: 'U14-B', accent: 'cyan' },
                ]
              : comparisonPreset === 'women_progression'
              ? [
                  { cat: 'senior_women', label: 'Senior Women', badge: 'SR-F', accent: 'rose', indSex: 'women' },
                  { cat: 'junior_women_u20', label: 'Junior Women U20', badge: 'U20-F', accent: 'amber' },
                  { cat: 'youth_girls_u18', label: 'Youth Girls U18', badge: 'U18-G', accent: 'emerald' },
                  { cat: 'sub_junior_girls_u16', label: 'Girls U16', badge: 'U16-G', accent: 'purple' },
                  { cat: 'sub_junior_girls_u14', label: 'Girls U14', badge: 'U14-G', accent: 'cyan' },
                ]
              : [
                  {
                    cat: getCategoryForDivisionAndSex(activeDiv, 'male'),
                    label: COMPETITION_GROUPS_INFO[getCategoryForDivisionAndSex(activeDiv, 'male')].label,
                    badge: COMPETITION_GROUPS_INFO[getCategoryForDivisionAndSex(activeDiv, 'male')].code,
                    accent: 'blue',
                    indSex: activeDiv === 'senior' ? 'men' : undefined,
                  },
                  {
                    cat: getCategoryForDivisionAndSex(activeDiv, 'female'),
                    label: COMPETITION_GROUPS_INFO[getCategoryForDivisionAndSex(activeDiv, 'female')].label,
                    badge: COMPETITION_GROUPS_INFO[getCategoryForDivisionAndSex(activeDiv, 'female')].code,
                    accent: 'rose',
                    indSex: activeDiv === 'senior' ? 'women' : undefined,
                  },
                ];

          return (
            <div className="w-full max-w-full min-w-0 overflow-hidden space-y-3">
              {/* Comparison View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <span className={`text-xs font-semibold ${isBright ? 'text-slate-600' : 'text-slate-300'}`}>
                  Compare Technical Parameters &amp; Standards Across Divisions:
                </span>
                <div className={`p-1 rounded-lg flex flex-wrap items-center gap-1 border text-[11px] font-bold ${
                  isBright ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
                }`}>
                  {[
                    { id: 'men_progression' as const, label: 'Men / Boys (Sr → U20 → U18 → U16 → U14)' },
                    { id: 'women_progression' as const, label: 'Women / Girls (Sr → U20 → U18 → U16 → U14)' },
                    { id: 'division_pair' as const, label: `Active Division: ${activeDiv.toUpperCase()} (M vs F)` },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setComparisonPreset(opt.id)}
                      className={`px-2.5 py-1 rounded-md transition ${
                        comparisonPreset === opt.id
                          ? 'bg-red-600 text-white shadow-xs'
                          : isBright
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Comparison Cards (< md) */}
              <div className="block md:hidden space-y-3 w-full max-w-full min-w-0">
                {filteredEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className={`p-3 rounded-xl border w-full max-w-full overflow-hidden ${
                      isBright ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-200/80 dark:border-slate-800">
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white leading-tight">
                          {evt.name}
                        </h4>
                        <span className="text-[10px] text-slate-400 uppercase font-mono">
                          {evt.category} • {evt.unit}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600/10 text-red-600 dark:text-rose-400 border border-red-500/20">
                        {activeCols.length} Groups
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {activeCols.map((col) => {
                        const params = resolveEventCategoryParameters(evt, col.cat);
                        return (
                          <div
                            key={col.badge}
                            className={`p-2 rounded-lg border flex flex-col justify-between ${
                              col.accent === 'blue'
                                ? 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-200/70 dark:border-blue-900/40'
                                : col.accent === 'rose'
                                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/40'
                                : col.accent === 'amber'
                                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/70 dark:border-amber-900/40'
                                : col.accent === 'emerald'
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900/40'
                                : col.accent === 'purple'
                                ? 'bg-purple-50/70 dark:bg-purple-950/20 border-purple-200/70 dark:border-purple-900/40'
                                : 'bg-cyan-50/70 dark:bg-cyan-950/20 border-cyan-200/70 dark:border-cyan-900/40'
                            }`}
                          >
                            <div>
                              <div className="text-[10px] font-black uppercase flex items-center justify-between text-slate-800 dark:text-slate-200">
                                <span className="truncate">{col.label}</span>
                                <span className="font-mono text-[9px] px-1 rounded bg-white/70 dark:bg-slate-900/60">{col.badge}</span>
                              </div>
                              <div className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                                {params?.implementWeightKg !== undefined && (
                                  <div><strong className="text-slate-500 text-[10px]">Weight:</strong> {params.implementWeightKg}kg</div>
                                )}
                                {params?.hurdleHeightM !== undefined && (
                                  <div><strong className="text-slate-500 text-[10px]">Hurdles:</strong> {params.hurdleHeightM}m</div>
                                )}
                                {params?.implementWeightKg === undefined && params?.hurdleHeightM === undefined && (
                                  <span className="text-slate-400 text-[10px]">Standard spec</span>
                                )}
                              </div>
                            </div>
                            <div className="mt-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800/60 space-y-0.5 text-[10px] font-mono">
                              {params?.worldRecord && (
                                <div className="truncate">WR: <strong>{params.worldRecord.mark}</strong></div>
                              )}
                              {params?.benchmarks?.elite && (
                                <div className="truncate text-emerald-700 dark:text-emerald-400">Elite: {params.benchmarks.elite}</div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop & Tablet Table (>= md) with Internal Scroll Container */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-full">
                <table className="w-full min-w-[920px] text-xs text-left border-collapse">
                  <thead>
                    <tr className={`border-b ${isBright ? 'bg-slate-100 text-slate-700' : 'bg-slate-900 text-slate-300'}`}>
                      <th className="p-3 font-bold">Athletics Discipline</th>
                      {activeCols.map((col) => (
                        <th key={col.badge} className="p-3 font-bold">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredEvents.map((evt) => {
                      const indRec = getIndianRecord(evt);
                      return (
                        <tr
                          key={evt.id}
                          className={`transition ${isBright ? 'hover:bg-slate-50' : 'hover:bg-slate-900/60'}`}
                        >
                          <td className="p-3 align-top">
                            <div className="font-bold text-slate-900 dark:text-white">{evt.name}</div>
                            <div className="text-[10px] text-slate-400 uppercase font-mono">{evt.category} • {evt.unit}</div>
                          </td>
                          {activeCols.map((col) => {
                            const params = resolveEventCategoryParameters(evt, col.cat);
                            const ind = col.indSex === 'men' ? indRec?.men : col.indSex === 'women' ? indRec?.women : params?.indianRecord;
                            return (
                              <td key={col.badge} className="p-3 align-top space-y-0.5">
                                {params?.implementWeightKg !== undefined && (
                                  <div><strong>Implement:</strong> {params.implementWeightKg} kg</div>
                                )}
                                {params?.hurdleHeightM !== undefined && (
                                  <div><strong>Hurdles:</strong> {params.hurdleHeightM}m</div>
                                )}
                                {params?.worldRecord && (
                                  <div className="text-[11px]">
                                    <span className="font-bold text-amber-600 dark:text-amber-400">WR: {params.worldRecord.mark}</span>
                                    <span className="text-[10px] text-slate-400"> ({params.worldRecord.athlete})</span>
                                  </div>
                                )}
                                {ind && (
                                  <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                    🇮🇳 NR: {ind.mark} ({ind.athlete})
                                  </div>
                                )}
                                {params?.qualifyingStandard && (
                                  <div className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                                    Std: {params.qualifyingStandard}
                                  </div>
                                )}
                                {params?.benchmarks?.elite && (
                                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Elite: {params.benchmarks.elite}
                                  </div>
                                )}
                                {!params && <span className="text-slate-400">—</span>}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
