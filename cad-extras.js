/* CAD Forge extras: walk through the rooms in 3D, check the house for a wheelchair, and draw on top of a photo of a floor plan.
 * The page calls CadExtras.init(api) once and gives it what it needs to look at the drawing (see the end of cad-forge.html).
 *   CadExtras.under(u)      the photo below the plan, as SVG        CadExtras.over(u)   the wheelchair check on top of it
 *   CadExtras.point(p)      a click in the plan; true when it was used (setting the scale, moving the photo, "walk from here")
 *   CadExtras.step(dt)      moves the walker; called for every 3D picture
 *   CadExtras.reach(plan)   where a wheelchair can go: { cells, w, h, step, x0, y0, rooms: [{ name, ok, turn }], doors: [id] } */
(function () {
  'use strict';
  var A = null, $ = function (id) { return document.getElementById(id); }, T = function (s) { return window.I18N ? I18N.tr(s) : s; };
  function fill(s, map) { s = T(s); Object.keys(map).forEach(function (k) { s = s.split('{' + k + '}').join(map[k]); }); return s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- distance from a point to a convex shape (0 inside) ----------
  function away(x, y, p) {
    var best = Infinity, pos = 0, neg = 0;
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], cr = dx * (y - a[1]) - dy * (x - a[0]); if (cr > 0) pos = 1; else if (cr < 0) neg = 1;
      var L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0, d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) best = d;
    }
    return pos && neg ? best : 0;
  }
  function inside(x, y, p) { var c = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }

  /* A wheelchair is about 700 mm wide and needs 800 mm to pass; to turn round it needs a circle of 1500 mm.
     The middle of the chair can be wherever nothing is nearer than 370 mm (30 mm of the 400 is left for the grid of 50 mm). Everything it reaches from outside is "ok". */
  var HALF = 370, TURN = 740, STEP = 50, NARROW = 800;
  function reach(plan) {
    var pts = [].concat.apply([], plan.solid); if (!pts.length) return null;
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }), x0 = Math.min.apply(0, xs) - 1200, y0 = Math.min.apply(0, ys) - 1200, w = Math.ceil((Math.max.apply(0, xs) + 1200 - x0) / STEP), h = Math.ceil((Math.max.apply(0, ys) + 1200 - y0) / STEP), step = STEP;
    if (w * h > 600000) { step = Math.ceil(STEP * Math.sqrt(w * h / 600000)); w = Math.ceil(w * STEP / step); h = Math.ceil(h * STEP / step); }
    var gap = new Float32Array(w * h).fill(1e6);
    plan.solid.forEach(function (p) {
      var a = Math.min.apply(0, p.map(function (q) { return q[0]; })) - TURN - step, b = Math.max.apply(0, p.map(function (q) { return q[0]; })) + TURN + step, c = Math.min.apply(0, p.map(function (q) { return q[1]; })) - TURN - step, d = Math.max.apply(0, p.map(function (q) { return q[1]; })) + TURN + step;
      for (var j = Math.max(0, Math.floor((c - y0) / step)); j < Math.min(h, (d - y0) / step); j++) for (var i = Math.max(0, Math.floor((a - x0) / step)); i < Math.min(w, (b - x0) / step); i++) { var k = j * w + i; if (gap[k] > 0) { var g = away(x0 + (i + .5) * step, y0 + (j + .5) * step, p); if (g < gap[k]) gap[k] = g; } }
    });
    var got = new Uint8Array(w * h), st = [0]; got[0] = 1; // the corner of the grid is outside the house
    while (st.length) { var q = st.pop(), x = q % w; var L = x > 0, M = x < w - 1; [L ? q - 1 : -1, M ? q + 1 : -1, q - w, q + w, L ? q - w - 1 : -1, M ? q - w + 1 : -1, L ? q + w - 1 : -1, M ? q + w + 1 : -1].forEach(function (n) { if (n >= 0 && n < got.length && !got[n] && gap[n] >= HALF) { got[n] = 1; st.push(n); } }); }
    // the floor the chair covers: every free place within its half width of a point it reaches
    var cells = new Uint8Array(w * h), r = Math.floor(HALF / step), disc = []; for (var v = -r; v <= r; v++) disc.push(Math.floor(Math.sqrt(HALF * HALF / step / step - v * v)));
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) { var kk = y * w + xx; if (!got[kk]) continue; var rim = gap[kk] < HALF + 2 * step || !(got[kk - 1] && got[kk + 1] && got[kk - w] && got[kk + w]); if (!rim) { cells[kk] = 1; continue; } for (var z = -r; z <= r; z++) { if (y + z < 0 || y + z >= h) continue; var from = (y + z) * w + Math.max(0, xx - disc[z + r]), to = (y + z) * w + Math.min(w - 1, xx + disc[z + r]); cells.fill(1, from, to + 1); } }
    for (var n = 0; n < cells.length; n++) { if (gap[n] <= 0) cells[n] = 0; else if (!cells[n]) cells[n] = 2; }
    var rooms = plan.rooms.map(function (room) { return { name: room.name, ok: false, turn: false, area: 0, free: 0 }; });
    for (var jj = 0; jj < h; jj++) for (var ii = 0; ii < w; ii++) { var m = jj * w + ii, px = x0 + (ii + .5) * step, py = y0 + (jj + .5) * step, at = -1; for (var o = 0; o < plan.rooms.length; o++) if (inside(px, py, plan.rooms[o].poly)) { at = o; break; } if (at < 0) { cells[m] = 0; continue; } var R = rooms[at]; if (gap[m] > 0) R.area++; if (got[m]) { if (gap[m] > HALF + 100) R.ok = true; if (gap[m] >= TURN) R.turn = true; } if (cells[m] === 1) R.free++; }
    return { cells: cells, w: w, h: h, step: step, x0: x0, y0: y0, rooms: rooms, doors: plan.doors.filter(function (d) { return d.width < NARROW; }).map(function (d) { return d.id; }) };
  }

  // ---------- the wheelchair check in the page ----------
  var chair = false, found = null, foundFor = '', picUrl = '';
  function check() {
    var plan = A.plan(), key = JSON.stringify(plan); if (key === foundFor) return; foundFor = key; found = reach(plan); picUrl = '';
    var box = $('chairBox'); if (!found) { box.innerHTML = '<p>' + esc(T('Draw some walls first.')) + '</p>'; return; }
    var c = document.createElement('canvas'), g; c.width = found.w; c.height = found.h; g = c.getContext('2d'); var im = g.createImageData(found.w, found.h); for (var i = 0; i < found.cells.length; i++) { var v = found.cells[i]; if (!v) continue; im.data[i * 4] = v === 1 ? 47 : 216; im.data[i * 4 + 1] = v === 1 ? 143 : 96; im.data[i * 4 + 2] = v === 1 ? 91 : 74; im.data[i * 4 + 3] = v === 1 ? 70 : 120; } g.putImageData(im, 0, 0); picUrl = c.toDataURL();
    var bad = found.rooms.filter(function (r) { return !r.ok; }), tight = found.rooms.filter(function (r) { return r.ok && !r.turn; }), li = function (t) { return '<li>' + esc(t) + '</li>'; }, names = function (l) { return l.map(function (r) { return T(r.name); }).join(', '); };
    box.innerHTML = '<ul>' + (found.doors.length ? li('🔴 ' + fill('Doors under 800 mm wide: {n}. They have a red ring in the plan.', { n: found.doors.length })) : '') + (bad.length ? li('🔴 ' + fill('A wheelchair cannot get into: {rooms}', { rooms: names(bad) })) : '') + (tight.length ? li('🟠 ' + fill('No place to turn round (circle of 1.5 m): {rooms}', { rooms: names(tight) })) : '') + (!found.doors.length && !bad.length && !tight.length && found.rooms.length ? li('🟢 ' + T('A wheelchair can get into every room and turn round there.')) : '') + '</ul><p>' + esc(T('Green: the chair can be here. Red: too narrow. It counts from outside through the outer doors, with the furniture as it stands. A guide, not the building rules of your country.')) + '</p>';
  }
  function over(u) {
    if (!chair) return ''; check(); if (!found) return '';
    var s = '<image href="' + picUrl + '" x="' + found.x0 + '" y="' + found.y0 + '" width="' + found.w * found.step + '" height="' + found.h * found.step + '" preserveAspectRatio="none" style="image-rendering:pixelated;pointer-events:none"/>';
    A.plan().doors.forEach(function (d) { if (found.doors.indexOf(d.id) >= 0) s += '<circle cx="' + d.x + '" cy="' + d.y + '" r="' + (d.width / 2 + 10 * u) + '" fill="none" stroke="#c0392b" stroke-width="' + 3 * u + '"/>'; }); return s;
  }

  // ---------- a photo of a floor plan under the drawing ----------
  var photo = null, mode = '', first = null;
  function keepPhoto() { if (window.MigaStore) { if (photo) MigaStore.set('cad-underlay', { blob: photo.blob, x: photo.x, y: photo.y, w: photo.w, h: photo.h, op: photo.op, show: photo.show }); else MigaStore.del('cad-underlay'); } }
  function under() { return photo && photo.show ? '<image href="' + photo.url + '" x="' + photo.x + '" y="' + photo.y + '" width="' + photo.w + '" height="' + photo.h + '" opacity="' + photo.op + '" preserveAspectRatio="none" style="pointer-events:none"/>' : ''; }
  function marks(u) { if (!first) return ''; return '<circle cx="' + first.x + '" cy="' + first.y + '" r="' + 6 * u + '" fill="none" stroke="#D8604A" stroke-width="' + 2.5 * u + '"/>'; }
  function photoUi() { $('photoTools').hidden = !photo; if (photo) { $('photoOp').value = Math.round(photo.op * 100); $('photoShow').checked = photo.show; } $('photoBtn').classList.toggle('active', !!photo && photo.show); document.querySelectorAll('[data-photo]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-photo') === mode); }); }
  function say(t) { $('photoSay').textContent = t; }
  async function usePhoto(file) {
    try {
      var b = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      var blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', .88); }), box = A.view(), w = box.w * .8, h = w * c.height / c.width; if (h > box.h * .8) { h = box.h * .8; w = h * c.width / c.height; }
      if (photo) URL.revokeObjectURL(photo.url); photo = { blob: blob, url: URL.createObjectURL(blob), x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w: w, h: h, op: .55, show: true }; mode = 'scale'; first = null; $('photoPanel').hidden = false; photoUi(); keepPhoto(); say(T('Now set the scale: tap one end of a wall or a line you know the length of, then the other end.')); A.render();
    } catch (e) { say(T('This picture could not be opened.')); }
  }
  function point(p) {
    if (walking && !mode) { walker.x = p.x; walker.y = p.y; if (blocked(p.x, p.y)) freeSpot(); mark(); return true; }
    if (!photo || !mode) return false;
    if (mode === 'move') { first = first ? null : p; return true; }
    if (!first) { first = p; say(T('Now tap the other end.')); A.render(); return true; }
    var d = Math.hypot(p.x - first.x, p.y - first.y); if (d < 50) return true;
    var v = prompt(T('How long is this in reality, in metres? For example 3.60')), n = parseFloat(String(v || '').replace(',', '.')) * 1000;
    if (n >= 100 && n <= 200000) { var k = n / d; photo.x = first.x + (photo.x - first.x) * k; photo.y = first.y + (photo.y - first.y) * k; photo.w *= k; photo.h *= k; mode = ''; say(T('The scale is set. Choose the Wall tool and draw over the photo.')); keepPhoto(); } else say(T('No length was given. Tap the first end again.'));
    first = null; photoUi(); A.render(); if (n >= 100) A.show({ x: photo.x, y: photo.y, w: photo.w, h: photo.h }); return true;
  }
  function moveBy(dx, dy) { if (!photo || mode !== 'move') return false; photo.x += dx; photo.y += dy; first = null; A.render(); clearTimeout(moveBy.t); moveBy.t = setTimeout(keepPhoto, 500); return true; }

  // ---------- walking ----------
  var walking = false, walker = { x: 0, y: 0, a: 0, up: 0 }, keys = {}, eye = 0, solids = [], stairs = [], level = 0, rise = 0, EYE = 1600, BODY = 200;
  function blocked(x, y) { return solids.some(function (p) { return away(x, y, p) < BODY; }); }
  function freeSpot() { // the freest place in the biggest room
    var best = null; A.plan().rooms.slice().sort(function (a, b) { return b.area - a.area; }).slice(0, 1).forEach(function (r) { var xs = r.poly.map(function (p) { return p[0]; }), ys = r.poly.map(function (p) { return p[1]; }), a = Math.min.apply(0, xs), b = Math.max.apply(0, xs), c = Math.min.apply(0, ys), d = Math.max.apply(0, ys); for (var i = 1; i < 16; i++) for (var j = 1; j < 16; j++) { var x = a + (b - a) * i / 16, y = c + (d - c) * j / 16; if (!inside(x, y, r.poly)) continue; var g = Math.min(1500, Math.min.apply(0, solids.map(function (p) { return away(x, y, p); }))); if (!best || g > best.g) best = { x: x, y: y, g: g, cx: (a + b) / 2, cy: (c + d) / 2 }; } });
    if (best) { walker.x = best.x; walker.y = best.y; walker.a = Math.hypot(best.cx - best.x, best.cy - best.y) > 300 ? Math.atan2(best.cy - best.y, best.cx - best.x) : 0; }
  }
  function start() {
    var plan = A.plan(); if (!plan.rooms.length) { A.toast(T('Draw a closed room first. Then you can walk through it.')); return; }
    walking = true; keys = {}; refresh(); walker.up = 0; freeSpot(); eye = footing(); A.walkMode(true); $('walkPad').hidden = false; $('walkBtn').classList.add('active'); $('walkBtn').firstChild.nodeValue = T('✕ Stop walking'); $('view3d').tabIndex = 0; $('view3d').focus({ preventScroll: true }); mark();
  }
  function stop() { if (!walking) return; walking = false; keys = {}; $('walkPad').hidden = true; $('walkBtn').classList.remove('active'); $('walkBtn').firstChild.nodeValue = T('🚶 Walk inside'); A.walkMode(false); mark(); }
  function refresh() { var p = A.plan(true); solids = p.solid; stairs = p.stairs; level = p.level; rise = p.up; }
  // How high the floor is under your feet: 0 downstairs, the upper floor, or somewhere on the stairs. Half way up you are on the next floor.
  function footing() {
    var z = level * rise; stairs.forEach(function (s) { for (var i = 0; i < s.steps.length; i++) if (inside(walker.x, walker.y, s.steps[i])) { var t = (i + 1) / s.steps.length; z = t * rise; if (level ? t < .45 : t > .55) { A.floor(1 - level); refresh(); } return; } }); return z;
  }
  function step(dt) {
    if (!walking) return; dt = Math.min(.1, dt); var go = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), moved = go || turn;
    walker.a += turn * dt * 1.6; if (go) { var d = go * dt * 1500, x = walker.x + Math.cos(walker.a) * d, y = walker.y + Math.sin(walker.a) * d, stuck = blocked(walker.x, walker.y); if (stuck || !blocked(x, y)) { walker.x = x; walker.y = y; } else if (!blocked(x, walker.y)) walker.x = x; else if (!blocked(walker.x, y)) walker.y = y; } // along the wall instead of stopping dead
    eye += (footing() - eye) * Math.min(1, dt * 7); A.look(walker.x / 1000, (EYE + eye) / 1000, walker.y / 1000, walker.a, walker.up); if (moved) mark();
  }
  function mark() { // you, in the plan
    var svg = $('plan'), g = svg.querySelector('#walker'); if (!walking) { if (g) g.remove(); return; } if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'walker'; g.innerHTML = '<path d="M0 0L1500 -650A1650 1650 0 0 1 1500 650Z" fill="rgba(226,166,59,.35)"/><circle r="210" fill="#E2A63B" stroke="#16202B" stroke-width="40"/>'; svg.appendChild(g); }
    g.setAttribute('transform', 'translate(' + walker.x + ' ' + walker.y + ') rotate(' + walker.a * 180 / Math.PI + ')');
    var r = A.plan().rooms.filter(function (r) { return inside(walker.x, walker.y, r.poly); })[0]; $('walkWhere').textContent = r ? r.name : T('Outside');
  }

  function init(api) {
    A = api;
    $('chairBtn').onclick = function () { chair = !chair; foundFor = ''; this.classList.toggle('active', chair); $('chairBox').hidden = !chair; A.render(); };
    $('photoBtn').onclick = function () { var p = $('photoPanel'); p.hidden = !p.hidden; if (p.hidden) { mode = ''; first = null; A.render(); } photoUi(); };
    $('photoFile').onchange = function () { if (this.files[0]) usePhoto(this.files[0]); this.value = ''; };
    $('photoOp').oninput = function () { photo.op = this.value / 100; A.render(); keepPhoto(); }; $('photoShow').onchange = function () { photo.show = this.checked; photoUi(); A.render(); keepPhoto(); };
    document.querySelectorAll('[data-photo]').forEach(function (b) { b.onclick = function () { var m = b.getAttribute('data-photo'); mode = mode === m ? '' : m; first = null; say(!mode ? '' : mode === 'move' ? T('Drag the photo to its place. Press Move again when it is right.') : T('Tap one end of a wall or a line you know the length of, then the other end.')); photoUi(); A.render(); }; });
    $('photoDel').onclick = function () { if (!confirm(T('Take the photo away? Your drawing stays.'))) return; URL.revokeObjectURL(photo.url); photo = null; mode = ''; first = null; keepPhoto(); say(''); photoUi(); A.render(); };
    if (window.MigaStore) MigaStore.get('cad-underlay').then(function (d) { if (!d || !d.blob || photo) return; photo = Object.assign({}, d, { url: URL.createObjectURL(d.blob) }); photoUi(); A.render(); });
    $('walkBtn').onclick = function () { if (walking) stop(); else start(); };
    var MAP = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
    document.addEventListener('keydown', function (e) { if (!walking || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return; if (e.key === 'Escape') { stop(); e.stopImmediatePropagation(); return; } var k = MAP[e.key.toLowerCase()]; if (k) { keys[k] = 1; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    document.addEventListener('keyup', function (e) { var k = MAP[e.key.toLowerCase()]; if (k) keys[k] = 0; }); window.addEventListener('blur', function () { keys = {}; });
    $('walkPad').querySelectorAll('[data-go]').forEach(function (b) { var k = b.getAttribute('data-go'), off = function () { keys[k] = 0; }; b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.setPointerCapture(e.pointerId); keys[k] = 1; }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { b.addEventListener(t, off); }); b.addEventListener('contextmenu', function (e) { e.preventDefault(); }); });
    var cv = $('view3d'), last = null;
    cv.addEventListener('pointerdown', function (e) { if (walking) { last = e; cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); } }); cv.addEventListener('pointermove', function (e) { if (!walking || !last) return; walker.a -= (e.clientX - last.clientX) * .005; walker.up = Math.max(-1, Math.min(1, walker.up + (e.clientY - last.clientY) * .004)); last = e; mark(); }); ['pointerup', 'pointercancel'].forEach(function (t) { cv.addEventListener(t, function () { last = null; }); });
    photoUi();
  }
  window.CadExtras = { init: init, reach: reach, under: under, over: over, marks: marks, point: point, moveBy: moveBy, step: step, stop: stop, refresh: refresh, mark: mark, get walking() { return walking; }, get moving() { return !!photo && mode === 'move'; }, get walker() { return walker; }, get photo() { return photo; } };
})();
