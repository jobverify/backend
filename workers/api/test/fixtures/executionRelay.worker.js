import { forwardExecutionRequest } from '../../src/config.js';

export default {
  async fetch(request, env) {
    // Production configuration still requires HTTPS. Only this test transport
    // maps the fixed runner origin onto a disposable loopback HTTP server.
    return await forwardExecutionRequest(request, env, { fetch: (url, init) => {
      const target = new URL(url);
      return fetch(`${env.TEST_UPSTREAM}${target.pathname}${target.search}`, init);
    } }) || new Response(null, { status: 404 });
  },
};
