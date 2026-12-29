import ipaddr from 'ipaddr.js';

const MAX_REQUEST_BYTES = 65536;
const SAFE_RESPONSE_HEADERS = new Set(['content-type', 'location', 'retry-after']);
const ERROR_MESSAGES = {
  Error: 'Recorded fetch failed.', TypeError: 'Recorded fetch failed.',
  AbortError: 'Recorded fetch was aborted.', TimeoutError: 'Recorded fetch timed out.',
  NetworkError: 'Recorded network request failed.',
};

function repairError(message) {
  const error = new Error(message);
  error.name = 'RepairFetchError';
  return error;
}

function secretName(name) {
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  return /(?:^|[^a-z0-9])(?:authorization|proxy_authorization|cookie|cookies|set_cookie|token|key|secret|password|passwd|pwd|passphrase|session|sessionid|credential|credentials|signature|auth|jwt|csrf|xsrf|apikey|accesstoken|refreshtoken|idtoken|clientsecret|csrftoken|xsrftoken)(?:$|[^a-z0-9])/.test(words)
    || /^(?:apikey|accesstoken|refreshtoken|idtoken|clientsecret|csrftoken|xsrftoken)$/.test(words);
}

function checkPublicValue(value, depth = 0) {
  if (depth > 40) throw repairError('Request data nesting limit exceeded.');
  if (typeof value === 'string') {
    if (/^\s*(?:bearer|basic)\s+\S/i.test(value)) throw repairError('Credential-bearing request rejected.');
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) checkPublicValue(entry, depth + 1);
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (secretName(key)) throw repairError('Credential-bearing request rejected.');
      checkPublicValue(entry, depth + 1);
    }
  }
}

