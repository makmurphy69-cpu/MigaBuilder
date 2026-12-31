/* Coloring Forge: a class wall. One picture is cut into pieces, every child colours a piece on their own phone or tablet, and the
 * teacher's screen shows the whole picture growing.
 *   ColoringWall.host(page, { done(canvas) })   the big screen; page = { cv | lines: black lines on white, label }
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

  /* ---- the big screen ---- */
  async function host(page, o) {
    const src = page.lines || page.cv, d = dialog(T('Class wall')); let room = null, tiles = [], cols = 0, rows = 0, tw = 0, th = 0, paint = null, lines = null;
    d.innerHTML = '<div class="cw-side"><h2>🧩 ' + esc(T('Class wall')) + '</h2><div class="cw-start"><p>' + esc(T('The picture is cut into pieces. Every child colours one on their own phone or tablet, and here you see the whole picture grow.')) + '</p><p><label>' + esc(T('How many pieces?')) + ' <select>' + Object.keys(SIZES).map(n => '<option' + (n === '12' ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></p><p class="cw-row"><button type="button" class="go" data-a="start">' + esc(T('Start the wall')) + '</button><button type="button" data-a="close">' + esc(T('Close')) + '</button></p></div>' +
      '<div class="cw-on" hidden><p>' + esc(T('Scan the code, or open this page and type the letters:')) + '</p><p><b class="cw-url" data-no-i18n></b></p><div class="cw-code" data-no-i18n></div><div class="cw-qr" aria-hidden="true"></div><p class="cw-say" role="status"></p><p class="cw-row"><button type="button" data-a="look">' + esc(T('Hide the names')) + '</button><button type="button" class="go" data-a="done">' + esc(T('✓ Finish the picture')) + '</button></p><p><small>' + esc(T('Tap a piece with a red name to give it to someone else.')) + '</small></p></div></div>' +
      '<div class="cw-stage"><div class="cw-pic"></div></div>';
    const $ = s => d.querySelector(s), box = $('.cw-pic');
    const fit = () => { const st = $('.cw-stage').getBoundingClientRect(), k = Math.min((st.width - 24) / src.width, ((innerWidth > 700 ? innerHeight : Math.max(st.height, innerHeight * .8)) - 24) / src.height); box.style.width = src.width * k + 'px'; box.style.height = src.height * k + 'px'; };
    const plain = make(src.width, src.height); plain.getContext('2d').drawImage(src, 0, 0); box.append(plain); fit(); window.addEventListener('resize', fit); d.addEventListener('close', () => window.removeEventListener('resize', fit));
    const names = () => { const g = $('.cw-grid'); tiles.forEach((t, i) => { const b = g.children[i], off = t.who && !t.who.online && !t.done; b.className = t.done ? 'ok' : off ? 'off' : ''; b.innerHTML = t.who ? '<span>' + (t.done ? '✓ ' : '') + esc(t.who.name) + '</span>' : ''; b.tabIndex = off ? 0 : -1; });
      const kids = room.students.size, ok = tiles.filter(t => t.done).length; $('.cw-say').textContent = ok === tiles.length ? T('🎉 Every piece is finished!') : T('{kids} children · {done} of {all} pieces finished', { kids, done: ok, all: tiles.length }); };
    function give(st) {
      let t = tiles.find(x => x.who === st && !x.done); if (!t) { t = tiles.find(x => !x.who); if (t) t.who = st; } if (!t) { st.link.send({ t: 'full' }); return names(); }
      const l = make(tw + 2 * M, th + 2 * M), g = l.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, l.width, l.height); g.drawImage(lines, t.x - M, t.y - M, l.width, l.height, 0, 0, l.width, l.height); g.strokeStyle = '#16202b'; g.lineWidth = 4; g.strokeRect(2, 2, l.width - 4, l.height - 4); // a frame, so the colour stays in the piece
      const p = make(l.width, l.height), h = p.getContext('2d'); h.fillStyle = '#fff'; h.fillRect(0, 0, p.width, p.height); h.drawImage(paint, t.x, t.y, tw, th, M, M, tw, th);
      post(st.link, { lines: l.toDataURL('image/png'), paint: p.toDataURL('image/png') }); names();
    }
    async function begin() {
      const n = +$('select').value, wide = src.width > src.height; [cols, rows] = wide ? SIZES[n].slice().reverse() : SIZES[n];
      const k = Math.min(Math.sqrt(11e6 / (src.width * src.height)), 1100 / Math.max(src.width / cols, src.height / rows)); tw = Math.round(src.width * k / cols); th = Math.round(src.height * k / rows);
      $('[data-a=start]').disabled = true; try { await ready(); } catch (e) { $('.cw-start p').textContent = T('Could not load. Check the internet connection.'); $('[data-a=start]').disabled = false; return; }
      if (!d.open) return; lines = make(tw * cols, th * rows); paint = make(lines.width, lines.height); const lg = lines.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(src, 0, 0, lines.width, lines.height); const pg = paint.getContext('2d'); pg.fillStyle = '#fff'; pg.fillRect(0, 0, paint.width, paint.height);
      tiles = Array.from({ length: n }, (_, i) => ({ x: i % cols * tw, y: (i / cols | 0) * th, who: null, done: false }));
      const grid = document.createElement('div'); grid.className = 'cw-grid'; grid.style.gridTemplate = 'repeat(' + rows + ',minmax(0,1fr))/repeat(' + cols + ',minmax(0,1fr))'; grid.innerHTML = tiles.map(() => '<button type="button"></button>').join('');
      box.replaceChildren(paint, lines, grid); $('.cw-start').hidden = true; $('.cw-on').hidden = false;
      grid.onclick = e => { const i = [...grid.children].indexOf(e.target.closest('button')), t = tiles[i]; if (!t || !t.who || t.who.online || t.done) return; if (confirm(T('Give the piece of {name} to someone else? The colours stay.', { name: t.who.name }))) { t.who = null; const w = [...room.students.values()].find(s => s.waits && s.online); if (w) { w.waits = false; give(w); } names(); } };
      const readers = new Map();
      room = MigaClass.host({
        onJoin: st => give(st), onLeave: names,
        onMessage: (st, m) => {
          if (m.t === 'more') { if (tiles.some(t => !t.who)) give(st); else { st.waits = true; st.link.send({ t: 'full' }); } return; }
          if (m.t === 'again') { const t = tiles.filter(x => x.who === st).pop(); if (t) { t.done = false; give(st); } return; }
          if (m.t === 'done') { const t = tiles.find(x => x.who === st && !x.done); if (t) t.done = true; names(); st.link.send({ t: 'thanks', more: tiles.some(x => !x.who) }); return; }
          if (!readers.has(st)) readers.set(st, reader(async q => { const t = tiles.find(x => x.who === st && !x.done); if (!t) return; const c = await picture(q.img), g = paint.getContext('2d'); g.save(); g.beginPath(); g.rect(t.x, t.y, tw, th); g.clip(); g.drawImage(c, t.x - M + (q.x | 0), t.y - M + (q.y | 0)); g.restore(); }));
          readers.get(st)(m);
        }
      });
      const url = location.origin + location.pathname, link = url + '?wall=' + room.code; $('.cw-url').textContent = url.replace(/^https?:\/\//, '') + '?wall'; $('.cw-code').textContent = room.code;
      const qr = $('.cw-qr'), draw = () => { try { new window.QRCode(qr, { text: link, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qr.remove(); } }; if (window.QRCode) draw(); else load('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(draw, () => qr.remove());
      names(); fit();
    }
    function result() { const c = make(src.width, src.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(paint, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.drawImage(src, 0, 0);
      const b = make(paint.width, paint.height), h = b.getContext('2d'); h.drawImage(paint, 0, 0); h.globalCompositeOperation = 'multiply'; h.drawImage(lines, 0, 0); c.big = b; return c; } // big: as sharp as the children painted it, for printing large
    d.addEventListener('cancel', e => { if (room) { e.preventDefault(); finish(); } });
    function finish() { if (tiles.some(t => t.who && !t.done && t.who.online) && !confirm(T('Some children are still colouring. Finish anyway?'))) return; const c = result(), r = room; r.broadcast({ t: 'bye' }); setTimeout(() => r.close(), 1500); d.close(); // the goodbye must arrive before the link closes
      if (o && o.done) o.done(c); }
    d.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a; if (k === 'start') begin(); else if (k === 'close') d.close(); else if (k === 'look') { const on = d.classList.toggle('clean'); a.textContent = T(on ? 'Show the names' : 'Hide the names'); } else finish(); });
    return d;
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
          else if (m.t === 'bye') { mine.over = true; if (inside) ColoringPaint.close(); say(T('🎉 The big picture is finished!'), T('Thank you for colouring.'), [['close', 'Close', 1]]); }
        }
      });
    }
    box.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; if (k === 'join') go(); else if (k === 'form') form(); else if (k === 'close') { if (link) link.close(); d.close(); } else { link.send({ t: k }); say(T('One moment…')); } });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) go(); }); form(); return d;
  }
  window.ColoringWall = { host, join };
})();
