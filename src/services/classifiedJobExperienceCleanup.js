import Job from '../models/Job.js';
import { buildHighExperienceJobFilter, MAX_PUBLIC_EXPERIENCE_YEARS } from '../utils/publicJobExperienceScope.js';
import { AUTHORITATIVE_CLASSIFICATION_CONSTRAINT } from '../utils/classifiedExperienceFilters.js';
import { refreshJobDatasetSummary } from './jobDatasetSummaryService.js';
import { stageOutcome } from '../pipeline/policy.js';

export async function finalizeClassificationExperience(summary, {
  mode = 'shadow', exitCode = 0, model = Job, jobFilter = {},
} = {}) {
  if (mode !== 'policy' || stageOutcome('classification', summary, exitCode) !== 'completed'
    || summary.budgetExhausted || summary.batchEligibility?.budgetExhausted) return summary;

  // Recheck the live state at deletion time. Source changes and active leases
  // reset this state, so pending or concurrently reclassified jobs survive.
  const { deletedCount } = await model.deleteMany({ $and: [
    jobFilter, AUTHORITATIVE_CLASSIFICATION_CONSTRAINT,
    { 'classification.complete': true, 'postClassification.status': 'completed', 'postClassification.mode': 'policy' },
    buildHighExperienceJobFilter(),
  ] });
  if (deletedCount > 0) await refreshJobDatasetSummary();
  return { ...summary, experienceCleanup: { maxExperienceYears: MAX_PUBLIC_EXPERIENCE_YEARS, deletedCount } };
}
