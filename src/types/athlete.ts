import type { SportZone } from './zone';

export type SexGroup = 'male' | 'female';

export type AgeDivision = 'senior' | 'u20' | 'u18' | 'u16' | 'u14';

export type CompetitionGroupCategory =
  | 'senior_men'
  | 'senior_women'
  | 'junior_men_u20'
  | 'junior_women_u20'
  | 'youth_boys_u18'
  | 'youth_girls_u18'
  | 'sub_junior_boys_u16'
  | 'sub_junior_girls_u16'
  | 'sub_junior_boys_u14'
  | 'sub_junior_girls_u14';

export interface CompetitionGroupMeta {
  id: CompetitionGroupCategory;
  label: string;
  shortLabel: string;
  code: string;
  sex: SexGroup;
  division: AgeDivision;
  ageRule: string;
  isJuniorU20: boolean;
  isYouthOrJunior: boolean;
  description: string;
}

export const COMPETITION_GROUPS_INFO: Record<CompetitionGroupCategory, CompetitionGroupMeta> = {
  senior_men: {
    id: 'senior_men',
    label: 'Senior Men',
    shortLabel: 'Senior Men (M)',
    code: 'SR-M',
    sex: 'male',
    division: 'senior',
    ageRule: '20+ / Open Senior',
    isJuniorU20: false,
    isYouthOrJunior: false,
    description: 'Senior Men implements (7.26 kg SP, 2.00 kg DT, 1.067 m 110mH) & open senior standards.',
  },
  senior_women: {
    id: 'senior_women',
    label: 'Senior Women',
    shortLabel: 'Senior Women (F)',
    code: 'SR-F',
    sex: 'female',
    division: 'senior',
    ageRule: '20+ / Open Senior',
    isJuniorU20: false,
    isYouthOrJunior: false,
    description: 'Senior Women implements (4.00 kg SP, 1.00 kg DT, 0.838 m 100mH) & open senior standards.',
  },
  junior_men_u20: {
    id: 'junior_men_u20',
    label: 'Junior Men U20',
    shortLabel: 'Junior Men U20',
    code: 'U20-M',
    sex: 'male',
    division: 'u20',
    ageRule: 'Below 20 (18–19y)',
    isJuniorU20: true,
    isYouthOrJunior: true,
    description: 'Junior Men U20 implements (6.00 kg SP, 1.75 kg DT, 6.00 kg HT, 0.991 m 110mH) & U20 norms.',
  },
  junior_women_u20: {
    id: 'junior_women_u20',
    label: 'Junior Women U20',
    shortLabel: 'Junior Women U20',
    code: 'U20-F',
    sex: 'female',
    division: 'u20',
    ageRule: 'Below 20 (18–19y)',
    isJuniorU20: true,
    isYouthOrJunior: true,
    description: 'Junior Women U20 implements (4.00 kg SP, 1.00 kg DT, 0.838 m 100mH) & U20 norms.',
  },
  youth_boys_u18: {
    id: 'youth_boys_u18',
    label: 'Youth Boys U18',
    shortLabel: 'Boys U18',
    code: 'U18-B',
    sex: 'male',
    division: 'u18',
    ageRule: 'Below 18 (16–17y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'Youth Boys U18 implements (5.00 kg SP, 1.50 kg DT, 700 g JT, 0.914 m 110mH, 0.838 m 400mH) & U18 norms.',
  },
  youth_girls_u18: {
    id: 'youth_girls_u18',
    label: 'Youth Girls U18',
    shortLabel: 'Girls U18',
    code: 'U18-G',
    sex: 'female',
    division: 'u18',
    ageRule: 'Below 18 (16–17y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'Youth Girls U18 implements (3.00 kg SP/HT, 1.00 kg DT, 500 g JT, 0.762 m 100mH/400mH) & U18 norms.',
  },
  sub_junior_boys_u16: {
    id: 'sub_junior_boys_u16',
    label: 'Sub-Junior Boys U16',
    shortLabel: 'Boys U16',
    code: 'U16-B',
    sex: 'male',
    division: 'u16',
    ageRule: 'Below 16 (14–15y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'Sub-Junior Boys U16 implements (4.00 kg SP, 1.25 kg DT, 600 g JT, 0.838 m Sprint Hurdles) & U16 norms.',
  },
  sub_junior_girls_u16: {
    id: 'sub_junior_girls_u16',
    label: 'Sub-Junior Girls U16',
    shortLabel: 'Girls U16',
    code: 'U16-G',
    sex: 'female',
    division: 'u16',
    ageRule: 'Below 16 (14–15y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'Sub-Junior Girls U16 implements (3.00 kg SP, 1.00 kg DT, 500 g JT, 0.762 m 80mH/100mH) & U16 norms.',
  },
  sub_junior_boys_u14: {
    id: 'sub_junior_boys_u14',
    label: 'Sub-Junior Boys U14',
    shortLabel: 'Boys U14',
    code: 'U14-B',
    sex: 'male',
    division: 'u14',
    ageRule: 'Below 14 (<14y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'U14 Boys (AFI NIDJAM Triathlons A/B/C: 60m, 600m, LJ 5m approach, Scissor HJ, 1kg Back Throw & Kids Javelin).',
  },
  sub_junior_girls_u14: {
    id: 'sub_junior_girls_u14',
    label: 'Sub-Junior Girls U14',
    shortLabel: 'Girls U14',
    code: 'U14-G',
    sex: 'female',
    division: 'u14',
    ageRule: 'Below 14 (<14y)',
    isJuniorU20: false,
    isYouthOrJunior: true,
    description: 'U14 Girls (AFI NIDJAM Triathlons A/B/C: 60m, 600m, LJ 5m approach, Scissor HJ, 1kg Back Throw & Kids Javelin).',
  },
};

