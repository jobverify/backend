import mongoose from 'mongoose';
import User from '../models/User.js';
import { APIError } from '../middleware/errorHandler.js';

export const autoApplyOwnerFilter = (user, version) => ({ _id: user, deactivated: { $ne: true }, accountDeletingAt: null,
  ...(version === undefined ? {} : { sessionVersion: version }) });

export async function requireAutoApplyOwner(user, version, { session = null, resumeAccess = true } = {}) {
  const owner = await User.findOne(autoApplyOwnerFilter(user, version)).select('email profile.name resumeFeaturesAllowed').session(session).lean();
  if (!owner) throw new APIError(401, 'Your account or session is no longer active.');
  if (resumeAccess && owner.resumeFeaturesAllowed === false) throw new APIError(403, 'Resume features have been disabled for this account.');
  return owner;
}

export async function withAutoApplyTransaction(user, operation) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      await requireAutoApplyOwner(user._id, user.sessionVersion, { session });
      // Serialize against account deletion and concurrent private-data changes.
      const owner = await User.updateOne(autoApplyOwnerFilter(user._id, user.sessionVersion), { $inc: { __v: 1 } }, { session });
      if (!owner.matchedCount) throw new APIError(401, 'Your account is no longer active.');
      return operation(session);
    });
  } finally { await session.endSession(); }
}
