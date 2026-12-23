import {
  ALL_COMPETITION_GROUPS,
  COMPETITION_GROUPS_INFO,
  CompetitionGroupCategory,
} from '@/types/athlete';
import { AthleticsEventDefinition } from '@/types/athletics';
import {
  AthleteMultiEventSummaryRow,
  AthleteMultiEventSummarySheet,
  AthleteSummaryEventCell,
  RankedTrialRow,
  RankedTrialSheet,
  TrialAthleteEntry,
  TrialCustomEvent,
  TrialMeet,
  TrialPerformanceEntry,
  TrialPerformanceStatus,
  TriathlonVariantRecommendation,
  U14TriathlonComparisonRow,
  U14TriathlonComparisonSheet,
  U16PentathlonSummary,
} from '@/types/trials';
import { SEED_ATHLETICS_EVENTS } from '@/lib/data/seed-events';
import {
  filterEventForCategory,
  resolveEventCategoryParameters,
} from '@/lib/data/event-category-helpers';
import { evaluateCategoryPerformance } from '@/lib/scoring/wa-points';

/**
 * Maps every combined event ID to its constituent individual event IDs.
 * Selecting a combined event expands into each event's performance mark rather than asking for a manual point total.
 */
export const COMBINED_EVENT_COMPONENT_IDS: Record<string, string[]> = {
  'evt-decathlon': [
    'evt-100m',
    'evt-long-jump',
    'evt-shot-put',
    'evt-high-jump',
    'evt-400m',
    'evt-110mh',
    'evt-discus-throw',
    'evt-pole-vault',
    'evt-javelin-throw',
    'evt-1500m',
  ],
  'evt-heptathlon': [
    'evt-100mh',
    'evt-high-jump',
    'evt-shot-put',
    'evt-200m',
    'evt-long-jump',
    'evt-javelin-throw',
    'evt-800m',
  ],
  'evt-indoor-pentathlon': [
    'evt-60mh',
    'evt-high-jump',
    'evt-shot-put',
    'evt-long-jump',
    'evt-800m',
  ],
  'evt-indoor-heptathlon': [
    'evt-60m',
    'evt-long-jump',
    'evt-shot-put',
    'evt-high-jump',
    'evt-60mh',
    'evt-pole-vault',
    'evt-1000m-trial',
  ],
  'evt-u16-pentathlon': [
    'evt-60m',
    'evt-80mh',
    'evt-long-jump-5m',
    'evt-shot-put',
    'evt-600m-trial',
  ],
  'evt-u14-triathlon-a': ['evt-60m', 'evt-long-jump-5m', 'evt-high-jump'],
  'evt-u14-triathlon-b': ['evt-60m', 'evt-long-jump-5m', 'evt-back-throw-1kg'],
  'evt-u14-triathlon-c': ['evt-60m', 'evt-long-jump-5m', 'evt-600m-trial'],
};

export function expandSelectedEventIds(
  eventIds: string[],
  category?: CompetitionGroupCategory
): string[] {
  const meta = category ? COMPETITION_GROUPS_INFO[category] : undefined;
  const isMale = meta?.sex === 'male';
  const isU18 = meta?.division === 'u18';
  const out = new Set<string>();
  for (const id of eventIds) {
    const components = COMBINED_EVENT_COMPONENT_IDS[id];
    if (components && components.length > 0) {
      for (const cid of components) {
        // U18 Boys Heptathlon uses 110m Hurdles instead of 100m Hurdles
        if (id === 'evt-heptathlon' && isMale && cid === 'evt-100mh') {
          out.add('evt-110mh');
        // Official AFI India U18 Heptathlon (Boys & Girls) uses 1000m Run instead of 800m
        } else if (id === 'evt-heptathlon' && isU18 && cid === 'evt-800m') {
          out.add('evt-1000m-trial');
        } else {
          out.add(cid);
        }
      }
    } else {
      out.add(id);
    }
  }
  return Array.from(out);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) as DD/MM/YYYY for consistent Indian/WA display.
 * Leaves empty strings as '' and preserves already-formatted DD/MM/YYYY or unrecognized values.
 */
export function formatDobDisplay(dob?: string | null): string {
  const raw = (dob || '').trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  return raw;
}

export const BOYS_MEN_GROUP_ORDER: CompetitionGroupCategory[] = ALL_COMPETITION_GROUPS.filter(
  (g) => COMPETITION_GROUPS_INFO[g].sex === 'male'
);

export const GIRLS_WOMEN_GROUP_ORDER: CompetitionGroupCategory[] = ALL_COMPETITION_GROUPS.filter(
  (g) => COMPETITION_GROUPS_INFO[g].sex === 'female'
);

/**
 * Strips extra parenthetical labels (e.g. "(Indoor / Drive Phase)", "(Men)", "(Women)")
 * from standard event titles so Trial sheets & pickers stay crisp and clutter-free.
 */
export function formatCleanTrialEventName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim();
}

export type TrialCatalogEvent = AthleticsEventDefinition & {
  isCustom?: boolean;
  allowedSex?: 'all' | 'male' | 'female';
};

export function getTrialEventDisplayName(evt: TrialCatalogEvent): string {
  return evt.isCustom ? evt.name.trim() : formatCleanTrialEventName(evt.name);
}

const DEFAULT_PLACEHOLDER_CLUBS = new Set([
  'National Athletics High Performance Centre',
  'National Athletics Performance Academy',
  'Athletics Performance & Selection Board',
]);

/**
 * Omits legacy/placeholder default organization names so athletes without an explicitly
 * entered Club/Squad never show a random club on ranked sheets or CSV exports.
 */
export function resolveDisplayClub(club?: string): string {
  const trimmed = club?.trim() || '';
  return DEFAULT_PLACEHOLDER_CLUBS.has(trimmed) ? '' : trimmed;
}

export function buildTrialEventCatalog(
  customEvents: TrialCustomEvent[] = []
): TrialCatalogEvent[] {
  return [...SEED_ATHLETICS_EVENTS, ...customEvents];
}

export function isTrialEventAllowedForCategory(
  evt: TrialCatalogEvent,
  category: CompetitionGroupCategory
): boolean {
  if (evt.isCustom) {
    const sex = COMPETITION_GROUPS_INFO[category]?.sex;
    if (evt.allowedSex === 'male' && sex !== 'male') return false;
    if (evt.allowedSex === 'female' && sex !== 'female') return false;
    return true;
  }
  return filterEventForCategory(evt, category);
}

/**
 * Formats a trial numeric mark cleanly:
 * - Track < 60s -> "10.84s", Track >= 60s -> "2:04.51"
 * - Field -> "6.84m"
 * - Points -> "1420 pts"
 */
export function formatTrialMark(
  mark: number | undefined,
  unit: AthleticsEventDefinition['unit'],
  status: TrialPerformanceStatus = 'OK'
): string {
  const hasMark = mark !== undefined && Number.isFinite(mark) && mark > 0;
  let formattedMark = '';

  if (hasMark && mark !== undefined) {
    if (unit === 'points') {
      formattedMark = `${Math.round(mark)} pts`;
    } else if (unit === 'meters') {
      formattedMark = `${mark.toFixed(2)}m`;
    } else if (mark < 60) {
      formattedMark = `${mark.toFixed(2)}s`;
    } else {
      const totalSeconds = mark;
      const hours = Math.floor(totalSeconds / 3600);
      const remAfterHours = totalSeconds - hours * 3600;
      const minutes = Math.floor(remAfterHours / 60);
      const seconds = remAfterHours - minutes * 60;
      const secStr = seconds.toFixed(2).padStart(5, '0');
      formattedMark =
        hours > 0
          ? `${hours}:${String(minutes).padStart(2, '0')}:${secStr}`
          : `${minutes}:${secStr}`;
    }
  }

  if (status !== 'OK') {
    return status === 'DQ' && formattedMark ? `DQ (${formattedMark})` : status;
  }

  return formattedMark || '—';
}

