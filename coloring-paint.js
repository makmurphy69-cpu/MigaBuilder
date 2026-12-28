/* Coloring Forge: colour a page on the screen with a finger, a pen or the mouse.
 *   ColoringPaint.open(page, { done(canvas), name })   page = { cv: canvas with black lines on white }
 * The colours live on their own layer under the lines, so the drawing never disappears. "Stay inside the lines" keeps a
 * stroke in the area where it began. Two fingers zoom and move the page. Everything stays on this device. */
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
    '@media(max-width:640px){.cp button{font-size:14px;padding:4px 8px}.cp button b{display:none}.cp-end button b{display:inline}.cp-end{margin:0}.cp input[type=range]{width:84px}}@media(max-height:520px) and (orientation:landscape){.cp-colors{grid-template-columns:repeat(25,minmax(0,1fr))}}';
  let el = null, page = null, opts = {}, W = 0, H = 0, paint, pg, lines, wall, dist, before, bg2, tool = 'fill', color = COLORS[0], size = 26, inside = true, hist = [], view = { x: 0, y: 0, k: 1 }, fit = 1;
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const $ = s => el.querySelector(s);

  function build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('dialog'); el.className = 'cp'; el.setAttribute('aria-label', T('Colour on the screen'));
    const tb = (t, icon, label) => '<button type="button" data-tool="' + t + '" title="' + T(label) + '" aria-label="' + T(label) + '">' + icon + ' <b>' + T(label) + '</b></button>', act = (a, icon, label) => '<button type="button" data-act="' + a + '" title="' + T(label) + '" aria-label="' + T(label) + '">' + icon + ' <b>' + T(label) + '</b></button>';
    el.innerHTML = '<div class="cp-bar">' + tb('fill', '🪣', 'Fill') + tb('crayon', '🖍️', 'Crayon') + tb('brush', '🖌️', 'Brush') + tb('rainbow', '🌈', 'Rainbow') + tb('eraser', '🧽', 'Eraser') + act('undo', '↶', 'Undo') + act('clear', '🗑', 'Start again') + act('fit', '⤢', 'Whole page') + '<span class="cp-end">' + act('share', '📤', 'Share') + act('save', '⬇', 'Save') + act('done', '✓', 'Done') + '</span></div>' +
      '<div class="cp-stage"><div class="cp-page"></div></div><div class="cp-bar"><div class="cp-colors">' + COLORS.map((c, i) => '<button type="button" class="cp-c" data-c="' + c + '" style="background:' + c + '" aria-label="' + T(NAMES[i]) + '" title="' + T(NAMES[i]) + '"></button>').join('') + '<label class="cp-c cp-any" title="' + T('Any colour') + '"><input type="color" value="#e53935" aria-label="' + T('Any colour') + '"></label></div>' +
      '<label class="cp-in"><input type="checkbox" checked data-in> ' + T('Stay inside the lines') + '</label><label class="cp-in">' + T('Size') + ' <input type="range" min="6" max="90" value="26" data-size></label></div>';
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tool) { tool = b.dataset.tool; marks(); } else if (b.dataset.c) { color = b.dataset.c; if (tool === 'eraser' || tool === 'rainbow') tool = 'fill'; marks(); } else action(b.dataset.act); });
    $('[type=color]').oninput = e => { color = e.target.value; if (tool === 'eraser' || tool === 'rainbow') tool = 'fill'; marks(); };
    $('[data-in]').onchange = e => { inside = e.target.checked; }; $('[data-size]').oninput = e => { size = +e.target.value; };
    el.addEventListener('close', finish);
    el.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } });
    pointers($('.cp-stage')); window.addEventListener('resize', () => { if (el.open) fitPage(); });
  }
  function marks() { el.querySelectorAll('[data-tool]').forEach(b => { b.classList.toggle('on', b.dataset.tool === tool); b.setAttribute('aria-pressed', b.dataset.tool === tool); }); el.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === color)); $('.cp-any').classList.toggle('on', !COLORS.includes(color)); $('[data-act=undo]').disabled = !hist.length; }

  function open(p, o) {
    if (!el) build();
    page = p; opts = o || {}; hist = [];
    const src = p.lines || p.cv, s = Math.min(1, 1600 / Math.max(src.width, src.height)); W = Math.round(src.width * s); H = Math.round(src.height * s);
    lines = make(W, H); lines.className = 'cp-lines'; const lg = lines.getContext('2d', { willReadFrequently: true }); lg.imageSmoothingQuality = 'high'; lg.drawImage(src, 0, 0, W, H);
    const d = lg.getImageData(0, 0, W, H).data; wall = new Uint8Array(W * H); for (let i = 0; i < wall.length; i++) wall[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11 < 140 ? 1 : 0;
    forgetWords(); dist = distances(); last = null;
    paint = p.paint && p.paint.width === W ? p.paint : make(W, H); pg = paint.getContext('2d', { willReadFrequently: true }); if (paint !== p.paint) { pg.fillStyle = '#fff'; pg.fillRect(0, 0, W, H); } p.paint = paint;
    before = make(W, H); bg2 = before.getContext('2d', { willReadFrequently: true });
    $('.cp-page').replaceChildren(paint, lines); el.showModal(); const c = result(); $('[data-act=share]').hidden = !(navigator.canShare && window.File && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })); c.width = 1;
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
  function undo() { const h = hist.pop(); if (h) pg.putImageData(h.d, h.x, h.y); marks(); }
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  function fill(p) {
    const a = area(p.x, p.y); if (!a) return;
    const x0 = Math.max(0, a.x0 - 40), y0 = Math.max(0, a.y0 - 40), x1 = Math.min(W - 1, a.x1 + 40), y1 = Math.min(H - 1, a.y1 + 40), w = x1 - x0 + 1, h = y1 - y0 + 1; remember(x0, y0, x1 + 1, y1 + 1, pg);
    const im = pg.getImageData(x0, y0, w, h), d = im.data, [r, g, b] = rgb(color), put = i => { d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; };
    const own = (u, v) => a.mask[(v + y0) * W + u + x0], blank = i => d[i * 4] === 255 && d[i * 4 + 1] === 255 && d[i * 4 + 2] === 255, seen = new Uint8Array(w * h), rest = [];
    // Splinters: a sliver between this area and one that already has a colour gets this colour too.
    for (let v = 1; v < h - 1; v++) for (let u = 1; u < w - 1; u++) { const i = v * w + u; if (own(u, v) || seen[i] || wall[(v + y0) * W + u + x0] || !blank(i) || !(own(u - 1, v) || own(u + 1, v) || own(u, v - 1) || own(u, v + 1))) continue;
      const list = [i]; seen[i] = 1; let n = 0; for (; n < list.length && n < 1500; n++) { const k = list[n], x = k % w, y = k / w | 0; for (const q of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, y < h - 1 ? k + w : -1]) if (q >= 0 && !seen[q] && blank(q) && !own(q % w, q / w | 0) && !wall[((q / w | 0) + y0) * W + q % w + x0]) { seen[q] = 1; list.push(q); } } if (n < 1500) rest.push(...list); }
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (own(u, v)) put(v * w + u); rest.forEach(put);
    pg.putImageData(im, x0, y0);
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
    if (s.m) { tg.globalCompositeOperation = 'destination-in'; tg.drawImage(maskCv, s.m.x0, s.m.y0); }
    tg.restore(); pg.drawImage(tile, x, y); s.x0 = Math.min(s.x0, x); s.y0 = Math.min(s.y0, y); s.x1 = Math.max(s.x1, x + w); s.y1 = Math.max(s.y1, y + h);
  }
  function end(keep) { if (!stroke) return; const s = stroke; stroke = null; if (keep) remember(s.x0, s.y0, s.x1, s.y1, bg2); else pg.drawImage(before, 0, 0); }

  function pointers(stage) {
    const on = new Map(); let pinch = null, tap = null;
    const two = () => { const [a, b] = [...on.values()]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
    stage.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); stage.setPointerCapture(e.pointerId); on.set(e.pointerId, e);
      if (on.size === 2) { end(false); tap = null; pinch = two(); return; } if (on.size > 2 || pinch) return;
      if (tool === 'fill') tap = e; else begin(at(e)); });
    stage.addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, e);
      if (pinch && on.size >= 2) { const n = two(); view.x += n.x - pinch.x; view.y += n.y - pinch.y; zoomAt(n.x, n.y, view.k * n.d / pinch.d); pinch = n; return; }
      if (stroke) (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(v => { const p = at(v); piece(stroke.last, p); stroke.last = p; }); });
    const up = e => { if (!on.delete(e.pointerId)) return; if (tap && tap.pointerId === e.pointerId) { if (e.type === 'pointerup') fill(at(tap)); tap = null; } end(e.type === 'pointerup'); if (!on.size) pinch = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, view.k * Math.exp(-e.deltaY * .0015)); }, { passive: false });
  }
  // The finished picture at the full size of the page.
  function result() { const src = page.lines || page.cv, c = make(src.width, src.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(paint, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.drawImage(src, 0, 0); return c; }
  function finish() { if (page && opts.done && (hist.length || page.painted)) { page.painted = true; opts.done(result()); } }
  async function action(a) {
    if (a === 'undo') undo(); else if (a === 'fit') fitPage(); else if (a === 'done') el.close();
    else if (a === 'clear') { if (!confirm(T('Remove all the colours from this page?'))) return; remember(0, 0, W, H, pg); pg.fillStyle = '#fff'; pg.fillRect(0, 0, W, H); }
    else if (a === 'save' || a === 'share') { const blob = await new Promise(ok => result().toBlob(ok, 'image/png')), name = (opts.name || 'my-picture') + '.png';
      if (a === 'share') { try { await navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }); } catch (e) {} return; }
      const l = document.createElement('a'), u = URL.createObjectURL(blob); l.href = u; l.download = name; el.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  }
  window.ColoringPaint = { open, get size() { return [W, H]; }, pixel: (x, y) => [...pg.getImageData(x, y, 1, 1).data].slice(0, 3), view: () => view, isWall: (x, y) => wall[y * W + x] === 1 };
})();
