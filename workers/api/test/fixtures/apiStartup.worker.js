import api, { JobverifyApi as Api } from '../../dist/worker.js';

// Keep the actual API and database startup path while isolating its separately
// deployed email service. This startup test never sends email.
export class JobverifyApi extends Api {
  constructor(ctx, env) {
    super(ctx, { ...env, EMAIL_RELAY: { fetch: async () => Response.json({ success: false }, { status: 503 }) } });
  }
}
export default api;
