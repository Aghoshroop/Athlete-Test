import type { CompetitionGroupCategory } from './athlete';

export type AthleticsCategory = 'track' | 'jumps' | 'throws' | 'combined' | 'road_and_walk';

export type EventGroup = 
  | 'sprints'
  | 'hurdles'
  | 'middle_distance'
  | 'long_distance'
  | 'jumps'
  | 'throws'
  | 'combined'
  | 'race_walk';

export type TimingMethod = 'FAT' | 'hand' | 'transponder'; // Fully Automatic Timing vs Hand Timing
export type WindLegalStatus = 'legal' | 'wind_assisted' | 'nwi'; // No Wind Information

export interface EventGenderParameters {
  implementWeightKg?: number;
  implementSpec?: string;
  hurdleHeightM?: number;
  hurdleSpacing?: string;
  barrierCount?: number;
  worldRecord?: {
    mark: string;
    athlete: string;
    year: number;
    notes?: string;
  };
  indianRecord?: {
    mark: string;
    athlete: string;
    year: number;
    notes?: string;
  };
  afiNationalStandard?: {
    gold: string;
    finalist: string;
    qualifying: string;
  };
  qualifyingStandard?: string; // Olympic / World qualifying standard
  benchmarks?: {
    elite: string;
    national: string;
    club: string;
  };
}

export interface AthleticsEventDefinition {
  id: string;
  code: string; // e.g. "100M", "LJ", "SP", "DEC"
  name: string;
  category: AthleticsCategory;
  eventGroup: EventGroup;
  unit: 'seconds' | 'meters' | 'points';
  measurementDirection: 'lower_is_better' | 'higher_is_better';
  isWindApplicable: boolean;
  implementWeightKg?: number; // legacy fallback
  hurdleHeightM?: number;    // legacy fallback
  isCombinedEvent: boolean;
  combinedSubEventIds?: string[];
  description: string;
  genderParameters?: {
    male: EventGenderParameters;
    female: EventGenderParameters;
    junior_men_u20?: EventGenderParameters;
    junior_women_u20?: EventGenderParameters;
    youth_boys_u18?: EventGenderParameters;
    youth_girls_u18?: EventGenderParameters;
    sub_junior_boys_u16?: EventGenderParameters;
    sub_junior_girls_u16?: EventGenderParameters;
    sub_junior_boys_u14?: EventGenderParameters;
    sub_junior_girls_u14?: EventGenderParameters;
  };
}

export type CompetitionLevel = 
  | 'club'
  | 'district'
  | 'state'
  | 'national'
  | 'international_invitational'
  | 'world_athletics_continental'
  | 'major_championships';

export type SurfaceType = 'synthetic_tartan' | 'synthetic_mondo' | 'cinder' | 'grass' | 'road';

export interface Competition {
  id: string;
  organizationId: string;
  name: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  venue: string;
  city: string;
  country: string;
  category: AthleticsCategory;
  level: CompetitionLevel;
  surface: SurfaceType;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: string;
}

export interface FieldAttempt {
  attemptNumber: number;
  result: number; // in meters
  isValid: boolean;
  isPass: boolean;
  windReading?: number; // m/s
  notes?: string;
}

export interface TrackSplit {
  splitDistanceM: number;
  splitTimeSec: number;
  cumulativeTimeSec: number;
}

export interface PerformanceRecord {
  id: string;
  athleteId: string;
  organizationId: string;
  competitionId?: string;
  competitionName: string;
  eventId: string;
  eventName: string;
  eventCategory: AthleticsCategory;
  date: string; // YYYY-MM-DD
  
  // Round
  round: 'heats' | 'semifinal' | 'final' | 'time_trial' | 'combined_discipline';
  position?: number;
  
  // Track Specifics
  timeSeconds?: number;
  reactionTimeSeconds?: number;
  splits?: TrackSplit[];
  
  // Field & Hurdles Specifics
  distanceOrHeightMeters?: number;
  attempts?: FieldAttempt[];
  implementWeightKg?: number;
  hurdleHeightM?: number;
  
  // Common Condition Factors
  windReading?: number; // e.g. +1.4 or +2.4 (wind assisted if > +2.0)
  windLegalStatus: WindLegalStatus;
  timingMethod: TimingMethod;
  isLegalForRecords: boolean;
  
  // Scoring
  worldAthleticsPoints?: number;
  combinedDisciplinePoints?: number;
  waTableVersion?: string; // e.g. "2022_OUTDOOR_TABLES"
  competitionCategory?: CompetitionGroupCategory;
  categoryPerformanceTier?: string;
  categoryPercentile?: number;
  
  // Milestone flags
  isPersonalBest: boolean;
  isSeasonBest: boolean;
  
  notes?: string;
  recordedByCoachId: string;
  verifiedByAdmin: boolean;
  createdAt: string;
}

export interface CombinedEventScoreSheet {
  athleteId: string;
  competitionId: string;
  combinedEventCode: 'DEC' | 'HEP' | 'PEN' | 'TRI_A' | 'TRI_B' | 'TRI_C';
  disciplines: {
    eventId: string;
    eventName: string;
    rawResult: number;
    unit: string;
    wind?: number;
    points: number;
    day: 1 | 2;
  }[];
  totalPoints: number;
  day1Points: number;
  day2Points: number;
  rank?: number;
}
