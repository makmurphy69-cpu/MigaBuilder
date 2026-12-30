/**
 * MigaBuilder's visit counter.
 *
 * A privacy-friendly, cookie-free aggregate page-view and action counter. Pages send
 * a tiny fire-and-forget beacon here on load; this Worker tallies it in a
 * SQLite-backed Durable Object (VisitsStore) and exposes a /stats endpoint the
 * visits.html dashboard reads.
 *
 * Why a Durable Object and not KV: KV's free plan allows only 1,000 writes a day
 * for the whole account. Each visit took 5 writes, so from about 200 visits a
 * day (mid-afternoon UTC) every further visit failed and went uncounted until
 * the allowance reset at 00:00 UTC. A SQLite Durable Object allows 100,000
 * written rows a day for free, and its increments are atomic.
 *
 * The old VISITS_KV binding is only read, once, to copy the existing totals into
 * the Durable Object the first time it starts. It is never written to again.
 *
 * It records aggregate page and action counts, and which kind of site a visit
 * came from ("google", "reddit", "direct"...), only. It does not read, hash,
 * or store visitor IP addresses, cookies, names, emails, content, or device IDs.
 *
 * Deploy steps are in cloudflare-worker/README.md.
 */

const ALLOWED_ORIGINS = [
  'https://migabuilder.com',
  'https://www.migabuilder.com'
];

import { DurableObject } from 'cloudflare:workers';

const MAX_PAGE_NAME_LENGTH = 80;
const RECENT_DAYS = 14;

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: Object.assign({ 'Content-Type': 'application/json' }, corsHeaders(origin))
  });
}

function todayKey(date) {
  return (date || new Date()).toISOString().slice(0, 10); // YYYY-MM-DD, UTC
}

function sanitizePageName(raw) {
  const name = (typeof raw === 'string' ? raw : '').trim() || 'unknown';
  return name.slice(0, MAX_PAGE_NAME_LENGTH).replace(/[^a-zA-Z0-9._/-]/g, '_');
}

// Pages send their file name ("geo-forge.html"). Anything else is counted as "other",
// so a script cannot fill the store (and the stats page) with made-up page names.
function pageKey(raw) {
  let name = sanitizePageName(raw).toLowerCase();
  // Older pages sent the address as typed: "clip-forge" for migabuilder.com/clip-forge.
  if (/^[a-z0-9][a-z0-9-]{0,50}$/.test(name)) name += '.html';
  return /^[a-z0-9][a-z0-9-]{0,50}\.html$/.test(name) ? name : 'other';
}

/**
 * All counters live in one SQLite table inside a single Durable Object instance.
 * Keys keep the names the KV version used ("views:day:2026-12-14", "source:google:index.html", ...).
 */
export class VisitsStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec('CREATE TABLE IF NOT EXISTS counters (key TEXT PRIMARY KEY, value INTEGER NOT NULL)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)');
      const done = this.sql.exec("SELECT value FROM meta WHERE key = 'kv_imported'").toArray();
      if (!done.length) await this.importFromKV(env.VISITS_KV);
    });
  }

  // One-time copy of the totals counted in KV before the move. If KV is
  // unreachable this throws, and the import is tried again on the next start.
  async importFromKV(kv) {
    if (kv) {
      let cursor;
      const names = [];
      do {
        const page = await kv.list({ cursor: cursor });
        page.keys.forEach(k => names.push(k.name));
        cursor = page.list_complete ? null : page.cursor;
      } while (cursor);
      const values = await Promise.all(names.map(n => kv.get(n)));
      this.ctx.storage.transactionSync(() => {
        names.forEach((n, i) => {
          const v = parseInt(values[i] || '0', 10) || 0;
          if (v) this.sql.exec('INSERT INTO counters (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = value + excluded.value', n, v);
        });
      });
    }
    this.sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES ('kv_imported', ?)", new Date().toISOString());
  }

  // Adds several counters in one transaction: [[key, by], ...]
  add(entries) {
    this.ctx.storage.transactionSync(() => {
      for (const [key, by] of entries) {
        this.sql.exec('INSERT INTO counters (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = value + excluded.value', key, by);
      }
    });
  }

  get(keys) {
    const out = {};
    for (const key of keys) {
      const row = this.sql.exec('SELECT value FROM counters WHERE key = ?', key).toArray()[0];
      out[key] = row ? row.value : 0;
    }
    return out;
  }

  // Every counter whose key starts with one of the prefixes: [[key, value], ...]
  list(prefixes) {
    const rows = [];
    for (const prefix of prefixes) {
      // substr() instead of LIKE, so "_" in a key is not a wildcard.
      for (const r of this.sql.exec('SELECT key, value FROM counters WHERE substr(key, 1, ?) = ?', prefix.length, prefix)) rows.push([r.key, r.value]);
    }
    return rows;
  }
}

