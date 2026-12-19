import { requireResumeAccess } from '../middleware/resumeAccess.js';
import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { loadSiteSettings } from '../middleware/siteSettings.js';
import { createRateLimiter } from '../utils/rateLimit.js';
import { autoApplyEnabled, createAutoApplyAttempt, getAutoApplyAttempt, approveAutoApplyAttempt, cancelAutoApplyAttempt } from '../services/autoApplyService.js';
import { createAutoApplyBatch, getAutoApplyBatch, listAutoApplyBatches, previewAutoApplyBatch } from '../services/autoApplyBatchService.js';
import { getAutoApplyProfile, saveAutoApplyProfile } from '../services/autoApplyProfileService.js';

const router = express.Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(protect, loadSiteSettings);
router.use(createRateLimiter({ windowMs: 60000, limit: 30, message: 'Please wait before making more application requests.' }));
const route = action => async (req, res) => {
  try { return res.json({ success: true, data: await action(req) }); }
  catch (error) { return res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : 'Could not update this automated application.' }); }
};
router.get('/profile', route(async req => ({ enabled: autoApplyEnabled(), profile: await getAutoApplyProfile(req.user) })));
router.put('/profile', requireResumeAccess, route(req => saveAutoApplyProfile(req.user, req.body || {})));
router.get('/batches', route(req => listAutoApplyBatches(req.user._id, { cursor: req.query.cursor, updatedSince: req.query.updatedSince })));
router.post('/batches/preview', requireResumeAccess, route(req => previewAutoApplyBatch(req.user, req.body || {}, { settings: req.siteSettings })));
router.post('/batches', requireResumeAccess, route(req => createAutoApplyBatch(req.user, req.body || {}, { settings: req.siteSettings })));
router.get('/batches/:id', route(req => getAutoApplyBatch(req.user._id, req.params.id)));
router.get('/job/:jobId', route(req => getAutoApplyAttempt(req.user._id, req.params.jobId)));
router.post('/job/:jobId', requireResumeAccess, route(req => createAutoApplyAttempt(req.user, req.params.jobId, { settings: req.siteSettings })));
router.put('/:id/approve', requireResumeAccess, route(req => approveAutoApplyAttempt(req.user, req.params.id, req.body || {}, { settings: req.siteSettings })));
router.delete('/:id', route(req => cancelAutoApplyAttempt(req.user._id, req.params.id)));
export default router;
