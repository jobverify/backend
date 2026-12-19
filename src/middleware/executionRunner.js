import { timingSafeEqual } from 'node:crypto';
import { EXECUTION_RELAY_HEADER, executionFeatureForPath, executionRelaySecret, getExecutionRunnerFeatures } from '../runtime/executionRelay.js';

export function createExecutionRunnerGuard(env = process.env) {
  const features = getExecutionRunnerFeatures(env);
  if (!features) return (_req, _res, next) => next();
  const expected = Buffer.from(executionRelaySecret(env));
  return (req, res, next) => {
    const supplied = Buffer.from(String(req.headers[EXECUTION_RELAY_HEADER] || ''));
    delete req.headers[EXECUTION_RELAY_HEADER];
    if (['/health', '/ready'].includes(req.path)) return next();
    res.set('Cache-Control', 'no-store');
    if (!features.has(executionFeatureForPath(req.path))) return res.status(404).json({ success: false, message: 'API route not found.' });
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return res.status(403).json({ success: false, message: 'Execution relay authentication is required.' });
    }
    // The normal account, administrator, CSRF and rate checks still follow.
    return next();
  };
}
