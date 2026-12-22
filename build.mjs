// Builds the Typsy Gypsy site: content/*.yml + src/template.html -> dist/
// Photos from media/ are resized (and cropped where a spot needs a fixed shape) on every build,
// so a full-size phone photo uploaded through Pages CMS still ships small.
import fs from 'node:fs/promises';
import path from 'node:path';
import yaml from 'js-yaml';
import sharp from 'sharp';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const read = async f => yaml.load(await fs.readFile(path.join(ROOT, f), 'utf8')) || {};

// ---------- text helpers ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// plain text with [words](link) links; a single line break becomes <br>
const inline = s => esc(String(s ?? '').trim())
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => safeLink(u) ? `<a href="${u}"${ext(u)}>${t}</a>` : t)
  .replace(/\n/g, '<br>');
// blank lines split paragraphs
const paras = s => String(s ?? '').trim().split(/\n\s*\n/).filter(Boolean);
const tel = s => 'tel:' + String(s).replace(/[^\d+]/g, '');
// links from the CMS: site sections (#contact), site paths (/x), https, mailto and tel only; anything else is dropped
const safeLink = u => { u = String(u ?? '').trim(); return /^(#[\w-]*|\/(?!\/)\S*|https:\/\/\S+|mailto:\S+|tel:[\d+()\s.-]+)$/i.test(u) ? u : ''; };
const ext = u => /^https:/i.test(u) ? ' target="_blank" rel="noopener"' : '';

// ---------- photos ----------
// each spot gets a size; "square" spots are auto-cropped to the most interesting part of the photo
const SPOTS = {
  hero:   { long: 1600 },
  header: { long: 1600, focusBox: [16, 9] },
  card:   { long: 1200, focusBox: [4, 3] },
  photo:  { long: 1272 },
  slide:  { long: 1272 },
  member: { square: 640 },
};
const done = new Map();
async function photo(src, spot) {
  if (!src) return null;
  const key = src + '|' + spot;
  if (done.has(key)) return done.get(key);
  const file = path.join(ROOT, src.replace(/^\/+/, ''));
  const s = SPOTS[spot], base = path.basename(src).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-');
  const name = `${base}-${spot}.jpg`, out = path.join(OUT, 'img', name);
  const img = sharp(file, { failOn: 'none' }).rotate();            // honour phone orientation
  const meta = await sharp(file).metadata();
  const turned = (meta.orientation || 1) >= 5;
  const W = turned ? meta.height : meta.width, H = turned ? meta.width : meta.height;
  let info;
  if (s.square) {
    const small = W === H && W <= s.square && meta.format === 'jpeg';
    if (small) { await fs.copyFile(file, out); info = { width: W, height: H }; }
    else info = (await img.resize(s.square, s.square, { fit: 'cover', position: sharp.strategy.attention })
      .jpeg({ quality: 80, mozjpeg: true }).toFile(out));
  } else {
    const small = Math.max(W, H) <= s.long && meta.format === 'jpeg' && (meta.orientation || 1) === 1;
    if (small) { await fs.copyFile(file, out); info = { width: W, height: H }; }
    else info = await img.resize(s.long, s.long, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 78, mozjpeg: true }).toFile(out);
  }
  const r = { src: 'img/' + name, w: info.width, h: info.height, auto: null };
  if (s.focusBox) {                                                   // best focus for wide crops, used when focus is "auto"
    const [bw, bh] = s.focusBox, k = 400;
    const a = await sharp(file).rotate().resize(k, Math.round(k * bh / bw), { fit: 'cover', position: sharp.strategy.attention })
      .toBuffer({ resolveWithObject: true });
    const sw = Math.max(k, Math.round(W * (k * bh / bw) / H)), sh = Math.round(sw * H / W);
    const px = Math.round(Math.min(95, Math.max(5, a.info.attentionX / sw * 100)));
    const py = Math.round(Math.min(95, Math.max(5, a.info.attentionY / sh * 100)));
    r.auto = `${px}% ${py}%`;
  }
  done.set(key, r);
  return r;
}
const FOCUS = { center: '', top: '50% 0%', bottom: '50% 100%', left: '0% 50%', right: '100% 50%' };
const focusStyle = (p, focus) => {
  const f = !focus || focus === 'auto' ? p.auto : (FOCUS[focus] ?? focus);
  return f ? ` style="object-position:${esc(f)}"` : '';
};

// ---------- blocks ----------
const ORDER_D = i => `--d:${(i * .08).toFixed(2)}s`;
const pkgName = p => p.name ? p.name + (p.length ? ` (${p.length})` : '') : (p.length || '');
const BLOCKS = {
  async packages(b, page) {
    const cards = (b.packages || []).map((p, i) => {
      let top;
      if (p.name && p.length) top = `<h3>${inline(p.name)}</h3><p class="price">${inline(p.length)}</p><p class="hrs">${inline(p.price)}</p>`;
      else if (p.length) top = `<h3 class="big">${inline(p.length)}</h3><p class="hrs">${inline(p.price)}</p>`;
      else top = `<h3>${inline(p.name)}</h3><p class="price q">${inline(p.price)}</p>`;
      return `    <a href="#contact" data-type="${esc(page.booking_type || 'other')}" data-pkg="${esc(pkgName(p))}"${p.highlight ? ' class="hot"' : ''} data-r style="${ORDER_D(i)}">${top}<p>${inline(p.description)}</p></a>`;
    });
    return title(b) + `  <div class="pk">\n${cards.join('\n')}\n  </div>`;
  },
  async tiles(b) {
    const t = (b.tiles || []).map(x => `    <div${x.wide ? ' class="wide2"' : ''} data-r><h3>${inline(x.name)}</h3>${x.price ? `<p class="price">${inline(x.price)}</p>` : ''}${paras(x.text).map(p => `<p>${inline(p)}</p>`).join('')}</div>`);
    return title(b) + `  <div class="addons">\n${t.join('\n')}\n  </div>`;
  },
  async photo_row(b) {
    const imgs = [];
    for (const x of b.photos || []) { const p = await photo(x.photo, 'photo'); if (p) imgs.push(`<img src="${p.src}" alt="${esc(x.alt)}" loading="lazy">`); }
    return title(b) + `  <div class="pics${b.shape === 'landscape' ? ' wide' : ''}" data-r>${imgs.join('')}</div>`;
  },
  async list(b) {
    return title(b) + `  <ul class="incl">\n${(b.items || []).map(x => `    <li data-r>${inline(x)}</li>`).join('\n')}\n  </ul>`;
  },
  async faq(b) {
    return title(b) + (b.note ? `  <p class="note" data-r>${inline(b.note)}</p>\n` : '') +
      `  <div class="faq">\n${(b.questions || []).map(q => `    <details data-r><summary>${inline(q.question)}</summary><p>${inline(q.answer)}</p></details>`).join('\n')}\n  </div>`;
  },
  async text(b) {
    return title(b) + `  <div class="intro tblock">\n${paras(b.text).map(p => `    <p data-r>${inline(p)}</p>`).join('\n')}\n  </div>`;
  },
  async photo_text(b) {
    const p = await photo(b.photo, 'photo');
    return `  <div class="ptext${b.side === 'right' ? ' flip' : ''}" data-r>${p ? `<img src="${p.src}" alt="${esc(b.alt)}" loading="lazy">` : ''}<div>${b.title ? `<h2 class="spray">${inline(b.title)}</h2>` : ''}${paras(b.text).map(x => `<p>${inline(x)}</p>`).join('')}</div></div>`;
  },
  async button_banner(b, page) {
    const link = b.link || '#contact';
    const type = link === '#contact' && page.booking_type ? ` data-type="${esc(page.booking_type)}"` : '';
    return `  <div class="cta" data-r><div><h2 class="spray">${inline(b.title)}</h2>${b.line ? `<p>${inline(b.line)}</p>` : ''}${b.small_print ? `<p class="fine">${inline(b.small_print)}</p>` : ''}</div><a class="btn" href="${esc(link)}"${type}>${esc(b.button || 'BOOK US')}</a></div>`;
  },
};
const title = b => b.title ? `  <h2 class="spray" data-r>${inline(b.title)}</h2>\n` : '';
async function sections(list, page = {}) {
  const out = [];
  for (const b of list || []) { const f = BLOCKS[b.type]; if (f) out.push(await f(b, page)); else console.warn('unknown block', b.type); }
  return out.join('\n');
}

// ---------- pages ----------
async function eventPage(id, p) {
  const hd = await photo(p.header?.photo, 'header');
  return `<div id="v-${id}" class="view" hidden>
<header class="phead">${hd ? `<img src="${hd.src}" alt="${esc(p.header.alt)}"${focusStyle(hd, p.header.focus)}>` : ''}<h1 class="spray">${inline(p.title)}</h1></header>
<main class="page under">
  <div class="split">
  <p class="display" data-r>${inline(p.intro?.big_line)}</p>
  <div class="intro">
${paras(p.intro?.text).map(x => `    <p data-r>${inline(x)}</p>`).join('\n')}
  </div>
  </div>
${await sections(p.sections, p)}
</main>
</div>`;
}
async function eventsPage(e) {
  const cards = [];
  for (const c of e.cards || []) {
    const p = await photo(c.photo, 'card');
    cards.push(`    <a href="#${esc(c.page)}" data-r>${p ? `<img src="${p.src}"${focusStyle(p, c.focus)} alt="" loading="lazy">` : ''}<h2 class="spray">${inline(c.title)}</h2><p>${inline(c.line)}</p></a>`);
  }
  return `<div id="v-events" class="view" hidden>
<main class="page">
  <h1 class="spray" data-r>${inline(e.title)}</h1>
  <div class="evlinks">
${cards.join('\n')}
  </div>
</main>
</div>`;
}
const contactPage = (c, s) => `<div id="v-contact" class="view" hidden>
<main class="page">
  <h1 class="spray" data-r>${inline(c.title)}</h1>
  <div class="contact">
    <aside data-r>
      <h2 class="hsub">${inline(c.info_heading)}</h2>
      <p>${esc(s.booking.name)}, ${esc(s.booking.title)} - <a href="${tel(s.booking.phone)}">${esc(s.booking.phone)}</a></p>
      <p><a href="mailto:${esc(s.booking.email)}">${esc(s.booking.email)}</a></p>
    </aside>
    <div>
    <h2 class="hsub" data-r>${inline(c.form_heading)}</h2>
    <form id="bookForm" novalidate data-r>
      <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      <label>Name<input id="f-name" name="name" required autocomplete="name"></label>
      <label>Email<input id="f-email" name="email" type="email" required autocomplete="email"></label>
      <label class="wide">Phone<input id="f-phone" name="phone" type="tel" required autocomplete="tel"></label>
      <fieldset class="wide"><legend>I'm interested in</legend>
        <div class="chips">
          <label><input type="radio" id="t-wedding" name="type" value="wedding"><span>Wedding</span></label>
          <label><input type="radio" id="t-private" name="type" value="private"><span>Private event</span></label>
          <label><input type="radio" id="t-festival" name="type" value="festival"><span>Festival</span></label>
          <label><input type="radio" id="t-public" name="type" value="public"><span>Public event</span></label>
          <label><input type="radio" id="t-other" name="type" value="other"><span>Other</span></label>
        </div>
      </fieldset>
      <label class="wide">Other notes<textarea id="f-msg" name="message" rows="5"></textarea></label>
      <p class="err wide" id="formErr" role="alert" hidden></p>
      <button class="btn wide" type="submit">Send</button>
    </form>
    <div class="sent" id="sent" hidden role="status">
      <h2 class="spray">Thanks, <span id="sentName"></span></h2>
      <p id="sentMsg"></p>
      <button class="btn" type="button" id="again">Send another</button>
    </div>
    </div>
  </div>
</main>
</div>`;
const footer = s => `<footer class="foot" id="foot">
  <div class="foot-top">
    <div class="foot-cta" data-r>
      <p>${inline(s.footer.line)}</p>
      <a class="btn" href="#contact">BOOK US</a>
    </div>
    <div class="foot-cols">
      <div role="navigation" aria-label="Footer" data-r style="--d:.08s"><a href="#top">Home</a><a href="#events">Events</a><a href="#weddings">Weddings</a><a href="#private-events">Private events</a><a href="#festivals">Festivals</a><a href="#public-events">Public events</a><a href="#set-list">Set list</a><a href="#contact">Contact</a></div>
      <div data-r style="--d:.16s"><img class="foot-logo" src="img/logo-240.webp" width="223" height="256" alt="Typsy Gypsy crystal ball logo" loading="lazy"><p class="who">${esc(s.booking.name)}</p><p>${esc(s.booking.title)}</p><a href="${tel(s.booking.phone)}">${esc(s.booking.phone)}</a><a href="mailto:${esc(s.booking.email)}">${esc(s.booking.email)}</a></div>
      <div data-r style="--d:.24s"><a href="${esc(s.socials.instagram)}">Instagram</a><a href="${esc(s.socials.facebook)}">Facebook</a></div>
    </div>
  </div>
  <div class="foot-base"><span>&copy; <span id="yr">${new Date().getFullYear()}</span> Typsy Gypsy</span><span>Site by <a href="https://portfolio.eddtv.org" target="_blank" rel="noopener">Adam Edwards</a></span><span>${inline(s.footer.slogan)}</span></div>
  <div class="foot-word spray" id="footWord" aria-hidden="true">TYPSY GYPSY</div>
</footer>`;

// ---------- build ----------
await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, 'img'), { recursive: true });
await fs.cp(path.join(ROOT, 'static'), OUT, { recursive: true });

