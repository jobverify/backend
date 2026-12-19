import { EXECUTION_RELAY_HEADER, executionFeatureForPath, getExecutionRelay } from '../../../src/runtime/executionRelay.js';

// Direct Node execution stays disabled. Optional delegation uses a separate
// configuration and forwards only the selected feature routes to a Node runner.
export function validateWorkerConfiguration(env) {
  for (const key of ['PIPELINE_LOCAL_ENABLED', 'JOB_VERIFICATION_ENABLED', 'AUTO_APPLY_ENABLED']) {
    if (env[key] !== 'false') throw new Error(`${key} must be false on the Cloudflare API.`);
  }
  getExecutionRelay(env);
  for (const key of ['MONGO_URI', 'JWT_SECRET', 'CORS_ORIGIN', 'FRONTEND_ORIGIN', 'PUBLIC_API_ORIGIN', 'EMAIL_RELAY_URL', 'EMAIL_RELAY_SECRET', 'TURNSTILE_SECRET_KEY', 'TURNSTILE_ALLOWED_HOSTNAMES', 'TURNSTILE_EXPECTED_ACTION']) {
    if (!String(env[key] || '').trim()) throw new Error(`Missing required Worker configuration: ${key}`);
  }
  if (env.NODE_ENV !== 'production') throw new Error('The Cloudflare API requires NODE_ENV=production.');
  if (env.TRUST_PROXY !== '1') throw new Error('The Cloudflare API requires TRUST_PROXY=1.');
  if (String(env.JWT_SECRET).length < 32 || String(env.EMAIL_RELAY_SECRET).length < 32) throw new Error('Worker secrets must be at least 32 characters.');
  const relay = new URL(env.EMAIL_RELAY_URL);
  if (relay.protocol !== 'https:' || relay.username || relay.password || relay.search || relay.hash || relay.pathname !== '/') {
    throw new Error('EMAIL_RELAY_URL must be an HTTPS origin.');
  }
}

export async function forwardExecutionRequest(request, env, { fetch: fetcher = globalThis.fetch, headerTimeoutMs = 30_000 } = {}) {
  const url = new URL(request.url);
  const feature = executionFeatureForPath(url.pathname);
  if (!feature) return null;
  const relay = getExecutionRelay(env);
  if (!relay?.features.has(feature)) return null;
  if (relay.origin === url.origin) return createUnavailableResponse(request, env);
  const headers = new Headers();
  for (const name of ['accept', 'authorization', 'content-type', 'cookie', 'origin', 'referer', 'x-csrf-token', 'access-control-request-method', 'access-control-request-headers']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  headers.set(EXECUTION_RELAY_HEADER, relay.secret);
  headers.set('x-forwarded-for', request.headers.get('cf-connecting-ip') || '0.0.0.0');
  headers.set('x-forwarded-proto', 'https');
  const controller = new AbortController();
  const abort = () => controller.abort(request.signal.reason);
  request.signal.addEventListener('abort', abort, { once: true });
  if (request.signal.aborted) abort();
  const timeout = setTimeout(() => controller.abort(), headerTimeoutMs);
  try {
    const response = await fetcher(`${relay.origin}${url.pathname}${url.search}`, {
      method: request.method, headers, body: request.body, duplex: 'half',
      redirect: 'manual', signal: controller.signal,
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return createUnavailableResponse(request, env);
    }
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set('Cache-Control', 'no-store');
    responseHeaders.delete(EXECUTION_RELAY_HEADER);
    // Preserve the upstream stream, including archive backpressure/cancellation.
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  } catch {
    // A failed mutation is never retried: its outcome may already be committed.
    return createUnavailableResponse(request, env);
  } finally {
    clearTimeout(timeout);
    request.signal.removeEventListener('abort', abort);
  }
}

export function forwardClientRequest(request) {
  const headers = new Headers(request.headers);
  // Express sees one trusted internal hop, never the adapter's loopback IP or
  // a visitor-controlled forwarding chain.
  headers.delete('forwarded');
  headers.delete('x-real-ip');
  headers.delete('x-forwarded-host');
  headers.delete('x-forwarded-port');
  headers.set('x-forwarded-for', headers.get('cf-connecting-ip') || '0.0.0.0');
  headers.set('x-forwarded-proto', new URL(request.url).protocol.replace(':', ''));
  return new Request(request, { headers });
}

export function redirectInsecureRequest(request) {
  const url = new URL(request.url);
  // workerd's local test/development server uses loopback HTTP.
  if (url.protocol !== 'http:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;
  url.protocol = 'https:';
  return new Response(null, {
    status: 308, headers: { Location: url.toString(), 'Cache-Control': 'no-store' },
  });
}

export function createUnavailableResponse(request, env = {}) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'Retry-After': '30', Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none';base-uri 'none';frame-ancestors 'none';form-action 'self'",
  });
  if (new URL(request.url).protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains; preload');
  }
  const origin = request.headers.get('Origin');
  const allowedOrigins = String(env.CORS_ORIGIN || '').split(',').map(value => value.trim());
  if (origin && allowedOrigins.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Expose-Headers', 'Retry-After');
  }
  return new Response(JSON.stringify({ success: false, message: 'The API is temporarily unavailable.' }), {
    status: 503, headers,
  });
}
