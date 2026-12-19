#!/usr/bin/env node
// Harness blog image renderer. Zero dependencies, model-agnostic, no Figma.
// Usage: node scripts/render.mjs <spec.json> [--out <dir>] [--svg-only] [--only A,B]
// Reads a JSON spec (see references/spec.md), writes for every option:
//   <out>/option-<L>/social-card-1200x630.(svg|png)
//   <out>/option-<L>/blog-header-1200x400.(svg|png)
//   <out>/option-<L>/blog-thumbnail-1280x720.(svg|png)
// plus <out>/contact-sheet.html and a report on stdout (JSON) with warnings.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const U = 60, C = Math.sqrt(3) / 2;

// ---------- brand tokens ----------
const THEMES = {
  light:   { bg: '#D2F0FF', grid: '#54C8EF' },
  neutral: { bg: '#FAFAFA', grid: '#D5D5D5' },
  dark:    { bg: '#034C76', grid: '#1E6890' },
};
const PAL = t => t === 'dark'
  ? { top: '#D2F0FF', l: '#00ADE4', r: '#89D9F6', st: '#034C76', dot: '#FAFAFA', link: '#89D9F6', ink: '#FAFAFA' }
  : { top: '#FAFAFA', l: '#89D9F6', r: '#D2F0FF', st: '#00ADE4', dot: '#034C76', link: '#00ADE4', ink: '#034C76' };
const PINK = { top: '#FFCDD0', l: '#EF6B73', r: '#FFA9AE', st: '#F83D3E', dot: '#FA2425', link: '#F83D3E', ink: '#FA2425' };
const GREY = { top: '#F6F8FA', l: '#D5DBE2', r: '#ECF0F4', st: '#00ADE4', dot: '#034C76', link: '#00ADE4' };
const NAVY = '#034C76';

// ---------- frame layout (edit here if the brand templates change) ----------
const FRAMES = {
  soc: { file: 'social-card-1200x630',   w: 1200, h: 630, art: { w: 460, h: 390, cx: 955, cy: 320 }, title: true,  titleX: 48, titleTop: 52, tpl: 'grid-social-1200x630.svg', label: 'Social Card' },
  hdr: { file: 'blog-header-1200x400',   w: 1200, h: 400, art: { w: 640, h: 330, cx: 600, cy: 200 }, title: false, tpl: 'grid-header-1200x400.svg', label: 'Blog Header' },
  thu: { file: 'blog-thumbnail-1280x720', w: 1280, h: 720, art: { w: 680, h: 480, cx: 640, cy: 360 }, title: false, tpl: 'grid-thumbnail-1280x720.svg', label: 'Blog Thumbnail' },
};
const TITLE_FONT = `'STK Bureau Serif','Tiempos Headline',Georgia,'Times New Roman',serif`;

// ---------- iso helpers ----------
const P = (x, y, z = 0) => [(x - y) * C * U, ((x + y) / 2 - z) * U];
const f1 = n => (+n).toFixed(1);
const bbox = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let uid = 0;

// ---------- shape builders: each returns {svg, bb} in scene coordinates ----------
function box({ x, y, z = 0, w, d, h, pal, op = 1, dash = false, bands = 0, ghost = false }) {
  const pts = [], p = (a, b, c) => { const q = P(a, b, c); pts.push(q); return f1(q[0]) + ',' + f1(q[1]); };
  const T = [p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)].join(' ');
  const R = [p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)].join(' ');
  const L = [p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)].join(' ');
  const da = (dash || ghost) ? ' stroke-dasharray="5 4"' : '';
  const fo = ghost ? 0.35 : op;
  const face = (poly, fill) => `<polygon points="${poly}" fill="${ghost ? '#FFFFFF' : fill}" fill-opacity="${fo}" stroke="${pal.st}" stroke-width="1.4" stroke-linejoin="round"${da}/>`;
  let s = face(L, pal.l) + face(R, pal.r) + face(T, pal.top);
  for (let i = 1; i <= bands; i++) { // horizontal layer lines on the two side faces
    const zz = z + (h * i) / (bands + 1);
    const a = P(x, y + d, zz), b = P(x + w, y + d, zz), c = P(x + w, y, zz);
    s += `<polyline points="${f1(a[0])},${f1(a[1])} ${f1(b[0])},${f1(b[1])} ${f1(c[0])},${f1(c[1])}" fill="none" stroke="${pal.st}" stroke-width="1.2"/>`;
  }
  const dots = ghost ? '' : [[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y, z + h], [x + w, y + d, z]]
    .map(q => { const a = P(...q); return `<circle cx="${f1(a[0])}" cy="${f1(a[1])}" r="2.2" fill="${pal.dot}"/>`; }).join('');
  return { svg: s + dots, bb: bbox(pts) };
}

