/**
 * Links Speak Forge's "Tones & melody" practice to a visitor's own AI assistant.
 *
 * The assistant (Claude, ChatGPT or any other that supports MCP, the open Model Context
 * Protocol) connects to  https://<this worker>/mcp . It can then open a practice session, put words
 * on the visitor's page, and read how the pitch moved. The page measures the sound itself:
 * NO AUDIO ever reaches this Worker, only words, numbers and short messages.
 *
 * There are no accounts. A session is a random 12-letter code (60 bits) that only the visitor's
 * page and their assistant know. Everything in it is deleted 2 hours after it was last used.
 *
 * Deploy: Worker "migabuilder-ai" with a Durable Object binding PRACTICE → class PracticeBox
 * (SQLite storage). See README.md.
 *
 *   POST   /mcp                     MCP (Streamable HTTP, stateless, JSON answers)
 *   POST   /s                       page: new session → {code}
 *   GET    /s/<code>?after=<n>      page: new words or messages since step n
 *   POST   /s/<code>                page: one result
 *   DELETE /s/<code>                page: disconnect and delete everything
 */
const SITE = 'https://migabuilder.com/speak-forge.html';
const KEEP_MS = 2 * 3600 * 1000, MAX_BODY = 32 * 1024, MAX_WORDS = 20, MAX_RESULTS = 200, MAX_WAIT_S = 20, NEW_PER_HOUR = 60, NEW_PER_HOUR_AI = 2000;
const ORIGINS = [/^https:\/\/(www\.)?migabuilder\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

/* The same ids as tone-data.js (scripts/result-tests.mjs checks that they match). */
export const LANGUAGES = {
  th: ['Thai', 'mid low falling high rising'], zh: ['Chinese (Mandarin)', 't1 t2 t3 t4'], yue: ['Chinese (Cantonese)', 'c1 c2 c3 c4 c5 c6'],
  vi: ['Vietnamese (northern)', 'ngang huyen sac hoi nga nang'], yo: ['Yoruba', 'high mid low'], ig: ['Igbo', 'hh hl lh ll'],
  sv: ['Swedish word melody', 'a1 a2'], no: ['Norwegian word melody', 'n1 n2'], ja: ['Japanese word melody', 'hl lh'],
  en: ['English', 'fall rise'], es: ['Spanish', 'fall rise'], fr: ['French', 'fall rise'], de: ['German', 'fall rise'], it: ['Italian', 'fall rise'], pt: ['Portuguese', 'fall rise'],
  nl: ['Dutch', 'fall rise'], pl: ['Polish', 'fall rise'], ru: ['Russian', 'fall rise'], ar: ['Arabic', 'fall rise'], hi: ['Hindi', 'fall rise'], ko: ['Korean', 'fall rise'], id: ['Indonesian', 'fall rise']
};

const clean = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n) : '';
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v * 10) / 10)) : null;
const line = v => Array.isArray(v) && v.length >= 2 && v.length <= 8 && v.every(x => typeof x === 'number' && x >= 0 && x <= 6) ? v.map(x => Math.round(x * 10) / 10) : null;
const A = 'abcdefghijklmnopqrstuvwxyz234567';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => A[b & 31]).join('');
const validCode = c => typeof c === 'string' && /^[a-z2-7]{12}$/.test(c);
/* People type or say codes with capitals, spaces and dashes, or paste the whole link. */
const readCode = c => { const s = clean(c, 200), m = /practice=([a-z2-7]{12})/i.exec(s); return (m ? m[1] : s.replace(/[\s-]/g, '')).toLowerCase(); };

