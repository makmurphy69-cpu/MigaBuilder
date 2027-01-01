/* miga-class.js — a class game: the teacher's screen shows a code, students answer on their own phones.
 *
 *   MigaClass.quiz(questions, { title })   // opens the game on the teacher's screen
 *     questions: [{ q: 'text', opts: ['A', 'B', 'C', 'D'], a: 2, why: 'explanation', pic: '<svg…>' }]
 *     a: index of the right option, several as [0, 2], or -1 for a poll (no right answer, no points)
 *     x: 2 for double points, 0 for none · time: seconds · type: 'text' with accept: ['answer', 'another spelling']
 *   MigaClass.student(container, code)     // the phone side (class.html)
 *
 * It is built on miga-link.js. One device can only link with one other, so the teacher keeps a few
 * "seats" open, each with its own code (the class code + two letters). A student's phone finds an
 * open seat and links to it; the teacher then opens the next seat. Questions and answers go straight
 * between the devices; MigaBuilder's connection service only passes the first handshake.
 */
(function () {
  'use strict';
  if (window.MigaClass) return;
  const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const seatCode = (base, n) => base + ALPHA[Math.floor(n / ALPHA.length) % ALPHA.length] + ALPHA[n % ALPHA.length];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#d64545', '#2f7bd8', '#c99a12', '#2f9e6b', '#8a4fc4', '#d8602f'];
  const SHAPES = ['▲', '◆', '●', '■', '★', '⬟'];
  const OPEN_SEATS = 8, MAX_SEATS = 240;
  const here = (document.currentScript && document.currentScript.src) || location.href;
  const url = f => new URL(f, here).href;
  function load(src) { return new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
  async function ready() {
    if (!window.MigaLink || !window.MigaLink.peek) await load(url('miga-link.js'));
    if (window.I18N && I18N.getLang && I18N.getLang() !== 'en') { await load(url('i18n/miga-link.js')).catch(() => {}); await load(url('i18n/miga-class.js')).catch(() => {}); }
  }

  // ---------------------------------------------------------------- the teacher's room
  function host(h) {
    const base = MigaLink.newCode(8);
    const room = { code: base, students: new Map(), closed: false };
    let next = 0;
    const seats = new Set();
    function openSeat() {
      if (room.closed || next >= MAX_SEATS) return;
      const n = next++; seats.add(n);
      let st = null, opened = false, ready = false, empty = 0;
      const link = MigaLink.host({
        many: true, // one of several open seats: the waiting requests may have to take turns
        onStatus(t, k) { if (k === 'wait') ready = true; },
        // A phone answered: open the next seat at once. When two phones wanted the same seat this one may never connect,
        // and if it still counted as free, a whole class could wait for a few dead seats.
        onAnswer() { seats.delete(n); fill(); setTimeout(() => { if (!opened) link.close(); }, 30000); },
        onOpen() { opened = true; seats.delete(n); fill(); },
        onMessage(m) {
          if (!m) return;
          if (m.t === 'hi') {
            let name = String(m.name || '').trim().slice(0, 24) || 'Player';
            const old = [...room.students.values()].find(s => s.name === name && !s.link.open);
            if (old) { st = old; st.link = link; st.online = true; }
            else {
              let k = 2; const taken = new Set([...room.students.values()].map(s => s.name)); const b = name; while (taken.has(name)) name = b + ' ' + (k++);
              st = { id: 's' + n, name, link, score: 0, answers: {}, online: true }; room.students.set(st.id, st);
            }
            link.send({ t: 'welcome', name: st.name });
            if (h.onJoin) h.onJoin(st);
          } else if (st && h.onMessage) h.onMessage(st, m);
        },
        onClose() { if (st) { st.online = false; if (h.onLeave) h.onLeave(st); } },
        onError() { seats.delete(n); if (!opened) fill(); }
      }, seatCode(base, n));
      link.seat = n;
      // A phone may take a seat and then vanish (screen off, no network): give that seat up and open another.
      const look = setInterval(async () => {
        if (opened || room.closed || !seats.has(n)) return clearInterval(look);
        if (!ready) return;
        empty = await MigaLink.peek(link.code) ? 0 : empty + 1;
        if (empty > 1 && !opened) { clearInterval(look); link.close(); seats.delete(n); fill(); }
      }, 30000);
    }
    function fill() { while (!room.closed && seats.size < OPEN_SEATS) openSeat(); }
    room.broadcast = m => room.students.forEach(s => { if (s.online) s.link.send(m); });
    room.send = (st, m) => st.online && st.link.send(m);
    room.close = () => { room.closed = true; room.students.forEach(s => { try { s.link.send({ t: 'bye' }); s.link.close(); } catch (e) { /* gone */ } }); };
    fill();
    return room;
  }

  // ---------------------------------------------------------------- a student's phone
  function join(code, name, h) {
    const base = MigaLink.cleanCode(code).slice(0, 8);
    const ctl = { closed: false, send: () => false, close() { ctl.closed = true; if (ctl.link) ctl.link.close(); } };
    const bad = new Set();
    async function findSeat() {
      for (let start = 0; start < MAX_SEATS && !ctl.closed; start += 12) {
        const ns = Array.from({ length: 12 }, (_, i) => start + i).filter(n => !bad.has(n));
        const hits = await Promise.all(ns.map(n => MigaLink.peek(seatCode(base, n)).then(ok => ok ? n : -1)));
        const open = hits.filter(n => n >= 0);
        if (open.length) return open[Math.floor(Math.random() * open.length)];
      }
      return -1;
    }
    let seen = false;
    async function attempt(tries) {
      if (ctl.closed) return;
      h.onStatus && h.onStatus('Looking for the class…');
      const n = await findSeat();
      if (ctl.closed) return;
      // Once a seat was seen the class exists: when many join together, the next free seats take a moment.
      if (n < 0) { if (tries < (seen ? 60 : 8)) { setTimeout(() => attempt(tries + 1), 1000 + Math.random() * 500); h.onStatus && h.onStatus('Waiting for the teacher’s screen…'); } else h.onStatus && h.onStatus('No class found with this code. Check the code on the big screen.', 'bad'); return; }
      seen = true;
      let open = false, over = false;
      // Two phones may grab the same seat at once; the one that is left out tries another.
      const again = () => { if (open || over || ctl.closed) return; over = true; bad.add(n); try { link.close(); } catch (e) { /* closed */ } setTimeout(() => attempt(0), 100 + Math.random() * 600); };
      const link = ctl.link = MigaLink.join(seatCode(base, n), {
        take: true,
        onStatus: (t, k) => { if (!over && (open || k !== 'bad') && h.onStatus) h.onStatus(t, k); },
        onOpen() { if (over) return; open = true; link.send({ t: 'hi', name }); },
        onMessage: m => h.onMessage && h.onMessage(m),
        onClose: () => { if (open && h.onClose) h.onClose(); },
        onError: again
      });
      ctl.send = m => link.send(m);
      setTimeout(again, 12000);
    }
    attempt(0);
    return ctl;
  }

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById('mclass-css')) return;
    const st = document.createElement('style'); st.id = 'mclass-css';
    st.textContent = '.mclass{position:fixed;inset:0;z-index:5000;background:#081826;color:#EDEAE0;overflow:auto;font-family:"IBM Plex Sans",system-ui,sans-serif;display:flex;flex-direction:column}' +
      '.mclass *{box-sizing:border-box}.mclass .mc-top{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;background:rgba(255,255,255,.06);flex-wrap:wrap}.mclass .mc-top b{font:700 18px "Space Grotesk",sans-serif}' +
      '.mclass button{font:inherit;cursor:pointer;border-radius:6px;border:0;padding:10px 16px;font-weight:700}.mclass .mc-p{background:#E2A63B;color:#4A3410}.mclass .mc-s{background:rgba(255,255,255,.14);color:#fff}' +
      '.mclass .mc-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:18px;gap:14px;text-align:center;width:100%;max-width:1200px;margin:0 auto}' +
      '.mclass h1{font:700 clamp(24px,4.2vw,46px)/1.15 "Space Grotesk",sans-serif;margin:0;overflow-wrap:anywhere}.mclass h2{font:700 clamp(18px,2.6vw,28px) "Space Grotesk",sans-serif;margin:0}' +
      '.mclass .mc-code{font:700 clamp(34px,7vw,80px) "IBM Plex Mono",monospace;letter-spacing:.12em;background:#fff;color:#081826;border-radius:10px;padding:6px 22px}' +
      '.mclass .mc-join{display:flex;gap:28px;align-items:center;justify-content:center;flex-wrap:wrap}.mclass .mc-qr{background:#fff;padding:10px;border-radius:8px;line-height:0}.mclass .mc-qr img,.mclass .mc-qr canvas{width:190px;height:190px}' +
      '.mclass .mc-names{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:900px}.mclass .mc-names span{background:rgba(255,255,255,.12);border-radius:99px;padding:6px 14px;font-weight:600}.mclass .mc-names span.off{opacity:.4}' +
      '.mclass .mc-opts{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}.mclass .mc-opt{display:flex;align-items:center;gap:12px;text-align:left;color:#fff;border-radius:8px;padding:16px;font:600 clamp(16px,2.2vw,26px)/1.25 "IBM Plex Sans",sans-serif;min-height:72px;position:relative;overflow:hidden}' +
      '.mclass .mc-opt i{font-style:normal;font-size:1.2em;opacity:.9}.mclass .mc-opt.dim{opacity:.35}.mclass .mc-opt.ok{outline:5px solid #fff}.mclass .mc-opt small{margin-left:auto;font:700 1em "IBM Plex Mono",monospace;padding-left:10px}' +
      '.mclass .mc-bar{width:100%;height:12px;background:rgba(255,255,255,.15);border-radius:99px;overflow:hidden}.mclass .mc-bar i{display:block;height:100%;background:#E2A63B;width:100%;transition:width .25s linear}' +
      '.mclass .mc-opts.abc{grid-template-columns:repeat(auto-fit,minmax(90px,1fr))}.mclass .mc-pic:has(.racepic){max-width:min(900px,92vw)}.mclass .mc-pic{max-width:min(420px,80vw);background:#EDEAE0;border-radius:8px;padding:8px}.mclass .mc-pic svg,.mclass .mc-pic img{width:100%;height:auto;display:block;max-height:34vh}' +
      '.mclass .mc-why{background:rgba(255,255,255,.08);border-radius:8px;padding:10px 14px;max-width:900px;font-size:clamp(14px,1.6vw,18px);line-height:1.45}' +
      '.mclass .mc-rank{list-style:none;margin:0;padding:0;width:min(560px,100%)}.mclass .mc-rank li{display:flex;justify-content:space-between;gap:10px;padding:9px 14px;border-radius:6px;background:rgba(255,255,255,.08);margin-bottom:6px;font-weight:600;font-size:clamp(15px,1.8vw,20px)}' +
      '.mclass .mc-rank li:nth-child(1){background:#c99a12;color:#2a1f00}.mclass .mc-rank li:nth-child(2){background:#9aa5b1;color:#14202b}.mclass .mc-rank li:nth-child(3){background:#b0703a;color:#1d1006}' +
      '.mclass .mc-meta{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;font:600 16px "IBM Plex Mono",monospace;opacity:.9}.mclass .mc-acts{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}' +
      '@media(max-width:640px){.mclass .mc-opts{grid-template-columns:1fr}.mclass .mc-opt{min-height:54px;padding:12px}}' +
      // phone side
      '.mstu{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:12px;text-align:center}.mstu .mc-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px}.mstu .mc-opt{width:100%;min-height:110px;display:flex;align-items:center;justify-content:center;gap:8px;color:#fff;border:0;border-radius:10px;font:700 20px/1.2 "IBM Plex Sans",sans-serif;padding:10px;cursor:pointer;overflow-wrap:anywhere}.mstu .mc-opt i{font-style:normal}.mstu .mc-opt.dim{opacity:.3}.mstu .mc-opt:disabled{cursor:default}'+
      '.mstu .big{font:700 30px "Space Grotesk",sans-serif;margin:6px 0}.mstu .res{border-radius:10px;padding:18px;color:#fff;font:700 24px "Space Grotesk",sans-serif}' +
      '.mstu input{width:100%;padding:14px;font-size:20px;border-radius:6px;border:1px solid rgba(22,32,43,.3);text-align:center}.mstu .code{font-family:"IBM Plex Mono",monospace;letter-spacing:.12em;text-transform:uppercase}';
    st.textContent += '.mclass .mc-teams{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;width:100%}.mclass .mc-teams>div{flex:1 1 220px;background:rgba(255,255,255,.07);border-radius:10px;padding:12px}.mclass .mc-teams b{display:inline-block;font:700 22px "Space Grotesk",sans-serif;background:#fff;border-radius:99px;padding:3px 16px;margin-bottom:8px}' +
      '.mclass .mc-names span{display:inline-flex;align-items:center;gap:6px}.mclass .mc-names em{font-style:normal;overflow-wrap:anywhere}.mclass .mc-names button{background:rgba(0,0,0,.25);color:#fff;border-radius:99px;padding:0;width:26px;height:26px;font-size:13px;line-height:1}' +
      '.mclass .mc-x2{color:#ffd23f}.mclass .mc-get{font:700 26px "Space Grotesk",sans-serif;color:#E2A63B;margin:0}.mclass .mc-fill{animation:mcfill 3.1s linear}@keyframes mcfill{from{width:0}to{width:100%}}.mclass .mc-typed{justify-content:center;width:auto;min-width:min(420px,90%)}' +
      '.mclass .mc-lanes{width:min(900px,100%);display:grid;gap:8px}.mclass .mc-lanes>div{display:grid;grid-template-columns:130px 1fr 70px;gap:10px;align-items:center;text-align:start}.mclass .mc-lanes>div>div{background:rgba(255,255,255,.1);border-radius:99px;height:34px}.mclass .mc-lanes i{display:block;height:100%;border-radius:99px;font-style:normal;text-align:end;padding:3px 8px;font-size:20px;min-width:40px;transition:width .8s}' +
      '.mclass .mc-pod{display:flex;align-items:flex-end;justify-content:center;gap:10px;width:min(560px,100%)}.mclass .mc-pod>div{flex:1;min-width:0}.mclass .mc-pod b{display:block;font-size:clamp(15px,2vw,22px);overflow-wrap:anywhere;margin-bottom:6px}.mclass .mc-pod>div>div{border-radius:10px 10px 0 0;font:700 20px "IBM Plex Mono",monospace;padding-top:8px}.mclass .mc-pod i{display:block;font-style:normal;font-size:34px}.mclass .p0>div{height:150px;background:#8a6a08}.mclass .p1>div{height:112px;background:#56616d}.mclass .p2>div{height:92px;background:#8a5226}' +
      '.mclass .mc-why ul{margin:6px 0 0;padding-inline-start:20px;text-align:start}.mclass .mc-conf{position:fixed;inset:0;pointer-events:none;overflow:hidden}.mclass .mc-conf i{position:absolute;top:-20px;width:10px;height:16px;animation:mcfall 3.5s linear forwards}@keyframes mcfall{to{transform:translateY(110vh) rotate(700deg)}}' +
      '@media(max-width:640px){.mclass .mc-lanes>div{grid-template-columns:88px 1fr 52px;font-size:14px}}';
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- small helpers for the game
  const TEAMS = [['Red team', '#d64545'], ['Blue team', '#2f7bd8'], ['Yellow team', '#c99a12'], ['Green team', '#2f9e6b']];
  const typed = q => q.type === 'text';
  const isPoll = q => !typed(q) && q.a === -1;
  const rightOpts = q => typed(q) ? [] : [].concat(q.a).filter(i => i >= 0);
  const rightText = q => typed(q) ? q.accept[0] : rightOpts(q).map(i => q.opts[i]).join(' / ');
  const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/^(a|an|the)\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
  function near(a, b) { // the same word, or one slip of the finger in a longer word
    if (a === b) return true;
    if (b.length < 6 || /\d/.test(b) || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1 || (a.length === b.length && a.length - i - j === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
  }
  // Is this answer right? v: the number of the option, or the typed text. Used by the live game and by playing alone.
  function check(q, v) {
    if (!typed(q)) return rightOpts(q).includes(v);
    const num = s => { s = String(s).trim().replace(/−/g, '-').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? +s : null; };
    return q.accept.some(a => num(a) != null ? num(v) === num(a) : plain(a) ? near(plain(v), plain(a)) : String(v).trim() === a.trim());
  }
  const pointsFor = (q, ms) => Math.round((500 + 500 * Math.max(0, 1 - ms / (q.time * 1000))) * (q.x == null ? 1 : q.x));
  // Short sounds made in the browser; no files to load.
  function sounds(on) {
    let ac = null, beat = 0;
    const tone = (f, at, len, vol, type) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type || 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); };
    const run = f => { if (!api.on) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); f(); } catch (e) { /* no sound here */ } };
    const TUNE = [0, 7, 4, 9, 2, 7, 5, 11];
    const api = {
      on: !!on,
      tick: left => run(() => { beat++; if (left <= 5) tone(880, 0, .09, .12, 'square'); else tone(262 * Math.pow(2, TUNE[beat % 8] / 12), 0, .22, .05); }),
      go: () => run(() => [523, 659, 784].forEach((f, i) => tone(f, i * .1, .2, .14))),
      done: () => run(() => [784, 1047].forEach((f, i) => tone(f, i * .13, .35, .14))),
      win: () => run(() => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * .16, .4, .16))),
      close: () => { try { ac && ac.close(); } catch (e) { /* closed */ } }
    };
    return api;
  }

  // ---------------------------------------------------------------- the teacher's screen
  /* opts: title; teams: 2–4 (0 = everybody alone); streak: extra points for several right answers in a row;
   * ready: show each question for 3 seconds before the answers; sound: start with sound on;
   * own: the questions are somebody's own words, so they are never translated. */
  async function quiz(questions, opts) {
    opts = opts || {};
    questions = (questions || []).filter(q => q && q.q && (typed(q) ? q.accept && q.accept.length : q.opts && q.opts.length >= 2)).map(q => Object.assign({ time: opts.time || 20 }, q));
    if (!questions.length) { alert('There are no questions to play.'); return; }
    css();
    const keep = ' data-no-i18n', own = opts.own ? keep : '', nTeams = Math.min(4, Math.max(0, opts.teams || 0)), snd = sounds(opts.sound);
    const box = document.createElement('div'); box.className = 'mclass'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Class game');
    box.innerHTML = '<div class="mc-top"><b>🎓 <span' + own + '>' + esc(opts.title || 'Class game') + '</span></b><span class="mc-meta"><span data-c="players">0 players</span></span><span><button class="mc-s" data-x="sound" type="button" aria-label="Sound" aria-pressed="' + snd.on + '">' + (snd.on ? '🔊' : '🔇') + '</button> <button class="mc-s" data-x="full" type="button" aria-label="Full screen">⛶</button> <button class="mc-s" data-x="close" type="button">✕ Close</button></span></div><div class="mc-body"><p>Getting the class code ready…</p></div>';
    document.body.appendChild(box); document.documentElement.style.overflow = 'hidden';
    const body = box.querySelector('.mc-body');
    try { await ready(); } catch (e) { body.innerHTML = '<p>Could not load the class game. Check the internet connection and try again.</p>'; return; }
    let phase = 'lobby', qi = -1, timer = null, left = 0, t0 = 0;
    const people = () => [...room.students.values()], online = () => people().filter(s => s.online);
    const counts = () => box.querySelector('[data-c=players]').textContent = room.students.size + (room.students.size === 1 ? ' player' : ' players');
    const members = t => people().filter(s => s.team === t);
    const room = host({
      onJoin(st) {
        if (nTeams && st.team == null) { const size = TEAMS.slice(0, nTeams).map((x, t) => members(t).length); st.team = size.indexOf(Math.min(...size)); }
        counts(); sendTeam(st);
        if (phase === 'lobby') lobby(); else if (phase === 'q') { sendQ(st); drawCount(); }
      },
      onLeave() { if (phase === 'lobby') lobby(); else if (phase === 'q') { drawCount(); allIn(); } },
      onMessage(st, m) {
        if (m.t !== 'a' || phase !== 'q' || m.i !== qi || st.answers[qi]) return;
        const q = questions[qi]; let c = +m.c, v;
        if (typed(q)) { v = String(m.v == null ? '' : m.v).trim().slice(0, 60); if (!v) return; c = -1; } else if (!(c >= 0 && c < q.opts.length)) return;
        const ms = Date.now() - t0, poll = isPoll(q), ok = !poll && check(q, typed(q) ? v : c);
        if (!poll) st.streak = ok ? (st.streak || 0) + 1 : 0;
        const bonus = ok && opts.streak && q.x !== 0 ? Math.min(5, st.streak - 1) * 100 : 0, pts = ok ? pointsFor(q, ms) + bonus : 0;
        st.answers[qi] = { c, v, ok, pts, ms, bonus }; st.score += pts;
        room.send(st, { t: 'got' });
        drawCount(); allIn();
      }
    });
    const allIn = () => { const on = online(); if (on.length && on.every(s => s.answers[qi])) reveal(); };
    const sendTeam = st => { if (nTeams) room.send(st, { t: 'team', name: TEAMS[st.team][0], color: TEAMS[st.team][1] }); };
    const lang = window.I18N && I18N.getLang && I18N.getLang() !== 'en' ? '&l=' + I18N.getLang() : '';
    const joinUrl = new URL('class.html', here).href.replace(/\/[a-z]{2}\/class\.html$/, '/class.html') + '?c=' + room.code + lang;
    const chip = s => '<span class="' + (s.online ? '' : 'off') + '"' + (nTeams ? ' style="background:' + TEAMS[s.team][1] + '"' : '') + '><em' + keep + '>' + esc(s.name) + '</em>' + (nTeams ? '<button type="button" data-x="swap" data-s="' + s.id + '" title="Move to the next team" aria-label="Move to the next team">⇄</button>' : '') + '<button type="button" data-x="kick" data-s="' + s.id + '" title="Remove this player" aria-label="Remove this player">✕</button></span>';
    let qrBox = null;
    function lobby() {
      phase = 'lobby';
      const names = people(), polls = questions.every(isPoll);
      body.innerHTML = '<h2>Join on your phone</h2><div class="mc-join"><div data-c="qr"></div><div><p style="margin:0 0 8px;font-size:18px"><span>Go to</span> <b' + keep + '>' + esc(joinUrl.replace(/^https?:\/\//, '').replace(/\?.*/, '')) + '</b><br><span>and type this code:</span></p><div class="mc-code"' + keep + '>' + esc(room.code.replace(/(.{4})/, '$1 ')) + '</div></div></div>' +
        (nTeams ? '<div class="mc-teams">' + TEAMS.slice(0, nTeams).map((t, i) => '<div><b style="color:' + t[1] + '">' + t[0] + '</b><div class="mc-names">' + members(i).map(chip).join('') + '</div></div>').join('') + '</div>' : '') +
        '<div class="mc-names">' + (!names.length ? '<span style="opacity:.6">Waiting for players…</span>' : nTeams ? '' : names.map(chip).join('')) + '</div>' +
        '<p style="opacity:.8;margin:0"><span>' + questions.length + ' questions</span> · <span>' + (polls ? 'answers are anonymous' : 'faster right answers score more points') + '</span></p>' +
        '<div class="mc-acts"><button class="mc-p" data-x="start" type="button"' + (names.length ? '' : ' disabled style="opacity:.5"') + '>▶ Start</button><button class="mc-s" data-x="copy" type="button">📋 Copy the join link</button></div>';
      // The code is drawn once and moved into every new lobby, so it does not flicker when somebody joins.
      const spot = body.querySelector('[data-c=qr]');
      if (!qrBox) {
        qrBox = document.createElement('div'); qrBox.className = 'mc-qr';
        const draw = () => { try { new window.QRCode(qrBox, { text: joinUrl, width: 190, height: 190, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qrBox.remove(); } };
        if (window.QRCode) draw(); else load('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(draw, () => qrBox.remove());
      }
      spot.replaceWith(qrBox);
    }
    const optHtml = (q, i, extra) => '<div class="mc-opt' + (extra || '') + '" style="background:' + COLORS[i % 6] + '"><i>' + SHAPES[i % 6] + '</i><span' + own + '>' + esc(q.opts[i]) + '</span>';
    function sendQ(st) { const q = questions[qi], m = { t: 'q', i: qi, n: questions.length, q: q.q, opts: typed(q) ? [] : q.opts, type: typed(q) ? 'text' : '', time: left, poll: isPoll(q) }; if (st) room.send(st, m); else room.broadcast(m); }
    function drawCount() { const el = body.querySelector('[data-c=answered]'); if (el) { const on = online(); el.textContent = on.filter(s => s.answers[qi]).length + ' of ' + on.length + ' answered'; } }
    const head = more => '<div class="mc-meta"><span>Question ' + (qi + 1) + ' of ' + questions.length + '</span>' + (questions[qi].x === 2 ? '<span class="mc-x2">⭐ Double points</span>' : questions[qi].x === 0 ? '<span>Just for fun: no points</span>' : '') + (more || '') + '</div>';
    const ask = () => { qi++; if (!opts.ready) return open(); phase = 'ready'; clearInterval(timer); body.innerHTML = head() + '<h1' + own + '>' + esc(questions[qi].q) + '</h1><p class="mc-get">Get ready…</p><div class="mc-bar"><i class="mc-fill"></i></div>'; room.broadcast({ t: 'ready', i: qi, n: questions.length }); snd.go(); timer = setTimeout(open, 3200); };
    function open() {
      clearTimeout(timer); phase = 'q'; const q = questions[qi]; left = q.time; t0 = Date.now();
      body.innerHTML = head('<span data-c="left">' + left + ' s</span><span data-c="answered"></span>') + '<div class="mc-bar"><i data-c="bar"></i></div><h1' + own + '>' + esc(q.q) + '</h1>' +
        picture(q) + (typed(q) ? '<h2>⌨️ Type the answer on your phone</h2>' : '<div class="mc-opts' + abc(q) + '">' + q.opts.map((o, i) => optHtml(q, i) + '</div>').join('') + '</div>') + '<div class="mc-acts"><button class="mc-s" data-x="reveal" type="button">Show the answer now</button></div>';
      drawCount(); sendQ();
      let last = left + 1;
      timer = setInterval(() => { left = Math.max(0, q.time - Math.floor((Date.now() - t0) / 1000)); const l = body.querySelector('[data-c=left]'); if (l) l.textContent = left + ' s'; const b = body.querySelector('[data-c=bar]'); if (b) b.style.width = (left / q.time * 100) + '%'; if (left !== last && left > 0) { last = left; snd.tick(left); } if (left <= 0) reveal(); }, 250);
    }
    const ranking = () => people().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    // A team's points are the average of its players, so a bigger team has no advantage.
    const teamRank = () => TEAMS.slice(0, nTeams).map((t, i) => { const m = members(i); return { name: t[0], color: t[1], n: m.length, score: m.length ? Math.round(m.reduce((s, p) => s + p.score, 0) / m.length) : 0 }; }).filter(t => t.n).sort((a, b) => b.score - a.score);
    const lanes = () => { const l = teamRank(), top = Math.max(1, questions.length * 1000, ...l.map(t => t.score)); return '<div class="mc-lanes">' + l.map(t => '<div><b>' + t.name + '</b><div><i style="width:' + Math.max(4, t.score / top * 100) + '%;background:' + t.color + '">🏃</i></div><strong>' + t.score + '</strong></div>').join('') + '</div>'; };
    const row = s => '<li' + (nTeams ? ' style="border-inline-start:8px solid ' + TEAMS[s.team][1] + '"' : '') + '><span' + keep + '>' + esc(s.name) + '</span><span>' + s.score + '</span></li>';
    // Options that are only letters (A, B, C …) belong to a picture: one short row, and the picture stays with the answer.
    const abc = q => q.opts.every(o => o.length === 1) ? ' abc' : '', picture = q => q.pic ? '<div class="mc-pic">' + q.pic + '</div>' : '';
    function reveal() {
      if (phase !== 'q') return; phase = 'reveal'; clearInterval(timer);
      const q = questions[qi], poll = isPoll(q), rights = rightOpts(q), per = typed(q) ? [] : q.opts.map(() => 0); people().forEach(s => { const a = s.answers[qi]; if (a && a.c >= 0) per[a.c]++; else if (!a && !poll) s.streak = 0; });
      const rk = ranking(), got = people().filter(s => s.answers[qi] && s.answers[qi].ok).length;
      rk.forEach((s, i) => { const a = s.answers[qi]; room.send(s, { t: 'reveal', poll, ok: a ? a.ok : false, answered: !!a, pts: a ? a.pts : 0, streak: opts.streak && a && a.ok ? s.streak : 0, right: poll ? '' : rightText(q), score: s.score, rank: i + 1, of: rk.length }); });
      const last = qi === questions.length - 1; snd.done();
      body.innerHTML = head() + '<h1' + own + '>' + esc(q.q) + '</h1>' + (typed(q) ? '<div class="mc-opt ok mc-typed" style="background:' + COLORS[3] + '"><i>✓</i><span' + own + '>' + esc(rightText(q)) + '</span></div><p>' + got + ' of ' + rk.length + ' got it right</p>' : picture(q) + '<div class="mc-opts' + abc(q) + '">' +
        q.opts.map((o, i) => optHtml(q, i, poll ? '' : rights.includes(i) ? ' ok' : ' dim') + '<small>' + per[i] + '</small></div>').join('') + '</div>') +
        (q.why ? '<div class="mc-why"' + own + '>' + esc(q.why) + '</div>' : '') +
        (poll ? '' : (nTeams ? lanes() : '') + '<ol class="mc-rank">' + rk.slice(0, nTeams ? 3 : 5).map(row).join('') + '</ol>') +
        '<div class="mc-acts"><button class="mc-p" data-x="' + (last ? 'end' : 'next') + '" type="button">' + (last ? '🏆 See the winners' : 'Next question →') + '</button></div>';
      body.querySelector('.mc-p').focus({ preventScroll: true });
    }
    function end() {
      phase = 'end'; clearInterval(timer); clearTimeout(timer); const rk = ranking(), poll = questions.every(isPoll), tr = nTeams ? teamRank() : [], count = s => Object.values(s.answers).filter(a => a.ok).length, n = questions.filter(q => !isPoll(q)).length;
      rk.forEach((s, i) => room.send(s, { t: 'end', rank: i + 1, of: rk.length, score: s.score, right: count(s), n, poll, team: nTeams ? tr.findIndex(t => t.name === TEAMS[s.team][0]) + 1 : 0 }));
      if (poll) { body.innerHTML = '<h1>Thank you for voting!</h1><div class="mc-acts"><button class="mc-p" data-x="csv" type="button">⬇ Download the votes (CSV)</button><button class="mc-s" data-x="close" type="button">Close</button></div>'; return; }
      const hard = questions.map((q, i) => ({ q, i, p: isPoll(q) || !rk.length ? 1 : rk.filter(s => s.answers[i] && s.answers[i].ok).length / rk.length })).filter(x => x.p < .6).sort((a, b) => a.p - b.p).slice(0, 3);
      const step = (s, i) => s ? '<div class="p' + i + '"><b' + keep + '>' + esc(s.name) + '</b><div><i>' + ['🥇', '🥈', '🥉'][i] + '</i>' + s.score + '</div></div>' : '';
      body.innerHTML = (nTeams && tr.length ? '<h1><span>🏆</span> <span style="color:' + tr[0].color + '">' + tr[0].name + '</span></h1>' + lanes() : '<h1>🏆 The winners</h1>') +
        '<div class="mc-pod">' + step(rk[1], 1) + step(rk[0], 0) + step(rk[2], 2) + '</div>' +
        '<ol class="mc-rank">' + rk.map(s => '<li' + (nTeams ? ' style="border-inline-start:8px solid ' + TEAMS[s.team][1] + '"' : '') + '><span' + keep + '>' + esc(s.name) + '</span><span>' + s.score + ' · ' + count(s) + '/' + n + '</span></li>').join('') + '</ol>' +
        (hard.length ? '<div class="mc-why"><b>Worth going through again</b><ul>' + hard.map(x => '<li><span' + own + '>' + esc(x.q.q) + '</span> <bdi dir="ltr">' + Math.round(x.p * 100) + '%</bdi></li>').join('') + '</ul></div>' : '') +
        '<div class="mc-acts"><button class="mc-p" data-x="csv" type="button">⬇ Download the results (CSV)</button><button class="mc-s" data-x="again" type="button">↻ Play again</button><button class="mc-s" data-x="close" type="button">Close</button></div>';
      snd.win();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const c = document.createElement('div'); c.className = 'mc-conf'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = Array.from({ length: 50 }, (_, i) => '<i style="left:' + Math.random() * 100 + '%;background:' + COLORS[i % 6] + ';animation-delay:' + (Math.random() * 1.5).toFixed(2) + 's"></i>').join(''); box.appendChild(c); setTimeout(() => c.remove(), 6000); }
    }
    function csv() {
      const q = v => { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v) && !/^-?\d/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const said = (x, a) => !a ? '' : (typed(x) ? a.v : x.opts[a.c]) + (isPoll(x) ? '' : a.ok ? ' ✓' : ' ✗');
      const rows = [['player', 'points', 'right'].concat(nTeams ? ['team'] : [], questions.map((x, i) => 'Q' + (i + 1)))].concat(ranking().map(s => [s.name, s.score, Object.values(s.answers).filter(a => a.ok).length].concat(nTeams ? [TEAMS[s.team][0]] : [], questions.map((x, i) => said(x, s.answers[i])))));
      rows.push([]); questions.forEach((x, i) => rows.push(['Q' + (i + 1), x.q, isPoll(x) ? 'Poll' : 'Answer: ' + rightText(x)]));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'class-game-results.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }
    function close() { clearInterval(timer); clearTimeout(timer); phase = 'closed'; snd.close(); room.close(); box.remove(); document.documentElement.style.overflow = ''; document.removeEventListener('keydown', key); removeEventListener('beforeunload', warn); if (opts.onClose) opts.onClose(); }
    const tr = t => window.I18N && I18N.tr ? I18N.tr(t) : t;
    const leave = () => { if (phase === 'lobby' || phase === 'end' || confirm(tr('End the class game?'))) close(); };
    function key(e) { if (e.key === 'Escape' && !document.fullscreenElement) leave(); }
    function warn(e) { if (phase !== 'end' && room.students.size) e.preventDefault(); }
    document.addEventListener('keydown', key); addEventListener('beforeunload', warn);
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x, st = b.dataset.s && room.students.get(b.dataset.s);
      if (x === 'close') leave();
      else if (x === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else if (box.requestFullscreen) box.requestFullscreen().catch(() => {}); }
      else if (x === 'sound') { snd.on = !snd.on; b.textContent = snd.on ? '🔊' : '🔇'; b.setAttribute('aria-pressed', snd.on); if (snd.on) snd.done(); }
      else if (x === 'swap' && st) { st.team = (st.team + 1) % nTeams; sendTeam(st); lobby(); }
      else if (x === 'kick' && st) { room.send(st, { t: 'bye' }); room.students.delete(st.id); setTimeout(() => st.link.close(), 500); counts(); lobby(); }
      else if (x === 'start' || x === 'next') ask();
      else if (x === 'reveal') reveal();
      else if (x === 'end') end();
      else if (x === 'csv') csv();
      else if (x === 'again') { room.students.forEach(s => { s.score = 0; s.answers = {}; s.streak = 0; }); qi = -1; room.broadcast({ t: 'lobby' }); lobby(); }
      else if (x === 'copy') { navigator.clipboard && navigator.clipboard.writeText(joinUrl).then(() => { b.textContent = '✓ Copied'; }, () => {}); }
    });
    lobby();
    const api = { room, questions, get phase() { return phase; }, get qi() { return qi; }, ask, reveal, end, close, joinUrl };
    window.MigaClass.current = api;
    return api;
  }

  // ---------------------------------------------------------------- the phone screen (class.html)
  async function student(el, code) {
    css();
    el.innerHTML = '<div class="mstu"><p>Loading…</p></div>';
    try { await ready(); } catch (e) { el.firstChild.innerHTML = '<p>Could not load. Check the internet connection.</p>'; return; }
    const box = el.firstChild, keep = ' data-no-i18n';
    let me = '', link = null, answeredQ = -1, over = false, lost = 0;
    const saved = (() => { try { return localStorage.getItem('miga-class-name') || ''; } catch (e) { return ''; } })();
    function form(msg) {
      box.innerHTML = '<h1 class="big">🎓 Join the class game</h1>' + (msg ? '<p class="bad" style="color:#B5402C;font-weight:700">' + esc(msg) + '</p>' : '') +
        '<label for="mcCode">Code on the big screen</label><input id="mcCode" class="code" maxlength="10" autocomplete="off" value="' + esc(code || '') + '">' +
        '<label for="mcName">Your name</label><input id="mcName" maxlength="24" autocomplete="nickname" value="' + esc(me || saved) + '"><button class="primary" id="mcGo" type="button" style="font-size:20px">Join</button>';
      const go = () => { const c = MigaLink.cleanCode(box.querySelector('#mcCode').value); const n = box.querySelector('#mcName').value.trim(); if (c.length < 8) return form('Type the 8-letter code from the big screen.'); if (!n) return form('Type your name.'); try { localStorage.setItem('miga-class-name', n); } catch (e) { /* private mode */ } code = c; lost = 0; connect(n); };
      box.querySelector('#mcGo').onclick = go; box.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') go(); });
      (box.querySelector(code ? '#mcName' : '#mcCode')).focus();
    }
    const wait = (t, sub) => { box.innerHTML = '<p class="big">' + esc(t) + '</p>' + (sub ? '<p>' + esc(sub) + '</p>' : ''); };
    const badge = (name, color) => { el.style.borderTop = '12px solid ' + color; let b = el.querySelector('.mteam'); if (!b) { b = document.createElement('p'); b.className = 'mteam'; el.insertBefore(b, box); } b.textContent = name; b.style.cssText = 'margin:0 0 10px;text-align:center;font-weight:700;color:#fff;border-radius:99px;padding:6px;background:' + color; };
    function connect(name) {
      me = name; wait('Connecting…'); over = false;
      link = join(code, name, {
        onStatus: (t, k) => { if (k === 'bad') form(t); else if (!/^Connected/.test(t)) { const p = box.querySelector('p:last-child'); if (p && box.children.length <= 2) p.textContent = t; } },
        // A phone that slept comes back by itself; the big screen knows the name and keeps its points.
        onClose: () => { if (over) return; if (lost++ < 4) { wait('The connection was lost.', 'Joining again…'); setTimeout(() => connect(me), 1500); } else wait('The connection was lost.', 'Reload the page to join again — your points are kept.'); },
        onMessage: m => {
          if (m.t === 'welcome') { me = m.name; lost = 0; box.innerHTML = '<p class="big">You’re in!</p><p class="big"' + keep + '>' + esc(me) + '</p><p>Look at the big screen. The game starts soon.</p>'; }
          else if (m.t === 'team') badge(m.name, m.color);
          else if (m.t === 'lobby') { answeredQ = -1; wait('New game!', 'Look at the big screen. It starts soon.'); }
          else if (m.t === 'ready') wait('Get ready…', 'Question ' + (m.i + 1) + ' of ' + m.n);
          else if (m.t === 'q') {
            if (answeredQ === m.i) return;
            const sent = () => { answeredQ = m.i; if (navigator.vibrate) navigator.vibrate(30); const p = document.createElement('p'); p.className = 'big'; p.textContent = 'Answer sent ✓'; box.appendChild(p); };
            box.innerHTML = '<p style="margin:0;opacity:.75">Question ' + (m.i + 1) + ' of ' + m.n + '</p><h2 style="margin:0;font:700 20px Space Grotesk,sans-serif"' + keep + '>' + esc(m.q) + '</h2>' + (m.type === 'text' ? '<form><input aria-label="Your answer" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="primary" style="width:100%;margin-top:10px;font-size:20px">Send</button></form>'
              : '<div class="mc-opts">' + m.opts.map((o, i) => '<button type="button" class="mc-opt" data-c="' + i + '" style="background:' + COLORS[i % 6] + '"><i>' + SHAPES[i % 6] + '</i> <span' + keep + '>' + esc(o) + '</span></button>').join('') + '</div>');
            const f = box.querySelector('form');
            if (f) { const inp = f.querySelector('input'); inp.focus(); f.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v || answeredQ === m.i) return; link.send({ t: 'a', i: m.i, v }); inp.disabled = f.querySelector('button').disabled = true; sent(); }; }
            box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { if (answeredQ === m.i) return; link.send({ t: 'a', i: m.i, c: +b.dataset.c }); box.querySelectorAll('[data-c]').forEach(o => { o.disabled = true; if (o !== b) o.classList.add('dim'); }); sent(); });
          }
          else if (m.t === 'got') { /* already shown */ }
          else if (m.t === 'reveal') {
            box.innerHTML = m.poll ? '<div class="res" style="background:#2f7bd8">' + (m.answered ? 'Thanks for voting!' : 'No vote this time') + '</div><p>Look at the big screen for the results.</p>'
              : '<div class="res" style="background:' + (m.ok ? '#23794f' : '#c23838') + '">' + (m.ok ? '✅ Right! +' + m.pts : m.answered ? '❌ Not this time' : '⏰ Too slow') + '</div>' + (m.streak > 1 ? '<p class="big">🔥 ' + m.streak + ' in a row!</p>' : '') + (m.ok ? '' : '<p><span>The answer was</span> <b' + keep + '>' + esc(m.right) + '</b></p>') +
              '<p class="big">' + m.score + ' points</p><p>You are number ' + m.rank + ' of ' + m.of + '.</p>';
          }
          else if (m.t === 'end') {
            box.innerHTML = m.poll ? '<p class="big">Thank you for voting! 🗳️</p>' : (m.team === 1 ? '<p class="big">🏆 Your team won!</p>' : '') + '<p class="big">' + (m.rank === 1 ? '🥇 You won!' : m.rank === 2 ? '🥈 Second place!' : m.rank === 3 ? '🥉 Third place!' : 'You finished number ' + m.rank + ' of ' + m.of) + '</p><p><span>' + m.score + ' points</span> · <span>' + m.right + ' of ' + m.n + ' right</span></p>';
          }
          else if (m.t === 'bye') { over = true; wait('The game has ended.', 'Thanks for playing!'); }
        }
      });
    }
    form();
    window.MigaClass.studentLink = () => link;
  }

  // Turn a tool's own quiz questions ({q, a: 'answer text', opts, why, html, map, pic}) into class questions.
  function fromQuiz(qs, o) {
    o = o || {};
    const strip = h => { const d = document.createElement('div'); d.innerHTML = String(h).replace(/<br\s*\/?>/gi, ' '); return d.textContent.replace(/\s+/g, ' ').trim(); };
    const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return (qs || []).filter(q => q && !q.map && q.q && Array.isArray(q.opts) && (q.a != null || q.poll)).map(q => {
      if (q.poll) return { q: String(q.q), opts: q.opts.map(String).slice(0, 6), a: -1, why: '', pic: '' };
      let opts = q.opts.map(String).slice(0, 6); const a = String(q.a);
      if (!opts.includes(a)) opts = mix([a].concat(opts.slice(0, 3)));
      return { q: q.html ? strip(q.q) : String(q.q), opts, a: opts.indexOf(a), why: q.why ? strip(q.why) : '', pic: o.pic ? o.pic(q) : (q.picHtml || '') };
    }).filter(q => q.opts.length >= 2 && (q.a >= 0 || q.a === -1));
  }

  window.MigaClass = { ready, host, join, quiz, student, fromQuiz, check, pointsFor, rightText };
})();
