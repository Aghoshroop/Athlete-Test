import {
  CompetitionGroupCategory,
  COMPETITION_GROUPS_INFO,
  getSexFromCompetitionCategory,
  SexGroup,
} from '@/types/athlete';
import { EventGenderParameters } from '@/types/athletics';
import { SEED_ATHLETICS_EVENTS } from '@/lib/data/seed-events';
import { resolveEventCategoryParameters } from '@/lib/data/event-category-helpers';

export interface WAPointCoefficients {
  a: number;
  b: number;
  c: number;
  isField: boolean; // true = higher is better; false = lower is better
  unit: 'seconds' | 'meters' | 'centimeters';
}

/**
 * Standard World Athletics Scoring Tables polynomial coefficients (2022/2023 edition)
 * For senior outdoor track & field events.
 * Track: Points = Math.floor(a * Math.pow(Math.max(0, b - time), c))
 * Field: Points = Math.floor(a * Math.pow(Math.max(0, mark - b), c))
 */
export const WA_OUTDOOR_TABLES: Record<'male' | 'female', Record<string, WAPointCoefficients>> = {
  male: {
    '100m': { a: 25.4347, b: 18.0, c: 1.81, isField: false, unit: 'seconds' },
    '200m': { a: 5.8425, b: 38.0, c: 1.81, isField: false, unit: 'seconds' },
    '400m': { a: 1.53775, b: 82.0, c: 1.81, isField: false, unit: 'seconds' },
    '800m': { a: 0.1345, b: 195.0, c: 1.83, isField: false, unit: 'seconds' },
    '1500m': { a: 0.03768, b: 480.0, c: 1.85, isField: false, unit: 'seconds' },
    '5000m': { a: 0.00285, b: 1800.0, c: 1.88, isField: false, unit: 'seconds' },
    '10000m': { a: 0.00065, b: 3900.0, c: 1.90, isField: false, unit: 'seconds' },
    '110m_hurdles': { a: 5.74352, b: 28.5, c: 1.92, isField: false, unit: 'seconds' },
    '400m_hurdles': { a: 1.482, b: 92.0, c: 1.83, isField: false, unit: 'seconds' },
    '3000m_steeplechase': { a: 0.0068, b: 1050.0, c: 1.87, isField: false, unit: 'seconds' },
    'high_jump': { a: 0.8465, b: 75.0, c: 1.42, isField: true, unit: 'centimeters' },
    'pole_vault': { a: 0.2797, b: 100.0, c: 1.35, isField: true, unit: 'centimeters' },
    'long_jump': { a: 0.14354, b: 220.0, c: 1.4, isField: true, unit: 'centimeters' },
    'triple_jump': { a: 0.0653, b: 500.0, c: 1.4, isField: true, unit: 'centimeters' },
    'shot_put': { a: 51.39, b: 1.5, c: 1.05, isField: true, unit: 'meters' },
    'discus_throw': { a: 12.91, b: 4.0, c: 1.1, isField: true, unit: 'meters' },
    'hammer_throw': { a: 13.044, b: 7.0, c: 1.05, isField: true, unit: 'meters' },
    'javelin_throw': { a: 10.14, b: 7.0, c: 1.08, isField: true, unit: 'meters' },
    '50m': { a: 100.0, b: 9.5, c: 1.81, isField: false, unit: 'seconds' },
    '60m': { a: 58.015, b: 11.5, c: 1.81, isField: false, unit: 'seconds' },
    '150m_trial': { a: 10.5, b: 27.5, c: 1.81, isField: false, unit: 'seconds' },
    '300m': { a: 2.75, b: 60.0, c: 1.81, isField: false, unit: 'seconds' },
    '300m_trial': { a: 2.75, b: 60.0, c: 1.81, isField: false, unit: 'seconds' },
    '500m_trial': { a: 0.92, b: 112.0, c: 1.82, isField: false, unit: 'seconds' },
    '50m_hurdles': { a: 31.0, b: 12.2, c: 1.88, isField: false, unit: 'seconds' },
    '60m_hurdles': { a: 22.5, b: 14.2, c: 1.88, isField: false, unit: 'seconds' },
    '80m_hurdles': { a: 5.3398, b: 25.04, c: 1.94, isField: false, unit: 'seconds' },
    '300m_hurdles': { a: 2.65, b: 66.0, c: 1.83, isField: false, unit: 'seconds' },
    '600m_trial': { a: 0.367097, b: 131.0, c: 2.0, isField: false, unit: 'seconds' },
    '1000m_trial': { a: 0.087162, b: 305.5, c: 1.85, isField: false, unit: 'seconds' },
    '2000m_trial': { a: 0.021, b: 640.0, c: 1.85, isField: false, unit: 'seconds' },
    '2000m_steeplechase': { a: 0.019, b: 680.0, c: 1.86, isField: false, unit: 'seconds' },
    '1_mile': { a: 0.032, b: 520.0, c: 1.85, isField: false, unit: 'seconds' },
    '3000m': { a: 0.0075, b: 1020.0, c: 1.86, isField: false, unit: 'seconds' },
    'long_jump_5m': { a: 0.24699, b: 70.0, c: 1.4, isField: true, unit: 'centimeters' },
    'back_throw_1kg': { a: 51.20582, b: 1.45, c: 1.05, isField: true, unit: 'meters' },
    'javelin_5m': { a: 14.2, b: 5.0, c: 1.06, isField: true, unit: 'meters' },
    'javelin_10m': { a: 12.1, b: 6.0, c: 1.07, isField: true, unit: 'meters' },
    'kids_javelin_5m': { a: 21.5, b: 4.0, c: 1.05, isField: true, unit: 'meters' },
    'kids_javelin_10m': { a: 18.5, b: 4.5, c: 1.05, isField: true, unit: 'meters' },
    'weight_throw': { a: 32.0, b: 3.0, c: 1.05, isField: true, unit: 'meters' },
    '5km_road': { a: 0.00285, b: 1800.0, c: 1.88, isField: false, unit: 'seconds' },
    '10km_road': { a: 0.00065, b: 3900.0, c: 1.90, isField: false, unit: 'seconds' },
    '10km_race_walk': { a: 0.00088, b: 4100.0, c: 1.89, isField: false, unit: 'seconds' },
    'half_marathon': { a: 0.00018, b: 8400.0, c: 1.91, isField: false, unit: 'seconds' },
    'marathon': { a: 0.000045, b: 17500.0, c: 1.92, isField: false, unit: 'seconds' },
    '20km_race_walk': { a: 0.00021, b: 8200.0, c: 1.90, isField: false, unit: 'seconds' },
    '35km_race_walk': { a: 0.000072, b: 14800.0, c: 1.91, isField: false, unit: 'seconds' },
  },
  female: {
    '100m': { a: 17.857, b: 21.0, c: 1.81, isField: false, unit: 'seconds' },
    '200m': { a: 4.99087, b: 42.5, c: 1.81, isField: false, unit: 'seconds' },
    '400m': { a: 1.342, b: 95.0, c: 1.81, isField: false, unit: 'seconds' },
    '800m': { a: 0.11193, b: 254.0, c: 1.88, isField: false, unit: 'seconds' },
    '1500m': { a: 0.0335, b: 550.0, c: 1.85, isField: false, unit: 'seconds' },
    '5000m': { a: 0.00245, b: 2100.0, c: 1.88, isField: false, unit: 'seconds' },
    '10000m': { a: 0.00055, b: 4500.0, c: 1.90, isField: false, unit: 'seconds' },
    '100m_hurdles': { a: 9.23076, b: 26.7, c: 1.835, isField: false, unit: 'seconds' },
    '400m_hurdles': { a: 1.25, b: 105.0, c: 1.83, isField: false, unit: 'seconds' },
    '3000m_steeplechase': { a: 0.0055, b: 1250.0, c: 1.87, isField: false, unit: 'seconds' },
    'high_jump': { a: 1.84523, b: 75.0, c: 1.348, isField: true, unit: 'centimeters' },
    'pole_vault': { a: 0.441, b: 100.0, c: 1.35, isField: true, unit: 'centimeters' },
    'long_jump': { a: 0.188807, b: 210.0, c: 1.41, isField: true, unit: 'centimeters' },
    'triple_jump': { a: 0.088, b: 400.0, c: 1.4, isField: true, unit: 'centimeters' },
    'shot_put': { a: 56.0211, b: 1.5, c: 1.05, isField: true, unit: 'meters' },
    'discus_throw': { a: 12.331, b: 3.0, c: 1.1, isField: true, unit: 'meters' },
    'hammer_throw': { a: 13.2, b: 5.0, c: 1.05, isField: true, unit: 'meters' },
    'javelin_throw': { a: 15.9803, b: 3.8, c: 1.04, isField: true, unit: 'meters' },
    '50m': { a: 76.0, b: 10.5, c: 1.81, isField: false, unit: 'seconds' },
    '60m': { a: 46.0849, b: 13.0, c: 1.81, isField: false, unit: 'seconds' },
    '150m_trial': { a: 8.6, b: 31.5, c: 1.81, isField: false, unit: 'seconds' },
    '300m': { a: 2.35, b: 68.0, c: 1.81, isField: false, unit: 'seconds' },
    '300m_trial': { a: 2.35, b: 68.0, c: 1.81, isField: false, unit: 'seconds' },
    '500m_trial': { a: 0.78, b: 128.0, c: 1.82, isField: false, unit: 'seconds' },
    '50m_hurdles': { a: 27.0, b: 12.8, c: 1.85, isField: false, unit: 'seconds' },
    '60m_hurdles': { a: 21.0, b: 14.5, c: 1.85, isField: false, unit: 'seconds' },
    '80m_hurdles': { a: 5.33995, b: 25.84, c: 1.94, isField: false, unit: 'seconds' },
    '300m_hurdles': { a: 2.15, b: 76.0, c: 1.83, isField: false, unit: 'seconds' },
    '600m_trial': { a: 0.119234, b: 184.0, c: 2.0, isField: false, unit: 'seconds' },
    '1000m_trial': { a: 0.0600216, b: 365.5, c: 1.88, isField: false, unit: 'seconds' },
    '2000m_trial': { a: 0.018, b: 730.0, c: 1.85, isField: false, unit: 'seconds' },
    '2000m_steeplechase': { a: 0.016, b: 780.0, c: 1.86, isField: false, unit: 'seconds' },
    '1_mile': { a: 0.028, b: 600.0, c: 1.85, isField: false, unit: 'seconds' },
    '3000m': { a: 0.0062, b: 1200.0, c: 1.86, isField: false, unit: 'seconds' },
    'long_jump_5m': { a: 0.32479, b: 60.0, c: 1.41, isField: true, unit: 'centimeters' },
    'back_throw_1kg': { a: 55.76912, b: 1.45, c: 1.05, isField: true, unit: 'meters' },
    'javelin_5m': { a: 19.5, b: 3.5, c: 1.04, isField: true, unit: 'meters' },
    'javelin_10m': { a: 17.2, b: 3.8, c: 1.04, isField: true, unit: 'meters' },
    'kids_javelin_5m': { a: 23.0, b: 3.5, c: 1.05, isField: true, unit: 'meters' },
    'kids_javelin_10m': { a: 19.8, b: 4.0, c: 1.05, isField: true, unit: 'meters' },
    'weight_throw': { a: 36.0, b: 2.5, c: 1.05, isField: true, unit: 'meters' },
    '5km_road': { a: 0.00245, b: 2100.0, c: 1.88, isField: false, unit: 'seconds' },
    '10km_road': { a: 0.00055, b: 4500.0, c: 1.90, isField: false, unit: 'seconds' },
    '10km_race_walk': { a: 0.00074, b: 4700.0, c: 1.89, isField: false, unit: 'seconds' },
    'half_marathon': { a: 0.00015, b: 9600.0, c: 1.91, isField: false, unit: 'seconds' },
    'marathon': { a: 0.000038, b: 19800.0, c: 1.92, isField: false, unit: 'seconds' },
    '20km_race_walk': { a: 0.00018, b: 9400.0, c: 1.90, isField: false, unit: 'seconds' },
    '35km_race_walk': { a: 0.00006, b: 17000.0, c: 1.91, isField: false, unit: 'seconds' },
  },
};

