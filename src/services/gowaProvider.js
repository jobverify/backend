import { APIError } from '../middleware/errorHandler.js';
import { isWhatsAppChannelId } from './wahaProvider.js';
import { WHATSAPP_DIGEST_POST_LIMIT } from './whatsappDigest.js';

export const GOWA_VERSION = '10.8.0';
const channelError = () => new APIError(400, 'Choose an active WhatsApp Channel where the linked account is an owner or admin.');
const unknown = () => Object.assign(new APIError(503, 'GOWA could not confirm the request. Check the connection and delivery history.'), { definitive: false });

export function createGowaProvider(env = process.env, { fetcher = globalThis.fetch } = {}) {
  if (!env.GOWA_BASE_URL && !env.GOWA_BASIC_AUTH && !env.GOWA_DEVICE_ID) return null;
  let origin;
  try {
    origin = new URL(env.GOWA_BASE_URL);
    const loopback = origin.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);
    if ((!loopback && origin.protocol !== 'https:') || origin.username || origin.password || origin.pathname !== '/'
      || origin.search || origin.hash || !/^[\w-]{1,64}$/.test(env.GOWA_DEVICE_ID || '')
      || !/^[A-Za-z0-9_-]{1,64}:[^,\s:]{16,4096}$/.test(env.GOWA_BASIC_AUTH || '')) throw new Error();
  } catch { throw new APIError(503, 'Configure GOWA with a loopback/HTTPS origin, Basic Auth and a valid device ID.'); }
  const authorization = `Basic ${Buffer.from(env.GOWA_BASIC_AUTH).toString('base64')}`;
  let versionChecked = false;

  async function request(path, body, idempotencyKey) {
    let response;
    try {
      response = await fetcher(new URL(path, origin), {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { Authorization: authorization, 'X-Device-Id': env.GOWA_DEVICE_ID, Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw unknown(); }
    if (!response.ok) {
      await response.body?.cancel();
      const seconds = Number(response.headers.get('retry-after'));
      throw Object.assign(unknown(), { httpStatus: response.status,
        definitive: [400, 401, 403, 404, 409, 422, 429].includes(response.status),
        retryAfterSeconds: Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, 300)) : 60 });
    }
    let value;
    try { value = await response.json(); } catch { throw unknown(); }
    if (value?.code !== 'SUCCESS') throw unknown();
    return value.results;
  }

  return {
    async getConnection() {
      if (!versionChecked) {
        const info = await request('/app/info');
        if (String(info?.version).replace(/^v/, '') !== GOWA_VERSION) throw new APIError(503, 'GOWA version differs from the tested release. Check the pinned image.');
        versionChecked = true;
      }
      const row = await request(`/devices/${encodeURIComponent(env.GOWA_DEVICE_ID)}/status`);
      return { status: row?.device_id === env.GOWA_DEVICE_ID && row.is_connected === true && row.is_logged_in === true ? 'WORKING' : 'NOT_READY', channels: [] };
    },
    async assertChannel(channelId) {
      if (!isWhatsAppChannelId(channelId)) throw channelError();
      const row = await request(`/newsletter/info?newsletter_id=${encodeURIComponent(channelId)}`);
      if (row?.id !== channelId || row.state?.type !== 'active' || !['owner', 'admin'].includes(row.viewer_metadata?.role)) throw channelError();
    },
    async sendText({ channelId, text, idempotencyKey }) {
      if (!isWhatsAppChannelId(channelId)) throw channelError();
      if (typeof text !== 'string' || !text.trim() || text.length > WHATSAPP_DIGEST_POST_LIMIT) throw new APIError(400, 'Keep each post between 1 and 3,500 characters.');
      if (typeof idempotencyKey !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(idempotencyKey)) throw new APIError(400, 'Supply a stable message idempotency key.');
      const row = await request('/send/message', { phone: channelId, message: text }, idempotencyKey);
      if (typeof row?.message_id !== 'string' || !row.message_id.trim() || row.message_id.length > 500 || row.schedule_id) throw unknown();
      return { providerMessageId: row.message_id };
    },
  };
}
