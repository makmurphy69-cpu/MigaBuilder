/* Speak Forge → "Tones & melody": say a word, see your pitch as a line over the line it should follow.
 * Uses tone-engine.js (pitch and scoring) and tone-data.js (languages and words). The sound stays on the
 * device. If the visitor connects their own AI assistant, only words and pitch numbers are sent,
 * through cloudflare-worker/ai-practice.js. */
(function () {
'use strict';
const $ = id => document.getElementById(id), E = window.ToneEngine, DATA = window.ToneData;
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } } };
const WORKER = () => (window.__AI_PRACTICE_URL || 'https://migabuilder-ai.makmurphy69.workers.dev').replace(/\/$/, '');
const TIPS = {
  'fall-more': 'Let your voice drop further.', 'rise-more': 'Let your voice climb higher at the end.', 'no-rise': 'Keep it level: your voice climbed.', 'no-fall': 'Keep it level: your voice dropped.',
  'dip-more': 'Go lower in the middle, then come back.', 'peak-more': 'Make a clearer peak in the middle.', 'start-higher': 'Start higher.', 'start-lower': 'Start lower.', 'too-high': 'The shape is close, but say it lower.', 'too-low': 'The shape is close, but say it higher.', 'copy-line': 'Listen once more and copy the yellow line.'
};
/* How high this visitor says single words, per language and tone: it slowly corrects the first measurement. */
let heights = store.get('toneHeights2', {});   // 2: the first version also learned from garbled recordings
const spoken = () => ai && ai.words ? ai.lang : lang;
function myPitch() { return E.settle(voiceHz, heights[spoken()]); }
function learn(tone, hz) { const h = heights[spoken()] = heights[spoken()] || {}; h[tone] = (h[tone] || []).concat(Math.round(hz * 10) / 10).slice(-3); store.set('toneHeights2', heights); }
let lang = store.get('toneLang', 'th'), setName = '', idx = 0, ai = null, clip = null, last = null, voiceHz = store.get('toneVoice', 0), busy = false, log = [];
if (!DATA[lang]) lang = 'th';

/* ================================================================ what is being practised */
const L = () => ai && ai.words ? ai.def : Object.assign({}, DATA[lang], (DATA[lang].per || {})[setName]);
const words = () => ai && ai.words ? ai.words : Object.values(DATA[lang].sets)[Object.keys(DATA[lang].sets).indexOf(setName)].map(w => ({ text: w[0], reading: w[1], meaning: w[2], tone: w[3], same: w.same }));
const word = () => words()[idx];
/* The shapes a word can be mistaken for: the language's tones, or the other lines the AI gave. */
function system(w) {
  if (w.line) { const s = { want: { shape: w.line, name: w.text } }; words().forEach((o, i) => { if (o.line && o.line.join() !== w.line.join() && !Object.values(s).some(q => q.shape.join() === o.line.join())) s['w' + i] = { shape: o.line, name: o.text }; }); return { s, want: 'want' }; }
  return w.tone ? { s: L().tones, want: w.tone } : null;
}
function fillSets() { const k = Object.keys(DATA[lang].sets); setName = k[0]; $('tnSet').replaceChildren(...k.map(x => new Option(x))); }
function show(i) {
  const list = words(); idx = (i + list.length) % list.length; const w = word(), sys = system(w), t = sys && sys.s[sys.want];
  clip = null; last = null;
  $('tnNo').textContent = (idx + 1) + ' / ' + list.length; $('tnWord').textContent = w.text; $('tnWord').lang = L().speech; $('tnWord').dir = 'auto';
  $('tnMean').textContent = [w.reading, w.meaning].filter(Boolean).join(' · ');
  $('tnHow').textContent = w.tone ? t.name + ' — ' + t.how : w.line ? 'Follow the yellow line.' : 'Say it: your line is shown without a score.';
  $('tnNote').textContent = L().note || ''; $('tnNote').hidden = !L().note;
  $('tnHum').disabled = !sys; $('tnResult').hidden = true; $('tnMe').disabled = true; $('tnHeard').textContent = '';
  $('tnList').replaceChildren(...list.map((x, k) => { const b = document.createElement('button'), a = document.createElement('span'), s = document.createElement('small'), best = store.get('toneBest', {})[key(x)]; b.type = 'button'; b.className = k === idx ? 'on' : ''; a.textContent = x.text + (x.same ? ' (' + x.meaning + ')' : ''); a.lang = L().speech; s.textContent = best == null ? '' : (best >= 70 ? '✅ ' : '') + best; b.append(a, s); b.onclick = () => show(k); return b; }));
  const byAi = !!(ai && ai.words); $('tnPick').hidden = byAi; $('tnPicked').hidden = !byAi; if (byAi) $('tnPickedText').textContent = '🤖 Words from your AI: ' + L().name;
  const needs = needsVoice(); $('tnVoiceCard').hidden = !needs; $('tnVoiceAgain').hidden = !voiceHz; $('tnVoiceInfo').textContent = voiceHz ? 'Your normal pitch: ' + Math.round(voiceHz) + ' Hz.' : '';
  listenState(); draw();
}
const key = w => (ai && ai.words ? 'ai' : lang) + '|' + w.text + '|' + (w.tone || (w.line || []).join());
const needsVoice = () => !voiceHz && !!system(word()) && L().kind !== 'melody';