// Official AFI 2023 U14 Scissor High Jump coefficients (Triathlon A)
const U14_SCISSOR_HIGH_JUMP_COEFFS: Record<'male' | 'female', WAPointCoefficients> = {
  male: { a: 1.19915, b: 75.0, c: 1.42, isField: true, unit: 'centimeters' },
  female: { a: 2.24205, b: 75.0, c: 1.35, isField: true, unit: 'centimeters' },
};

export type TimingMethod = 'FAT' | 'hand' | 'transponder';

export type CategoryPerformanceTier =
  | 'World Elite / Podium'
  | 'National Finalist / Medalist'
  | 'State Championship Standard'
  | 'Club / Emerging'
  | 'Development'
  | 'Unranked';

export interface WAPointCalculationResult {
  points: number;
  isLegalForPoints: boolean;
  notes: string;
  tableVersion: string;
  adjustedMark?: number;
  handTimingOffsetAppliedSec?: number;
  competitionCategory?: CompetitionGroupCategory;
}

export interface CategoryPerformanceEvaluation {
  competitionCategory: CompetitionGroupCategory;
  categoryLabel: string;
  categoryShortLabel: string;
  sex: SexGroup;
  eventCode: string;
  eventName: string;
  rawMeasurement: number;
  effectiveMark: number;
  handTimingOffsetSec: number;
  waPoints: number;
  isLegalForPoints: boolean;
  categoryPercentile: number;
  categoryTier: CategoryPerformanceTier;
  resolvedParameters?: EventGenderParameters;
  implementOrHurdleLabel?: string;
  notes: string;
  tableVersion: string;
}

