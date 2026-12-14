/* Today's challenge on the homepage: a number puzzle, a capital-city question, a chess puzzle and a word,
   the same for everyone on the same day, with a streak kept in this browser. */
(function () {
  'use strict';
  const box = document.getElementById('dailyChallenge');
  if (!box) return;
  const T = (k, en) => (window.I18N && I18N.t ? I18N.t(k, en) : en);
  const lang = () => (window.I18N && I18N.getLang && I18N.getLang()) || 'en';
  const pad = n => String(n).padStart(2, '0');
  const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const now = new Date(), today = dstr(now), yest = dstr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
  let seed = day * 2654435761 % 4294967296;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- number puzzle ----------
  function numberPuzzle() {
    const k = day % 5;
    if (k === 0) { const a = ri(2, 20), d = ri(3, 12); const s = [0, 1, 2, 3, 4].map(i => a + i * d); return { q: s.join(', ') + ', ?', a: a + 5 * d }; }
    if (k === 1) { const o = ri(0, 5); const s = [1, 2, 3, 4, 5].map(i => i * i + o); return { q: s.join(', ') + ', ?', a: 36 + o }; }
    if (k === 2) { const a = ri(2, 5), m = ri(2, 3); const s = [0, 1, 2, 3].map(i => a * Math.pow(m, i)); return { q: s.join(', ') + ', ?', a: a * Math.pow(m, 4) }; }
    if (k === 3) { let x = ri(1, 4), y = ri(2, 6); const s = [x, y]; for (let i = 0; i < 4; i++) s.push(s[s.length - 1] + s[s.length - 2]); const ans = s[5] + s[4]; return { q: s.join(', ') + ', ?', a: ans }; }
    const a = ri(4, 12), b = ri(3, 9), c = ri(2, 30); return { q: a + ' × ' + b + ' − ' + c + ' = ?', a: a * b - c };
  }

  // ---------- capital question (country names come from the browser, in the reader's language) ----------
  const CAPS = [['SE', 'Stockholm'], ['KE', 'Nairobi'], ['FR', 'Paris'], ['DE', 'Berlin'], ['ES', 'Madrid'], ['PT', 'Lisbon'], ['IT', 'Rome'], ['JP', 'Tokyo'], ['CN', 'Beijing'], ['IN', 'New Delhi'],
    ['BR', 'Brasília'], ['AR', 'Buenos Aires'], ['CA', 'Ottawa'], ['AU', 'Canberra'], ['NZ', 'Wellington'], ['EG', 'Cairo'], ['NG', 'Abuja'], ['ZA', 'Pretoria'], ['TZ', 'Dodoma'], ['UG', 'Kampala'],
    ['ET', 'Addis Ababa'], ['GH', 'Accra'], ['MA', 'Rabat'], ['TR', 'Ankara'], ['UA', 'Kyiv'], ['PL', 'Warsaw'], ['NO', 'Oslo'], ['FI', 'Helsinki'], ['DK', 'Copenhagen'], ['IS', 'Reykjavík'],
    ['IE', 'Dublin'], ['NL', 'Amsterdam'], ['BE', 'Brussels'], ['CH', 'Bern'], ['AT', 'Vienna'], ['GR', 'Athens'], ['HU', 'Budapest'], ['CZ', 'Prague'], ['MX', 'Mexico City'], ['PE', 'Lima'],
    ['CL', 'Santiago'], ['CO', 'Bogotá'], ['KR', 'Seoul'], ['TH', 'Bangkok'], ['VN', 'Hanoi'], ['ID', 'Jakarta'], ['PH', 'Manila'], ['PK', 'Islamabad'], ['SA', 'Riyadh'], ['JO', 'Amman'],
    ['RW', 'Kigali'], ['SN', 'Dakar'], ['CU', 'Havana'], ['MN', 'Ulaanbaatar'], ['NP', 'Kathmandu'], ['BD', 'Dhaka'], ['LK', 'Colombo'], ['MY', 'Kuala Lumpur'], ['ZM', 'Lusaka'], ['ZW', 'Harare']];
  function capitalQuestion() {
    const pick = CAPS[day % CAPS.length];
    const others = shuffle(CAPS.filter(c => c !== pick)).slice(0, 3);
    return { cap: pick[1], a: pick[0], opts: shuffle([pick[0]].concat(others.map(o => o[0]))) };
  }
  const country = code => { try { return new Intl.DisplayNames([lang(), 'en'], { type: 'region' }).of(code); } catch (e) { return code; } };

  // ---------- English word of the day ----------
  const WORDS = [['serendipity', 'finding something good without looking for it'], ['resilient', 'able to recover quickly after something hard'], ['meticulous', 'very careful about small details'],
    ['ephemeral', 'lasting only a very short time'], ['candid', 'honest and direct'], ['diligent', 'working hard and carefully'], ['eloquent', 'speaking or writing well and clearly'],
    ['frugal', 'careful not to waste money or food'], ['gregarious', 'liking to be with other people'], ['humble', 'not thinking you are better than others'], ['curious', 'wanting to know or learn things'],
    ['tenacious', 'not giving up easily'], ['vivid', 'very bright and clear'], ['benevolent', 'kind and wanting to help'], ['nostalgia', 'a happy-sad feeling when you remember the past'],
    ['ambiguous', 'able to be understood in more than one way'], ['pragmatic', 'dealing with things in a practical way'], ['whimsical', 'playful and unusual'], ['lucid', 'clear and easy to understand'],
    ['cozy', 'warm, comfortable and safe'], ['brisk', 'quick and full of energy'], ['wander', 'to walk without a fixed plan'], ['thrive', 'to grow well and be successful'], ['gratitude', 'the feeling of being thankful'],
    ['ponder', 'to think about something carefully'], ['radiant', 'shining, or very happy'], ['venture', 'a new and slightly risky activity'], ['wholesome', 'good for your body or mind'],
    ['zeal', 'great energy for something you believe in'], ['quaint', 'charming in an old-fashioned way'], ['savvy', 'clever about practical things'], ['bliss', 'perfect happiness'],
    ['candour', 'saying what you think honestly'], ['murmur', 'a soft, low sound of voices'], ['nimble', 'quick and light in movement'], ['optimist', 'a person who expects good things'],
    ['sturdy', 'strong and not easily broken'], ['tranquil', 'calm and peaceful'], ['unique', 'the only one of its kind'], ['yearn', 'to want something very much']];

  // ---------- state ----------
  const KEY = 'miga-daily';
  let st; try { st = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { st = {}; }
  if (st.date !== today) { st.date = today; st.done = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } };
  function mark(item, ok) {
    if (st.done[item]) return;
    st.done[item] = ok ? 'ok' : 'tried';
    if (st.last !== today) { st.streak = st.last === yest ? (st.streak || 0) + 1 : 1; st.last = today; st.best = Math.max(st.best || 0, st.streak); }
    save(); render();
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NUM = numberPuzzle(), CAP = capitalQuestion(), WORD = WORDS[day % WORDS.length];
  function render() {
    const done = st.done || {}, streak = st.last === today || st.last === yest ? (st.streak || 0) : 0;
    const L = lang();
    box.innerHTML = '<div class="dc-head"><h2>' + esc(T('dcTitle', 'Today’s challenge')) + '</h2><span class="dc-streak">' +
      (streak ? '🔥 ' + esc(T('dcStreak', '{s} days in a row').replace('{s}', streak)) : esc(T('dcStart', 'Answer one to start a streak'))) + '</span></div><div class="dc-grid">' +
      // number puzzle
      '<div class="dc-card"><b>🔢 ' + esc(T('dcNumber', 'Number puzzle')) + '</b><p class="dc-q">' + esc(NUM.q) + '</p>' +
      (done.num ? '<p class="dc-res">' + (done.num === 'ok' ? '✓ ' + esc(T('dcRight', 'Right!')) : esc(T('dcAnswer', 'Answer:')) + ' ' + NUM.a) + '</p>'
        : '<form class="dc-form" data-k="num"><input type="number" inputmode="numeric" aria-label="' + esc(T('dcYourAnswer', 'Your answer')) + '" required><button type="submit">' + esc(T('dcCheck', 'Check')) + '</button></form>') + '</div>' +
      // capital
      '<div class="dc-card"><b>🌍 ' + esc(T('dcCapital', 'Which country has this capital?')) + '</b><p class="dc-q">' + esc(CAP.cap) + '</p>' +
      (done.cap ? '<p class="dc-res">' + (done.cap === 'ok' ? '✓ ' : '') + esc(country(CAP.a)) + '</p>'
        : '<div class="dc-opts">' + CAP.opts.map(c => '<button type="button" data-cap="' + c + '">' + esc(country(c)) + '</button>').join('') + '</div>') + '</div>' +
      // chess
      '<div class="dc-card"><b>♟ ' + esc(T('dcChess', 'Chess puzzle')) + '</b><p>' + esc(T('dcChessText', 'Find the checkmate in one move.')) + '</p><a class="dc-go" data-k="chess" href="chess-forge.html?puzzle=daily">' + esc(T('dcSolve', 'Solve it')) + ' →</a>' + (done.chess ? ' ✓' : '') + '</div>' +
      // word
      '<div class="dc-card"><b>🔤 ' + esc(T('dcWord', 'English word of the day')) + '</b><p class="dc-q">' + esc(WORD[0]) + '</p><p class="dc-small">' + esc(WORD[1]) + '</p><a class="dc-go" data-k="word" href="dictionary-forge.html#w=' + encodeURIComponent(WORD[0]) + '&from=en' + (L !== 'en' ? '&to=' + L : '') + '">' + esc(T('dcLook', 'Look it up')) + ' →</a>' + (done.word ? ' ✓' : '') + '</div>' +
      '</div>';
    const f = box.querySelector('.dc-form');
    if (f) f.onsubmit = e => { e.preventDefault(); mark('num', +f.querySelector('input').value === NUM.a); };
    box.querySelectorAll('[data-cap]').forEach(b => b.onclick = () => mark('cap', b.dataset.cap === CAP.a));
    box.querySelectorAll('.dc-go').forEach(a => a.addEventListener('click', () => mark(a.dataset.k, true)));
  }
  render();
  document.addEventListener('i18n:change', render);
  window.DailyChallenge = { number: NUM, capital: CAP, word: WORD, render };
})();