function cors(origin) {
  return { 'Access-Control-Allow-Origin': ORIGINS.some(r => r.test(origin)) ? origin : 'https://migabuilder.com', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
}
/* MCP holds no secrets and uses no cookies, so browser-based assistants may call it from any site. */
const mcpCors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version', 'Access-Control-Max-Age': '86400' };
const reply = (data, status, headers) => new Response(data == null ? null : JSON.stringify(data), { status: status || 200, headers: Object.assign(data == null ? {} : { 'Content-Type': 'application/json' }, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, headers) });
async function readJson(request) {
  const len = Number(request.headers.get('Content-Length')); if (Number.isFinite(len) && len > MAX_BODY) return { error: 413 };
  const text = await request.text(); if (text.length > MAX_BODY) return { error: 413 };
  try { return { body: JSON.parse(text) }; } catch (e) { return { error: 400 }; }
}
const box = (env, code) => env.PRACTICE.get(env.PRACTICE.idFromName(code));
const ask = async (env, code, op, data) => { const r = await box(env, code).fetch('https://box/' + op, { method: 'POST', body: JSON.stringify(data || {}) }); return { status: r.status, data: await r.json() }; };
async function create(env, ip, limit, data) {
  const ok = await ask(env, 'rate:' + ip, 'rate', { limit }); if (ok.status !== 200) return null;
  const code = newCode(); await ask(env, code, 'create', data); return code;
}

/* ---------------------------------------------------------------- what the assistant can do */
const WORDS = { type: 'array', minItems: 1, maxItems: MAX_WORDS, description: 'Words for the learner to say, in order. Leave out to let the page use its own word lists.', items: { type: 'object', properties: {
  text: { type: 'string', maxLength: 80, description: 'The word or short sentence in its own writing.' },
  reading: { type: 'string', maxLength: 80, description: 'How it sounds in Latin letters.' },
  meaning: { type: 'string', maxLength: 120 },
  tone: { type: 'string', description: 'The expected tone id, for a built-in language and a word with ONE tone. Ids: ' + Object.entries(LANGUAGES).map(([k, v]) => k + ': ' + v[1].replace(/ /g, '/')).join('; ') + '.' },
  expected_line: { type: 'array', minItems: 2, maxItems: 8, items: { type: 'number', minimum: 1, maximum: 5 }, description: 'For any other language, and for words or sentences with several tones: the expected pitch over time on the 1–5 scale (1 bottom of the voice, 3 normal, 5 top). Example, a low-rising then falling word: [2,1,4,5,1].' }
}, required: ['text'] } };
const CODE = { type: 'string', description: 'The practice code, or the whole practice link.' };
const TOOLS = [
  { name: 'start_practice', title: 'Start pronunciation practice', description: 'Open a tone and pitch practice session on MigaBuilder. Use it when someone wants to practise tones, pronunciation melody or intonation in any language, or says "connect to MigaBuilder". Returns a link: give it to the learner, who opens it and speaks into that page. The page measures the pitch on their device; you receive the measurements with get_results, never the sound. Then coach them.',
    inputSchema: { type: 'object', properties: { language: { type: 'string', description: 'One of ' + Object.keys(LANGUAGES).join(', ') + ', or a BCP 47 code for any other language (then give expected_line with each word).' }, words: WORDS, message: { type: 'string', maxLength: 300, description: 'A short message shown to the learner on the page.' } }, required: ['language'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
  { name: 'get_results', title: 'Read practice results', description: 'Read what the learner said on the MigaBuilder practice page. Also use it to join a session the learner started there, when they give you its code. Waits up to 20 seconds for something new; if nothing came, ask the learner whether they have spoken, rather than calling again and again. "said_line" and "expected_line" are the pitch over time on the 1–5 scale (1 bottom of their voice, 3 normal, 5 top). If height_known is false, only the shape could be judged. Measurements are a guide, not a verdict: creaky voice, noise and regional accents can mislead them.',
    inputSchema: { type: 'object', properties: { code: CODE, after: { type: 'integer', minimum: 0, description: 'Only results after this number (next_after from the last call).' }, wait_seconds: { type: 'integer', minimum: 0, maximum: MAX_WAIT_S, description: 'How long to wait for a new result. Default 15.' } }, required: ['code'] }, annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: 'send_to_page', title: 'Send words or feedback to the page', description: 'Put new words or a short coaching message on the learner\'s open MigaBuilder practice page.',
    inputSchema: { type: 'object', properties: { code: CODE, language: { type: 'string', description: 'Only when the new words are in another language.' }, words: WORDS, message: { type: 'string', maxLength: 300 } }, required: ['code'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } }
];
function readLang(v) { const s = clean(v, 20); if (!s) return null; const k = Object.keys(LANGUAGES).find(x => x === s.toLowerCase() || LANGUAGES[x][0].toLowerCase() === s.toLowerCase()); return k || (/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,3}$/.test(s) ? s : null); }
function readWords(list, lang) {
  if (list == null) return { words: null };
  if (!Array.isArray(list) || !list.length || list.length > MAX_WORDS) return { error: 'words must be a list of 1 to ' + MAX_WORDS + ' words.' };
  const known = LANGUAGES[lang] ? LANGUAGES[lang][1].split(' ') : [], words = [];
  for (const w of list) {
    const text = clean(w && w.text, 80); if (!text) return { error: 'Every word needs text.' };
    const out = { text, reading: clean(w.reading, 80), meaning: clean(w.meaning, 120) };
    if (w.expected_line != null) { out.line = line(w.expected_line); if (!out.line) return { error: 'expected_line for "' + text + '" must be 2 to 8 numbers from 1 to 5.' }; }
    else if (w.tone != null && w.tone !== '') { if (!known.includes(w.tone)) return { error: 'Unknown tone "' + clean(w.tone, 20) + '" for "' + text + '". ' + (known.length ? 'Use one of: ' + known.join(', ') + '.' : 'This language has no built-in tones: give expected_line.') }; out.tone = w.tone; }
    words.push(out);
  }
  return { words };
}
async function callTool(name, a, env, ip) {
  const bad = text => ({ content: [{ type: 'text', text }], isError: true }), good = data => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
  a = a && typeof a === 'object' ? a : {};
  if (name === 'start_practice') {
    const lang = readLang(a.language); if (!lang) return bad('Unknown language. Use one of ' + Object.keys(LANGUAGES).join(', ') + ' or a BCP 47 code.');
    const w = readWords(a.words, lang); if (w.error) return bad(w.error);
    if (!LANGUAGES[lang] && !w.words) return bad('MigaBuilder has no word list for this language. Give words, each with expected_line.');
    const code = await create(env, 'ai:' + ip, NEW_PER_HOUR_AI, { lang, words: w.words, message: clean(a.message, 300) });
    if (!code) return bad('Too many new sessions right now. Try again in a few minutes.');
    return good({ code, link: SITE + '#practice=' + code, tell_the_learner: 'Open the link, allow the microphone and say each word. Keep the page open. Nothing they say is uploaded, only the measurements.', next_step: 'Call get_results with this code when they have spoken.' });
  }
  const code = readCode(a.code); if (!validCode(code)) return bad('That is not a practice code. It has 12 letters and numbers, and is at the end of the practice link.');
  if (name === 'get_results') {
    const wait = a.wait_seconds == null ? 15 : Math.max(0, Math.min(MAX_WAIT_S, Math.floor(Number(a.wait_seconds)) || 0));
    const r = await ask(env, code, 'results', { after: Math.max(0, Math.floor(Number(a.after)) || 0), wait });
    return r.status === 200 ? good(r.data) : bad('This practice session does not exist or has ended (they are deleted after two hours). Start a new one.');
  }
  if (name === 'send_to_page') {
    const message = clean(a.message, 300), cur = await ask(env, code, 'peek'); if (cur.status !== 200) return bad('This practice session does not exist or has ended. Start a new one.');
    const lang = a.language == null ? cur.data.lang : readLang(a.language); if (!lang) return bad('Unknown language.');
    const w = readWords(a.words, lang); if (w.error) return bad(w.error);
    if (!w.words && !message) return bad('Give words, a message, or both.');
    await ask(env, code, 'send', { lang, words: w.words, message }); return good({ sent: true, page_open: cur.data.open });
  }
  return null;
}
async function mcp(request, env) {
  if (request.method === 'OPTIONS') return reply(null, 204, mcpCors);
  if (request.method !== 'POST') return reply({ error: 'This is the MigaBuilder connector for AI assistants. Add this address as an MCP server.' }, 405, Object.assign({ Allow: 'POST, OPTIONS' }, mcpCors));
  const { body, error } = await readJson(request), rpc = (id, o) => Object.assign({ jsonrpc: '2.0', id }, o);
  if (error) return reply(rpc(null, { error: { code: error === 413 ? -32600 : -32700, message: error === 413 ? 'Request too large' : 'Parse error' } }), error, mcpCors);
  const one = async m => {
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return m && typeof m === 'object' && ('result' in m || 'error' in m) ? null : rpc(null, { error: { code: -32600, message: 'Invalid request' } });
    if (m.id === undefined) return null; // a notification
    if (m.method === 'initialize') { const v = m.params && m.params.protocolVersion; return rpc(m.id, { result: { protocolVersion: PROTOCOLS.includes(v) ? v : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'migabuilder', title: 'MigaBuilder', version: '1.0.0', websiteUrl: 'https://migabuilder.com' }, instructions: 'Pronunciation practice: start_practice gives a link where the learner speaks; get_results tells you how their pitch moved; send_to_page shows them new words or your feedback. You never hear the sound, so describe what was measured and do not claim to have heard them.' } }); }
    if (m.method === 'ping') return rpc(m.id, { result: {} });
    if (m.method === 'tools/list') return rpc(m.id, { result: { tools: TOOLS } });
    if (m.method === 'tools/call') {
      try { const r = await callTool(m.params && m.params.name, m.params && m.params.arguments, env, request.headers.get('CF-Connecting-IP') || 'unknown'); return r ? rpc(m.id, { result: r }) : rpc(m.id, { error: { code: -32602, message: 'Unknown tool' } }); }
      catch (e) { console.error('tool failed', e && e.message); return rpc(m.id, { error: { code: -32603, message: 'Something went wrong. Try again.' } }); }
    }
    return rpc(m.id, { error: { code: -32601, message: 'Method not found' } });
  };
  if (Array.isArray(body)) { if (!body.length || body.length > 10) return reply(rpc(null, { error: { code: -32600, message: 'Invalid batch' } }), 400, mcpCors); const out = (await Promise.all(body.map(one))).filter(Boolean); return out.length ? reply(out, 200, mcpCors) : reply(null, 202, mcpCors); }
  const out = await one(body); return out ? reply(out, 200, mcpCors) : reply(null, 202, mcpCors);
}

/* ---------------------------------------------------------------- what the page sends */
function readResult(b) {
  if (!b || typeof b !== 'object') return null;
  const text = clean(b.text, 80), said = line(b.said_line), score = num(b.score, 0, 100); if (!text || !said) return null;
  return { text, reading: clean(b.reading, 80), language: clean(b.language, 20), expected_tone: clean(b.expected_tone, 40), sounded_like: clean(b.sounded_like, 40), correct: typeof b.correct === 'boolean' ? b.correct : null, score, said_line: said, expected_line: line(b.expected_line), height_known: b.height_known === true, length_ms: num(b.length_ms, 0, 20000), hint: clean(b.hint, 160), word_heard: clean(b.word_heard, 80) };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin') || '', [a, code, extra] = url.pathname.split('/').filter(Boolean);
    if (!env.PRACTICE) return reply({ error: 'Worker is missing the PRACTICE Durable Object binding.' }, 500);
    if (a === 'mcp' && code === undefined) return mcp(request, env);
    const h = cors(origin);
    if (request.method === 'OPTIONS') return reply(null, 204, h);
    if (a !== 's' || extra !== undefined) return reply({ error: 'Not found' }, 404, h);
    if (request.method !== 'GET' && !ORIGINS.some(r => r.test(origin))) return reply({ error: 'Forbidden' }, 403, h);
    if (code === undefined) {
      if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405, h);
      const { body, error } = await readJson(request); if (error) return reply({ error: 'Bad request' }, error, h);
      const lang = readLang(body && body.language) || 'th', c = await create(env, 'page:' + (request.headers.get('CF-Connecting-IP') || 'unknown'), NEW_PER_HOUR, { lang, words: null, message: '' });
      return c ? reply({ code: c }, 200, h) : reply({ error: 'Too many sessions this hour. Try again later.' }, 429, h);
    }
    if (!validCode(code)) return reply({ error: 'Not found' }, 404, h);
    let r;
    if (request.method === 'GET') r = await ask(env, code, 'page', { after: Math.max(-1, parseInt(url.searchParams.get('after') || '-1', 10) || 0) });
    else if (request.method === 'DELETE') r = await ask(env, code, 'delete');
    else if (request.method === 'POST') { const { body, error } = await readJson(request); const res = error ? null : readResult(body); if (!res) return reply({ error: 'Bad result' }, error || 400, h); r = await ask(env, code, 'add', res); }
    else return reply({ error: 'Method not allowed' }, 405, h);
    return reply(r.data, r.status, h);
  }
};

/* One practice session (or one rate counter). An alarm deletes it two hours after its last use. */
export class PracticeBox {
  constructor(state) { this.state = state; this.waiting = []; }
  async fetch(request) {
    const op = new URL(request.url).pathname.slice(1), b = await request.json(), S = this.state.storage, now = Date.now(), ok = (d, s) => new Response(JSON.stringify(d), { status: s || 200 });
    if (op === 'rate') {
      let r = await S.get('rate'); if (!r || now - r.start > 3600 * 1000) { r = { start: now, n: 0 }; await S.setAlarm(now + 3600 * 1000 + 1000); }
      if (r.n >= b.limit) return ok({}, 429); r.n++; await S.put('rate', r); return ok({});
    }
    const save = async s => { s.exp = Date.now() + KEEP_MS; await S.put('s', s); await S.setAlarm(s.exp); };
    if (op === 'create') { await save({ lang: b.lang, words: b.words, message: b.message, step: b.words || b.message ? 1 : 0, wordStep: 1, n: 0, results: [], seen: 0 }); return ok({}); }
    const s = await S.get('s'); if (!s || s.exp < now) return ok({ error: 'This practice session has ended.' }, 404);
    if (op === 'delete') { await S.deleteAll(); await S.deleteAlarm(); this.wake(); return ok({ deleted: true }); }
    if (op === 'peek') return ok({ lang: s.lang, open: now - s.seen < 30000 });
    if (op === 'send') { s.step++; if (b.words) { s.words = b.words; s.lang = b.lang; s.wordStep = s.step; } s.message = b.message; await save(s); return ok({}); }
    if (op === 'page') {
      // The page asks every few seconds: write "last seen" at most once in 10 s.
      if (now - s.seen > 10000) { s.seen = now; await save(s); }
      return ok(s.step > b.after ? { step: s.step, language: s.lang, words: s.wordStep > b.after ? s.words : null, message: s.message, ai: !!s.ai } : { step: s.step, ai: !!s.ai });
    }
    if (op === 'add') { s.n++; s.seen = now; s.results.push(Object.assign({ number: s.n }, b)); if (s.results.length > MAX_RESULTS) s.results.shift(); await save(s); this.wake(); return ok({ number: s.n }); }
    if (op === 'results') {
      if (!s.ai) { s.ai = true; await save(s); }
      let cur = s;
      if (s.n <= b.after && b.wait > 0) { await new Promise(res => { const t = setTimeout(res, b.wait * 1000); this.waiting.push(() => { clearTimeout(t); res(); }); }); cur = await S.get('s'); if (!cur) return ok({}, 404); }
      const list = cur.results.filter(r => r.number > b.after).slice(-20);
      return ok({ results: list, next_after: cur.n, page_open: Date.now() - cur.seen < 30000, language: LANGUAGES[cur.lang] ? LANGUAGES[cur.lang][0] : cur.lang });
    }
    return ok({ error: 'Not found' }, 404);
  }
  wake() { const w = this.waiting; this.waiting = []; w.forEach(f => f()); }
  async alarm() { const s = await this.state.storage.get('s'); if (s && s.exp > Date.now()) return this.state.storage.setAlarm(s.exp); await this.state.storage.deleteAll(); }
}