/* ================================================================ the picture */
const cv = $('tnLine'), g = cv.getContext('2d'); let live = [];
function draw() {
  const d = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W) return; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
  const pad = 14, left = 62, y = v => H / 2 - v / (2.9 * E.STEP) * (H / 2 - pad), x = i => left + 10 + i / (E.N - 1) * (W - left - 30);
  g.fillStyle = '#0f2236'; g.fillRect(0, 0, W, H); g.font = '600 12px IBM Plex Sans, sans-serif'; g.textBaseline = 'middle';
  [[2, 'high'], [0, 'normal'], [-2, 'low']].forEach(([k, t]) => { const Y = y(k * E.STEP); g.strokeStyle = k ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(left, Y); g.lineTo(W, Y); g.stroke(); g.fillStyle = 'rgba(232,227,214,.75)'; g.fillText(t, 10, Y); });
  const path = (a, color, w, dash) => { g.strokeStyle = color; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.setLineDash(dash || []); g.beginPath(); a.forEach((v, i) => { const Y = Math.max(5, Math.min(H - 5, y(v))); i ? g.lineTo(x(i), Y) : g.moveTo(x(i), Y); }); g.stroke(); g.setLineDash([]); };
  const sys = system(word());
  if (clip) { const m = E.mean(clip.st); path(clip.st.map(v => v - m), '#E2A63B', 9); } else if (sys) path(E.shape(sys.s[sys.want].shape), '#E2A63B', 9);
  if (live.length) { const ref = myPitch() || E.median(live.map(p => p.f)); g.fillStyle = '#6FD1E0'; live.forEach(p => { g.beginPath(); g.arc(left + 10 + Math.min(1, p.t / live.span) * (W - left - 30), Math.max(5, Math.min(H - 5, y(E.st(p.f, ref)))), 3, 0, 7); g.fill(); }); }
  else if (last) path(last.line, '#6FD1E0', 4);
}
window.addEventListener('resize', draw);

