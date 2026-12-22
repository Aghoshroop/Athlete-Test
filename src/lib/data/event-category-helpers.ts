import { CompetitionGroupCategory, COMPETITION_GROUPS_INFO } from '@/types/athlete';
import { AthleticsEventDefinition, EventGenderParameters } from '@/types/athletics';

type SpecOverrideMap = Partial<Record<CompetitionGroupCategory, Partial<EventGenderParameters>>>;

const DIVISION_FALLBACK_SPECS: Record<string, SpecOverrideMap> = {
  shot_put: {
    junior_men_u20: {
      implementWeightKg: 6.0,
      implementSpec: '6.000 kg (U20 Men), Ø 105-125mm',
    },
    youth_boys_u18: {
      implementWeightKg: 5.0,
      implementSpec: '5.000 kg (U18 Boys), Ø 100-120mm',
    },
    sub_junior_boys_u16: {
      implementWeightKg: 4.0,
      implementSpec: '4.000 kg (U16 Boys), Ø 95-110mm',
    },
    sub_junior_boys_u14: {
      implementWeightKg: 1.0,
      implementSpec: '1.000 kg Medicine/Shot Back Throw (AFI NIDJAM U14 Triathlon B Spec)',
    },
    youth_girls_u18: {
      implementWeightKg: 3.0,
      implementSpec: '3.000 kg (U18 Girls), Ø 85-110mm',
    },
    sub_junior_girls_u16: {
      implementWeightKg: 3.0,
      implementSpec: '3.000 kg (U16 Girls), Ø 85-110mm',
    },
    sub_junior_girls_u14: {
      implementWeightKg: 1.0,
      implementSpec: '1.000 kg Medicine/Shot Back Throw (AFI NIDJAM U14 Triathlon B Spec)',
    },
  },
  discus_throw: {
    junior_men_u20: {
      implementWeightKg: 1.75,
      implementSpec: '1.750 kg (U20 Men), Ø 210-212mm',
    },
    youth_boys_u18: {
      implementWeightKg: 1.5,
      implementSpec: '1.500 kg (U18 Boys), Ø 200-202mm',
    },
    sub_junior_boys_u16: {
      implementWeightKg: 1.25,
      implementSpec: '1.250 kg (U16 Boys AFI Spec), Ø 190-192mm',
    },
    sub_junior_boys_u14: {
      implementWeightKg: 1.0,
      implementSpec: '1.000 kg (U14 Boys Grassroots Developmental Spec — U14 NIDJAM uses Kids Javelin/Back Throw)',
    },
    youth_girls_u18: {
      implementWeightKg: 1.0,
      implementSpec: '1.000 kg (U18 Girls), Ø 180-182mm',
    },
    sub_junior_girls_u16: {
      implementWeightKg: 1.0,
      implementSpec: '1.000 kg (U16 Girls), Ø 180-182mm',
    },
    sub_junior_girls_u14: {
      implementWeightKg: 0.75,
      implementSpec: '0.750 kg (U14 Girls Grassroots Developmental Spec — U14 NIDJAM uses Kids Javelin/Back Throw)',
    },
  },
  hammer_throw: {
    junior_men_u20: {
      implementWeightKg: 6.0,
      implementSpec: '6.000 kg (U20 Men), wire length 1175-1215mm',
    },
    youth_boys_u18: {
      implementWeightKg: 5.0,
      implementSpec: '5.000 kg (U18 Boys), wire length 1165-1200mm',
    },
    sub_junior_boys_u16: {
      implementWeightKg: 4.0,
      implementSpec: '4.000 kg (U16 Boys Dev), wire length 1160-1195mm',
    },
    sub_junior_boys_u14: {
      implementWeightKg: 3.0,
      implementSpec: '3.000 kg (U14 Boys Developmental)',
    },
    youth_girls_u18: {
      implementWeightKg: 3.0,
      implementSpec: '3.000 kg (U18 Girls), wire length 1160-1195mm',
    },
    sub_junior_girls_u16: {
      implementWeightKg: 3.0,
      implementSpec: '3.000 kg (U16 Girls Dev), wire length 1160-1195mm',
    },
    sub_junior_girls_u14: {
      implementWeightKg: 2.0,
      implementSpec: '2.000 kg (U14 Girls Developmental)',
    },
  },
  javelin_throw: {
    youth_boys_u18: {
      implementWeightKg: 0.7,
      implementSpec: '700 grams (U18 Boys), length 2.30-2.40m',
    },
    sub_junior_boys_u16: {
      implementWeightKg: 0.6,
      implementSpec: '600 grams (U16 Boys), length 2.20-2.30m',
    },
    sub_junior_boys_u14: {
      implementWeightKg: 0.3,
      implementSpec: 'Kids Javelin (~300g) with 5m shortened approach (AFI NIDJAM U14 compulsory)',
    },
    youth_girls_u18: {
      implementWeightKg: 0.5,
      implementSpec: '500 grams (U18 Girls), length 2.00-2.10m',
    },
    sub_junior_girls_u16: {
      implementWeightKg: 0.5,
      implementSpec: '500 grams (U16 Girls), length 2.00-2.10m',
    },
    sub_junior_girls_u14: {
      implementWeightKg: 0.3,
      implementSpec: 'Kids Javelin (~300g) with 5m shortened approach (AFI NIDJAM U14 compulsory)',
    },
  },
  '110m_hurdles': {
    junior_men_u20: {
      hurdleHeightM: 0.991,
      barrierCount: 10,
      hurdleSpacing: '13.72m to H1, 9.14m between (0.991 m / U20), 14.02m finish',
    },
    youth_boys_u18: {
      hurdleHeightM: 0.914,
      barrierCount: 10,
      hurdleSpacing: '13.72m to H1, 9.14m between (0.914 m / U18 Boys), 14.02m finish',
    },
    sub_junior_boys_u16: {
      hurdleHeightM: 0.838,
      barrierCount: 10,
      hurdleSpacing: '100mH / Sprint Hurdles @ 0.838 m (U16 Boys AFI Spec)',
    },
    sub_junior_boys_u14: {
      hurdleHeightM: 0.762,
      barrierCount: 8,
      hurdleSpacing: 'Developmental 80m Hurdles @ 0.762 m (NIDJAM U14 focuses on 60m / Triathlons)',
    },
  },
  '100m_hurdles': {
    youth_girls_u18: {
      hurdleHeightM: 0.762,
      barrierCount: 10,
      hurdleSpacing: '13.00m to H1, 8.50m between (0.762 m / U18 Girls), 10.50m finish',
    },
    sub_junior_girls_u16: {
      hurdleHeightM: 0.762,
      barrierCount: 8,
      hurdleSpacing: 'Contested as 80m Hurdles in U16 Girls (8 barriers @ 0.762 m, 8.00m between)',
    },
    sub_junior_girls_u14: {
      hurdleHeightM: 0.686,
      barrierCount: 8,
      hurdleSpacing: 'Developmental 60m/80m Low Hurdles @ 0.686 m (NIDJAM U14 focuses on Triathlons)',
    },
  },
  '400m_hurdles': {
    youth_boys_u18: {
      hurdleHeightM: 0.838,
      barrierCount: 10,
      hurdleSpacing: '45.00m to H1, 35.00m between (0.838 m / U18 Boys), 40.00m finish',
    },
    youth_girls_u18: {
      hurdleHeightM: 0.762,
      barrierCount: 10,
      hurdleSpacing: '45.00m to H1, 35.00m between (0.762 m / U18 Girls), 40.00m finish',
    },
    sub_junior_boys_u16: {
      hurdleHeightM: 0.762,
      barrierCount: 10,
      hurdleSpacing: 'Long hurdles / 300mH-400mH U16 Boys @ 0.762 m',
    },
    sub_junior_girls_u16: {
      hurdleHeightM: 0.762,
      barrierCount: 10,
      hurdleSpacing: 'Long hurdles / 300mH-400mH U16 Girls @ 0.762 m',
    },
    sub_junior_boys_u14: {
      hurdleHeightM: 0.686,
      barrierCount: 7,
      hurdleSpacing: '200m/300m Low Hurdles Developmental U14 Boys @ 0.686 m',
    },
    sub_junior_girls_u14: {
      hurdleHeightM: 0.686,
      barrierCount: 7,
      hurdleSpacing: '200m/300m Low Hurdles Developmental U14 Girls @ 0.686 m',
    },
  },
  decathlon: {
    youth_boys_u18: {
      implementWeightKg: 5.0,
      hurdleHeightM: 0.914,
    },
    sub_junior_boys_u16: {
      implementWeightKg: 4.0,
      hurdleHeightM: 0.838,
    },
    sub_junior_boys_u14: {
      implementWeightKg: 1.0,
      hurdleHeightM: 0.762,
    },
  },
  heptathlon: {
    youth_girls_u18: {
      implementWeightKg: 3.0,
      hurdleHeightM: 0.762,
    },
    sub_junior_girls_u16: {
      implementWeightKg: 3.0,
      hurdleHeightM: 0.762,
    },
    sub_junior_girls_u14: {
      implementWeightKg: 1.0,
      hurdleHeightM: 0.686,
    },
  },
};

