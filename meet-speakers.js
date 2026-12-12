/* meet-speakers.js — Meet Forge's speaker queue and talk timer.
 * The host keeps a list of who wants to speak (people who raise their hand in the call are added
 * automatically), gives each speaker the same talk time, hears a sound before the end, and can post
 * "Now speaking" in the meeting chat. Everything stays in this browser.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('speakPanel')) return;
  const KEY = 'meetForgeSpeakers';
  let api = null;
  let st = { queue: [], log: [], talk: 120 };
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* fresh */ }
  if (!Array.isArray(st.queue)) st.queue = [];
  if (!Array.isArray(st.log)) st.log = [];
  let cur = null; // {name, talk, used, since, warned, rang}
  let timer = 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ queue: st.queue, log: st.log.slice(-200), talk: st.talk })); } catch (e) { /* full */ } };
  const fmt = sec => { const neg = sec < 0, s = Math.abs(Math.round(sec)); return (neg ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let ac = null;
  function beep(freq, dur, when) {
    if (!$('spSound').checked) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (when || 0);
      o.frequency.value = freq; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* no sound */ }
  }
  const used = () => cur ? cur.used + (cur.since ? (performance.now() - cur.since) / 1000 : 0) : 0;

  function chat(msg) {
    if (!api || !$('spChat').checked) return;
    try { api.executeCommand('sendChatMessage', msg); } catch (e) { /* chat not available */ }
  }

  function renderQueue() {
    const list = $('spList');
    list.innerHTML = st.queue.length ? st.queue.map((q, i) => '<li><span>' + (q.hand ? '✋ ' : '') + esc(q.name) + '</span>' +
      (i ? '<button class="small" data-up="' + i + '" aria-label="Move ' + esc(q.name) + ' up">↑</button>' : '') +
      '<button class="small" data-rm="' + i + '" aria-label="Remove ' + esc(q.name) + '">✕</button></li>').join('') :
      '<li class="sp-empty">Nobody is waiting. Add names, or people raise their hand ✋ in the call.</li>';
    list.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; const [q] = st.queue.splice(i, 1); st.queue.splice(i - 1, 0, q); save(); renderQueue(); });
    list.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { st.queue.splice(+b.dataset.rm, 1); save(); renderQueue(); });
    $('spUpNext').textContent = st.queue.length ? 'Up next: ' + st.queue[0].name + (st.queue.length > 1 ? ' (then ' + (st.queue.length - 1) + ' more)' : '') : cur ? 'Nobody else is waiting.' : '';
    $('spLogN').textContent = st.log.length;
    $('spLog').innerHTML = st.log.map(l => '<li>' + esc(l.name) + ' — ' + fmt(l.sec) + (l.sec > l.talk + 1 ? ' (over by ' + fmt(l.sec - l.talk).replace('+', '') + ')' : '') + '</li>').join('');
  }
  function renderTime() {
    const t = $('spTime'), bar = $('spBar');
    if (!cur) { t.textContent = fmt(st.talk); t.className = 'sp-time'; bar.style.width = '0'; bar.className = ''; $('spName').textContent = 'Nobody yet'; }
    else {
      const left = cur.talk - used();
      t.textContent = left >= 0 ? fmt(Math.ceil(left)) : fmt(left);
      const cls = left < 0 ? 'over' : left <= Math.min(30, cur.talk / 4) ? 'low' : '';
      t.className = 'sp-time ' + cls; bar.className = cls;
      bar.style.width = Math.min(100, used() / cur.talk * 100) + '%';
      $('spName').textContent = cur.name;
      if (left <= 30 && cur.talk >= 60 && !cur.warned) { cur.warned = true; beep(880, 0.18); }
      if (left <= 0 && !cur.rang) { cur.rang = true; beep(660, 0.25); beep(520, 0.4, 0.3); t.setAttribute('aria-label', 'Time is up for ' + cur.name); }
    }
    $('spPause').disabled = $('spMore').disabled = $('spStop').disabled = !cur;
    $('spPause').textContent = cur && !cur.since ? '▶ Continue' : '⏸ Pause';
  }
  function finishCurrent() {
    if (!cur) return;
    st.log.push({ name: cur.name, sec: Math.round(used()), talk: cur.talk, at: new Date().toISOString() });
    cur = null; clearInterval(timer); save();
  }
  function next() {
    finishCurrent();
    if (!st.queue.length) { renderQueue(); renderTime(); $('spUpNext').textContent = 'Nobody is waiting. Add a name first.'; return; }
    const q = st.queue.shift();
    cur = { name: q.name, talk: +st.talk, used: 0, since: performance.now(), warned: false, rang: false };
    clearInterval(timer); timer = setInterval(renderTime, 200);
    beep(740, 0.12);
    chat('🎤 Now speaking: ' + q.name + ' (' + fmt(st.talk) + ')' + (st.queue.length ? '. Next: ' + st.queue[0].name + '.' : '.'));
    save(); renderQueue(); renderTime();
  }
  function add(name, hand) {
    name = String(name || '').trim().slice(0, 60);
    if (!name) return false;
    if (st.queue.some(q => q.name.toLowerCase() === name.toLowerCase()) || (cur && cur.name.toLowerCase() === name.toLowerCase())) return false;
    st.queue.push({ name, hand: !!hand }); save(); renderQueue();
    return true;
  }
  function participants() {
    try { return (api && api.getParticipantsInfo ? api.getParticipantsInfo() : []).map(p => p.displayName || p.formattedDisplayName).filter(Boolean); } catch (e) { return []; }
  }

  $('speakBtn').onclick = () => { const p = $('speakPanel'); p.hidden = !p.hidden; $('speakBtn').setAttribute('aria-expanded', String(!p.hidden)); };
  $('spNext').onclick = next;
  $('spPause').onclick = () => { if (!cur) return; if (cur.since) { cur.used = used(); cur.since = 0; clearInterval(timer); } else { cur.since = performance.now(); timer = setInterval(renderTime, 200); } renderTime(); };
  $('spMore').onclick = () => { if (!cur) return; cur.talk += 30; if (cur.talk - used() > 0) cur.rang = false; if (cur.talk - used() > 30) cur.warned = false; renderTime(); };
  $('spStop').onclick = () => { finishCurrent(); renderQueue(); renderTime(); };
  $('spAdd').onclick = () => { if (add($('spAddName').value)) $('spAddName').value = ''; $('spAddName').focus(); };
  $('spAddName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('spAdd').click(); } });
  $('spTalk').value = String(st.talk); if (!$('spTalk').value) $('spTalk').value = '120';
  $('spTalk').onchange = () => { st.talk = +$('spTalk').value; save(); renderTime(); };
  $('spEveryone').onclick = () => {
    const names = participants();
    const me = ($('displayName') && $('displayName').value.trim()) || '';
    if (me && !names.includes(me)) names.unshift(me);
    if (!names.length) { $('spUpNext').textContent = 'Nobody has joined the call yet.'; return; }
    names.forEach(n => add(n));
  };
  $('spClear').onclick = () => { st.log = []; save(); renderQueue(); };
  $('spCsv').onclick = () => {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [['speaker', 'seconds spoken', 'talk time (s)', 'started'].join(',')].concat(st.log.map(l => [q(l.name), l.sec, l.talk, l.at].join(',')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }));
    a.download = 'speakers.csv'; document.body.appendChild(a); a.click(); a.remove();
  };

  window.addEventListener('meetforge:api', e => {
    api = e.detail;
    try {
      api.addListener('raiseHandUpdated', ev => {
        if (!$('spHands').checked || !ev || !ev.handRaised) return;
        let name = '';
        try { const p = (api.getParticipantsInfo() || []).find(x => x.participantId === ev.id); name = p && (p.displayName || p.formattedDisplayName); } catch (err) { /* unknown */ }
        if (!name && ev.id === 'local') name = ($('displayName') && $('displayName').value.trim()) || '';
        if (add(name || 'Guest ' + String(ev.id || '').slice(0, 4), true)) beep(1046, 0.08);
      });
    } catch (err) { /* older Jitsi: no hand events */ }
  });

  renderQueue(); renderTime();
  window.MeetSpeakers = { add, next, get current() { return cur && { name: cur.name, left: cur.talk - used() }; }, get state() { return st; }, finish: () => { finishCurrent(); renderQueue(); renderTime(); } };
})();