/* ================================================================ sound out */
function deviceVoice() { const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [], s = (L().speech || '').toLowerCase(), n = v => v.lang.replace('_', '-').toLowerCase(), base = s.split('-')[0]; return vs.find(v => n(v) === s) || (base === 'zh' ? null : vs.find(v => n(v).split('-')[0] === base)) || null; }
function listenState() {
  const w = word(), v = deviceVoice(); $('tnListen').disabled = !clip && (!v || !!w.same);
  $('tnNoVoice').textContent = clip ? '' : w.same ? 'Both words are spelled alike, so the device voice cannot show the difference. Use the hum.' : !v ? 'This device has no ' + (L().name || '') + ' voice. Use the hum, or add a recording of a native speaker below.' : '';
}
if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', () => { if (!$('toneTab').classList.contains('hidden')) listenState(); });
$('tnListen').onclick = () => {
  if (clip) { const c = audio(), s = c.createBufferSource(); s.buffer = clip.buffer; s.connect(c.destination); s.start(); return; }
  const u = new SpeechSynthesisUtterance(word().text); u.voice = deviceVoice(); u.lang = u.voice.lang; u.rate = 0.8; speechSynthesis.cancel(); speechSynthesis.speak(u);
};
let ac = null; const audio = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); return ac; };
$('tnHum').onclick = () => {
  const sys = system(word()); if (!sys) return; const c = audio(), o = c.createOscillator(), lp = c.createBiquadFilter(), v = c.createGain(), sh = E.shape(sys.s[sys.want].shape), t0 = c.currentTime + 0.05, len = L().kind === 'melody' ? 1.2 : 0.75, base = myPitch() || 160;
  o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 700; o.connect(lp); lp.connect(v); v.connect(c.destination);
  sh.forEach((s, i) => { const f = base * Math.pow(2, s / 12), t = t0 + i / (E.N - 1) * len; i ? o.frequency.linearRampToValueAtTime(f, t) : o.frequency.setValueAtTime(f, t); });
  v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(0.25, t0 + 0.05); v.gain.setValueAtTime(0.25, t0 + len - 0.08); v.gain.linearRampToValueAtTime(0, t0 + len); o.start(t0); o.stop(t0 + len + 0.05);
};

