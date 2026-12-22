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
const merchLink = site => { const u = String(site.socials?.merch ?? '').trim(); return /^https:\/\/\S+$/i.test(u) ? u : ''; };
const ext = u => /^https:/i.test(u) ? ' target="_blank" rel="noopener"' : '';

// ---------- photos ----------
// each spot gets a size; "square" spots are auto-cropped to the most interesting part of the photo
const SPOTS = {
  hero:   { long: 1600 },
  header: { long: 1600, focusBox: [16, 9] },
  card:   { long: 1200, focusBox: [4, 3] },
  photo:  { long: 1272 },
  slide:  { long: 1272 },
  poster: { long: 960 },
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
      <div role="navigation" aria-label="Footer" data-r style="--d:.08s"><a href="#top">Home</a><a href="#events">Events</a><a href="#weddings">Weddings</a><a href="#private-events">Private events</a><a href="#festivals">Festivals</a><a href="#public-events">Public events</a><a href="#set-list">Set list</a>${merchLink(s) ? `<a href="${esc(merchLink(s))}" target="_blank" rel="noopener">Merch</a>` : ''}<a href="#contact">Contact</a></div>
      <div data-r style="--d:.16s"><img class="foot-logo" src="img/logo-240.webp" width="223" height="256" alt="Typsy Gypsy crystal ball logo" loading="lazy"><p class="who">${esc(s.booking.name)}</p><p>${esc(s.booking.title)}</p><a href="${tel(s.booking.phone)}">${esc(s.booking.phone)}</a><a href="mailto:${esc(s.booking.email)}">${esc(s.booking.email)}</a></div>
      <div data-r style="--d:.24s"><a href="${esc(s.socials.instagram)}">Instagram</a><a href="${esc(s.socials.facebook)}">Facebook</a></div>
    </div>
  </div>
  <div class="foot-base"><span>&copy; <span id="yr">${new Date().getFullYear()}</span> Typsy Gypsy</span><span class="credits"><span>Site by <a href="https://portfolio.eddtv.org" target="_blank" rel="noopener">Adam Edwards</a></span><span class="credit-sep" aria-hidden="true">&middot;</span><span>Made by <a class="ps" href="https://thepersimmon.studio" target="_blank" rel="noopener"><svg class="ps-mark" viewBox="0 0 888 865" aria-hidden="true" focusable="false"><path fill="#FF6F19" d="M194.646 94.0605C276.851 2.23481 429.028 -13.2303 543.923 9.03809C606.988 21.2625 676.203 46.5872 720.194 95.2109C727.69 103.492 734.73 112.392 740.688 121.828C745.929 130.138 750.173 141.797 757.368 148.403C765.676 156.029 776.912 161.605 785.917 168.7C804.66 183.474 819.85 200.96 833.075 220.696C914.072 341.559 901.875 542.088 811.176 654.657C797.885 671.153 782.412 685.171 764.155 696.12C755.637 701.226 742.935 704.806 735.992 711.419C727.065 719.92 722.172 736.076 714.862 746.597C697.045 772.225 673.354 794.202 647.006 811.062C603.093 839.174 554.515 856.617 502.577 862.538C455.634 867.888 410.483 861.478 364.736 851.249C288.068 834.116 207.251 804.919 157.068 741.032C147.222 729.064 138.469 716.548 131.285 702.816C126.969 694.56 123.981 683.777 117.844 676.795C110.39 668.306 97.267 662.074 88.3281 654.634C70.1558 639.496 54.7305 619.7 43.0625 599.272C-25.4429 479.322 -10.5047 306.196 75.71 198.136C91.5077 178.334 110.198 159.556 131.784 145.974C143.368 138.682 158.066 133.808 168.525 125.36C178.949 116.955 185.707 104.039 194.646 94.0605ZM664.921 169.927C622.888 145.206 575.555 171.466 536.283 189.462C512.861 200.189 491.927 211.27 475.33 231.608C468.479 239.999 463.723 251.701 455.94 258.875C453.446 261.173 449.691 262.535 446.31 262.522C433.278 262.491 419.373 233.242 411.229 223.706C404.695 216.063 396.944 209.155 388.592 203.551C372.483 192.723 353.423 188.094 335.167 182.281C295.692 169.706 232.181 149.271 204.946 195.147C193.719 214.055 196.885 237.314 192.415 258.267C176.927 330.852 187.064 378.192 259.226 410.005C265.836 412.918 278.71 416.894 281.825 423.929C282.642 425.771 283.155 427.684 282.927 429.71C282.667 432.021 281.161 434.858 279.35 436.378C274.411 440.538 266.457 443.09 260.556 446.028C251.792 450.398 244.218 455.672 236.873 462.131C208.442 487.124 172.12 559.817 172.563 597.867C173.026 638.121 203.408 670.358 243.877 671.96C259.726 672.587 274.176 668.337 289.335 664.487C364.257 645.472 382.867 655.775 428.908 585.323C432.239 580.226 436.931 574.71 443.605 574.97C452.338 575.305 458.081 587.514 461.152 594.41C479.174 634.834 506.535 662.538 551.848 668.401C565.861 670.212 580.044 669.116 593.969 670.946C609.995 673.061 625.225 678.127 641.574 678.33C679.263 678.799 704.136 650.43 704.288 613.608C704.351 597.696 698.525 582.815 696.366 567.162C693.643 547.4 692.599 528.416 685.64 509.426C665.396 454.197 607.134 443.362 600.884 428.14C600.802 427.355 600.725 426.57 600.731 425.778C600.826 413.722 633.184 405.812 642.568 400.348C650.604 395.668 657.424 389.862 663.338 382.7C691.82 348.196 709.987 241.626 692.193 200.372C686.475 187.113 677.326 177.221 664.921 169.927Z"/><path fill="#FF6F19" d="M472.558 390.065C490.767 405.727 490.525 429.864 476.859 448.4C469.711 458.107 455.302 462.288 443.759 461.564C369.868 456.908 413.472 346.648 472.558 390.065Z"/></svg>persimmon studio</a></span></span><span>${inline(s.footer.slogan)}</span></div>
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
// watch section: YouTube ids from any normal link; clips are copied as they are, so they must already be web-sized MP4s
const ytId = u => (String(u ?? '').trim().match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/) || [])[1] || '';
const MAX_ASSET = 25 * 1024 * 1024; // Cloudflare's per-file limit; one bigger file would fail the whole deploy
const wv = home.watch || {}, watch = { youtube: [], clips: [], press: [] };
for (const y of wv.youtube || []) { const id = ytId(y.link); if (id) watch.youtube.push({ id, title: String(y.title ?? '').trim(), length: String(y.length ?? '').trim() }); else if (y.link) console.warn(`watch: skipped a YouTube link that isn't a video address: ${y.link}`); }
await fs.mkdir(path.join(OUT, 'video'), { recursive: true });
for (const c of wv.clips || []) {
  if (!c.video) continue;
  const file = path.join(ROOT, String(c.video).replace(/^\/+/, ''));
  if (!/\.mp4$/i.test(file)) { console.warn(`watch: skipped ${c.video}, only MP4 plays everywhere`); continue; }
  const size = (await fs.stat(file).catch(() => null))?.size;
  if (!size) { console.warn(`watch: skipped ${c.video}, file not found`); continue; }
  if (size >= MAX_ASSET) { console.warn(`watch: skipped ${c.video}, ${(size / 1048576).toFixed(1)}MB is over the 25MB limit`); continue; }
  const name = path.basename(file).replace(/[^\w.-]+/g, '-');
  await fs.copyFile(file, path.join(OUT, 'video', name));
  const p = await photo(c.poster, 'poster');
  watch.clips.push({ src: `video/${name}`, poster: p ? p.src : '', label: String(c.description ?? '').trim() });
}
for (const r of wv.press || []) { const u = String(r.link ?? '').trim(); if (/^https:\/\/\S+$/i.test(u) && r.label) watch.press.push({ label: String(r.label).trim(), url: u }); }
const homeBlocks = (home.sections || []).length ? `<div class="page blocks">\n${await sections(home.sections)}\n</div>` : '';

