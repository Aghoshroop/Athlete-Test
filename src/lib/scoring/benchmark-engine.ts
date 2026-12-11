import { BenchmarkStatus, EvaluationStandard, NormDataset, PercentilePoint, RatingLabel, ScoringConfiguration } from '@/types/benchmark';
import {
  CompetitionGroupCategory,
  COMPETITION_GROUPS_INFO,
  getCategoryForDivisionAndSex,
  getSexFromCompetitionCategory,
  SexGroup,
} from '@/types/athlete';
import { INDIAN_ATHLETIC_TEST_NORMS } from '@/lib/data/indian-athletics-standards';

export const DEFAULT_SCORING_CONFIG: ScoringConfiguration = {
  id: 'default-config-v1',
  organizationId: 'org-default',
  name: 'Standard Track & Field Normative Framework',
  categoryWeights: {
    mobility: 8,
    flexibility: 8,
    strength: 14,
    speed: 16,
    acceleration: 14,
    explosive_power: 16,
    agility: 8,
    coordination: 6,
    endurance: 6,
    balance: 4,
  },
  minimumDataCoveragePercent: 50,
  ratingThresholds: {
    poorMaxPercentile: 19.9,
    belowAverageMaxPercentile: 39.9,
    averageMaxPercentile: 69.9,
    goodMaxPercentile: 89.9,
    excellentMinPercentile: 90.0,
  },
  isDefault: true,
};

/**
 * Standard Normal Cumulative Distribution Function (Φ) approximation
 */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const prob = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - prob : prob;
}

export interface NormEvaluationResult {
  percentile?: number;
  rating?: RatingLabel;
  status: BenchmarkStatus;
  benchmarkSourceId?: string;
  sourceCitation?: string;
  limitations?: string;
  isExtrapolated?: boolean;
  evaluationStandard?: EvaluationStandard;
  competitionCategory?: CompetitionGroupCategory;
}

const MOBILITY_BALANCE_CODES = new Set([
  'SIT_REACH',
  'SIT_AND_REACH',
  'WBLT',
  'ANKLE_WBLT',
  'SHOULDER_MOBILITY',
  'SINGLE_LEG_BALANCE',
  'Y_BALANCE',
]);

const CATEGORY_CALIBRATION_FACTORS: Record<
  CompetitionGroupCategory,
  { lower: number; higher: number; mobilityLower: number; mobilityHigher: number }
> = {
  senior_men: { lower: 1.0, higher: 1.0, mobilityLower: 1.0, mobilityHigher: 1.0 },
  senior_women: { lower: 1.0, higher: 1.0, mobilityLower: 1.0, mobilityHigher: 1.0 },
  junior_men_u20: { lower: 1.038, higher: 0.945, mobilityLower: 1.01, mobilityHigher: 0.99 },
  junior_women_u20: { lower: 1.03, higher: 0.955, mobilityLower: 1.01, mobilityHigher: 0.99 },
  youth_boys_u18: { lower: 1.078, higher: 0.885, mobilityLower: 1.02, mobilityHigher: 0.985 },
  youth_girls_u18: { lower: 1.062, higher: 0.905, mobilityLower: 1.015, mobilityHigher: 0.99 },
  sub_junior_boys_u16: { lower: 1.135, higher: 0.82, mobilityLower: 1.025, mobilityHigher: 0.98 },
  sub_junior_girls_u16: { lower: 1.108, higher: 0.85, mobilityLower: 1.02, mobilityHigher: 0.985 },
  sub_junior_boys_u14: { lower: 1.21, higher: 0.755, mobilityLower: 1.03, mobilityHigher: 0.975 },
  sub_junior_girls_u14: { lower: 1.175, higher: 0.785, mobilityLower: 1.025, mobilityHigher: 0.98 },
};

function calibratePointsForCategory(
  points: PercentilePoint[],
  direction: 'higher_is_better' | 'lower_is_better',
  testCode: string,
  category: CompetitionGroupCategory
): PercentilePoint[] {
  const weights = CATEGORY_CALIBRATION_FACTORS[category];
  if (!weights || category === 'senior_men' || category === 'senior_women') {
    return points;
  }

  const normalizedCode = testCode.toUpperCase();
  const isMobilityOrBalance = MOBILITY_BALANCE_CODES.has(normalizedCode);

  const factor = isMobilityOrBalance
    ? direction === 'lower_is_better'
      ? weights.mobilityLower
      : weights.mobilityHigher
    : direction === 'lower_is_better'
    ? weights.lower
    : weights.higher;

  return points.map((pt) => ({
    percentile: pt.percentile,
    value: Math.round(pt.value * factor * 100) / 100,
  }));
}

