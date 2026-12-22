// The booking form posts to /api/contact, and this emails the booking inbox through Resend.
// FROM_EMAIL and TO_EMAIL are set in wrangler.jsonc; RESEND_API_KEY is a secret set in the Cloudflare dashboard.
const TYPES = { wedding: 'Wedding', private: 'Private event', festival: 'Festival', public: 'Public event', other: 'Other' };
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  const no = (status) => Response.json({ ok: false }, { status });
  let d;
  try { d = await request.json(); } catch { return no(400); }
  // Honeypot: people never see the "website" field, bots fill it. Pretend it sent so they don't retry.
  if (clip(d.website, 200)) return Response.json({ ok: true });
  const name = clip(d.name, 120), email = clip(d.email, 200), phone = clip(d.phone, 40);
  const type = TYPES[d.type] || 'Not picked', message = clip(d.message, 5000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, '').length < 7) return no(400);
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL || !env.TO_EMAIL) return no(500);

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.FROM_EMAIL,
      to: env.TO_EMAIL.split(',').map(s => s.trim()),
      reply_to: email,
      subject: `Booking request: ${type} from ${name}`.replace(/[\r\n]+/g, ' '),
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\nEvent type: ${type}\n\n${message || '(no message)'}`,
    }),
  });
  return r.ok ? Response.json({ ok: true }) : no(502);
}
