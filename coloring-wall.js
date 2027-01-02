/* Coloring Forge: a class wall. One picture is cut into pieces, every child colours a piece on their own phone or tablet, and the
 * teacher's screen shows the whole picture growing.
 *   ColoringWall.host(page, { done(canvas) })   the big screen; page = { cv | lines: black lines on white, label }
 *                                               canvas.film: small pictures of the wall while it grew, without names
 *                                               canvas.tiles: [{ name, part, done }], every piece in order
 *                                               canvas.kids: [{ name, parts: [[x, y, w, h], …] }], who coloured which part, from 0 to 1
 *       { from: record }                      goes on with a wall that was saved
 *   ColoringWall.saved() / .reopen(id) / .forget(id)   walls to go on with, kept in this browser
 *   ColoringWall.toFile(id) / .fromFile(file)          the same wall on another computer
 *   ColoringWall.join(code)                     a child's screen (opened by coloring-forge.html?wall=CODE)
 * The devices are linked directly with miga-class.js, like the class quiz. The teacher's screen keeps the colours, so a child who
 * loses the connection gets the same piece back with the same name. */
(function () {
  'use strict';
  const T = (s, m) => { s = window.I18N ? I18N.tr(s) : s; Object.keys(m || {}).forEach(k => { s = s.split('{' + k + '}').join(m[k]); }); return s; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const here = document.currentScript.src, M = 8, SIZES = { 4: [2, 2], 6: [2, 3], 9: [3, 3], 12: [3, 4], 16: [4, 4], 20: [4, 5], 24: [4, 6], 30: [5, 6] };
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });
  const ready = async () => { if (!window.MigaClass) await load(new URL('miga-class.js', here).href); await MigaClass.ready(); };
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const CSS = '.cw{border:0;padding:0;margin:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;background:#d9dde2;color:#16202b;font:16px/1.45 "IBM Plex Sans",system-ui,sans-serif}.cw[open]{display:flex;flex-wrap:wrap}.cw *{box-sizing:border-box}.cw [hidden]{display:none!important}' +
    '.cw button,.cw select,.cw input{font:600 16px "IBM Plex Sans",system-ui,sans-serif;border:2px solid #16202b;background:#fff;color:#16202b;border-radius:10px;min-height:44px;padding:6px 14px}.cw button{cursor:pointer}.cw button.go{background:#e2a63b}.cw :focus-visible{outline:3px solid #1f5a7a;outline-offset:1px}' +
    '.cw-side{flex:1 1 280px;max-width:380px;padding:18px;display:flex;flex-direction:column;gap:12px;overflow:auto;max-height:100%}.cw-side h2{margin:0;font-size:24px}.cw-side p{margin:0}.cw-code{font:700 34px "IBM Plex Mono",monospace;letter-spacing:.1em;background:#fff;border-radius:10px;padding:6px 14px;text-align:center}.cw-qr{background:#fff;border-radius:10px;padding:12px;align-self:flex-start;line-height:0}.cw-row{display:flex;gap:8px;flex-wrap:wrap}' +
    '.cw-stage{flex:3 1 320px;min-height:60vh;display:grid;place-items:center;padding:12px;min-width:0}.cw-pic{position:relative;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.25);line-height:0}.cw-pic>canvas{position:absolute;inset:0;width:100%;height:100%}.cw-pic>canvas+canvas{mix-blend-mode:multiply}' +
    '.cw-grid{position:absolute;inset:0;display:grid}.cw-grid button{all:unset;box-sizing:border-box;border:1px dashed rgba(22,32,43,.35);display:flex;align-items:flex-end;justify-content:center;padding:4px;min-width:0;line-height:1.2;cursor:default}.cw-grid span{font:700 13px "IBM Plex Sans",sans-serif;background:rgba(255,255,255,.88);border-radius:99px;padding:3px 9px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cw-grid .off{cursor:pointer}.cw-grid .off span{background:#f6d4cc}.cw-grid .ok{border-color:transparent}.cw-grid .ok span{background:#d5edda}.cw.clean .cw-grid{display:none}' +
    '.cw-kid{margin:auto;padding:24px;max-width:440px;width:100%;display:grid;gap:14px}.cw-kid h2{margin:0;font-size:28px}.cw-kid p{margin:0}.cw-kid input{width:100%;font-size:20px}@media(max-width:700px){.cw{overflow:auto}.cw-side{max-width:none;max-height:none}.cw-qr img,.cw-qr canvas{width:150px;height:150px}}';
  function dialog(label) {
    if (!document.getElementById('cw-css')) { const s = document.createElement('style'); s.id = 'cw-css'; s.textContent = CSS; document.head.appendChild(s); }
    const d = document.createElement('dialog'); d.className = 'cw'; d.setAttribute('aria-label', label); d.addEventListener('close', () => d.remove()); document.body.appendChild(d); d.showModal(); return d;
  }
  // Pictures are too large for one message, so they go in parts.
  const post = (link, o) => { const t = JSON.stringify(o); for (let i = 0; i < t.length; i += 12000) link.send({ t: 'part', part: t.slice(i, i + 12000), end: i + 12000 >= t.length }); };
  function reader(fn) { let box = '', queue = Promise.resolve(); return m => { if (typeof m.part !== 'string' || box.length > 4e7) return; box += m.part; if (!m.end) return; const t = box; box = ''; queue = queue.then(() => fn(JSON.parse(t))).catch(() => {}); }; }
  async function picture(u) { if (!/^data:image\/png;base64,[\w+/=]+$/.test(u)) throw new Error('bad picture'); const b = await createImageBitmap(await (await fetch(u)).blob()), c = make(b.width, b.height); c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0); return c; }

  /* Walls that are not finished yet: the picture, the colours, and whose piece is whose. */
  const KEEP = 'class-walls', png = c => new Promise(ok => c.toBlob(ok, 'image/png'));
  const walls = async () => (window.MigaStore && await MigaStore.get(KEEP)) || [];
  let line = Promise.resolve(); const change = fn => (line = line.then(async () => window.MigaStore ? !!await MigaStore.set(KEEP, fn(await walls()).slice(0, 8)) : false).catch(() => false));
  const forget = id => change(l => l.filter(w => w.id !== id));
  async function reopen(id) { const w = (await walls()).find(x => x.id === id); if (!w) return null; const b = await createImageBitmap(w.src), c = make(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); return { page: { cv: c, label: w.label }, from: w }; }

  // A saved wall as one file. The pictures are written as text, so that it is a plain JSON file.
  const asText = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  async function toFile(id) { const w = (await walls()).find(x => x.id === id); if (!w) return null; return new Blob([JSON.stringify(Object.assign({ app: 'migabuilder-class-wall', version: 1 }, w, { src: await asText(w.src), paint: await asText(w.paint), film: await Promise.all((w.film || []).map(asText)) }))], { type: 'application/json' }); }
  async function fromFile(file) { // 'ok', 'old' when this browser has a newer one, 'bad' when it is something else
    try {
      if (file.size > 60e6) return 'bad'; const d = JSON.parse(await file.text()), PIC = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
      if (d.app !== 'migabuilder-class-wall' || !/^w[a-z0-9]{4,20}$/.test(d.id) || !Array.isArray(d.tiles) || d.tiles.length < 2 || d.tiles.length > 60 || ![d.src, d.paint, d.thumb].every(x => PIC.test(x))) return 'bad';
      const blob = async t => { const b = await (await fetch(t)).blob(), i = await createImageBitmap(b); if (i.width * i.height > 6e7) throw 0; return b; }, w = { id: d.id, label: String(d.label || '').slice(0, 80), at: +d.at || Date.now(), src: await blob(d.src), paint: await blob(d.paint), thumb: d.thumb, tiles: d.tiles.map(t => ({ name: String((t && t.name) || '').slice(0, 24), done: !!(t && t.done) })), film: [] };
      for (const f of (Array.isArray(d.film) ? d.film : []).slice(0, 100)) { if (!PIC.test(f)) return 'bad'; w.film.push(await blob(f)); }
      const have = (await walls()).find(x => x.id === w.id); if (have && have.at >= w.at) return 'old';
      return await change(l => [w].concat(l.filter(x => x.id !== w.id))) ? 'ok' : 'bad';
    } catch (e) { return 'bad'; }
  }

  /* ---- the big screen ---- */
  async function host(page, o) {
    const src = page.lines || page.cv, d = dialog(T('Class wall')); let room = null, tiles = [], cols = 0, rows = 0, tw = 0, th = 0, paint = null, lines = null, dirty = false, picture0 = null, gap = 4000, shot = 0, soon = 0; const from = o && o.from, id = from ? from.id : 'w' + Date.now().toString(36), film = from && from.film ? from.film.slice() : [], free = t => !t.who && !t.was && !t.done;
    d.innerHTML = '<div class="cw-side"><h2>🧩 ' + esc(T('Class wall')) + '</h2><div class="cw-start"><p>' + esc(T('The picture is cut into pieces. Every child colours one on their own phone or tablet, and here you see the whole picture grow.')) + '</p><p><label>' + esc(T('How many pieces?')) + ' <select>' + Object.keys(SIZES).map(n => '<option' + (n === '12' ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></p><p class="cw-row"><button type="button" class="go" data-a="start">' + esc(T('Start the wall')) + '</button><button type="button" data-a="close">' + esc(T('Close')) + '</button></p></div>' +
      '<div class="cw-on" hidden><p>' + esc(T('Scan the code, or open this page and type the letters:')) + '</p><p><b class="cw-url" data-no-i18n></b></p><div class="cw-code" data-no-i18n></div><div class="cw-qr" aria-hidden="true"></div><p class="cw-say" role="status"></p><p class="cw-row"><button type="button" data-a="look">' + esc(T('Hide the names')) + '</button><button type="button" data-a="list">' + esc(T('📋 Print who has which piece')) + '</button><button type="button" class="go" data-a="done">' + esc(T('✓ Finish the picture')) + '</button><button type="button" data-a="later">' + esc(T('💾 Save for the next lesson')) + '</button></p><p><small>' + esc(T('Tap a piece with a red name to give it to someone else.')) + '</small></p></div></div>' +
      '<div class="cw-stage"><div class="cw-pic"></div></div>';
    const $ = s => d.querySelector(s), box = $('.cw-pic');
    const fit = () => { const st = $('.cw-stage').getBoundingClientRect(), k = Math.min((st.width - 24) / src.width, ((innerWidth > 700 ? innerHeight : Math.max(st.height, innerHeight * .8)) - 24) / src.height); box.style.width = src.width * k + 'px'; box.style.height = src.height * k + 'px'; };
    const plain = make(src.width, src.height); plain.getContext('2d').drawImage(src, 0, 0); box.append(plain); fit(); window.addEventListener('resize', fit); d.addEventListener('close', () => window.removeEventListener('resize', fit));
    const names = () => { const g = $('.cw-grid'); tiles.forEach((t, i) => { const b = g.children[i], off = !t.done && (t.who ? !t.who.online : !!t.was), name = t.who ? t.who.name : t.was; b.className = t.done ? 'ok' : off ? 'off' : ''; b.innerHTML = name ? '<span>' + (t.done ? '✓ ' : '') + esc(name) + '</span>' : ''; b.tabIndex = off ? 0 : -1; });
      const kids = room.students.size, ok = tiles.filter(t => t.done).length; $('.cw-say').textContent = ok === tiles.length ? T('🎉 Every piece is finished!') : T('Children: {kids} · {done} of {all} pieces finished', { kids, done: ok, all: tiles.length }); };
    function give(st) {
      let t = tiles.find(x => x.who === st && !x.done); if (!t) { const n = st.name.toLowerCase(); t = tiles.find(x => !x.who && !x.done && (x.was || '').toLowerCase() === n) || tiles.find(free); if (t) { t.who = st; t.was = st.name; } } if (!t) { st.link.send({ t: 'full' }); return names(); }
      const l = make(tw + 2 * M, th + 2 * M), g = l.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, l.width, l.height); g.drawImage(lines, t.x - M, t.y - M, l.width, l.height, 0, 0, l.width, l.height); g.strokeStyle = '#16202b'; g.lineWidth = 4; g.strokeRect(2, 2, l.width - 4, l.height - 4); // a frame, so the colour stays in the piece
      const p = make(l.width, l.height), h = p.getContext('2d'); h.fillStyle = '#fff'; h.fillRect(0, 0, p.width, p.height); h.drawImage(paint, t.x, t.y, tw, th, M, M, tw, th);
      post(st.link, { lines: l.toDataURL('image/png'), paint: p.toDataURL('image/png') }); names();
    }
    async function begin() {
      const n = from ? from.tiles.length : +$('select').value, wide = src.width > src.height; [cols, rows] = wide ? SIZES[n].slice().reverse() : SIZES[n];
      const k = Math.min(Math.sqrt(11e6 / (src.width * src.height)), 1100 / Math.max(src.width / cols, src.height / rows)); tw = Math.round(src.width * k / cols); th = Math.round(src.height * k / rows);
      $('[data-a=start]').disabled = true; try { await ready(); } catch (e) { $('.cw-start p').textContent = T('Could not load. Check the internet connection.'); $('[data-a=start]').disabled = false; return; }
      if (!d.open) return; lines = make(tw * cols, th * rows); paint = make(lines.width, lines.height); const lg = lines.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(src, 0, 0, lines.width, lines.height); const pg = paint.getContext('2d'); pg.fillStyle = '#fff'; pg.fillRect(0, 0, paint.width, paint.height);
      tiles = Array.from({ length: n }, (_, i) => ({ x: i % cols * tw, y: (i / cols | 0) * th, who: null, was: from ? from.tiles[i].name : '', done: !!(from && from.tiles[i].done) }));
      if (from) { const b = await createImageBitmap(from.paint); pg.drawImage(b, 0, 0, paint.width, paint.height); }
      const grid = document.createElement('div'); grid.className = 'cw-grid'; grid.style.gridTemplate = 'repeat(' + rows + ',minmax(0,1fr))/repeat(' + cols + ',minmax(0,1fr))'; grid.innerHTML = tiles.map(() => '<button type="button"></button>').join('');
      if (!film.length) snap(); box.replaceChildren(paint, lines, grid); $('.cw-start').hidden = true; $('.cw-on').hidden = false;
      grid.onclick = e => { const i = [...grid.children].indexOf(e.target.closest('button')), t = tiles[i]; if (!t || t.done || (t.who ? t.who.online : !t.was)) return; if (confirm(T('Give the piece of {name} to someone else? The colours stay.', { name: t.who ? t.who.name : t.was }))) { t.who = null; t.was = ''; dirty = true; const w = [...room.students.values()].find(s => s.waits && s.online); if (w) { w.waits = false; give(w); } names(); } };
      const readers = new Map();
      room = MigaClass.host({
        onJoin: st => give(st), onLeave: names,
        onMessage: (st, m) => {
          if (m.t === 'more') { if (tiles.some(free)) give(st); else { st.waits = true; st.link.send({ t: 'full' }); } return; }
          if (m.t === 'again') { const t = tiles.filter(x => x.who === st).pop(); if (t) { t.done = false; give(st); } return; }
          if (m.t === 'done') { const t = tiles.find(x => x.who === st && !x.done); if (t) t.done = dirty = true; names(); st.link.send({ t: 'thanks', more: tiles.some(free) }); return; }
          if (!readers.has(st)) readers.set(st, reader(async q => { const t = tiles.find(x => x.who === st && !x.done); if (!t) return; const c = await picture(q.img), g = paint.getContext('2d'); g.save(); g.beginPath(); g.rect(t.x, t.y, tw, th); g.clip(); g.drawImage(c, t.x - M + (q.x | 0), t.y - M + (q.y | 0)); g.restore(); dirty = true; snap(); }));
          readers.get(st)(m);
        }
      });
      const url = location.origin + location.pathname, link = url + '?wall=' + room.code; $('.cw-url').textContent = url.replace(/^https?:\/\//, '') + '?wall'; $('.cw-code').textContent = room.code;
      const qr = $('.cw-qr'), draw = () => { try { new window.QRCode(qr, { text: link, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qr.remove(); } }; if (window.QRCode) draw(); else load('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(draw, () => qr.remove());
      names(); fit(); const every = setInterval(() => { if (dirty) keep(); }, 30000); d.addEventListener('close', () => clearInterval(every)); // so that a closed window does not cost the lesson
    }
    // A small picture every few seconds in which something was coloured, for the film of the wall. When there are many, every second one goes.
    function snap() {
      const left = shot + gap - Date.now(); if (left > 0) { if (!soon) soon = setTimeout(() => { soon = 0; if (d.open) snap(); }, left); return; }
      shot = Date.now(); const k = Math.min(1, 720 / Math.max(src.width, src.height)), c = make(Math.round(src.width * k), Math.round(src.height * k)), g = c.getContext('2d'); g.drawImage(paint, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.drawImage(src, 0, 0, c.width, c.height);
      c.toBlob(b => { if (!b) return; film.push(b); if (film.length > 90) { film.splice(0, film.length, ...film.filter((x, i) => i % 2 === 0)); gap *= 2; } }, 'image/jpeg', .8);
    }
    async function keep() {
      dirty = false; const w = { id, label: page.label || '', at: Date.now(), src: picture0 = picture0 || await png(plain), paint: await png(paint), tiles: tiles.map(t => ({ name: t.who ? t.who.name : t.was, done: t.done })), film: film.slice() }, s = make(120, Math.round(120 * src.height / src.width)); s.getContext('2d').drawImage(result(), 0, 0, s.width, s.height); w.thumb = s.toDataURL('image/jpeg', .7);
      const ok = await change(l => [w].concat(l.filter(x => x.id !== id))); if (!ok) dirty = true; return ok;
    }
    async function later(b) {
      b.disabled = true; if (!await keep()) { b.disabled = false; $('.cw-say').textContent = T('This browser could not save the picture. Finish it instead.'); return; }
      const r = room; r.broadcast({ t: 'pause' }); setTimeout(() => r.close(), 1500); d.close(); if (o && o.kept) o.kept();
    }
    // Who coloured what. A child can have several pieces; pieces from an earlier lesson only have a name, and go to the child who has it today.
    function kids() {
      const l = [], s = make(24, 24), g = s.getContext('2d', { willReadFrequently: true }), used = t => { g.drawImage(paint, t.x, t.y, tw, th, 0, 0, 24, 24); return g.getImageData(0, 0, 24, 24).data.some(v => v < 245); };
      tiles.slice().sort((a, b) => !a.who - !b.who).forEach(t => { const name = t.who ? t.who.name : t.was; if (!name || !used(t)) return; let k = l.find(x => t.who ? x.who === t.who : x.name.toLowerCase() === name.toLowerCase()); if (!k) l.push(k = { who: t.who, name, parts: [] }); k.parts.push([t.x / paint.width, t.y / paint.height, tw / paint.width, th / paint.height]); });
      return l.map(k => ({ name: k.name, parts: k.parts }));
    }
    const pieces = () => tiles.map(t => ({ name: t.who ? t.who.name : t.was, done: t.done, part: [t.x / paint.width, t.y / paint.height, tw / paint.width, th / paint.height] }));
    function result() { const c = make(src.width, src.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(paint, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.drawImage(src, 0, 0);
      const b = make(paint.width, paint.height), h = b.getContext('2d'); h.drawImage(paint, 0, 0); h.globalCompositeOperation = 'multiply'; h.drawImage(lines, 0, 0); c.big = b; c.film = film.slice(); c.kids = kids(); c.tiles = pieces(); return c; } // big: as sharp as the children painted it, for printing large
    d.addEventListener('cancel', e => { if (room) { e.preventDefault(); finish(); } });
    function finish() { if (tiles.some(t => t.who && !t.done && t.who.online) && !confirm(T('Some children are still colouring. Finish anyway?'))) return; const c = result(), r = room; dirty = false; forget(id).then(() => o && o.kept && o.kept()); r.broadcast({ t: 'bye' }); setTimeout(() => r.close(), 1500); d.close(); // the goodbye must arrive before the link closes
      if (o && o.done) o.done(c); }
    d.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a; if (k === 'start') begin(); else if (k === 'close') d.close(); else if (k === 'look') { const on = d.classList.toggle('clean'); a.textContent = T(on ? 'Show the names' : 'Hide the names'); } else if (k === 'list') { if (!list(result(), pieces(), page.label)) $('.cw-say').textContent = T('Your browser blocked the new window. Allow it for this page and try again.'); } else if (k === 'later') later(a); else finish(); });
    if (from) { $('.cw-start p').textContent = T('The colours are back. Children who type the same name as last time get their own piece again.'); $('select').closest('p').hidden = true; $('[data-a=start]').textContent = T('Go on with the wall'); }
    return d;
  }

  /* On paper, for whoever takes the class next: the picture with a number on every piece, and whose it is. */
  function list(pic, tiles, label) {
    const w = window.open('', '_blank'); if (!w) return false; const k = Math.min(1, 1500 / Math.max(pic.width, pic.height)), c = make(Math.round(pic.width * k), Math.round(pic.height * k)), g = c.getContext('2d'), lang = (window.I18N && I18N.getLang && I18N.getLang()) || 'en', pc = v => +(v * 100).toFixed(3) + '%'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height);
    const wide = pic.width > pic.height, title = T('Who has which piece'), done = tiles.filter(t => t.done).length;
    w.document.open(); w.document.write('<!DOCTYPE html><html lang="' + esc(lang) + '"' + (lang === 'ar' ? ' dir="rtl"' : '') + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>body{font:15px/1.4 system-ui,sans-serif;color:#16202b;margin:20px auto;max-width:800px;padding:0 14px}h1{font-size:23px;margin:0}p{margin:2px 0 10px}.pic{position:relative;margin:0 auto 14px;direction:ltr;width:' + (wide ? '100%' : 'min(100%,' + Math.round(480 * pic.width / pic.height) + 'px)') + '}.pic img{display:block;width:100%}.pic div{position:absolute;box-sizing:border-box;border:1.5px solid #16202b;display:flex;align-items:center;justify-content:center;overflow:hidden}.pic span{background:#fff;border:1.5px solid #16202b;border-radius:99px;padding:0 7px;font-weight:700;font-size:14px}ol{list-style:none;margin:0;padding:0;columns:' + (tiles.length > 8 ? 2 : 1) + ';column-gap:26px}@media screen and (max-width:560px){ol{columns:1}}li{display:flex;gap:10px;align-items:center;border-bottom:1px solid #c9ced4;padding:6px 0;break-inside:avoid}li b{min-width:26px;text-align:end}li span{flex:1;min-width:0;overflow-wrap:anywhere}li i{font-style:normal;white-space:nowrap}.no{color:#5b6672}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{body{margin:0;max-width:none}}@page{margin:14mm}</style></head><body><h1>' + esc(title) + '</h1><p>' + esc([label, new Date().toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }), T('{done} of {all} pieces finished', { done, all: tiles.length })].filter(Boolean).join(' · ')) + '</p><div class="pic"><img alt="" src="' + c.toDataURL('image/jpeg', .88) + '">' +
      tiles.map((t, i) => '<div style="left:' + pc(t.part[0]) + ';top:' + pc(t.part[1]) + ';width:' + pc(t.part[2]) + ';height:' + pc(t.part[3]) + '"><span>' + (i + 1) + '</span></div>').join('') + '</div><ol>' + tiles.map((t, i) => '<li><b>' + (i + 1) + '</b>' + (t.name ? '<span>' + esc(t.name) + '</span><i>' + esc(t.done ? T('✓ finished') : T('☐ not finished')) + '</i>' : '<span class="no">' + esc(T('nobody yet')) + ' ______________</span>') + '</li>').join('') + '</ol></body></html>');
    w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch (e) { /* closed again */ } }, 400); return true;
  }

  /* ---- a child's screen ---- */
  function join(code) {
    const d = dialog(T('Class wall')), box = document.createElement('div'); box.className = 'cw-kid'; d.appendChild(box); d.addEventListener('cancel', e => e.preventDefault());
    let link = null, name = ''; try { name = localStorage.getItem('miga-class-name') || ''; } catch (e) { /* private window */ }
    const buttons = l => '<p class="cw-row" style="display:flex;gap:8px;flex-wrap:wrap">' + l.map(b => '<button type="button" data-k="' + b[0] + '"' + (b[2] ? ' class="go"' : '') + '>' + esc(T(b[1])) + '</button>').join('') + '</p>';
    const say = (t, sub, l) => { box.innerHTML = '<h2>' + esc(t) + '</h2><p role="status">' + esc(sub || '') + '</p>' + (l ? buttons(l) : ''); };
    function form(msg) {
      box.innerHTML = '<h2>🧩 ' + esc(T('Colour a piece of the big picture')) + '</h2>' + (msg ? '<p role="alert"><b>' + esc(msg) + '</b></p>' : '') + '<label>' + esc(T('Code on the big screen')) + '<input data-f="code" maxlength="10" autocomplete="off" value="' + esc(code || '') + '"></label><label>' + esc(T('Your name')) + '<input data-f="name" maxlength="24" autocomplete="nickname" value="' + esc(name) + '"></label>' + buttons([['join', 'Join', 1]]);
      box.querySelector(code ? '[data-f=name]' : '[data-f=code]').focus();
    }
    async function go() {
      code = box.querySelector('[data-f=code]').value.trim(); name = box.querySelector('[data-f=name]').value.trim(); if (!name) return form(T('Type your name.')); if (code.length < 8) return form(T('Type the 8 letters from the big screen.'));
      try { localStorage.setItem('miga-class-name', name); } catch (e) { /* private window */ } say(T('Connecting…'));
      try { await ready(); } catch (e) { return form(T('Could not load. Check the internet connection.')); }
      let inside = false;
      const got = reader(async q => {
        const p = { cv: await picture(q.lines), paint: await picture(q.paint), painted: true, label: '', part: true }; say(T('Your piece of the picture')); inside = true;
        ColoringPaint.open(p, { part: true, piece: x => post(link, x), closed: () => { inside = false; if (link.over) return; if (link.dead) return lost(); link.send({ t: 'done' }); say(T('Your piece is on the wall!'), T('Look at the big screen.')); } });
      });
      const lost = () => { say(T('The connection was lost.'), T('Your colours are safe on the big screen. Join again with the same name.'), [['form', 'Join again', 1]]); };
      if (link) link.close(); const mine = link = MigaClass.join(code, name, {
        onStatus: (t, k) => { if (k === 'bad') form(T(t)); else { const p = box.querySelector('[role=status]'); if (p && !inside && !/^Connected/.test(t)) p.textContent = T(t); } },
        onClose: () => { if (mine.over) return; mine.dead = true; if (!inside) lost(); },
        onMessage: m => {
          if (m.t === 'part') got(m); else if (m.t === 'full') say(T('All the pieces are taken.'), T('Look at the big screen. If a piece becomes free, you get it.'));
          else if (m.t === 'thanks') say(T('🎉 Your piece is on the wall!'), T('Look at the big screen.'), [['again', 'Go on with my piece']].concat(m.more ? [['more', 'Colour one more piece', 1]] : []));
          else if (m.t === 'pause') { mine.over = true; if (inside) ColoringPaint.close(); say(T('💾 The picture is saved for the next lesson.'), T('Next time, join with the same name and you get your piece back.'), [['close', 'Close', 1]]); }
          else if (m.t === 'bye') { if (mine.over) return; mine.over = true; if (inside) ColoringPaint.close(); say(T('🎉 The big picture is finished!'), T('Thank you for colouring.'), [['close', 'Close', 1]]); }
        }
      });
    }
    box.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; if (k === 'join') go(); else if (k === 'form') form(); else if (k === 'close') { if (link) link.close(); d.close(); } else { link.send({ t: k }); say(T('One moment…')); } });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) go(); }); form(); return d;
  }
  window.ColoringWall = { host, join, list, saved: walls, reopen, forget, toFile, fromFile };
})();
