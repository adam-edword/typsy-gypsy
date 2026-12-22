import { onRequestPost } from './contact.js';

// Old typsygypsyband.com page addresses, so links from Google, socials and wedding sites still land on the right section.
const OLD_PAGES = {
  '/weddings': '/#weddings',
  '/private-events': '/#private-events',
  '/contact': '/#contact',
  '/meet-the-band': '/#band',
  '/music': '/#set-list',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/contact') {
      if (request.method === 'POST') return onRequestPost({ request, env });
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    }
    // The Worker only runs when no file matches, so this never shadows the site's own files.
    const to = OLD_PAGES[url.pathname.toLowerCase().replace(/\/+$/, '')];
    if (to) return Response.redirect(new URL(to, url.origin).href, 301);
    return env.ASSETS.fetch(request);
  },
};
