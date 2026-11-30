// Fallback photography for prospects whose own site has few or small photos. Real media always comes first;
// these fill only the gaps. Files live in /stock (about 150 KB each, progressive JPEG), photos from Pexels (see stock/LICENSE.txt).
const COUNT = { dentists: 10, doctors: 8, electronics: 15, recycling: 8, process: 7, chemicals: 6 };
const POOLS = { 'realestate-res': 12, 'realestate-com': 9, 'realestate-land': 4 };
// process-6 (refinery) and process-7 (welding) suit chemicals and metal work, not recycling lines
const PROC = { recycling: [3, 4, 5, 1, 2], chemicals: [1, 2, 3, 4, 5, 6, 7] };
const REAL = { residential: ['res'], luxury: ['res'], commercial: ['com'], plots: ['land', 'res'], mixed: ['res', 'com'] };
// which pools an industry draws from, first pool first (the first photos, used for heroes, come from it)
const MULTI = (industry, segment) => {
  if (industry === 'recycling') return segment === 'machinery' ? ['process', 'recycling'] : ['recycling', 'process'];
  if (industry === 'chemicals') return segment === 'distributor' ? ['chemicals'] : ['chemicals', 'process'];
  return [industry];
};
export const stockIndustries = [...Object.keys(COUNT).filter(k => k !== 'process'), 'realestate'];


/* Textiles and general businesses have no photo pool. Instead of a wrong photo, they get drawn swatches: weave, twill, stripe, check, dot, herringbone, knit, denim.
   They are patterns, not pictures of the client, and are captioned as illustrative like every stock image. */
const PAL = [['#2f3f6e', '#e7e9f2'], ['#b98b5e', '#f4ead9'], ['#5d6b3a', '#eef0e2'], ['#a2452d', '#f6e4dc'], ['#33373d', '#e9eaec'], ['#1f6f73', '#e0f0ef'], ['#7a2f4a', '#f3e3ea'], ['#1b2a4a', '#dbe4f4']];
const svgOf = (w, h, bg, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg>`;
function swatch(kind, i, w = 1600, h = 1000) {
  const [c, bg] = PAL[i % PAL.length];
  // every pattern is one small tile repeated by an SVG pattern, so a swatch stays under 1 KB
  const tile = (tw, th, inner, rot = 0) => `<defs><pattern id="p" width="${tw}" height="${th}" patternUnits="userSpaceOnUse"${rot ? ` patternTransform="rotate(${rot})"` : ''}>${inner}</pattern></defs><rect width="${w}" height="${h}" fill="url(#p)"/>`;
  const pat = [
    () => tile(14, 14, `<rect width="6" height="14" fill="${c}" opacity=".55"/><rect width="14" height="6" fill="${c}" opacity=".55"/>`),
    () => tile(18, 18, `<rect width="7" height="18" fill="${c}" opacity=".5"/>`, 45),
    () => tile(60, 60, `<rect width="26" height="60" fill="${c}" opacity=".7"/>`),
    () => tile(80, 80, `<rect width="40" height="80" fill="${c}" opacity=".35"/><rect width="80" height="40" fill="${c}" opacity=".35"/>`),
    () => tile(50, 50, `<circle cx="12" cy="12" r="9" fill="${c}" opacity=".6"/><circle cx="37" cy="37" r="9" fill="${c}" opacity=".6"/>`),
    () => tile(40, 40, `<path d="M0 24L20 0L40 24" stroke="${c}" stroke-width="6" fill="none" opacity=".6"/>`),
    () => tile(20, 22, `<path d="M0 2l6 14 6-14M10 13l6 8 4-8" stroke="${c}" stroke-width="3" fill="none" opacity=".6"/>`),
    () => tile(8, 8, `<rect width="3" height="8" fill="${c}" opacity=".45"/><rect x="5" width="1" height="8" fill="#fff" opacity=".18"/>`, 45)
  ];
  const abs = [
    () => tile(160, 60, `<path d="M0 30Q40 0 80 30T160 30" stroke="${c}" stroke-width="5" fill="none" opacity=".5"/>`),
    () => `<g fill="none" stroke="${c}" stroke-width="4">${[1, 2, 3, 4, 5, 6, 7, 8].map(k => `<circle cx="${w * 0.7}" cy="${h * 0.5}" r="${k * 70}" opacity="${0.6 - k * 0.05}"/>`).join('')}</g>`,
    () => tile(160, 160, `<rect x="8" y="8" width="144" height="144" rx="14" fill="${c}" opacity=".22"/>`),
    () => tile(120, 120, `<path d="M0 120L120 0L180 0L60 120Z" fill="${c}" opacity=".3"/>`),
    () => tile(70, 70, `<circle cx="35" cy="35" r="9" fill="${c}" opacity=".5"/>`),
    () => `<g fill="none" stroke="${c}" stroke-width="6">${[1, 2, 3, 4, 5, 6].map(k => `<path d="M0 ${h} A${k * 160} ${k * 160} 0 0 1 ${k * 160} ${h - k * 160}" opacity="${0.7 - k * 0.08}"/>`).join('')}</g>`
  ];
  const list = kind === 'textiles' ? pat : abs; return svgOf(w, h, bg, list[i % list.length]());
}
const dataUri = svg => 'data:image/svg+xml;utf8,' + encodeURIComponent(svg).replace(/'/g, '%27');

function hash(str) { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function shuffled(arr, seed) { const a = arr.slice(); let s = hash(seed) || 1; for (let i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** A deterministic, site specific order of stock photos so two prospects in one industry do not look identical. */
export function stockPhotos(industry, seed = '', base = '/stock/', segment = '') {
  if (industry === 'textiles' || industry === 'general') { const k = hash(seed) % 8; return Array.from({ length: 8 }, (_, i) => ({ src: dataUri(swatch(industry, k + i)), small: dataUri(swatch(industry, k + i, 480, 360)), isStock: true })); }
  const b = /\/$/.test(base) ? base : base + '/';
  let entries = [];
  if (industry === 'realestate') {
    const names = []; for (const g of REAL[segment] || ['res', 'com']) for (let k = 1; k <= POOLS['realestate-' + g]; k++) names.push(`realestate-${g}-${k}`);
    entries = shuffled(names, industry + segment + seed);
  } else {
    for (const pool of MULTI(industry, segment)) { if (!COUNT[pool]) continue; const idx = pool === 'process' && PROC[industry] ? PROC[industry] : Array.from({ length: COUNT[pool] }, (_, i) => i + 1); entries.push(...shuffled(idx.map(i => `${pool}-${i}`), pool + seed)); }
  }
  return entries.map(e => ({ src: `${b}${e}-l.jpg`, small: `${b}${e}-s.jpg`, isStock: true }));
}
/** Is a scraped image big enough to be shown full width? Unknown size is trusted, known small sizes are not. */
export const goodPhoto = i => !!i && !!i.src && (i.own || /^data:image\//i.test(i.src) || (!(i.w && i.w < 640) && !/logo|icon|avatar|favicon|badge|flag|sprite/i.test(i.src + ' ' + (i.alt || ''))));