// data dropped into the page script; < is escaped so text can't close the script tag
const jsArr = a => '[\n' + a.map(x => '  ' + JSON.stringify(x).replace(/</g, '\\u003c')).join(',\n') + '\n]';
const h = home.hero || {}, heroLink = safeLink(h.link), tagline = String(h.tagline ?? '').trim();
const heroText = (tagline ? `<p data-r style="--d:.7s">${esc(tagline)}</p>\n    ` : '')
  + (heroLink && String(h.button ?? '').trim() ? `<a class="btn" href="${esc(heroLink)}"${ext(heroLink)} data-r style="--d:.85s">${esc(String(h.button).trim())}</a>` : '');
const merch = merchLink(site);
const vars = { merch_nav: merch ? `<a href="${esc(merch)}" target="_blank" rel="noopener">merch</a>` : '', hero_text: heroText, description: esc(tagline || 'Typsy Gypsy, a live cover band.'), 'hero.src': hero?.src || '', 'hero.alt': esc(site.hero_still?.alt),
  instagram: esc(site.socials.instagram), facebook: esc(site.socials.facebook), band_title: esc(home.band_title), watch_title: esc(wv.title || 'WATCH'), email: esc(site.booking.email) };
html = html
  .replace(/<!--@view:([\w-]+)-->/g, (_, v) => views[v])
  .replace('<!--@footer-->', footer(site))
  .replace('<!--@home-sections-->', homeBlocks)
  .replace('/*@MEMBERS*/', () => jsArr(members))
  .replace('/*@SLIDES*/', () => jsArr(slides))
  .replace('/*@WATCH*/', () => JSON.stringify(watch).replace(/</g, '\\u003c'))
  .replace(/\{\{([\w.]+)\}\}/g, (_, k) => vars[k] ?? '');
if (/<!--@|\{\{/.test(html)) throw new Error('unfilled placeholder in template');
await fs.writeFile(path.join(OUT, 'index.html'), html);
console.log(`built dist/ with ${done.size} photos`);
