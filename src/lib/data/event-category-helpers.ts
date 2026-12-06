import { CompetitionGroupCategory } from '@/types/athlete';
import { AthleticsEventDefinition, EventGenderParameters } from '@/types/athletics';

/**
 * Resolves exact technical parameters (implement weights, hurdle heights, records, standards)
 * for any of the 4 competition group categories:
 * - 'senior_men'
 * - 'senior_women'
 * - 'junior_men_u20'
 * - 'junior_women_u20'
 */
export function resolveEventCategoryParameters(
  evt: AthleticsEventDefinition,
  category: CompetitionGroupCategory
): EventGenderParameters | undefined {
  const gp = evt.genderParameters;
  if (!gp) return undefined;

  if (category === 'junior_men_u20' && gp.junior_men_u20) {
    return gp.junior_men_u20;
  }
  if (category === 'junior_women_u20' && gp.junior_women_u20) {
    return gp.junior_women_u20;
  }

  const base =
    category === 'junior_women_u20' || category === 'senior_women' ? gp.female : gp.male;
  if (!base) return undefined;

  if (category === 'senior_men' || category === 'senior_women') {
    return base;
  }

  // Fallback U20 parameter derivation for events without an explicit override
  const code = evt.code.toLowerCase();
  const isU20Men = category === 'junior_men_u20';

  if (isU20Men) {
    if (code === 'shot_put') {
      return {
        ...base,
        implementWeightKg: 6.0,
        implementSpec: '6.000 kg (U20 Men Junior Spec), Ø 105-125mm',
      };
    }
    if (code === 'discus_throw') {
      return {
        ...base,
        implementWeightKg: 1.75,
        implementSpec: '1.750 kg (U20 Men Junior Spec), Ø 210-212mm',
      };
    }
    if (code === 'hammer_throw') {
      return {
        ...base,
        implementWeightKg: 6.0,
        implementSpec: '6.000 kg (U20 Men Junior Spec), wire length 1175-1215mm',
      };
    }
    if (code === '110m_hurdles') {
      return {
        ...base,
        hurdleHeightM: 0.991,
        barrierCount: 10,
        hurdleSpacing: '13.72m to H1, 9.14m between (10 barriers @ 0.991m / 39")',
      };
    }
  }

  return base;
}

/**
 * Checks whether an athletics discipline is exclusive to female or male cohorts
 * (e.g., 100mH / Heptathlon for Women & U20 Women; 110mH / Decathlon for Men & U20 Men).
 */
export function filterEventForCategory(
  evt: { id: string; code: string; name: string },
  category: CompetitionGroupCategory
): boolean {
  const isFemale = category === 'senior_women' || category === 'junior_women_u20';
  const nameLower = evt.name.toLowerCase();
  const isFemaleExclusive =
    evt.id === 'evt-100mh' ||
    evt.code === '100m_hurdles' ||
    nameLower.includes('(women)') ||
    evt.code === 'heptathlon';
  const isMaleExclusive =
    evt.id === 'evt-110mh' ||
    evt.code === '110m_hurdles' ||
    nameLower.includes('(men)') ||
    evt.code === 'decathlon';

  if (!isFemale && isFemaleExclusive) return false;
  if (isFemale && isMaleExclusive) return false;
  return true;
}
