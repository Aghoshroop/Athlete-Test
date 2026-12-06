import type { SportZone } from './zone';

export type SexGroup = 'male' | 'female';

export type CompetitionGroupCategory =
  | 'senior_men'
  | 'senior_women'
  | 'junior_men_u20'
  | 'junior_women_u20';

export interface CompetitionGroupMeta {
  id: CompetitionGroupCategory;
  label: string;
  shortLabel: string;
  code: string;
  sex: SexGroup;
  ageRule: string;
  isJuniorU20: boolean;
  description: string;
}

export const COMPETITION_GROUPS_INFO: Record<CompetitionGroupCategory, CompetitionGroupMeta> = {
  senior_men: {
    id: 'senior_men',
    label: 'Senior Men',
    shortLabel: 'Senior Men (M)',
    code: 'SR-M',
    sex: 'male',
    ageRule: '20+ / Open Senior',
    isJuniorU20: false,
    description: 'Senior Men implements (7.26 kg SP, 2.00 kg DT, 1.067 m 110mH) & open senior standards.',
  },
  senior_women: {
    id: 'senior_women',
    label: 'Senior Women',
    shortLabel: 'Senior Women (F)',
    code: 'SR-F',
    sex: 'female',
    ageRule: '20+ / Open Senior',
    isJuniorU20: false,
    description: 'Senior Women implements (4.00 kg SP, 1.00 kg DT, 0.838 m 100mH) & open senior standards.',
  },
  junior_men_u20: {
    id: 'junior_men_u20',
    label: 'Junior Men U20',
    shortLabel: 'Junior Men U20',
    code: 'U20-M',
    sex: 'male',
    ageRule: 'Under 20 (16–19y)',
    isJuniorU20: true,
    description: 'Junior Men U20 implements (6.00 kg SP, 1.75 kg DT, 6.00 kg HT, 0.991 m 110mH) & U20 norms.',
  },
  junior_women_u20: {
    id: 'junior_women_u20',
    label: 'Junior Women U20',
    shortLabel: 'Junior Women U20',
    code: 'U20-F',
    sex: 'female',
    ageRule: 'Under 20 (16–19y)',
    isJuniorU20: true,
    description: 'Junior Women U20 implements (4.00 kg SP, 1.00 kg DT, 0.838 m 100mH) & U20 norms.',
  },
};

export const ALL_COMPETITION_GROUPS: CompetitionGroupCategory[] = [
  'senior_men',
  'senior_women',
  'junior_men_u20',
  'junior_women_u20',
];

export type AthleteStatus = 'active' | 'injured' | 'rehabilitation' | 'off-season' | 'retired';

export type DominantSide = 'left' | 'right' | 'ambidextrous';

export interface EmergencyContact {
  name: string;
  relationship?: string;
  phone: string;
}

export interface BodyMeasurement {
  id: string;
  athleteId: string;
  date: string; // ISO date string YYYY-MM-DD
  heightCm: number;
  weightKg: number;
  armSpanCm?: number;
  sittingHeightCm?: number;
  bodyFatPercent?: number;
  recordedByCoachId?: string;
  notes?: string;
}

export interface AthleteProfile {
  id: string;
  organizationId: string;
  athleteCode: string; // e.g. "ATH-2024-001"
  fullName: string;
  dateOfBirth: string; // YYYY-MM-DD
  sex: SexGroup;
  competitionCategory?: CompetitionGroupCategory;
  photoUrl?: string;
  club: string;
  coachId: string;
  coachName: string;
  trainingSquad: string; // e.g. "Sprint Squad A", "Throws Elite"
  dominantHand: DominantSide;
  dominantFoot?: DominantSide;
  
  // Zone & Sport Classification (strict separation between Track & Field and Multi-Sports)
  sportZone?: SportZone;
  sportName?: string;

  // Athletics Events / Sport Role
  primaryEventId: string;
  primaryEventName: string;
  eventGroup: 'sprints' | 'hurdles' | 'middle_distance' | 'long_distance' | 'jumps' | 'throws' | 'combined' | 'race_walk';
  secondaryEventIds: string[];
  secondaryEventNames: string[];
  
  status: AthleteStatus;
  
  // Bio notes & emergency contact
  notes?: string;
  emergencyContact?: EmergencyContact;
  
  // Current Body Measurements snapshot
  currentMeasurements: BodyMeasurement;
  
  // Historical Measurements array
  measurementHistory: BodyMeasurement[];
  
  createdAt: string;
  updatedAt: string;
}

/**
 * Utility to calculate exact decimal age on a given date from Date of Birth.
 * Defaults to current year 2026 reference date ('2026-11-22') to preserve stable Next.js 16 prerendering.
 */
export function calculateAge(dobString: string, targetDateString: string = '2026-11-22'): number {
  if (!dobString) return 0;
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) return 0;

  const target = new Date(targetDateString);
  
  let years = target.getFullYear() - dob.getFullYear();
  const m = target.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && target.getDate() < dob.getDate())) {
    years--;
  }
  
  // Decimal age calculation
  const lastBirthdayYear = target.getFullYear() - (m < 0 || (m === 0 && target.getDate() < dob.getDate()) ? 1 : 0);
  const lastBirthday = new Date(lastBirthdayYear, dob.getMonth(), dob.getDate());
  const nextBirthday = new Date(lastBirthdayYear + 1, dob.getMonth(), dob.getDate());
  const diffTotal = nextBirthday.getTime() - lastBirthday.getTime();
  const fraction = diffTotal > 0 ? (target.getTime() - lastBirthday.getTime()) / diffTotal : 0;
  
  return Math.max(0, Math.round((years + Math.min(Math.max(fraction, 0), 0.999)) * 10) / 10);
}

export function calculateAgeInteger(dobString: string, targetDateString: string = '2026-11-22'): number {
  if (!dobString) return 0;
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) return 0;

  const target = new Date(targetDateString);
  let age = target.getFullYear() - dob.getFullYear();
  const m = target.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && target.getDate() < dob.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function getSexFromCompetitionCategory(
  category: CompetitionGroupCategory | 'male' | 'female'
): SexGroup {
  if (category === 'female' || category === 'senior_women' || category === 'junior_women_u20') {
    return 'female';
  }
  return 'male';
}

export function suggestCompetitionCategory(
  sex: SexGroup,
  dobString?: string,
  targetDateString: string = '2026-11-22'
): CompetitionGroupCategory {
  if (dobString) {
    const intAge = calculateAgeInteger(dobString, targetDateString);
    if (intAge > 0 && intAge < 20) {
      return sex === 'female' ? 'junior_women_u20' : 'junior_men_u20';
    }
  }
  return sex === 'female' ? 'senior_women' : 'senior_men';
}

export function resolveAthleteCompetitionCategory(
  athlete?: {
    sex?: SexGroup;
    dateOfBirth?: string;
    competitionCategory?: CompetitionGroupCategory;
  } | null,
  targetDateString: string = '2026-11-22'
): CompetitionGroupCategory {
  if (athlete?.competitionCategory) {
    return athlete.competitionCategory;
  }
  return suggestCompetitionCategory(athlete?.sex ?? 'male', athlete?.dateOfBirth, targetDateString);
}

export function getCompetitionGroupMeta(category: CompetitionGroupCategory): CompetitionGroupMeta {
  return COMPETITION_GROUPS_INFO[category] || COMPETITION_GROUPS_INFO.senior_men;
}