function store(env) {
  return env.VISITS_STORE.get(env.VISITS_STORE.idFromName('main'));
}

// Where a visit came from, as one coarse source name ("google", "reddit",
// "direct", "migabuilder" for a link inside the site, ...). Pages send only
// the referring site's host name, never its path or query; unknown hosts are
// counted as "other-site" so a script cannot fill the store with made-up names.
const SOURCES = [
  ['migabuilder', /(^|\.)migabuilder\.com$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube/],
  ['gemini', /^gemini\.google\.com$/],
  ['google', /(^|\.)google\.[a-z.]+$|^com\.google\.android/],
  ['bing', /(^|\.)bing\.com$/],
  ['duckduckgo', /(^|\.)duckduckgo\.com$/],
  ['yahoo', /(^|\.)yahoo\.[a-z.]+$/],
  ['yandex', /(^|\.)yandex\.[a-z.]+$/],
  ['baidu', /(^|\.)baidu\.com$/],
  ['ecosia', /(^|\.)ecosia\.org$/],
  ['brave', /(^|\.)search\.brave\.com$/],
  ['chatgpt', /(^|\.)(chatgpt\.com|openai\.com)$/],
  ['perplexity', /(^|\.)perplexity\.ai$/],
  ['claude', /(^|\.)claude\.ai$/],
  ['copilot', /(^|\.)copilot\.microsoft\.com$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\./],
  ['instagram', /(^|\.)instagram\.com$|^com\.instagram\./],
  ['tiktok', /(^|\.)tiktok\.com$|musically|^com\.zhiliaoapp/],
  ['reddit', /(^|\.)reddit\.com$|^com\.reddit\./],
  ['x', /(^|\.)(t\.co|twitter\.com|x\.com)$/],
  ['linkedin', /(^|\.)(linkedin\.com|lnkd\.in)$/],
  ['whatsapp', /(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/],
  ['telegram', /(^|\.)(telegram\.org|t\.me)$|^org\.telegram/],
  ['pinterest', /(^|\.)pinterest\.[a-z.]+$/],
  ['github', /(^|\.)github\.(com|io)$/],
  ['hacker-news', /(^|\.)news\.ycombinator\.com$/],
  ['producthunt', /(^|\.)producthunt\.com$/]
];

function sourceKey(raw) {
  if (raw === undefined || raw === null || raw === '') return 'direct';
  const host = String(raw).toLowerCase().trim().slice(0, 120);
  for (const [name, re] of SOURCES) if (re.test(host)) return name;
  return 'other-site';
}

async function handleHit(request, env, origin) {
  let payload;
  try {
    payload = await request.json();
  } catch (e) {
    payload = {};
  }
  const page = pageKey(payload && payload.page);
  const day = todayKey();

  const entries = [['views:total', 1], ['views:day:' + day, 1], ['views:page:' + page, 1]];
  // Older pages send no "ref" field at all: those visits are not counted by source.
  if (payload && 'ref' in payload) {
    const source = sourceKey(payload.ref);
    entries.push(['source:' + source + ':' + page, 1], ['sourceday:' + day + ':' + source, 1]);
  }
  await store(env).add(entries);

  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

// Steps a tool can report (window.MigaUsage.step), to show where visitors stop.
const STEPS = ['opened', 'sample', 'idea', 'loaded', 'load_failed', 'started', 'quick_started', 'ai_failed', 'finished', 'own_finished', 'played', 'changed', 'saved', 'own_saved', 'converted', 'phone', 'shared', 'youtube', 'rerender'];

async function handleEvent(request, env, origin) {
  let payload;
  try { payload = await request.json(); } catch (e) { payload = {}; }
  const page = pageKey(payload && payload.page);
  const event = sanitizePageName(payload && payload.event).replace(/[/.]/g, '_').slice(0, 40);
  const allowed = ['tool_action', 'helpful_yes', 'helpful_no'].concat(STEPS.map(s => 'step_' + s));
  if (!allowed.includes(event)) return json({ error: 'Unsupported aggregate event.' }, 400, origin);
  // Steps inside a tool are not actions, so they stay out of the actions total.
  const entries = [['events:' + event + ':' + page, 1]];
  if (!event.startsWith('step_')) entries.push(['events:total', 1]);
  await store(env).add(entries);
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

async function handleTestResult(request, env, origin) {
  let payload;
  try { payload = await request.json(); } catch (e) { payload = {}; }

  const correct = Number(payload && payload.correct);
  const questions = Number(payload && payload.questions);
  const highestLevel = Number(payload && payload.highestLevel);
  const length = Number(payload && payload.length);

  if (!Number.isInteger(correct) || !Number.isInteger(questions) ||
      !Number.isInteger(highestLevel) || ![21, 35, 70].includes(length) ||
      questions !== length || correct < 0 || correct > questions ||
      highestLevel < 0 || highestLevel > 7) {
    return json({ error: 'Invalid aggregate test result.' }, 400, origin);
  }

  await store(env).add([
    ['tests:completed', 1],
    ['tests:correct', correct],
    ['tests:questions', questions],
    ['tests:level_total', highestLevel],
    ['tests:length:' + length + ':completed', 1],
    ['tests:length:' + length + ':correct', correct],
    ['tests:length:' + length + ':questions', questions]
  ]);

  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

async function handleTestAverage(request, env, origin) {
  const v = await store(env).get(['tests:completed', 'tests:correct', 'tests:questions', 'tests:level_total']);
  const completed = v['tests:completed'];
  const correct = v['tests:correct'];
  const questions = v['tests:questions'];
  const levelTotal = v['tests:level_total'];

  return json({
    completed,
    averagePercent: questions ? Math.round((correct / questions) * 1000) / 10 : null,
    averageHighestLevel: completed ? Math.round((levelTotal / completed) * 10) / 10 : null,
    minimumForComparison: 5
  }, 200, origin);
}

function recentDayStrings(count) {
  const days = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    days.push(todayKey(d));
  }
  return days;
}

async function handleStats(request, env, origin) {
  const url = new URL(request.url);
  if (env.STATS_KEY && url.searchParams.get('key') !== env.STATS_KEY) {
    return json({ error: 'Missing or incorrect key.' }, 403, origin);
  }

  const days = recentDayStrings(RECENT_DAYS);
  const rows = await store(env).list(['views:', 'events:', 'source:', 'sourceday:']);
  const counts = new Map(rows);
  const viewsByDay = days.map(d => ({ day: d, views: counts.get('views:day:' + d) || 0 }));

  const pageEntries = rows.filter(([k]) => k.startsWith('views:page:'))
    .map(([k, v]) => ({ page: k.slice('views:page:'.length), views: v }));
  pageEntries.sort((a, b) => b.views - a.views);
  const eventEntries = rows.filter(([k]) => k.startsWith('events:') && k !== 'events:total').map(([k, v]) => {
    const parts = k.split(':');
    return { event: parts[1], page: parts.slice(2).join(':'), count: v };
  });
  const sources = rows.filter(([k]) => k.startsWith('source:')).map(([k, v]) => {
    const parts = k.split(':');
    return { source: parts[1], page: parts.slice(2).join(':'), count: v };
  });
  const recent = new Set(days);
  const sourcesByDay = rows.filter(([k]) => k.startsWith('sourceday:') && recent.has(k.split(':')[1])).map(([k, v]) => {
    const parts = k.split(':');
    return { day: parts[1], source: parts[2], count: v };
  });
  const totalViewsRaw = counts.get('views:total');
  const totalActionsRaw = counts.get('events:total');

  return json({
    sources,
    sourcesByDay,
    totalViews: totalViewsRaw || 0,
    totalActions: totalActionsRaw || 0,
    viewsByDay,
    topPages: pageEntries,
    events: eventEntries
  }, 200, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(origin) });
    }
    if (!env.VISITS_STORE) {
      return json({ error: 'Worker is missing the VISITS_STORE Durable Object binding.' }, 500, origin);
    }

    if (url.pathname === '/hit' && request.method === 'POST') {
      if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origin not allowed' }, 403, origin);
      return handleHit(request, env, origin);
    }
    if (url.pathname === '/event' && request.method === 'POST') {
      if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origin not allowed' }, 403, origin);
      return handleEvent(request, env, origin);
    }
    if (url.pathname === '/test-result' && request.method === 'POST') {
      if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origin not allowed' }, 403, origin);
      return handleTestResult(request, env, origin);
    }
    if (url.pathname === '/test-average' && request.method === 'GET') {
      if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origin not allowed' }, 403, origin);
      return handleTestAverage(request, env, origin);
    }
    if (url.pathname === '/stats' && request.method === 'GET') {
      return handleStats(request, env, origin);
    }
    return json({ error: 'Not found' }, 404, origin);
  }
};
