// Lead research. Given only a name (and maybe a city or notes), find the business online, read what it publishes about itself, and let
// an AI model organise it. Order of trust: the facts a page printed come first; the AI only organises and words them.
// The AI may suggest an industry, an audience, selling points and short wording. Every suggestion is checked against the facts:
// no numbers, names, certifications, prices or ratings that are not already in the profile are allowed through.
import * as cheerio from 'cheerio';
import { fetchText } from './fetcher.js';
import { applyExtras, sourceKind } from './thirdparty.js';
import { INDUSTRIES } from './industry.js';

const DIRECTORY = /(practo|lybrate|justdial|sulekha|indiamart|tradeindia|exportersindia|99acres|magicbricks|housing\.com|1mg|google\.[a-z.]+\/maps|g\.page)/i;
const SOCIAL = /(facebook|instagram|linkedin|twitter|x\.com|youtube)\./i;
const NOISE = /(wikipedia|pinterest|quora|reddit|medium\.com|glassdoor|naukri|indeed|zaubacorp|tofler|cleartax|duckduckgo|bing\.com|google\.com\/search|amazon\.|flipkart\.|youtube\.com)/i;
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const tokens = s => clean(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => w.length > 2 && !/^(the|and|pvt|ltd|llp|inc|llc|private|limited|company|co|group|india|clinic|dental|hospital)$/.test(w));