/**
 * Parses either plain decimal numbers ("11.24", "6.85") or MM:SS.xx / HH:MM:SS.xx strings ("1:54.30")
 * into raw numeric seconds / meters / points.
 */
export function parseTrialMarkInput(
  rawInput: string,
  unit: AthleticsEventDefinition['unit']
): number | undefined {
  const trimmed = rawInput.trim();
  if (!trimmed) return undefined;

  if (unit === 'seconds' && trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p.trim()));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return undefined;
    if (parts.length === 2) {
      const [m, s] = parts;
      const val = m * 60 + s;
      return val > 0 ? Number(val.toFixed(3)) : undefined;
    }
    if (parts.length === 3) {
      const [h, m, s] = parts;
      const val = h * 3600 + m * 60 + s;
      return val > 0 ? Number(val.toFixed(3)) : undefined;
    }
    return undefined;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return parsed;
}

export function extractValidAttempts(
  attempts: Array<number | null | undefined> | undefined
): number[] {
  if (!Array.isArray(attempts)) return [];
  return attempts.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
}

export function deriveBestFromEntry(
  entry: TrialPerformanceEntry | undefined,
  measurementDirection: AthleticsEventDefinition['measurementDirection']
): {
  bestMark?: number;
  sortedAttempts: number[];
} {
  if (!entry || (entry.status !== 'OK' && entry.status !== 'DQ')) {
    return { bestMark: undefined, sortedAttempts: [] };
  }
  const validAttempts = extractValidAttempts(entry.attempts);
  if (validAttempts.length > 0) {
    const sorted = [...validAttempts].sort((a, b) =>
      measurementDirection === 'lower_is_better' ? a - b : b - a
    );
    return {
      bestMark: sorted[0],
      sortedAttempts: sorted,
    };
  }
  if (typeof entry.rawMark === 'number' && Number.isFinite(entry.rawMark) && entry.rawMark > 0) {
    return {
      bestMark: entry.rawMark,
      sortedAttempts: [entry.rawMark],
    };
  }
  return { bestMark: undefined, sortedAttempts: [] };
}

function compareSortedAttemptTieBreak(aSorted: number[], bSorted: number[]): number {
  const maxLen = Math.max(aSorted.length, bSorted.length);
  for (let i = 1; i < maxLen; i++) {
    const valA = aSorted[i] ?? -1;
    const valB = bSorted[i] ?? -1;
    if (Math.abs(valA - valB) > 1e-6) {
      return valB - valA;
    }
  }
  return 0;
}

function areSortedAttemptsEqual(aSorted: number[], bSorted: number[]): boolean {
  const maxLen = Math.max(aSorted.length, bSorted.length);
  for (let i = 1; i < maxLen; i++) {
    const valA = aSorted[i] ?? -1;
    const valB = bSorted[i] ?? -1;
    if (Math.abs(valA - valB) > 1e-6) return false;
  }
  return true;
}

const NON_FINISH_ORDER: Record<TrialPerformanceStatus, number> = {
  OK: 0,
  NM: 1,
  DQ: 2,
  DNF: 3,
  DNS: 4,
};

/**
 * Ranks all athletes enrolled in a single (CompetitionGroupCategory + Event) trial sheet
 * top-to-last using World Athletics competition ranking (1, 2, 2, 4) and second/third-best
 * field attempt tie-breakers where attempts are recorded.
 */
export function rankTrialSheetEntries(
  eventDef: AthleticsEventDefinition,
  competitionCategory: CompetitionGroupCategory,
  athletesInEvent: TrialAthleteEntry[],
  performanceByAthleteId: Map<string, TrialPerformanceEntry>
): RankedTrialRow[] {
  const dir = eventDef.measurementDirection;
  const resolvedParams = resolveEventCategoryParameters(eventDef, competitionCategory);

  let headerSpecLabel: string | undefined;
  if (resolvedParams?.implementSpec) {
    headerSpecLabel = resolvedParams.implementSpec;
  } else if (resolvedParams?.hurdleHeightM !== undefined) {
    headerSpecLabel = `${resolvedParams.hurdleHeightM} m Hurdle Height${resolvedParams.hurdleSpacing ? ` · ${resolvedParams.hurdleSpacing}` : ''
      }`;
  } else if (resolvedParams?.implementWeightKg !== undefined) {
    headerSpecLabel = `${resolvedParams.implementWeightKg} kg Implement`;
  }

  interface SortCandidate {
    athlete: TrialAthleteEntry;
    entry?: TrialPerformanceEntry;
    status: TrialPerformanceStatus;
    hasLegalMark: boolean;
    bestMark?: number;
    sortedAttempts: number[];
    secondBest?: number;
    thirdBest?: number;
    evalResult?: ReturnType<typeof evaluateCategoryPerformance>;
  }

  const candidates: SortCandidate[] = athletesInEvent.map((athlete) => {
    const entry = performanceByAthleteId.get(athlete.id);
    const status: TrialPerformanceStatus = entry?.status ?? 'OK';
    const { bestMark, sortedAttempts } = deriveBestFromEntry(entry, dir);
    const hasLegalMark = status === 'OK' && bestMark !== undefined && bestMark > 0;

    let evalResult: ReturnType<typeof evaluateCategoryPerformance> | undefined;
    if (hasLegalMark && bestMark !== undefined) {
      evalResult = evaluateCategoryPerformance(
        eventDef.code,
        bestMark,
        competitionCategory,
        eventDef.isWindApplicable ? entry?.windMps : undefined,
        entry?.timingMethod ?? 'FAT'
      );
    }

    return {
      athlete,
      entry,
      status,
      hasLegalMark,
      bestMark,
      sortedAttempts,
      secondBest: sortedAttempts[1],
      thirdBest: sortedAttempts[2],
      evalResult,
    };
  });

  candidates.sort((a, b) => {
    // 1. Valid OK marks always rank above pending or DNS/DNF/DQ/NM
    if (a.hasLegalMark && !b.hasLegalMark) return -1;
    if (!a.hasLegalMark && b.hasLegalMark) return 1;

    if (a.hasLegalMark && b.hasLegalMark && a.bestMark !== undefined && b.bestMark !== undefined) {
      // Compare effective mark if hand-timed conversion applies on track sprints?
      // Primary trial rank compares primary best mark (or effectiveMark when mixed FAT/hand).
      const markA =
        eventDef.unit === 'seconds' && a.entry?.timingMethod === 'hand' && a.evalResult
          ? a.evalResult.effectiveMark
          : a.bestMark;
      const markB =
        eventDef.unit === 'seconds' && b.entry?.timingMethod === 'hand' && b.evalResult
          ? b.evalResult.effectiveMark
          : b.bestMark;

      if (Math.abs(markA - markB) > 1e-6) {
        return dir === 'lower_is_better' ? markA - markB : markB - markA;
      }

      // Field attempts tie-break across all recorded attempts: 2nd best, 3rd best, 4th best...
      if (dir === 'higher_is_better') {
        const tieCmp = compareSortedAttemptTieBreak(a.sortedAttempts, b.sortedAttempts);
        if (tieCmp !== 0) return tieCmp;
      }

      // Exact tie -> alphabetical fallback
      return a.athlete.fullName.localeCompare(b.athlete.fullName);
    }

    // 2. Non-legal rows: pending ('OK' with no mark) vs NM / DQ / DNF / DNS
    const aHasEntryStatus = a.status !== 'OK';
    const bHasEntryStatus = b.status !== 'OK';
    if (aHasEntryStatus && !bHasEntryStatus) return -1;
    if (!aHasEntryStatus && bHasEntryStatus) return 1;

    if (a.status !== b.status) {
      return NON_FINISH_ORDER[a.status] - NON_FINISH_ORDER[b.status];
    }

    return a.athlete.fullName.localeCompare(b.athlete.fullName);
  });

  // Assign standard competition ranking (1, 2, 2, 4) among legal finishers
  let previousTuple: { mark: number; sortedAttempts: number[] } | null = null;
  let previousRank = 0;

  return candidates.map((cand, index): RankedTrialRow => {
    let rank: number | null = null;
    let rankDisplay = cand.status === 'OK' ? '—' : cand.status;

    if (cand.hasLegalMark && cand.bestMark !== undefined) {
      const effective =
        eventDef.unit === 'seconds' && cand.entry?.timingMethod === 'hand' && cand.evalResult
          ? cand.evalResult.effectiveMark
          : cand.bestMark;

      const isTieWithPrev =
        previousTuple !== null &&
        Math.abs(previousTuple.mark - effective) <= 1e-6 &&
        (dir !== 'higher_is_better' ||
          areSortedAttemptsEqual(previousTuple.sortedAttempts, cand.sortedAttempts));

      rank = isTieWithPrev ? previousRank : index + 1;
      previousRank = rank;
      previousTuple = { mark: effective, sortedAttempts: cand.sortedAttempts };
      rankDisplay = String(rank);
    }

    const attemptsFormatted = cand.entry?.attempts?.map((a) =>
      typeof a === 'number' && Number.isFinite(a) && a > 0
        ? formatTrialMark(a, eventDef.unit, 'OK')
        : 'X'
    );

    const bestMarkFormatted = formatTrialMark(cand.bestMark, eventDef.unit, cand.status);

    return {
      rank,
      rankDisplay,
      athlete: cand.athlete,
      entry: cand.entry,
      eventDef,
      competitionCategory,
      bestMark: cand.bestMark,
      bestMarkFormatted,
      attemptsFormatted,
      tieBreakSecondBest: cand.secondBest,
      tieBreakThirdBest: cand.thirdBest,
      windMps: eventDef.isWindApplicable ? cand.entry?.windMps : undefined,
      timingMethod: cand.entry?.timingMethod,
      status: cand.status,
      waPoints: cand.evalResult && cand.evalResult.waPoints > 0 ? cand.evalResult.waPoints : undefined,
      categoryTier:
        cand.evalResult && cand.evalResult.waPoints > 0 ? cand.evalResult.categoryTier : undefined,
      categoryPercentile: cand.evalResult?.categoryPercentile,
      implementOrHurdleLabel: cand.evalResult?.implementOrHurdleLabel ?? headerSpecLabel,
      notes: cand.entry?.notes,
    };
  });
}