const site = await read('content/site.yml'), home = await read('content/home.yml');
const events = await read('content/events.yml'), contact = await read('content/contact.yml');
const PAGES = ['weddings', 'private-events', 'festivals', 'public-events'];

let html = await fs.readFile(path.join(ROOT, 'src/template.html'), 'utf8');
const hero = await photo(site.hero_still?.photo, 'hero');
const members = [];
for (const m of home.members || []) {
  const p = await photo(m.photo, 'member');
  members.push([p ? p.src : '', m.name, inline(m.role), [0, 0, 100]]);
}
const slides = [];
for (const s of home.photos || []) { const p = await photo(s.photo, 'slide'); if (p) slides.push([p.src, p.w, p.h, s.alt || '']); }

const views = { events: await eventsPage(events), contact: contactPage(contact, site) };
for (const id of PAGES) views[id] = await eventPage(id, await read(`content/pages/${id}.yml`));
const homeBlocks = (home.sections || []).length ? `<div class="page blocks">\n${await sections(home.sections)}\n</div>` : '';

// data dropped into the page script; < is escaped so text can't close the script tag
const jsArr = a => '[\n' + a.map(x => '  ' + JSON.stringify(x).replace(/</g, '\\u003c')).join(',\n') + '\n]';
const h = home.hero || {}, heroLink = safeLink(h.link), tagline = String(h.tagline ?? '').trim();
const heroText = (tagline ? `<p data-r style="--d:.7s">${esc(tagline)}</p>\n    ` : '')
  + (heroLink && String(h.button ?? '').trim() ? `<a class="btn" href="${esc(heroLink)}"${ext(heroLink)} data-r style="--d:.85s">${esc(String(h.button).trim())}</a>` : '');
const vars = { hero_text: heroText, description: esc(tagline || 'Typsy Gypsy, a live cover band.'), 'hero.src': hero?.src || '', 'hero.alt': esc(site.hero_still?.alt),
  instagram: esc(site.socials.instagram), facebook: esc(site.socials.facebook), band_title: esc(home.band_title), email: esc(site.booking.email) };
html = html
  .replace(/<!--@view:([\w-]+)-->/g, (_, v) => views[v])
  .replace('<!--@footer-->', footer(site))
  .replace('<!--@home-sections-->', homeBlocks)
  .replace('/*@MEMBERS*/', () => jsArr(members))
  .replace('/*@SLIDES*/', () => jsArr(slides))
  .replace(/\{\{([\w.]+)\}\}/g, (_, k) => vars[k] ?? '');
if (/<!--@|\{\{/.test(html)) throw new Error('unfilled placeholder in template');
await fs.writeFile(path.join(OUT, 'index.html'), html);
console.log(`built dist/ with ${done.size} photos`);
