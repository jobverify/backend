import { AUTHORITATIVE_CLASSIFICATION_CONSTRAINT } from './classifiedExperienceFilters.js';
import { getAuthoritativeClassification } from '../services/jobClassificationPolicy.js';

export const MAX_PUBLIC_EXPERIENCE_YEARS = 10;
const SOURCE_ALTERNATIVE_BASES = ['graduate_eligibility', 'fresher_eligibility'];

export function isJobAbovePublicExperienceLimit(job) {
  const experience = getAuthoritativeClassification(job) ?? job;
  const minimum = experience.experienceProfile?.minimumYears;
  // An affirmative fresher route can coexist with a higher requirement on
  // another qualification route. Cohort and internship defaults do not qualify.
  if (SOURCE_ALTERNATIVE_BASES.includes(experience.experienceBasis) && typeof minimum === 'number'
    && minimum >= 0 && minimum <= MAX_PUBLIC_EXPERIENCE_YEARS) return false;
  // Product defaults (for example years since graduation) are not employer
  // requirements. Current classifications retain the original bounds separately.
  if (experience.employerExperienceProfile != null) {
    const employerMinimum = experience.employerExperienceProfile.minimumYears;
    return typeof employerMinimum === 'number' && Number.isFinite(employerMinimum)
      && employerMinimum > MAX_PUBLIC_EXPERIENCE_YEARS;
  }
  if (experience.experienceBasis && experience.experienceBasis !== 'employer_requirement') return false;
  if (typeof minimum === 'number' && Number.isFinite(minimum)) return minimum > MAX_PUBLIC_EXPERIENCE_YEARS;
  const years = (experience.experienceYears ?? []).filter(year => typeof year === 'number' && Number.isFinite(year));
  return years.some(year => year > MAX_PUBLIC_EXPERIENCE_YEARS)
    && !years.some(year => year >= 0 && year <= MAX_PUBLIC_EXPERIENCE_YEARS);
}

const aboveLimit = prefix => {
  const employer = `${prefix}employerExperienceProfile`;
  const minimum = `${prefix}experienceProfile.minimumYears`;
  const years = `${prefix}experienceYears`;
  return { $and: [
    { $nor: [{ [`${prefix}experienceBasis`]: { $in: SOURCE_ALTERNATIVE_BASES },
      [minimum]: { $type: 'number', $gte: 0, $lte: MAX_PUBLIC_EXPERIENCE_YEARS } }] },
    { $or: [
      { [`${employer}.minimumYears`]: { $type: 'number', $gt: MAX_PUBLIC_EXPERIENCE_YEARS } },
      { $and: [
        { [employer]: null, [`${prefix}experienceBasis`]: { $in: [null, '', 'employer_requirement'] } },
        { $or: [
          { [minimum]: { $type: 'number', $gt: MAX_PUBLIC_EXPERIENCE_YEARS } },
          { $and: [
            { [minimum]: null },
            { [years]: { $elemMatch: { $gt: MAX_PUBLIC_EXPERIENCE_YEARS } } },
            { [years]: { $not: { $elemMatch: { $gte: 0, $lte: MAX_PUBLIC_EXPERIENCE_YEARS } } } },
          ] },
        ] },
      ] },
    ] },
  ] };
};

// Employer bounds take precedence over product defaults and legacy fields.
// A range's maximum alone never excludes an eligible job.
export const buildHighExperienceJobFilter = () => ({ $or: [
  { $and: [AUTHORITATIVE_CLASSIFICATION_CONSTRAINT, aboveLimit('classification.resolved.')] },
  { $and: [{ $nor: [AUTHORITATIVE_CLASSIFICATION_CONSTRAINT] }, aboveLimit('')] },
] });
