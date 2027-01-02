/**
 * Connection handshake relay for MigaBuilder's device-to-device features:
 * Screen Share Forge, playing Chess/Go on two devices, and Slide Forge's phone remote.
 *
 * WebRTC needs the two browsers to swap a one-time "offer" and "answer" before they
 * can talk directly. This Worker keeps that mailbox for 10 minutes per code; after the
 * swap, everything goes straight between the two devices and never passes through here.
 *
 * Why a Durable Object and not KV: KV's free plan allows 1,000 writes a day for the
 * whole account, and the visit counter uses most of them, so handshakes failed
 * (error 1101) once the day's writes were gone. A SQLite-backed Durable Object has its
 * own, much larger free allowance and lets a GET wait until the answer arrives
 * (?wait=20), so a waiting device makes one request every 20 s instead of one a second.
 *
 * Deploy: Workers & Pages → Create Worker "migabuilder-link" → paste this file, then
 * add a Durable Object binding LINK → class LinkBox (SQLite storage). See README.md.
 *
 *   PUT    /<code>/offer|answer   {type, sdp}
 *   GET    /<code>/offer|answer[?wait=20]   → {type, sdp} or 404
 *   DELETE /<code>/offer|answer
 *
 * Short game links (Game Forge "QR code for big games"): a game is too big for a QR code,
 * so its packed text is kept here under a short id. A game stays for a year after the
 * last time someone opened it. Each internet address may store 30 games an hour.
 *   POST   /game          body: the packed game (base64url text, max 256 KB) → {id}
 *   GET    /game/<id>     → the packed game, or 404
 *
 * Club boards (3D Game Forge "ghost of the week"): one link a class or club keeps sharing.
 * The board holds the game and this week's best runs (a new board each Monday, UTC); the
 * best three runs come with their tracks so they race as ghosts. Kept a year after last use.
 *   POST   /club             body: the packed game (base64url text, max 256 KB) → {id}
 *   GET    /club/<id>        → {game, week, runs: [{n, s, t?}], last: {n, s, week} | null, past: [{n, s, week}] (the last 8 weekly winners, newest first)}
 *   POST   /club/<id>/run    body: {"n": name, "s": score, "t": [track numbers]} → {rank, runs}
 */

