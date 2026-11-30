// One request handler used by both the Vercel functions (api/*.js) and local-server.js.
// handle(name, { method, headers, ip, body, query }) -> { status, json, headers }
import { extractProfile } from './extract.js';
import * as auth from './auth.js';
import { createShare, readShare, SHARE_TTL_MS } from './share.js';
import { LEADS } from './leads-data.js';
import { decodeUpload, buildIntakeProfile } from './intake.js';
import { readScreenshot } from './vision.js';
import { designerFromEnv } from './designer.js';
import { applyExtras } from './thirdparty.js';
import { researchLead } from './research.js';
import { makeAiCall, aiConfig, testAi, AI_PROVIDERS } from './ai.js';

const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); const arr = (hits.get(key) || []).filter(t => now - t < windowMs); arr.push(now); hits.set(key, arr);
  if (hits.size > 8000) hits.clear();
  return arr.length > max;
}
const NO_STORE = { 'cache-control': 'no-store' };
const json = (status, body, headers = {}) => ({ status, json: body, headers: { ...NO_STORE, ...headers } });
const isHttps = h => /https/i.test(h['x-forwarded-proto'] || '') || (!!h.host && !/^(localhost|127\.|\[::1\])/.test(h.host));

/** Cross-site POSTs are refused: JSON only, and the Origin (when sent) must be this host. */
function csrfOk({ method, headers }) {
  if (method !== 'POST') return true;
  if (!/application\/json/i.test(headers['content-type'] || '')) return false;
  if (!headers.origin) return true;
  try { return new URL(headers.origin).host === headers.host; } catch { return false; }
}

