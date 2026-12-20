import Job from '../models/Job.js';
import { stageOutcome } from '../pipeline/policy.js';
import { finalizeClassificationExperience } from './classifiedJobExperienceCleanup.js';
import { refreshCompanyClassifications } from './companyClassificationService.js';

export async function finalizeClassificationRun(summary, { mode = 'shadow', exitCode = 0, shardCount = 1,
  model = Job, signal, now, onProgress, canPublishCompanies, cleanupExperience = finalizeClassificationExperience,
  refreshCompanies = refreshCompanyClassifications, ...options } = {}) {
  if (mode !== 'policy' || shardCount !== 1 || signal?.aborted
    || stageOutcome('classification', summary, exitCode) !== 'completed') return summary;
  const result = await cleanupExperience(summary, { ...options, mode, exitCode, model });
  if (signal?.aborted) return result;
  const companyClassification = await refreshCompanies({ jobModel: model, signal, now, canPublish: canPublishCompanies,
    onProgress: progress => onProgress?.({ ...result, companyClassification: progress }),
  });
  return { ...result, companyClassification,
    ...(companyClassification.cancelled ? { cancelled: true, stopReason: 'cancelled' } : {}),
  };
}