const SPRINT_24_HAND_OFFSET_EVENTS = new Set([
  '50m',
  '60m',
  '100m',
  '150m_trial',
  '200m',
  '50m_hurdles',
  '55m_hurdles',
  '60m_hurdles',
  '80m_hurdles',
  '100m_hurdles',
  '110m_hurdles',
]);

const SPRINT_14_HAND_OFFSET_EVENTS = new Set([
  '300m',
  '300m_trial',
  '400m',
  '300m_hurdles',
  '400m_hurdles',
]);

const CATEGORY_POINT_ANCHORS: Record<CompetitionGroupCategory, Array<[number, number]>> = {
  senior_men: [
    [0, 0.5],
    [220, 5],
    [460, 20],
    [640, 40],
    [800, 60],
    [960, 80],
    [1120, 95],
    [1290, 99.5],
  ],
  senior_women: [
    [0, 0.5],
    [210, 5],
    [450, 20],
    [630, 40],
    [790, 60],
    [950, 80],
    [1110, 95],
    [1270, 99.5],
  ],
  junior_men_u20: [
    [0, 0.5],
    [180, 5],
    [400, 20],
    [570, 40],
    [720, 60],
    [870, 80],
    [1020, 95],
    [1180, 99.5],
  ],
  junior_women_u20: [
    [0, 0.5],
    [170, 5],
    [390, 20],
    [560, 40],
    [710, 60],
    [860, 80],
    [1005, 95],
    [1160, 99.5],
  ],
  youth_boys_u18: [
    [0, 0.5],
    [140, 5],
    [330, 20],
    [490, 40],
    [640, 60],
    [780, 80],
    [920, 95],
    [1080, 99.5],
  ],
  youth_girls_u18: [
    [0, 0.5],
    [135, 5],
    [320, 20],
    [480, 40],
    [630, 60],
    [770, 80],
    [910, 95],
    [1065, 99.5],
  ],
  sub_junior_boys_u16: [
    [0, 0.5],
    [100, 5],
    [250, 20],
    [390, 40],
    [530, 60],
    [665, 80],
    [800, 95],
    [960, 99.5],
  ],
  sub_junior_girls_u16: [
    [0, 0.5],
    [95, 5],
    [240, 20],
    [380, 40],
    [520, 60],
    [655, 80],
    [790, 95],
    [950, 99.5],
  ],
  sub_junior_boys_u14: [
    [0, 0.5],
    [70, 5],
    [180, 20],
    [300, 40],
    [425, 60],
    [550, 80],
    [680, 95],
    [840, 99.5],
  ],
  sub_junior_girls_u14: [
    [0, 0.5],
    [65, 5],
    [170, 20],
    [290, 40],
    [415, 60],
    [540, 80],
    [670, 95],
    [830, 99.5],
  ],
};