/**
 * Generates strictly separated result sheets where EVERY sheet equals ONE Event + ONE Age Group
 * (and Boys/Men vs Girls/Women are never mixed).
 * Only athletes who explicitly included that eventId in their trial selection are included.
 */
export function buildGroupWiseEventSheets(
  meetId: string,
  athletes: TrialAthleteEntry[],
  performances: TrialPerformanceEntry[],
  eventCatalog: TrialCatalogEvent[] = SEED_ATHLETICS_EVENTS
): RankedTrialSheet[] {
  const meetAthletes = athletes.filter((a) => a.meetId === meetId);
  const meetPerformances = performances.filter((p) => p.meetId === meetId);
  const eventIndexMap = new Map<string, number>();
  eventCatalog.forEach((evt, idx) => eventIndexMap.set(evt.id, idx));
  const eventById = new Map<string, TrialCatalogEvent>();
  eventCatalog.forEach((evt) => eventById.set(evt.id, evt));

  const sheets: RankedTrialSheet[] = [];

  for (const competitionCategory of ALL_COMPETITION_GROUPS) {
    const groupMeta = COMPETITION_GROUPS_INFO[competitionCategory];
    const groupAthletes = meetAthletes.filter(
      (a) => a.competitionCategory === competitionCategory
    );
    if (groupAthletes.length === 0) continue;

    // Collect only the individual events selected by athletes in this exact age group
    // (any combined event selection is automatically expanded into its individual event performances)
    const activeEventIds = new Set<string>();
    for (const athlete of groupAthletes) {
      for (const evtId of expandSelectedEventIds(athlete.selectedEventIds, competitionCategory)) {
        const evt = eventById.get(evtId);
        if (evt && isTrialEventAllowedForCategory(evt, competitionCategory)) {
          activeEventIds.add(evtId);
        }
      }
    }

    const orderedEventIds = Array.from(activeEventIds).sort(
      (a, b) => (eventIndexMap.get(a) ?? 9999) - (eventIndexMap.get(b) ?? 9999)
    );

    for (const eventId of orderedEventIds) {
      const eventDef = eventById.get(eventId);
      if (!eventDef) continue;
      const cleanName = getTrialEventDisplayName(eventDef);

      const athletesInEvent = groupAthletes.filter((a) =>
        expandSelectedEventIds(a.selectedEventIds, competitionCategory).includes(eventId)
      );
      if (athletesInEvent.length === 0) continue;

      const perfMap = new Map<string, TrialPerformanceEntry>();
      for (const p of meetPerformances) {
        if (p.eventId === eventId && p.competitionCategory === competitionCategory) {
          perfMap.set(p.trialAthleteId, p);
        }
      }

      const rows = rankTrialSheetEntries(
        eventDef,
        competitionCategory,
        athletesInEvent,
        perfMap
      );

      const resolvedParams = resolveEventCategoryParameters(eventDef, competitionCategory);
      let implementOrHurdleLabel: string | undefined;
      if (resolvedParams?.implementSpec) {
        implementOrHurdleLabel = resolvedParams.implementSpec;
      } else if (resolvedParams?.hurdleHeightM !== undefined) {
        implementOrHurdleLabel = `${resolvedParams.hurdleHeightM} m Hurdles${resolvedParams.hurdleSpacing ? ` (${resolvedParams.hurdleSpacing})` : ''
          }`;
      } else if (resolvedParams?.implementWeightKg !== undefined) {
        implementOrHurdleLabel = `${resolvedParams.implementWeightKg} kg Implement`;
      }

      sheets.push({
        sheetKey: `${competitionCategory}__${eventId}`,
        meetId,
        competitionCategory,
        categoryLabel: groupMeta.label,
        categoryShortLabel: groupMeta.shortLabel,
        categoryCode: groupMeta.code,
        sex: groupMeta.sex,
        ageDivision: groupMeta.division,
        eventId,
        eventCode: eventDef.code,
        eventName: cleanName,
        eventCategory: eventDef.category,
        unit: eventDef.unit,
        measurementDirection: eventDef.measurementDirection,
        isWindApplicable: eventDef.isWindApplicable,
        implementOrHurdleLabel,
        qualifyingStandard: resolvedParams?.qualifyingStandard,
        totalRegistered: athletesInEvent.length,
        scoredCount: rows.filter((r) => r.rank !== null).length,
        rows,
      });
    }
  }

  return sheets;
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTrialSheetToCsv(sheet: RankedTrialSheet, meet?: TrialMeet): string {
  const lines: string[] = [];
  lines.push(
    [
      escapeCsvCell(meet?.name || 'Event Selection Trials'),
      escapeCsvCell(meet?.venue || ''),
      escapeCsvCell(meet?.date || ''),
    ].join(',')
  );
  lines.push(
    [
      escapeCsvCell(`Age Group: ${sheet.categoryLabel}`),
      escapeCsvCell(`Event: ${sheet.eventName}`),
      escapeCsvCell(sheet.implementOrHurdleLabel || ''),
    ].join(',')
  );
  lines.push('');

  const hasDobColumn = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const hasClubColumn = sheet.rows.some((r) => Boolean(resolveDisplayClub(r.athlete.clubOrSquad)));
  const hasWindValues =
    sheet.isWindApplicable && sheet.rows.some((r) => r.windMps !== undefined);
  const maxAttempts = Math.max(
    0,
    ...sheet.rows.map((r) => r.attemptsFormatted?.length ?? 0)
  );
  const attemptHeaders = Array.from({ length: maxAttempts }, (_, i) => `Attempt ${i + 1}`);

  const headers = [
    'Rank',
    'Athlete Name',
    ...(hasDobColumn ? ['DOB'] : []),
    ...(hasClubColumn ? ['Club / Squad'] : []),
    'Age Group',
    'Event',
    'Best Mark',
    ...attemptHeaders,
    ...(hasWindValues ? ['Wind (m/s)'] : []),
    ...(sheet.unit === 'seconds' ? ['Timing'] : []),
    'Status',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const row of sheet.rows) {
    const attemptCells = Array.from(
      { length: maxAttempts },
      (_, i) => row.attemptsFormatted?.[i] ?? ''
    );
    const clubVal = resolveDisplayClub(row.athlete.clubOrSquad);
    const base = [
      row.rankDisplay,
      row.athlete.fullName,
      ...(hasDobColumn ? [formatDobDisplay(row.athlete.dateOfBirth)] : []),
      ...(hasClubColumn ? [clubVal] : []),
      sheet.categoryLabel,
      sheet.eventName,
      row.bestMarkFormatted,
      ...attemptCells,
      ...(hasWindValues
        ? [row.windMps !== undefined ? row.windMps.toFixed(1) : '']
        : []),
      ...(sheet.unit === 'seconds' ? [row.timingMethod || 'FAT'] : []),
      row.status,
    ];
    lines.push(base.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

export function exportAllTrialSheetsToCsv(sheets: RankedTrialSheet[], meet?: TrialMeet): string {
  return sheets.map((s) => exportTrialSheetToCsv(s, meet)).join('\r\n\r\n');
}

/**
 * Builds one side-by-side Athlete Multi-Event Performance & Official Points summary sheet
 * per Age Group + Section (Boys/Men vs Girls/Women).
 */
export function buildAthleteMultiEventSummaries(
  athletes: TrialAthleteEntry[],
  rankedSheets: RankedTrialSheet[]
): AthleteMultiEventSummarySheet[] {
  const orderedCategories: CompetitionGroupCategory[] = [
    ...BOYS_MEN_GROUP_ORDER,
    ...GIRLS_WOMEN_GROUP_ORDER,
  ];
  const summaries: AthleteMultiEventSummarySheet[] = [];

  for (const cat of orderedCategories) {
    const groupAthletes = athletes.filter((a) => a.competitionCategory === cat);
    if (groupAthletes.length === 0) continue;

    const groupSheets = rankedSheets.filter((s) => s.competitionCategory === cat);
    if (groupSheets.length === 0) continue;

    const events = groupSheets.map((s) => ({
      eventId: s.eventId,
      eventCode: s.eventCode,
      eventName: s.eventName,
    }));

    const rowsUnsorted = groupAthletes
      .filter((a) => a.selectedEventIds.length > 0)
      .map((ath) => {
        const cellsByEventId: Record<string, AthleteSummaryEventCell> = {};
        let eventsScoredCount = 0;
        let totalOfficialPoints = 0;

        for (const sheet of groupSheets) {
          const matchRow = sheet.rows.find((r) => r.athlete.id === ath.id);
          if (!matchRow) continue;
          const pts = matchRow.waPoints ?? 0;
          if (matchRow.status === 'OK' && matchRow.bestMark !== undefined) {
            eventsScoredCount++;
            totalOfficialPoints += pts;
          }
          cellsByEventId[sheet.eventId] = {
            eventId: sheet.eventId,
            eventCode: sheet.eventCode,
            eventName: sheet.eventName,
            bestMarkFormatted: matchRow.bestMarkFormatted,
            rankDisplay: matchRow.rankDisplay,
            status: matchRow.status,
            waPoints: matchRow.waPoints,
          };
        }

        let strongestEvent: { eventName: string; points: number } | undefined;
        const pointsByNormCode = new Map<string, { eventName: string; points: number }>();

        for (const cell of Object.values(cellsByEventId)) {
          if (cell.status !== 'OK' || !cell.waPoints || cell.waPoints <= 0) continue;
          const norm = cell.eventCode.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
          const prev = pointsByNormCode.get(norm);
          if (!prev || cell.waPoints > prev.points) {
            pointsByNormCode.set(norm, { eventName: cell.eventName, points: cell.waPoints });
          }
          if (!strongestEvent || cell.waPoints > strongestEvent.points) {
            strongestEvent = { eventName: cell.eventName, points: cell.waPoints };
          }
        }

        const pickBestLeg = (codes: string[]): { eventName: string; points: number } | undefined => {
          let best: { eventName: string; points: number } | undefined;
          for (const code of codes) {
            const hit = pointsByNormCode.get(code);
            if (hit && (!best || hit.points > best.points)) {
              best = hit;
            }
          }
          return best;
        };

        const sprintLeg = pickBestLeg(['60m', '50m', '100m']);
        const jumpLeg = pickBestLeg(['long_jump_5m', 'long_jump']);
        const legA = pickBestLeg(['high_jump']);
        const legB = pickBestLeg(['back_throw_1kg', 'shot_put']);
        const legC = pickBestLeg(['600m_trial', '800m']);

        let recommendedTriathlon: TriathlonVariantRecommendation | undefined;
        const variantDefs: Array<{
          variant: 'Triathlon A' | 'Triathlon B' | 'Triathlon C';
          fallbackLabel: string;
          thirdLeg: { eventName: string; points: number } | undefined;
        }> = [
          { variant: 'Triathlon A', fallbackLabel: 'High Jump', thirdLeg: legA },
          { variant: 'Triathlon B', fallbackLabel: 'Back Throw 1kg', thirdLeg: legB },
          { variant: 'Triathlon C', fallbackLabel: '600m', thirdLeg: legC },
        ];

        const scoredVariants = variantDefs
          .filter((v) => v.thirdLeg !== undefined)
          .map((v) => {
            const thirdPts = v.thirdLeg!.points;
            const totalPoints = (sprintLeg?.points ?? 0) + (jumpLeg?.points ?? 0) + thirdPts;
            const eventsCount =
              (sprintLeg ? 1 : 0) + (jumpLeg ? 1 : 0) + (v.thirdLeg ? 1 : 0);
            return {
              variant: v.variant,
              thirdEventName: v.thirdLeg!.eventName || v.fallbackLabel,
              totalPoints,
              thirdEventPoints: thirdPts,
              eventsCount,
            };
          });

        if (scoredVariants.length > 0) {
          const sortedVariants = [...scoredVariants].sort((a, b) => {
            if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
            return b.thirdEventPoints - a.thirdEventPoints;
          });
          const best = sortedVariants[0];
          recommendedTriathlon = {
            variant: best.variant,
            thirdEventName: best.thirdEventName,
            thirdEventPoints: best.thirdEventPoints,
            triathlonTotalPoints: best.totalPoints,
            eventsCount: best.eventsCount,
            allVariantScores: sortedVariants,
          };
        }

        let u16Pentathlon: U16PentathlonSummary | undefined;
        if (COMPETITION_GROUPS_INFO[cat].division === 'u16') {
          const pentaDefs: Array<{ label: string; codes: string[] }> = [
            { label: '60m', codes: ['60m', '50m', '100m'] },
            { label: '80mH', codes: ['80m_hurdles', '60m_hurdles', '55m_hurdles', '50m_hurdles', '100m_hurdles', '110m_hurdles'] },
            { label: 'LJ', codes: ['long_jump_5m', 'long_jump'] },
            { label: 'SP', codes: ['shot_put'] },
            { label: '600m', codes: ['600m_trial', '800m'] },
          ];
          const legs: U16PentathlonSummary['legs'] = [];
          let pentaTotal = 0;
          for (const def of pentaDefs) {
            const hit = pickBestLeg(def.codes);
            if (hit) {
              legs.push({ label: def.label, eventName: hit.eventName, points: hit.points });
              pentaTotal += hit.points;
            }
          }
          if (legs.length > 0) {
            u16Pentathlon = {
              totalPoints: pentaTotal,
              eventsCount: legs.length,
              legs,
            };
          }
        }

        return {
          athlete: ath,
          cellsByEventId,
          eventsEnteredCount: Object.keys(cellsByEventId).length,
          eventsScoredCount,
          totalOfficialPoints,
          recommendedTriathlon,
          u16Pentathlon,
          strongestEvent,
        };
      })
      .filter((r) => r.eventsEnteredCount > 0);

    if (rowsUnsorted.length === 0) continue;

    rowsUnsorted.sort((a, b) => {
      if (b.totalOfficialPoints !== a.totalOfficialPoints) {
        return b.totalOfficialPoints - a.totalOfficialPoints;
      }
      if (b.eventsScoredCount !== a.eventsScoredCount) {
        return b.eventsScoredCount - a.eventsScoredCount;
      }
      return a.athlete.fullName.localeCompare(b.athlete.fullName);
    });

    let prevPoints: number | null = null;
    let prevRank = 0;
    const rows: AthleteMultiEventSummaryRow[] = rowsUnsorted.map((r, idx) => {
      const rank =
        prevPoints !== null && r.totalOfficialPoints === prevPoints ? prevRank : idx + 1;
      prevPoints = r.totalOfficialPoints;
      prevRank = rank;
      return {
        rank,
        ...r,
      };
    });

    const meta = COMPETITION_GROUPS_INFO[cat];
    summaries.push({
      sheetKey: `summary::${cat}`,
      meetId: groupAthletes[0].meetId,
      competitionCategory: cat,
      categoryLabel: meta.label,
      categoryShortLabel: meta.shortLabel,
      sex: meta.sex,
      ageDivision: meta.division,
      events,
      rows,
    });
  }

  return summaries;
}

export function exportAthleteMultiEventSummaryToCsv(
  sheet: AthleteMultiEventSummarySheet,
  meet?: TrialMeet
): string {
  const lines: string[] = [];
  lines.push(
    [
      escapeCsvCell(meet?.name || 'Event Selection Trials'),
      escapeCsvCell(meet?.venue || ''),
      escapeCsvCell(meet?.date || ''),
    ].join(',')
  );
  lines.push(
    [
      escapeCsvCell(`Age Group: ${sheet.categoryLabel}`),
      escapeCsvCell('Multi-Event Athlete Performance & Official Points Summary'),
    ].join(',')
  );
  lines.push('');

  const hasDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const hasClub = sheet.rows.some((r) => Boolean(resolveDisplayClub(r.athlete.clubOrSquad)));
  const eventHeaders = sheet.events.flatMap((e) => [
    `${e.eventName} (Mark)`,
    `${e.eventName} (Pts)`,
  ]);

  const headers = [
    'Rank',
    'Athlete Name',
    ...(hasDob ? ['DOB'] : []),
    ...(hasClub ? ['Club / Squad'] : []),
    ...eventHeaders,
    'Events',
    'Total Official Points',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const row of sheet.rows) {
    const clubVal = resolveDisplayClub(row.athlete.clubOrSquad);
    const eventCells = sheet.events.flatMap((e) => {
      const cell = row.cellsByEventId[e.eventId];
      if (!cell) return ['', ''];
      return [
        cell.bestMarkFormatted,
        cell.waPoints !== undefined ? String(cell.waPoints) : '',
      ];
    });
    const base = [
      row.rank,
      row.athlete.fullName,
      ...(hasDob ? [formatDobDisplay(row.athlete.dateOfBirth)] : []),
      ...(hasClub ? [clubVal] : []),
      ...eventCells,
      row.eventsEnteredCount,
      row.totalOfficialPoints,
    ];
    lines.push(base.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

export function exportCombinedStandingsToCsv(
  sheet: AthleteMultiEventSummarySheet,
  meet?: TrialMeet
): string {
  const lines: string[] = [];
  lines.push(
    [
      escapeCsvCell(meet?.name || 'Event Selection Trials'),
      escapeCsvCell(meet?.venue || ''),
      escapeCsvCell(meet?.date || ''),
    ].join(',')
  );
  lines.push(
    [
      escapeCsvCell(`Age Group: ${sheet.categoryLabel}`),
      escapeCsvCell('Combined Total Points Standings (All Events)'),
    ].join(',')
  );
  lines.push('');

  const hasDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const hasClub = sheet.rows.some((r) => Boolean(resolveDisplayClub(r.athlete.clubOrSquad)));

  const headers = [
    'Rank',
    'Athlete Name',
    ...(hasDob ? ['DOB'] : []),
    ...(hasClub ? ['Club / Squad'] : []),
    'Events & Points Breakdown',
    'Strongest Triathlon / Event',
    'Events Scored',
    'Total Combined Points',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const row of sheet.rows) {
    const clubVal = resolveDisplayClub(row.athlete.clubOrSquad);
    const breakdown = sheet.events
      .map((e) => {
        const cell = row.cellsByEventId[e.eventId];
        if (!cell) return null;
        const ptsPart = cell.waPoints !== undefined && cell.waPoints > 0 ? `${cell.waPoints} pts` : cell.status;
        return `${e.eventName}: ${cell.bestMarkFormatted} (${ptsPart})`;
      })
      .filter(Boolean)
      .join(' | ');

    const strengthLabel = row.u16Pentathlon
      ? `U16 Pentathlon (${row.u16Pentathlon.eventsCount}/5 events: ${row.u16Pentathlon.totalPoints} pts)`
      : row.recommendedTriathlon
        ? `${row.recommendedTriathlon.variant} (${row.recommendedTriathlon.thirdEventName}: ${row.recommendedTriathlon.thirdEventPoints} pts | Total: ${row.recommendedTriathlon.triathlonTotalPoints} pts)`
        : row.strongestEvent
          ? `${row.strongestEvent.eventName} (${row.strongestEvent.points} pts)`
          : '';

    const base = [
      row.rank,
      row.athlete.fullName,
      ...(hasDob ? [formatDobDisplay(row.athlete.dateOfBirth)] : []),
      ...(hasClub ? [clubVal] : []),
      breakdown,
      strengthLabel,
      `${row.eventsScoredCount}/${row.eventsEnteredCount}`,
      row.totalOfficialPoints,
    ];
    lines.push(base.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

/**
 * Converts a 50m sprint time (seconds) into an equivalent 60m dash time (seconds)
 * using standard sprint velocity continuation (60m ≈ 50m * 1.175).
 */
export function convert50mTo60mDash(time50mSec: number): number {
  return Number((time50mSec * 1.175).toFixed(2));
}

/**
 * Builds U14-only Triathlon A / B / C comparison sheets (Boys U14 & Girls U14),
 * automatically converting 50m times to 60m dash points when 60m was not run directly.
 */
export function buildU14TriathlonComparisonSheets(
  athletes: TrialAthleteEntry[],
  rankedSheets: RankedTrialSheet[]
): U14TriathlonComparisonSheet[] {
  const u14Categories: CompetitionGroupCategory[] = [
    'sub_junior_boys_u14',
    'sub_junior_girls_u14',
  ];
  const sheets: U14TriathlonComparisonSheet[] = [];

  for (const cat of u14Categories) {
    const groupAthletes = athletes.filter((a) => a.competitionCategory === cat);
    if (groupAthletes.length === 0) continue;

    const groupSheets = rankedSheets.filter((s) => s.competitionCategory === cat);
    if (groupSheets.length === 0) continue;

    const rowsUnsorted = groupAthletes
      .filter((a) => a.selectedEventIds.length > 0)
      .map((ath) => {
        const byCode = new Map<string, RankedTrialRow>();
        for (const sheet of groupSheets) {
          const match = sheet.rows.find((r) => r.athlete.id === ath.id);
          if (!match) continue;
          const norm = sheet.eventCode.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
          const prev = byCode.get(norm);
          if (!prev || (match.waPoints ?? 0) > (prev.waPoints ?? 0)) {
            byCode.set(norm, match);
          }
        }

        // 1. 60m Dash (or convert 50m -> 60m Dash)
        let sprint60mTimeStr = '—';
        let sprintConvertedFrom50m: string | undefined;
        let sprint60mPoints = 0;

        const row60m = byCode.get('60m');
        const row50m = byCode.get('50m');
        if (row60m && row60m.status === 'OK' && row60m.bestMark !== undefined) {
          sprint60mTimeStr = row60m.bestMarkFormatted;
          sprint60mPoints = row60m.waPoints ?? 0;
        } else if (row50m && row50m.status === 'OK' && row50m.bestMark !== undefined) {
          const conv60m = convert50mTo60mDash(row50m.bestMark);
          const eval60 = evaluateCategoryPerformance(
            '60m',
            conv60m,
            cat,
            row50m.windMps,
            row50m.timingMethod || 'FAT'
          );
          sprint60mTimeStr = `${conv60m.toFixed(2)}s`;
          sprintConvertedFrom50m = `50m: ${row50m.bestMarkFormatted} → 60m`;
          sprint60mPoints = eval60.waPoints;
        }

        // 2. Long Jump (5m Approach or standard LJ)
        const lj5m = byCode.get('long_jump_5m');
        const ljStd = byCode.get('long_jump');
        const ljRow =
          (lj5m?.waPoints ?? 0) >= (ljStd?.waPoints ?? 0) ? lj5m ?? ljStd : ljStd ?? lj5m;
        const longJumpMarkStr =
          ljRow && ljRow.status === 'OK' && ljRow.bestMark !== undefined
            ? ljRow.bestMarkFormatted
            : '—';
        const longJumpPoints = ljRow && ljRow.status === 'OK' ? ljRow.waPoints ?? 0 : 0;

        const baseTwoEvents = sprint60mPoints + longJumpPoints;

        const buildVariant = (codes: string[]) => {
          let bestRow: RankedTrialRow | undefined;
          for (const code of codes) {
            const candidate = byCode.get(code);
            if (
              candidate &&
              candidate.status === 'OK' &&
              candidate.bestMark !== undefined &&
              (!bestRow || (candidate.waPoints ?? 0) > (bestRow.waPoints ?? 0))
            ) {
              bestRow = candidate;
            }
          }
          const thirdPts = bestRow ? bestRow.waPoints ?? 0 : 0;
          return {
            totalPoints: baseTwoEvents + thirdPts,
            thirdEventMarkStr: bestRow ? bestRow.bestMarkFormatted : '—',
            thirdEventPoints: thirdPts,
            hasThirdEvent: Boolean(bestRow),
          };
        };

        const triathlonA = buildVariant(['high_jump']);
        const triathlonB = buildVariant(['back_throw_1kg', 'shot_put']);
        const triathlonC = buildVariant(['600m_trial', '800m']);

        const candidates: Array<{
          label: 'Triathlon A' | 'Triathlon B' | 'Triathlon C';
          pts: number;
          hasThird: boolean;
        }> = [
          { label: 'Triathlon A', pts: triathlonA.totalPoints, hasThird: triathlonA.hasThirdEvent },
          { label: 'Triathlon B', pts: triathlonB.totalPoints, hasThird: triathlonB.hasThirdEvent },
          { label: 'Triathlon C', pts: triathlonC.totalPoints, hasThird: triathlonC.hasThirdEvent },
        ];

        const scoredWithThird = candidates.filter((c) => c.hasThird);
        const pool = scoredWithThird.length > 0 ? scoredWithThird : candidates;
        pool.sort((a, b) => b.pts - a.pts);

        const bestVariant: U14TriathlonComparisonRow['bestVariant'] =
          pool[0] && pool[0].pts > 0 && scoredWithThird.length > 0 ? pool[0].label : '—';
        const bestTotalPoints =
          scoredWithThird.length > 0
            ? pool[0].pts
            : baseTwoEvents;

        return {
          athlete: ath,
          sprint60mTimeStr,
          sprintConvertedFrom50m,
          sprint60mPoints,
          longJumpMarkStr,
          longJumpPoints,
          triathlonA,
          triathlonB,
          triathlonC,
          bestVariant,
          bestTotalPoints,
        };
      });

    if (rowsUnsorted.length === 0) continue;

    rowsUnsorted.sort((a, b) => {
      if (b.bestTotalPoints !== a.bestTotalPoints) return b.bestTotalPoints - a.bestTotalPoints;
      return a.athlete.fullName.localeCompare(b.athlete.fullName);
    });

    let prevPts: number | null = null;
    let prevRank = 0;
    const rows: U14TriathlonComparisonRow[] = rowsUnsorted.map((r, idx) => {
      const rank = prevPts !== null && r.bestTotalPoints === prevPts ? prevRank : idx + 1;
      prevPts = r.bestTotalPoints;
      prevRank = rank;
      return { rank, ...r };
    });

    const meta = COMPETITION_GROUPS_INFO[cat];
    sheets.push({
      sheetKey: `u14-tri::${cat}`,
      meetId: groupAthletes[0].meetId,
      competitionCategory: cat,
      categoryLabel: meta.label,
      categoryShortLabel: meta.shortLabel,
      sex: meta.sex,
      rows,
    });
  }

  return sheets;
}

export function exportU14TriathlonComparisonToCsv(
  sheet: U14TriathlonComparisonSheet,
  meet?: TrialMeet
): string {
  const lines: string[] = [];
  lines.push(
    [
      escapeCsvCell(meet?.name || 'Event Selection Trials'),
      escapeCsvCell(meet?.venue || ''),
      escapeCsvCell(meet?.date || ''),
    ].join(',')
  );
  lines.push(
    [
      escapeCsvCell(`Age Group: ${sheet.categoryLabel}`),
      escapeCsvCell('U14 Triathlon A / B / C Comparison (with 50m → 60m Dash Conversion)'),
    ].join(',')
  );
  lines.push('');

  const hasDob = sheet.rows.some((r) => Boolean(r.athlete.dateOfBirth?.trim()));
  const headers = [
    'Rank',
    'Athlete Name',
    ...(hasDob ? ['DOB'] : []),
    '60m Dash (or 50m→60m)',
    '60m Pts',
    'Long Jump',
    'LJ Pts',
    'Triathlon A Total (HJ)',
    'Triathlon B Total (Back Throw)',
    'Triathlon C Total (600m)',
    'Best Variant',
    'Best Total Points',
  ];
  lines.push(headers.map(escapeCsvCell).join(','));

  for (const row of sheet.rows) {
    const base = [
      row.rank,
      row.athlete.fullName,
      ...(hasDob ? [formatDobDisplay(row.athlete.dateOfBirth)] : []),
      row.sprintConvertedFrom50m
        ? `${row.sprint60mTimeStr} (${row.sprintConvertedFrom50m})`
        : row.sprint60mTimeStr,
      row.sprint60mPoints,
      row.longJumpMarkStr,
      row.longJumpPoints,
      row.triathlonA.totalPoints,
      row.triathlonB.totalPoints,
      row.triathlonC.totalPoints,
      row.bestVariant,
      row.bestTotalPoints,
    ];
    lines.push(base.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

function parseCsvLineValues(line: string): string[] {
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

function normalizeImportedDob(raw?: string): string | undefined {
  const s = (raw || '').trim();
  if (!s || s === '—' || s === '-') return undefined;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

function resolveCategoryFromCsvLabel(
  rawLabel: string,
  rawSection?: string
): CompetitionGroupCategory | null {
  const clean = rawLabel.toLowerCase().trim();
  if (!clean) return null;
  for (const cat of ALL_COMPETITION_GROUPS) {
    const info = COMPETITION_GROUPS_INFO[cat];
    if (
      cat.toLowerCase() === clean ||
      info.label.toLowerCase() === clean ||
      info.shortLabel.toLowerCase() === clean ||
      info.code.toLowerCase() === clean
    ) {
      return cat;
    }
  }
  const combined = `${rawSection || ''} ${rawLabel}`.toLowerCase();
  const isFemale =
    combined.includes('girl') || combined.includes('women') || combined.includes('female');
  const isMale =
    combined.includes('boy') || combined.includes('men') || combined.includes('male');
  if (combined.includes('u14')) return isFemale ? 'sub_junior_girls_u14' : 'sub_junior_boys_u14';
  if (combined.includes('u16')) return isFemale ? 'sub_junior_girls_u16' : 'sub_junior_boys_u16';
  if (combined.includes('u18')) return isFemale ? 'youth_girls_u18' : 'youth_boys_u18';
  if (combined.includes('u20')) return isFemale ? 'junior_women_u20' : 'junior_men_u20';
  if (combined.includes('senior') || combined.includes('open') || isMale || isFemale) {
    return isFemale ? 'senior_women' : 'senior_men';
  }
  return null;
}

function resolveEventFromCsvName(
  rawName: string,
  catalog: TrialCatalogEvent[]
): TrialCatalogEvent | undefined {
  const clean = rawName.toLowerCase().trim();
  if (!clean) return undefined;
  const norm = clean.replace(/[^a-z0-9]/g, '');
  return catalog.find((evt) => {
    const disp = getTrialEventDisplayName(evt).toLowerCase();
    const full = evt.name.toLowerCase();
    const code = evt.code.toLowerCase();
    return (
      disp === clean ||
      full === clean ||
      code === clean ||
      disp.replace(/[^a-z0-9]/g, '') === norm ||
      code.replace(/[^a-z0-9]/g, '') === norm
    );
  });
}

export interface TrialCsvImportResult {
  athletes: TrialAthleteEntry[];
  performances: TrialPerformanceEntry[];
  importedAthletesCount: number;
  importedMarksCount: number;
  skippedRows: number;
  unmatchedEvents: string[];
}

/**
 * Restores/imports trial athletes, age groups, events, and all performances (marks, attempts, wind, timing, status)
 * from any CSV exported by exportTrialSheetToCsv or exportAllTrialSheetsToCsv (plus roster CSVs).
 */
export function importTrialsFromCsv(
  csvText: string,
  meetId: string,
  existingAthletes: TrialAthleteEntry[],
  existingPerformances: TrialPerformanceEntry[],
  eventCatalog: TrialCatalogEvent[] = SEED_ATHLETICS_EVENTS
): TrialCsvImportResult {
  const nowIso = new Date().toISOString();
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/);

  const athleteMap = new Map<string, TrialAthleteEntry>();
  const athleteByKey = new Map<string, string>();
  for (const a of existingAthletes) {
    athleteMap.set(a.id, { ...a, selectedEventIds: [...a.selectedEventIds] });
    if (a.meetId === meetId) {
      athleteByKey.set(`${a.competitionCategory}|${a.fullName.toLowerCase().trim()}`, a.id);
    }
  }

  const perfMap = new Map<string, TrialPerformanceEntry>();
  const perfByKey = new Map<string, string>();
  for (const p of existingPerformances) {
    perfMap.set(p.id, { ...p });
    if (p.meetId === meetId) {
      perfByKey.set(`${p.trialAthleteId}|${p.eventId}`, p.id);
    }
  }

  let headers: string[] | null = null;
  let currentSheetCategory: CompetitionGroupCategory | null = null;
  let currentSheetEvent: TrialCatalogEvent | undefined;
  let importedAthletesCount = 0;
  let importedMarksCount = 0;
  let skippedRows = 0;
  const unmatchedEventSet = new Set<string>();

  const colIdx = (pattern: RegExp) =>
    headers ? headers.findIndex((h) => pattern.test(h.toLowerCase().trim())) : -1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      headers = null;
      continue;
    }

    const cells = parseCsvLineValues(rawLine);
    const joinedLower = cells.join(' ').toLowerCase();

    const ageBanner = cells.find((c) => /^age\s*group\s*:/i.test(c));
    const evtBanner = cells.find((c) => /^event\s*:/i.test(c));
    if (ageBanner || evtBanner) {
      if (ageBanner) {
        currentSheetCategory = resolveCategoryFromCsvLabel(
          ageBanner.replace(/^age\s*group\s*:/i, '').trim()
        );
      }
      if (evtBanner) {
        const evtName = evtBanner.replace(/^event\s*:/i, '').trim();
        currentSheetEvent = resolveEventFromCsvName(evtName, eventCatalog);
        if (!currentSheetEvent && evtName) unmatchedEventSet.add(evtName);
      }
      continue;
    }

    const hasNameHeader = cells.some((c) =>
      /^(athlete\s*name|full\s*name|name)$/i.test(c.trim())
    );
    const hasDataHeader =
      cells.some((c) => /^(best\s*mark|mark|event|events|age\s*group|category)$/i.test(c.trim())) ||
      joinedLower.includes('athlete name');
    if (hasNameHeader && hasDataHeader) {
      headers = cells;
      continue;
    }

    if (!headers) continue;

    const nameIdx = colIdx(/^(athlete\s*name|full\s*name|name)$/);
    const fullName = nameIdx >= 0 ? (cells[nameIdx] || '').trim() : '';
    if (!fullName) {
      skippedRows++;
      continue;
    }

    const dobIdx = colIdx(/^(dob|date\s*of\s*birth|birth\s*date)$/);
    const clubIdx = colIdx(/^(club|squad|club\s*\/\s*squad|school|team)$/);
    const catIdx = colIdx(/^(category|age\s*group)$/);
    const sectionIdx = colIdx(/^(section|gender|sex)$/);
    const eventIdx = colIdx(/^event$/);
    const eventsListIdx = colIdx(/^events$/);
    const bestMarkIdx = colIdx(/^(best\s*mark|mark|result|performance)$/);
    const windIdx = colIdx(/^wind/);
    const timingIdx = colIdx(/^timing$/);
    const statusIdx = colIdx(/^status$/);

    const rawCat = catIdx >= 0 ? cells[catIdx] || '' : '';
    const rawSec = sectionIdx >= 0 ? cells[sectionIdx] || '' : '';
    const category =
      resolveCategoryFromCsvLabel(rawCat, rawSec) || currentSheetCategory || 'sub_junior_boys_u14';
    const catMeta = COMPETITION_GROUPS_INFO[category];

    const dob = dobIdx >= 0 ? normalizeImportedDob(cells[dobIdx]) : undefined;
    const club = clubIdx >= 0 ? (cells[clubIdx] || '').trim() || undefined : undefined;

    const athKey = `${category}|${fullName.toLowerCase().trim()}`;
    let athId = athleteByKey.get(athKey);
    let athlete: TrialAthleteEntry;
    if (athId && athleteMap.has(athId)) {
      athlete = athleteMap.get(athId)!;
      if (dob && !athlete.dateOfBirth) athlete.dateOfBirth = dob;
      if (club && !athlete.clubOrSquad) athlete.clubOrSquad = club;
      athlete.updatedAt = nowIso;
    } else {
      athId = `tath-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      athlete = {
        id: athId,
        meetId,
        fullName,
        dateOfBirth: dob,
        ageDivision: catMeta.division,
        sex: catMeta.sex,
        competitionCategory: category,
        clubOrSquad: club,
        selectedEventIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      athleteMap.set(athId, athlete);
      athleteByKey.set(athKey, athId);
      importedAthletesCount++;
    }

    if (eventsListIdx >= 0 && eventIdx < 0) {
      const rawList = cells[eventsListIdx] || '';
      for (const part of rawList.split(';')) {
        const evt = resolveEventFromCsvName(part.trim(), eventCatalog);
        if (evt && !athlete.selectedEventIds.includes(evt.id)) {
          athlete.selectedEventIds.push(evt.id);
        }
      }
      continue;
    }

    const rawEvtName = eventIdx >= 0 ? (cells[eventIdx] || '').trim() : '';
    const resolvedEvt = rawEvtName
      ? resolveEventFromCsvName(rawEvtName, eventCatalog)
      : currentSheetEvent;

    if (!resolvedEvt) {
      if (rawEvtName) unmatchedEventSet.add(rawEvtName);
      skippedRows++;
      continue;
    }

    if (!athlete.selectedEventIds.includes(resolvedEvt.id)) {
      athlete.selectedEventIds.push(resolvedEvt.id);
    }

    const attemptIndices: number[] = [];
    headers.forEach((h, i) => {
      if (/^attempt\s*\d+$/i.test(h.trim())) attemptIndices.push(i);
    });
    const parsedAttempts: Array<number | null> = attemptIndices.map((idx) => {
      const raw = (cells[idx] || '').trim();
      if (!raw || raw === '—' || raw === '-' || /^x$/i.test(raw)) return null;
      const val = parseTrialMarkInput(raw, resolvedEvt.unit);
      return val !== undefined ? val : null;
    });
    const hasAttemptCols = parsedAttempts.length > 0;
    const validAttempts = parsedAttempts.filter((v): v is number => v !== null);

    const rawStatus = statusIdx >= 0 ? (cells[statusIdx] || '').trim().toUpperCase() : 'OK';
    const validStatuses: TrialPerformanceStatus[] = ['OK', 'DNS', 'DNF', 'DQ', 'NM'];
    const status: TrialPerformanceStatus = validStatuses.includes(
      rawStatus as TrialPerformanceStatus
    )
      ? (rawStatus as TrialPerformanceStatus)
      : 'OK';

    const rawBest = bestMarkIdx >= 0 ? (cells[bestMarkIdx] || '').trim() : '';
    const cleanedBest = rawBest.replace(/^DQ\s*\((.*)\)$/i, '$1').trim();
    const parsedBest =
      cleanedBest && cleanedBest !== '—' && !['DNS', 'DNF', 'DQ', 'NM'].includes(cleanedBest.toUpperCase())
        ? parseTrialMarkInput(cleanedBest, resolvedEvt.unit)
        : undefined;

    const effectiveMark =
      parsedBest !== undefined
        ? parsedBest
        : validAttempts.length > 0
          ? resolvedEvt.measurementDirection === 'higher_is_better'
            ? Math.max(...validAttempts)
            : Math.min(...validAttempts)
          : undefined;

    const rawWind = windIdx >= 0 ? (cells[windIdx] || '').trim() : '';
    const windVal = rawWind ? Number(rawWind) : undefined;
    const rawTiming = timingIdx >= 0 ? (cells[timingIdx] || '').trim().toLowerCase() : '';
    const timingMethod: TrialPerformanceEntry['timingMethod'] =
      rawTiming === 'hand' ? 'hand' : rawTiming === 'transponder' ? 'transponder' : 'FAT';

    if (effectiveMark !== undefined || status !== 'OK' || hasAttemptCols) {
      const pKey = `${athlete.id}|${resolvedEvt.id}`;
      const existingPerfId = perfByKey.get(pKey);
      const perfId =
        existingPerfId || `tperf-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const entry: TrialPerformanceEntry = {
        id: perfId,
        meetId,
        trialAthleteId: athlete.id,
        eventId: resolvedEvt.id,
        competitionCategory: category,
        attempts: hasAttemptCols ? parsedAttempts : undefined,
        rawMark: effectiveMark,
        timingMethod: resolvedEvt.unit === 'seconds' ? timingMethod : undefined,
        windMps: windVal !== undefined && Number.isFinite(windVal) ? windVal : undefined,
        status,
        updatedAt: nowIso,
      };
      perfMap.set(perfId, entry);
      perfByKey.set(pKey, perfId);
      importedMarksCount++;
    }
  }

  return {
    athletes: Array.from(athleteMap.values()),
    performances: Array.from(perfMap.values()),
    importedAthletesCount,
    importedMarksCount,
    skippedRows,
    unmatchedEvents: Array.from(unmatchedEventSet),
  };
}