export const ALL_COMPETITION_GROUPS: CompetitionGroupCategory[] = [
  'senior_men',
  'senior_women',
  'junior_men_u20',
  'junior_women_u20',
  'youth_boys_u18',
  'youth_girls_u18',
  'sub_junior_boys_u16',
  'sub_junior_girls_u16',
  'sub_junior_boys_u14',
  'sub_junior_girls_u14',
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
  if (category === 'female') return 'female';
  if (category === 'male') return 'male';
  return COMPETITION_GROUPS_INFO[category]?.sex ?? 'male';
}

export function getCategoryForDivisionAndSex(
  division: AgeDivision,
  sex: SexGroup
): CompetitionGroupCategory {
  if (division === 'u14') return sex === 'female' ? 'sub_junior_girls_u14' : 'sub_junior_boys_u14';
  if (division === 'u16') return sex === 'female' ? 'sub_junior_girls_u16' : 'sub_junior_boys_u16';
  if (division === 'u18') return sex === 'female' ? 'youth_girls_u18' : 'youth_boys_u18';
  if (division === 'u20') return sex === 'female' ? 'junior_women_u20' : 'junior_men_u20';
  return sex === 'female' ? 'senior_women' : 'senior_men';
}

export function suggestCompetitionCategory(
  sex: SexGroup,
  dobString?: string,
  targetDateString: string = '2026-11-22'
): CompetitionGroupCategory {
  if (dobString) {
    const intAge = calculateAgeInteger(dobString, targetDateString);
    if (intAge > 0 && intAge < 14) {
      return getCategoryForDivisionAndSex('u14', sex);
    }
    if (intAge >= 14 && intAge < 16) {
      return getCategoryForDivisionAndSex('u16', sex);
    }
    if (intAge >= 16 && intAge < 18) {
      return getCategoryForDivisionAndSex('u18', sex);
    }
    if (intAge >= 18 && intAge < 20) {
      return getCategoryForDivisionAndSex('u20', sex);
    }
  }
  return getCategoryForDivisionAndSex('senior', sex);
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
