// The booking form posts to /api/contact, and this emails the booking inbox with Cloudflare's own
// send_email binding (EMAIL in wrangler.jsonc, locked to the one inbox). No API key needed.
const TYPES = { wedding: 'Wedding', private: 'Private event', festival: 'Festival', public: 'Public event', other: 'Other' };
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const oneLine = s => s.replace(/[\r\n]+/g, ' ');

export async function onRequestPost({ request, env }) {
  const no = (status) => Response.json({ ok: false }, { status });
  let d;
  try { d = await request.json(); } catch { return no(400); }
  // Honeypot: people never see the "website" field, bots fill it. Pretend it sent so they don't retry.
  if (clip(d.website, 200)) return Response.json({ ok: true });
  const name = oneLine(clip(d.name, 120)), email = clip(d.email, 200), phone = oneLine(clip(d.phone, 40));
  const type = TYPES[d.type] || 'Not picked', message = clip(d.message, 5000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, '').length < 7) return no(400);
  if (!env.EMAIL || !env.FROM_EMAIL || !env.TO_EMAIL) return no(500);

  try {
    await env.EMAIL.send({
      from: { email: env.FROM_EMAIL, name: 'Typsy Gypsy Website' },
      to: env.TO_EMAIL,
      replyTo: email,
      subject: `Booking request: ${type} from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\nEvent type: ${type}\n\n${message || '(no message)'}`,
    });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('booking email failed', e?.code || e?.name || 'unknown'); // code only, never the visitor's details
    return no(502);
  }
}
