/**
 * Orders from the table to the kitchen, for price pages made with the Website Builder.
 *
 * A guest presses "Send to the kitchen" on the restaurant's own site; the kitchen has kitchen.html open.
 * This Worker passes the order from one to the other and does not store it: the guest only hears "the kitchen has
 * your order" after the kitchen screen has confirmed it. When no screen is open, the guest is told so at once.
 *
 *   POST /<id>              { no, table, items: [{ n, name }], total, wish }
 *                           → 200 { ok: true } | 409 no kitchen screen is open | 504 it did not confirm
 *                           | 409 { error: "sold", sold: [names] } when a dish has run out
 *   GET  /<id>              → { sold: [names] }, so that the price page can cross them out
 *   GET  /<id>?order=no,no  → also { ready: [nos] }: which of these orders can be picked up
 *   GET  /<id> (WebSocket)  the kitchen screen; its first message is { key }. Later: { got: no }, { menu: [names] },
 *                           { sold: name, on: true|false }, { fresh: true } (everything is available again),
 *                           { ready: no, on: true|false, name } (the guest may come and get it), { gone: no } (it was fetched)
 *                           A "ready now" board for the guests sends { board: code } instead of the key. The code is made from the key and only
 *                           gives { t: "board", list: [[no, table]] }: no dishes, no wishes, and a board never counts as a kitchen screen.
 *
 * Kept: the names of the dishes on the menu, which are sold out, and for three hours the random numbers and table names of orders that are ready.
 *
 * The id is on the restaurant's public page. It is made from the secret key (the first 20 letters of SHA-256 in hex), so whoever
 * has the page can send orders but only whoever has the key can read them.
 *
 * Needs a Durable Object binding DESK → class OrderDesk (SQLite storage). See README.md.
 */
const MAX_BYTES = 12000, ANSWER_MS = 8000, PER_MINUTE = 60, MAX_SCREENS = 8, READY_MS = 3 * 36e5;
const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (d, status) => new Response(JSON.stringify(d), { status: status || 200, headers: HEADERS });
const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
const names = l => [...new Set((Array.isArray(l) ? l : []).slice(0, 400).map(n => text(n, 160)).filter(Boolean))];

// Only the fields the screen shows, at a sensible length.
function clean(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.items)) return null;
  const items = o.items.slice(0, 80).map(i => ({ n: Math.max(1, Math.min(99, Math.round(Number(i && i.n)) || 1)), name: text(i && i.name, 160) })).filter(i => i.name);
  const table = text(o.table, 12), no = text(o.no, 40);
  return items.length && table && /^[\w-]{6,40}$/.test(no) ? { no, table, items, total: text(o.total, 40), wish: text(o.wish, 200), wait: !!o.wait } : null;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
    const id = new URL(request.url).pathname.slice(1);
    if (!/^[0-9a-f]{20}$/.test(id)) return json({ ok: false, error: 'not-found' }, 404);
    const stub = env.DESK.get(env.DESK.idFromName(id));
    if (request.headers.get('Upgrade') === 'websocket') return stub.fetch(request);
    if (request.method === 'GET') { const r = await stub.fetch('https://desk/' + id + '?order=' + encodeURIComponent((new URL(request.url).searchParams.get('order') || '').slice(0, 300))); return json(await r.json()); }
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return json({ ok: false, error: 'too-large' }, 413);
    const body = await request.text(); let order = null;
    if (body.length > MAX_BYTES) return json({ ok: false, error: 'too-large' }, 413);
    try { order = clean(JSON.parse(body)); } catch (e) { /* not JSON */ }
    if (!order) return json({ ok: false, error: 'order' }, 400);
    const r = await stub.fetch('https://desk/' + id, { method: 'POST', body: JSON.stringify(order) });
    return json(await r.json(), r.status);
  }
};