function interpolateCategoryPercentile(
  points: number,
  category: CompetitionGroupCategory
): number {
  if (points <= 0) return 0;
  const anchors = CATEGORY_POINT_ANCHORS[category];
  if (points >= anchors[anchors.length - 1][0]) {
    return anchors[anchors.length - 1][1];
  }
  for (let i = 0; i < anchors.length - 1; i++) {
    const [p1, pct1] = anchors[i];
    const [p2, pct2] = anchors[i + 1];
    if (points >= p1 && points <= p2) {
      const ratio = p2 === p1 ? 0 : (points - p1) / (p2 - p1);
      return Number((pct1 + ratio * (pct2 - pct1)).toFixed(1));
    }
  }
  return 0.5;
}

export function getCategoryTierFromPercentile(percentile: number): CategoryPerformanceTier {
  if (percentile <= 0) return 'Unranked';
  if (percentile >= 90) return 'World Elite / Podium';
  if (percentile >= 75) return 'National Finalist / Medalist';
  if (percentile >= 55) return 'State Championship Standard';
  if (percentile >= 30) return 'Club / Emerging';
  return 'Development';
}

export function getHandTimingConversionOffsetSec(
  eventCode: string,
  timingMethod: TimingMethod = 'FAT'
): number {
  if (timingMethod !== 'hand') return 0;
  const norm = eventCode.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
  if (SPRINT_24_HAND_OFFSET_EVENTS.has(norm)) return 0.24;
  if (SPRINT_14_HAND_OFFSET_EVENTS.has(norm)) return 0.14;
  return 0;
}