export function parseDuckDuckGo(html) {
  const $ = cheerio.load(html); const out = [];
  $('a.result__a').each((_, a) => {
    let href = $(a).attr('href') || ''; const m = href.match(/[?&]uddg=([^&]+)/); if (m) { try { href = decodeURIComponent(m[1]); } catch { /* keep */ } }
    if (/^https?:\/\//.test(href)) out.push({ url: href, title: clean($(a).text()), snippet: clean($(a).closest('.result').find('.result__snippet').text()) });
  });
  return out;
}
export function parseBing(html) {
  const $ = cheerio.load(html); const out = [];
  $('li.b_algo').each((_, li) => { const a = $(li).find('h2 a').first(); const href = a.attr('href') || ''; if (/^https?:\/\//.test(href)) out.push({ url: href, title: clean(a.text()), snippet: clean($(li).find('.b_caption p').first().text()) }); });
  return out;
}

/** One web search. DuckDuckGo first, Bing as a second try. Returns [] instead of throwing: research is a bonus, never a blocker. */
export async function searchWeb(query, { fetcher = fetchText } = {}) {
  const tries = [[`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, parseDuckDuckGo], [`https://www.bing.com/search?q=${encodeURIComponent(query)}`, parseBing]];
  for (const [u, parse] of tries) { try { const r = await fetcher(u, { timeout: 8000 }); const hits = parse(r.text); if (hits.length) return hits; } catch { /* try the next engine */ } }
  return [];
}

const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** Sort search hits into the business's own website, directory listings and social pages. */
export function classifyHits(hits, name) {
  const want = tokens(name); const site = []; const dir = []; const social = {}; const seen = new Set();
  for (const h of hits) {
    const hh = host(h.url); if (!hh || seen.has(hh + new URL(h.url).pathname)) continue; seen.add(hh + new URL(h.url).pathname);
    if (SOCIAL.test(h.url)) { const k = (h.url.match(/(facebook|instagram|linkedin|twitter|youtube)\./i) || [])[1]; if (k && !social[k.toLowerCase()]) social[k.toLowerCase()] = h.url; continue; }
    if (DIRECTORY.test(h.url)) { if (want.some(w => (h.title + ' ' + h.url).toLowerCase().includes(w))) dir.push(h); continue; }
    if (NOISE.test(h.url)) continue;
    const score = want.filter(w => hh.replace(/[^a-z0-9]/g, '').includes(w) || h.title.toLowerCase().includes(w)).length;
    if (score >= Math.min(2, Math.max(1, want.length))) site.push({ ...h, score });
  }
  site.sort((a, b) => b.score - a.score);
  return { site: site.slice(0, 1), dir: dir.slice(0, 2), social };
}

/** Find sources for a lead. Returns { sources:[urls], social:{}, snippets:[], queries:[] }. */
export async function discover({ name, city = '', hint = '', url = '' }, { fetcher = fetchText, search = searchWeb } = {}) {
  const n = clean(name); if (!n || n.length < 3) return { sources: [], social: {}, snippets: [], queries: [] };
  const queries = [`${n} ${city} ${hint}`.replace(/\s+/g, ' ').trim()]; if (!url) queries.push(`${n} ${city} official website`.replace(/\s+/g, ' ').trim());
  const all = []; for (const q of queries.slice(0, 2)) all.push(...await search(q, { fetcher }));
  const c = classifyHits(all, n); const have = url ? host(/^https?:/.test(url) ? url : 'https://' + url) : '';
  const sources = [...(url ? [] : c.site.map(x => x.url)), ...c.dir.map(x => x.url)].filter(u => host(u) !== have).slice(0, 3);
  const snippets = all.filter(h => tokens(n).some(w => (h.title + h.snippet).toLowerCase().includes(w))).map(h => clean(h.snippet)).filter(s => s.length > 40).slice(0, 4);
  return { sources, social: c.social, snippets, queries };
}

/* ---------------- AI organising, with checks ---------------- */
const IDS = INDUSTRIES.map(i => i.id);
export function factsFor(p) {
  const f = { name: p.name, website: p.url || '', description: clean(p.description).slice(0, 500), about: clean(p.about).slice(0, 500), headings: (p.headings || []).slice(0, 8), products: (p.products || []).slice(0, 14).map(x => x.name), categories: (p.categories || []).slice(0, 8), certifications: p.certifications || [], industriesServed: p.industries || [], address: (p.contacts && p.contacts.address) || '', hasPhone: !!(p.contacts && p.contacts.phones.length), reviews: ((p.sections || []).find(s => s.kind === 'quotes') || { quotes: [] }).quotes.slice(0, 3).map(q => q.text), searchSnippets: (p.research && p.research.snippets) || [], currentGuess: p.industry || '' };
  if (p.clinic) f.clinic = { doctors: (p.clinic.doctors || []).map(d => d.name), services: (p.clinic.services || []).map(s => s.name).slice(0, 10), rating: p.clinic.rating || null };
  if (p.estate) f.estate = { projects: (p.estate.projects || []).map(x => x.name).slice(0, 10), locations: p.estate.locations || [] };
  return f;
}
export const AI_SYSTEM = `You help a web design agency prepare a website concept for a prospect. You are given FACTS gathered from the prospect's own pages and listings. Reply with ONE JSON object and nothing else.
Rules: use only the facts. Never invent numbers, years, prices, ratings, awards, certifications, client names, doctor names or reviews. Plain, warm, concise wording. No dashes anywhere (use commas or full stops). No marketing superlatives like best, leading, number one.
Keys: "industry" (one of ${IDS.join(', ')}), "kind" (a short phrase for the type of business), "audience" (array of up to 3 short phrases), "selling_points" (array of up to 4 short phrases, each supported by a fact), "headline" (max 8 words), "about" (max 220 characters), "tagline" (max 70 characters), "descriptions" (object mapping a product or service name from the facts to one sentence of at most 110 characters; only for names given), "tone" (one word).`;

const BANNED = /\b(best|leading|number one|no\.? ?1|award|world.?class|guarantee[d]?|cheapest|trusted by)\b/i;
/** Keep only what is supported. Returns { ai, dropped } */
export function checkAi(raw, p) {
  const facts = JSON.stringify(factsFor(p)).toLowerCase(); const ok = (s, max) => {
    s = clean(s).replace(/\s*[–—]\s*/g, ', ').replace(/\s+-\s+/g, ', ');
    if (!s || s.length > max || BANNED.test(s)) return '';
    const nums = s.match(/\d[\d,.]*/g) || []; if (nums.some(n => !facts.includes(n.toLowerCase()))) return '';
    if (/\b(ISO|ISI|CE|GMP|HACCP|NABH|NABL|RERA|FDA|BIS|OHSAS)\b/.test(s) && !facts.includes((s.match(/\b(ISO|ISI|CE|GMP|HACCP|NABH|NABL|RERA|FDA|BIS|OHSAS)\b/) || [''])[0].toLowerCase())) return '';
    if (/\bDr\.? [A-Z]/.test(s) && !facts.includes((s.match(/\bDr\.? ([A-Z][a-z]+)/) || [])[1] ? s.match(/\bDr\.? ([A-Z][a-z]+)/)[1].toLowerCase() : '~~')) return '';
    return s;
  };
  const dropped = []; const ai = {};
  if (raw && IDS.includes(raw.industry)) ai.industry = raw.industry; else if (raw && raw.industry) dropped.push('industry');
  for (const [k, max] of [['kind', 60], ['headline', 70], ['about', 230], ['tagline', 75], ['tone', 20]]) { const v = ok(raw && raw[k], max); if (v) ai[k] = v; else if (raw && raw[k]) dropped.push(k); }
  for (const k of ['audience', 'selling_points']) { const arr = [].concat((raw && raw[k]) || []).map(x => ok(x, 90)).filter(Boolean).slice(0, k === 'audience' ? 3 : 4); if (arr.length) ai[k] = arr; }
  if (raw && raw.descriptions && typeof raw.descriptions === 'object') { const names = new Set((p.products || []).map(x => x.name.toLowerCase()).concat(((p.clinic && p.clinic.services) || []).map(x => x.name.toLowerCase()))); const d = {}; for (const [n, t] of Object.entries(raw.descriptions)) { if (!names.has(String(n).toLowerCase())) continue; const v = ok(t, 120); if (v) d[n] = v; else dropped.push('description:' + n); } if (Object.keys(d).length) ai.descriptions = d; }
  return { ai, dropped };
}
export function parseJsonLoose(text) {
  const t = String(text || '').replace(/^```(?:json)?/i, '').replace(/```$/m, '').trim(); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

/** Ask the model to organise the facts. `call(system, user)` returns text. Never throws. */
export async function aiEnrich(p, call, { timeoutMs = 25000 } = {}) {
  if (typeof call !== 'function') return { used: false };
  try {
    const text = await Promise.race([call(AI_SYSTEM, 'FACTS:\n' + JSON.stringify(factsFor(p))), new Promise((_, no) => setTimeout(() => no(new Error('The AI took too long')), timeoutMs))]);
    const raw = parseJsonLoose(text); if (!raw) return { used: true, error: 'The AI did not return usable JSON' };
    const { ai, dropped } = checkAi(raw, p); return { used: true, ai, dropped };
  } catch (e) { return { used: true, error: String((e && e.message) || e).slice(0, 200) }; }
}

/** Apply the checked AI output to the profile. Verified facts are never overwritten; suggestions only fill gaps. */
export function applyAi(p, r) {
  if (!r || !r.ai) return p; const ai = r.ai; p.ai = { ...ai, suggested: true };
  const thin = s => !s || String(s).trim().length < 40;
  if (ai.about && thin(p.about)) { p.about = ai.about; p.aiFilled = [...(p.aiFilled || []), 'about']; }
  if ((ai.tagline || ai.about) && thin(p.description)) { p.description = ai.about || ai.tagline; p.aiFilled = [...(p.aiFilled || []), 'description']; }
  if (ai.descriptions) for (const x of p.products || []) { if (!x.description && ai.descriptions[x.name]) { x.description = ai.descriptions[x.name]; x.ai = true; } }
  if (ai.descriptions && p.clinic) for (const x of p.clinic.services || []) { if (!x.description && ai.descriptions[x.name]) { x.description = ai.descriptions[x.name]; x.ai = true; } }
  if (ai.industry && (!p.industry || (p.industryInfo && !p.industryInfo.forced && !p.industryInfo.preferred && (p.industryInfo.confidence || 0) < 0.5))) { p.industry = ai.industry; p.industryInfo = { ...(p.industryInfo || {}), by: 'ai', confidence: Math.max(0.55, (p.industryInfo && p.industryInfo.confidence) || 0) }; }
  return p;
}

/**
 * The whole step. Safe to call with nothing but a name. Order: find sources, read them, let the AI organise, apply.
 * `progress(stage)` lets a screen show what is happening.
 */
export async function researchLead(profile, { name, city = '', hint = '', url = '' } = {}, { call = null, fetcher = fetchText, search = searchWeb, progress = () => {}, budgetMs = 30000 } = {}) {
  const t0 = Date.now(); const left = () => budgetMs - (Date.now() - t0); const out = { searched: false, sources: [], failed: [], social: {}, ai: null };
  try {
    progress('search');
    const d = await discover({ name: name || profile.name, city, hint, url }, { fetcher, search }); out.searched = true; out.queries = d.queries;
    profile.research = { snippets: d.snippets, queries: d.queries };
    for (const [k, v] of Object.entries(d.social)) { profile.social = profile.social || {}; if (!profile.social[k]) profile.social[k] = v; }
    if (d.sources.length && left() > 9000) { progress('read'); const r = await applyExtras(profile, { sources: d.sources, hint: name, fetcher }); out.sources = d.sources; out.failed = r.failed; profile.research.notes = r.notes; }
  } catch (e) { out.error = String((e && e.message) || e).slice(0, 160); }
  if (call && left() > 6000) { progress('think'); out.ai = await aiEnrich(profile, call, { timeoutMs: Math.min(26000, left() - 1000) }); applyAi(profile, out.ai); }
  progress('design');
  profile.research = { ...(profile.research || {}), at: new Date().toISOString(), sources: out.sources, ai: !!(out.ai && out.ai.ai), aiError: out.ai && out.ai.error || '', dropped: (out.ai && out.ai.dropped) || [] };
  return out;
}
export { sourceKind };