/* ================================================================ sound in: stops by itself after you finish */
const CAP = "registerProcessor('tone-cap',class extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}})";
let stopNow = null;
async function record(maxS, quietS) {
  const c = audio(); let stream;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  const src = c.createMediaStreamSource(stream), parts = []; let node, n = 0, quiet = 0, loud = 0, noise = null, done; const end = new Promise(r => { done = r; });
  live = []; live.span = L().kind === 'melody' ? 2.5 : 1.2; let first = 0;
  const feed = b => {
    parts.push(b); n += b.length; let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i]; e = Math.sqrt(e / b.length); const dt = b.length / c.sampleRate;
    noise = noise == null ? e : e < noise ? e : noise + (e - noise) * Math.min(1, dt * 0.15);
    if (e > Math.max(0.006, noise * 3)) { loud += dt; quiet = 0; } else quiet += dt;
    if (n / c.sampleRate > maxS || (loud > 0.12 && quiet > quietS)) done();
  };
  try {
    if (!c.audioWorklet) throw 0;
    if (!c.__tone) { const u = URL.createObjectURL(new Blob([CAP], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); c.__tone = true; }
    node = new AudioWorkletNode(c, 'tone-cap'); node.port.onmessage = m => feed(m.data);
  } catch (e) { node = c.createScriptProcessor(2048, 1, 1); node.onaudioprocess = m => feed(m.inputBuffer.getChannelData(0).slice(0)); }
  src.connect(node); node.connect(c.destination); // silent: the node gives no output
  stopNow = done;
  const tick = setInterval(() => { const W = Math.round(c.sampleRate * 0.05); let got = 0, i = parts.length, tail = []; while (i > 0 && got < W) { tail.unshift(parts[--i]); got += parts[i].length; } if (got < W) return; const fs = E.instant(join(tail).slice(-W), c.sampleRate); if (fs) { if (!first) first = n / c.sampleRate; live.push({ t: n / c.sampleRate - first, f: fs }); draw(); } }, 45);
  const gone = new Promise(r => stream.getAudioTracks()[0].addEventListener('ended', r));
  await Promise.race([end, gone]); clearInterval(tick); stopNow = null; src.disconnect(); node.disconnect(); stream.getTracks().forEach(t => t.stop()); live = [];
  return { x: join(parts), sr: c.sampleRate };
}
function join(parts) { const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; parts.forEach(p => { out.set(p, at); at += p.length; }); return out; }
async function take(btn, label, maxS, quietS) {
  if (busy) { if (stopNow) stopNow(); return null; }
  busy = true; if (window.speechSynthesis) speechSynthesis.cancel(); btn.classList.add('rec'); btn.textContent = '⏹ Listening… tap to stop';
  try { return await record(maxS, quietS); }
  catch (e) { $('tnHeard').textContent = e && e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not start. Allow it in your browser’s site settings. If you are on a voice call, end the call or use a second device.'; return null; }
  finally { busy = false; btn.classList.remove('rec'); btn.textContent = label; draw(); }
}
$('tnVoice').onclick = async () => {
  const r = await take($('tnVoice'), '🎙️ Find my voice', 7, 1.1); if (!r) return;
  const f = E.track(r.x, r.sr).filter(q => q.f).map(q => q.f); if (f.length < 40) { $('tnHeard').textContent = 'That was too short or too quiet. Count slowly from one to five.'; return; }
  const hz = E.normal(f); if (!hz) { $('tnHeard').textContent = 'I heard more than one voice. End any call, turn off other sound and count again.'; return; }
  voiceHz = hz; store.set('toneVoice', voiceHz); heights = {}; store.set('toneHeights2', heights); show(idx); $('tnHeard').textContent = 'Ready. Now say the word.';
};
$('tnVoiceAgain').onclick = () => { voiceHz = 0; store.set('toneVoice', 0); heights = {}; store.set('toneHeights2', heights); show(idx); };
let mine = null;
$('tnMe').onclick = () => { if (!mine) return; const c = audio(), b = c.createBuffer(1, mine.x.length, mine.sr), s = c.createBufferSource(); b.copyToChannel(mine.x, 0); s.buffer = b; s.connect(c.destination); s.start(); };
$('tnSay').onclick = async () => {
  $('tnHeard').textContent = ''; const w = word(), r = await take($('tnSay'), '🎙️ Say it', 6, 0.7); if (!r || w.text !== word().text) return;
  mine = r; $('tnMe').disabled = false; await check(r, w);
};
async function check(r, w) {
  const con = E.contour(E.track(r.x, r.sr), L().kind !== 'tone' || !!w.line || !!clip);
  if (!con) { last = null; $('tnResult').hidden = true; draw(); $('tnHeard').textContent = 'I could not find a clear pitch. Say it a little louder and longer, in a quiet place.'; return; }
  const sys = system(w), m = E.mean(con.st); let res;
  if (clip) { const s = E.compare(con.st, clip.st); res = { line: con.st.map(v => v - m), score: s, right: s >= 70, free: false, title: s >= 85 ? 'Very close to the recording!' : s >= 70 ? 'Close to the recording.' : 'Not the same melody yet.', tip: s >= 85 ? '' : 'Play the recording again and copy its line.', points: E.five(con.st.map(v => v - m)), target: E.five(clip.st.map(v => v - E.mean(clip.st))) }; }
  else if (!sys) { const line = con.st.map(v => v - (voiceHz ? E.st(myPitch(), 100) : m)); res = { line, score: null, right: null, title: 'This is how your voice moved.', tip: '', points: E.five(line), target: null }; }
  else {
    const ref = L().kind === 'melody' ? 0 : myPitch(), odd = E.doubt(con, ref, w.tone && sys.s[sys.want], L().kind !== 'tone' || !!w.line), j = E.judge(con, sys.s, sys.want, ref, { level: L().level }), heard = j.heard && sys.s[j.heard].name; if (ref && w.tone && !sys.s[sys.want].guide && E.teaches(con, ref, sys.s[sys.want])) learn(w.tone, E.implied(con, sys.s[sys.want]));
    if (odd) res = { line: j.line, score: null, right: null, points: j.points, target: j.target, known: j.heightKnown, title: 'I could not hear that clearly.', tip: odd === 'mixed' ? 'Your pitch jumped as if two voices spoke. End any call, go somewhere quiet and say it again.' : 'The movement was fine, but far from your normal pitch. Press “Measure my voice again”, then try once more.' };
    else if (sys.s[sys.want].guide) res = { line: j.line, score: null, right: null, points: j.points, target: j.target, known: j.heightKnown, title: 'Compare the two lines.', tip: sys.s[sys.want].how };
    else res = { line: j.line, score: j.score, right: j.right, points: j.points, target: j.target, known: j.heightKnown, heard, title: j.right ? (j.score >= 88 ? 'Excellent!' : 'Right!') : j.close ? 'Almost.' : heard && j.heard !== sys.want ? 'It sounded more like “' + heard + '”.' : 'Not clear yet.', tip: j.twin ? 'Your pitch fits. “' + sys.s[sys.want].name + '” and “' + sys.s[j.twin].name + '” differ mostly by a catch in the throat, which this page cannot hear.' : j.right ? '' : TIPS[j.tip] };
  }
  last = res; $('tnScore').textContent = res.score == null ? '' : res.score; $('tnTitle').textContent = res.title; $('tnTip').textContent = res.tip; $('tnResult').hidden = false;
  $('tnResult').className = 'result ' + (res.right === true ? 'good' : res.right === false ? 'again' : '');
  if (res.score != null && !clip) { const b = store.get('toneBest', {}), k = key(w); if (b[k] == null || res.score > b[k]) { b[k] = res.score; store.set('toneBest', b); const s = $('tnList').children[idx]; if (s) s.lastChild.textContent = (res.score >= 70 ? '✅ ' : '') + res.score; } }
  draw(); if (window.MigaUsage) MigaUsage.action('speak');
  const sysName = sys && w.tone ? sys.s[sys.want].name : '', out = { text: w.text, reading: w.reading || '', language: L().name || lang, expected_tone: sysName, sounded_like: clip ? '' : res.heard || '', correct: res.right, score: res.score, said_line: res.points, expected_line: res.target, height_known: !!res.known, length_ms: con.ms, hint: res.tip };
  if ($('tnWhisper').checked) { $('tnHeard').textContent = 'Checking the word…'; const word = await whisper(r); out.word_heard = word || ''; $('tnHeard').textContent = word === null ? 'The speech recognition could not be loaded. Check your connection and tick the box to try again.' : word ? 'Speech recognition heard: “' + out.word_heard + '”' : 'Speech recognition did not recognise a word.'; }
  log.push(out); if (log.length > 50) log.shift(); $('tnCopy').disabled = false; send(out);
}

/* ================================================================ optional: which word was it? (Whisper, on this device) */
const WL = { th: 'thai', zh: 'chinese', yue: 'chinese', vi: 'vietnamese', yo: 'yoruba', sv: 'swedish', no: 'norwegian', ja: 'japanese', en: 'english', es: 'spanish', fr: 'french', de: 'german', it: 'italian', pt: 'portuguese', nl: 'dutch', pl: 'polish', ru: 'russian', ar: 'arabic', hi: 'hindi', ko: 'korean', id: 'indonesian' };
let asr = null;
async function whisper(r) {
  const code = ai && ai.words ? ai.lang : lang, name = WL[code]; if (!name) return '';
  try {
    asr = asr || import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js').then(m => m.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8' }));
    const p = await asr, k = r.sr / 16000, x = new Float32Array(Math.floor(r.x.length / k)); for (let i = 0; i < x.length; i++) { const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)); let s = 0; for (let j = a; j < b; j++) s += r.x[j]; x[i] = s / (b - a); }
    return String((await p(x, { language: name, task: 'transcribe' })).text || '').trim().slice(0, 80);
  } catch (e) { asr = null; $('tnWhisper').checked = false; return null; }
}