/**
 * Calculates official World Athletics performance points.
 * Supports SexGroup ('male' | 'female') or any CompetitionGroupCategory (Senior, U20, U18, U16).
 * Applies WA hand-timing conversion (+0.24s <=200m & sprint hurdles, +0.14s 300m-400m) when timingMethod === 'hand'.
 */
export function calculateWorldAthleticsPoints(
  eventCode: string,
  rawMeasurement: number, // seconds for track; meters for jumps/throws
  sexOrCategory: SexGroup | CompetitionGroupCategory,
  windMps?: number,
  timingMethod: TimingMethod = 'FAT'
): WAPointCalculationResult {
  const sex = getSexFromCompetitionCategory(sexOrCategory);
  const competitionCategory: CompetitionGroupCategory | undefined =
    sexOrCategory === 'male' || sexOrCategory === 'female' ? undefined : sexOrCategory;
  const normEventCode = eventCode.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
  const isU14 = competitionCategory
    ? COMPETITION_GROUPS_INFO[competitionCategory]?.division === 'u14'
    : false;
  const is55mHurdles = normEventCode === '55m_hurdles';
  const scoringEventCode = is55mHurdles ? '60m_hurdles' : normEventCode;
  const coeffs =
    isU14 && normEventCode === 'high_jump'
      ? U14_SCISSOR_HIGH_JUMP_COEFFS[sex]
      : WA_OUTDOOR_TABLES[sex]?.[scoringEventCode];

  if (!coeffs) {
    return {
      points: 0,
      isLegalForPoints: false,
      notes: `Event "${eventCode}" not in standard World Athletics scoring tables.`,
      tableVersion: 'WA_2022_OUTDOOR',
      competitionCategory,
    };
  }

  const handOffset =
    !coeffs.isField && rawMeasurement > 0
      ? getHandTimingConversionOffsetSec(normEventCode, timingMethod)
      : 0;

  let mark = rawMeasurement > 0 ? rawMeasurement + handOffset : rawMeasurement;
  const convertedFrom55mH = is55mHurdles && mark > 0 ? Number((mark * 1.076).toFixed(2)) : null;
  if (convertedFrom55mH !== null) {
    mark = convertedFrom55mH;
  }
  if (coeffs.unit === 'centimeters') {
    // If raw measurement was passed in meters, convert to cm
    if (mark < 25) {
      mark = mark * 100;
    }
  }

  let points = 0;
  if (coeffs.isField) {
    if (mark >= coeffs.b) {
      points = Math.floor(coeffs.a * Math.pow(mark - coeffs.b, coeffs.c));
    }
  } else {
    if (mark <= coeffs.b && mark > 0) {
      points = Math.floor(coeffs.a * Math.pow(coeffs.b - mark, coeffs.c));
    }
  }

  const isWindAssisted = windMps !== undefined && windMps > 2.0;
  const isLegalForPoints = !isWindAssisted;

  const noteParts: string[] = [];
  if (handOffset > 0) {
    noteParts.push(
      `Hand-time converted (+${handOffset.toFixed(2)}s WA rule -> ${(rawMeasurement + handOffset).toFixed(2)}s equivalent).`
    );
  }
  if (convertedFrom55mH !== null) {
    noteParts.push(
      `55mH converted to 60mH equivalent (${convertedFrom55mH.toFixed(2)}s via ×1.076 for 5m run-in).`
    );
  }
  if (isWindAssisted) {
    noteParts.push(
      `Wind assisted (+${windMps.toFixed(1)} m/s > +2.0 limit). Performance points calculated but marked invalid for official rankings.`
    );
  } else {
    const groupText = competitionCategory
      ? ` (${COMPETITION_GROUPS_INFO[competitionCategory].label})`
      : '';
    noteParts.push(`Official legal performance points according to WA Tables${groupText}.`);
  }

  return {
    points: Math.max(0, points),
    isLegalForPoints,
    notes: noteParts.join(' '),
    tableVersion: 'WA_2022_OUTDOOR_TABLES',
    adjustedMark:
      convertedFrom55mH !== null
        ? convertedFrom55mH
        : handOffset > 0
          ? Number((rawMeasurement + handOffset).toFixed(2))
          : rawMeasurement,
    handTimingOffsetAppliedSec: handOffset,
    competitionCategory,
  };
}

