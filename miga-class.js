/* miga-class.js — a class game: the teacher's screen shows a code, students answer on their own phones.
 *
 *   MigaClass.quiz(questions, { title })   // opens the game on the teacher's screen
 *     questions: [{ q: 'text', opts: ['A', 'B', 'C', 'D'], a: 2, why: 'explanation', pic: '<svg…>' }]
 *     a: index of the right option, or -1 for a poll (no right answer, no points)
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
      '.mclass .mc-pic{max-width:min(420px,80vw);background:#EDEAE0;border-radius:8px;padding:8px}.mclass .mc-pic svg,.mclass .mc-pic img{width:100%;height:auto;display:block;max-height:34vh}' +
      '.mclass .mc-why{background:rgba(255,255,255,.08);border-radius:8px;padding:10px 14px;max-width:900px;font-size:clamp(14px,1.6vw,18px);line-height:1.45}' +
      '.mclass .mc-rank{list-style:none;margin:0;padding:0;width:min(560px,100%)}.mclass .mc-rank li{display:flex;justify-content:space-between;gap:10px;padding:9px 14px;border-radius:6px;background:rgba(255,255,255,.08);margin-bottom:6px;font-weight:600;font-size:clamp(15px,1.8vw,20px)}' +
      '.mclass .mc-rank li:nth-child(1){background:#c99a12;color:#2a1f00}.mclass .mc-rank li:nth-child(2){background:#9aa5b1;color:#14202b}.mclass .mc-rank li:nth-child(3){background:#b0703a;color:#1d1006}' +
      '.mclass .mc-meta{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;font:600 16px "IBM Plex Mono",monospace;opacity:.9}.mclass .mc-acts{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}' +
      '@media(max-width:640px){.mclass .mc-opts{grid-template-columns:1fr}.mclass .mc-opt{min-height:54px;padding:12px}}' +
      // phone side
      '.mstu{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:12px;text-align:center}.mstu .mc-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px}.mstu .mc-opt{width:100%;min-height:110px;display:flex;align-items:center;justify-content:center;gap:8px;color:#fff;border:0;border-radius:10px;font:700 20px/1.2 "IBM Plex Sans",sans-serif;padding:10px;cursor:pointer;overflow-wrap:anywhere}.mstu .mc-opt i{font-style:normal}.mstu .mc-opt.dim{opacity:.3}.mstu .mc-opt:disabled{cursor:default}'+
      '.mstu .big{font:700 30px "Space Grotesk",sans-serif;margin:6px 0}.mstu .res{border-radius:10px;padding:18px;color:#fff;font:700 24px "Space Grotesk",sans-serif}' +
      '.mstu input{width:100%;padding:14px;font-size:20px;border-radius:6px;border:1px solid rgba(22,32,43,.3);text-align:center}.mstu .code{font-family:"IBM Plex Mono",monospace;letter-spacing:.12em;text-transform:uppercase}';
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- the teacher's screen
  async function quiz(questions, opts) {
    opts = opts || {};
    questions = (questions || []).filter(q => q && q.q && q.opts && q.opts.length >= 2).map(q => Object.assign({ time: opts.time || 20 }, q));
    if (!questions.length) { alert('There are no questions to play.'); return; }
    css();
    const box = document.createElement('div'); box.className = 'mclass'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Class game');
    box.innerHTML = '<div class="mc-top"><b>🎓 ' + esc(opts.title || 'Class game') + '</b><span class="mc-meta"><span data-c="players">0 players</span></span><span><button class="mc-s" data-x="full" type="button">⛶</button> <button class="mc-s" data-x="close" type="button">✕ Close</button></span></div><div class="mc-body"><p>Getting the class code ready…</p></div>';
    document.body.appendChild(box); document.documentElement.style.overflow = 'hidden';
    const body = box.querySelector('.mc-body');
    try { await ready(); } catch (e) { body.innerHTML = '<p>Could not load the class game. Check the internet connection and try again.</p>'; return; }
    let phase = 'lobby', qi = -1, timer = null, left = 0, t0 = 0;
    const counts = () => box.querySelector('[data-c=players]').textContent = room.students.size + (room.students.size === 1 ? ' player' : ' players');
    const room = host({
      onJoin() { counts(); if (phase === 'lobby') lobby(); else if (phase === 'q') sendQ(); },
      onLeave() { if (phase === 'lobby') lobby(); },
      onMessage(st, m) {
        if (m.t !== 'a' || phase !== 'q' || m.i !== qi || st.answers[qi]) return;
        const q = questions[qi]; const c = +m.c; if (!(c >= 0 && c < q.opts.length)) return;
        const ms = Date.now() - t0; const ok = q.a === c;
        const pts = q.a < 0 ? 0 : ok ? Math.round(500 + 500 * Math.max(0, 1 - ms / (q.time * 1000))) : 0;
        st.answers[qi] = { c, ok, pts, ms }; st.score += pts;
        room.send(st, { t: 'got' });
        drawCount();
        if ([...room.students.values()].filter(s => s.online).every(s => s.answers[qi])) reveal();
      }
    });
    const joinUrl = new URL('class.html', here).href.replace(/\/[a-z]{2}\/class\.html$/, '/class.html') + '?c=' + room.code;
    function lobby() {
      phase = 'lobby';
      const names = [...room.students.values()];
      body.innerHTML = '<h2>Join on your phone</h2><div class="mc-join"><div class="mc-qr" data-c="qr"></div><div><p style="margin:0 0 8px;font-size:18px">Go to <b>' + esc(joinUrl.replace(/^https?:\/\//, '').replace(/\?.*/, '')) + '</b><br>and type this code:</p><div class="mc-code">' + esc(room.code.replace(/(.{4})/, '$1 ')) + '</div></div></div>' +
        '<div class="mc-names">' + (names.length ? names.map(s => '<span' + (s.online ? '' : ' class="off"') + '>' + esc(s.name) + '</span>').join('') : '<span style="opacity:.6">Waiting for players…</span>') + '</div>' +
        '<p style="opacity:.8;margin:0">' + questions.length + ' questions · ' + (questions[0].a < 0 ? 'answers are anonymous' : 'faster right answers score more points') + '</p>' +
        '<div class="mc-acts"><button class="mc-p" data-x="start" type="button"' + (names.length ? '' : ' disabled style="opacity:.5"') + '>▶ Start</button><button class="mc-s" data-x="copy" type="button">📋 Copy the join link</button></div>';
      const qr = body.querySelector('[data-c=qr]');
      const draw = () => { try { new window.QRCode(qr, { text: joinUrl, width: 190, height: 190, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qr.remove(); } };
      if (window.QRCode) draw(); else load('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js').then(draw, () => qr.remove());
    }
    const optHtml = (q, i, extra) => '<div class="mc-opt' + (extra || '') + '" style="background:' + COLORS[i % 6] + '"><i>' + SHAPES[i % 6] + '</i><span>' + esc(q.opts[i]) + '</span>';
    function sendQ() { const q = questions[qi]; room.broadcast({ t: 'q', i: qi, n: questions.length, q: q.q, opts: q.opts, time: left, poll: q.a < 0 }); }
    function drawCount() { const el = body.querySelector('[data-c=answered]'); if (el) { const on = [...room.students.values()].filter(s => s.online); el.textContent = on.filter(s => s.answers[qi]).length + ' of ' + on.length + ' answered'; } }
    function ask() {
      phase = 'q'; qi++; const q = questions[qi]; left = q.time; t0 = Date.now();
      body.innerHTML = '<div class="mc-meta"><span>Question ' + (qi + 1) + ' of ' + questions.length + '</span><span data-c="left">' + left + ' s</span><span data-c="answered"></span></div><div class="mc-bar"><i data-c="bar"></i></div><h1>' + esc(q.q) + '</h1>' +
        (q.pic ? '<div class="mc-pic">' + q.pic + '</div>' : '') + '<div class="mc-opts">' + q.opts.map((o, i) => optHtml(q, i) + '</div>').join('') + '</div><div class="mc-acts"><button class="mc-s" data-x="reveal" type="button">Show the answer now</button></div>';
      drawCount(); sendQ();
      clearInterval(timer);
      timer = setInterval(() => { left = Math.max(0, q.time - Math.floor((Date.now() - t0) / 1000)); const l = body.querySelector('[data-c=left]'); if (l) l.textContent = left + ' s'; const b = body.querySelector('[data-c=bar]'); if (b) b.style.width = (left / q.time * 100) + '%'; if (left <= 0) reveal(); }, 250);
    }
    const ranking = () => [...room.students.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    function reveal() {
      if (phase !== 'q') return; phase = 'reveal'; clearInterval(timer);
      const q = questions[qi]; const per = q.opts.map(() => 0); room.students.forEach(s => { const a = s.answers[qi]; if (a) per[a.c]++; });
      const rk = ranking();
      rk.forEach((s, i) => { const a = s.answers[qi]; room.send(s, { t: 'reveal', poll: q.a < 0, ok: a ? a.ok : false, answered: !!a, pts: a ? a.pts : 0, right: q.a >= 0 ? q.opts[q.a] : '', score: s.score, rank: i + 1, of: rk.length }); });
      const last = qi === questions.length - 1;
      body.innerHTML = '<div class="mc-meta"><span>Question ' + (qi + 1) + ' of ' + questions.length + '</span></div><h1>' + esc(q.q) + '</h1><div class="mc-opts">' +
        q.opts.map((o, i) => optHtml(q, i, q.a < 0 ? '' : i === q.a ? ' ok' : ' dim') + '<small>' + per[i] + '</small></div>').join('') + '</div>' +
        (q.why ? '<div class="mc-why">' + esc(q.why) + '</div>' : '') +
        (q.a >= 0 ? '<ol class="mc-rank">' + rk.slice(0, 5).map(s => '<li><span>' + esc(s.name) + '</span><span>' + s.score + '</span></li>').join('') + '</ol>' : '') +
        '<div class="mc-acts"><button class="mc-p" data-x="' + (last ? 'end' : 'next') + '" type="button">' + (last ? '🏆 See the winners' : 'Next question →') + '</button></div>';
    }
    function end() {
      phase = 'end'; clearInterval(timer); const rk = ranking();
      rk.forEach((s, i) => room.send(s, { t: 'end', rank: i + 1, of: rk.length, score: s.score, right: Object.values(s.answers).filter(a => a.ok).length, n: questions.length, poll: questions.every(q => q.a < 0) }));
      const poll = questions.every(q => q.a < 0);
      body.innerHTML = poll ? '<h1>Thank you for voting!</h1><div class="mc-acts"><button class="mc-p" data-x="csv" type="button">⬇ Download the votes (CSV)</button><button class="mc-s" data-x="close" type="button">Close</button></div>'
        : '<h1>🏆 The winners</h1><ol class="mc-rank">' + rk.map(s => '<li><span>' + esc(s.name) + '</span><span>' + s.score + ' · ' + Object.values(s.answers).filter(a => a.ok).length + '/' + questions.length + '</span></li>').join('') + '</ol><div class="mc-acts"><button class="mc-p" data-x="csv" type="button">⬇ Download the results (CSV)</button><button class="mc-s" data-x="again" type="button">↻ Play again</button><button class="mc-s" data-x="close" type="button">Close</button></div>';
    }
    function csv() {
      const q = v => { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const rows = [['player', 'points', 'right'].concat(questions.map((x, i) => 'Q' + (i + 1)))].concat(ranking().map(s => [s.name, s.score, Object.values(s.answers).filter(a => a.ok).length].concat(questions.map((x, i) => s.answers[i] ? x.opts[s.answers[i].c] + (x.a < 0 ? '' : s.answers[i].ok ? ' ✓' : ' ✗') : ''))));
      rows.push([]); questions.forEach((x, i) => rows.push(['Q' + (i + 1), x.q, x.a >= 0 ? 'Answer: ' + x.opts[x.a] : 'Poll']));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'class-game-results.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    }
    function close() { clearInterval(timer); room.close(); box.remove(); document.documentElement.style.overflow = ''; document.removeEventListener('keydown', key); }
    function key(e) { if (e.key === 'Escape' && !document.fullscreenElement) close(); }
    document.addEventListener('keydown', key);
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x;
      if (x === 'close') { if (phase === 'lobby' || phase === 'end' || confirm('End the class game?')) close(); }
      else if (x === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else if (box.requestFullscreen) box.requestFullscreen().catch(() => {}); }
      else if (x === 'start' || x === 'next') ask();
      else if (x === 'reveal') reveal();
      else if (x === 'end') end();
      else if (x === 'csv') csv();
      else if (x === 'again') { room.students.forEach(s => { s.score = 0; s.answers = {}; }); qi = -1; room.broadcast({ t: 'lobby' }); lobby(); }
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
    const box = el.firstChild;
    let me = '', link = null, answeredQ = -1, score = 0;
    const saved = (() => { try { return localStorage.getItem('miga-class-name') || ''; } catch (e) { return ''; } })();
    function form(msg) {
      box.innerHTML = '<h1 class="big">🎓 Join the class game</h1>' + (msg ? '<p class="bad" style="color:#D8604A;font-weight:700">' + esc(msg) + '</p>' : '') +
        '<label for="mcCode">Code on the big screen</label><input id="mcCode" class="code" maxlength="10" autocomplete="off" value="' + esc(code || '') + '">' +
        '<label for="mcName">Your name</label><input id="mcName" maxlength="24" autocomplete="nickname" value="' + esc(saved) + '"><button class="primary" id="mcGo" type="button" style="font-size:20px">Join</button>';
      const go = () => { const c = MigaLink.cleanCode(box.querySelector('#mcCode').value); const n = box.querySelector('#mcName').value.trim(); if (c.length < 8) return form('Type the 8-letter code from the big screen.'); if (!n) return form('Type your name.'); try { localStorage.setItem('miga-class-name', n); } catch (e) { /* private mode */ } code = c; connect(n); };
      box.querySelector('#mcGo').onclick = go; box.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') go(); });
      (box.querySelector(code ? '#mcName' : '#mcCode')).focus();
    }
    const wait = (t, sub) => { box.innerHTML = '<p class="big">' + esc(t) + '</p>' + (sub ? '<p>' + esc(sub) + '</p>' : ''); };
    function connect(name) {
      me = name; wait('Connecting…');
      link = join(code, name, {
        onStatus: (t, k) => { if (k === 'bad') form(t); else if (!/^Connected/.test(t)) { const p = box.querySelector('p:last-child'); if (p && box.children.length <= 2) p.textContent = t; } },
        onClose: () => wait('The connection was lost.', 'Reload the page to join again — your points are kept.'),
        onMessage: m => {
          if (m.t === 'welcome') { me = m.name; wait('You’re in, ' + me + '!', 'Look at the big screen. The game starts soon.'); }
          else if (m.t === 'lobby') { score = 0; wait('New game!', 'Look at the big screen. It starts soon.'); }
          else if (m.t === 'q') {
            if (answeredQ === m.i) return;
            box.innerHTML = '<p style="margin:0;opacity:.75">Question ' + (m.i + 1) + ' of ' + m.n + '</p><h2 style="margin:0;font:700 20px Space Grotesk,sans-serif">' + esc(m.q) + '</h2><div class="mc-opts">' + m.opts.map((o, i) => '<button type="button" class="mc-opt" data-c="' + i + '" style="background:' + COLORS[i % 6] + '"><i>' + SHAPES[i % 6] + '</i> ' + esc(o) + '</button>').join('') + '</div>';
            box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { if (answeredQ === m.i) return; answeredQ = m.i; link.send({ t: 'a', i: m.i, c: +b.dataset.c }); if (navigator.vibrate) navigator.vibrate(30); box.querySelectorAll('[data-c]').forEach(o => { o.disabled = true; if (o !== b) o.classList.add('dim'); }); const p = document.createElement('p'); p.className = 'big'; p.textContent = 'Answer sent ✓'; box.appendChild(p); });
          }
          else if (m.t === 'got') { /* already shown */ }
          else if (m.t === 'reveal') {
            score = m.score;
            box.innerHTML = m.poll ? '<div class="res" style="background:#2f7bd8">' + (m.answered ? 'Thanks for voting!' : 'No vote this time') + '</div><p>Look at the big screen for the results.</p>'
              : '<div class="res" style="background:' + (m.ok ? '#2f9e6b' : '#d64545') + '">' + (m.ok ? '✅ Right! +' + m.pts : m.answered ? '❌ Not this time' : '⏰ Too slow') + '</div>' + (m.ok ? '' : '<p>The answer was <b>' + esc(m.right) + '</b>.</p>') +
              '<p class="big">' + m.score + ' points</p><p>You are number ' + m.rank + ' of ' + m.of + '.</p>';
          }
          else if (m.t === 'end') {
            box.innerHTML = m.poll ? '<p class="big">Thank you for voting! 🗳️</p>' : '<p class="big">' + (m.rank === 1 ? '🥇 You won!' : m.rank === 2 ? '🥈 Second place!' : m.rank === 3 ? '🥉 Third place!' : 'You finished number ' + m.rank + ' of ' + m.of) + '</p><p>' + m.score + ' points · ' + m.right + ' of ' + m.n + ' right</p>';
          }
          else if (m.t === 'bye') wait('The game has ended.', 'Thanks for playing!');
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

  window.MigaClass = { ready, host, join, quiz, student, fromQuiz };
})();