const TTL_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 128 * 1024;
const MAX_WAIT_S = 25;
const ORIGINS = [/^https:\/\/(www\.)?migabuilder\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

function cors(origin) {
  const ok = ORIGINS.some(r => r.test(origin || ''));
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://migabuilder.com',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin)) });
}
const GAME_MAX = 256 * 1024, GAME_KEEP_MS = 365 * 24 * 3600 * 1000, GAMES_PER_HOUR = 30;
const validGameId = c => typeof c === 'string' && /^[a-z2-7]{12}$/.test(c);
async function gameId(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const A = 'abcdefghijklmnopqrstuvwxyz234567'; let out = '';
  for (let i = 0; out.length < 12; i++) out += A[h[i] & 31];
  return out;
}
async function handleGame(request, env, origin, id) {
  if (request.method === 'GET' && validGameId(id)) {
    const r = await env.LINK.get(env.LINK.idFromName('game:' + id)).fetch('https://box/game', { method: 'GET' });
    if (r.status !== 200) return json({ error: 'Not found' }, 404, origin);
    return new Response(await r.text(), { headers: Object.assign({ 'Content-Type': 'text/plain', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }, cors(origin)) });
  }
  if (request.method !== 'POST' || id !== undefined) return json({ error: 'Not found' }, 404, origin);
  if (!ORIGINS.some(r => r.test(origin))) return json({ error: 'Forbidden' }, 403, origin);
  const len = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(len) && len > GAME_MAX) return json({ error: 'Too large' }, 413, origin);
  const text = await request.text();
  if (!text || text.length > GAME_MAX || !/^[\w-]+$/.test(text)) return json({ error: 'Body must be a packed game.' }, 400, origin);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const rl = await env.LINK.get(env.LINK.idFromName('rate:' + ip)).fetch('https://box/rate', { method: 'POST' });
  if (rl.status === 429) return json({ error: 'Too many games this hour. Try again later.' }, 429, origin);
  const id2 = await gameId(text);
  await env.LINK.get(env.LINK.idFromName('game:' + id2)).fetch('https://box/game', { method: 'PUT', body: text });
  return json({ id: id2 }, 200, origin);
}
const validClubId = c => typeof c === 'string' && /^[a-z2-7]{12}$/.test(c);
const RUN_MAX = 64 * 1024, RUNS_PER_HOUR = 300;
function newClubId() { const A = 'abcdefghijklmnopqrstuvwxyz234567', b = crypto.getRandomValues(new Uint8Array(12)); let out = ''; for (const x of b) out += A[x & 31]; return out; }
function cleanRun(r) {
  if (!r || typeof r !== 'object') return null;
  const n = String(r.n || '').replace(/[<>]/g, '').trim().slice(0, 20), sc = Math.round(Number(r.s));
  if (!n || !Number.isFinite(sc) || sc < 0 || sc > 1e7) return null;
  const t = Array.isArray(r.t) && r.t.length >= 8 && r.t.length <= 3600 && r.t.length % 4 === 0 && r.t.every(v => Number.isFinite(v) && Math.abs(v) < 1e6) ? r.t.map(v => Math.round(v)) : null;
  return { n, s: sc, t };
}
async function handleClub(request, env, origin, id, extra) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (id === undefined) {
    if (request.method !== 'POST') return json({ error: 'Not found' }, 404, origin);
    if (!ORIGINS.some(r => r.test(origin))) return json({ error: 'Forbidden' }, 403, origin);
    const len = Number(request.headers.get('Content-Length'));
    if (Number.isFinite(len) && len > GAME_MAX) return json({ error: 'Too large' }, 413, origin);
    const text = await request.text();
    if (!text || text.length > GAME_MAX || !/^[\w-]+$/.test(text)) return json({ error: 'Body must be a packed game.' }, 400, origin);
    const rl = await env.LINK.get(env.LINK.idFromName('rate:' + ip)).fetch('https://box/rate', { method: 'POST' });
    if (rl.status === 429) return json({ error: 'Too many boards this hour. Try again later.' }, 429, origin);
    const nid = newClubId();
    await env.LINK.get(env.LINK.idFromName('club:' + nid)).fetch('https://box/club', { method: 'PUT', body: text });
    return json({ id: nid }, 200, origin);
  }
  if (!validClubId(id)) return json({ error: 'Not found' }, 404, origin);
  const stub = env.LINK.get(env.LINK.idFromName('club:' + id));
  if (extra === undefined && request.method === 'GET') {
    const r = await stub.fetch('https://box/club', { method: 'GET' });
    return new Response(await r.text(), { status: r.status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin)) });
  }
  if (extra !== 'run' || request.method !== 'POST') return json({ error: 'Not found' }, 404, origin);
  if (!ORIGINS.some(r => r.test(origin))) return json({ error: 'Forbidden' }, 403, origin);
  const len = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(len) && len > RUN_MAX) return json({ error: 'Too large' }, 413, origin);
  const text = await request.text(); if (text.length > RUN_MAX) return json({ error: 'Too large' }, 413, origin);
  let run; try { run = cleanRun(JSON.parse(text)); } catch (e) { run = null; }
  if (!run) return json({ error: 'Body must be a run.' }, 400, origin);
  const rl = await env.LINK.get(env.LINK.idFromName('runrate:' + ip)).fetch('https://box/rate?max=' + RUNS_PER_HOUR, { method: 'POST' });
  if (rl.status === 429) return json({ error: 'Too many runs this hour. Try again later.' }, 429, origin);
  const r = await stub.fetch('https://box/run', { method: 'POST', body: JSON.stringify(run) });
  return new Response(await r.text(), { status: r.status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin)) });
}
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day); const y = t.getUTCFullYear(), w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return y + '-W' + String(w).padStart(2, '0');
}
const validCode = c => typeof c === 'string' && /^[2-9A-HJ-KMNP-Z]{6,16}$/.test(c);

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    const url = new URL(request.url);
    const [code, kind, extra] = url.pathname.split('/').filter(Boolean);
    if (code === 'club') {
      if (!env.LINK) return json({ error: 'Worker is missing the LINK Durable Object binding.' }, 500, origin);
      return handleClub(request, env, origin, kind, extra);
    }
    if (code === 'game' && extra === undefined) {
      if (!env.LINK) return json({ error: 'Worker is missing the LINK Durable Object binding.' }, 500, origin);
      return handleGame(request, env, origin, kind);
    }
    if (extra !== undefined || !validCode(code) || (kind !== 'offer' && kind !== 'answer')) return json({ error: 'Not found' }, 404, origin);
    if (!['GET', 'PUT', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed' }, 405, origin);
    if (!env.LINK) return json({ error: 'Worker is missing the LINK Durable Object binding.' }, 500, origin);
    let body = null;
    if (request.method === 'PUT') {
      const len = Number(request.headers.get('Content-Length'));
      if (Number.isFinite(len) && len > MAX_BODY_BYTES) return json({ error: 'Too large' }, 413, origin);
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return json({ error: 'Too large' }, 413, origin);
      try { body = JSON.parse(text); } catch (e) { return json({ error: 'Invalid JSON body' }, 400, origin); }
      if (!body || body.type !== kind || typeof body.sdp !== 'string' || !/^v=0(?:\r?\n|$)/.test(body.sdp)) return json({ error: 'Body must be a valid ' + kind + '.' }, 400, origin);
      body = { type: body.type, sdp: body.sdp };
    }
    const wait = Math.max(0, Math.min(MAX_WAIT_S, parseInt(url.searchParams.get('wait') || '0', 10) || 0));
    const stub = env.LINK.get(env.LINK.idFromName(code));
    const r = await stub.fetch('https://box/' + kind + '?wait=' + wait, { method: request.method, body: body ? JSON.stringify(body) : undefined });
    const out = await r.text();
    return new Response(out, { status: r.status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin)) });
  }
};