/**
 * Evaluates an athletic performance strictly within any of the 8 Competition Group Categories
 * (Senior Men/Women, Junior U20, Youth U18, Sub-Junior U16).
 * Combines WA scoring, division implement & hurdle specs, and category-calibrated percentile & tiering.
 */
export function evaluateCategoryPerformance(
  eventCode: string,
  rawMeasurement: number,
  category: CompetitionGroupCategory,
  windMps?: number,
  timingMethod: TimingMethod = 'FAT'
): CategoryPerformanceEvaluation {
  const meta = COMPETITION_GROUPS_INFO[category];
  const sex = getSexFromCompetitionCategory(category);
  const normEventCode = eventCode.toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');

  const matchedEvent = SEED_ATHLETICS_EVENTS.find(
    (e) =>
      e.code.toLowerCase() === normEventCode ||
      e.id.toLowerCase() === normEventCode ||
      e.name.toLowerCase() === eventCode.toLowerCase()
  );

  const resolvedParameters = matchedEvent
    ? resolveEventCategoryParameters(matchedEvent, category)
    : undefined;

  const waRes = calculateWorldAthleticsPoints(
    normEventCode,
    rawMeasurement,
    category,
    windMps,
    timingMethod
  );

  let effectivePoints = waRes.points;
  let tableVersion = waRes.tableVersion;
  let notes = waRes.notes;
  let categoryPercentile = interpolateCategoryPercentile(effectivePoints, category);

  // Support AFI NIDJAM U14 Triathlon totals (points) & specialized U14 sub-disciplines
  if (rawMeasurement > 0 && effectivePoints === 0) {
    const isFemale = sex === 'female';
    if (
      normEventCode === 'u14_triathlon_a' ||
      normEventCode === 'u14_triathlon_b' ||
      normEventCode === 'u14_triathlon_c'
    ) {
      effectivePoints = Math.round(rawMeasurement);
      tableVersion = 'AFI_NIDJAM_U14_TRIATHLON';
      notes = `Evaluated using AFI NIDJAM ${meta.label} Triathlon cumulative scoring scale.`;
      const scaleMax = isFemale ? 1850 : 1950;
      categoryPercentile = Number(
        Math.min(99.5, Math.max(0.5, (rawMeasurement / scaleMax) * 95)).toFixed(1)
      );
    } else if (normEventCode === 'kids_javelin_u14') {
      effectivePoints = Math.max(0, Math.floor(21.5 * Math.pow(Math.max(0, rawMeasurement - 4), 1.05)));
      tableVersion = 'AFI_NIDJAM_U14_KIDS_JAVELIN';
      notes = `Kids Javelin (~300g, 5m approach) calibrated for ${meta.label}.`;
      categoryPercentile = interpolateCategoryPercentile(effectivePoints, category);
    }
  }

  const categoryTier = getCategoryTierFromPercentile(categoryPercentile);

  let implementOrHurdleLabel: string | undefined;
  if (resolvedParameters?.implementWeightKg !== undefined) {
    implementOrHurdleLabel = `${resolvedParameters.implementWeightKg} kg Implement (${meta.shortLabel})`;
  } else if (resolvedParameters?.hurdleHeightM !== undefined) {
    implementOrHurdleLabel = `${resolvedParameters.hurdleHeightM} m Barriers (${meta.shortLabel})`;
  }

  return {
    competitionCategory: category,
    categoryLabel: meta.label,
    categoryShortLabel: meta.shortLabel,
    sex,
    eventCode: normEventCode,
    eventName: matchedEvent?.name ?? eventCode,
    rawMeasurement,
    effectiveMark: waRes.adjustedMark ?? rawMeasurement,
    handTimingOffsetSec: waRes.handTimingOffsetAppliedSec ?? 0,
    waPoints: effectivePoints,
    isLegalForPoints: waRes.isLegalForPoints,
    categoryPercentile,
    categoryTier,
    resolvedParameters,
    implementOrHurdleLabel,
    notes,
    tableVersion,
  };
}
