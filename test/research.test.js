import test from 'node:test'; import assert from 'node:assert/strict';
import { parseDuckDuckGo, parseBing, classifyHits, discover, checkAi, applyAi, parseJsonLoose, researchLead, aiEnrich } from '../lib/research.js';
import { makeAiCall, aiConfig, testAi } from '../lib/ai.js';
import { LIBRARY } from '../public/engine/index.js';

const ddg = `<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fsmilehub.example%2F&rut=x">Smile Hub Dental Clinic Pune</a><a class="result__snippet">Family dental clinic in Baner offering implants and braces with clear explanations before every treatment.</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.practo.com%2Fpune%2Fclinic%2Fsmile-hub-dental&rut=x">Smile Hub Dental Clinic - Practo</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.facebook.com%2Fsmilehub&rut=x">Smile Hub | Facebook</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FTeeth&rut=x">Teeth</a></div>`;
const empty = () => ({ name: 'Smile Hub Dental', host: 'x', url: '', colors: {}, nav: [], categories: [], products: [{ name: 'Dental Implants', description: '' }, { name: 'Braces', description: '' }], images: [], headings: [], stats: [], certifications: [], industries: [], contacts: { emails: [], phones: [], address: '' }, social: {}, sections: [], description: '' });

test('search results are parsed and sorted into website, listings and social pages', () => {
  const hits = parseDuckDuckGo(ddg); assert.equal(hits.length, 4); assert.equal(hits[0].url, 'https://smilehub.example/');
  const c = classifyHits(hits, 'Smile Hub Dental Clinic'); assert.deepEqual(c.site.map(x => x.url), ['https://smilehub.example/']); assert.equal(c.dir.length, 1); assert.ok(c.social.facebook);
  assert.equal(parseBing('<li class="b_algo"><h2><a href="https://a.example/">A Co</a></h2><div class="b_caption"><p>text</p></div></li>')[0].url, 'https://a.example/');
});
test('discover finds the website and a directory listing from a name alone, and skips the site the person already gave', async () => {
  const search = async () => parseDuckDuckGo(ddg);
  const d = await discover({ name: 'Smile Hub Dental Clinic', city: 'Pune' }, { search }); assert.deepEqual(d.sources, ['https://smilehub.example/', 'https://www.practo.com/pune/clinic/smile-hub-dental']); assert.ok(d.snippets.length);
  const d2 = await discover({ name: 'Smile Hub Dental Clinic', url: 'https://smilehub.example' }, { search }); assert.ok(!d2.sources.includes('https://smilehub.example/'));
  assert.deepEqual((await discover({ name: 'x' })).sources, []);
});
test('AI output is checked: invented numbers, certifications, doctors and boasts are dropped, supported text is kept', () => {
  const p = empty(); p.certifications = ['ISO 9001'];
  const { ai, dropped } = checkAi({ industry: 'dentists', kind: 'Family dental clinic', headline: 'Gentle care, clearly explained', about: 'Family dental clinic with 25 years of experience.', tagline: 'The best dental care in Pune', audience: ['Families', 'Adults'], selling_points: ['ISO 9001 certified', 'NABH accredited'], descriptions: { 'Dental Implants': 'Replace a missing tooth with a fixed implant.', 'Unknown Thing': 'x'.repeat(20), Braces: 'Straighten teeth over 18 months.' }, tone: 'warm' }, p);
  assert.equal(ai.industry, 'dentists'); assert.equal(ai.headline, 'Gentle care, clearly explained'); assert.ok(!ai.about, '25 years is not a fact'); assert.ok(!ai.tagline, 'best is a boast');
  assert.deepEqual(ai.selling_points, ['ISO 9001 certified']); assert.equal(ai.descriptions['Dental Implants'], 'Replace a missing tooth with a fixed implant.'); assert.ok(!ai.descriptions.Braces, '18 months is invented'); assert.ok(!ai.descriptions['Unknown Thing']);
  assert.ok(dropped.includes('about') && dropped.includes('tagline'));
  assert.equal(checkAi({ industry: 'plumbing' }, p).ai.industry, undefined);
  assert.equal(parseJsonLoose('```json\n{"a":1}\n```').a, 1); assert.equal(parseJsonLoose('nope'), null);
});
test('the whole research step: finds sources, reads them, asks the AI, fills gaps only, and designs use the result', async () => {
  const page = `<html><head><title>Smile Hub</title><script type="application/ld+json">{"@type":"Dentist","name":"Smile Hub Dental Clinic","description":"Family dental clinic in Baner offering implants and braces.","telephone":"+91 98200 11122","address":"12 Baner Road, Pune","aggregateRating":{"ratingValue":"4.7","reviewCount":"184"}}</script></head><body><h1>Smile Hub</h1></body></html>`;
  const fetcher = async u => ({ text: page, url: u }); const stages = []; const call = async () => JSON.stringify({ industry: 'dentists', headline: 'Calm dental care in Baner', about: 'A family dental clinic in Baner.', descriptions: { 'Dental Implants': 'Replace a missing tooth with a fixed implant.' } });
  const p = empty(); const r = await researchLead(p, { name: 'Smile Hub Dental Clinic', city: 'Pune' }, { call, fetcher, search: async () => parseDuckDuckGo(ddg), progress: s => stages.push(s) });
  assert.deepEqual(stages, ['search', 'read', 'think', 'design']); assert.ok(r.sources.length >= 1); assert.equal(p.industry, 'dentists'); assert.ok(p.contacts.phones.length); assert.equal(p.ai.headline, 'Calm dental care in Baner');
  assert.equal(p.products[0].description, 'Replace a missing tooth with a fixed implant.'); assert.equal(p.products[0].ai, true); assert.ok(p.research.ai);
  const t = LIBRARY.find(x => x.id === 'clinic-compass'); const html = t.render(p, { industry: 'dentists' }); assert.match(html, /Calm dental care in Baner/); assert.match(html, /4\.7/);
});
test('research never blocks: no search results and a failing AI still return the profile', async () => {
  const p = empty(); const r = await researchLead(p, { name: 'Nobody Here Ltd' }, { call: async () => { throw new Error('429 rate limit'); }, search: async () => [] });
  assert.equal(r.sources.length, 0); assert.match(r.ai.error, /429/); assert.equal(p.name, 'Smile Hub Dental');
  assert.equal((await aiEnrich(p, null)).used, false);
});
test('AI providers: Gemini, Groq and OpenRouter requests are shaped correctly, keys go in headers, failures are explained', async () => {
  const seen = []; const fake = body => async (url, o) => { seen.push({ url, h: o.headers, b: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => body }; };
  const g = makeAiCall({ AI_PROVIDER: 'gemini', AI_API_KEY: 'k1', AI_MODEL: 'gemini-x' }, fake({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] })); assert.equal(await g('s', 'u'), '{"a":1}');
  assert.match(seen[0].url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-x:generateContent$/); assert.equal(seen[0].h['x-goog-api-key'], 'k1'); assert.ok(!seen[0].url.includes('k1'));
  const o = makeAiCall({ AI_PROVIDER: 'openrouter', AI_API_KEY: 'k2', AI_MODEL: 'meta/llama:free' }, fake({ choices: [{ message: { content: 'hi' } }] })); assert.equal(await o('s', 'u'), 'hi'); assert.equal(seen[1].url, 'https://openrouter.ai/api/v1/chat/completions'); assert.equal(seen[1].h.authorization, 'Bearer k2');
  const q = makeAiCall({ AI_PROVIDER: 'groq', AI_API_KEY: 'k3', AI_MODEL: 'm' }, fake({ choices: [{ message: { content: 'hi' } }] })); await q('s', 'u'); assert.equal(seen[2].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(makeAiCall({}), null); assert.equal(aiConfig({ AI_PROVIDER: 'groq', AI_API_KEY: 'k' }).ready, false);
  const bad = makeAiCall({ AI_PROVIDER: 'groq', AI_API_KEY: 'k', AI_MODEL: 'm' }, async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'too many' } }) })); await assert.rejects(() => bad('s', 'u'), /Rate limit/);
  assert.equal((await testAi({ AI_PROVIDER: 'openrouter', AI_API_KEY: 'k', AI_MODEL: 'm' }, fake({ choices: [{ message: { content: 'OK' } }] }))).ok, true); assert.equal((await testAi({})).ok, false);
});
