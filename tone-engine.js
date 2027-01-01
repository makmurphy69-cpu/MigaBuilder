/* Pitch and tone engine for Speak Forge's "Tones & melody" tab.
 * Plain functions, no page access, so it also runs in Node for tests.
 *
 *   ToneEngine.track(samples, sampleRate)   → frames every 10 ms: {t, f (Hz or 0), e (loudness)}
 *   ToneEngine.contour(frames, whole)       → {st: 24 semitone values, ms, hz} of the voiced part, or null
 *   ToneEngine.judge(contour, system, want, refHz, opts) → which tone it was, a score and advice
 *
 * Pitch is found with the McLeod method (as in Sing Forge). Tones are written in the
 * usual 1–5 scale: 1 is the bottom of the speaker's voice, 3 their normal pitch, 5 the top. */
(function (root) {
'use strict';
const N = 24, STEP = 2.3;                       // points in a contour; semitones per step of the 1–5 scale
const st = (f, ref) => 12 * Math.log2(f / ref);
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/* Average neighbouring samples down to about 12 kHz: plenty for a voice's pitch and four times faster. */
function shrink(x, sr) {
  const k = Math.max(1, Math.floor(sr / 12000)); if (k === 1) return { x, sr };
  const out = new Float32Array(Math.floor(x.length / k));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; out[i] = s / k; }
  return { x: out, sr: sr / k };
}
/* Pitch of one window (McLeod). Returns {f, clear}. */
function pitchAt(x, from, W, sr) {
  const lo = Math.floor(sr / 600), hi = Math.min(Math.floor(sr / 60), W - 40), ns = new Float32Array(hi + 2);
  let m = 0; for (let i = 0; i < W; i++) m += x[from + i]; m /= W;
  const d = new Float32Array(W), cum = new Float64Array(W + 1);
  for (let i = 0; i < W; i++) { d[i] = x[from + i] - m; cum[i + 1] = cum[i] + d[i] * d[i]; }
  const e = Math.sqrt(cum[W] / W); if (e < 1e-5) return { f: 0, clear: 0, e };
  for (let tau = 0; tau <= hi + 1; tau++) { let a = 0; const L = W - tau; for (let j = 0; j < L; j++) a += d[j] * d[j + tau]; const q = cum[L] + cum[W] - cum[tau]; ns[tau] = q > 0 ? 2 * a / q : 0; }
  const peaks = []; let t = 1; while (t <= hi && ns[t] > 0) t++;
  while (t <= hi) { while (t <= hi && ns[t] <= 0) t++; let b = -1, bi = -1; while (t <= hi && ns[t] > 0) { if (ns[t] > b) { b = ns[t]; bi = t; } t++; } if (bi >= lo && bi < hi) peaks.push(bi); }
  if (!peaks.length) return { f: 0, clear: 0, e };
  const top = Math.max(...peaks.map(p => ns[p])), p = peaks.find(q => ns[q] >= top * 0.87);
  const a = ns[p - 1], b = ns[p], c = ns[p + 1], den = a - 2 * b + c, sh = den ? Math.max(-1, Math.min(1, 0.5 * (a - c) / den)) : 0;
  return { f: sr / (p + sh), clear: top, e };
}
function track(samples, rate) {
  const { x, sr } = shrink(samples, rate), W = Math.round(sr * 0.042), hop = Math.round(sr * 0.01), fr = [];
  for (let i = 0; i + W <= x.length; i += hop) { const r = pitchAt(x, i, W, sr); fr.push({ t: (i + W / 2) / sr, f: r.clear >= 0.62 ? r.f : 0, e: r.e }); }
  const peak = Math.max(1e-6, ...fr.map(r => r.e)), floor = Math.max(0.0015, peak * 0.07);
  fr.forEach(r => { if (r.e < floor) r.f = 0; });
  // Octave slips: bring values that are about an octave from the middle of the voice back, if that fits better.
  const mid = median(fr.filter(r => r.f).map(r => r.f));
  if (mid) fr.forEach((r, i) => {
    if (!r.f) return;
    const near = fr.slice(Math.max(0, i - 6), i + 7).filter(q => q.f && q !== r).map(q => q.f), m = near.length ? median(near) : mid;
    for (const k of [0.5, 2]) if (Math.abs(st(r.f * k, m)) + 3 < Math.abs(st(r.f, m))) { r.f *= k; break; }
  });
  // Median smoothing, and no lonely specks.
  const raw = fr.map(r => r.f);
  fr.forEach((r, i) => { if (!r.f) return; const w = raw.slice(Math.max(0, i - 2), i + 3).filter(Boolean); if (w.length < 3) r.f = 0; else r.f = median(w); });
  return fr;
}
/* The voiced part as N evenly spaced semitone values (relative to 100 Hz).
 * whole = false: one syllable, so only the main voiced stretch counts. true: a whole word or sentence. */
function contour(frames, whole) {
  const runs = []; let cur = null;
  frames.forEach((r, i) => { if (r.f) { if (cur && i - cur.b <= (whole ? 40 : 9)) { cur.b = i; cur.f.push(r); } else runs.push(cur = { a: i, b: i, f: [r] }); } });
  if (!runs.length) return null;
  const weight = r => r.f.reduce((s, q) => s + q.e, 0);
  let fs = runs.sort((p, q) => weight(q) - weight(p))[0].f;
  // The breath at the end and the first consonant say little about the tone.
  const peak = Math.max(...fs.map(r => r.e)); let a = 0, b = fs.length - 1;
  while (a < b && fs[a].e < peak * 0.16) a++; while (b > a && fs[b].e < peak * 0.13) b--;
  fs = fs.slice(a, b + 1); if (fs.length < 8) return null;
  const cut = Math.floor(fs.length * (whole ? 0.03 : 0.1)), use = fs.slice(cut, fs.length - Math.floor(fs.length * 0.04));
  const s = use.map(r => st(r.f, 100)), out = [];
  for (let i = 0; i < N; i++) { const p = i / (N - 1) * (s.length - 1), k = Math.floor(p), h = p - k; out.push(s[k] * (1 - h) + s[Math.min(s.length - 1, k + 1)] * h); }
  return { st: out, ms: Math.round((fs[fs.length - 1].t - fs[0].t) * 1000) + 10, hz: 100 * Math.pow(2, median(s) / 12), from: fs[0].t, to: fs[fs.length - 1].t };
}
/* A tone shape given as a few points on the 1–5 scale, drawn as N semitone values around the normal pitch. */
function shape(points, shift) {
  const out = [];
  for (let i = 0; i < N; i++) { const q = Math.max(0, Math.min(1, i / (N - 1) + (shift || 0))) * (points.length - 1), k = Math.floor(q), h = q - k; out.push(((points[k] * (1 - h) + points[Math.min(points.length - 1, k + 1)] * h) - 3) * STEP); }
  return out;
}
/* How far a contour is from one shape. People use a smaller or larger range and are a little early or late, so the best fit counts. */
function distance(c, points, levelWeight) {
  const cm = mean(c); let best = { d: Infinity };
  for (const shift of [-0.12, -0.06, 0, 0.06, 0.12]) {
    const T = shape(points, shift), tm = mean(T);
    for (const k of [0.55, 0.7, 0.85, 1, 1.15, 1.3, 1.5]) {
      let s = 0; for (let i = 0; i < N; i++) { const e = (c[i] - cm) - k * (T[i] - tm); s += e * e; }
      const d = Math.sqrt(s / N) + Math.abs(Math.log(k)) * 0.9 + Math.abs(shift) * 3 + levelWeight * Math.abs(cm - tm);
      if (d < best.d) best = { d, k, shift };
    }
  }
  return best;
}
/* Numbers on the 1–5 scale, for people and for an AI to read. */
const scale = v => Math.round(Math.max(0, Math.min(6, v / STEP + 3)) * 10) / 10;
function five(c) { return [0, 0.25, 0.5, 0.75, 1].map(p => scale(mean(c.slice(Math.max(0, Math.round(p * (N - 1)) - 1), Math.round(p * (N - 1)) + 2)))); }

/* system: {id: {shape: [1–5 points], also: [other usual shapes], twin: id}}, want: an id. refHz: the speaker's normal pitch (0 = unknown, so height is not judged). */
function judge(con, system, want, refHz, opts) {
  const o = opts || {}, known = refHz > 0;
  const ref = known ? st(refHz, 100) : mean(con.st), c = con.st.map(v => v - ref), cc = known ? c : c.map(v => v + mean(shape(system[want].shape)));
  const w = known ? (o.level == null ? 0.45 : o.level) : 0;
  const all = Object.keys(system).map(id => ({ id, d: Math.min(...[system[id].shape].concat(system[id].also || []).map(s => distance(c, s, w).d)) })).sort((a, b) => a.d - b.d);
  const mine = all.find(r => r.id === want), best = all[0], LIMIT = all.length > 1 ? 5 : 3.5;   // with nothing to compare with, only the distance can say no
  // A twin differs by voice quality, not by pitch: the pitch can be right, but this cannot tell the two apart.
  const twin = system[want].twin, rival = all.find(r => r.id !== want && r.id !== twin), t = twin && all.find(r => r.id === twin), sure = mine.d <= best.d + 0.01;
  const asTwin = !!t && mine.d < LIMIT && Math.min(mine.d, t.d) <= (rival ? rival.d : Infinity) && mine.d <= t.d + 2, right = mine.d < LIMIT && (sure || asTwin), close = !right && mine.d < LIMIT && mine.d <= best.d + 0.35;
  let score = 100 * Math.exp(-Math.pow(mine.d / 3.4, 2));
  score = right ? Math.max(70, score) : close ? Math.min(69, Math.max(50, score)) : Math.min(45, score);
  return { want, heard: best.d >= LIMIT ? null : right ? want : best.id, twin: asTwin ? twin : null, right, close, score: Math.round(score), ranking: all.map(r => ({ id: r.id, d: Math.round(r.d * 100) / 100 })), line: cc, points: five(cc), target: five(shape(system[want].shape)), ms: con.ms, heightKnown: known, tip: right ? '' : tip(cc, shape(system[want].shape), known) };
}
/* People say single words higher or lower than they count. heights: {tone id: [Hz their normal pitch would be if that
 * word was at the right height, newest last]}. With three different tones said, the middle one corrects the first
 * measurement; one tone alone never does, or saying it too low again and again would become "right". */
function implied(con, T) { return 100 * Math.pow(2, (mean(con.st) - mean(shape(T.shape))) / 12); }
function settle(refHz, heights) {
  const each = Object.values(heights || {}).filter(a => a.length).map(a => mean(a.slice(-3).map(f => st(f, 100)))); if (!(refHz > 0) || each.length < 3) return refHz;
  const s = each.sort((a, b) => a - b), m = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2, off = m - st(refHz, 100);
  return refHz * Math.pow(2, Math.max(-5, Math.min(5, off)) / 12);
}
/* Is this one voice saying one word? Another voice in the room, a call or an octave slip gives leaps that no voice makes.
 * Returns '' (fine), 'mixed' (leaps) or 'far' (the right movement, but so far from the normal pitch that the measurement must be off). */
function doubt(con, refHz, T, whole) {
  const c = con.st, s = c.slice().sort((a, b) => a - b); let leap = 0; for (let i = 1; i < N; i++) leap = Math.max(leap, Math.abs(c[i] - c[i - 1]));
  if (leap > (whole ? 9 : 4.5) || s[N - 2] - s[1] > (whole ? 20 : 13)) return 'mixed';
  if (!(refHz > 0)) return '';
  const off = mean(c) - st(refHz, 100); if (Math.abs(off) > 11) return 'far';
  return T && Math.abs(off - mean(shape(T.shape))) > 6 && distance(c, T.shape, 0).d < 1.3 ? 'far' : '';
}
/* May this word correct the normal pitch? Only if the voice moved as the tone should. */
function teaches(con, refHz, T) { return !doubt(con, refHz, null) && distance(con.st, T.shape, 0).d < 2.2 && Math.abs(st(implied(con, T), refHz)) < 8; }
/* The middle of the voice from the counting, or 0 when more than one voice was heard. */
function normal(fs) { const s = fs.slice().sort((a, b) => a - b), q = p => s[Math.floor(p * (s.length - 1))]; return st(q(0.85), q(0.15)) > 11 ? 0 : median(s); }
/* One short hint: the biggest difference between what was said and the shape. Returned as a key, so the page can word it. */
function tip(c, T, known) {
  const q = a => [mean(a.slice(0, 5)), mean(a.slice(10, 14)), mean(a.slice(-5))], [s, m, e] = q(c), [S, M, F] = q(T), list = [];
  const move = e - s, want = F - S, dip = m - (s + e) / 2, wantDip = M - (S + F) / 2;
  if (want < -3 && move > want + 2.5) list.push(['fall-more', move - want]);
  if (want > 3 && move < want - 2.5) list.push(['rise-more', want - move]);
  if (Math.abs(want) < 1.5 && Math.abs(move) > 2.5) list.push([move > 0 ? 'no-rise' : 'no-fall', Math.abs(move)]);
  if (wantDip < -2 && dip > wantDip + 2) list.push(['dip-more', dip - wantDip]);
  if (wantDip > 2 && dip < wantDip - 2) list.push(['peak-more', wantDip - dip]);
  if (known) { if (S - s > 2.5) list.push(['start-higher', S - s]); if (s - S > 2.5) list.push(['start-lower', s - S]); const h = mean(c) - mean(T); if (Math.abs(h) > 1.6) list.push([h > 0 ? 'too-high' : 'too-low', Math.abs(h)]); }
  return list.length ? list.sort((a, b) => b[1] - a[1])[0][0] : 'copy-line';
}
/* The pitch right now (Hz or 0), for the line that moves while you speak. */
function instant(samples, rate) { const q = shrink(samples, rate), W = Math.min(q.x.length, Math.round(q.sr * 0.042)), r = pitchAt(q.x, q.x.length - W, W, q.sr); return r.clear >= 0.7 && r.e > 0.004 ? r.f : 0; }
/* Compare with a recording instead of a fixed shape: 0–100. */
function compare(a, b) {
  const x = a.map(v => v - mean(a)), y = b.map(v => v - mean(b)); let best = Infinity;
  for (const k of [0.7, 0.85, 1, 1.15, 1.3]) for (const sh of [-2, -1, 0, 1, 2]) { let s = 0, n = 0; for (let i = 0; i < N; i++) { const j = i + sh; if (j < 0 || j >= N) continue; s += Math.pow(x[i] - k * y[j], 2); n++; } best = Math.min(best, Math.sqrt(s / n) + Math.abs(Math.log(k)) * 0.8 + Math.abs(sh) * 0.1); }
  return Math.round(100 * Math.exp(-Math.pow(best / 3.2, 2)));
}
const api = { N, STEP, track, instant, contour, shape, judge, implied, settle, doubt, teaches, normal, compare, five, median, mean, st };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ToneEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
