/* Jam Forge: a song sheet (lyrics and chords) that scrolls by itself, and the same sheet scrolling
   in time on every band member's phone. The phones join with a code (miga-class.js rooms over
   miga-link.js); the sheet and Play/Pause go straight from the leader's device to theirs. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('sheetPanel');
  if (!panel) return;
  const T = s => (window.I18N && I18N.t ? I18N.t(s, s) : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'jam-forge-sheet';
  const CHORD = /^[A-G](?:#|b)?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G](?:#|b)?)?$/;
  const isChordLine = l => { const w = l.trim().split(/\s+/).filter(Boolean); return w.length > 0 && w.every(x => CHORD.test(x) || x === '|' || x === '-'); };
  function sheetHtml(text) {
    return text.split('\n').map(l => {
      if (/^\s*\{?(title|t):/i.test(l)) return '<h3>' + esc(l.replace(/^\s*\{?(title|t):\s*|\}\s*$/gi, '')) + '</h3>';
      if (/^\s*\[?(verse|chorus|bridge|intro|outro|refrain|vers|refräng)[^\]]*\]?\s*:?\s*$/i.test(l)) return '<div class="js-part">' + esc(l.replace(/[[\]:]/g, '').trim()) + '</div>';
      if (isChordLine(l)) return '<div class="js-chords">' + esc(l) + '</div>';
      // inline chords: "[G]Amazing [C]grace" -> chords above the words
      if (/\[[A-G][^\]]{0,7}\]/.test(l)) return '<div class="js-inline">' + l.split(/(\[[A-G][^\]]{0,7}\])/).map(p => /^\[[A-G]/.test(p) ? '<span class="js-c">' + esc(p.slice(1, -1)) + '</span>' : esc(p)).join('') + '</div>';
      return '<div>' + (esc(l) || '&nbsp;') + '</div>';
    }).join('');
  }
  try { $('sheetText').value = localStorage.getItem(KEY) || $('sheetText').value; } catch (e) { /* storage blocked */ }
  $('sheetText').addEventListener('input', () => { try { localStorage.setItem(KEY, $('sheetText').value); } catch (e) { /* storage blocked */ } });

  // ---------------------------------------------------------------- the scrolling view (leader and band)
  let view = null, playing = false, pos = 0, last = 0, dur = 180, raf = 0, room = null, member = null;
  function openView(text, seconds, isLeader) {
    dur = Math.max(20, seconds || 180);
    if (!view) {
      view = document.createElement('div'); view.className = 'js-view'; view.setAttribute('role', 'dialog');
      view.innerHTML = '<style>.js-view{position:fixed;inset:0;z-index:8000;background:#081826;color:#EDEAE0;display:flex;flex-direction:column}.js-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(111,209,224,.3)}.js-bar button{padding:8px 14px;border-radius:8px;border:1px solid rgba(111,209,224,.5);background:transparent;color:inherit;font:600 16px system-ui,sans-serif;cursor:pointer}.js-bar .js-play{background:#E2A63B;color:#081826;border-color:#E2A63B}.js-scroll{flex:1;overflow:auto;padding:24px 6vw 60vh;font:500 var(--js-size,clamp(15px,3.8vw,24px))/1.5 \'IBM Plex Mono\',ui-monospace,monospace;white-space:pre-wrap}.js-scroll h3{font:700 1.3em \'Space Grotesk\',sans-serif;margin:0 0 .6em}.js-chords,.js-c{color:#E2A63B;font-weight:700}.js-inline{line-height:2.4}.js-c{position:relative;top:-1em;margin-right:-.2em;font-size:.8em}.js-part{color:#6FD1E0;font-weight:700;margin-top:.8em}.js-info{font-size:14px;opacity:.8}</style>' +
        '<div class="js-bar">' + (isLeader ? '<button type="button" class="js-play">▶ ' + esc(T('Play')) + '</button><button type="button" class="js-back">⏮</button><button type="button" class="js-slower">🐢</button><button type="button" class="js-faster">🐇</button>' : '') +
        '<button type="button" class="js-small">A−</button><button type="button" class="js-big">A+</button><span class="js-info"></span><button type="button" class="js-close" style="margin-left:auto">✕</button></div><div class="js-scroll"></div>';
      document.body.appendChild(view);
      const size = d => { const cur = parseFloat(getComputedStyle(view).getPropertyValue('--js-size')) || 24; view.style.setProperty('--js-size', Math.max(14, Math.min(44, cur + d)) + 'px'); };
      view.querySelector('.js-small').onclick = () => size(-2); view.querySelector('.js-big').onclick = () => size(2);
      view.querySelector('.js-close').onclick = closeView;
      if (isLeader) {
        view.querySelector('.js-play').onclick = () => { playing ? pause() : play(); share(); };
        view.querySelector('.js-back').onclick = () => { pos = 0; place(); share(); };
        view.querySelector('.js-slower').onclick = () => { dur *= 1.1; $('sheetDur').value = Math.round(dur); info(); share(); };
        view.querySelector('.js-faster').onclick = () => { dur /= 1.1; $('sheetDur').value = Math.round(dur); info(); share(); };
        // scrolling by hand moves the song position for everyone
        view.querySelector('.js-scroll').addEventListener('scroll', () => { if (playing) return; const sc = view.querySelector('.js-scroll'); const max = sc.scrollHeight - sc.clientHeight; if (max > 0) { pos = sc.scrollTop / max; clearTimeout(view._t); view._t = setTimeout(share, 250); } });
      }
    }
    view.querySelector('.js-scroll').innerHTML = sheetHtml(text);
    info(); place();
  }
  function info() { const i = view && view.querySelector('.js-info'); if (i) i.textContent = Math.floor(dur / 60) + ':' + String(Math.round(dur % 60)).padStart(2, '0') + (room ? ' · ' + room.students.size + ' ' + T('phones') : ''); }
  function place() { const sc = view.querySelector('.js-scroll'); sc.scrollTop = pos * (sc.scrollHeight - sc.clientHeight); }
  function tick(now) { if (!playing) return; pos = Math.min(1, pos + (now - last) / 1000 / dur); last = now; place(); if (pos >= 1) { pause(); share(); return; } raf = requestAnimationFrame(tick); }
  function play() { if (pos >= 1) pos = 0; playing = true; last = performance.now(); raf = requestAnimationFrame(tick); const b = view.querySelector('.js-play'); if (b) b.textContent = '⏸ ' + T('Pause'); }
  function pause() { playing = false; cancelAnimationFrame(raf); const b = view && view.querySelector('.js-play'); if (b) b.textContent = '▶ ' + T('Play'); }
  function closeView() { pause(); if (view) view.remove(); view = null; }
  function state() { return { t: 'sheet', text: $('sheetText').value, dur, pos, playing }; }
  function share() { if (room) room.broadcast(state()); info(); }

  $('sheetPlay').onclick = () => { if (!$('sheetText').value.trim()) return $('sheetText').focus(); pos = 0; openView($('sheetText').value, +$('sheetDur').value, true); };

  // ---------------------------------------------------------------- leader: let the band join
  $('sheetBand').onclick = async () => {
    if (!$('sheetText').value.trim()) return $('sheetText').focus();
    const box = $('sheetInvite'); box.innerHTML = '<p class="muted">' + esc(T('Getting the band code ready…')) + '</p>';
    try { if (!window.MigaClass) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'miga-class.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); await MigaClass.ready(); }
    catch (e) { box.innerHTML = '<p class="status show">' + esc(T('Could not load. Check the internet connection.')) + '</p>'; return; }
    if (room) room.close();
    dur = +$('sheetDur').value || 180;
    room = MigaClass.host({ onJoin: st => { room.send(st, state()); $('sheetMembers').textContent = [...room.students.values()].map(s => s.name).join(', '); info(); }, onLeave: () => info() });
    box.innerHTML = '<p class="muted">' + esc(T('Each band member scans the code or opens the link. Their phone shows the same sheet and scrolls when you press Play.')) + '</p><div id="sheetQr"></div><p class="muted">' + esc(T('Joined:')) + ' <b id="sheetMembers">—</b></p>';
    MigaLink.invite($('sheetQr'), location.origin + location.pathname + '?band=' + room.code, room.code, T('Join the band'));
    // the class rooms use seat codes, so the invite shows the 8-letter band code
  };

  // ---------------------------------------------------------------- band member's phone
  const code = new URLSearchParams(location.search).get('band');
  if (code) {
    const start = async () => {
      try { if (!window.MigaClass) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'miga-class.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); await MigaClass.ready(); }
      catch (e) { alert(T('Could not load. Check the internet connection.')); return; }
      let name = ''; try { name = localStorage.getItem('miga-class-name') || ''; } catch (e) { /* none */ }
      const wait = document.createElement('div'); wait.style.cssText = 'position:fixed;inset:0;z-index:7999;background:#081826;color:#EDEAE0;display:grid;place-items:center;font:600 20px system-ui,sans-serif;text-align:center;padding:20px';
      wait.innerHTML = '<div>🎼<p id="sheetWait">' + esc(T('Connecting to the band leader…')) + '</p></div>'; document.body.appendChild(wait);
      member = MigaClass.join(code, name || T('Band member'), {
        onStatus: t => { const p = $('sheetWait'); if (p) p.textContent = T(t); },
        onMessage: m => {
          if (!m || m.t !== 'sheet') return;
          wait.remove();
          if (!view) openView(m.text, m.dur, false); else { view.querySelector('.js-scroll').innerHTML = sheetHtml(m.text); dur = m.dur; }
          dur = m.dur; pos = m.pos; place(); info();
          if (m.playing && !playing) play(); else if (!m.playing && playing) pause();
          if (!m.playing) place();
        },
        onClose: () => { const i = view && view.querySelector('.js-info'); if (i) i.textContent = T('The connection was lost.'); }
      });
      history.replaceState(null, '', location.pathname);
    };
    start();
  }
  window.JamSheet = { sheetHtml, isChordLine, get room() { return room; }, get pos() { return pos; }, get playing() { return playing; } };
})();
