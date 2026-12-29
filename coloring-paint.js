/* Coloring Forge: colour a page on the screen with a finger, a pen or the mouse.
 *   ColoringPaint.open(page, { done(canvas), name })   page = { cv: canvas with black lines on white }
 * The colours live on their own layer under the lines, so the drawing never disappears. "Stay inside the lines" keeps a
 * stroke in the area where it began. Two fingers zoom and move the page. Everything stays on this device.
 * A page with numbers { w, h, lab, colors, spots, ox, oy, sc } is painted by numbers: only the right colour goes in an area.
 * Pictures are kept in this browser while you paint (ColoringPaint.saved(), .reopen(id), .forget(id)), and two devices can paint
 * the same picture over a direct link (miga-link.js; ColoringPaint.join(code, options)). */
(function () {
  'use strict';
  const T = s => window.I18N ? I18N.tr(s) : s;
  const COLORS = ['#e53935', '#f4511e', '#fb8c00', '#fdd835', '#c0ca33', '#7cb342', '#2e7d32', '#00897b', '#26c6da', '#1e88e5', '#283593', '#7e57c2', '#ab47bc', '#ec407a', '#f8bbd0', '#ffccbc', '#f1c27d', '#c68642', '#8d5524', '#5d4037', '#212121', '#78909c', '#cfd8dc', '#ffffff'];
  const NAMES = ['Red', 'Orange red', 'Orange', 'Yellow', 'Lime', 'Light green', 'Dark green', 'Teal', 'Light blue', 'Blue', 'Dark blue', 'Violet', 'Purple', 'Pink', 'Light pink', 'Peach', 'Light skin', 'Tan', 'Brown', 'Dark brown', 'Black', 'Grey', 'Light grey', 'White'];
  const CSS = '.cp{border:0;padding:0;margin:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;background:#d9dde2;color:#16202b;overflow:hidden}.cp[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}' +
    '.cp button{font:600 15px "IBM Plex Sans",system-ui,sans-serif;border:2px solid transparent;background:#fff;color:#16202b;border-radius:10px;min-height:44px;min-width:44px;padding:4px 11px;cursor:pointer}.cp button:disabled{opacity:.4}.cp button.on{border-color:#e2a63b;background:#fff3d6}.cp :focus-visible{outline:3px solid #1f5a7a;outline-offset:1px}' +
    '.cp-bar{display:flex;gap:6px;padding:7px;background:#0e2a47;align-items:center;flex-wrap:wrap;justify-content:center}.cp-stage{position:relative;overflow:hidden;touch-action:none;cursor:crosshair}.cp-page{position:absolute;left:0;top:0;transform-origin:0 0;background:#fff;box-shadow:0 6px 20px rgba(0,0,0,.2)}.cp-page canvas{position:absolute;left:0;top:0;width:100%;height:100%}.cp-lines{mix-blend-mode:multiply;pointer-events:none}' +
    '.cp-colors{display:grid;grid-template-columns:repeat(13,minmax(0,1fr));gap:5px;width:min(760px,100%)}.cp .cp-c{min-width:0;min-height:0;padding:0;aspect-ratio:1;max-height:46px;max-width:46px;justify-self:center;width:100%;border-radius:50%;border:2px solid rgba(255,255,255,.55)}.cp .cp-c.on{border:4px solid #fff;box-shadow:0 0 0 3px #e2a63b}.cp-any{position:relative;overflow:hidden;background:conic-gradient(red,#ff0,#0f0,#0ff,#00f,#f0f,red)!important;display:block;cursor:pointer}.cp-any input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}' +
    '.cp label.cp-in{color:#edeae0;font:600 14px "IBM Plex Sans",system-ui,sans-serif;display:flex;gap:7px;align-items:center;min-height:44px}.cp label.cp-in input[type=checkbox]{width:22px;height:22px}.cp input[type=range]{width:110px}.cp-end{margin-inline-start:auto;display:flex;gap:6px}' +
    '.cp [hidden]{display:none!important}.cp-stamps button.cp-s{min-width:0;min-height:0;padding:0;aspect-ratio:1;max-height:46px;font-size:24px}.cp select{min-height:44px;font:600 14px "IBM Plex Sans",system-ui,sans-serif;border-radius:8px}.cp-nums{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-height:26vh;overflow:auto;padding:4px}.cp .cp-n{border:3px solid rgba(255,255,255,.6);border-radius:12px;min-width:56px;display:grid;line-height:1.15;justify-items:center}.cp .cp-n.on{border-color:#fff;box-shadow:0 0 0 3px #e2a63b}.cp-n small{font-size:11px;font-weight:600}.cp-say{color:#fff;font:600 15px "IBM Plex Sans",system-ui,sans-serif;flex-basis:100%;text-align:center;margin:0;min-height:1.3em}.cp-link{position:absolute;inset:auto 0 0 0;margin:auto;max-width:440px;max-height:80%;overflow:auto;background:#edeae0;padding:10px 14px;border-radius:12px 12px 0 0;cursor:auto;touch-action:auto;z-index:3}.cp-hint{pointer-events:none}' +
    '@media(max-width:640px){.cp-stamps{grid-template-columns:repeat(8,minmax(0,1fr))}.cp-stamps button.cp-s{font-size:20px;aspect-ratio:auto;height:36px;max-width:none;border-radius:8px}.cp button{font-size:14px;padding:4px 8px}.cp button b{display:none}.cp-end button b{display:inline}.cp-end{margin:0}.cp input[type=range]{width:84px}}@media(max-height:520px) and (orientation:landscape){.cp-colors{grid-template-columns:repeat(25,minmax(0,1fr))}}';
  const STAMPS = ['⭐', '❤️', '🌸', '🦋', '🌈', '☀️', '🌙', '❄️', '🍀', '🐾', '👑', '🎈', '🎀', '💎', '🐟', '🐦', '🚀', '⚽', '🍓', '😀', '🎵', '🌳', '☁️', '🔥'];
  const PATTERNS = [['', 'Plain'], ['dots', 'Dots'], ['stripes', 'Stripes'], ['checks', 'Checks'], ['zigzag', 'Zigzag'], ['hearts', 'Hearts']];
  let stamp = STAMPS[0], pattern = '', num = 0, link = null, spotAt = [], hint = null, comps = null, base = null, saveTimer = 0;
  let el = null, page = null, opts = {}, W = 0, H = 0, paint, pg, lines, wall, dist, before, bg2, tool = 'fill', color = COLORS[0], size = 26, inside = true, hist = [], view = { x: 0, y: 0, k: 1 }, fit = 1;
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const $ = s => el.querySelector(s);

  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('dialog'); el.className = 'cp'; el.setAttribute('aria-label', T('Colour on the screen'));
    const tb = (t, icon, label) => '<button type="button" data-tool="' + t + '" title="' + T(label) + '" aria-label="' + T(label) + '">' + icon + ' <b>' + T(label) + '</b></button>', act = (a, icon, label) => '<button type="button" data-act="' + a + '" title="' + T(label) + '" aria-label="' + T(label) + '">' + icon + ' <b>' + T(label) + '</b></button>';
    el.innerHTML = '<div class="cp-bar">' + tb('fill', '🪣', 'Fill') + tb('crayon', '🖍️', 'Crayon') + tb('brush', '🖌️', 'Brush') + tb('rainbow', '🌈', 'Rainbow') + tb('glitter', '✨', 'Glitter') + tb('stamp', '⭐', 'Stamp') + tb('eraser', '🧽', 'Eraser') + act('undo', '↶', 'Undo') + act('clear', '🗑', 'Start again') + act('fit', '⤢', 'Whole page') + '<span class="cp-end">' + act('two', '👥', 'Paint together') + act('share', '📤', 'Share') + act('save', '⬇', 'Save') + act('done', '✓', 'Done') + '</span></div>' +
      '<div class="cp-stage"><div class="cp-page"></div><div class="cp-link" hidden></div></div><div class="cp-bar"><p class="cp-say" role="status" hidden></p><div class="cp-nums" hidden></div><div class="cp-colors cp-stamps" hidden>' + STAMPS.map(x => '<button type="button" class="cp-s" data-s="' + x + '" aria-label="' + T('Stamp') + ' ' + x + '">' + x + '</button>').join('') + '</div><div class="cp-colors cp-plain">' + COLORS.map((c, i) => '<button type="button" class="cp-c" data-c="' + c + '" style="background:' + c + '" aria-label="' + T(NAMES[i]) + '" title="' + T(NAMES[i]) + '"></button>').join('') + '<label class="cp-c cp-any" title="' + T('Any colour') + '"><input type="color" value="#e53935" aria-label="' + T('Any colour') + '"></label></div>' +
      '<label class="cp-in" data-pt>' + T('Pattern') + ' <select data-pattern>' + PATTERNS.map(x => '<option value="' + x[0] + '">' + T(x[1]) + '</option>').join('') + '</select></label><label class="cp-in" data-il><input type="checkbox" checked data-in> ' + T('Stay inside the lines') + '</label><label class="cp-in" data-sl>' + T('Size') + ' <input type="range" min="6" max="90" value="26" data-size></label></div>';
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tool) { tool = b.dataset.tool; marks(); } else if (b.dataset.s) { stamp = b.dataset.s; marks(); } else if (b.dataset.n) { num = +b.dataset.n; marks(); } else if (b.dataset.c) { color = b.dataset.c; if (tool === 'eraser' || tool === 'rainbow') tool = 'fill'; marks(); } else if (b.dataset.act) action(b.dataset.act); });
    $('[type=color]').oninput = e => { color = e.target.value; if (tool === 'eraser' || tool === 'rainbow') tool = 'fill'; marks(); };
    $('[data-pattern]').onchange = e => { pattern = e.target.value; };
    $('[data-in]').onchange = e => { inside = e.target.checked; }; $('[data-size]').oninput = e => { size = +e.target.value; };
    el.addEventListener('close', finish);
    el.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });
    pointers($('.cp-stage')); window.addEventListener('resize', () => { if (el.open) fitPage(); });
  }
  function marks() { el.querySelectorAll('[data-tool]').forEach(b => { b.classList.toggle('on', b.dataset.tool === tool); b.setAttribute('aria-pressed', b.dataset.tool === tool); }); el.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color)); $('.cp-any').classList.toggle('on', !COLORS.includes(color)); $('[data-act=undo]').disabled = !hist.length;
    const by = !!page.numbers, st = !by && tool === 'stamp'; $('.cp-stamps').hidden = !st; $('.cp-plain').hidden = by || st; $('.cp-nums').hidden = !by; $('.cp-say').hidden = !by; $('[data-pt]').hidden = by || tool !== 'fill'; $('[data-il]').hidden = by || st || tool === 'fill'; $('[data-sl]').hidden = by || tool === 'fill';
    el.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === stamp)); el.querySelectorAll('[data-tool]').forEach(b => { b.hidden = by; }); if (by) numbers(); }

  function open(p, o) {
    if (!el) build();
    page = p; opts = o || {}; hist = [];
    if (p.numbers) { tool = 'fill'; p.numbers.colors = p.numbers.colors.map(c => Math.min(...c) > 250 ? [250, 250, 250] : c); } // white paint must differ from the empty page
    comps = null; num = 0; if (!p.id) p.id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const src = p.lines || p.cv, s = Math.min(1, 1600 / Math.max(src.width, src.height)); W = Math.round(src.width * s); H = Math.round(src.height * s);
    lines = make(W, H); lines.className = 'cp-lines'; const lg = lines.getContext('2d', { willReadFrequently: true }); lg.imageSmoothingQuality = 'high'; lg.drawImage(src, 0, 0, W, H);
    const d = lg.getImageData(0, 0, W, H).data; wall = new Uint8Array(W * H); for (let i = 0; i < wall.length; i++) wall[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11 < 140 ? 1 : 0;
    if (!p.part) forgetWords(); dist = distances(); last = null;
    paint = p.paint && p.paint.width === W ? p.paint : make(W, H); pg = paint.getContext('2d', { willReadFrequently: true }); if (paint !== p.paint) { pg.fillStyle = '#fff'; pg.fillRect(0, 0, W, H); } p.paint = paint;
    before = make(W, H); bg2 = before.getContext('2d', { willReadFrequently: true });
    base = null; hint = make(W, H); hint.className = 'cp-hint'; if (p.numbers) { base = make(W, H); base.getContext('2d').drawImage(lines, 0, 0); areas(); }
    $('.cp-page').replaceChildren(paint, hint, lines); $('.cp-link').hidden = true; if (!o || !o.keep) stopLink(); $('[data-act=two]').hidden = !window.MigaLink || !!opts.part; say(''); el.showModal(); const c = result(); $('[data-act=share]').hidden = !(navigator.canShare && window.File && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })); c.width = 1;
    marks(); fitPage();
  }
  function fitPage() { const r = $('.cp-stage').getBoundingClientRect(); fit = Math.min((r.width - 16) / W, (r.height - 16) / H); view = { k: fit, x: (r.width - W * fit) / 2, y: (r.height - H * fit) / 2 }; place(); }
  function place() { const s = $('.cp-page').style; s.width = W + 'px'; s.height = H + 'px'; s.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')'; }
  function zoomAt(cx, cy, k) { const r = $('.cp-stage').getBoundingClientRect(), x = cx - r.left, y = cy - r.top, n = Math.max(fit * .8, Math.min(fit * 8, k)); view.x = x - (x - view.x) * n / view.k; view.y = y - (y - view.y) * n / view.k; view.k = n; hold(r); place(); }
  // Never let the page slide out of sight.
  function hold(r) { const w = W * view.k, h = H * view.k; view.x = Math.min(r.width - 60, Math.max(60 - w, view.x)); view.y = Math.min(r.height - 60, Math.max(60 - h, view.y)); }
  const at = e => { const r = $('.cp-stage').getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k }; };

  // The name line and the words at the bottom are no borders: the colour runs behind them instead of leaving white holes in the letters.
  function forgetWords() {
    const seen = new Uint8Array(W * H), top = H * .1, low = H * .9;
    for (let i = 0; i < seen.length; i++) { const row = i / W | 0; if (row > top && row < low) continue; if (!wall[i] || seen[i]) continue;
      const list = [i]; seen[i] = 1; let y0 = row, y1 = row; for (let n = 0; n < list.length; n++) { const k = list[n], u = k % W, v = k / W | 0; if (v < y0) y0 = v; if (v > y1) y1 = v; for (const q of [u ? k - 1 : -1, u < W - 1 ? k + 1 : -1, k - W, k + W]) if (q >= 0 && q < seen.length && wall[q] && !seen[q]) { seen[q] = 1; list.push(q); } }
      if (y1 - y0 < H * .04 && (y1 < top || y0 > low)) list.forEach(k => { wall[k] = 0; }); }
  }
  /* How far every dot is from the nearest line (up to 250), for closing gaps in open drawings. */
  function distances() {
    const d = new Uint8Array(W * H), D = new Uint16Array(W * H), A = 5, B = 7;
    for (let i = 0; i < D.length; i++) D[i] = wall[i] ? 0 : 1250;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let m = D[i]; if (!m) continue; if (x) m = Math.min(m, D[i - 1] + A); if (y) { m = Math.min(m, D[i - W] + A); if (x) m = Math.min(m, D[i - W - 1] + B); if (x < W - 1) m = Math.min(m, D[i - W + 1] + B); } D[i] = m; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let m = D[i]; if (m) { if (x < W - 1) m = Math.min(m, D[i + 1] + A); if (y < H - 1) { m = Math.min(m, D[i + W] + A); if (x < W - 1) m = Math.min(m, D[i + W + 1] + B); if (x) m = Math.min(m, D[i + W - 1] + B); } D[i] = m; } d[i] = Math.min(250, m / A); }
    return d;
  }
  /* Everything connected to a dot while staying more than t away from the lines. "out": it reached the edge of the page or is most of it. */
  function flood(start, t) {
    const mask = new Uint8Array(W * H), stack = [start]; let n = 0, edge = false;
    while (stack.length) { // whole rows at a time
      const i = stack.pop(); if (mask[i] || dist[i] <= t) continue; const row = (i / W | 0) * W, end = row + W - 1; let l = i, r = i;
      while (l > row && dist[l - 1] > t && !mask[l - 1]) l--; while (r < end && dist[r + 1] > t && !mask[r + 1]) r++;
      if (l === row || r === end || !row || row === (H - 1) * W) edge = true; n += r - l + 1;
      for (const o of [-W, W]) { let run = false; for (let q = l; q <= r; q++) { const k = q + o; if (k < 0 || k >= mask.length) break; const free = !mask[k] && dist[k] > t; if (free && !run) stack.push(k); run = free; } }
      mask.fill(1, l, r + 1);
    }
    return { mask, out: edge || n > W * H * .4 };
  }
  /* The area around a point: { mask, x0, y0, x1, y1 }. Many hand-drawn pictures have open lines: when the colour would run out of the
   * drawing, the smallest gap width is found that keeps it in, and the border is drawn in the middle of the gap. */
  let last = null;
  function area(px, py) {
    let x = Math.round(px), y = Math.round(py); if (x < 0 || y < 0 || x >= W || y >= H) return null;
    if (wall[y * W + x]) { let best = null; for (let r = 1; r < 26 && !best; r++) for (let a = 0; a < 24; a++) { const u = Math.round(x + Math.cos(a / 24 * 6.283) * r), v = Math.round(y + Math.sin(a / 24 * 6.283) * r); if (u >= 0 && v >= 0 && u < W && v < H && !wall[v * W + u]) { best = [u, v]; break; } } if (!best) return null; x = best[0]; y = best[1]; }
    const start = y * W + x; if (last && last.mask[start]) return last;
    let f = flood(start, 0), t = 0;
    if (f.out) {
      let c = start; const far = Math.round(W * .075); // from the dot, walk away from the lines to the middle of its area
      for (let n = 0; n < 400 && dist[c] <= far; n++) { const u = c % W; let b = c; for (const k of [u ? c - 1 : c, u < W - 1 ? c + 1 : c, c - W, c + W, u ? c - W - 1 : c, u < W - 1 ? c - W + 1 : c, u ? c + W - 1 : c, u < W - 1 ? c + W + 1 : c]) if (k >= 0 && k < dist.length && dist[k] > dist[b]) b = k; if (b === c) break; c = b; }
      let lo = 0, hi = Math.min(far, dist[c] - 1), g = hi > 3 ? flood(c, hi) : f;
      if (g.out && hi > 3) { t = Math.min(hi, Math.round(W * .04)); f = flood(c, t); } // the background: it must not run into an open drawing either
      else if (!g.out) { while (hi - lo > 2) { const mid = (lo + hi) >> 1, q = flood(c, mid); if (q.out) lo = mid; else { hi = mid; g = q; } } f = g; t = hi; }
    }
    let mask = f.mask;
    if (t) { // the core and everything outside it grow back towards the lines at the same speed
      const own = new Uint8Array(W * H); let ring = [];
      for (let i = 0; i < own.length; i++) if (dist[i] > t) { own[i] = mask[i] ? 1 : 2; if (dist[i] <= t + 2) ring.push(i); }
      while (ring.length) { const next = []; for (const i of ring) { const u = i % W; for (const k of [u ? i - 1 : -1, u < W - 1 ? i + 1 : -1, i - W, i + W]) if (k >= 0 && k < own.length && !own[k] && !wall[k]) { own[k] = own[i]; next.push(k); } } ring = next; }
      mask = own.map(v => v === 1 ? 1 : 0);
    }
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let v = 0; v < H; v++) for (let u = 0, i = v * W; u < W; u++, i++) if (mask[i]) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    for (let n = 0; n < 2; n++) { // two dots further, under the lines, so no white edge is left
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1); const add = [];
      for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) { const i = v * W + u; if (!mask[i] && wall[i] && (u && mask[i - 1] || u < W - 1 && mask[i + 1] || v && mask[i - W] || v < H - 1 && mask[i + W])) add.push(i); } add.forEach(i => { mask[i] = 1; }); }
    return last = { mask, x0, y0, x1, y1 };
  }
  function remember(x0, y0, x1, y1, from) { x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1)); if (x1 <= x0 || y1 <= y0) return; hist.push({ x: x0, y: y0, d: from.getImageData(x0, y0, x1 - x0, y1 - y0) }); let n = 0; for (let i = hist.length - 1; i >= 0; i--) { n += hist[i].d.data.length; if (n > 9e7 && i < hist.length - 1) { hist.splice(0, i + 1); break; } } marks(); }
  function undo() { const h = hist.pop(); if (h) { pg.putImageData(h.d, h.x, h.y); say(''); changed(h.x, h.y, h.x + h.d.width, h.y + h.d.height); } else marks(); }
  /* ---- paint by numbers: every area of one number, where it is and whether it already has its colour ---- */
  const say = t => { $('.cp-say').textContent = t; };
  function areas() {
    const n = page.numbers, N = n.w * n.h, id = new Int32Array(N).fill(-1); let c = 0; const st = [], scale = W / (page.lines || page.cv).width; comps = { id, scale };
    spotAt = []; for (let i = 0; i < N; i++) { if (id[i] >= 0) continue; const v = n.lab[i]; st.push(i); id[i] = c; while (st.length) { const q = st.pop(), x = q % n.w; for (const t of [x ? q - 1 : -1, x < n.w - 1 ? q + 1 : -1, q - n.w, q + n.w]) if (t >= 0 && t < N && id[t] < 0 && n.lab[t] === v) { id[t] = c; st.push(t); } } c++; }
    n.spots.forEach(sp => { const k = sp.y * n.w + sp.x; spotAt[id[k]] = { n: n.lab[k], x: Math.round((n.ox + (sp.x + .5) * n.sc) * scale), y: Math.round((n.oy + (sp.y + .5) * n.sc) * scale), r: sp.r * n.sc * scale }; });
  }
  const hasColor = s => { const d = pg.getImageData(s.x, s.y, 1, 1).data, c = page.numbers.colors[s.n]; return d[0] === c[0] && d[1] === c[1] && d[2] === c[2]; };
  function numbers() {
    const n = page.numbers, left = n.colors.map(() => 0), lg = lines.getContext('2d'), sc = page.clean ? page.clean.width / W : 1; lg.clearRect(0, 0, W, H); lg.drawImage(base, 0, 0);
    spotAt.forEach(s => { if (!s) return; if (hasColor(s)) { if (page.clean) { const q = Math.ceil(Math.max(12, Math.min(34, s.r * 1.2))); const x = Math.max(0, s.x - q), y = Math.max(0, s.y - q); lg.clearRect(x, y, 2 * q, 2 * q); lg.drawImage(page.clean, x * sc, y * sc, 2 * q * sc, 2 * q * sc, x, y, 2 * q, 2 * q); } } else left[s.n]++; });
    const all = left.reduce((a, b) => a + b, 0); if (!left[num] && all) { const k = left.findIndex((v, i) => v && i > num); num = k < 0 ? left.findIndex(v => v) : k; }
    $('.cp-nums').innerHTML = n.colors.map((c, i) => '<button type="button" class="cp-n' + (i === num ? ' on' : '') + '" data-n="' + i + '" aria-pressed="' + (i === num) + '" style="background:rgb(' + c.map(Number).join(',') + ');color:' + (c[0] * .3 + c[1] * .59 + c[2] * .11 > 140 ? '#16202b' : '#fff') + '">' + (i + 1) + '<small>' + (left[i] ? '×' + left[i] : '✓') + '</small></button>').join('');
    if (!all) say(T('🎉 Finished! Every area has its colour.')); else if (!$('.cp-say').textContent) say(T('Tap the grey areas with the chosen colour. Zoom in with two fingers or the mouse wheel.'));
    // the areas that wait for this colour are striped
    const g = hint.getContext('2d'); g.clearRect(0, 0, W, H); if (!all) return; const x0 = Math.floor(n.ox * comps.scale), y0 = Math.floor(n.oy * comps.scale), k = n.sc * comps.scale, w = Math.min(W - x0, Math.floor(n.w * k)), h = Math.min(H - y0, Math.floor(n.h * k)), im = g.createImageData(w, h), open = spotAt.map(s => s && s.n === num && !hasColor(s));
    for (let y = 0; y < h; y++) { const row = Math.min(n.h - 1, y / k | 0) * n.w; for (let x = 0; x < w; x++) if (open[comps.id[row + Math.min(n.w - 1, x / k | 0)]]) { const i = (y * w + x) * 4 + 3; im.data[i - 3] = 70; im.data[i - 2] = 90; im.data[i - 1] = 110; im.data[i] = (x + y) % 14 < 6 ? 130 : 45; } } g.putImageData(im, x0, y0);
  }
  function fillNumber(p) {
    const n = page.numbers, k = n.sc * comps.scale, cx = Math.floor((p.x - n.ox * comps.scale) / k), cy = Math.floor((p.y - n.oy * comps.scale) / k); if (cx < 0 || cy < 0 || cx >= n.w || cy >= n.h) return;
    const c = comps.id[cy * n.w + cx], s = spotAt[c]; if (!s) return; if (s.n !== num) { say(hasColor(s) ? T('This area is finished.') : T('This area is number {n}.').replace('{n}', s.n + 1)); return; }
    let a = n.w, b = n.h, d = 0, e = 0; for (let i = 0; i < comps.id.length; i++) if (comps.id[i] === c) { const x = i % n.w, y = i / n.w | 0; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; }
    const X = v => Math.round((n.ox + v * n.sc) * comps.scale), Y = v => Math.round((n.oy + v * n.sc) * comps.scale); remember(X(a), Y(b), X(d + 1), Y(e + 1), pg); const q = n.colors[s.n]; pg.fillStyle = 'rgb(' + q.map(Number).join(',') + ')';
    for (let y = b; y <= e; y++) for (let x = a; x <= d; x++) { if (comps.id[y * n.w + x] !== c) continue; const from = x; while (x < d && comps.id[y * n.w + x + 1] === c) x++; pg.fillRect(X(from), Y(y), X(x + 1) - X(from), Y(y + 1) - Y(y)); }
    say(' '); changed(X(a), Y(b), X(d + 1), Y(e + 1));
  }

  /* ---- kept in this browser while you paint, so a picture can be finished tomorrow ---- */
  const blobOf = c => new Promise(ok => c.toBlob(ok, 'image/png'));
  const MAX = 12;
  const index = async () => { const l = window.MigaStore && await MigaStore.get('color-pics'); return Array.isArray(l) ? l : []; };
  async function keep() {
    clearTimeout(saveTimer); saveTimer = 0; const p = page; if (!window.MigaStore || !p || !p.paint) return;
    const t = make(160, Math.round(160 * H / W)), g = t.getContext('2d'); g.drawImage(paint, 0, 0, t.width, t.height); g.globalCompositeOperation = 'multiply'; g.drawImage(lines, 0, 0, t.width, t.height); const thumb = t.toDataURL('image/jpeg', .8), jobs = [blobOf(p.lines || p.cv), blobOf(p.paint), p.clean ? blobOf(p.clean) : null], blobs = await Promise.all(jobs);
    if (!await MigaStore.set('color-pic-' + p.id, { lines: blobs[0], paint: blobs[1], clean: blobs[2], numbers: p.numbers || null, label: p.label || '' })) return;
    let l = (await index()).filter(x => x.id !== p.id); l.unshift({ id: p.id, label: p.label || '', thumb, t: Date.now() }); l.slice(MAX).forEach(x => MigaStore.del('color-pic-' + x.id)); await MigaStore.set('color-pics', l.slice(0, MAX)); if (opts.saved) opts.saved();
  }
  async function picture(blob) { const b = await createImageBitmap(blob), c = make(b.width, b.height); c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0); return c; }
  async function reopen(id) { const d = window.MigaStore && await MigaStore.get('color-pic-' + id); if (!d) return null; const p = { id, label: d.label, cv: await picture(d.lines), paint: await picture(d.paint), painted: true }; if (d.clean) p.clean = await picture(d.clean); if (d.numbers) p.numbers = d.numbers; return p; }
  async function forget(id) { await MigaStore.del('color-pic-' + id); await MigaStore.set('color-pics', (await index()).filter(x => x.id !== id)); }

  /* ---- two devices, one picture: every change is sent as a small piece of the paint ---- */
  let outbox = null, inbox = '';
  const post = o => { if (!link || !link.open) return; const t = JSON.stringify(o); for (let i = 0; i < t.length; i += 12000) link.send({ part: t.slice(i, i + 12000), end: i + 12000 >= t.length }); };
  function changed(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1)); marks(); clearTimeout(saveTimer); if (!opts.part) saveTimer = setTimeout(keep, 1200);
    if (opts.piece && x1 > x0 && y1 > y0) { const c = make(x1 - x0, y1 - y0); c.getContext('2d').drawImage(paint, -x0, -y0); opts.piece({ x: x0, y: y0, img: c.toDataURL('image/png') }); } // a piece of a class wall
    if (!link || !link.open || x1 <= x0 || y1 <= y0) return; const c = make(x1 - x0, y1 - y0); c.getContext('2d').drawImage(paint, -x0, -y0); post({ x: x0, y: y0, img: c.toDataURL('image/png') });
  }
  const loadPic = async u => { if (!/^data:image\/png;base64,[\w+/=]+$/.test(u)) throw new Error('bad picture'); return picture(await (await fetch(u)).blob()); };
  let queue = Promise.resolve();
  function heard(m, first) { if (!m || typeof m.part !== 'string' || inbox.length > 4e7) return; inbox += m.part; if (!m.end) return; const t = inbox; inbox = ''; queue = queue.then(async () => { const d = JSON.parse(t); if (d.page) await first(d.page); else if (d.img && el.open) await piecein(d); }).catch(() => {}); }
  async function piecein(d) {
    const c = await loadPic(d.img), x = d.x | 0, y = d.y | 0, w = Math.min(c.width, W - x), h = Math.min(c.height, H - y); if (x < 0 || y < 0 || w < 1 || h < 1) return;
    const old = pg.getImageData(x, y, w, h).data, now = c.getContext('2d').getImageData(0, 0, w, h).data;
    // Undo must take back only your own colours: what the other one painted goes into the remembered pieces too.
    hist.forEach(q => { const a = Math.max(x, q.x), b = Math.max(y, q.y), e = Math.min(x + w, q.x + q.d.width), f = Math.min(y + h, q.y + q.d.height); for (let v = b; v < f; v++) for (let u = a; u < e; u++) { const i = ((v - y) * w + u - x) * 4; if (now[i] === old[i] && now[i + 1] === old[i + 1] && now[i + 2] === old[i + 2]) continue; const k = ((v - q.y) * q.d.width + u - q.x) * 4; for (let n = 0; n < 3; n++) q.d.data[k + n] = now[i + n]; } });
    pg.drawImage(c, 0, 0, w, h, x, y, w, h); marks(); clearTimeout(saveTimer); saveTimer = setTimeout(keep, 1500);
  }
  const b64 = a => { let t = ''; for (let i = 0; i < a.length; i += 8192) t += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(t); };
  function stopLink() { if (link) { link.close(); link = null; } }
  function together() {
    const box = $('.cp-link'); if (!box.hidden) { box.hidden = true; return; } box.hidden = false; if (link && link.open) return; stopLink(); inbox = ''; let ui;
    link = MigaLink.host({ onStatus: (t, k) => ui && ui.status(T(t), k), onMessage: m => heard(m, async () => {}), onOpen: () => { const n = page.numbers, l = make(W, H); l.getContext('2d').drawImage(base || lines, 0, 0); let cl = null; if (page.clean) { cl = make(W, H); cl.getContext('2d').drawImage(page.clean, 0, 0, W, H); }
      post({ page: { lines: l.toDataURL('image/png'), clean: cl && cl.toDataURL('image/png'), paint: paint.toDataURL('image/png'), label: page.label || '', numbers: n && { w: n.w, h: n.h, lab: b64(n.lab), colors: n.colors, spots: n.spots, ox: n.ox * comps.scale, oy: n.oy * comps.scale, sc: n.sc * comps.scale } } }); setTimeout(() => { box.hidden = true; }, 1500); } });
    ui = MigaLink.invite(box, location.origin + location.pathname + '?paint=' + link.code, link.code, T('Scan this with the other phone or tablet, or send the link. You then paint the same picture together.')); const x = document.createElement('button'); x.type = 'button'; x.textContent = T('Close'); x.onclick = () => { box.hidden = true; }; box.appendChild(x);
  }
  function join(code, o) {
    if (!el) build(); inbox = '';
    link = MigaLink.join(code, { onStatus: o.status || (() => {}), onClose: () => { if (o.status) o.status(T('The other device has stopped. Your picture is kept here.')); }, onMessage: m => heard(m, async d => {
      const p = { cv: await loadPic(d.lines), paint: await loadPic(d.paint), label: String(d.label || '').slice(0, 80), painted: true }, n = d.numbers;
      if (p.cv.width > 1700 || p.cv.height > 1700) return;
      if (n) { const lab = Uint8Array.from(atob(n.lab), c => c.charCodeAt(0)), num = v => +v || 0; if (lab.length !== n.w * n.h || !Array.isArray(n.colors) || n.colors.length > 60 || lab.some(v => v >= n.colors.length)) return; if (d.clean) p.clean = await loadPic(d.clean); p.numbers = { w: n.w | 0, h: n.h | 0, lab, colors: n.colors.map(c => [num(c[0]), num(c[1]), num(c[2])]), spots: n.spots.map(s => ({ x: s.x | 0, y: s.y | 0, r: num(s.r) })), ox: num(n.ox), oy: num(n.oy), sc: num(n.sc) || 1 }; }
      open(p, Object.assign({}, o, { keep: true })); if (o.opened) o.opened(p); }) });
    return link;
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const PAT = {
    dots: (x, y, q) => { const o = (y / q | 0) % 2 ? q / 2 : 0, u = (x + o) % q - q / 2, v = y % q - q / 2; return u * u + v * v < q * q * .07; },
    stripes: (x, y, q) => (x + y) % q < q / 2, checks: (x, y, q) => ((x / q | 0) + (y / q | 0)) % 2 === 1,
    zigzag: (x, y, q) => (y + Math.abs(x % (2 * q) - q) * .7) % q < q * .4,
    hearts: (x, y, q) => { q *= 1.5; const o = (y / q | 0) % 2 ? q / 2 : 0, u = ((x + o) % q / q - .5) * 3.4, v = (.52 - y % q / q) * 3.4, k = u * u + v * v - 1; return k * k * k - u * u * v * v * v < 0; }
  };
  function putStamp(p) {
    const z = size * 3 + 20, r = z * .75; remember(p.x - r, p.y - r, p.x + r, p.y + r, pg); pg.save(); pg.font = z + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; pg.textAlign = 'center'; pg.textBaseline = 'middle'; pg.fillStyle = color; pg.fillText(stamp, p.x, p.y); pg.restore(); changed(p.x - r, p.y - r, p.x + r, p.y + r);
  }
  function fill(p) {
    if (page.numbers) return fillNumber(p);
    const a = area(p.x, p.y); if (!a) return;
    const x0 = Math.max(0, a.x0 - 40), y0 = Math.max(0, a.y0 - 40), x1 = Math.min(W - 1, a.x1 + 40), y1 = Math.min(H - 1, a.y1 + 40), w = x1 - x0 + 1, h = y1 - y0 + 1; remember(x0, y0, x1 + 1, y1 + 1, pg);
    const im = pg.getImageData(x0, y0, w, h), d = im.data, [r, g, b] = rgb(color), light = r + g + b > 700 ? [214, 222, 230] : [r, g, b].map(v => Math.round(v + (255 - v) * .5)), q = Math.max(18, Math.round(W / 34)), two = PAT[pattern],
      put = i => { const alt = two && two(i % w + x0, (i / w | 0) + y0, q); d[i * 4] = alt ? light[0] : r; d[i * 4 + 1] = alt ? light[1] : g; d[i * 4 + 2] = alt ? light[2] : b; d[i * 4 + 3] = 255; };
    const own = (u, v) => a.mask[(v + y0) * W + u + x0], blank = i => d[i * 4] === 255 && d[i * 4 + 1] === 255 && d[i * 4 + 2] === 255, seen = new Uint8Array(w * h), rest = [];
    // Splinters: a sliver between this area and one that already has a colour gets this colour too.
    for (let v = 1; v < h - 1; v++) for (let u = 1; u < w - 1; u++) { const i = v * w + u; if (own(u, v) || seen[i] || wall[(v + y0) * W + u + x0] || !blank(i) || !(own(u - 1, v) || own(u + 1, v) || own(u, v - 1) || own(u, v + 1))) continue;
      const list = [i]; seen[i] = 1; let n = 0; for (; n < list.length && n < 1500; n++) { const k = list[n], x = k % w, y = k / w | 0; for (const q of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, y < h - 1 ? k + w : -1]) if (q >= 0 && !seen[q] && blank(q) && !own(q % w, q / w | 0) && !wall[((q / w | 0) + y0) * W + q % w + x0]) { seen[q] = 1; list.push(q); } } if (n < 1500) rest.push(...list); }
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (own(u, v)) put(v * w + u); rest.forEach(put);
    pg.putImageData(im, x0, y0); changed(x0, y0, x1 + 1, y1 + 1);
  }

  /* A stroke: drawn piece by piece on a small helper, cut to the area, then put on the paint. */
  let stroke = null; const tile = make(8, 8), tg = tile.getContext('2d'); let grain = null, maskCv = null;
  function begin(p) {
    bg2.drawImage(paint, 0, 0); let m = null;
    if (inside) { const a = area(p.x, p.y); if (!a) return; m = a; const w = a.x1 - a.x0 + 1, h = a.y1 - a.y0 + 1; maskCv = make(w, h); const g = maskCv.getContext('2d'), im = g.createImageData(w, h); for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (a.mask[(v + a.y0) * W + a.x0 + u]) im.data[(v * w + u) * 4 + 3] = 255; g.putImageData(im, 0, 0); }
    stroke = { last: p, m, hue: Math.random() * 360, x0: p.x, y0: p.y, x1: p.x, y1: p.y }; piece(p, p);
  }
  function piece(a, b) {
    const s = stroke, r = size / 2 + 2, x = Math.floor(Math.min(a.x, b.x) - r), y = Math.floor(Math.min(a.y, b.y) - r), w = Math.ceil(Math.abs(a.x - b.x) + 2 * r) + 1, h = Math.ceil(Math.abs(a.y - b.y) + 2 * r) + 1;
    tile.width = w; tile.height = h; tg.save(); tg.translate(-x, -y); tg.lineCap = 'round'; tg.lineWidth = size;
    if (tool === 'rainbow') { s.hue += Math.hypot(a.x - b.x, a.y - b.y) * .9; tg.strokeStyle = 'hsl(' + s.hue % 360 + ',90%,58%)'; } else tg.strokeStyle = tool === 'eraser' ? '#fff' : color;
    tg.beginPath(); tg.moveTo(a.x, a.y); tg.lineTo(b.x + .01, b.y); tg.stroke();
    if (tool === 'crayon') { if (!grain) { grain = make(128, 128); const g = grain.getContext('2d'), im = g.createImageData(128, 128); for (let i = 3; i < im.data.length; i += 4) im.data[i] = Math.random() < .3 ? 210 : Math.random() * 90; g.putImageData(im, 0, 0); } tg.globalCompositeOperation = 'destination-out'; tg.fillStyle = tg.createPattern(grain, 'repeat'); tg.fillRect(x, y, w, h); }
    if (tool === 'glitter') { tg.globalCompositeOperation = 'source-atop'; const n = Math.max(3, w * h / 60 | 0); for (let i = 0; i < n; i++) { tg.fillStyle = ['rgba(255,255,255,.95)', 'rgba(255,255,255,.6)', 'rgba(255,240,150,.9)', 'rgba(0,0,0,.16)'][Math.random() * 4 | 0]; const z = 1 + Math.random() * 3; tg.fillRect(x + Math.random() * w, y + Math.random() * h, z, z); } }
    if (s.m) { tg.globalCompositeOperation = 'destination-in'; tg.drawImage(maskCv, s.m.x0, s.m.y0); }
    tg.restore(); pg.drawImage(tile, x, y); s.x0 = Math.min(s.x0, x); s.y0 = Math.min(s.y0, y); s.x1 = Math.max(s.x1, x + w); s.y1 = Math.max(s.y1, y + h);
  }
  function end(keep) { if (!stroke) return; const s = stroke; stroke = null; if (keep) { remember(s.x0, s.y0, s.x1, s.y1, bg2); changed(s.x0, s.y0, s.x1, s.y1); } else pg.drawImage(before, 0, 0); }

  function pointers(stage) {
    const on = new Map(); let pinch = null, tap = null;
    const two = () => { const [a, b] = [...on.values()]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
    stage.addEventListener('pointerdown', e => { if (e.button > 0 || e.target.closest('.cp-link')) return; e.preventDefault(); stage.setPointerCapture(e.pointerId); on.set(e.pointerId, e);
      if (on.size === 2) { end(false); tap = null; pinch = two(); return; } if (on.size > 2 || pinch) return;
      if (tool === 'fill' || tool === 'stamp') tap = e; else begin(at(e)); });
    stage.addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, e);
      if (pinch && on.size >= 2) { const n = two(); view.x += n.x - pinch.x; view.y += n.y - pinch.y; zoomAt(n.x, n.y, view.k * n.d / pinch.d); pinch = n; return; }
      if (stroke) (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(v => { const p = at(v); piece(stroke.last, p); stroke.last = p; }); });
    const up = e => { if (!on.delete(e.pointerId)) return; if (tap && tap.pointerId === e.pointerId) { if (e.type === 'pointerup') (tool === 'stamp' && !page.numbers ? putStamp : fill)(at(tap)); tap = null; } end(e.type === 'pointerup'); if (!on.size) pinch = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, view.k * Math.exp(-e.deltaY * .0015)); }, { passive: false });
  }
  // The finished picture at the full size of the page.
  function result() { const src = page.numbers ? lines : page.lines || page.cv, full = page.lines || page.cv, c = make(full.width, full.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(paint, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.drawImage(src, 0, 0, c.width, c.height); return c; }
  function finish() { stopLink(); if (opts.closed) opts.closed(); if (opts.part) return; if (saveTimer) keep(); if (page && opts.done && (hist.length || page.painted)) { page.painted = true; opts.done(result()); } }
  async function action(a) {
    if (a === 'two') together(); else if (a === 'undo') undo(); else if (a === 'fit') fitPage(); else if (a === 'done') el.close();
    else if (a === 'clear') { if (!confirm(T('Remove all the colours from this page?'))) return; remember(0, 0, W, H, pg); pg.fillStyle = '#fff'; pg.fillRect(0, 0, W, H); say(''); changed(0, 0, W, H); }
    else if (a === 'save' || a === 'share') { const blob = await new Promise(ok => result().toBlob(ok, 'image/png')), name = (opts.name || 'my-picture') + '.png';
      if (a === 'share') { try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }); } catch (e) {} return; }
      const l = document.createElement('a'), u = URL.createObjectURL(blob); l.href = u; l.download = name; el.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  }
  window.ColoringPaint = { open, close: () => { if (el && el.open) el.close(); }, join, reopen, forget, saved: index, keep, spots: () => spotAt.filter(Boolean), get size() { return [W, H]; }, pixel: (x, y) => [...pg.getImageData(x, y, 1, 1).data].slice(0, 3), view: () => view, isWall: (x, y) => wall[y * W + x] === 1 };
})();
