/* meet-breakout.js — Meet Forge's breakout rooms with a timer.
 * The host picks how many rooms, how long, and (optionally) a topic per room. Meet Forge opens the
 * rooms in the Jitsi call, shares everyone out, counts down, and when the time is up closes the
 * rooms, which brings everyone back to the main room. Needs the host to be a moderator of the call.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('breakPanel')) return;
  let api = null, run = null, timer = 0, ac = null;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = sec => { const s = Math.max(0, Math.ceil(sec)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function beep(freq, dur, when) {
    if (!$('brSound').checked) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (when || 0);
      o.frequency.value = freq; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* no sound */ }
  }
  function say(t, bad) { const p = $('brMsg'); p.textContent = t; p.style.color = bad ? 'var(--error)' : ''; }
  const cmd = (...a) => { try { api.executeCommand(...a); return true; } catch (e) { return false; } };
  async function rooms() {
    try { const r = await api.listBreakoutRooms(); return Object.values(r || {}); } catch (e) { return []; }
  }
  function topics(n) {
    const lines = $('brTopics').value.split('\n').map(s => s.trim()).filter(Boolean);
    return Array.from({ length: n }, (_, i) => lines[i] ? lines[i].slice(0, 60) : 'Room ' + (i + 1));
  }

  async function start() {
    if (!api) { say('Join the call first.', true); return; }
    if (typeof api.listBreakoutRooms !== 'function') { say('Breakout rooms are not available in this call.', true); return; }
    const n = +$('brRooms').value, mins = +$('brMins').value, names = topics(n);
    $('brStart').disabled = true; say('Opening ' + n + ' rooms…');
    const before = new Set((await rooms()).map(r => r.id));
    names.forEach(name => cmd('addBreakoutRoom', name));
    let mine = [];
    for (let k = 0; k < 40; k++) {
      mine = (await rooms()).filter(r => !r.isMainRoom && !before.has(r.id));
      if (mine.length >= n) break;
      await wait(250);
    }
    if (!mine.length) { $('brStart').disabled = false; say('The rooms could not be opened. Only a moderator of the call can open breakout rooms — on meet.jit.si that is the person who started the room and signed in.', true); return; }
    if ($('brAuto').checked) cmd('autoAssignToBreakoutRooms');
    run = { ids: mine.map(r => r.id), jids: mine.map(r => r.jid), ends: Date.now() + mins * 60000, mins, warned: false };
    beep(740, 0.15);
    clearInterval(timer); timer = setInterval(tick, 500);
    render(); tick();
    say($('brAuto').checked ? 'Everyone has been shared out over the rooms. You stay in the main room — open the breakout rooms list in the call to visit a room.' : 'The rooms are open. People can choose a room in the call’s breakout rooms list.');
  }
  function tick() {
    if (!run) return;
    const left = (run.ends - Date.now()) / 1000;
    $('brTime').textContent = fmt(left);
    $('brTime').className = 'sp-time' + (left <= 60 ? ' low' : '');
    $('brBar').style.width = Math.min(100, 100 - left / (run.mins * 60) * 100) + '%';
    if (left <= 60 && !run.warned && run.mins > 1) { run.warned = true; beep(880, 0.2); say('One minute left — the rooms close automatically when the time is up.'); }
    if (left <= 0) callBack('⏰ Time is up — everyone is back in the main room.');
  }
  async function callBack(text) {
    if (!run) return;
    const r = run; run = null; clearInterval(timer);
    r.ids.forEach(id => cmd('closeBreakoutRoom', id));
    beep(660, 0.25); beep(520, 0.4, 0.3);
    say(text); render();
    await wait(4000);
    const left = await rooms();
    r.jids.forEach(jid => { const room = left.find(x => x.jid === jid); if (room && !Object.keys(room.participants || {}).length) cmd('removeBreakoutRoom', jid); });
  }
  async function showRooms() {
    if (!run) return;
    const list = (await rooms()).filter(r => run && run.ids.includes(r.id));
    $('brList').innerHTML = list.map(r => { const ps = Object.values(r.participants || {}).map(p => p.displayName || '').filter(Boolean); return '<li><b>' + esc(r.name || 'Room') + '</b> — ' + (ps.length ? esc(ps.join(', ')) : 'nobody yet') + '</li>'; }).join('');
  }
  function render() {
    $('brSetup').hidden = !!run; $('brRun').hidden = !run; $('brStart').disabled = false;
    if (!run) { $('brList').innerHTML = ''; $('brTime').textContent = fmt(+$('brMins').value * 60); $('brBar').style.width = '0'; }
    else showRooms();
  }

  $('breakBtn').onclick = () => { const p = $('breakPanel'); p.hidden = !p.hidden; $('breakBtn').setAttribute('aria-expanded', String(!p.hidden)); };
  $('brStart').onclick = start;
  $('brNow').onclick = () => callBack('Everyone is back in the main room.');
  $('brMore').onclick = () => { if (!run) return; run.ends += 60000; if (run.ends - Date.now() > 60000) run.warned = false; tick(); };
  $('brMins').onchange = () => { if (!run) $('brTime').textContent = fmt(+$('brMins').value * 60); };
  window.addEventListener('meetforge:api', e => {
    api = e.detail;
    try { api.addListener('breakoutRoomsUpdated', () => showRooms()); } catch (err) { /* older Jitsi */ }
  });
  render();
  window.MeetBreakout = { start, callBack, get running() { return run && { rooms: run.ids.slice(), left: (run.ends - Date.now()) / 1000 }; } };
})();
