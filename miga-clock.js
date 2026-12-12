/* miga-clock.js — a two-player game clock (chess clock) for board-game tools.
 *
 *   const clock = MigaClock.create(container, {
 *     sides: [{ id: 'w', label: 'White' }, { id: 'b', label: 'Black' }],
 *     onFlag: side => { ... },          // a player ran out of time
 *     sound: () => true,                // play the low-time and flag beeps?
 *   });
 *   clock.setup(300, 3);                // 5 minutes + 3 seconds per move (0 = no clock: hidden)
 *   clock.moved('w');                   // White finished a move: add the increment, Black's time runs
 *   clock.pause(); clock.resume();
 *   clock.state() / clock.load(state);  // save with the game
 *
 * The clock starts after the first move, so the first player can think without losing time.
 * Times are kept in milliseconds; the page decides what happens on flag.
 */
(function () {
  'use strict';
  const CSS = '.mclock{display:flex;gap:8px;align-items:stretch;margin:0 0 10px}.mclock[hidden]{display:none}' +
    '.mclock .mc-side{flex:1 1 0;min-width:0;border:1px solid var(--line,rgba(111,209,224,.28));border-radius:10px;padding:6px 10px;background:rgba(127,127,127,.08);color:inherit;font:inherit;text-align:left;cursor:default}' +
    '.mclock .mc-side small{display:block;font-size:12px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.mclock .mc-side b{display:block;font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:clamp(22px,5vw,30px);font-variant-numeric:tabular-nums;line-height:1.15}' +
    '.mclock .mc-side.on{border-color:var(--cyan,#6FD1E0);box-shadow:0 0 0 2px var(--cyan,#6FD1E0) inset;background:rgba(111,209,224,.2)}' +
    '.mclock .mc-side.low b{color:var(--amber,#E2A63B)}.mclock .mc-side.flag{border-color:var(--error,#D8604A);background:rgba(216,96,74,.18)}.mclock .mc-side.flag b{color:var(--error,#D8604A)}' +
    '.mclock .mc-pause{flex:0 0 auto;border:1px solid var(--line,rgba(111,209,224,.28));border-radius:10px;background:transparent;color:inherit;font-size:20px;padding:0 12px;cursor:pointer}' +
    '.mclock .mc-pause:disabled{opacity:.4;cursor:default}';

  function fmt(ms) {
    ms = Math.max(0, ms);
    const s = ms / 1000;
    if (s < 20) return Math.floor(s) + '.' + Math.floor((ms % 1000) / 100);
    const t = Math.ceil(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), r = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
  }

  let ac = null;
  function beep(freq, dur) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.frequency.value = freq; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* no sound */ }
  }

  function create(container, opts) {
    if (!document.getElementById('mclock-css')) { const st = document.createElement('style'); st.id = 'mclock-css'; st.textContent = CSS; document.head.appendChild(st); }
    const sides = opts.sides, ids = sides.map(s => s.id);
    const root = document.createElement('div'); root.className = 'mclock'; root.hidden = true; root.setAttribute('role', 'timer');
    const tiles = {};
    let pauseBtn = null;
    sides.forEach((s, i) => {
      const d = document.createElement('div'); d.className = 'mc-side'; d.dataset.side = s.id;
      d.innerHTML = '<small></small><b>0:00</b>';
      tiles[s.id] = d; root.appendChild(d);
      if (i === 0) {
        const p = document.createElement('button'); p.type = 'button'; p.className = 'mc-pause'; p.textContent = '⏸'; p.title = 'Pause the clock'; p.setAttribute('aria-label', 'Pause the clock');
        p.onclick = () => { if (st.running) api.pause(); else api.resume(); };
        root.appendChild(p); pauseBtn = p;
      }
    });
    container.appendChild(root);

    let st = { base: 0, inc: 0, t: {}, turn: null, running: false, flagged: null, started: false };
    let last = 0, timer = 0, warned = {};
    const other = id => ids[1 - ids.indexOf(id)];

    function render() {
      root.hidden = !st.base;
      ids.forEach(id => {
        const d = tiles[id], ms = st.t[id] || 0, s = sides[ids.indexOf(id)];
        d.querySelector('small').textContent = (typeof s.label === 'function' ? s.label() : s.label) + (st.turn === id && st.started && !st.running && !st.flagged && !st.done ? ' — paused' : '');
        d.querySelector('b').textContent = fmt(ms);
        d.classList.toggle('on', st.turn === id && st.started && !st.flagged && !st.done);
        d.classList.toggle('low', ms > 0 && ms < 10000);
        d.classList.toggle('flag', st.flagged === id);
      });
      pauseBtn.disabled = !st.started || !!st.flagged || !!st.done;
      pauseBtn.textContent = st.running ? '⏸' : '▶';
      pauseBtn.title = st.running ? 'Pause the clock' : 'Continue the clock';
      pauseBtn.setAttribute('aria-label', pauseBtn.title);
    }
    function tick() {
      if (!st.running) return;
      const now = performance.now(), id = st.turn;
      st.t[id] -= now - last; last = now;
      if (st.t[id] < 10000 && !warned[id]) { warned[id] = true; if (!opts.sound || opts.sound()) beep(880, 0.15); }
      if (st.t[id] <= 0) {
        st.t[id] = 0; st.running = false; st.flagged = id; clearInterval(timer);
        if (!opts.sound || opts.sound()) { beep(440, 0.4); setTimeout(() => beep(330, 0.6), 420); }
        render(); if (opts.onFlag) opts.onFlag(id); return;
      }
      render();
    }
    function run() { clearInterval(timer); last = performance.now(); st.running = true; timer = setInterval(tick, 100); render(); }

    const api = {
      setup(baseSec, incSec, firstTurn) {
        clearInterval(timer); warned = {};
        st = { base: +baseSec || 0, inc: +incSec || 0, t: {}, turn: firstTurn || ids[0], running: false, flagged: null, started: false };
        ids.forEach(id => { st.t[id] = st.base * 1000; });
        render();
      },
      /* side finished its move: add its increment and start the other side's time. */
      moved(side) {
        if (!st.base || st.flagged || st.done) return;
        if (st.running && st.turn === side) tick();
        if (st.flagged) return;
        if (st.started) st.t[side] += st.inc * 1000;
        st.started = true; st.turn = other(side);
        if (st.t[side] >= 10000) warned[side] = false;
        run();
      },
      /* the game is over: stop for good (until setup). */
      finish() { api.pause(); st.done = true; render(); },
      pause() { if (st.running) { tick(); st.running = false; clearInterval(timer); render(); } },
      resume() { if (st.base && st.started && !st.flagged && !st.done && !st.running) run(); },
      stop() { api.pause(); },
      get enabled() { return !!st.base; },
      get running() { return st.running; },
      get flagged() { return st.flagged; },
      left(side) { if (st.running) tick(); return st.t[side]; },
      state() { if (st.running) tick(); return JSON.parse(JSON.stringify(Object.assign({}, st, { running: false }))); },
      load(s) { clearInterval(timer); warned = {}; st = Object.assign({ base: 0, inc: 0, t: {}, turn: ids[0], running: false, flagged: null, started: false }, s || {}, { running: false }); render(); },
      render,
      fmt,
    };
    return api;
  }
  window.MigaClock = { create, fmt };
})();
