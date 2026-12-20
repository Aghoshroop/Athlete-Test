import { AgeDivision, CompetitionGroupCategory, SexGroup } from './athlete';
import { AthleticsEventDefinition } from './athletics';

export type TrialPerformanceStatus = 'OK' | 'DNS' | 'DNF' | 'DQ' | 'NM';

export interface TrialCustomEvent extends AthleticsEventDefinition {
  isCustom: true;
  allowedSex: 'all' | 'male' | 'female';
  createdAt: string;
}

export interface TrialMeet {
  id: string;
  name: string;
  venue: string;
  date: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrialAthleteEntry {
  id: string;
  meetId: string;
  dateOfBirth?: string;
  fullName: string;
  ageDivision: AgeDivision;
  sex: SexGroup;
  competitionCategory: CompetitionGroupCategory;
  clubOrSquad?: string;
  /** Strictly the specific event IDs the athlete is contesting in this trial (only these events apply). */
  selectedEventIds: string[];
  /** Optional reference to an existing AthleteProfile if imported from academy roster. */
  sourceAthleteId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrialPerformanceEntry {
  id: string;
  meetId: string;
  trialAthleteId: string;
  eventId: string;
  competitionCategory: CompetitionGroupCategory;
  /** Up to 6 valid attempts for field events; undefined/empty for track or single-mark entries. (NaN / null / <0 omitted) */
  attempts?: Array<number | null>;
  /** Effective numeric mark: seconds for track, meters for field, points for combined/triathlon. */
  rawMark?: number;
  timingMethod?: 'FAT' | 'hand' | 'transponder';
  windMps?: number;
  status: TrialPerformanceStatus;
  notes?: string;
  updatedAt: string;
}

export interface RankedTrialRow {
  rank: number | null;
  rankDisplay: string;
  athlete: TrialAthleteEntry;
  entry?: TrialPerformanceEntry;
  eventDef: AthleticsEventDefinition;
  competitionCategory: CompetitionGroupCategory;
  bestMark?: number;
  bestMarkFormatted: string;
  attemptsFormatted?: string[];
  tieBreakSecondBest?: number;
  tieBreakThirdBest?: number;
  windMps?: number;
  timingMethod?: 'FAT' | 'hand' | 'transponder';
  status: TrialPerformanceStatus;
  waPoints?: number;
  categoryTier?: string;
  categoryPercentile?: number;
  implementOrHurdleLabel?: string;
  notes?: string;
}

/**
 * Strictly One Sheet = One Event + One Age Group (and separated by Boys/Men vs Girls/Women via competitionCategory).
 */
export interface RankedTrialSheet {
  sheetKey: string;
  meetId: string;
  competitionCategory: CompetitionGroupCategory;
  categoryLabel: string;
  categoryShortLabel: string;
  categoryCode: string;
  sex: SexGroup;
  ageDivision: AgeDivision;
  eventId: string;
  eventCode: string;
  eventName: string;
  eventCategory: AthleticsEventDefinition['category'];
  unit: AthleticsEventDefinition['unit'];
  measurementDirection: AthleticsEventDefinition['measurementDirection'];
  isWindApplicable: boolean;
  implementOrHurdleLabel?: string;
  qualifyingStandard?: string;
  totalRegistered: number;
  scoredCount: number;
  rows: RankedTrialRow[];
}

export interface AthleteSummaryEventCell {
  eventId: string;
  eventCode: string;
  eventName: string;
  bestMarkFormatted: string;
  rankDisplay: string;
  status: TrialPerformanceStatus;
  waPoints?: number;
}

export interface TriathlonVariantRecommendation {
  variant: 'Triathlon A' | 'Triathlon B' | 'Triathlon C';
  thirdEventName: string;
  thirdEventPoints: number;
  triathlonTotalPoints: number;
  eventsCount: number;
  allVariantScores: Array<{
    variant: 'Triathlon A' | 'Triathlon B' | 'Triathlon C';
    thirdEventName: string;
    totalPoints: number;
    thirdEventPoints: number;
    eventsCount: number;
  }>;
}

export interface U16PentathlonSummary {
  totalPoints: number;
  eventsCount: number;
  legs: Array<{
    label: string;
    eventName: string;
    points: number;
  }>;
}

export interface AthleteMultiEventSummaryRow {
  rank: number;
  athlete: TrialAthleteEntry;
  cellsByEventId: Record<string, AthleteSummaryEventCell>;
  eventsEnteredCount: number;
  eventsScoredCount: number;
  totalOfficialPoints: number;
  recommendedTriathlon?: TriathlonVariantRecommendation;
  u16Pentathlon?: U16PentathlonSummary;
  strongestEvent?: {
    eventName: string;
    points: number;
  };
}

export interface AthleteMultiEventSummarySheet {
  sheetKey: string;
  meetId: string;
  competitionCategory: CompetitionGroupCategory;
  categoryLabel: string;
  categoryShortLabel: string;
  sex: SexGroup;
  ageDivision: AgeDivision;
  events: Array<{
    eventId: string;
    eventCode: string;
    eventName: string;
  }>;
  rows: AthleteMultiEventSummaryRow[];
}

export interface U14TriathlonVariantScore {
  totalPoints: number;
  thirdEventMarkStr: string;
  thirdEventPoints: number;
  hasThirdEvent: boolean;
}

export interface U14TriathlonComparisonRow {
  rank: number;
  athlete: TrialAthleteEntry;
  sprint60mTimeStr: string;
  sprintConvertedFrom50m?: string;
  sprint60mPoints: number;
  longJumpMarkStr: string;
  longJumpPoints: number;
  triathlonA: U14TriathlonVariantScore;
  triathlonB: U14TriathlonVariantScore;
  triathlonC: U14TriathlonVariantScore;
  bestVariant: 'Triathlon A' | 'Triathlon B' | 'Triathlon C' | '—';
  bestTotalPoints: number;
}

export interface U14TriathlonComparisonSheet {
  sheetKey: string;
  meetId: string;
  competitionCategory: CompetitionGroupCategory;
  categoryLabel: string;
  categoryShortLabel: string;
  sex: SexGroup;
  rows: U14TriathlonComparisonRow[];
}

export interface TrialBackupData {
  meets: TrialMeet[];
  athletes: TrialAthleteEntry[];
  performances: TrialPerformanceEntry[];
  customEvents?: TrialCustomEvent[];
}