function checkPairs(pairs) {
  for (const [key, value] of pairs) {
    if (secretName(key)) throw repairError('Credential-bearing URL or form rejected.');
    checkPublicValue(value);
    if (/^\s*[[{]/.test(value)) {
      let parsed;
      try { parsed = JSON.parse(value); } catch { continue; }
      checkPublicValue(parsed);
    }
  }
}

function publicUrl(value, base) {
  let parsed;
  try { parsed = new URL(value, base); } catch { throw repairError('Invalid HTTP URL rejected.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw repairError('Non-HTTP URL rejected.');
  if (parsed.username || parsed.password) throw repairError('Credential-bearing URL rejected.');
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const literal = hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(literal)) {
    let address = ipaddr.parse(literal);
    if (address.kind() === 'ipv6' && address.isIPv4MappedAddress()) address = address.toIPv4Address();
    if (address.range() !== 'unicast') throw repairError('Private or reserved network URL rejected.');
  } else if (!hostname.includes('.') || /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(hostname)
    || /^(?:metadata|instance-data)(?:\.|$)/.test(hostname)) {
    throw repairError('Local or metadata network URL rejected.');
  }
  checkPairs(parsed.searchParams);
  if (parsed.hash) {
    checkPairs(new URLSearchParams(parsed.hash.slice(1)));
  }
  return parsed.href;
}

function checkContentType(contentType, body) {
  if (contentType !== null && (typeof contentType !== 'string' || contentType.length > 256
    || /[\r\n]/.test(contentType))) throw repairError('Invalid request content type rejected.');
  if (contentType !== null) {
    for (const parameter of contentType.split(';').slice(1)) {
      if (secretName(parameter.split('=', 1)[0].trim())) throw repairError('Credential-bearing content type rejected.');
    }
  }
  if (body === null) return;
  if (typeof body !== 'string' || Buffer.byteLength(body) > MAX_REQUEST_BYTES) {
    throw repairError('Request body byte limit exceeded.');
  }
  const mime = (contentType || '').split(';', 1)[0].trim().toLowerCase();
  if (mime === 'application/json' || /^application\/[a-z0-9.+-]+\+json$/.test(mime)) {
    let parsed;
    try { parsed = JSON.parse(body); } catch { throw repairError('Invalid JSON request body rejected.'); }
    checkPublicValue(parsed);
  } else if (mime === 'application/x-www-form-urlencoded') {
    checkPairs(new URLSearchParams(body));
  } else {
    throw repairError('Only JSON and URL-encoded request bodies are supported.');
  }
}

function requestInfo(request) {
  const url = publicUrl(request.url);
  if (request.credentials === 'include') throw repairError('Credential-bearing request rejected.');
  for (const [name, value] of request.headers) {
    if (secretName(name)) throw repairError('Credential-bearing request header rejected.');
    checkPublicValue(value);
    if (['referer', 'origin'].includes(name) && value !== 'null') publicUrl(value);
  }
  if (request.referrer && request.referrer !== 'about:client') publicUrl(request.referrer);
  const contentType = request.headers.get('content-type');
  checkContentType(contentType, null);
  return { method: request.method, url, body: null, contentType };
}

async function boundedBytes(stream, limit, message, addBytes) {
  if (!stream) return Buffer.alloc(0);
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw repairError('Unsupported response stream rejected.');
      size += value.byteLength;
      if (size > limit) throw repairError(message);
      if (addBytes) addBytes(value.byteLength);
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
  } catch (error) {
    try { await reader.cancel(); } catch { /* Preserve the original bounded-read failure. */ }
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function responseInfo(response, requestUrl) {
  const url = publicUrl(response.url || requestUrl);
  if (!Number.isInteger(response.status) || response.status < 200 || response.status > 599) {
    throw repairError('Unsupported response status rejected.');
  }
  if (typeof response.statusText !== 'string' || response.statusText.length > 1024
    || /[^\t\x20-\x7e\x80-\xff]/.test(response.statusText)) throw repairError('Invalid response status text rejected.');
  const headers = {};
  for (const name of SAFE_RESPONSE_HEADERS) {
    const value = response.headers.get(name);
    if (value === null) continue;
    if (value.length > 8192 || /[\r\n]/.test(value)) throw repairError('Response header limit exceeded.');
    if (name === 'location') publicUrl(value, url);
    headers[name] = value;
  }
  return { status: response.status, statusText: response.statusText, headers,
    bodyBase64: '', bodyNull: response.body === null, url, redirected: Boolean(response.redirected) };
}

function safeError(error) {
  const name = Object.hasOwn(ERROR_MESSAGES, error?.name) ? error.name : 'Error';
  return { name, message: ERROR_MESSAGES[name] };
}

function restoreError(details) {
  const error = new Error(details.message);
  error.name = details.name;
  return error;
}

function restoreResponse(details) {
  const body = details.bodyNull ? null : Buffer.from(details.bodyBase64, 'base64');
  const response = new Response(body, { status: details.status, statusText: details.statusText, headers: details.headers });
  Object.defineProperties(response, {
    url: { value: details.url, enumerable: true },
    redirected: { value: details.redirected, enumerable: true },
  });
  return response;
}

function freezePacket(packet) {
  Object.freeze(packet.request);
  if (packet.response) {
    Object.freeze(packet.response.headers);
    Object.freeze(packet.response);
  }
  if (packet.error) Object.freeze(packet.error);
  return Object.freeze(packet);
}

function requestKey(request) {
  return JSON.stringify([request.method, request.url, request.body, request.contentType]);
}

function validRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validatePacket(packet, maxResponseBytes, addBytes) {
  if (!validRecord(packet) || !validRecord(packet.request)
    || Boolean(packet.response) === Boolean(packet.error)) throw repairError('Invalid replay packet.');
  const source = packet.request;
  if (typeof source.method !== 'string' || !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(source.method)
    || typeof source.url !== 'string') throw repairError('Invalid replay request.');
  const request = { method: source.method, url: publicUrl(source.url), body: source.body, contentType: source.contentType };
  if (request.url !== source.url) throw repairError('Replay URL must be canonical.');
  checkContentType(request.contentType, request.body);
  if (['GET', 'HEAD'].includes(request.method) && request.body !== null) throw repairError('Invalid replay request body.');
  addBytes(request.body === null ? 0 : Buffer.byteLength(request.body));
  if (packet.error) {
    if (!validRecord(packet.error) || !Object.hasOwn(ERROR_MESSAGES, packet.error.name)
      || packet.error.message !== ERROR_MESSAGES[packet.error.name]) throw repairError('Unsafe replay error rejected.');
    return freezePacket({ request, error: { name: packet.error.name, message: packet.error.message } });
  }
  const sourceResponse = packet.response;
  if (!validRecord(sourceResponse) || !validRecord(sourceResponse.headers)
    || Object.keys(sourceResponse.headers).some((name) => !SAFE_RESPONSE_HEADERS.has(name))
    || Object.values(sourceResponse.headers).some((value) => typeof value !== 'string')
    || typeof sourceResponse.url !== 'string' || typeof sourceResponse.redirected !== 'boolean'
    || typeof sourceResponse.bodyNull !== 'boolean' || typeof sourceResponse.bodyBase64 !== 'string') {
    throw repairError('Invalid replay response.');
  }
  const base64 = sourceResponse.bodyBase64;
  if (base64.length > 4 * Math.ceil(maxResponseBytes / 3)
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
    throw repairError('Replay response byte limit or encoding rejected.');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > maxResponseBytes) throw repairError('Replay response byte limit exceeded.');
  if (bytes.toString('base64') !== base64 || (sourceResponse.bodyNull && bytes.length > 0)
    || ([204, 205, 304].includes(sourceResponse.status) && !sourceResponse.bodyNull)) {
    throw repairError('Invalid replay response body.');
  }
  addBytes(bytes.length);
  const response = responseInfo({ ...sourceResponse, headers: new Headers(sourceResponse.headers),
    body: sourceResponse.bodyNull ? null : bytes }, request.url);
  response.bodyBase64 = base64;
  return freezePacket({ request, response });
}

/**
 * Bounded public-HTTP capture for one scraper dry run. This is not a network
 * sandbox: a caller must separately restrict DNS and automatic redirect egress.
 * Request headers are never archived; contentType is the sole matching header.
 */
export function createRepairFetch({ mode, fetchImpl = globalThis.fetch, packets = [],
  maxRequests = 120, maxResponseBytes = 1048576, maxTotalBytes = 12582912 } = {}) {
  if (!['record', 'replay'].includes(mode)) throw repairError('Expected record or replay mode.');
  for (const value of [maxRequests, maxResponseBytes, maxTotalBytes]) {
    if (!Number.isSafeInteger(value) || value < 1) throw repairError('Fetch limits must be positive safe integers.');
  }
  if (!Array.isArray(packets) || packets.length > maxRequests) throw repairError('Replay request limit exceeded.');
  if (mode === 'record' && (packets.length || typeof fetchImpl !== 'function')) {
    throw repairError('Record mode requires an empty packet array and a fetch implementation.');
  }
  let totalBytes = 0;
  let calls = 0;
  let pending = 0;
  let consumed = 0;
  const failures = [];
  const queues = new Map();
  const addBytes = (size) => {
    totalBytes += size;
    if (totalBytes > maxTotalBytes) throw repairError('Total capture byte limit exceeded.');
  };
  const archive = mode === 'record' ? packets : packets.map((packet) => validatePacket(packet, maxResponseBytes, addBytes));
  if (mode === 'replay') {
    archive.forEach((packet) => {
      const key = requestKey(packet.request);
      if (!queues.has(key)) queues.set(key, []);
      queues.get(key).push(packet);
    });
  }

  const fetch = async (input, init) => {
    let packet;
    let recordedReplayError = false;
    pending++;
    try {
      if (++calls > maxRequests) throw repairError('Request count limit exceeded.');
      let request;
      try { request = new Request(input, init); } catch { throw repairError('Invalid fetch request rejected.'); }
      const info = requestInfo(request);
      if (mode === 'record') {
        packet = { request: info };
        archive.push(packet); // Reserve order before the first asynchronous operation.
      }
      if (request.body !== null) {
        const bytes = await boundedBytes(request.body, MAX_REQUEST_BYTES, 'Request body byte limit exceeded.');
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch { throw repairError('Non-UTF-8 request body rejected.'); }
        checkContentType(info.contentType, text);
        if (mode === 'record') addBytes(bytes.length);
        info.body = text;
        request = new Request(request, { body: bytes });
      } else {
        checkContentType(info.contentType, null);
      }
      if (mode === 'replay') {
        const matches = queues.get(requestKey(info));
        if (!matches?.length) throw repairError('Replay request did not match an unused recorded packet.');
        const matched = matches.shift();
        consumed++;
        if (matched.error) {
          recordedReplayError = true;
          throw restoreError(matched.error);
        }
        return restoreResponse(matched.response);
      }
      let response;
      try { response = await fetchImpl(request); }
      catch (error) {
        packet.error = safeError(error);
        freezePacket(packet);
        throw restoreError(packet.error);
      }
      const details = responseInfo(response, info.url);
      const bytes = await boundedBytes(response.body, maxResponseBytes, 'Response body byte limit exceeded.', addBytes);
      details.bodyBase64 = bytes.toString('base64');
      packet.response = details;
      freezePacket(packet);
      return restoreResponse(details);
    } catch (error) {
      if (error?.name === 'RepairFetchError') failures.push(error.message);
      else if (mode === 'replay' && !recordedReplayError) {
        failures.push('Replay failed before the request completed.');
        throw repairError('Replay failed before the request completed.');
      }
      else if (!packet?.error && mode === 'record') {
        failures.push('Recording failed before the response was complete.');
        throw repairError('Recording failed before the response was complete.');
      }
      throw error;
    } finally {
      pending--;
    }
  };

  return { fetch, packets: archive, assertComplete() {
    if (failures.length) throw repairError(`Fetch capture failed: ${failures[0]}`);
    if (pending || archive.some((packet) => !packet.response && !packet.error)) {
      throw repairError('Fetch capture incomplete: requests are pending or rejected.');
    }
    if (mode === 'replay' && consumed !== archive.length) throw repairError('Replay has unconsumed recorded packets.');
  } };
}