const cityOf = p => { const a = (p.contacts && p.contacts.address) || ''; const parts = a.split(',').map(x => x.trim()).filter(Boolean); return parts.length > 1 ? parts[parts.length - 2].replace(/\d+/g, '').trim() : ''; };
export async function handle(name, req) {
  const { method = 'GET', headers = {}, ip = 'x', query = {} } = req; const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (!csrfOk({ method, headers })) return json(403, { error: 'Request blocked' });
  const cfg = auth.getConfig();
  const session = auth.sessionFrom(headers, cfg);
  const needLogin = () => json(401, { error: 'Please log in', code: 'AUTH' });

  switch (name) {
    case 'me':
      return json(200, { configured: !!cfg, authed: !!session, user: session ? session.u : null, designer: session ? designerFromEnv() : null, vision: !!process.env.ANTHROPIC_API_KEY });

    case 'login': {
      if (method !== 'POST') return json(405, { error: 'POST only' });
      if (!cfg) return json(503, { error: 'Login is not set up on this server yet. Add the WDG_AUTH setting in the hosting dashboard.', code: 'NOT_CONFIGURED' });
      if (limited('login:' + ip, 10, 10 * 60_000)) return json(429, { error: 'Too many attempts. Wait a few minutes and try again.' });
      const who = auth.checkLogin(body.username, body.password, cfg);
      if (!who) { await new Promise(r => setTimeout(r, 450)); return json(401, { error: 'Wrong username or password' }); }
      return json(200, { ok: true, user: who }, { 'set-cookie': auth.setCookie(auth.newSession(who, cfg), { secure: isHttps(headers) }) });
    }

    case 'logout':
      return json(200, { ok: true }, { 'set-cookie': auth.clearCookie({ secure: isHttps(headers) }) });

    case 'leads':
      if (!session) return needLogin();
      return json(200, LEADS);

    case 'analyze': {
      if (method !== 'POST') return json(405, { error: 'POST only' });
      if (!session) return needLogin();
      if (limited('an:' + session.u, 40, 60_000)) return json(429, { error: 'Too many requests. Wait a minute and retry.' });
      const url = typeof body.url === 'string' ? body.url.slice(0, 500) : ''; const hint = typeof body.name === 'string' ? body.name.slice(0, 80) : '';
      const ind = typeof body.industry === 'string' ? body.industry.slice(0, 20) : '', force = typeof body.force === 'string' ? body.force.slice(0, 20) : '', seg = typeof body.segment === 'string' ? body.segment.slice(0, 20) : '', rol = typeof body.role === 'string' ? body.role.slice(0, 20) : '';
      const srcs = Array.isArray(body.sources) ? body.sources.slice(0, 4).map(x => String(x).slice(0, 500)) : [], photos = Array.isArray(body.photos) ? body.photos.slice(0, 12).map(x => String(x).slice(0, 300000)) : [], html = typeof body.html === 'string' ? body.html.slice(0, 2_500_000) : '';
      const extras = srcs.length || photos.length || html;
      try {
        let prof; try { prof = await extractProfile(url, { hint, industry: ind, forceIndustry: force, segment: seg, role: rol }); } catch (e) { if (!extras) throw e; prof = null; }
        if (extras) {
          if (!prof) prof = buildIntakeProfile({ name: hint, host: '' }, null);
          const r = await applyExtras(prof, { sources: srcs, photos, html, hint });
          if (!r.profile.products.length && !r.profile.description && !(r.profile.contacts.phones.length || r.profile.contacts.emails.length)) return json(422, { error: 'Nothing usable found in those sources.' + (r.failed.length ? ' ' + r.failed.map(f => f.reason).join(' ') : '') });
          if (body.research !== false) await researchLead(r.profile, { name: hint || r.profile.name, city: cityOf(r.profile), url }, { call: makeAiCall() });
          return json(200, { ok: true, profile: r.profile, notes: r.notes, failed: r.failed });
        }
        let research = null; if (body.research !== false && (hint || prof.name)) research = await researchLead(prof, { name: hint || prof.name, city: cityOf(prof), url }, { call: makeAiCall() });
        return json(200, { ok: true, profile: prof, research: research && { sources: research.sources, ai: !!(research.ai && research.ai.ai), aiError: research.ai && research.ai.error || '' } });
      }
      catch (e) {
        const msg = e && e.name === 'AbortError' ? 'The website took too long to respond' : (e && e.message) || 'Could not read that website';
        return json(422, { error: /ENOTFOUND|getaddrinfo/.test(msg) ? 'That domain could not be found' : /fetch failed/.test(msg) ? 'Could not connect to that website' : msg });
      }
    }

    case 'intake': { // sites that cannot be crawled: sheets, sitemaps, Google Business text, screenshots
      if (method !== 'POST') return json(405, { error: 'POST only' });
      if (!session) return needLogin();
      if (limited('in:' + session.u, 20, 60_000)) return json(429, { error: 'Too many requests. Wait a minute and retry.' });
      try {
        const cap = (k, n) => String(body[k] || '').slice(0, n); const inp = { name: cap('name', 80), host: cap('host', 120), gmb: cap('gmb', 20000), gmbUrl: cap('gmbUrl', 400), linkedin: cap('linkedin', 4000), notes: cap('notes', 2000), industry: cap('industry', 20), force: cap('force', 20), leadIndustry: cap('leadIndustry', 120), leadTitle: cap('leadTitle', 120) };
        let base = null; const url = typeof body.url === 'string' ? body.url.trim().slice(0, 500) : '';
        if (url) { try { base = await extractProfile(url, { hint: inp.name, industry: inp.industry, forceIndustry: inp.force }); } catch { /* the whole point: it may not be crawlable */ } }
        let image = null;
        for (const f of (Array.isArray(body.files) ? body.files : []).slice(0, 4)) {
          const d = decodeUpload(f);
          if (d.kind === 'rows') inp.rows = d.rows; else if (d.kind === 'sitemap') inp.sitemap = d.text; else if (d.kind === 'gmb') inp.gmb = (inp.gmb + '\n' + d.text).slice(0, 20000); else if (d.kind === 'html') body.html = d.text; else if (d.kind === 'image') { image = d; if (d.data.length < 280000) body.photos = [...(Array.isArray(body.photos) ? body.photos : []), `data:${/^image\/(png|jpe?g|webp)$/.test(d.mime) ? d.mime : 'image/png'};base64,${d.data}`]; }
        }
        if (image) { try { inp.vision = await readScreenshot(image); } catch (e) { inp.visionError = e.message; } }
        let profile = buildIntakeProfile(inp, base); let failed = [];
        const srcs = Array.isArray(body.sources) ? body.sources.slice(0, 4).map(x => String(x).slice(0, 500)) : [], photos = Array.isArray(body.photos) ? body.photos.slice(0, 12).map(x => String(x).slice(0, 300000)) : [], pasted = typeof body.html === 'string' ? body.html.slice(0, 2_500_000) : '';
        if (srcs.length || photos.length || pasted) { const r = await applyExtras(profile, { sources: srcs, photos, html: pasted, hint: inp.name }); profile = r.profile; failed = r.failed; profile.intake.notes.push(...r.notes); }
        if (!profile.products.length && !profile.description && !profile.industry && !(profile.contacts.phones.length || profile.contacts.emails.length)) return json(422, { error: 'Nothing usable found. Add a product sheet, sitemap, Google Business details or a screenshot.' + (image && !inp.vision ? ' Screenshot reading needs an AI key on the server.' : '') });
        if (body.research !== false) await researchLead(profile, { name: inp.name || profile.name, city: cityOf(profile), hint: inp.notes, url }, { call: makeAiCall() });
        return json(200, { ok: true, profile, notes: profile.intake.notes, failed, visionError: inp.visionError || '' });
      } catch (e) { return json(422, { error: (e && e.message) || 'Could not read those files' }); }
    }

    case 'ai': { // which provider is set up (never the key), and a connection test
      if (!session) return needLogin();
      const c = aiConfig();
      if (method === 'POST') { if (limited('ai:' + session.u, 6, 60_000)) return json(429, { error: 'Too many tests. Wait a minute.' }); return json(200, await testAi()); }
      return json(200, { ready: c.ready, provider: c.provider, model: c.model, providers: AI_PROVIDERS });
    }

    case 'share': {
      if (method === 'GET') { // public: whoever holds the link can read it until it expires
        if (!cfg) return json(503, { error: 'Sharing is not set up on this server yet.' });
        if (limited('sr:' + ip, 120, 60_000)) return json(429, { error: 'Too many requests' });
        const r = await readShare(String(query.t || ''), { secret: cfg.secret });
        if (!r.ok) return json(r.reason === 'expired' ? 410 : 404, { error: r.reason, designer: designerFromEnv() });
        return json(200, { ok: true, profile: r.data.profile, agency: r.data.agency || '', exp: r.data.exp, ids: r.data.ids || [], designer: designerFromEnv() }, { 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' });
      }
      if (method !== 'POST') return json(405, { error: 'GET or POST only' });
      if (!session) return needLogin();
      if (limited('sc:' + session.u, 30, 10 * 60_000)) return json(429, { error: 'Too many links created. Try again shortly.' });
      if (!body.profile || typeof body.profile !== 'object') return json(400, { error: 'Nothing to share' });
      try {
        const r = await createShare(body.profile, { agency: body.agency, ids: body.ids, by: session.u, secret: cfg.secret });
        return json(200, { ok: true, token: r.token, expiresAt: r.expiresAt, short: r.short, hours: SHARE_TTL_MS / 3_600_000 });
      } catch { return json(500, { error: 'Could not create the link' }); }
    }

    default:
      return json(404, { error: 'Not found' });
  }
}
