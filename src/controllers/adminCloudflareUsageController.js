import { getCloudflareUsage } from '../services/cloudflareUsage.js';

export async function getAdminCloudflareUsage(_req, res) {
  res.set('Cache-Control', 'private, no-store');
  try {
    return res.json({ success: true, data: await getCloudflareUsage() });
  } catch {
    return res.status(503).json({ success: false, message: 'Cloudflare usage is temporarily unavailable.' });
  }
}
