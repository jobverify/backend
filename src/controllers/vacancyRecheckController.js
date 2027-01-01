import AdminAudit from '../models/AdminAudit.js';
import { getVacancyRecheckSchedule, queueVacancyRecheck, updateVacancyRecheckSchedule } from '../services/vacancyRecheckSchedule.js';
import { logOperationalError } from '../utils/operationalLog.js';

const endpoint = handler => async (req, res) => {
  try { return await handler(req, res); }
  catch (error) {
    if (!error.status) logOperationalError('vacancy_recheck_admin', error);
    return res.status(error.status || 500).json({
      success: false, message: error.status ? error.message : 'Vacancy rechecks are temporarily unavailable.',
    });
  }
};

async function audit(req, action, details) {
  try {
    await AdminAudit.create({ admin: req.user._id, action, targetType: 'ScraperStatus', details: JSON.stringify(details) });
  } catch (error) { logOperationalError('vacancy_recheck_audit', error); }
}

export const getVacancyRechecks = endpoint(async (_req, res) =>
  res.json({ success: true, data: await getVacancyRecheckSchedule() }));

export const saveVacancyRechecks = endpoint(async (req, res) => {
  const data = await updateVacancyRecheckSchedule(req.body);
  await audit(req, 'configureVacancyRechecks', data);
  return res.json({ success: true, data });
});

export const runVacancyRechecks = endpoint(async (req, res) => {
  const data = await queueVacancyRecheck();
  await audit(req, 'queueVacancyRecheck', {});
  return res.status(202).json({ success: true, data });
});