export class OrderDesk {
  constructor(state) {
    this.state = state; this.waiting = new Map(); this.times = [];
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // keeps the line open without waking this up
  }
  screens() { return this.state.getWebSockets().filter(w => (w.deserializeAttachment() || {}).ok); }
  boards() { return this.state.getWebSockets().filter(w => (w.deserializeAttachment() || {}).board); }
  async board() { return JSON.stringify({ t: 'board', list: (await this.kept('ready')).filter(r => r[2] && Date.now() - r[1] < READY_MS).map(r => [r[0], r[2]]) }); }
  async kept(k) { return (await this.state.storage.get(k)) || []; }
  async fetch(request) {
    const answer = (d, status) => new Response(JSON.stringify(d), { status: status || 200 });
    if (request.headers.get('Upgrade') === 'websocket') {
      if (this.state.getWebSockets().length >= MAX_SCREENS * 2) return answer({ ok: false }, 429);
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server); server.serializeAttachment({ id: new URL(request.url).pathname.slice(1) });
      return new Response(null, { status: 101, webSocket: client });
    }
    const sold = await this.kept('sold'); if (request.method === 'GET') { const ask = (new URL(request.url).searchParams.get('order') || '').split(',').slice(0, 6); return answer({ ok: true, sold, ready: (await this.kept('ready')).filter(r => Date.now() - r[1] < READY_MS && ask.includes(r[0])).map(r => r[0]) }); }
    const order = await request.json(), out = order.items.map(i => i.name).filter(n => sold.includes(n)), now = Date.now(), open = this.screens();
    if (!open.length) return answer({ ok: false, error: 'closed' }, 409);
    if (out.length) return answer({ ok: false, error: 'sold', sold: out }, 409);
    this.times = this.times.filter(t => now - t < 60000); if (this.times.length >= PER_MINUTE) return answer({ ok: false, error: 'busy' }, 429); this.times.push(now);
    const seen = new Promise(ok => { const t = setTimeout(() => { this.waiting.delete(order.no); ok(false); }, ANSWER_MS); this.waiting.set(order.no, () => { clearTimeout(t); this.waiting.delete(order.no); ok(true); }); });
    open.forEach(w => { try { w.send(JSON.stringify({ t: 'order', order })); } catch (e) { /* just closed */ } });
    return await seen ? answer({ ok: true }) : answer({ ok: false, error: 'silent' }, 504);
  }
  async webSocketMessage(ws, m) {
    let d = null; try { d = String(m).length < 80000 && JSON.parse(m); } catch (e) { return; } if (!d || typeof d !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (!me.ok) {
      if (me.board) return;
      if (d.board) { const code = await this.state.storage.get('board'); if (!code || d.board !== code || this.boards().length >= MAX_SCREENS) return ws.close(4003, 'key'); ws.serializeAttachment({ id: me.id, board: true }); return ws.send(await this.board()); }
      const key = String(d.key || ''); if (await hex(key) !== me.id || this.screens().length >= MAX_SCREENS) return ws.close(4003, 'key');
      const code = await hex('board:' + key); if (await this.state.storage.get('board') !== code) await this.state.storage.put('board', code);
      ws.serializeAttachment({ id: me.id, ok: true }); return ws.send(JSON.stringify({ t: 'ready', menu: await this.kept('menu'), sold: await this.kept('sold') }));
    }
    if (d.got && this.waiting.has(d.got)) this.waiting.get(d.got)();
    if (typeof d.ready === 'string') { if (/^[\w-]{6,40}$/.test(d.ready)) { const l = (await this.kept('ready')).filter(r => r[0] !== d.ready && Date.now() - r[1] < READY_MS); if (d.on) l.push([d.ready, Date.now(), text(d.name, 12)]); await this.state.storage.put('ready', l.slice(-300)); await this.tell(); } return; }
    if (typeof d.gone === 'string') { const l = await this.kept('ready'), r = l.find(x => x[0] === d.gone); if (r && r[2]) { r[2] = ''; await this.state.storage.put('ready', l); await this.tell(); } return; } // the guest's own page still says it
    if (Array.isArray(d.menu)) await this.state.storage.put('menu', names(d.menu));
    else if (d.fresh) await this.state.storage.put('sold', []);
    else if (typeof d.sold === 'string') { const n = text(d.sold, 160), l = (await this.kept('sold')).filter(x => x !== n); await this.state.storage.put('sold', names(d.on ? l.concat(n) : l)); }
    else return;
    const now = JSON.stringify({ t: 'menu', menu: await this.kept('menu'), sold: await this.kept('sold') }); this.screens().forEach(w => { try { w.send(now); } catch (e) { /* just closed */ } });
  }
  async tell() { const now = await this.board(); this.boards().forEach(w => { try { w.send(now); } catch (e) { /* just closed */ } }); }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch (e) { /* closed */ } }
}