const CUBE_KINDS = (theme) => {
  const base = PAL(theme);
  return {
    'blue-solid': { pal: base },
    'white': { pal: { ...base, top: '#FFFFFF', l: '#FFFFFF', r: '#FAFAFA' } },
    'grey': { pal: GREY },
    'ghost': { pal: base, ghost: true },
    'glow': { pal: { ...base, top: '#FFFFFF', l: '#00ADE4', r: '#89D9F6' } },
    'red': { pal: PINK },
    'pink': { pal: PINK },
    'layers': { pal: base, bands: 2 },
    'layers-filled': { pal: { ...base, l: '#00ADE4', r: '#89D9F6' }, bands: 2 },
    'glass': { pal: base, op: 0.55 },
  };
};

function cyl({ x, y, z = 0, r, h, pal, ghost = false, bands = [] }) {
  const rx = r * C * U * Math.SQRT2, ry = r * U * Math.SQRT2 / 2;
  const [X, Yb] = P(x, y, z), Yt = P(x, y, z + h)[1], id = 'cg' + (uid++);
  const da = ghost ? ' stroke-dasharray="5 4"' : '', sw = `stroke="${pal.st}" stroke-width="1.4"`;
  let s = ghost ? '' : `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${pal.l}"/><stop offset=".5" stop-color="${pal.l}"/><stop offset=".5" stop-color="${pal.r}"/><stop offset="1" stop-color="${pal.r}"/></linearGradient></defs>`;
  s += `<path d="M${f1(X - rx)},${f1(Yt)} L${f1(X - rx)},${f1(Yb)} A${f1(rx)},${f1(ry)} 0 0 0 ${f1(X + rx)},${f1(Yb)} L${f1(X + rx)},${f1(Yt)} Z" ${ghost ? 'fill="#FFFFFF" fill-opacity=".35"' : `fill="url(#${id})"`} ${sw}${da} stroke-linejoin="round"/>`;
  for (const fr of bands) { const yy = Yb - (Yb - Yt) * fr; s += `<path d="M${f1(X - rx)},${f1(yy)} A${f1(rx)},${f1(ry)} 0 0 0 ${f1(X + rx)},${f1(yy)}" fill="none" ${sw}${da}/>`; }
  s += `<ellipse cx="${f1(X)}" cy="${f1(Yt)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${ghost ? '#FFFFFF' : pal.top}" ${ghost ? 'fill-opacity=".5"' : ''} ${sw}${da}/>`;
  return { svg: s, bb: [X - rx, Yt - ry, X + rx, Yb + ry] };
}

function link({ from, to, pal, red = false, curve = 0, dash = '6 5' }) {
  const col = red ? PINK.link : pal.link, a = P(...from), b = P(...to), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - curve];
  return { svg: `<path d="M${f1(a[0])},${f1(a[1])} Q${f1(c[0])},${f1(c[1])} ${f1(b[0])},${f1(b[1])}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="${dash}" stroke-linecap="round"/><circle cx="${f1(a[0])}" cy="${f1(a[1])}" r="3.2" fill="${col}"/><circle cx="${f1(b[0])}" cy="${f1(b[1])}" r="3.2" fill="${col}"/>`, bb: bbox([a, b, c]) };
}