/**
 * Resolves technical parameters (implement weights, hurdle heights, records, standards)
 * for all 10 competition categories:
 * Senior Men/Women (20+), Junior U20 (18-19y), Youth U18 (16-17y), Sub-Junior U16 (14-15y), and U14 (<14y).
 */
export function resolveEventCategoryParameters(
  evt: AthleticsEventDefinition,
  category: CompetitionGroupCategory
): EventGenderParameters | undefined {
  const gp = evt.genderParameters;
  if (!gp) return undefined;

  const explicit = gp[category as keyof typeof gp];
  if (explicit) return explicit;

  const meta = COMPETITION_GROUPS_INFO[category] ?? COMPETITION_GROUPS_INFO.senior_men;
  const base = meta.sex === 'female' ? gp.female : gp.male;
  if (!base) return undefined;

  if (meta.division === 'senior') {
    return base;
  }

  const code = evt.code.toLowerCase();
  const fallbackOverride = DIVISION_FALLBACK_SPECS[code]?.[category];
  if (fallbackOverride) {
    return {
      ...base,
      ...fallbackOverride,
    };
  }

  return base;
}

/**
 * Checks whether an athletics discipline is exclusive to female or male cohorts
 * across Senior, U20, U18, U16, and U14 divisions.
 */
export function filterEventForCategory(
  evt: { id: string; code: string; name: string },
  category: CompetitionGroupCategory
): boolean {
  const meta = COMPETITION_GROUPS_INFO[category];
  const isFemale = meta?.sex === 'female';
  const division = meta?.division;
  const nameLower = evt.name.toLowerCase();
  const isU18BoysHeptathlon = !isFemale && division === 'u18' && evt.code === 'heptathlon';
  const isFemaleExclusive =
    evt.id === 'evt-100mh' ||
    evt.code === '100m_hurdles' ||
    nameLower.includes('(women)') ||
    (evt.code === 'heptathlon' && !isU18BoysHeptathlon);
  const isMaleExclusive =
    evt.id === 'evt-110mh' ||
    evt.code === '110m_hurdles' ||
    nameLower.includes('(men)') ||
    evt.code === 'decathlon';

  if (!isFemale && isFemaleExclusive) return false;
  if (isFemale && isMaleExclusive) return false;
  // In India (AFI), U16 uses Pentathlon and U18 uses Heptathlon (Boys & Girls)
  if (division === 'u16' && (evt.code === 'decathlon' || evt.code === 'heptathlon')) return false;
  if (division === 'u14' && (evt.code === 'decathlon' || evt.code === 'heptathlon' || evt.code === 'u16_pentathlon')) return false;
  if (evt.code === 'u16_pentathlon' && division !== 'u16') return false;
  return true;
}