/* ================================================================ a native speaker's recording: any word, any language */
$('tnFile').onchange = async () => {
  const f = $('tnFile').files[0]; $('tnFile').value = ''; if (!f) return;
  try {
    const buffer = await audio().decodeAudioData(await f.arrayBuffer()); if (buffer.duration > 12) { $('tnFileInfo').textContent = 'Please use one word or one short sentence (up to 12 seconds).'; return; }
    const con = E.contour(E.track(buffer.getChannelData(0), buffer.sampleRate), true); if (!con) { $('tnFileInfo').textContent = 'No clear voice was found in this recording.'; return; }
    clip = Object.assign(con, { buffer }); last = null; $('tnResult').hidden = true; $('tnHum').disabled = true; $('tnVoiceCard').hidden = true;
    $('tnWord').textContent = f.name.replace(/\.[^.]+$/, '').slice(0, 60); $('tnMean').textContent = 'Your recording'; $('tnHow').textContent = 'The yellow line is the speaker in the recording. Copy it.'; $('tnNote').hidden = true;
    $('tnFileInfo').textContent = 'Loaded. Pick a word from the list to go back.'; listenState(); draw(); cv.scrollIntoView({ block: 'center' });
  } catch (e) { $('tnFileInfo').textContent = 'This file could not be opened. Use MP3, M4A, WAV or OGG.'; }
};