// icons / symbols centred on the screen point of iso coords `at`; `size` = px diameter
function icon({ kind, at, size = 30, pal }) {
  const [cx, cy] = P(...at), r = size / 2, k = r / 15; // glyphs are designed on a 30px disc
  const g = (inner, extra = '') => ({ svg: `<g transform="translate(${f1(cx)},${f1(cy)}) scale(${k.toFixed(3)})"${extra}>${inner}</g>`, bb: [cx - r, cy - r, cx + r, cy + r] });
  const disc = (fill, stroke) => `<circle r="15" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
  switch (kind) {
    case 'check': return g(disc('#FAFAFA', pal.st) + `<path d="M-6,0 L-2,5 L7,-5" fill="none" stroke="${pal.st}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
    case 'x': return g(disc('#FAFAFA', pal.dot) + `<path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke="${pal.dot}" stroke-width="3" stroke-linecap="round"/>`);
    case 'warning': return g(`<path d="M0,-14 L15,12 L-15,12 Z" fill="#FFCDD0" stroke="${PINK.st}" stroke-width="1.8" stroke-linejoin="round"/><path d="M0,-5 L0,3" stroke="${PINK.dot}" stroke-width="3" stroke-linecap="round"/><circle cy="8" r="1.8" fill="${PINK.dot}"/>`);
    case 'cross': return g(`<path d="M-9,-9 L9,9 M9,-9 L-9,9" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/><path d="M-9,-9 L9,9 M9,-9 L-9,9" stroke="${pal.st}" stroke-width="2" stroke-linecap="round"/>`);
    case 'sparkle': return g(`<path d="M0,-15 C1,-5 5,-1 15,0 C5,1 1,5 0,15 C-1,5 -5,1 -15,0 C-5,-1 -1,-5 0,-15 Z" fill="#FFFFFF" stroke="${pal.st}" stroke-width="1.6" stroke-linejoin="round"/>`);
    case 'beacon': return g(`<circle r="5" fill="${pal.st}"/><circle r="10" fill="none" stroke="${pal.st}" stroke-width="1.5" opacity=".7"/><circle r="15" fill="none" stroke="${pal.st}" stroke-width="1.2" opacity=".4"/>`);
    case 'cursor': return g(`<path d="M-8,-12 L-8,10 L-2,5 L3,14 L7,12 L2,3 L10,3 Z" fill="#FFFFFF" stroke="${pal.st}" stroke-width="1.6" stroke-linejoin="round"/>`);
  }
  throw new Error('unknown icon kind ' + kind);
}

// shield standing with its base-centre at iso (x,y,z); w = px width. Use only when protection IS the idea.
function shield({ x, y, z = 0, w = 40, pal }) {
  const [bx, by] = P(x, y, z), h = w * 1.2, k = w / 40;
  const s = `<g transform="translate(${f1(bx)},${f1(by - h)}) scale(${k.toFixed(3)})"><path d="M0,0 C8,5 16,6 20,6 L20,26 C20,38 10,45 0,48 C-10,45 -20,38 -20,26 L-20,6 C-16,6 -8,5 0,0 Z" transform="translate(0,0)" fill="${pal.top}" stroke="${pal.st}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="0" cy="22" r="4.5" fill="${pal.st}"/><path d="M0,24 L0,33" stroke="${pal.st}" stroke-width="3.2" stroke-linecap="round"/></g>`;
  return { svg: s, bb: [bx - w / 2, by - h, bx + w / 2, by] };
}

// ---------- scene compilation ----------
function compile(items, theme, warnings) {
  const pal = PAL(theme), kinds = CUBE_KINDS(theme), out = [];
  const push = (key, o) => out.push({ key, ...o });
  for (const it of items) {
    const t = it.t;
    if (t === 'cube') {
      const k = kinds[it.kind || 'blue-solid']; if (!k) throw new Error(`unknown cube kind "${it.kind}"`);
      const s = it.s ?? 1, z = it.z ?? 0, h = it.h ?? s;
      push(it.x + it.y + s + z * 0.01 + (it.k || 0), box({ x: it.x, y: it.y, z, w: s, d: s, h, pal: k.pal, op: k.op ?? 1, bands: k.bands || 0, ghost: !!k.ghost }));
    } else if (t === 'slab') {
      const glass = it.glass !== false && (it.h ?? 0.14) <= 0.3;
      push(it.key ?? (glass ? -10 : it.x + it.y + it.w + (it.z ?? 0) * 0.01), box({ x: it.x, y: it.y, z: it.z ?? 0, w: it.w, d: it.d, h: it.h ?? 0.14, pal: it.red ? PINK : pal, op: glass ? 0.55 : 1 }));
    } else if (t === 'cyl') {
      push(it.key ?? it.x + it.y + it.r + (it.z ?? 0) * 0.01, cyl({ x: it.x, y: it.y, z: it.z ?? 0, r: it.r ?? 0.6, h: it.h ?? 0.9, pal: it.red ? PINK : pal, ghost: !!it.ghost, bands: it.bands || [] }));
    } else if (t === 'link') {
      push(it.key ?? -6, link({ from: it.from, to: it.to, pal, red: !!it.red, curve: it.curve || 0 }));
    } else if (t === 'icon') {
      push(it.key ?? 100, icon({ kind: it.kind, at: it.at, size: it.size || 30, pal }));
    } else if (t === 'shield') {
      push(it.key ?? it.x + it.y + 1.5, shield({ x: it.x, y: it.y, z: it.z ?? 0, w: it.w || 40, pal }));
    } else throw new Error(`unknown item type "${t}"`);
  }
  out.sort((a, b) => a.key - b.key);
  return out;
}