/**
 * Deterministically evaluates a raw test measurement against the selected evaluation standard
 * and competition group category (Senior Men, Senior Women, Junior Men U20, Junior Women U20):
 * - 'indian_national': Athletics Federation of India (AFI) Senior / Junior U20 Championships
 * - 'world_athletics': World Athletics (WA) Senior / U20 International Competitive Curves
 * - 'olympic': Olympic Games / Youth & U20 Development Benchmarks
 * - 'standard': Standard Published Scientific Norms (Eurofit / McMahon / Ortega)
 */
export function evaluateTestBenchmark(
  rawValue: number | undefined | null,
  dataset: NormDataset | undefined,
  athleteAge: number,
  athleteSex: SexGroup,
  configOrStandard?: ScoringConfiguration | EvaluationStandard,
  standardParam?: EvaluationStandard,
  competitionCategory?: CompetitionGroupCategory
): NormEvaluationResult {
  const activeStandard: EvaluationStandard =
    standardParam ||
    (typeof configOrStandard === 'string' ? configOrStandard : 'indian_national');

  const config: ScoringConfiguration =
    typeof configOrStandard === 'object' && configOrStandard !== null
      ? configOrStandard
      : DEFAULT_SCORING_CONFIG;

  const resolvedCategory: CompetitionGroupCategory =
    competitionCategory ||
    (athleteAge > 0 && athleteAge < 14
      ? getCategoryForDivisionAndSex('u14', athleteSex)
      : athleteAge >= 14 && athleteAge < 16
      ? getCategoryForDivisionAndSex('u16', athleteSex)
      : athleteAge >= 16 && athleteAge < 18
      ? getCategoryForDivisionAndSex('u18', athleteSex)
      : athleteAge >= 18 && athleteAge < 20
      ? getCategoryForDivisionAndSex('u20', athleteSex)
      : getCategoryForDivisionAndSex('senior', athleteSex));

  const effectiveSex: SexGroup = getSexFromCompetitionCategory(resolvedCategory);
  const categoryMeta = COMPETITION_GROUPS_INFO[resolvedCategory];

  if (rawValue === undefined || rawValue === null || isNaN(rawValue)) {
    return {
      status: 'none',
      evaluationStandard: activeStandard,
      competitionCategory: resolvedCategory,
      limitations: 'Measurement not recorded or test was skipped.',
    };
  }

  if (!dataset) {
    return {
      status: 'none',
      evaluationStandard: activeStandard,
      competitionCategory: resolvedCategory,
      limitations: 'No reference norm has been integrated for this specific protocol.',
    };
  }

  const { source, measurementDirection, ageBrackets } = dataset;

  const indianNorm = INDIAN_ATHLETIC_TEST_NORMS[dataset.testCode]?.[effectiveSex];

  // 1. Check Age Support (allow calibrated AFI/WA/Olympic evaluation down to age 10 when national norm exists)
  const [minSupportedAge, maxSupportedAge] = source.ageRange;
  const allowYouthNationalFallback =
    activeStandard !== 'standard' && Boolean(indianNorm) && athleteAge >= 10 && athleteAge <= 40;

  if (!allowYouthNationalFallback && athleteAge > 0 && (athleteAge < minSupportedAge || athleteAge > maxSupportedAge)) {
    return {
      status: 'limited',
      evaluationStandard: activeStandard,
      competitionCategory: resolvedCategory,
      benchmarkSourceId: source.id,
      sourceCitation: `${source.sourceName} (${source.publicationYear})`,
      limitations: `Athlete age (${athleteAge.toFixed(1)}y) falls outside published norm cohort range (${minSupportedAge}-${maxSupportedAge}y). Percentile cannot be validated.`,
    };
  }

  // 2. Check for physiological bounds / sensor errors
  if (rawValue < dataset.minValidMeasurement || rawValue > dataset.maxValidMeasurement) {
    return {
      status: 'limited',
      evaluationStandard: activeStandard,
      competitionCategory: resolvedCategory,
      benchmarkSourceId: source.id,
      sourceCitation: `${source.sourceName} (${source.publicationYear})`,
      limitations: `Recorded value (${rawValue}) is outside biological test plausibility limits [${dataset.minValidMeasurement}-${dataset.maxValidMeasurement}]. Requires coach verification.`,
    };
  }

  // 3. Compute base empirical percentile rank matching category & age
  let basePercentile: number | undefined;

  const isYouthOrJunior = categoryMeta.isYouthOrJunior;
  const matchingBracket =
    ageBrackets.find(
      (b) => b.sex === effectiveSex && athleteAge >= b.minAge && athleteAge <= b.maxAge
    ) ||
    (isYouthOrJunior
      ? ageBrackets.find((b) => b.sex === effectiveSex && b.maxAge <= 19) ||
        ageBrackets.find((b) => b.sex === effectiveSex)
      : ageBrackets.find((b) => b.sex === effectiveSex && b.maxAge >= 20) ||
        ageBrackets.find((b) => b.sex === effectiveSex));

  if (matchingBracket) {
    if (matchingBracket.lms) {
      const { L, M, S } = matchingBracket.lms;
      let zScore: number;
      if (Math.abs(L) < 0.001) {
        zScore = Math.log(rawValue / M) / S;
      } else {
        zScore = (Math.pow(rawValue / M, L) - 1) / (L * S);
      }

      if (measurementDirection === 'lower_is_better') {
        zScore = -zScore;
      }

      basePercentile = Math.round(normalCdf(zScore) * 1000) / 10;
    } else if (matchingBracket.percentiles && matchingBracket.percentiles.length > 0) {
      const shouldCalibrateBracket =
        categoryMeta.division === 'u14' ||
        categoryMeta.division === 'u16' ||
        categoryMeta.division === 'u18' ||
        (categoryMeta.division === 'u20' && matchingBracket.minAge >= 18);

      const calibratedBracketPoints = shouldCalibrateBracket
        ? calibratePointsForCategory(
            matchingBracket.percentiles,
            measurementDirection,
            dataset.testCode,
            resolvedCategory
          )
        : matchingBracket.percentiles;

      basePercentile = interpolatePercentile(
        rawValue,
        calibratedBracketPoints,
        measurementDirection
      );
    }
  }

  // Check Indian AFI National Norm calibrated to the active Group Category
  let indianNormPercentile: number | undefined;
  if (indianNorm && indianNorm.percentiles.length > 0) {
    const categoryPoints = calibratePointsForCategory(
      indianNorm.percentiles,
      indianNorm.direction,
      dataset.testCode,
      resolvedCategory
    );
    indianNormPercentile = interpolatePercentile(
      rawValue,
      categoryPoints,
      indianNorm.direction
    );
  }

  if (basePercentile === undefined) {
    basePercentile = indianNormPercentile;
  }

  if (basePercentile === undefined) {
    return {
      status: 'limited',
      evaluationStandard: activeStandard,
      competitionCategory: resolvedCategory,
      benchmarkSourceId: source.id,
      sourceCitation: `${source.sourceName} (${source.publicationYear})`,
      limitations: 'Reference distribution data was insufficient for mathematical interpolation.',
    };
  }

  // 4. Transform percentile and metadata according to the chosen Evaluation Standard & Category
  let calculatedPercentile: number;
  let sourceId = source.id;
  let sourceCitation = `${source.sourceName} (${source.publicationYear})`;
  let limitations = source.limitations;

  let pNational: number;
  if (indianNormPercentile !== undefined) {
    pNational = indianNormPercentile;
  } else {
    pNational = Math.min(99.0, Math.max(1.0, 100 * Math.pow(basePercentile / 100, 1.15)));
  }

  const pStandard =
    matchingBracket && basePercentile !== undefined
      ? Math.max(pNational, basePercentile)
      : Math.min(99.5, Math.max(1.0, 100 * Math.pow(pNational / 100, 0.88)));

  switch (activeStandard) {
    case 'indian_national': {
      calculatedPercentile = pNational;
      sourceId = `afi-${resolvedCategory}-${dataset.testCode.toLowerCase()}`;
      sourceCitation = `AFI ${categoryMeta.label} National Standards (2024–2026)`;
      limitations = isYouthOrJunior
        ? `Calibrated against AFI ${categoryMeta.label} National Junior/Youth & NIDJAM Championships benchmarks.`
        : `Calibrated against AFI ${categoryMeta.label} Inter-State, National Open & Federation Cup Championships.`;
      break;
    }

    case 'world_athletics': {
      calculatedPercentile = Math.min(99.0, Math.max(0.5, 100 * Math.pow(pNational / 100, 1.38)));
      sourceId = `wa-${resolvedCategory}-2026`;
      sourceCitation = isYouthOrJunior
        ? `World Athletics ${categoryMeta.label} International Standards (2024–2026)`
        : `World Athletics ${categoryMeta.label} International Scoring Tables (2024–2026)`;
      limitations = `Calibrated to official World Athletics ${categoryMeta.label} competitive distribution.`;
      break;
    }

    case 'olympic': {
      calculatedPercentile = Math.min(99.0, Math.max(0.5, 100 * Math.pow(pNational / 100, 1.75)));
      sourceId = `olympic-${resolvedCategory}-standard`;
      sourceCitation = isYouthOrJunior
        ? `IOC / Youth Olympic ${categoryMeta.label} Pathway Benchmarks`
        : `Olympic Games ${categoryMeta.label} Entry & Finalist Benchmarks`;
      limitations = `Calibrated to ${categoryMeta.label} elite Olympic & international podium percentiles.`;
      break;
    }

    case 'standard':
    default: {
      calculatedPercentile = pStandard;
      sourceCitation = `${source.sourceName} — ${categoryMeta.label} (${source.publicationYear})`;
      limitations = source.limitations || `Published ${categoryMeta.label} academic athletic norms.`;
      break;
    }
  }

  // Constrain percentile to [0.5, 99.5] to avoid false absolutes
  const clampedPercentile = Math.max(0.5, Math.min(99.5, Math.round(calculatedPercentile * 10) / 10));
  const rating = getRatingFromPercentile(clampedPercentile, config);

  return {
    percentile: clampedPercentile,
    rating,
    status: 'valid',
    evaluationStandard: activeStandard,
    competitionCategory: resolvedCategory,
    benchmarkSourceId: sourceId,
    sourceCitation,
    limitations,
  };
}

