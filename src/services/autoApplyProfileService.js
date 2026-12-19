import AutoApplyProfile from '../models/AutoApplyProfile.js';
import { APIError } from '../middleware/errorHandler.js';
import { AUTO_APPLY_CONTACT_LIMITS, mergeSavedAutoApplyAnswers, normalizeAutoApplyProfile } from './autoApplyAnswers.js';
import { requireAutoApplyOwner, withAutoApplyTransaction } from './autoApplyOwner.js';

const fallbackDetails = owner => ({ ...Object.fromEntries(Object.keys(AUTO_APPLY_CONTACT_LIMITS).map(key => [key, ''])), name: owner.profile?.name || '', email: owner.email || '' });
const publicProfile = (row, owner) => ({ revision: row?.revision || 0, confirmedAt: row?.confirmedAt || null,
  details: row?.details || fallbackDetails(owner), savedAnswers: row?.savedAnswers || [] });

export async function getAutoApplyProfile(user) {
  const owner = await requireAutoApplyOwner(user._id, user.sessionVersion, { resumeAccess: false });
  return publicProfile(await AutoApplyProfile.findOne({ _id: user._id, user: user._id }).lean(), owner);
}

export async function saveAutoApplyProfile(user, input) {
  if (!input || input.confirmed !== true) throw new APIError(400, 'Confirm your application details before saving.');
  if (!Number.isSafeInteger(input.revision) || input.revision < 0 || Object.keys(input).some(key => !['revision', 'confirmed', 'details', 'savedAnswers'].includes(key))) throw new APIError(400, 'Provide a valid application profile revision.');
  const profile = normalizeAutoApplyProfile({ details: input.details, savedAnswers: input.savedAnswers });
  try {
    return await withAutoApplyTransaction(user, async session => {
      const row = await AutoApplyProfile.findOneAndUpdate({ _id: user._id, user: user._id, revision: input.revision }, {
        $set: { ...profile, confirmedAt: new Date() }, $inc: { revision: 1 }, $setOnInsert: { user: user._id },
      }, { session, new: true, upsert: input.revision === 0, runValidators: true }).lean();
      if (!row) throw new APIError(409, 'Your application details changed. Reload before saving.');
      return publicProfile(row);
    });
  } catch (error) {
    if (error.code === 11000) throw new APIError(409, 'Your application details changed. Reload before saving.');
    throw error;
  }
}

export async function rememberAutoApplyAnswers(user, additions, session) {
  if (!additions.length) return;
  const owner = await requireAutoApplyOwner(user._id, user.sessionVersion, { session });
  const row = await AutoApplyProfile.findOne({ _id: user._id, user: user._id }).session(session).lean();
  const profile = normalizeAutoApplyProfile({ details: row?.details || fallbackDetails(owner),
    savedAnswers: mergeSavedAutoApplyAnswers(row?.savedAnswers || [], additions) });
  await AutoApplyProfile.updateOne({ _id: user._id, user: user._id }, {
    $set: profile, $inc: { revision: 1 }, $setOnInsert: { user: user._id },
  }, { session, upsert: true, runValidators: true });
}
