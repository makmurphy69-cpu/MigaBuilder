/* slide-present.js — Slide Forge's "Rehearse & present" mode.
 * Shows one slide at a time with the speaker notes, the next slide, and a pace timer: you set how long
 * the talk should be, each slide gets a share of that time (more text = more time), and the bar tells
 * you whether you are on time, ahead or behind. An audience window (for a projector or second screen)
 * shows only the slide. Rehearsal times are kept in this browser so you can compare runs.
 * Reads the deck from window.SlideForgeDeck (slide-forge.html).
 */
(function () {
  'use strict';
  const btn = document.getElementById('presentBtn');
  if (!btn) return;
  const KEY = 'slideForgeRehearsal';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = ms => { const neg = ms < 0, s = Math.round(Math.abs(ms) / 1000); return (neg ? '-' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const words = t => (String(t || '').match(/\S+/g) || []).length;

  const CSS = `
.spv{position:fixed;inset:0;z-index:2147483000;background:#081826;color:#EDEAE0;display:flex;flex-direction:column;font-family:'IBM Plex Sans',system-ui,sans-serif}
.spv button,.spv select{font:inherit}
.spv-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px;border-bottom:1px solid rgba(111,209,224,.28)}
.spv-bar .grow{flex:1 1 auto}
.spv-bar label{display:inline-flex;align-items:center;gap:6px;margin:0;font-size:14px;color:inherit;white-space:nowrap}.spv-bar select{padding:4px 6px}
.spv-chip{padding:3px 10px;border-radius:999px;font-weight:700;font-size:14px;background:rgba(78,158,115,.25);color:#9BE0B9;white-space:nowrap}
.spv-chip.behind{background:rgba(226,166,59,.25);color:#F3C77A}.spv-chip.late{background:rgba(216,96,74,.3);color:#FFB3A6}.spv-chip.ahead{background:rgba(111,209,224,.2);color:#9FE6F1}
.spv-tot{font-family:'IBM Plex Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:15px;white-space:nowrap}
.spv-b{border:1px solid rgba(111,209,224,.35);background:transparent;color:inherit;border-radius:8px;padding:6px 10px;cursor:pointer}
.spv-b:disabled{opacity:.4;cursor:default}
.spv-b.main{background:#E2A63B;color:#3A2808;border-color:#E2A63B;font-weight:700}
.spv-body{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,2fr) minmax(260px,1fr);gap:14px;padding:12px;overflow:auto;align-content:start}
.spv-stage{display:flex;flex-direction:column;gap:8px;min-width:0}
.spv-side{display:flex;flex-direction:column;gap:10px;min-width:0}
.spv-slidetime{font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:clamp(26px,4vw,40px);font-variant-numeric:tabular-nums;line-height:1.1}
.spv-slidetime small{font-size:14px;opacity:.7;font-family:'IBM Plex Sans',system-ui,sans-serif}
.spv-bar2{height:8px;border-radius:4px;background:rgba(237,234,224,.12);overflow:hidden}.spv-bar2 i{display:block;height:100%;width:0;background:#4E9E73}.spv-bar2 i.over{background:#D8604A}
.spv-notes{background:rgba(237,234,224,.07);border-left:3px solid #E2A63B;padding:10px 12px;font-size:clamp(16px,1.6vw,20px);line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}
.spv-notes.none{opacity:.6;font-size:14px}
.spv-next{font-size:14px;opacity:.85}.spv-next b{display:block;font-size:12px;opacity:.7;text-transform:uppercase;letter-spacing:.05em}
.spv-nav{display:flex;gap:10px;padding:10px 12px;border-top:1px solid rgba(111,209,224,.28)}
.spv-nav .spv-b{flex:1;padding:14px;font-size:18px}
.spv-end{max-width:760px;margin:0 auto;padding:10px}
.spv-end table{width:100%;border-collapse:collapse;font-size:14px}.spv-end th,.spv-end td{text-align:left;padding:6px 8px;border-bottom:1px solid rgba(237,234,224,.14)}
.spv-end td.num,.spv-end th.num{text-align:right;font-family:'IBM Plex Mono',ui-monospace,monospace}
.spv-end .over{color:#FFB3A6}.spv-end .under{color:#9FE6F1}
.spx{position:relative;width:100%;aspect-ratio:16/9;container-type:inline-size;background:#fff;color:#16202B;overflow:hidden;border-radius:4px;box-shadow:0 6px 30px rgba(0,0,0,.4)}
.spx .in{position:absolute;inset:6cqw 6cqw 5cqw;display:flex;flex-direction:column;gap:2.4cqw}
.spx h1{margin:auto 0;font:700 5.6cqw/1.15 Arial,sans-serif}
.spx h2{margin:0;font:700 4.2cqw/1.15 Arial,sans-serif}
.spx ul{margin:0;padding-left:3.4cqw;font:2.6cqw/1.4 Arial,sans-serif}.spx li{margin:.6cqw 0}
.spx .cols{display:grid;grid-template-columns:1.25fr 1fr;gap:3cqw;min-height:0;flex:1}
.spx .media{min-height:0;display:flex;align-items:center;justify-content:center}
.spx .media img,.spx .media video{max-width:100%;max-height:100%;object-fit:contain}
.spx.full .media{position:absolute;inset:0}.spx.full .media img,.spx.full .media video{width:100%;height:100%;object-fit:cover;max-height:none}
.spx.full .band{position:absolute;left:0;right:0;bottom:0;padding:3cqw 6cqw;opacity:.88}
.spx .bottom{display:flex;flex-direction:column;gap:2cqw;min-height:0;flex:1}.spx .bottom .media{flex:1}
@media (max-width:820px){.spv-body{grid-template-columns:1fr}.spv-bar{font-size:13px}.spv-bar .spv-hide-s{display:none}}
`;

  function slideHTML(i, deck, theme) {
    const c = h => '#' + h;
    if (i === 0) return '<div class="spx" style="background:' + c(theme.title) + ';color:' + c(theme.titleText) + '"><div class="in"><h1>' + esc(deck.title) + '</h1></div></div>';
    const s = deck.slides[i - 1];
    const bullets = (s.bullets || []).filter(b => b && b.trim());
    const ul = bullets.length ? '<ul>' + bullets.map(b => '<li>' + esc(b) + '</li>').join('') + '</ul>' : '';
    const h2 = '<h2 style="color:' + c(theme.heading) + '">' + esc(s.title) + '</h2>';
    const media = s.mediaDataUrl ? '<div class="media">' + (s.mediaType === 'video' ? '<video src="' + s.mediaDataUrl + '" controls playsinline></video>' : '<img src="' + s.mediaDataUrl + '" alt="">') + '</div>' : '';
    if (media && s.position === 'full') return '<div class="spx full">' + media + '<div class="band" style="background:' + c(theme.title) + ';color:' + c(theme.titleText) + '"><h2 style="color:inherit">' + esc(s.title) + '</h2></div></div>';
    if (media && s.position === 'bottom') return '<div class="spx" style="color:' + c(theme.body) + '"><div class="in">' + h2 + '<div class="bottom">' + ul + media + '</div></div></div>';
    if (media) return '<div class="spx" style="color:' + c(theme.body) + '"><div class="in">' + h2 + '<div class="cols"><div>' + ul + '</div>' + media + '</div></div></div>';
    return '<div class="spx" style="color:' + c(theme.body) + '"><div class="in">' + h2 + ul + '</div></div>';
  }

  let P = null; // the running presentation
  let root = null, tick = 0, audience = null, wake = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
  function store(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* full */ } }

  function plan(deck, targetMin) {
    const w = [8].concat(deck.slides.map(s => Math.max(15, words((s.bullets || []).join(' ')) + words(s.notes) + 6)));
    const sum = w.reduce((a, b) => a + b, 0), total = targetMin * 60000;
    return w.map(x => total * x / sum);
  }
  const nowOn = () => P.times[P.i] + (P.paused ? 0 : performance.now() - P.since);
  const elapsed = () => P.times.reduce((a, b) => a + b, 0) + (P.paused ? 0 : performance.now() - P.since);
  function bank() { if (!P.paused) { const t = performance.now(); P.times[P.i] += t - P.since; P.since = t; } }

  function open() {
    const deck = window.SlideForgeDeck;
    if (!deck || !deck.slides.length) return;
    if (!document.getElementById('spv-css')) { const st = document.createElement('style'); st.id = 'spv-css'; st.textContent = CSS; document.head.appendChild(st); }
    const saved = load();
    const n = deck.slides.length + 1;
    const target = saved.target || Math.max(2, Math.round(n * 1.2));
    P = { deck, theme: deck.theme(), n, i: 0, times: new Array(n).fill(0), since: performance.now(), paused: false, target, planned: plan(deck, target), warned1: false, warned0: false, done: false, last: saved.title === deck.title && Array.isArray(saved.times) && saved.times.length === n ? saved.times : null };
    root = document.createElement('div'); root.className = 'spv'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Rehearse and present');
    root.innerHTML =
      '<div class="spv-bar"><b id="spvPos"></b><span class="spv-tot" id="spvTot"></span><span class="spv-chip" id="spvPace" aria-live="polite"></span><span class="grow"></span>' +
      '<label>Aim for <select id="spvTarget">' + [2, 3, 5, 7, 10, 12, 15, 20, 25, 30, 45, 60].concat(target).filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => a - b).map(m => '<option value="' + m + '">' + m + ' min</option>').join('') + '</select></label>' +
      '<label class="spv-hide-s"><input type="checkbox" id="spvSound" checked> Sound</label>' +
      '<button class="spv-b" id="spvPause">⏸ Pause</button><button class="spv-b spv-hide-s" id="spvAud" title="Open a window with only the slides, for a projector or second screen">🖥 Audience window</button><button class="spv-b" id="spvFs" title="Full screen">⛶</button><button class="spv-b" id="spvExit">✕ Exit</button></div>' +
      '<div class="spv-body" id="spvBody"></div>' +
      '<div class="spv-nav"><button class="spv-b" id="spvPrev">◀ Back</button><button class="spv-b main" id="spvNext">Next ▶</button></div>';
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    const $ = id => root.querySelector('#' + id);
    $('spvTarget').value = String(target);
    $('spvTarget').onchange = () => { P.target = +$('spvTarget').value; P.planned = plan(P.deck, P.target); P.warned1 = P.warned0 = false; const s = load(); s.target = P.target; store(s); update(); };
    $('spvPause').onclick = togglePause;
    $('spvNext').onclick = next; $('spvPrev').onclick = prev;
    $('spvExit').onclick = close;
    $('spvAud').onclick = openAudience;
    $('spvFs').onclick = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen(); } catch (e) { /* not allowed */ } };
    let x0 = null;
    root.addEventListener('touchstart', e => { if (e.target.closest('.spx')) x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) (dx < 0 ? next : prev)(); }, { passive: true });
    document.addEventListener('keydown', onKey);
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {}); } catch (e) { /* no wake lock */ }
    tick = setInterval(update, 250);
    show();
  }
  function onKey(e) {
    if (!P || /input|select|textarea/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape' && !document.fullscreenElement) close();
    else if (e.key === 'p' || e.key === 'P') togglePause();
  }
  function togglePause() { if (!P || P.done) return; if (P.paused) { P.paused = false; P.since = performance.now(); } else { bank(); P.paused = true; } update(); }
  function next() { if (!P) return; if (P.done) return; bank(); if (P.i < P.n - 1) { P.i++; show(); } else finish(); }
  function prev() { if (!P) return; if (P.done) { P.done = false; P.paused = false; P.since = performance.now(); show(); return; } bank(); if (P.i > 0) { P.i--; show(); } }

  function beep(f, d, when) {
    if (!root || !root.querySelector('#spvSound').checked) return;
    try {
      const ac = beep.ac = beep.ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (when || 0);
      o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.start(t); o.stop(t + d + 0.05);
    } catch (e) { /* no sound */ }
  }

  function show() {
    const $ = id => root.querySelector('#' + id);
    const s = P.i ? P.deck.slides[P.i - 1] : null;
    const nextTitle = P.i < P.n - 1 ? P.deck.slides[P.i].title : '';
    const notes = s ? (s.notes || '').trim() : '';
    $('spvBody').innerHTML = '<div class="spv-stage">' + slideHTML(P.i, P.deck, P.theme) + '</div>' +
      '<div class="spv-side"><div class="spv-slidetime" id="spvSlide"></div><div class="spv-bar2"><i id="spvSlideBar"></i></div>' +
      '<div class="spv-notes' + (notes ? '' : ' none') + '">' + (notes ? esc(notes) : (P.i === 0 ? 'Title slide — introduce yourself and the topic.' : 'No speaker notes for this slide. Add them in the slide list.')) + '</div>' +
      '<div class="spv-next"><b>Next</b>' + (nextTitle ? esc(nextTitle) : 'The end — press Next to finish') + '</div>' +
      (P.last ? '<div class="spv-next"><b>Last rehearsal</b>' + fmt(P.last[P.i] * 1000) + ' on this slide</div>' : '') + '</div>';
    $('spvPrev').disabled = P.i === 0;
    $('spvNext').textContent = P.i < P.n - 1 ? 'Next ▶' : 'Finish ✓';
    pushAudience();
    update();
  }
  function update() {
    if (!P || !root) return;
    const $ = id => root.querySelector('#' + id);
    const el = elapsed(), target = P.target * 60000;
    $('spvPos').textContent = 'Slide ' + (P.i + 1) + ' / ' + P.n;
    $('spvTot').textContent = fmt(el) + ' of ' + fmt(target);
    $('spvPause').textContent = P.paused ? '▶ Continue' : '⏸ Pause';
    if (P.done) return;
    const on = nowOn(), plannedHere = P.planned[P.i];
    const start = P.planned.slice(0, P.i).reduce((a, b) => a + b, 0);
    const delta = el - (start + Math.min(on, plannedHere)); // > 0: behind
    const chip = $('spvPace');
    if (Math.abs(delta) < 10000) { chip.textContent = P.paused ? '⏸ Paused' : '✓ On time'; chip.className = 'spv-chip'; }
    else if (delta > 0) { chip.textContent = fmt(delta) + ' behind'; chip.className = 'spv-chip ' + (delta > 60000 ? 'late' : 'behind'); }
    else { chip.textContent = fmt(-delta) + ' ahead'; chip.className = 'spv-chip ahead'; }
    const left = plannedHere - on;
    const st = $('spvSlide');
    if (st) {
      st.innerHTML = (left >= 0 ? fmt(left) + ' <small>left on this slide</small>' : '+' + fmt(-left) + ' <small>over on this slide</small>');
      const bar = $('spvSlideBar'); bar.style.width = Math.min(100, on / plannedHere * 100) + '%'; bar.className = left < 0 ? 'over' : '';
    }
    if (!P.warned1 && target > 120000 && el >= target - 60000) { P.warned1 = true; beep(880, 0.18); }
    if (!P.warned0 && el >= target) { P.warned0 = true; beep(660, 0.25); beep(520, 0.4, 0.3); }
  }
  function finish() {
    bank(); P.paused = true; P.done = true;
    const secs = P.times.map(t => Math.round(t / 1000));
    store(Object.assign(load(), { title: P.deck.title, times: secs, target: P.target, at: new Date().toISOString() }));
    const total = P.times.reduce((a, b) => a + b, 0), target = P.target * 60000, diff = total - target;
    const rows = P.times.map((t, k) => { const d = t - P.planned[k]; return '<tr><td>' + (k + 1) + '. ' + esc(k ? P.deck.slides[k - 1].title : P.deck.title) + '</td><td class="num">' + fmt(P.planned[k]) + '</td><td class="num ' + (d > 15000 ? 'over' : d < -15000 ? 'under' : '') + '">' + fmt(t) + '</td>' + (P.last ? '<td class="num">' + fmt(P.last[k] * 1000) + '</td>' : '') + '</tr>'; }).join('');
    root.querySelector('#spvBody').innerHTML = '<div class="spv-end" style="grid-column:1/-1"><h2 style="font-family:\'Space Grotesk\',sans-serif;margin:4px 0 6px">' + (Math.abs(diff) < 30000 ? '🎯 Right on time' : diff > 0 ? '⏰ ' + fmt(diff) + ' too long' : '⚡ ' + fmt(-diff) + ' shorter than planned') + '</h2>' +
      '<p>Your time: <b>' + fmt(total) + '</b> · Planned: <b>' + fmt(target) + '</b></p><p>Slides in red took much longer than their share: shorten their notes or split them.</p>' +
      '<div style="overflow-x:auto"><table><thead><tr><th>Slide</th><th class="num">Planned</th><th class="num">You</th>' + (P.last ? '<th class="num">Last time</th>' : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="spv-b main" id="spvAgain">↻ Rehearse again</button><button class="spv-b" id="spvCsv">⬇ Times (CSV)</button><button class="spv-b" id="spvClose">Close</button></div></div>';
    root.querySelector('#spvPace').textContent = '🏁 Finished'; root.querySelector('#spvPace').className = 'spv-chip';
    root.querySelector('#spvNext').disabled = true; root.querySelector('#spvPrev').disabled = false;
    root.querySelector('#spvAgain').onclick = () => { close(); open(); };
    root.querySelector('#spvClose').onclick = close;
    root.querySelector('#spvCsv').onclick = () => {
      const q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const lines = ['slide,title,planned seconds,your seconds'].concat(P.times.map((t, k) => [k + 1, q(k ? P.deck.slides[k - 1].title : P.deck.title), Math.round(P.planned[k] / 1000), Math.round(t / 1000)].join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' })); a.download = 'rehearsal-times.csv'; document.body.appendChild(a); a.click(); a.remove();
    };
    update();
  }
  function close() {
    if (!root) return;
    clearInterval(tick); document.removeEventListener('keydown', onKey);
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) { /* ignore */ } }
    if (wake) { try { wake.release(); } catch (e) { /* ignore */ } wake = null; }
    if (audience && !audience.closed) audience.close();
    audience = null;
    root.remove(); root = null; P = null;
    document.documentElement.style.overflow = '';
    btn.focus();
  }

  function openAudience() {
    audience = window.open('', 'slideForgeAudience', 'width=1024,height=600');
    if (!audience) { alert('Your browser blocked the audience window. Allow pop-ups for this site and try again.'); return; }
    audience.document.open();
    audience.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(P.deck.title) + '</title><style>' + CSS + 'html,body{margin:0;height:100%;background:#000}body{display:flex;align-items:center;justify-content:center}#s{width:min(100vw,177.78vh)}#fs{position:fixed;top:8px;right:8px;opacity:.5;font-size:14px;cursor:pointer}</style></head><body><div id="s"></div><button id="fs" onclick="document.documentElement.requestFullscreen()">⛶ Full screen</button></body></html>');
    audience.document.close();
    pushAudience();
  }
  function pushAudience() {
    if (!audience || audience.closed || !P) return;
    const el = audience.document.getElementById('s');
    if (el) el.innerHTML = slideHTML(P.i, P.deck, P.theme);
  }

  btn.addEventListener('click', open);
  window.SlidePresent = { open, next, prev, close, get state() { return P && { i: P.i, n: P.n, done: P.done, target: P.target, planned: P.planned.slice(), times: P.times.slice() }; } };
})();
