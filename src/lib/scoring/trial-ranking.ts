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
  U16PentathlonSummary,
} from '@/types/trials';
import { SEED_ATHLETICS_EVENTS } from '@/lib/data/seed-events';
import {
  filterEventForCategory,
  resolveEventCategoryParameters,
} from '@/lib/data/event-category-helpers';
import { evaluateCategoryPerformance } from '@/lib/scoring/wa-points';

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

    // Collect only the events selected by athletes in this exact age group
    const activeEventIds = new Set<string>();
    for (const athlete of groupAthletes) {
      for (const evtId of athlete.selectedEventIds) {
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
        a.selectedEventIds.includes(eventId)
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
      ...(hasDobColumn ? [row.athlete.dateOfBirth || ''] : []),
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
            { label: '80mH', codes: ['80m_hurdles', '60m_hurdles', '100m_hurdles', '110m_hurdles'] },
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
      ...(hasDob ? [row.athlete.dateOfBirth || ''] : []),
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
      ...(hasDob ? [row.athlete.dateOfBirth || ''] : []),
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