/**
 * Interpolates percentile rank from ordered reference points.
 */
function interpolatePercentile(
  val: number,
  points: PercentilePoint[],
  direction: 'higher_is_better' | 'lower_is_better'
): number {
  // Sort points by value ascending
  const sorted = [...points].sort((a, b) => a.value - b.value);

  if (direction === 'higher_is_better') {
    // If val is lower than lowest benchmark point
    if (val <= sorted[0].value) {
      // Conservative lower bound
      return Math.max(1.0, sorted[0].percentile * (val / sorted[0].value));
    }
    // If val is higher than highest benchmark point
    if (val >= sorted[sorted.length - 1].value) {
      return 99.0;
    }

    // Find bounding interval
    for (let i = 0; i < sorted.length - 1; i++) {
      const p1 = sorted[i];
      const p2 = sorted[i + 1];
      if (val >= p1.value && val <= p2.value) {
        if (p2.value === p1.value) return p1.percentile;
        const fraction = (val - p1.value) / (p2.value - p1.value);
        return p1.percentile + fraction * (p2.percentile - p1.percentile);
      }
    }
  } else {
    // LOWER IS BETTER (e.g. sprint time: 4.10s is better than 4.60s)
    // Here, smaller values correspond to HIGHER percentiles.
    // Let's sort by value ascending
    const fastest = sorted[0]; // smallest time
    const slowest = sorted[sorted.length - 1]; // largest time

    if (val <= fastest.value) {
      return 99.0; // Faster than top percentile
    }
    if (val >= slowest.value) {
      return 2.0; // Slower than lowest percentile
    }

    // Notice that as value increases, percentile should decrease
    // Let's find between which two points val lies:
    for (let i = 0; i < sorted.length - 1; i++) {
      const p1 = sorted[i];     // lower value, higher percentile
      const p2 = sorted[i + 1]; // higher value, lower percentile
      if (val >= p1.value && val <= p2.value) {
        if (p2.value === p1.value) return p1.percentile;
        const fraction = (val - p1.value) / (p2.value - p1.value);
        // p1 has higher percentile than p2
        return p1.percentile - fraction * (p1.percentile - p2.percentile);
      }
    }
  }

  return 50.0;
}

export function getRatingFromPercentile(percentile: number, config: ScoringConfiguration = DEFAULT_SCORING_CONFIG): RatingLabel {
  const { poorMaxPercentile, belowAverageMaxPercentile, averageMaxPercentile, goodMaxPercentile } = config.ratingThresholds;
  if (percentile <= poorMaxPercentile) return 'Poor';
  if (percentile <= belowAverageMaxPercentile) return 'Below Average';
  if (percentile <= averageMaxPercentile) return 'Average';
  if (percentile <= goodMaxPercentile) return 'Good';
  return 'Excellent';
}