/* ================================================================ the visitor's own AI */
const api = (path, o) => fetch(WORKER() + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o));
let timer = null, idle = 0;
function langName(code) { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code; } catch (e) { return code; } }
$('tnOwnList').onclick = () => { if (ai) ai.words = null; show(0); };
function status(t) { $('tnAiState').textContent = t; }
function panel() {
  const on = !!ai; $('tnAiGo').hidden = on; $('tnAiOn').hidden = !on; $('tnConsent').hidden = true; if (!on) return;
  $('tnAiSay').textContent = 'Connect to my MigaBuilder practice, code ' + ai.code + '.'; status(ai.seen ? '🟢 Your AI is connected.' : '⏳ Waiting for your AI…');
}
function joinSession(code) { ai = { code, step: -1, words: null, seen: false }; try { sessionStorage.setItem('toneAi', code); } catch (e) { /* storage blocked */ } panel(); idle = 0; poll(); }
function leave(text) { clearTimeout(timer); ai = null; try { sessionStorage.removeItem('toneAi'); } catch (e) { /* storage blocked */ } $('tnAiMsg').hidden = true; panel(); show(0); $('tnAiErr').textContent = text || ''; }
$('tnAiGo').onclick = async () => {
  $('tnAiGo').disabled = true; $('tnAiErr').textContent = '';
  try { const r = await api('/s', { method: 'POST', body: JSON.stringify({ language: lang }) }); if (!r.ok) throw 0; joinSession((await r.json()).code); } catch (e) { $('tnAiErr').textContent = 'The connection service did not answer. Use “Copy my results” instead, or try again later.'; } finally { $('tnAiGo').disabled = false; }
};
$('tnAiOff').onclick = async () => { const c = ai.code; try { const r = await api('/s/' + c, { method: 'DELETE' }); leave(r.ok || r.status === 404 ? 'Disconnected. The results were deleted.' : 'Disconnected. The results are deleted within two hours.'); } catch (e) { leave('Disconnected. The results are deleted within two hours.'); } };
async function poll() {
  clearTimeout(timer); if (!ai) return; const me = ai;
  if (!document.hidden) try {
    const r = await api('/s/' + me.code + '?after=' + me.step); if (ai !== me) return;
    if (r.status === 404) { leave('This practice session has ended. Ask your AI for a new link, or connect again.'); return; }
    if (r.ok) {
      const d = await r.json(); if (ai !== me) return; idle++;
      if ((d.ai || d.step > 0) && !me.seen) { me.seen = true; panel(); }
      if (d.step > me.step) {
        idle = 0; me.step = d.step; $('tnAiMsg').textContent = d.message ? '🤖 ' + d.message : ''; $('tnAiMsg').hidden = !d.message;
        if (d.words) { me.lang = d.language; me.def = Object.assign({ name: langName(d.language), speech: d.language, kind: 'word', tones: {} }, DATA[d.language]); me.words = d.words; show(0); }
        else if (!me.words && DATA[d.language] && d.language !== lang) { lang = d.language; $('tnLang').value = lang; fillSets(); show(0); }
      }
    }
  } catch (e) { /* offline for a moment: try again */ }
  timer = setTimeout(poll, idle > 60 ? 12000 : 4000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ai) poll(); });