function fitScene(parts, art) {
  const bb = bbox(parts.map(p => [[p.bb[0], p.bb[1]], [p.bb[2], p.bb[3]]]).flat());
  const k = Math.min(art.w / (bb[2] - bb[0]), art.h / (bb[3] - bb[1]));
  const tx = art.cx - ((bb[0] + bb[2]) / 2) * k, ty = art.cy - ((bb[1] + bb[3]) / 2) * k;
  return { k, tx, ty, w: (bb[2] - bb[0]) * k, h: (bb[3] - bb[1]) * k };
}

// ---------- frame chrome (taken from the Figma templates, stored in assets/) ----------
const LOGO_POS = { x: 48, y: 541 }; // logo is 216x45, bottom-left of the social card
function inlineSvg(file, prefix, map = {}) { // returns inner markup of an exported SVG with unique ids and optional colour swaps
  let t = fs.readFileSync(file, 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  t = t.replace(/id="([^"]+)"/g, (_, i) => `id="${prefix}${i}"`).replace(/url\(#([^)]+)\)/g, (_, i) => `url(#${prefix}${i})`).replace(/href="#([^"]+)"/g, (_, i) => `href="#${prefix}${i}"`);
  for (const [from, to] of Object.entries(map)) t = t.split(from).join(to);
  return t;
}
function logoSvg() {
  const f = path.join(ROOT, 'assets', 'harness-logo.svg');
  if (!fs.existsSync(f)) return { svg: `<text x="${LOGO_POS.x}" y="${LOGO_POS.y + 32}" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="28" fill="${NAVY}">harness</text>`, placeholder: true };
  return { svg: `<g transform="translate(${LOGO_POS.x},${LOGO_POS.y})">${inlineSvg(f, 'logo_')}</g>`, placeholder: false };
}
function bgSvg(F, kind, T) { // template background + grid; swaps the light-blue look to the option theme on header/thumbnail
  const f = path.join(ROOT, 'assets', 'templates', F.tpl);
  if (!fs.existsSync(f)) return `<rect width="${F.w}" height="${F.h}" fill="${T.bg}"/>`;
  return `<g>${inlineSvg(f, 'bg_', kind === 'soc' ? {} : { '#D2F0FF': T.bg, '#54C8EF': T.grid })}</g>`;
}

function frameSvg(kind, option, spec, warnings) {
  const F = FRAMES[kind];
  const theme = kind === 'soc' ? 'light' : option.theme; // social card never uses the dark look
  const T = THEMES[theme];
  const parts = compile(option.scene, theme, warnings);
  if (!parts.length) throw new Error(`option ${option.label}: scene is empty`);
  const fit = fitScene(parts, F.art);
  const art = `<g transform="translate(${f1(fit.tx)},${f1(fit.ty)}) scale(${fit.k.toFixed(4)})">${parts.map(p => p.svg).join('')}</g>`;
  let title = '';
  if (F.title && spec.title) {
    const lines = spec.title.split('\n'), fs_ = 68, lh = fs_ * 1.18, y0 = F.titleTop + (lh - fs_) / 2 + fs_ * 0.86;
    lines.forEach(l => { if (l.length > 26) warnings.push(`title line "${l}" is ${l.length} chars (max ~24)`); });
    title = `<text font-family="${TITLE_FONT}" font-size="${fs_}" letter-spacing="${(-0.03 * fs_).toFixed(2)}" fill="#000000">${lines.map((l, i) => `<tspan x="${F.titleX}" y="${f1(y0 + i * lh)}">${esc(l)}</tspan>`).join('')}</text>`;
    // crude overlap guard: estimate title width (0.5em avg per char) vs. art left edge
    const tw = Math.max(...lines.map(l => l.length)) * fs_ * 0.5, artLeft = fit.tx + 0; // art bbox left in frame coords
    const artL = F.art.cx - fit.w / 2;
    if (F.titleX + tw > artL - 20) warnings.push(`social card: title (~${Math.round(tw)}px wide) may touch art (starts x=${Math.round(artL)}); shorten lines or shrink the scene`);
  }
  const logo = logoSvg();
  if (logo.placeholder && kind === 'soc') warnings.push('assets/harness-logo.svg missing: using a text placeholder. Drop the official logo file there.');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${F.w}" height="${F.h}" viewBox="0 0 ${F.w} ${F.h}">${bgSvg(F, kind, T)}${art}${title}${kind === 'soc' ? logo.svg : ''}</svg>`;
  return svg;
}

