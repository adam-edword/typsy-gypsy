import { onRequestPost } from './contact.js';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/contact') {
      if (request.method === 'POST') return onRequestPost({ request, env });
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    }
    return env.ASSETS.fetch(request);
  },
};
