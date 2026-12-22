// Cloudflare Pages Function: the booking form posts here, and it emails the booking inbox through Resend.
// Settings in Cloudflare (Pages > Settings > Variables and secrets):
//   RESEND_API_KEY  (secret)   your Resend API key
//   FROM_EMAIL                 e.g. Typsy Gypsy Website <website@typsygypsyband.com> (domain verified in Resend)
//   TO_EMAIL                   where bookings go, e.g. typsygypsybooking@gmail.com
const TYPES = { wedding: 'Wedding', private: 'Private event', festival: 'Festival', public: 'Public event', other: 'Other' };
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  const no = (status) => Response.json({ ok: false }, { status });
  let d;
  try { d = await request.json(); } catch { return no(400); }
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
