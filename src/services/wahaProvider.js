import { APIError } from '../middleware/errorHandler.js';
import { WHATSAPP_DIGEST_POST_LIMIT } from './whatsappDigest.js';

export const isWhatsAppChannelId = value => typeof value === 'string' && /^\d{5,30}@newsletter$/.test(value);
const channelError = () => new APIError(400, 'Choose a WhatsApp Channel administered by the linked account.');

export function createWahaProvider(env = process.env, { fetcher = globalThis.fetch } = {}) {
  if (!env.WAHA_BASE_URL && !env.WAHA_API_KEY) return null;
  let origin;
  const session = env.WAHA_SESSION || 'default';
  try {
    origin = new URL(env.WAHA_BASE_URL);
    const local = env.NODE_ENV !== 'production' && origin.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
    if ((!local && origin.protocol !== 'https:') || origin.username || origin.password || origin.search || origin.hash
      || origin.pathname !== '/' || !/^[\w-]{1,64}$/.test(session)
      || typeof env.WAHA_API_KEY !== 'string' || env.WAHA_API_KEY.length < 16 || env.WAHA_API_KEY.length > 4096) throw new Error();
  } catch { throw new APIError(503, 'Configure WAHA with an HTTPS origin, API key and valid session name on the server.'); }

  async function request(path, body) {
    let response;
    try {
      response = await fetcher(new URL(path, origin), {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { 'X-Api-Key': env.WAHA_API_KEY, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw Object.assign(new APIError(503, 'WAHA could not confirm the request. Check the connection and delivery history.'), { definitive: false }); }
    if (!response.ok) {
      await response.body?.cancel();
      const retry = Number(response.headers.get('retry-after'));
      throw Object.assign(new APIError(503, 'WAHA rejected or could not confirm the request. Check the connection and delivery history.'), {
        httpStatus: response.status, definitive: [400, 401, 403, 404, 422, 429].includes(response.status),
        retryAfterSeconds: Number.isFinite(retry) ? Math.max(0, Math.min(retry, 300)) : 60,
      });
    }
    try { return await response.json(); }
    catch { throw Object.assign(new APIError(503, 'WAHA returned an unreadable response. Check delivery history.'), { definitive: false }); }
  }
  return {
    async getConnection() {
      const info = await request(`/api/sessions/${encodeURIComponent(session)}`);
      const status = ['WORKING', 'SCAN_QR', 'STARTING', 'STOPPED', 'FAILED'].includes(info?.status) ? info.status : 'UNAVAILABLE';
      if (status !== 'WORKING') return { status, channels: [] };
      const groups = await Promise.all(['OWNER', 'ADMIN'].map(role => request(`/api/${encodeURIComponent(session)}/channels?role=${role}`)));
      if (groups.some(rows => !Array.isArray(rows))) throw new APIError(503, 'WAHA could not load your Channels.');
      const unique = new Map();
      for (const row of groups.flat()) {
        if (isWhatsAppChannelId(row?.id) && ['OWNER', 'ADMIN'].includes(row.role)) {
          unique.set(row.id, { id: row.id, name: String(row.name || row.id).slice(0,200), role: row.role });
        }
      }
      return { status, channels: [...unique.values()].slice(0,200) };
    },
    async assertChannel(channelId) {
      if (!isWhatsAppChannelId(channelId)) throw channelError();
      const row = await request(`/api/${encodeURIComponent(session)}/channels/${encodeURIComponent(channelId)}`);
      if (row?.id !== channelId || !['OWNER', 'ADMIN'].includes(row.role)) throw channelError();
    },
    async sendText({ channelId, text }) {
      if (!isWhatsAppChannelId(channelId)) throw channelError();
      if (typeof text !== 'string' || !text.trim() || text.length > WHATSAPP_DIGEST_POST_LIMIT) throw new APIError(400, 'Keep each post between 1 and 3,500 characters.');
      const result = await request('/api/sendText', { session, chatId: channelId, text, linkPreview: false });
      if (typeof result?.id !== 'string' || !result.id.trim() || result.id.length > 500 || result.ack === -1) {
        throw Object.assign(new APIError(503, 'WAHA could not confirm a message ID. Check the Channel before retrying.'), { definitive: false });
      }
      return { providerMessageId: result.id };
    },
  };
}