/* One mailbox per code. Values live in memory and in the object's storage, and an alarm wipes them after 10 minutes. */
export class LinkBox {
  constructor(state) {
    this.state = state;
    this.waiters = { offer: [], answer: [] };
  }
  async read(kind) {
    const v = await this.state.storage.get(kind);
    if (!v) return null;
    if (v.exp < Date.now()) { await this.state.storage.delete(kind); return null; }
    return v;
  }
  async fetch(request) {
    const url = new URL(request.url);
    const kind = url.pathname.slice(1);
    const ok = (d, s) => new Response(JSON.stringify(d), { status: s || 200 });
    if (kind === 'game') {
      // A stored game: kept a year after it was last opened.
      if (request.method === 'PUT') { await this.state.storage.put('game', await request.text()); await this.state.storage.setAlarm(Date.now() + GAME_KEEP_MS); return ok({ ok: true }); }
      const g = await this.state.storage.get('game');
      if (!g) return ok({ error: 'Not found' }, 404);
      await this.state.storage.setAlarm(Date.now() + GAME_KEEP_MS);
      return new Response(g);
    }
    if (kind === 'club' || kind === 'run') {
      // A club board: the game, and this week's best run per name (top 10; the top 3 keep their tracks).
      const week = isoWeek(new Date());
      if (kind === 'club' && request.method === 'PUT') { await this.state.storage.put('club', { game: await request.text(), week, runs: [], last: null }); await this.state.storage.setAlarm(Date.now() + GAME_KEEP_MS); return ok({ ok: true }); }
      const c = await this.state.storage.get('club');
      if (!c) return ok({ error: 'Not found' }, 404);
      if (c.week !== week) { if (c.runs[0]) { c.last = { n: c.runs[0].n, s: c.runs[0].s, week: c.week }; c.past = [c.last].concat(c.past || []).slice(0, 8); } c.runs = []; c.week = week; }
      let rank = 0;
      if (kind === 'run') {
        const run = await request.json(), old = c.runs.find(x => x.n === run.n);
        if (!old || run.s > old.s) { c.runs = c.runs.filter(x => x.n !== run.n); c.runs.push(run); }
        c.runs.sort((a, b) => b.s - a.s); c.runs = c.runs.slice(0, 10); c.runs.forEach((x, i) => { if (i >= 3) x.t = null; });
        rank = c.runs.findIndex(x => x.n === run.n) + 1;
      }
      await this.state.storage.put('club', c); await this.state.storage.setAlarm(Date.now() + GAME_KEEP_MS);
      return ok(kind === 'run' ? { rank, runs: c.runs.map(x => ({ n: x.n, s: x.s })) } : { game: c.game, week: c.week, runs: c.runs, last: c.last, past: c.past || (c.last ? [c.last] : []) });
    }
    if (kind === 'rate') {
      // How many games (or runs) one address sent this hour.
      const max = parseInt(url.searchParams.get('max') || '', 10) || GAMES_PER_HOUR;
      const now = Date.now(); let r = (await this.state.storage.get('rate')) || { start: now, n: 0 };
      if (now - r.start > 3600 * 1000) r = { start: now, n: 0 };
      if (r.n >= max) return ok({ error: 'Too many' }, 429);
      r.n++; await this.state.storage.put('rate', r); await this.state.storage.setAlarm(r.start + 3600 * 1000 + 1000);
      return ok({ ok: true });
    }
    if (request.method === 'PUT') {
      const v = Object.assign(await request.json(), { exp: Date.now() + TTL_MS });
      await this.state.storage.put(kind, v);
      await this.state.storage.setAlarm(Date.now() + TTL_MS);
      const w = this.waiters[kind]; this.waiters[kind] = [];
      w.forEach(res => res(v));
      return ok({ ok: true });
    }
    if (request.method === 'DELETE') { await this.state.storage.delete(kind); return ok({ ok: true }); }
    let v = await this.read(kind);
    const wait = parseInt(url.searchParams.get('wait') || '0', 10) || 0;
    if (!v && wait > 0) {
      v = await new Promise(res => {
        const t = setTimeout(() => { this.waiters[kind] = this.waiters[kind].filter(f => f !== done); res(null); }, wait * 1000);
        const done = val => { clearTimeout(t); res(val); };
        this.waiters[kind].push(done);
      });
    }
    return v ? ok({ type: v.type, sdp: v.sdp }) : ok({ error: 'Not ready yet' }, 404);
  }
  async alarm() { await this.state.storage.deleteAll(); }
}