async function send(out) { if (!ai) return; idle = 0; try { const r = await api('/s/' + ai.code, { method: 'POST', body: JSON.stringify(out) }); if (!r.ok && ai) status('⚠️ The last result was not sent.'); else panel(); } catch (e) { if (ai) status('⚠️ The last result was not sent. Check your internet.'); } }
const copy = async (t, b) => { const old = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = '✓ Copied'; } catch (e) { b.textContent = 'Could not copy'; } setTimeout(() => { b.textContent = old; }, 1600); };
$('tnAiCopy').onclick = () => copy($('tnAiSay').textContent, $('tnAiCopy')); $('tnUrlCopy').onclick = () => copy($('tnUrl').textContent, $('tnUrlCopy')); $('tnUrl').textContent = WORKER() + '/mcp';
$('tnCopy').onclick = () => copy('Coach me on my pronunciation. I practised on MigaBuilder; these are pitch measurements, not sound. Lines run over time on a scale where 1 is the bottom of my voice, 3 my normal pitch and 5 the top.\n\n' + log.map(r => '- ' + r.language + ': ' + r.text + (r.reading ? ' (' + r.reading + ')' : '') + (r.expected_tone ? ', expected ' + r.expected_tone : '') + (r.expected_line ? ', should be ' + r.expected_line.join(' → ') : '') + ', I said ' + r.said_line.join(' → ') + (r.sounded_like ? ', sounded like ' + r.sounded_like : '') + (r.score != null ? ', score ' + r.score : '')).join('\n'), $('tnCopy'));
/* A link from the AI: ask before anything is sent. */
function fromLink() {
  const m = /practice=([a-z2-7]{12})/.exec(location.hash); let code = m && m[1]; const keep = v => { try { if (v) sessionStorage.setItem('toneAsk', v); else sessionStorage.removeItem('toneAsk'); } catch (e) { /* storage blocked */ } };
  if (m) { history.replaceState(null, '', location.pathname + location.search); keep(code); } else try { code = sessionStorage.getItem('toneAsk'); } catch (e) { /* storage blocked */ }
  if (code && /^[a-z2-7]{12}$/.test(code)) { SpeakForge.setTab('tone'); clearTimeout(timer); ai = null; $('tnConsent').hidden = false; $('tnAiGo').hidden = true; $('tnAiOn').hidden = true; $('tnYes').onclick = () => { keep(''); joinSession(code); }; $('tnNo2').onclick = () => { keep(''); panel(); }; $('tnConsent').scrollIntoView({ block: 'center' }); return; }
  code = ''; try { code = sessionStorage.getItem('toneAi'); } catch (e) { /* storage blocked */ } if (code && /^[a-z2-7]{12}$/.test(code) && !ai) joinSession(code);
}
window.addEventListener('hashchange', () => { if (location.hash === '#tones') SpeakForge.setTab('tone'); else fromLink(); });

/* ================================================================ start */
$('tnLang').replaceChildren(...Object.keys(DATA).map(k => new Option(DATA[k].name, k))); $('tnLang').value = lang;
$('tnLang').onchange = () => { lang = $('tnLang').value; store.set('toneLang', lang); if (ai) ai.words = null; fillSets(); show(0); };
$('tnSet').onchange = () => { setName = $('tnSet').value; if (ai) ai.words = null; show(0); };
$('tnPrev').onclick = () => show(idx - 1); $('tnNext').onclick = () => show(idx + 1);
fillSets(); show(0);
window.ToneTrainer = { show: () => { draw(); listenState(); } };
if (location.hash === '#tones') SpeakForge.setTab('tone'); fromLink();
})();
