export const EXECUTION_RELAY_HEADER = 'x-jobverify-execution-secret';
const featurePaths = new Map([
  ['verification', '/api/job-verifications'],
  ['auto-apply', '/api/user/auto-apply'],
  ['pipeline', '/api/admin/pipeline'],
]);

export function executionFeatureForPath(pathname) {
  // Feature routes have ordinary ASCII path segments. Encoded separators and
  // backslashes must never turn an unrelated route into a delegated request.
  if (typeof pathname !== 'string' || /[%\\]/.test(pathname)) return null;
  const normalized = pathname.toLowerCase();
  for (const [feature, prefix] of featurePaths) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return feature;
  }
  return null;
}

export function executionRelaySecret(env) {
  const secret = String(env.NODE_EXECUTION_SECRET || '').trim();
  if (secret.length < 32 || [env.JWT_SECRET, env.EMAIL_RELAY_SECRET].filter(Boolean).includes(secret)) {
    throw new Error('NODE_EXECUTION_SECRET must be a distinct credential of at least 32 characters.');
  }
  return secret;
}

function selectedFeatures(env) {
  const features = new Set(String(env.NODE_EXECUTION_FEATURES || '').split(',').map(value => value.trim()).filter(Boolean));
  if ([...features].some(feature => !featurePaths.has(feature))) throw new Error('NODE_EXECUTION_FEATURES contains an unsupported feature.');
  return features;
}

export function getExecutionRunnerFeatures(env = process.env) {
  if (env.NODE_EXECUTION_RUNNER && !['true', 'false'].includes(env.NODE_EXECUTION_RUNNER)) throw new Error('NODE_EXECUTION_RUNNER must be true or false.');
  if (env.NODE_EXECUTION_RUNNER !== 'true') return null;
  const features = selectedFeatures(env);
  if (!features.size) throw new Error('NODE_EXECUTION_FEATURES must select the features owned by the Node runner.');
  return features;
}

export function getExecutionRelay(env = process.env) {
  const features = selectedFeatures(env);
  // Credentials can be staged before selecting any routes for cutover.
  if (!features.size) return null;
  let url;
  try { url = new URL(env.NODE_EXECUTION_ORIGIN); } catch { throw new Error('NODE_EXECUTION_ORIGIN must be an HTTPS origin.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('NODE_EXECUTION_ORIGIN must be an HTTPS origin without credentials, path or query.');
  }
  if (env.PUBLIC_API_ORIGIN && url.origin === new URL(env.PUBLIC_API_ORIGIN).origin) throw new Error('NODE_EXECUTION_ORIGIN must differ from the public API origin.');
  return { origin: url.origin, secret: executionRelaySecret(env), features };
}

export function jobVerificationAvailable(env = process.env) {
  return env.JOB_VERIFICATION_ENABLED === 'true' || Boolean(getExecutionRelay(env)?.features.has('verification'));
}