// ---------- rasterisers (first available wins) ----------
function which(cmd) { const r = spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; }
function chromePath() {
  const c = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    which('google-chrome'), which('chromium'), which('chromium-browser'), which('microsoft-edge'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
  return c.find(p => fs.existsSync(p));
}
async function makeRasterizer() {
  try { const { Resvg } = await import('@resvg/resvg-js'); return { name: 'resvg-js', run: (svg, png) => fs.writeFileSync(png, new Resvg(fs.readFileSync(svg, 'utf8'), { font: { loadSystemFonts: true } }).render().asPng()) }; } catch {}
  const rsvg = which('rsvg-convert');
  if (rsvg) return { name: 'rsvg-convert', run: (svg, png) => { const r = spawnSync(rsvg, ['-o', png, svg]); if (r.status) throw new Error(String(r.stderr)); } };
  const chrome = chromePath();
  if (chrome) return { name: 'chrome-headless', run: (svg, png, w, h) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hbip-')), html = path.join(tmp, 'p.html');
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><body style="margin:0;background:transparent"><img src="file://${path.resolve(svg)}" width="${w}" height="${h}" style="display:block">`);
    const r = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--window-size=${w},${h}`, `--user-data-dir=${path.join(tmp, 'u')}`, `--screenshot=${path.resolve(png)}`, 'file://' + html], { encoding: 'utf8', timeout: 60000 });
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!fs.existsSync(png)) throw new Error('chrome screenshot failed: ' + r.stderr);
  } };
  const magick = which('magick');
  if (magick) return { name: 'imagemagick', run: (svg, png) => { const r = spawnSync(magick, ['-background', 'none', svg, png]); if (r.status) throw new Error(String(r.stderr)); } };
  return null;
}

// ---------- main ----------
const args = process.argv.slice(2);
const VALUE_FLAGS = ['out', 'only'];
const positional = [];
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { if (VALUE_FLAGS.includes(args[i].slice(2))) i++; } else positional.push(args[i]); }
const specPath = positional[0];
if (!specPath) { console.error('usage: node render.mjs <spec.json> [--out dir] [--svg-only] [--only A,B]'); process.exit(2); }
const flag = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const outDir = path.resolve(flag('out') || spec.out || path.join(path.dirname(path.resolve(specPath)), 'out'));
const only = flag('only')?.split(',');
const report = { out: outDir, options: [], warnings: [], rasterizer: null };
const rast = args.includes('--svg-only') ? null : await makeRasterizer();
if (!args.includes('--svg-only') && !rast) report.warnings.push('No rasterizer found (install @resvg/resvg-js, rsvg-convert, Chrome/Edge or ImageMagick). SVGs were written; PNGs were not.');
report.rasterizer = rast?.name || null;

for (const opt of spec.options) {
  if (only && !only.includes(opt.label)) continue;
  if (!THEMES[opt.theme]) throw new Error(`option ${opt.label}: theme must be light|neutral|dark`);
  const dir = path.join(outDir, 'option-' + opt.label); fs.mkdirSync(dir, { recursive: true });
  const w = [], files = {};
  for (const kind of Object.keys(FRAMES)) {
    const F = FRAMES[kind], svgFile = path.join(dir, F.file + '.svg'), pngFile = path.join(dir, F.file + '.png');
    fs.writeFileSync(svgFile, frameSvg(kind, opt, spec, w));
    files[kind] = { svg: svgFile };
    if (rast) { rast.run(svgFile, pngFile, F.w, F.h); files[kind].png = pngFile; }
  }
  report.options.push({ label: opt.label, tier: opt.tier, theme: opt.theme, elements: opt.scene.filter(i => ['cube', 'cyl', 'slab', 'shield'].includes(i.t)).length, files });
  report.warnings.push(...[...new Set(w)].map(m => `option ${opt.label}: ${m}`));
}

// contact sheet for quick visual review (open in a browser or screenshot it)
const sheet = `<!doctype html><meta charset="utf-8"><title>${esc(spec.slug || 'blog images')}</title><body style="font:14px sans-serif;margin:16px;background:#eee">${report.options.map(o => `<h3>Option ${o.label}: ${o.tier || ''}, ${o.theme}</h3>` + Object.values(o.files).map(f => `<img src="${path.relative(outDir, f.png || f.svg)}" style="max-width:48%;margin:4px;border:1px solid #ccc">`).join('')).join('')}</body>`;
fs.writeFileSync(path.join(outDir, 'contact-sheet.html'), sheet);
console.log(JSON.stringify(report, null, 2));
