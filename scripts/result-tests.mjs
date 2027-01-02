#!/usr/bin/env node
/* Checks that the main tools actually produce the right result, not just that
 * their pages load (that is scripts/smoke-test.mjs). Each test drives a tool in
 * a real browser with a small file from scripts/fixtures/, waits for the
 * download, and checks the downloaded file (type, size, content).
 *
 *   node scripts/result-tests.mjs                 # every test
 *   node scripts/result-tests.mjs media-convert   # only tests whose name contains the words
 *
 * AI tools are tested with canned AI answers, so no AI credit is used.
 * The tests need the internet for CDN libraries (FFmpeg, Tesseract, pdf-lib…).
 * Runs in CI on every pull request (workflow result-tests.yml).
 *
 * Env: SHARD=1/4 (run only the first of four equal parts, to run them side by side),
 *      CHROMIUM=/path/to/chrome, BROWSER_PROXY=http://host:port, IGNORE_CERTS=1
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'scripts', 'fixtures');

async function loadPlaywright() {
  try { return await import('playwright'); } catch (e) { /* fall back to a global install */ }
  const g = execFileSync('npm', ['root', '-g']).toString().trim();
  return import(path.join(g, 'playwright', 'index.mjs'));
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf', '.txt': 'text/plain' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); rsp.end('not found'); return; }
      rsp.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

// ---------- helpers for tests ----------
const magic = (buf, ...bytes) => bytes.every((b, i) => buf[i] === b);
const ascii = (buf, at, text) => buf.slice(at, at + text.length).toString('latin1') === text;
function expect(ok, msg) { if (!ok) throw new Error(msg); }
async function downloadOf(page, action, timeout) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: timeout || 120000 }), action()]);
  const file = await dl.path();
  return { name: dl.suggestedFilename(), buf: fs.readFileSync(file) };
}
// Answer AI requests (Gemini proxy) with canned text chosen by the request.
/* A stand-in for MigaBuilder's device-link service (cloudflare-worker/link-signal.js), so two pages
   in one browser can connect through miga-link.js without the internet. */
let gameIds = 0;
const linkBox = new Map(); // shared, so two browser contexts (two "devices") can meet
async function fakeLink(ctx) {
  const box = linkBox, h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  await ctx.addInitScript(() => { window.__SIGNAL_URL_OVERRIDE = 'https://signal.test';
    // What every connection of this page did and when, printed when a test fails.
    const Real = window.RTCPeerConnection, all = [], log = window.__pcLog = []; if (!Real) return;
    const say = (pc, what) => { const t = new Date().toISOString().slice(14, 23), n = all.indexOf(pc); log.push(t + ' #' + n + ' ' + what); if (log.length > 400) log.splice(100, 1); };
    const kinds = d => [...new Set(((d.sdp || '').match(/a=candidate\S* \d \w+ \d+ \S+ \d+ typ \w+/g) || []).map(c => c.split(' ')).map(c => c[2] + ' ' + c[7] + (/\.local$/.test(c[4]) ? ' (hidden name)' : '')))].join(', ') || 'no address';
    const watch = (pc, ch) => { ch.addEventListener('open', () => say(pc, 'channel open')); ch.addEventListener('close', () => say(pc, 'channel closed')); ch.addEventListener('message', e => say(pc, 'got ' + String(e.data).slice(0, 40))); const send = ch.send; ch.send = function (d) { say(pc, 'sends ' + String(d).slice(0, 40)); return send.apply(ch, arguments); }; };
    window.RTCPeerConnection = class extends Real {
      constructor(c) { super(c); all.push(this); say(this, 'new'); for (const k of ['iceGatheringState', 'iceConnectionState', 'connectionState']) this.addEventListener(k.toLowerCase() + 'change', () => say(this, k + ' ' + this[k])); this.addEventListener('datachannel', e => { say(this, 'channel arrives ' + e.channel.readyState); watch(this, e.channel); }); }
      createDataChannel(...a) { const ch = super.createDataChannel(...a); watch(this, ch); return ch; }
      async setRemoteDescription(d) { say(this, 'is given the ' + d.type + ': ' + kinds(d)); return super.setRemoteDescription(d); }
      close() { say(this, 'is closed by the page'); return super.close(); }
    };
  });
  await ctx.route('https://signal.test/**', async r => {
    const u = new URL(r.request().url()), k = u.pathname, m = r.request().method();
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (m === 'POST' && k === '/game') { const id = 'abcdefgh' + (gameIds++).toString(6).padStart(4, '0').replace(/\d/g, d => +d + 2); /* like the real service: only a–z and 2–7 */ box.set('/game/' + id, r.request().postData()); return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ id }) }); }
    // Club boards ("ghost of the week"), like the real service: best run per name, top 10, tracks for the top 3.
    if (m === 'POST' && k === '/club') { const id = 'clubclub' + (gameIds++).toString(6).padStart(4, '0').replace(/\d/g, d => +d + 2); box.set('/club/' + id, JSON.stringify({ game: r.request().postData(), week: '2027-W01', runs: [], last: { n: 'Old Champ', s: 99, week: '2026-W52' }, past: [{ n: 'Old Champ', s: 99, week: '2026-W52' }, { n: 'Mia', s: 140, week: '2026-W51' }, { n: 'Leo', s: 80, week: '2026-W50' }] })); return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ id }) }); }
    if (m === 'POST' && /^\/club\/\w+\/run$/.test(k)) { const key = k.replace(/\/run$/, ''), c = JSON.parse(box.get(key)), run = JSON.parse(r.request().postData()), old = c.runs.find(x => x.n === run.n);
      if (!old || run.s > old.s) { c.runs = c.runs.filter(x => x.n !== run.n); c.runs.push(run); } c.runs.sort((a, b) => b.s - a.s); c.runs = c.runs.slice(0, 10); c.runs.forEach((x, i) => { if (i >= 3) x.t = null; }); box.set(key, JSON.stringify(c));
      return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ rank: c.runs.findIndex(x => x.n === run.n) + 1, runs: c.runs.map(x => ({ n: x.n, s: x.s })) }) }); }
    if (m === 'PUT') { box.set(k, r.request().postData()); return r.fulfill({ status: 200, headers: h, body: '{}' }); }
    if (m === 'DELETE') { box.delete(k); return r.fulfill({ status: 200, headers: h, body: '{}' }); }
    if (!box.has(k) && u.searchParams.get('wait')) await new Promise(res => setTimeout(res, 400));
    return box.has(k) ? r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: box.get(k) }) : r.fulfill({ status: 404, headers: h, body: '{}' });
  });
}

// The connections of every open page that links with another device, side by side by time. Seats that nobody took are left out.
async function tellConnections() {
  const all = []; let n = 0;
  for (const c of browser.contexts()) for (const p of c.pages()) {
    const l = await p.evaluate(() => window.__pcLog || []).catch(() => []), used = new Set(l.filter(x => /is given/.test(x)).map(x => x.split(' ')[1])); if (!l.length) continue;
    n++; all.push(...l.filter(x => used.has(x.split(' ')[1])).map(x => x.slice(0, 9) + ' page ' + n + x.slice(9)));
  }
  if (all.length) console.log('    connections:\n      ' + all.sort().slice(-120).join('\n      '));
}

async function fakeAi(ctx, answer) {
  await ctx.route(/migabuilder-gemini/, async route => {
    const body = JSON.parse(route.request().postData() || '{}');
    const text = answer(body);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: inTwo(text) } }] }) });
  });
}
// Google sometimes sends one answer in several parts; a tool that reads only the first loses the rest.
function inTwo(text) { const t = String(text), h = t.length >> 1; return h ? [{ text: t.slice(0, h) }, { text: t.slice(h) }] : [{ text: t }]; }

// Letter Forge: what the page sent to the AI, and a canned explanation that uses the labels.
const letterSent = [];
const LETTER_ANSWER = { type: 'Council Tax final notice', from: 'Riverside Borough Council, Council Tax Department', summary: '[NAME 1], you missed two Council Tax payments of £142.00. You now owe £284.00 on account [REF 1].', urgency: 'now', urgency_reason: 'You have 7 days, until 27 October 2026.', deadlines: [{ date: '2026-10-27', what: 'Pay £284.00 for account [REF 1] to keep paying in instalments' }], money: [{ amount: '£284.00', what: 'Overdue now' }, { amount: '£1,136.00', what: 'The whole year if you do not pay the £284.00 in time' }], actions: ['Pay £284.00 by 27 October 2026, quoting [REF 1].', 'If you cannot pay, call them and ask about a payment plan and Council Tax Reduction.'], if_ignored: 'They will ask a court for a liability order and up to £95.00 in costs can be added.', terms: [{ term: 'liability order', meaning: 'A court decision that you owe the money, so the council can collect it.' }], scam: { risk: 'low', signs: [], check: 'Call the number on the council website.' }, questions: ['Can I pay the overdue amount over a few weeks?'], bring: ['Your Council Tax account number [REF 1]', 'Your last two bank statements'], help: 'Citizens Advice can help for free.', unclear: [] };

// Pocket Book Forge: what the page sent to the AI.
const storySent = [];

const TESTS = [];
const test = (name, file, run, opts) => TESTS.push(Object.assign({ name, file, run }, opts || {}));

// ---------- the tests ----------
// A fixture as file data: Playwright does not accept paths and made-up files in the same choice.
const fixture = (name, mimeType) => ({ name, mimeType, buffer: fs.readFileSync(path.join(FIX, name)) });

test('media-convert: compress a video to a smaller MP4', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]');
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip.mp4'));
  await page.selectOption('#ffWidth', '640');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  expect(/\.mp4$/.test(out.name), 'expected an .mp4, got ' + out.name);
  expect(ascii(out.buf, 4, 'ftyp'), 'download is not an MP4 file');
  expect(out.buf.length > 1000, 'MP4 is suspiciously small: ' + out.buf.length);
  await page.waitForFunction(() => /Finished/.test(document.querySelector('#ffProgress').textContent));
}, { timeout: 300000 });

test('media-convert: extract MP3 audio', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]');
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip.mp4'));
  await page.selectOption('#ffMode', 'mp3');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  expect(/\.mp3$/.test(out.name), 'expected an .mp3, got ' + out.name);
  expect(ascii(out.buf, 0, 'ID3') || (out.buf[0] === 0xff && (out.buf[1] & 0xe0) === 0xe0), 'download is not an MP3 file');
}, { timeout: 300000 });

test('media-convert: several files become MP3 in one ZIP, and a broken one is skipped', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]');
  await page.setInputFiles('#ffFile', [fixture('clip.mp4', 'video/mp4'), { name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.from('this is no video') }, fixture('clip.webm', 'video/webm')]);
  await page.selectOption('#ffMode', 'mp3');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  const names = await page.evaluate(async b => Object.keys((await JSZip.loadAsync(b, { base64: true })).files), out.buf.toString('base64'));
  expect(names.join() === 'clip.mp3,clip-2.mp3', 'the ZIP holds: ' + names.join());
  await page.waitForFunction(() => /2 of 3 files are ready/.test(document.querySelector('#ffProgress').textContent));
  expect(await page.locator('.ff-row.done a').count() === 2 && await page.locator('.ff-row.bad').count() === 1, 'the list does not show two downloads and one failure');
});

test('media-convert: clips of different size and sound become one film, and music keeps its title and cover', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', [path.join(FIX, 'clip.mp4'), path.join(FIX, 'clip.webm')]);
  await page.selectOption('#ffWidth', '640'); await page.check('#ffJoin'); let out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  const look = (buf, type) => page.evaluate(([d, t]) => new Promise((ok, no) => { const v = document.createElement('video'); v.onloadedmetadata = () => ok([v.videoWidth, v.videoHeight, v.duration]); v.onerror = () => no(new Error('does not play')); v.src = 'data:' + t + ';base64,' + d; }), [buf.toString('base64'), type]);
  const len = async f => (await look(fs.readFileSync(path.join(FIX, f)), f.endsWith('webm') ? 'video/webm' : 'video/mp4'))[2];
  const film = await look(out.buf, 'video/mp4'), want = await len('clip.mp4') + await len('clip.webm');
  expect(out.name === 'joined.mp4' && Math.max(film[0], film[1]) <= 640 && Math.abs(film[2] - want) < .8, 'the film is ' + film + ', expected ' + want + ' seconds');
  await page.waitForFunction(() => !document.getElementById('ffConvert').disabled); await page.setInputFiles('#ffFile', path.join(FIX, 'music-tags.m4a')); await page.selectOption('#ffMode', 'mp3');
  out = await downloadOf(page, () => page.click('#ffConvert'), 120000); const t = out.buf.toString('latin1').replace(/\0/g, '');
  expect(/TIT2/.test(t) && /Blue Song/.test(t) && /Test Band/.test(t) && /APIC/.test(t) && !/secret/.test(t), 'title, artist or cover is missing, or the comment is still there');
  await page.waitForFunction(() => !document.getElementById('ffConvert').disabled); await page.uncheck('#ffTags'); out = await downloadOf(page, () => page.click('#ffConvert'), 120000);
  expect(!/Blue Song|APIC/.test(out.buf.toString('latin1').replace(/\0/g, '')), 'the tags should be gone');
}, { timeout: 300000 });

test('media-convert: remove location data keeps the video', 'media-convert.html', async (page) => {
  expect(fs.readFileSync(path.join(FIX, 'clip.mp4')).includes('+59.3293'), 'fixture should carry a GPS tag');
  await page.click('.tab[data-mode="convert"]');
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip.mp4'));
  await page.selectOption('#ffMode', 'clean');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  expect(ascii(out.buf, 4, 'ftyp'), 'download is not an MP4 file');
  expect(!out.buf.includes('+59.3293'), 'the GPS location is still in the file');
}, { timeout: 300000 });

test('media-convert: cancel stops the job and the next one still works', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]');
  // A 30-second clip, and Cancel only once converting has begun: on a fast runner the
  // 3-second clip finished before the click landed, so the test saw "Finished".
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip-long.mp4'));
  await page.click('#ffConvert');
  await page.waitForFunction(() => /Converting/.test(document.querySelector('#ffProgress').textContent), null, { timeout: 120000 });
  await page.click('#ffProgress .mp-cancel');
  await page.waitForFunction(() => /Cancelled/.test(document.querySelector('#ffProgress').textContent));
  await page.waitForFunction(() => !document.querySelector('#ffConvert').disabled, null, { timeout: 60000 });
  await page.selectOption('#ffMode', 'mp3');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  expect(/\.mp3$/.test(out.name), 'expected an .mp3 after cancelling, got ' + out.name);
}, { timeout: 300000 });

test('media-convert: cancel while the engine downloads stops the job', 'media-convert.html', async (page, ctx) => {
  // Hold the engine download so Cancel lands while it is still coming in.
  await ctx.route(/@ffmpeg\/core/, async route => { await new Promise(r => setTimeout(r, 4000)); await route.continue(); });
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.click('.tab[data-mode="convert"]');
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip.mp4'));
  await page.click('#ffConvert');
  await page.waitForFunction(() => /Downloading the conversion engine/.test(document.querySelector('#ffProgress').textContent), null, { timeout: 60000 });
  await page.click('#ffProgress .mp-cancel');
  await page.waitForFunction(() => !document.querySelector('#ffConvert').disabled, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  expect(/Cancelled/.test(await page.textContent('#ffProgress')), 'the panel no longer says Cancelled: ' + (await page.textContent('#ffProgress')).slice(0, 120));
  expect(downloads === 0, 'the cancelled job still made a file');
  await page.selectOption('#ffMode', 'mp3');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  expect(/\.mp3$/.test(out.name), 'expected an .mp3 after cancelling, got ' + out.name);
}, { timeout: 300000 });

test('media-convert: transcribe a spoken file into SRT and VTT subtitles', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="filetx"]');
  await page.setInputFiles('#txFile', path.join(FIX, 'speech.mp3'));
  await page.selectOption('#txModel', 'onnx-community/whisper-tiny');
  await page.selectOption('#txLang', 'en');
  await page.click('#txStart');
  await page.waitForFunction(() => !document.querySelector('#txSrt').disabled, null, { timeout: 280000 });
  const srt = (await downloadOf(page, () => page.click('#txSrt'))).buf.toString('utf8');
  expect(/^1\n00:00:0\d,\d{3} --> 00:00:\d\d,\d{3}\n/.test(srt), 'not an SRT file: ' + srt.slice(0, 80));
  expect(/weather|welcome|recording/i.test(srt), 'the spoken words are missing: ' + srt.slice(0, 200));
  const vtt = (await downloadOf(page, () => page.click('#txVtt'))).buf.toString('utf8');
  expect(/^WEBVTT\n\n00:00:0\d\.\d{3} --> /.test(vtt), 'not a VTT file: ' + vtt.slice(0, 80));
}, { timeout: 300000 });

test('media-convert: several recordings are written out and come back in one ZIP', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="filetx"]'); const buffer = fs.readFileSync(path.join(FIX, 'speech.mp3'));
  await page.setInputFiles('#txFile', [{ name: 'lesson.mp3', mimeType: 'audio/mpeg', buffer }, { name: 'broken.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('nothing') }, { name: 'lesson.mp3', mimeType: 'audio/mpeg', buffer }]);
  await page.selectOption('#txModel', 'onnx-community/whisper-tiny'); await page.selectOption('#txLang', 'en');
  const out = await downloadOf(page, () => page.click('#txStart'), 280000);
  const files = await page.evaluate(async d => { const z = await JSZip.loadAsync(d, { base64: true }), r = {}; for (const k of Object.keys(z.files)) r[k] = await z.file(k).async('string'); return r; }, out.buf.toString('base64'));
  expect(Object.keys(files).sort().join() === 'lesson-2.srt,lesson-2.txt,lesson-2.vtt,lesson.srt,lesson.txt,lesson.vtt', 'the ZIP holds ' + Object.keys(files));
  expect(/weather|welcome|recording/i.test(files['lesson-2.txt']) && /^1\n00:00:0/.test(files['lesson-2.srt']), 'the second transcript is wrong');
  const text = await page.inputValue('#txText'); expect((text.match(/— lesson\.mp3 —/g) || []).length === 2 && /broken\.mp3 —\n⚠/.test(text), 'the box does not show every file: ' + text.slice(0, 200));
}, { timeout: 300000 });

test('media-convert: cancel a transcription and start again', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="filetx"]');
  await page.setInputFiles('#txFile', path.join(FIX, 'speech.mp3'));
  await page.selectOption('#txModel', 'onnx-community/whisper-tiny');
  await page.click('#txStart');
  await page.waitForFunction(() => /Starting|Downloading|Listening/.test(document.querySelector('#txProgress').textContent), null, { timeout: 60000 });
  await page.click('#txProgress .mp-cancel');
  await page.waitForFunction(() => !document.querySelector('#txStart').disabled, null, { timeout: 30000 });
  expect(/Cancelled/.test(await page.textContent('#txProgress')), 'the panel does not say Cancelled');
  await page.click('#txStart');
  await page.waitForFunction(() => !document.querySelector('#txTxt').disabled, null, { timeout: 280000 });
  expect(/weather|welcome|recording/i.test(await page.inputValue('#txText')), 'no transcript after starting again');
}, { timeout: 300000 });

test('ocr-forge: read two images with one engine and join a searchable PDF', 'ocr-forge.html', async (page) => {
  let workers = 0;
  page.on('worker', () => workers++);
  await page.setInputFiles('#image', [path.join(FIX, 'text-1.png'), path.join(FIX, 'text-2.png')]);
  await page.selectOption('#language', 'eng');
  await page.click('#extract');
  await page.waitForFunction(() => /Text extracted/.test(document.querySelector('#ocrProgress').textContent), null, { timeout: 240000 });
  const text = (await page.inputValue('#output')).toUpperCase();
  expect(/SUNRISE BAKERY/.test(text), 'first image not read: ' + text.slice(0, 120));
  expect(/INVOICE NUMBER 2041/.test(text), 'second image not read: ' + text.slice(0, 200));
  expect(workers <= 1, 'expected one reused OCR worker, saw ' + workers);
  const pdf = await downloadOf(page, () => page.click('#pdf'));
  expect(ascii(pdf.buf, 0, '%PDF'), 'searchable PDF is not a PDF');
  const pages = await page.evaluate(async b64 => (await PDFLib.PDFDocument.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)))).getPageCount(), pdf.buf.toString('base64'));
  expect(pages === 2, 'searchable PDF should have 2 pages, has ' + pages);
}, { timeout: 300000 });

test('image-studio: AI sharpen 2× runs the on-device model over every tile and downloads a twice-as-big PNG', 'image-studio.html', async (page) => {
  await page.setInputFiles('#images', path.join(FIX, 'small-photo.png'));
  await page.click('.tab[data-mode="upscale"]');
  await page.selectOption('#upMethod', 'ai2');
  await page.click('#makeUpscale');
  await page.waitForFunction(() => /Sharpened to|went wrong|could not|memory/i.test(document.querySelector('#upProgress').textContent), null, { timeout: 240000 });
  const msg = await page.textContent('#upProgress');
  expect(/Sharpened to 320 × 240/.test(msg), 'upscale did not finish: ' + msg.trim().slice(0, 200));
  const png = await downloadOf(page, () => page.click('#download'));
  expect(magic(png.buf, 0x89, 0x50, 0x4e, 0x47), 'download is not a PNG');
  // The model really ran: its result differs from a plain browser enlargement, but still looks like the same picture.
  const diff = await page.evaluate(async b64 => {
    const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
    const ai = await load('data:image/png;base64,' + b64), src = await load('scripts/fixtures/small-photo.png');
    const draw = (img, smooth) => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 320, 240); return g.getImageData(0, 0, 320, 240).data; };
    const a = draw(ai), b = draw(src); let sum = 0, same = 0;
    for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); sum += d; if (d === 0) same++; }
    return { w: ai.width, h: ai.height, mean: sum / (a.length / 4) / 3, same: same / (a.length / 4) };
  }, png.buf.toString('base64'));
  expect(diff.w === 320 && diff.h === 240, `PNG should be 320 × 240, is ${diff.w} × ${diff.h}`);
  expect(diff.same < 0.9, 'result is identical to a plain enlargement, so the AI did not run');
  expect(diff.mean < 25, 'result does not look like the original picture (mean difference ' + diff.mean.toFixed(1) + ')');
}, { timeout: 300000 });

test('mind-map: a pasted list becomes a map; PNG, SVG, outline and the map file hold every idea', 'mind-map.html', async (page) => {
  await page.fill('#outlineIn', 'Bakery plan\n- Menu\n  - Sourdough\n  - Cinnamon buns\n- Shop\n  - Rent');
  await page.click('#fromOutline');
  expect(await page.locator('#nodes .node').count() === 6, 'the list should make 6 ideas');
  // Add an idea with the keyboard: select "Shop", Tab, type, Enter.
  await page.locator('#nodes .node', { hasText: 'Shop' }).click();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Opening day');
  await page.keyboard.press('Enter');
  expect(await page.locator('#nodes .node', { hasText: 'Opening day' }).count() === 1, 'the new idea was not added');
  // A sticky note placed on the board opens for typing straight away.
  await page.click('[data-tool=note]');
  const bb = await page.locator('#board').boundingBox();
  await page.mouse.click(bb.x + 90, bb.y + 60);
  await page.keyboard.type('Call the bank');
  await page.keyboard.press('Enter');
  expect(await page.locator('#nodes .node', { hasText: 'Call the bank' }).count() === 1, 'the sticky note was not added');
  const svg = (await downloadOf(page, () => page.click('#svg'))).buf.toString('utf8');
  for (const w of ['Bakery plan', 'Cinnamon buns', 'Opening day', 'Call the bank']) expect(svg.includes(w), 'SVG is missing ' + w);
  expect(/^<\?xml[\s\S]*<svg[^>]*viewBox=/.test(svg), 'SVG has no viewBox');
  const png = await downloadOf(page, () => page.click('#png'));
  expect(magic(png.buf, 0x89, 0x50, 0x4e, 0x47) && png.buf.length > 5000, 'PNG is missing or empty');
  const outline = (await downloadOf(page, () => page.click('#outlineBtn'))).buf.toString('utf8');
  expect(/^Bakery plan\n  - Menu\n    - Sourdough\n    - Cinnamon buns\n  - Shop\n    - Rent\n    - Opening day\nNote: Call the bank/.test(outline), 'outline is wrong:\n' + outline);
  const file = await downloadOf(page, () => page.click('#save'));
  const json = JSON.parse(file.buf.toString('utf8'));
  expect(json.app === 'migabuilder-mind-map' && json.board.nodes.length === 8, 'map file should hold 8 ideas');
  // Open the saved file again after starting an empty whiteboard.
  page.once('dialog', d => d.accept());
  await page.selectOption('#template', 'whiteboard');
  expect(await page.locator('#nodes .node').count() === 0, 'the whiteboard should start empty');
  const tmp = path.join(os.tmpdir(), 'mind-map-test.json');
  fs.writeFileSync(tmp, file.buf);
  await page.setInputFiles('#open', tmp);
  await page.waitForFunction(() => document.querySelectorAll('#nodes .node').length === 8);
});

test('random-forge: a locked part survives rerolls, the idea and the AI plan download, and Build it opens a playable game', 'random-forge.html', async (page, ctx, base) => {
  await fakeAi(ctx, () => 'PITCH\nA fox races through the frozen north.\n\nTHE MAIN PARTS\n- Ice lanes\n- Alien scouts\n\nWHAT MAKES IT SPECIAL\nTreasure everywhere.\n\nFIRST THREE STEPS\n1. Play it\n2. Tune it\n3. Share it');
  await page.click('#kinds button[data-k="game"]');
  const hero = await page.textContent('.slot[data-n="2"] .val');
  await page.click('.slot[data-n="2"] .lock');
  for (let i = 0; i < 6; i++) await page.click('#rerollBtn');
  expect(await page.textContent('.slot[data-n="2"] .val') === hero, 'the locked hero changed on reroll');
  const title = (await page.textContent('#title')).trim();
  const idea = (await downloadOf(page, () => page.click('#dlBtn'))).buf.toString('utf8');
  expect(idea.startsWith(title + '\n') && idea.includes('Hero: ' + hero) && /3d-game-forge\.html#g=j/.test(idea) && /random-forge\.html#r=game\./.test(idea), 'idea file is wrong:\n' + idea);
  await page.click('#planBtn');
  await page.waitForSelector('#plan:not(.hidden)');
  const plan = (await downloadOf(page, () => page.click('#planDl'))).buf.toString('utf8');
  expect(plan.startsWith(title.toUpperCase()) && plan.includes('FIRST THREE STEPS') && plan.includes('Hero: ' + hero), 'plan file is wrong:\n' + plan.slice(0, 300));
  // The share link brings back exactly this creation.
  const shared = page.url();
  const again = await ctx.newPage();
  await again.goto(shared);
  expect((await again.textContent('#title')).trim() === title, 'the share link shows a different creation');
  // Build it: 3D Game Forge opens with this game set up.
  const spec = await page.evaluate(() => window.RandomForge.gameSpec());
  await again.goto(base + '/' + await page.getAttribute('#buildBtn', 'href'));
  await again.waitForFunction(() => document.getElementById('f_title').value.length > 0);
  expect(await again.inputValue('#f_title') === spec.title && await again.inputValue('#f_env') === spec.env && await again.inputValue('#f_player') === spec.player, '3D Game Forge did not open the rolled game');
  // Picture and story ideas arrive filled in.
  await page.click('#kinds button[data-k="picture"]');
  await again.goto(base + '/' + await page.getAttribute('#buildBtn', 'href'));
  expect((await again.inputValue('#prompt')) === (await page.textContent('#pitch')).trim(), 'Picture Forge did not get the picture idea');
});

// Text of every page of a PDF, read with pdf.js inside the page (the page must load pdf.js).
async function pdfPageTexts(page, buf) {
  if (!(await page.evaluate(() => !!window.pdfjsLib))) await page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js' });
  return page.evaluate(async b64 => {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }).promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map(t => t.str).join(' '));
    return out;
  }, buf.toString('base64'));
}

const docxFiles = (page, buf) => page.evaluate(async b64 => { const zip = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(zip.files)) if (!zip.files[n].dir) o[n] = n.endsWith('.png') ? 'png' : await zip.file(n).async('string'); return o; }, buf.toString('base64'));

test('document-forge: PDF to Word keeps headings, bold, italics and paragraphs', 'document-forge.html', async (page) => {
  await page.setInputFiles('#file', path.join(FIX, 'newsletter.pdf'));
  await page.waitForFunction(() => /Ready to convert/.test(document.querySelector('#status').textContent), null, { timeout: 60000 });
  await page.selectOption('#output', 'docx');
  const out = await downloadOf(page, () => page.click('#convert'));
  expect(/\.docx$/.test(out.name), 'expected a .docx, got ' + out.name);
  expect(magic(out.buf, 0x50, 0x4b), 'download is not a ZIP-based .docx');
  const f = await docxFiles(page, out.buf);
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml']) expect(f[n], 'missing ' + n);
  const doc = f['word/document.xml'];
  const paras = doc.split('<w:p>').slice(1).map(p => ({ style: (p.match(/w:pStyle w:val="(\w+)"/) || [])[1] || '', text: [...p.matchAll(/<w:t[^>]*>([^<]*)</g)].map(m => m[1]).join('') }));
  const find = t => paras.find(p => p.text.includes(t)) || {};
  expect(find('Garden Club Newsletter').style === 'Heading1', 'the title is not Heading 1: ' + JSON.stringify(find('Garden Club')));
  expect(find('What to bring').style === 'Heading2', 'the section heading is not Heading 2');
  expect(find('Next meeting').style === 'Heading2', 'the page-2 heading is not Heading 2');
  expect(find('Welcome to the spring issue').text.includes('harvest picnic in August'), 'the wrapped paragraph was split into several paragraphs');
  expect(/<w:b\/><\/w:rPr><w:t[^>]*>[^<]*forty tomato seedlings/.test(doc), 'bold text lost');
  expect(/<w:i\/><\/w:rPr><w:t[^>]*>[^<]*twelve rows of beans/.test(doc), 'italic text lost');
  expect(find('Gloves and a trowel').text && find('A bottle of water').text && find('Gloves').text !== find('A bottle').text, 'list items should be separate paragraphs');
  expect(doc.includes('w:type="page"'), 'no page break between the two pages');
  await page.waitForFunction(() => /Garden Club Newsletter/.test(document.querySelector('#preview h1')?.textContent || ''), null, { timeout: 10000 });
});

test('document-forge: PDF to Word adds scanned pages as pictures', 'document-forge.html', async (page) => {
  await page.setInputFiles('#file', path.join(FIX, 'scan.pdf'));
  await page.waitForFunction(() => /Ready to convert/.test(document.querySelector('#status').textContent), null, { timeout: 60000 });
  await page.selectOption('#output', 'docx');
  const out = await downloadOf(page, () => page.click('#convert'));
  const f = await docxFiles(page, out.buf);
  const pics = Object.keys(f).filter(n => /^word\/media\/page\d+\.png$/.test(n));
  expect(pics.length >= 1, 'no page pictures in the Word file');
  expect((f['word/document.xml'].match(/<wp:inline/g) || []).length === pics.length, 'every page picture should be placed in the document');
  expect(pics.every(n => f['word/_rels/document.xml.rels'].includes('media/' + n.split('/').pop())), 'a page picture has no relationship');
  await page.waitForFunction(() => /scan/.test(document.querySelector('#status').textContent));
});

test('pdf-forge: reorder and remove pages with thumbnails', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#files', path.join(FIX, 'three-pages.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('#thumbs li canvas').length === 3, null, { timeout: 60000 });
  await page.click('#thumbs li:nth-child(1) button[title="Move later"]');
  await page.click('#thumbs li:nth-child(3) button[title="Remove page"]');
  expect((await page.inputValue('#pages')) === '2, 1', 'pages box should read "2, 1", got ' + await page.inputValue('#pages'));
  const out = await downloadOf(page, () => page.click('#merge'));
  expect(ascii(out.buf, 0, '%PDF'), 'download is not a PDF');
  const texts = await pdfPageTexts(page, out.buf);
  expect(texts.length === 2 && /PAGE TWO/.test(texts[0]) && /PAGE ONE/.test(texts[1]), 'wrong pages or order: ' + JSON.stringify(texts));
});

test('pdf-forge: split pages into a ZIP', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#files', path.join(FIX, 'three-pages.pdf'));
  const out = await downloadOf(page, () => page.click('#split'));
  expect(magic(out.buf, 0x50, 0x4b, 0x03, 0x04), 'download is not a ZIP');
  const names = (out.buf.toString('latin1').match(/page-\d{3}\.pdf/g) || []);
  expect(new Set(names).size === 3, 'ZIP should hold 3 page PDFs, found ' + new Set(names).size);
});

test('pdf-forge: PDF to images saves every page as a JPG in a ZIP', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#toImgFile', path.join(FIX, 'three-pages.pdf'));
  const out = await downloadOf(page, () => page.click('#toImgBtn'), 60000);
  expect(out.name === 'three-pages-pages.zip', 'expected three-pages-pages.zip, got ' + out.name);
  expect(magic(out.buf, 0x50, 0x4b, 0x03, 0x04), 'download is not a ZIP');
  const names = [...new Set(out.buf.toString('latin1').match(/three-pages-page-\d{3}\.jpg/g) || [])];
  expect(names.length === 3, 'ZIP should hold 3 page images, found ' + names.join(', '));
  await page.waitForSelector('#toImgProgress .mp-panel.mp-ok', { timeout: 10000 });
});

test('pdf-forge: PDF to images saves one chosen page as a sharp PNG', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#toImgFile', path.join(FIX, 'three-pages.pdf'));
  await page.selectOption('#toImgFormat', 'image/png');
  await page.selectOption('#toImgDpi', '300');
  await page.fill('#toImgPages', '2');
  const out = await downloadOf(page, () => page.click('#toImgBtn'), 60000);
  expect(out.name === 'three-pages-page-002.png', 'expected three-pages-page-002.png, got ' + out.name);
  expect(magic(out.buf, 0x89, 0x50, 0x4e, 0x47), 'download is not a PNG');
  const w = out.buf.readUInt32BE(16), h = out.buf.readUInt32BE(20);
  expect(w > 1000 && h > 1000, '300 DPI page should be over 1000 px each way, got ' + w + '×' + h);
});

// Opens PDF bytes with the page's pdf.js; returns the page count, or the error name (PasswordException when locked).
async function pdfOpens(page, buf, password) {
  return page.evaluate(async ([b64, password]) => {
    const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    try { return (await pdfjsLib.getDocument(password ? { data, password } : { data }).promise).numPages; } catch (e) { return e.name; }
  }, [buf.toString('base64'), password || '']);
}

test('pdf-forge: Password locks a PDF with AES-256 and unlocks it only with the right password', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#pwFile', path.join(FIX, 'three-pages.pdf'));
  await page.fill('#pwNew', 'Tr1cky pass');
  await page.fill('#pwAgain', 'Tr1cky pass');
  const locked = await downloadOf(page, () => page.click('#pwBtn'), 90000);
  expect(locked.name === 'three-pages-locked.pdf', 'expected three-pages-locked.pdf, got ' + locked.name);
  expect(ascii(locked.buf, 0, '%PDF') && locked.buf.includes('/Encrypt'), 'locked download is not an encrypted PDF');
  expect(await pdfOpens(page, locked.buf) === 'PasswordException', 'the locked PDF opened without a password');
  expect(await pdfOpens(page, locked.buf, 'Tr1cky pass') === 3, 'the locked PDF should open with its password and keep 3 pages');

  await page.check('#pwUnlock');
  await page.setInputFiles('#pwFile', { name: 'three-pages-locked.pdf', mimeType: 'application/pdf', buffer: locked.buf });
  await page.fill('#pwOld', 'wrong');
  await page.click('#pwBtn');
  await page.waitForSelector('#pwProgress .mp-panel.mp-err', { timeout: 30000 });
  expect(/not right/.test(await page.textContent('#pwProgress .mp-label')), 'a wrong password should say so, got: ' + await page.textContent('#pwProgress .mp-label'));
  await page.fill('#pwOld', 'Tr1cky pass');
  const open = await downloadOf(page, () => page.click('#pwBtn'), 60000);
  expect(open.name === 'three-pages-locked-unlocked.pdf', 'unexpected name ' + open.name);
  expect(!open.buf.includes('/Encrypt'), 'the unlocked PDF still has /Encrypt');
  expect(await pdfOpens(page, open.buf) === 3, 'the unlocked PDF should open without a password with 3 pages');

  await page.setInputFiles('#pwFile', path.join(FIX, 'three-pages.pdf'));
  await page.click('#pwBtn');
  await page.waitForFunction(() => /no password/.test(document.querySelector('#pwProgress .mp-label').textContent), null, { timeout: 30000 });
}, { timeout: 180000 });

test('heic: a picked iPhone photo (HEIC) becomes a JPEG page in PDF Forge', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#images', path.join(FIX, 'photo.heic'));
  await page.waitForFunction(() => /\.jpg$/.test((document.querySelector('#images').files[0] || {}).name || ''), null, { timeout: 60000 });
  const out = await downloadOf(page, () => page.click('#imagesPdf'));
  expect(ascii(out.buf, 0, '%PDF'), 'download is not a PDF');
  expect(out.buf.includes('/DCTDecode'), 'the PDF holds no JPEG image');
}, { timeout: 120000 });

test('heic: a dropped iPhone photo (HEIC) converts in File Forge', 'file-forge.html', async (page) => {
  const b64 = fs.readFileSync(path.join(FIX, 'photo.heic')).toString('base64');
  await page.evaluate(b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bytes], 'photo.heic', { type: 'image/heic' }));
    document.querySelector('#dropZone').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForFunction(() => !document.querySelector('#convertBtn').disabled, null, { timeout: 60000 });
  await page.uncheck('#zipOutput');
  const out = await downloadOf(page, () => page.click('#convertBtn'));
  expect(/^photo\./.test(out.name), 'expected a converted photo, got ' + out.name);
  expect(magic(out.buf, 0xff, 0xd8) || magic(out.buf, 0x89, 0x50, 0x4e, 0x47) || ascii(out.buf, 8, 'WEBP'), 'download is not a JPEG, PNG or WebP image');
}, { timeout: 120000 });

// Fires the paste event a browser sends for Ctrl+V with files on the clipboard (a screenshot arrives as "image.png").
async function pasteFile(page, file, name, type) {
  const b64 = fs.readFileSync(path.join(FIX, file)).toString('base64');
  await page.evaluate(([b64, name, type]) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bytes], name, { type }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
  }, [b64, name, type]);
}

test('paste: a pasted screenshot opens in File Forge and converts', 'file-forge.html', async (page) => {
  await page.waitForSelector('.miga-paste-note', { state: 'attached', timeout: 15000 });
  await pasteFile(page, 'small-photo.png', 'image.png', 'image/png');
  await page.waitForFunction(() => !document.querySelector('#convertBtn').disabled, null, { timeout: 30000 });
  await page.uncheck('#zipOutput');
  const out = await downloadOf(page, () => page.click('#convertBtn'));
  expect(/^pasted-/.test(out.name), 'the pasted screenshot should get a "pasted-…" name, got ' + out.name);
  expect(magic(out.buf, 0xff, 0xd8) || magic(out.buf, 0x89, 0x50, 0x4e, 0x47) || ascii(out.buf, 8, 'WEBP'), 'download is not a JPEG, PNG or WebP image');
});

test('paste: a pasted PDF goes to PDF Forge\'s PDF picker and splits', 'pdf-forge.html', async (page) => {
  await page.waitForSelector('.miga-paste-note', { state: 'attached', timeout: 15000 });
  await pasteFile(page, 'three-pages.pdf', 'three-pages.pdf', 'application/pdf');
  await page.waitForFunction(() => (document.querySelector('#files').files[0] || {}).name === 'three-pages.pdf', null, { timeout: 15000 });
  expect(await page.evaluate(() => document.querySelector('#images').files.length === 0), 'the PDF must not land in the images picker');
  const out = await downloadOf(page, () => page.click('#split'));
  const names = (out.buf.toString('latin1').match(/page-\d{3}\.pdf/g) || []);
  expect(new Set(names).size === 3, 'ZIP should hold 3 page PDFs, found ' + new Set(names).size);
});

// A noisy 1600×1200 photo-like picture, made in the page, so it is hard to compress (a few hundred KB as JPG).
async function addNoisyPhoto(page) {
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
    const x = c.getContext('2d'), d = x.createImageData(c.width, c.height);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < d.data.length; i += 4) { const p = i / 4, gx = p % 1600, gy = (p / 1600) | 0; d.data[i] = gx / 7 + rnd() * 90; d.data[i + 1] = gy / 5 + rnd() * 90; d.data[i + 2] = 120 + rnd() * 120; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'holiday.png', { type: 'image/png' }));
    const input = document.querySelector('#fileInput'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => !document.querySelector('#convertBtn').disabled, null, { timeout: 30000 });
  await page.uncheck('#zipOutput');
}

test('file-forge: "keep each file under 50 KB" makes a JPG that fits the limit', 'file-forge.html', async (page) => {
  await addNoisyPhoto(page);
  await page.selectOption('#formatSelect', 'image/jpeg');
  await page.fill('#targetKb', '50');
  const out = await downloadOf(page, () => page.click('#convertBtn'));
  expect(magic(out.buf, 0xff, 0xd8), 'download is not a JPEG');
  expect(out.buf.length <= 50000, 'JPG should be at most 50,000 bytes, got ' + out.buf.length);
  expect(out.buf.length > 20000, 'JPG should use most of the allowance (quality kept as high as fits), got ' + out.buf.length);
  expect(await page.textContent('.file-status') === '✓ Done', 'status should be ✓ Done, got ' + await page.textContent('.file-status'));
});

test('file-forge: a size limit on PNG shrinks the picture until it fits', 'file-forge.html', async (page) => {
  await addNoisyPhoto(page);
  await page.selectOption('#formatSelect', 'image/png');
  await page.fill('#targetKb', '150');
  const out = await downloadOf(page, () => page.click('#convertBtn'));
  expect(magic(out.buf, 0x89, 0x50, 0x4e, 0x47), 'download is not a PNG');
  expect(out.buf.length <= 150000, 'PNG should be at most 150,000 bytes, got ' + out.buf.length);
  expect(out.buf.readUInt32BE(16) < 1600, 'PNG should be smaller than the 1600 px original, width ' + out.buf.readUInt32BE(16));
});

test('qr-forge: the downloaded QR code scans back to the text', 'qr-forge.html', async (page) => {
  await page.fill('#qrText', 'https://migabuilder.com/qr-test');
  await page.waitForTimeout(500);
  const out = await downloadOf(page, () => page.click('#downloadBtn'));
  const isPng = magic(out.buf, 0x89, 0x50, 0x4e, 0x47), isSvg = /<svg/.test(out.buf.slice(0, 400).toString());
  expect(isPng || isSvg, 'download is not a PNG or SVG: ' + out.name);
  await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js' });
  const text = await page.evaluate(async ({ b64, type }) => {
    const img = new Image(); img.src = 'data:' + type + ';base64,' + b64; await img.decode();
    const w = Math.max(img.naturalWidth, 300), h = Math.max(img.naturalHeight, 300), c = document.createElement('canvas'); c.width = w + 40; c.height = h + 40;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 20, 20, w, h);
    const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    return r ? r.data : null;
  }, { b64: out.buf.toString('base64'), type: isPng ? 'image/png' : 'image/svg+xml' });
  expect(text === 'https://migabuilder.com/qr-test', 'QR code reads as ' + JSON.stringify(text));
});

test('cv-forge: Download PDF makes a PDF with the name in it', 'cv-forge.html', async (page) => {
  await page.fill('#name', 'Amina Wanjiru');
  await page.fill('#role', 'Head Baker');
  await page.fill('#summary', 'Twelve years of artisan bread and pastry, leading a team of six.');
  const out = await downloadOf(page, () => page.click('#pdfBtn'));
  expect(ascii(out.buf, 0, '%PDF'), 'download is not a PDF: ' + out.name);
  const texts = await pdfPageTexts(page, out.buf);
  if (process.env.SHOW_TEXT) console.log(texts.join('\n').slice(0, 700));
  expect(texts.length >= 1 && /Amina Wanjiru/.test(texts.join(' ')), 'the name is not in the PDF text');
  expect(/Twelve years of artisan bread/.test(texts.join(' ')), 'the summary is not readable as text');
});

test('qr-forge: PNG and SVG keep their own white border and scan on a dark background (map location, rounded style)', 'qr-forge.html', async (page) => {
  await page.selectOption('#qrType', 'geo');
  await page.fill('#geoLink', 'https://www.google.com/maps/place/Nairobi/@-1.2864,36.8172,12z');
  await page.selectOption('#qrDots', 'rounded');
  await page.selectOption('#qrCorners', 'rounded');
  await page.fill('#qrCaption', 'Scan me');
  const png = await downloadOf(page, () => page.click('#downloadBtn'));
  const svg = await downloadOf(page, () => page.click('#svgBtn'));
  expect(magic(png.buf, 0x89, 0x50, 0x4e, 0x47) && svg.name === 'qr-code.svg' && /<svg[^>]+viewBox/.test(svg.buf.toString()), 'downloads are not a PNG and an SVG');
  await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js' });
  const read = (b64, type) => page.evaluate(async ({ b64, type }) => {
    const img = new Image(); img.src = 'data:' + type + ';base64,' + b64; await img.decode();
    const w = 400, h = Math.round(400 * img.naturalHeight / img.naturalWidth), c = document.createElement('canvas'); c.width = w + 80; c.height = h + 80;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 40, 40, w, h); // a dark poster around the code
    const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    return r ? r.data : null;
  }, { b64, type });
  const a = await read(png.buf.toString('base64'), 'image/png'), b = await read(svg.buf.toString('base64'), 'image/svg+xml');
  expect(a === 'geo:-1.2864,36.8172', 'the PNG does not scan on a dark background: ' + a);
  expect(b === 'geo:-1.2864,36.8172', 'the SVG does not scan on a dark background: ' + b);
});

test('strength-compass: all 60 choices can be answered and the report shows five strengths', 'strength-compass.html', async (page) => {
  await page.click('#startBtn');
  for (let i = 0; i < 60; i++) {
    await page.click('.choice[data-value="' + [-2, -1, 1, 2][i % 4] + '"]');
    await page.click('#nextBtn');
  }
  await page.waitForSelector('#results:not(.hidden)', { timeout: 5000 });
  const text = await page.textContent('#results');
  expect(/Strategic Vision|Analytical Clarity|Creative Exploration|Reliable Execution|Adaptive Momentum|Bold Initiative/.test(text), 'the report has no strengths: ' + text.slice(0, 200));
});

test('file-forge: before/after compare shows the new size, and file names are shown as plain text', 'file-forge.html', async (page) => {
  await page.setInputFiles('#fileInput', [{ name: 'a&b <img src=x onerror=window.__hacked=1>.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(FIX, 'small-photo.png')) }]);
  await page.selectOption('#formatSelect', 'image/webp');
  await page.click('.cmp-btn');
  await page.waitForFunction(() => /KB → .*KB \(/.test(document.getElementById('compareSizes').textContent), null, { timeout: 15000 });
  expect(/^blob:/.test(await page.getAttribute('#cmpAfter', 'src')), 'the new version is not shown');
  expect(await page.evaluate(() => !window.__hacked && document.querySelector('.file-name').textContent.includes('<img')), 'the file name was turned into HTML');
});

test('invoice-forge: the PDF shows the invoice (not a blank page), a quote turns into an invoice, and a SEPA QR code is added', 'invoice-forge.html', async (page) => {
  await page.fill('#bizName', 'Kim Design'); await page.fill('#clientName', 'Acme AB');
  await page.selectOption('#docType', 'Quote'); await page.click('#quoteToInv');
  expect(await page.inputValue('#docType') === 'Invoice' && /Based on quote Q-/.test(await page.inputValue('#notes')), 'Quote → invoice did not switch or add the note');
  await page.selectOption('#currency', 'EUR'); await page.selectOption('#qrKind', 'sepa'); await page.fill('#qrId', 'DE89 3704 0044 0532 0130 00');
  await page.waitForFunction(() => window.InvoiceExtras.qr.length > 1000, null, { timeout: 20000 });
  expect(/^BCD\n002\n1\nSCT\n\nKim Design\nDE89370400440532013000\nEUR\d+\.\d\d\n\n\nINV-/.test(await page.evaluate(() => window.InvoiceExtras.qrPayload())), 'the SEPA QR text is wrong');
  const out = await downloadOf(page, () => page.click('#pdfBtn'));
  expect(ascii(out.buf, 0, '%PDF'), 'not a PDF');
  // the page picture: a blank white A4 JPEG is a few KB, a real invoice with a QR code is much bigger
  expect(out.buf.length > 40000, 'the PDF looks blank (' + out.buf.length + ' bytes)');
});

test('contract-forge: Sign it makes a PDF of the agreement and opens it in Sign Documents', 'contract-forge.html', async (page) => {
  await page.fill('#otherParty', 'Acme AB'); await page.fill('#scope', 'Design a logo and a website.');
  await page.click('#signBtn'); await page.waitForURL(/pdf-edit-forge/, { timeout: 60000 });
  await page.waitForFunction(() => /\.pdf · 1 page/.test(document.getElementById('docInfo').textContent), null, { timeout: 30000 });
  const size = await page.evaluate(() => document.getElementById('doc').files[0].size);
  expect(size > 30000, 'the agreement PDF looks blank (' + size + ' bytes)');
});

test('pdf-forge: "blank" in the page box adds an empty page', 'pdf-forge.html', async (page) => {
  await page.setInputFiles('#files', path.join(FIX, 'three-pages.pdf'));
  await page.fill('#pages', '1, blank, 3');
  const out = await downloadOf(page, () => page.click('#merge'));
  const n = await page.evaluate(async (b64) => (await PDFLib.PDFDocument.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)))).getPageCount(), out.buf.toString('base64'));
  expect(n === 3, 'expected 3 pages (1, blank, 3), got ' + n);
});

// Page objects stored in a PDF, used or not: a removed page that is still stored keeps its text in the file.
const storedPageObjects = (page, buf) => page.evaluate(async (b64) => { const d = await PDFLib.PDFDocument.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); let n = 0;
  for (const [, o] of d.context.enumerateIndirectObjects()) { const t = o && o.get && o.get(PDFLib.PDFName.of('Type')); if (t && t.toString() === '/Page') n++; } return [n, d.getPageCount()]; }, buf.toString('base64'));

test('pdf-edit-forge: a black-out box really removes the text under it', 'pdf-edit-forge.html', async (page) => {
  await page.setInputFiles('#doc', path.join(FIX, 'three-pages.pdf'));
  await page.waitForFunction(() => /3 pages/.test(document.getElementById('docInfo').textContent), null, { timeout: 30000 });
  await page.click('#addRedact');
  await page.waitForFunction(() => window.PdfRedact && PdfRedact.items().length === 1);
  await page.evaluate(() => { const it = PdfRedact.items()[0]; it.fx = 0; it.fy = 0; it.fw = 1; it.fh = 1; });
  const out = await downloadOf(page, () => page.click('#download'));
  const text = await page.evaluate(async (b64) => { const pdf = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }).promise; const t = []; for (let i = 1; i <= pdf.numPages; i++) t.push((await (await pdf.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')); return { n: pdf.numPages, t }; }, out.buf.toString('base64'));
  expect(text.n === 3, 'pages lost: ' + text.n);
  expect(!/PAGE ONE/.test(text.t[0]), 'the hidden text can still be copied: ' + text.t[0]);
  expect(/PAGE TWO/.test(text.t[1]), 'other pages lost their text');
  const [stored, pages] = await storedPageObjects(page, out.buf);
  expect(stored === pages, 'the removed page is still stored in the file (' + stored + ' page objects for ' + pages + ' pages)');
});

test('document-forge: many files at once come back in one ZIP, or as one PDF', 'document-forge.html', async (page) => {
  const files = [fixture('three-pages.pdf', 'application/pdf'), fixture('small-photo.png', 'image/png'), { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello from the note') }, { name: 'note.md', mimeType: 'text/plain', buffer: Buffer.from('# Second note') }, { name: 'broken.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a Word file') }];
  await page.waitForFunction(() => document.getElementById('file').onchange, null, { timeout: 30000 });
  await page.setInputFiles('#file', files);
  expect(await page.locator('.batch-row').count() === 5, 'the list does not show the five files');
  const z = await downloadOf(page, () => page.click('#convert'), 60000);
  const names = await page.evaluate(async b => Object.keys((await JSZip.loadAsync(b, { base64: true })).files).sort(), z.buf.toString('base64'));
  expect(names.join() === 'note-2.pdf,note.pdf,small-photo.pdf,three-pages.pdf', 'the ZIP holds the wrong files: ' + names.join());
  expect(/4 of 5 files are ready/.test(await page.textContent('#status')) && await page.locator('.batch-row.bad').count() === 1, 'the broken file is not reported: ' + await page.textContent('#status'));
  await page.selectOption('#output', 'onepdf');
  const one = await downloadOf(page, () => page.click('#convert'), 60000);
  expect(await page.evaluate(async b => (await PDFLib.PDFDocument.load(b)).getPageCount(), one.buf.toString('base64')) === 6, 'the one PDF should have 3 + 1 + 1 + 1 pages');
  await page.selectOption('#output', 'docx');
  expect(await page.locator('.batch-row small:text("Left out")').count() === 4, 'files that cannot become Word are not marked');
  // choosing one file again works as before
  await page.setInputFiles('#file', files[2]); await page.waitForFunction(() => /Hello from the note/.test(document.getElementById('preview').textContent));
  expect(/Hello/.test((await downloadOf(page, async () => { await page.selectOption('#output', 'txt'); await page.click('#convert'); })).buf.toString()), 'a single file no longer converts');
});

test('document-forge: a whole folder, names of the results, and the file name on every page of the joined PDF', 'document-forge.html', async (page) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'folder-')); fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir, 'b10.txt'), 'ten'); fs.writeFileSync(path.join(dir, 'b2.txt'), 'two'); fs.writeFileSync(path.join(dir, 'sub', 'note.txt'), 'three'); fs.writeFileSync(path.join(dir, 'song.xyz'), 'no'); fs.writeFileSync(path.join(dir, '.hidden.txt'), 'no');
  await page.setInputFiles('#folder', dir); await page.waitForSelector('#batchList .batch-row');
  expect((await page.locator('#batchList .batch-row span').allInnerTexts()).join() === 'b2.txt,b10.txt,sub/note.txt', 'the files of the folder are wrong: ' + (await page.locator('#batchList .batch-row span').allInnerTexts()).join());
  await page.selectOption('#output', 'txt'); await page.selectOption('#names', 'num'); let out = await downloadOf(page, () => page.click('#convert'));
  const names = b => page.evaluate(async d => Object.keys((await JSZip.loadAsync(d, { base64: true })).files).filter(x => !/\/$/.test(x)).join(), b.toString('base64'));
  expect(await names(out.buf) === '001-b2.txt,002-b10.txt,sub/003-note.txt', 'numbered names are wrong: ' + await names(out.buf));
  await page.waitForFunction(() => !document.getElementById('convert').disabled); await page.selectOption('#names', 'own'); await page.fill('#ownName', 'Report/May'); out = await downloadOf(page, () => page.click('#convert'));
  expect(await names(out.buf) === 'Report-May-001.txt,Report-May-002.txt,sub/Report-May-003.txt', 'own names are wrong: ' + await names(out.buf));
  await page.waitForFunction(() => !document.getElementById('convert').disabled); await page.setInputFiles('#file', ['b2.txt', 'b10.txt', 'ж.txt'].map(name => ({ name, mimeType: 'text/plain', buffer: Buffer.from('text') }))); await page.selectOption('#output', 'onepdf'); await page.check('#stampNames'); out = await downloadOf(page, () => page.click('#convert'));
  const at = await page.evaluate(async d => { const pdf = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(d), c => c.charCodeAt(0)) }).promise, r = []; for (let n = 1; n <= pdf.numPages; n++) { const c = await (await pdf.getPage(n)).getTextContent(); r.push(c.items.filter(i => i.transform[5] < 20).map(i => i.str).join('')); } return r; }, out.buf.toString('base64'));
  expect(at.join('|') === 'b2.txt|b10.txt|', 'the file names at the bottom are wrong: ' + at.join('|')); // the third one is drawn as a picture
  fs.rmSync(dir, { recursive: true });
  // a text in letters the PDF font does not have is drawn, never question marks; dashes and euro signs stay text
  await page.waitForFunction(() => !document.getElementById('convert').disabled);
  const many = Array.from({ length: 90 }, (_, i) => 'مرحبا بالعالم، هذه رسالة رقم ' + i).join('\n');
  await page.setInputFiles('#file', { name: 'رسالة.txt', mimeType: 'text/plain', buffer: Buffer.from(many) }); await page.waitForFunction(() => !document.getElementById('convert').disabled); out = await downloadOf(page, () => page.click('#convert'));
  const dark = await page.evaluate(async d => { const pdf = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(d), c => c.charCodeAt(0)) }).promise, pg = await pdf.getPage(1), v = pg.getViewport({ scale: 1 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const im = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let l = 0, r = 0; for (let i = 0; i < im.length; i += 4) if (im[i] < 130) (i / 4 % c.width < c.width / 2) ? l++ : r++; return [pdf.numPages, l, r]; }, out.buf.toString('base64'));
  expect(dark[0] === 3 && dark[2] > 2000 && dark[2] > dark[1] * 2, 'the Arabic text is not drawn from the right on three pages: ' + dark);
  await page.setInputFiles('#file', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('“Price” – 5 €') }); await page.waitForFunction(() => !document.getElementById('convert').disabled); out = await downloadOf(page, () => page.click('#convert'));
  const words = await page.evaluate(async d => { const pdf = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(d), c => c.charCodeAt(0)) }).promise; return (await (await pdf.getPage(1)).getTextContent()).items.map(i => i.str).join(' '); }, out.buf.toString('base64')); expect(/“Price” – 5 €/.test(words), 'dashes or the euro sign were lost: ' + words);
});

test('document-forge: mail merge makes one letter per row', 'document-forge.html', async (page) => {
  await page.fill('#mmTpl', 'Dear {{Name}}, your seat is {{Seat}}.');
  await page.fill('#mmCsv', 'Name;Seat\n"Ana, Jr";12A\nBen;14C\n');
  const z = await downloadOf(page, () => page.click('#mmZip'));
  const names = await page.evaluate(async (b64) => { const zip = await JSZip.loadAsync(b64, { base64: true }); const out = []; for (const n of Object.keys(zip.files)) { const inner = await JSZip.loadAsync(await zip.file(n).async('uint8array')); out.push(n + ':' + (await inner.file('word/document.xml').async('string')).replace(/<[^>]+>/g, '')); } return out; }, z.buf.toString('base64'));
  expect(names.length === 2, 'expected 2 Word letters, got ' + names.length);
  expect(names.some(x => /Dear Ana, Jr, your seat is 12A\./.test(x)) && names.some(x => /Dear Ben, your seat is 14C\./.test(x)), 'letters not filled in: ' + names.join(' / '));
  const pdf = await downloadOf(page, () => page.click('#mmPdf'));
  expect(pdf.buf.slice(0, 4).toString() === '%PDF' && pdf.buf.length > 1000, 'merged PDF missing');
});

test('form-forge: rating, tick-boxes and a question that only shows after Yes reach the answer file', 'form-forge.html', async (page) => {
  await page.fill('#title', 'Feedback');
  await page.fill('#questions', 'How was it? | rating\nWhat did you like? | multi | Staff, Price\nMay we contact you? | yesno\nYour email | email | if 3 = Yes');
  await page.click('#preview');
  const f = page.frameLocator('#frame');
  expect(await f.locator('#w3').isHidden(), 'the email question shows before Yes');
  await f.locator('.rate span').nth(3).click(); await f.locator('input[value=Staff]').check(); await f.locator('input[value=Price]').check();
  await f.locator('input[value=No]').check();
  let out = await downloadOf(page, () => f.locator('button').click());
  let a = JSON.parse(out.buf.toString('utf8')).answers;
  expect(a['How was it?'] === '4' && a['What did you like?'] === 'Staff, Price' && !('Your email' in a), 'answers wrong after No: ' + JSON.stringify(a));
  await f.locator('input[value=Yes]').check(); await f.locator('input[name=q3]').fill('ana@example.com');
  out = await downloadOf(page, () => f.locator('button').click());
  a = JSON.parse(out.buf.toString('utf8')).answers;
  expect(a['Your email'] === 'ana@example.com', 'email missing after Yes: ' + JSON.stringify(a));
});

test('invoice-forge: saved invoices repeat next month, remind, and add up the year', 'invoice-forge.html', async (page) => {
  await page.fill('#bizName', 'Kim Design'); await page.fill('#clientName', 'Acme AB'); await page.fill('#clientEmail', 'acme@example.com');
  await page.selectOption('#docType', 'Invoice'); await page.fill('#issueDate', '2025-01-31'); await page.selectOption('#dueSel', '14'); await page.fill('#taxPct', '25');
  await page.fill('.item-row .i-desc', 'Cleaning, January 2025'); await page.fill('.item-row .i-qty', '1'); await page.fill('.item-row .i-rate', '1000');
  let out = await downloadOf(page, () => page.click('#downloadBtn'));
  await page.waitForFunction(() => document.getElementById('docNumber').value === 'INV-0002', null, { timeout: 5000 });
  out = await downloadOf(page, () => page.click('#downloadBtn')); // the same invoice again keeps its number and is one invoice
  expect(/INV-0001/.test(out.buf.toString()) && await page.evaluate(() => InvoiceBook.list().length) === 1, 'the same invoice was saved twice');
  await page.waitForFunction(() => document.getElementById('docNumber').value === 'INV-0002', null, { timeout: 5000 });
  expect(await page.evaluate(() => InvoiceBook.addMonths('2025-01-31', 1) + InvoiceBook.addMonths('2024-12-31', 2)) === '2025-02-282025-02-28', 'one month after 31 January should be 28 February');
  expect(await page.evaluate(() => InvoiceBook.moveMonth('Cleaning, January 2025', '2025-01-31', '2027-01-05') + '|' + InvoiceBook.moveMonth('Rent May 2025', '2025-05-01', '2025-05-20')) === 'Cleaning, January 2027|Rent May 2025', 'the same month in another year should move the year');
  await page.click('.bk-row [data-a=remind]');
  const text = await page.inputValue('#remindText'), mail = await page.getAttribute('#remindMail', 'href');
  expect(/Acme AB/.test(text) && /INV-0001/.test(text) && /1,250\.00/.test(text) && /February 14, 2025/.test(text), 'the reminder is missing facts: ' + text);
  expect(/^mailto:acme@example\.com\?subject=/.test(mail), 'the reminder e-mail has no address: ' + mail.slice(0, 80));
  await page.click('.bk-row [data-a=every]'); await page.click('#bookNews [data-a=repeat]');
  const now = await page.evaluate(() => new Date(InvoiceForge.todayIso() + 'T12:00:00').toLocaleDateString('en', { month: 'long', year: 'numeric' }));
  expect(await page.inputValue('.item-row .i-desc') === 'Cleaning, ' + now, 'the month in the line was not moved: ' + await page.inputValue('.item-row .i-desc'));
  await downloadOf(page, () => page.click('#downloadBtn'));
  const list = await page.evaluate(() => InvoiceBook.list().map(r => [r.number, r.every, r.total]));
  expect(JSON.stringify(list) === '[["INV-0002",true,1250],["INV-0001",false,1250]]', 'the repeated invoice is wrong: ' + JSON.stringify(list));
  await page.selectOption('#bookYear', '2025'); await page.click('.bk-row [data-a=paid]');
  expect(/Paid\s*\$1,250\.00/.test(await page.innerText('#bookTotals')) && /Not paid yet\s*\$0\.00/.test(await page.innerText('#bookTotals')), 'the totals of 2025 are wrong: ' + await page.innerText('#bookTotals'));
  out = await downloadOf(page, () => page.click('#bookCsv'));
  expect(/"INV-0001","Invoice","Acme AB","2025-01-31","2025-02-14","\d{4}-\d\d-\d\d","USD","1000\.00","250\.00","1250\.00","0\.00"/.test(out.buf.toString('utf8')) && !/INV-0002/.test(out.buf.toString('utf8')), 'the CSV is wrong: ' + out.buf.toString('utf8'));
  // the list survives a reload, and a backup brings it back
  const backup = await downloadOf(page, () => page.click('#bookBackup')); await page.evaluate(() => localStorage.clear()); await page.reload();
  expect(await page.isHidden('#bookFull'), 'the list should be empty now');
  await page.setInputFiles('#bookRestoreFile', { name: 'b.json', mimeType: 'application/json', buffer: backup.buf });
  await page.waitForFunction(() => InvoiceBook.list().length === 2, null, { timeout: 5000 });
});

test('coloring-forge: paint by numbers on the screen, go on tomorrow, and paint together on two devices', 'coloring-forge.html', async (page, ctx) => {
  await page.evaluate(() => { // a "photo" with three plain fields
    const c = document.createElement('canvas'); c.width = 300; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 300); g.fillStyle = '#d02020'; g.fillRect(0, 0, 150, 300); g.fillStyle = '#2040c0'; g.fillRect(150, 150, 150, 150);
    return new Promise(ok => c.toBlob(b => { const d = new DataTransfer(); d.items.add(new File([b], 'a.png', { type: 'image/png' })); document.getElementById('paintPhoto').files = d.files; ok(); }));
  });
  await page.click('[data-tab=paint]'); await page.selectOption('#paintDetail', 'low'); await page.click('#paintMake'); await page.waitForFunction(() => /Paint by numbers/.test(document.querySelector('#pvWrap canvas') && document.querySelector('#pvWrap canvas').getAttribute('aria-label')), null, { timeout: 60000 });
  await page.click('#paintBtn'); await page.waitForSelector('dialog.cp[open] .cp-n');
  const spots = p => p.evaluate(() => { const r = document.querySelector('.cp-stage').getBoundingClientRect(), v = ColoringPaint.view(); return ColoringPaint.spots().map(s => ({ n: s.n, x: r.left + v.x + s.x * v.k, y: r.top + v.y + s.y * v.k })); });
  const left = p => p.evaluate(() => [...document.querySelectorAll('.cp-n small')].filter(x => x.textContent !== '✓').length);
  let sp = await spots(page); const kinds = [...new Set(sp.map(s => s.n))]; expect(kinds.length >= 3, 'expected three numbers, got ' + kinds);
  const first = await page.evaluate(() => +document.querySelector('.cp-n.on').dataset.n), wrong = sp.find(s => s.n !== first);
  await page.mouse.click(wrong.x, wrong.y); expect(/This area is number/.test(await page.innerText('.cp-say')) && await left(page) === kinds.length, 'a wrong area was painted');
  for (const s of sp.filter(s => s.n === first)) await page.mouse.click(s.x, s.y);
  expect(await left(page) === kinds.length - 1, 'the first number should be finished');
  // tomorrow: the page is opened again and the picture goes on where it was
  await page.click('[data-act=done]'); await page.waitForSelector('#savedList .saved-pic'); await page.reload(); await page.click('#savedList .saved-pic button'); await page.waitForSelector('dialog.cp[open] .cp-n');
  expect(await left(page) === kinds.length - 1, 'the kept picture lost its colours');
  // together: the second device gets the picture and both see each other's colours
  await page.click('[data-act=two]'); const url = await page.locator('.cp-link .mlink-row input').inputValue();
  const other = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(other); const p2 = await other.newPage(); await p2.goto(url); await p2.waitForSelector('dialog.cp[open] .cp-n', { timeout: 30000 });
  expect(await left(p2) === kinds.length - 1, 'the second device did not get the colours');
  const paintNext = async p => { const n = await p.evaluate(() => +document.querySelector('.cp-n.on').dataset.n); for (const s of (await spots(p)).filter(s => s.n === n)) await p.mouse.click(s.x, s.y); };
  await paintNext(p2); await page.waitForFunction(n => [...document.querySelectorAll('.cp-n small')].filter(x => x.textContent !== '✓').length === n, kinds.length - 2, { timeout: 10000 });
  await page.waitForSelector('.cp-link', { state: 'hidden' }); while (await left(page)) await paintNext(page);
  await p2.waitForFunction(() => /Finished/.test(document.querySelector('.cp-say').textContent), null, { timeout: 10000 });
  await other.close();
}, { setup: fakeLink, timeout: 150000 });

test('coloring-forge: patterns, glitter and stamps, and undo takes them back', 'coloring-forge.html', async (page) => {
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800); g.lineWidth = 8; g.strokeRect(100, 150, 400, 500); ColoringPaint.open({ cv: c }, {}); });
  const at = (x, y) => page.evaluate(([x, y]) => { const r = document.querySelector('.cp-stage').getBoundingClientRect(), v = ColoringPaint.view(); return [r.left + v.x + x * v.k, r.top + v.y + y * v.k]; }, [x, y]);
  const kinds = (x0, y0, x1, y1) => page.evaluate(a => { const s = new Set(); for (let y = a[1]; y < a[3]; y += 3) for (let x = a[0]; x < a[2]; x += 3) s.add(ColoringPaint.pixel(x, y).join()); return s.size; }, [x0, y0, x1, y1]);
  for (const k of ['dots', 'stripes', 'checks', 'zigzag', 'hearts']) { await page.selectOption('[data-pattern]', k); await page.mouse.click(...await at(300, 400)); expect(await kinds(130, 180, 470, 620) === 2, k + ' should have two colours'); expect(await kinds(10, 10, 80, 100) === 1, k + ' ran out of the frame'); }
  page.once('dialog', d => d.accept()); await page.click('.cp [data-act=clear]');
  await page.click('[data-tool=glitter]'); await page.mouse.move(...await at(200, 300)); await page.mouse.down(); await page.mouse.move(...await at(400, 300), { steps: 6 }); await page.mouse.up();
  expect(await kinds(200, 292, 400, 308) > 3, 'glitter does not sparkle');
  const before = await page.evaluate(() => ColoringPaint.pixel(300, 550).join()); await page.click('[data-tool=stamp]'); await page.click('.cp-s >> nth=1'); await page.mouse.click(...await at(300, 550));
  expect(await kinds(270, 520, 330, 580) > 1, 'no stamp'); await page.click('.cp [data-act=undo]'); expect(await page.evaluate(() => ColoringPaint.pixel(300, 550).join()) === before && await kinds(270, 520, 330, 580) <= 2, 'undo left the stamp');
});

test('invoice-forge: all monthly invoices at once, costs, the income chart and the same list on two devices', 'invoice-forge.html', async (page, ctx) => {
  const { a, b } = await page.evaluate(() => { const t = InvoiceForge.todayIso(); return { a: InvoiceBook.addMonths(t, -1), b: t.slice(0, 4) }; });
  const inv = (id, client, number) => ({ id, client, number, type: 'Invoice', date: a, due: a, dueSel: '14', currency: 'EUR', items: [{ desc: 'Cleaning', qty: 1, rate: 100 }], tax: '20', total: 120, taxAmt: 20, every: true, paid: '', t: 5 });
  await page.evaluate(d => InvoiceBook.merge(d), { app: 'invoice-forge', invoices: [inv('one', 'Acme', 'INV-0001'), inv('two', 'Bolt', 'INV-0002')] });
  await page.fill('#clientName', 'Half typed');
  const zip = await downloadOf(page, () => page.click('#bookNews [data-a=all]'));
  const names = zip.buf.toString('latin1').match(/invoice-INV-\d+\.pdf/g) || [];
  expect(/\.zip$/.test(zip.name) && new Set(names).size === 2 && names.includes('invoice-INV-0003.pdf') && names.includes('invoice-INV-0004.pdf'), 'the ZIP should hold two new invoices: ' + names.join());
  await page.waitForFunction(() => /2 invoices are ready/.test(document.getElementById('bookMsg').textContent), null, { timeout: 5000 });
  const st = await page.evaluate(() => ({ l: InvoiceBook.list().map(r => [r.number, r.client, r.every, r.total]).sort(), form: document.getElementById('clientName').value }));
  expect(JSON.stringify(st.l) === '[["INV-0001","Acme",false,120],["INV-0002","Bolt",false,120],["INV-0003","Acme",true,120],["INV-0004","Bolt",true,120]]' || JSON.stringify(st.l) === '[["INV-0001","Acme",false,120],["INV-0002","Bolt",false,120],["INV-0003","Bolt",true,120],["INV-0004","Acme",true,120]]', 'the list is wrong: ' + JSON.stringify(st.l));
  expect(st.form === 'Half typed' && !await page.locator('#bookNews [data-a=repeat]').count(), 'the form was not put back, or the invoices are still asked for');
  // costs
  await page.selectOption('#currency', 'EUR'); await page.click('#costBox summary'); await page.fill('#costWhat', 'Paint'); await page.fill('#costAmount', '60,50'); await page.fill('#costTax', '10.50');
  await page.setInputFiles('#costPhoto', path.join(FIX, 'gps-photo.jpg')); await page.waitForFunction(() => /✓/.test(document.getElementById('costPhotoName').textContent)); await page.click('#costAdd');
  await page.waitForSelector('#costRows .bk-row'); await page.selectOption('#bookYear', 'all');
  expect(/Costs\s*€60\.50/.test(await page.innerText('#bookTotals')) && /Left without tax\s*€350\.00/.test(await page.innerText('#bookTotals')), 'costs or profit are wrong: ' + await page.innerText('#bookTotals'));
  await page.click('#costRows [data-c=photo]'); await page.waitForFunction(() => { const i = document.querySelector('.bk-photo'); return i && i.naturalWidth > 50; });
  await page.selectOption('#bookYear', b); expect(await page.locator('.bk-col').count() === 12 && await page.locator('.bk-col i').count() > 0, 'the chart should have 12 months');
  await page.hover('.bk-col:has(i)'); expect(/Not paid yet €/.test(await page.innerText('.bk-tip')), 'the chart shows no amounts');
  // the other device: asks first, then both have everything, and a removed invoice goes on both
  await page.click('#bookSync'); const url = await page.locator('#syncBox .mlink-row input').inputValue();
  const other = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(other); const p2 = await other.newPage();
  await p2.goto(url); await p2.waitForSelector('#syncJoin'); await p2.waitForTimeout(400);
  expect(!await p2.evaluate(() => InvoiceBook.list().length), 'the second device should start empty');
  await p2.evaluate(d => InvoiceBook.merge(d), { app: 'invoice-forge', invoices: [inv('three', 'Phone client', 'INV-0009')], gone: {} }); await p2.click('#syncJoin');
  for (const p of [page, p2]) await p.waitForFunction(() => InvoiceBook.list().length === 5 && InvoiceBook.costs().length === 1, null, { timeout: 20000 });
  expect(await p2.evaluate(() => { const t = document.getElementById('docType'); t.value = 'Invoice'; t.dispatchEvent(new Event('change')); return document.getElementById('docNumber').value; }) === 'INV-0010', 'the next number does not go on after the highest one');
  const left = await page.evaluate(() => { InvoiceBook.merge({ app: 'invoice-forge', invoices: [], gone: { three: Date.now() } }); return InvoiceBook.list().length; }); expect(left === 4, 'a removed invoice should go here too');
  await other.close();
}, { setup: fakeLink, timeout: 120000 });

test('invoice-forge: download holds the business and client names', 'invoice-forge.html', async (page) => {
  await page.fill('#bizName', 'Sunrise Bakery');
  await page.fill('#clientName', 'Kilimani Cafe');
  const out = await downloadOf(page, () => page.click('#downloadBtn'));
  const html = out.buf.toString('utf8');
  expect(/<html/i.test(html), 'download is not an HTML document: ' + out.name);
  expect(html.includes('Kilimani Cafe') && html.includes('Sunrise Bakery'), 'business or client name missing from the invoice');
});

test('invoice-forge: decimal commas, the currency, a fixed number and a searchable PDF', 'invoice-forge.html', async (page) => {
  await page.selectOption('#docType', 'Invoice');
  await page.selectOption('#currency', 'EUR');
  expect(await page.inputValue('#docNumber') === 'INV-0001', 'the first invoice should be INV-0001, got ' + await page.inputValue('#docNumber'));
  await page.fill('#bizName', 'Sunrise Bakery');
  await page.fill('#clientName', 'Kilimani Cafe');
  await page.fill('.item-row .i-qty', '2');
  await page.fill('.item-row .i-rate', '1.234,50'); // European style: 1234.50
  await page.fill('#shipping', '10,5');
  await page.fill('#taxPct', '20');
  await page.fill('#payDetails', 'IBAN DE89 3704 0044 0532 0130 00');
  const line = await page.textContent('.item-row .i-line-total');
  expect(/2,469\.00/.test(line) && /€/.test(line), 'the line total is wrong: ' + line);
  const before = await page.frameLocator('#previewFrame').locator('body').innerText();
  await page.fill('#notes', 'Thanks!');
  const after = await page.frameLocator('#previewFrame').locator('body').innerText();
  expect(/INV-0001/.test(before) && /INV-0001/.test(after), 'the number changed while typing');
  // 2469.00 + 20% tax (493.80) + 10.50 shipping = 2973.30
  expect(/2,973\.30/.test(after) && /Due/.test(after) && /IBAN DE89/.test(after), 'the preview totals or payment details are wrong: ' + after.replace(/\s+/g, ' ').slice(0, 400));
  const out = await downloadOf(page, () => page.click('#pdfBtn'));
  expect(out.name === 'invoice-INV-0001.pdf' && ascii(out.buf, 0, '%PDF'), 'download is not the PDF: ' + out.name);
  const text = (await pdfPageTexts(page, out.buf)).join(' ');
  for (const want of ['Sunrise Bakery', 'Kilimani Cafe', 'INV-0001', '2,973.30', 'IBAN DE89']) expect(text.includes(want), 'the PDF text is missing "' + want + '": ' + text.slice(0, 300));
  await page.waitForFunction(() => document.getElementById('docNumber').value === 'INV-0002', null, { timeout: 5000 });
});

// The six history atlases share one engine (history-atlas.js): search opens an entry, and the printable
// quiz for one era holds the requested number of questions, pictures included, with an answer key.
for (const [atlas, query, heading, file] of [['weapons-atlas', 'counterweight trebuchet', 'Counterweight trebuchet', 'weapons-quiz.html'], ['surgery-atlas', 'hip replacement', 'Hip replacement', 'surgery-quiz.html'], ['medicine-atlas', 'penicillin', 'Penicillin', 'medicine-quiz.html'], ['castle-atlas', 'himeji', 'Himeji Castle', 'castle-quiz.html'], ['invention-atlas', 'printing press', 'Printing press', 'inventions-quiz.html'], ['space-atlas', 'apollo 11', 'Apollo 11: people on the Moon', 'space-quiz.html']]) {
  test(atlas + ': search opens the entry, and the printable quiz has its questions, pictures and answer key', atlas + '.html', async (page) => {
    await page.fill('#haQ', query);
    await page.press('#haQ', 'Enter');
    await page.waitForFunction(h => ((document.querySelector('#haInfo h2') || {}).textContent || '') === h, heading, { timeout: 5000 });
    expect(await page.locator('#haInfo .ha-hero svg').count() === 1, 'the entry has no picture');
    await page.selectOption('#qSource', 'all');
    await page.selectOption('#qCount', '20');
    const quiz = await downloadOf(page, () => page.click('#printQuiz'));
    const html = quiz.buf.toString('utf8');
    expect(quiz.name === file, 'unexpected quiz file name: ' + quiz.name);
    const keyAt = html.indexOf('Answer key');
    const questions = (html.slice(0, keyAt).match(/<li><p>/g) || []).length, answers = (html.slice(keyAt).match(/<li>[A-D]\) /g) || []).length;
    expect(keyAt > 0 && questions === 20 && answers === 20, 'expected 20 questions and 20 answers, got ' + questions + ' and ' + answers);
    expect(!/undefined|NaN|\[object/.test(html), 'the quiz has broken text');
  });
}

test('psychology-atlas: printable quiz has every question and an answer key', 'psychology-atlas.html', async (page) => {
  await page.selectOption('#qSource', 'school');
  await page.selectOption('#qCount', '15');
  const quiz = await downloadOf(page, () => page.click('#printQuiz'));
  const html = quiz.buf.toString('utf8');
  expect(quiz.name === 'psychology-quiz.html', 'unexpected quiz file name: ' + quiz.name);
  expect(html.includes('History of psychology quiz'), 'the quiz has no title');
  const keyAt = html.indexOf('Answer key');
  expect(keyAt > 0, 'the quiz has no answer key');
  const questions = (html.slice(0, keyAt).match(/<li><p>/g) || []).length, answers = (html.slice(keyAt).match(/<li>[A-D]\) /g) || []).length;
  expect(questions === 15 && answers === 15, 'expected 15 questions and 15 answers, got ' + questions + ' and ' + answers);
});

// Species Atlas reads iNaturalist; answer with a saved lion record so the test needs no network.
async function fakeINat(ctx) {
  const lion = fs.readFileSync(path.join(FIX, 'species-lion.json'), 'utf8');
  await ctx.route(/api\.inaturalist\.org\/v1\//, route => {
    const u = route.request().url();
    if (/\.png/.test(u)) return route.fulfill({ status: 204, body: '' });
    const body = /\/taxa\/41964\?/.test(u) ? lion : JSON.stringify({ total_results: 0, page: 1, per_page: 30, results: [] });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body });
  });
  await ctx.route(/inaturalist-open-data|static\.inaturalist|tile\.openstreetmap/, r => r.fulfill({ status: 204, body: '' }));
}
test('species-atlas: fact sheet and printable species list hold the species', 'species-atlas.html', async (page, ctx, base) => {
  await page.goto(base + '/species-atlas.html#taxon=41964');
  await page.waitForFunction(() => /Lion/.test((document.querySelector('#info h2') || {}).textContent || ''));
  const sheet = await downloadOf(page, () => page.click('#sheetBtn'));
  const html = sheet.buf.toString('utf8');
  expect(sheet.name === 'lion-fact-sheet.html', 'unexpected fact sheet name: ' + sheet.name);
  expect(html.includes('Panthera leo') && html.includes('Vulnerable') && html.includes('Felidae'), 'fact sheet is missing the name, status or classification');
  expect(html.includes('seasav'), 'fact sheet does not credit the photographer');
  await page.click('#starBtn');
  const list = await downloadOf(page, () => page.click('#dlList'));
  expect(list.name === 'my-species-list.html', 'unexpected list name: ' + list.name);
  const lh = list.buf.toString('utf8');
  expect(lh.includes('My species list (1)') && lh.includes('Panthera leo'), 'species list does not hold the lion');
}, { setup: fakeINat });

test('physics-map: printable quiz has every question and an answer key; a fact sheet holds the planet data', 'physics-map.html', async (page) => {
  await page.selectOption('#qSource', 'all');
  await page.selectOption('#qCount', '15');
  const quiz = await downloadOf(page, () => page.click('#printQuiz'));
  const html = quiz.buf.toString('utf8');
  expect(quiz.name === 'physics-quiz.html', 'unexpected quiz file name: ' + quiz.name);
  const keyAt = html.indexOf('Answer key');
  expect(keyAt > 0, 'the quiz has no answer key');
  const questions = (html.slice(0, keyAt).match(/<li><p>/g) || []).length, answers = (html.slice(keyAt).match(/<li>[A-D]\) /g) || []).length;
  expect(questions === 15 && answers === 15, 'expected 15 questions and 15 answers, got ' + questions + ' and ' + answers);
  await page.click('#playBtn'); // stop the planets so Mars holds still
  await page.click('[data-k="body:mars"]');
  const sheet = await downloadOf(page, () => page.click('#sheetBtn'));
  const text = sheet.buf.toString('utf8');
  expect(sheet.name === 'mars-fact-sheet.html', 'unexpected fact sheet name: ' + sheet.name);
  expect(/Mars/.test(text) && /6,792 km/.test(text) && /687 Earth days/.test(text), 'the fact sheet is missing Mars’s diameter or year');
  expect(!/<input|<button/.test(text), 'the fact sheet still contains page controls');
});

test('pdf-compress: output is a valid PDF with every page', 'pdf-compress.html', async (page) => {
  await page.setInputFiles('#file', path.join(FIX, 'photo-pages.pdf'));
  await page.click('#go');
  await page.waitForSelector('#dl:not(.hidden)', { timeout: 120000 });
  const out = await downloadOf(page, () => page.click('#dl'));
  expect(ascii(out.buf, 0, '%PDF'), 'download is not a PDF');
  const texts = await pdfPageTexts(page, out.buf);
  expect(texts.length === 3, 'compressed PDF should keep 3 pages, has ' + texts.length);
  const before = fs.statSync(path.join(FIX, 'photo-pages.pdf')).size;
  expect(out.buf.length < before, 'compressed PDF is not smaller (' + out.buf.length + ' vs ' + before + ' bytes)');
});

async function compressToLimit(page, fixture, kb) {
  await page.setInputFiles('#file', path.join(FIX, fixture));
  await page.check('input[name=level][value=target]');
  await page.fill('#targetNum', String(kb));
  await page.selectOption('#targetUnit', '1000');
  await page.click('#go');
  await page.waitForFunction(() => !document.getElementById('go').disabled && document.getElementById('status').textContent, null, { timeout: 120000 });
  return page.textContent('#status');
}

test('pdf-compress: "Fit under a size" gets a photo PDF under 150 KB with every page', 'pdf-compress.html', async (page) => {
  const said = await compressToLimit(page, 'photo-pages.pdf', 150);
  expect(/it fits/.test(said), 'status should say it fits, got: ' + said);
  const out = await downloadOf(page, () => page.click('#dl'));
  expect(ascii(out.buf, 0, '%PDF') && out.buf.length <= 150000, 'download should be a PDF of at most 150,000 bytes, got ' + out.buf.length);
  expect((await pdfPageTexts(page, out.buf)).length === 3, 'the PDF should keep 3 pages');
});

test('pdf-compress: "Fit under a size" keeps text selectable when Light is enough, and says when a limit is impossible', 'pdf-compress.html', async (page) => {
  const said = await compressToLimit(page, 'newsletter.pdf', 25);
  expect(/still selectable/.test(said), 'a text PDF that fits with Light should keep its text, got: ' + said);
  const out = await downloadOf(page, () => page.click('#dl'));
  expect(out.buf.length <= 25000, 'download should be at most 25,000 bytes, got ' + out.buf.length);
  expect((await pdfPageTexts(page, out.buf)).join(' ').trim().length > 20, 'the text should still be in the PDF');
  const tooSmall = await compressToLimit(page, 'photo-pages.pdf', 5);
  expect(/over your limit/.test(tooSmall), 'an impossible limit should say how close it got, got: ' + tooSmall);
});

const SITE_PLAN = { siteName: 'Sunrise Bakery', tagline: 'Fresh bread every morning', pages: [{ slug: 'index', navLabel: 'Home', purpose: 'Homepage' }, { slug: 'menu', navLabel: 'Menu', purpose: 'Breads and cakes' }, { slug: 'contact', navLabel: 'Contact', purpose: 'Contact details and a form' }], design: { mood: 'warm', primary: '#b4530f', accent: '#f4b942', theme: 'light', headingFont: 'Fraunces', bodyFont: 'Inter', corners: 'round', ctaLabel: 'Order today' } };
const SITE_PAGE = '<title>Sunrise Bakery</title>\n<meta name="description" content="Fresh bread.">\n<main><section class="hero hero-center"><div class="container"><h1>Real sourdough</h1><p class="lead">Baked at 4am.</p><div class="actions"><a class="btn btn-primary" href="menu.html">See the menu</a></div></div></section><section class="section"><div class="container"><div class="grid grid-3"><article class="card"><h3>Local flour</h3></article></div></div></section></main>';
test('clip-forge: Auto Edit plans two clips with the AI and renders one video', 'clip-forge.html', async (page, ctx) => {
  let asked = '';
  await fakeAi(ctx, body => {
    if (/finishing touches/.test(body.systemPrompt || '')) return JSON.stringify({ look: 'warm', textStyle: 'pop', shots: [{ n: 1, effect: 'punch', sound: 'whoosh', text: '' }, { n: 2, effect: 'slowzoom', sound: 'success', text: '' }] });
    asked = body.userPrompt || '';
    const ids = (asked.match(/^#(\d+) /gm) || []).map(x => parseInt(x.slice(1), 10));
    return JSON.stringify({ hook: 'Two places, one day', cta: 'Follow for more', shots: [{ id: ids[ids.length - 1], why: 'busy start' }, { id: ids[0], why: 'calm ending' }] });
  });
  const clip = fs.readFileSync(path.join(FIX, 'clip.webm')); // WebM: test Chromium has no H.264
  await page.click('#autoEditBox summary');
  await page.setInputFiles('#aeClipsInput', [{ name: 'beach.webm', mimeType: 'video/webm', buffer: clip }, { name: 'city.webm', mimeType: 'video/webm', buffer: clip }]);
  await page.waitForFunction(() => /2 clips measured/.test(document.querySelector('#aeStatus').textContent), null, { timeout: 60000 });
  await page.fill('#aeLength', '4');
  await page.selectOption('#aeStyle', 'fast');
  await page.click('#aePlanBtn');
  await page.waitForFunction(() => document.querySelectorAll('#aeShotList .ae-item').length >= 2, null, { timeout: 30000 });
  expect(/"beach\.webm"/.test(asked) && /"city\.webm"/.test(asked), 'the AI was not told about both clips');
  const summary = await page.textContent('#aePlanSummary');
  expect(/AI picked/.test(summary), 'the AI plan was not used: ' + summary);
  expect(/city\.webm/.test(await page.textContent('#aeShotList .ae-item')), 'the first shot should be the AI\'s hook from city.webm');
  expect(/Two places, one day/.test(await page.textContent('#captionsList')), 'the hook text was not added as a text overlay');
  await page.click('#aeFxAiBtn');
  await page.waitForFunction(() => /AI picked these/.test(document.querySelector('#aeFxStatus').textContent), null, { timeout: 30000 });
  const fx = await page.$$eval('#aeShotList select[data-f="fx"]', s => s.map(x => x.value));
  expect(fx[0] === 'punch' && fx[1] === 'slowzoom', 'the AI effects were not applied: ' + fx);
  expect(await page.inputValue('#aeLook') === 'warm', 'the AI look was not applied');
  await page.locator('#aeShotList input[data-f="text"]').nth(1).fill('Over here');
  const out = await downloadOf(page, async () => {
    await page.click('#aeRenderBtn');
    await page.waitForSelector('#downloadVideoBtn:not([disabled])', { timeout: 60000 });
    await page.click('#downloadVideoBtn');
  }, 90000);
  expect(magic(out.buf, 0x1a, 0x45, 0xdf, 0xa3), 'download is not a WebM video');
  expect(out.buf.length > 5000, 'video is suspiciously small: ' + out.buf.length);
}, { timeout: 150000 });

test('clip-forge: talk to yourself joins two takes into one video', 'clip-forge.html', async (page) => {
  const clip = fs.readFileSync(path.join(FIX, 'clip.webm'));
  await page.click('#cloneBox summary');
  await page.setInputFiles('#cloneInputA', { name: 'take-1.webm', mimeType: 'video/webm', buffer: clip });
  await page.waitForFunction(() => /✓/.test(document.querySelector('#cloneHintA').textContent), null, { timeout: 30000 });
  await page.setInputFiles('#cloneInputB', { name: 'take-2.webm', mimeType: 'video/webm', buffer: clip });
  await page.waitForSelector('#cloneOptions', { state: 'visible', timeout: 30000 });
  await page.fill('#cloneOffset', '1');
  const out = await downloadOf(page, async () => {
    await page.click('#cloneRenderBtn');
    await page.waitForSelector('#downloadVideoBtn:not([disabled])', { timeout: 60000 });
    await page.click('#downloadVideoBtn');
  }, 90000);
  expect(magic(out.buf, 0x1a, 0x45, 0xdf, 0xa3), 'download is not a WebM video');
  expect(out.buf.length > 5000, 'video is suspiciously small: ' + out.buf.length);
  await page.click('#cloneToAeBtn');
  await page.waitForFunction(() => /1 clip measured/.test(document.querySelector('#aeStatus').textContent), null, { timeout: 60000 });
}, { timeout: 150000 });

test('clip-forge: layers, keyframes and a colour grade render into the video', 'clip-forge.html', async (page) => {
  const clip = fs.readFileSync(path.join(FIX, 'clip.webm'));
  await page.setInputFiles('#videoInput', { name: 'main.webm', mimeType: 'video/webm', buffer: clip });
  await page.waitForSelector('#tlWrap', { state: 'visible', timeout: 30000 });
  // A picture layer and a text layer on their own tracks.
  await page.setInputFiles('#lyImageInput', path.join(FIX, 'text-1.png'));
  await page.click('#lyTextBtn');
  await page.fill('#lyEditor textarea[data-f="text"]', 'Hello layers');
  expect(await page.locator('#tlTracks .tl-row').count() === 3, 'expected 3 timeline tracks (text, picture, main video)');
  // Keyframes: at 0 s on the left, at 1.5 s on the right; halfway it is in between.
  await page.click('#lyEditor [data-act="addkf"]');
  await page.evaluate(() => { const v = document.getElementById('sourceVideo'); v.currentTime = 1.5; return new Promise(r => v.addEventListener('seeked', r, { once: true })); });
  await page.click('#lyEditor [data-act="addkf"]');
  await page.locator('#lyEditor input[data-p="x"]').fill('80');
  expect(await page.locator('#lyKfs .ly-kf').count() === 2, 'expected two keyframes');
  const mid = await page.evaluate(() => { const kfs = [{ t: 0, x: 20, ease: 'linear' }, { t: 2, x: 80 }]; return ClipLayers.valuesAt({ keyframes: kfs }, 1).x; });
  expect(Math.abs(mid - 50) < 0.01, 'keyframes should interpolate to 50 halfway, got ' + mid);
  // A black and white grade turns the preview grey.
  await page.selectOption('#grPreset', 'bw');
  expect(await page.locator('#grList .gr-row').count() === 3, 'the black and white look should add 3 adjustments');
  await page.waitForTimeout(300);
  const grey = await page.evaluate(() => {
    const c = document.getElementById('stageCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let diff = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { diff += Math.abs(d[i] - d[i + 1]) + Math.abs(d[i + 1] - d[i + 2]); n++; }
    return { shown: getComputedStyle(c).display !== 'none', diff: diff / n };
  });
  expect(grey.shown, 'the edit preview is not shown');
  expect(grey.diff < 4, 'the black and white grade did not make the preview grey (colour difference ' + grey.diff.toFixed(1) + ')');
  const out = await downloadOf(page, async () => {
    await page.click('#renderBtn');
    await page.waitForSelector('#downloadVideoBtn:not([disabled])', { timeout: 60000 });
    await page.click('#downloadVideoBtn');
  }, 90000);
  expect(magic(out.buf, 0x1a, 0x45, 0xdf, 0xa3), 'download is not a WebM video');
  expect(out.buf.length > 5000, 'video is suspiciously small: ' + out.buf.length);
}, { timeout: 150000 });

test('clip-forge: caption styles and the per-app safe zone show in the preview and render', 'clip-forge.html', async (page) => {
  const clip = fs.readFileSync(path.join(FIX, 'clip.webm'));
  await page.setInputFiles('#videoInput', { name: 'main.webm', mimeType: 'video/webm', buffer: clip });
  await page.waitForSelector('#tlWrap', { state: 'visible', timeout: 30000 });
  // Picking an app turns the safe-zone guide (and the live preview) on.
  await page.selectOption('#aspectSelect', '9:16');
  await page.selectOption('#safeZoneApp', 'reels');
  expect(await page.isChecked('#safeZoneCheckbox'), 'choosing an app should switch the safe-zone guide on');
  await page.fill('#captionTextInput', 'Watch this amazing trick');
  await page.selectOption('#captionPositionInput', 'middle');
  await page.click('#addCaptionBtn');
  // Yellow pixels in the middle of the preview: none with the dark box, plenty once the key word turns yellow.
  const yellow = () => page.waitForTimeout(300).then(() => page.evaluate(() => {
    const c = document.getElementById('stageCanvas'), d = c.getContext('2d').getImageData(0, c.height * 0.3, c.width, c.height * 0.4).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 190 && d[i + 2] < 140) n++;
    return n;
  }));
  const before = await yellow();
  await page.selectOption('#captionsList .cap-style', 'highlight');
  const after = await yellow();
  expect(after > before + 200, 'the highlight style did not draw a yellow key word (' + before + ' -> ' + after + ' yellow pixels)');
  const out = await downloadOf(page, async () => {
    await page.click('#renderBtn');
    await page.waitForSelector('#downloadVideoBtn:not([disabled])', { timeout: 60000 });
    await page.click('#downloadVideoBtn');
  }, 90000);
  expect(magic(out.buf, 0x1a, 0x45, 0xdf, 0xa3), 'download is not a WebM video');
  expect(out.buf.length > 5000, 'video is suspiciously small: ' + out.buf.length);
}, { timeout: 150000 });

test('website-builder: AI site has a shared design and downloads as a tidy ZIP', 'website-builder.html', async (page) => {
  await page.fill('#brief', 'Sunrise Bakery is a neighbourhood bakery in Nairobi.');
  await page.click('#draftBtn');
  await page.waitForFunction(() => /READY/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 60000 });
  await page.fill('#zipSiteUrl', 'sunrisebakery.co.ke');
  const out = await downloadOf(page, () => page.click('#downloadZipBtn'));
  expect(magic(out.buf, 0x50, 0x4b, 0x03, 0x04), 'download is not a ZIP');
  const files = await page.evaluate(async b64 => { const zip = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(zip.files)) o[n] = await zip.file(n).async('string'); return o; }, out.buf.toString('base64'));
  ['index.html', 'menu.html', 'contact.html', 'style.css'].forEach(n => expect(files[n], n + ' missing from the ZIP (has ' + Object.keys(files).join(', ') + ')'));
  expect(/--primary:#b4530f/.test(files['style.css']), 'shared style.css does not carry the planned colours');
  expect(/Sitemap: https:\/\/sunrisebakery\.co\.ke\/sitemap\.xml/.test(files['robots.txt'] || ''), 'robots.txt missing or does not point at the sitemap');
  expect(/<loc>https:\/\/sunrisebakery\.co\.ke\/<\/loc>/.test(files['sitemap.xml'] || '') && /<loc>https:\/\/sunrisebakery\.co\.ke\/menu\.html<\/loc>/.test(files['sitemap.xml']), 'sitemap.xml does not list the pages');
  ['index.html', 'menu.html'].forEach(n => {
    expect(/<link rel="stylesheet" href="style.css">/.test(files[n]), n + ' does not link style.css');
    expect(/class="site-header"/.test(files[n]) && /class="site-footer"/.test(files[n]) && /<main>/.test(files[n]), n + ' lacks the shared header, footer or main');
    expect(/href="contact.html"/.test(files[n]), n + ' navigation does not link the contact page');
  });
}, { setup: ctx => fakeAi(ctx, body => /information architect/.test(body.systemPrompt) ? JSON.stringify(SITE_PLAN) : SITE_PAGE) });

test('website-builder: a pasted price list becomes a page in the menu, and a photo is swapped for another of the same subject', 'website-builder.html', async (page) => {
  await page.fill('#brief', 'Sunrise Bakery is a neighbourhood bakery in Nairobi.');
  await page.click('#draftBtn');
  await page.waitForFunction(() => /READY/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 60000 });
  await page.click('#priceListBtn');
  await page.fill('#priceText', 'BREAD\nSourdough ..... KSh 450\nstone baked, <b>800 g</b>\nRye loaf\tKSh 380\n\nCakes\nChocolate cake from KSh 1,900\nWedding cake on request');
  expect(/4 prices found/.test(await page.textContent('#priceSeen')), 'the preview says: ' + await page.textContent('#priceSeen'));
  await page.fill('#priceTitle', 'Our prices');
  await page.click('#priceMake');
  const pages = await page.evaluate(() => generatedPagesForTest().map(p => ({ slug: p.slug, html: p.html })));
  const prices = pages.find(p => p.slug === 'prices');
  expect(prices, 'no price page, only ' + pages.map(p => p.slug).join(', '));
  expect(/<h1>Our prices<\/h1>/.test(prices.html) && /<h2>BREAD<\/h2>/.test(prices.html) && /<b>KSh 1,900<\/b>|<b>from KSh 1,900<\/b>/.test(prices.html) && /<b>on request<\/b>/.test(prices.html), 'heading, groups or prices are missing');
  expect(/&lt;b&gt;800 g/.test(prices.html), 'pasted text was not escaped');
  expect(!/Real sourdough/.test(prices.html) && /class="site-header"/.test(prices.html) && /class="site-footer"/.test(prices.html), 'the page should have the site header and footer and nothing else of the home page');
  expect(pages.every(p => (p.html.match(/href="prices\.html"/g) || []).length === 2), 'every page should link the prices once in the menu and once in the footer');
  await page.fill('#priceText', 'Sourdough KSh 500');
  await page.click('#priceMake');
  expect(await page.evaluate(() => { const p = generatedPagesForTest(); return p.length === 4 && /KSh 500/.test(p.find(x => x.slug === 'prices').html) && !/KSh 450/.test(p.find(x => x.slug === 'prices').html); }), 'a new list should replace the old one');
  await page.click('#undoBlockBtn'); await page.click('#undoBlockBtn');
  expect(await page.evaluate(() => generatedPagesForTest().length === 3 && !/prices\.html/.test(generatedPagesForTest()[0].html)), 'Undo should take the price page away again');
  await page.evaluate(() => [...document.querySelectorAll('#pageTabs button')].find(b => b.textContent === 'Home').click());
  const src = () => page.evaluate(() => /<img[^>]*src="([^"]*)"/.exec(generatedPagesForTest()[0].html)[1]);
  const first = await src(); expect(/wikimedia/.test(first), 'the page has no library photo: ' + first.slice(0, 80));
  await page.click('#photosBtn');
  await page.click('#photoSwap button');
  await page.waitForFunction(() => /New photo/.test(document.querySelector('#canvasNote').textContent));
  const second = await src(); expect(second !== first && /wikimedia/.test(second), 'the photo did not change');
  expect(await page.evaluate(u => { const l = MigaPhotoList; return l.photos.bread.concat(l.photos.cake, l.photos.breakfast).some(p => u.includes(p)); }, second), 'the new photo is not of the same subject: ' + second);
  await page.click('#undoBlockBtn');
  expect(await src() === first, 'Undo did not bring the old photo back');
}, { setup: ctx => fakeAi(ctx, body => /information architect/.test(body.systemPrompt) ? JSON.stringify(SITE_PLAN) : SITE_PAGE.replace('</section></main>', '<img src="{{STOCK:bread,bakery}}" alt="Loaf of bread"></section></main>')) });

test('website-builder: a photographed menu fills the price list, with offers, Book buttons and all photos of a subject', 'website-builder.html', async (page) => {
  await page.click('#priceListBtn');
  // A menu on slightly yellow paper, held a little askew, with the shadow of a hand over one corner; the prices stand in a column of their own.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 1000; const g = c.getContext('2d'); g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 1200, 1000); g.translate(20, 14); g.rotate(.006); g.fillStyle = '#2b2320';
    g.font = 'bold 60px Georgia, serif'; g.fillText('Pizza', 120, 150); g.font = '42px Georgia, serif';
    [['Margherita', '95 kr'], ['Funghi', '105 kr'], ['Quattro Stagioni', '125 kr']].forEach((r, i) => { g.fillText(r[0], 120, 250 + i * 85); g.fillText(r[1], 900, 250 + i * 85); });
    g.font = 'bold 60px Georgia, serif'; g.fillText('Drinks', 120, 620); g.font = '42px Georgia, serif';
    [['Lemonade', '35 kr'], ['Coffee', '30 kr']].forEach((r, i) => { g.fillText(r[0], 120, 720 + i * 85); g.fillText(r[1], 900, 720 + i * 85); });
    const s = g.createLinearGradient(500, 300, 1200, 1000); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.5)'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = s; g.fillRect(0, 0, 1200, 1000); return c.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#menuPhoto', { name: 'menu.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForFunction(() => /Done|could not|No text/.test(document.querySelector('#menuSay').textContent), null, { timeout: 90000 });
  const read = await page.inputValue('#priceText'), seen = await page.evaluate(() => MigaPriceList.parse(document.querySelector('#priceText').value).map(g => g.title + ':' + g.items.map(i => i.name + '=' + i.price).join(',')).join('|'));
  expect(seen === 'Pizza:Margherita=95 kr,Funghi=105 kr,Quattro Stagioni=125 kr|Drinks:Lemonade=35 kr,Coffee=30 kr', 'the menu was read as ' + seen + ' from ' + JSON.stringify(read));
  // an offer: the star in the list, and a new price after an arrow
  await page.click('#priceSeen [data-offer]'); expect(/^★ Margherita/m.test(await page.inputValue('#priceText')), 'the star does not mark the line');
  await page.click('#priceSeen [data-offer]'); expect(!/★/.test(await page.inputValue('#priceText')), 'the star does not go away again');
  await page.fill('#priceText', 'Hair\nHaircut 45 € → 35 €\nColour <b> from 80 €');
  await page.fill('#priceOffer', 'This week'); await page.fill('#priceUntil', '2999-01-31');
  await page.check('#priceBook'); await page.fill('#priceBookTo', 'nonsense'); await page.click('#priceMake');
  expect(/Write an e-mail/.test(await page.textContent('#canvasNote')), 'a booking address that goes nowhere should be refused');
  await page.fill('#priceBookTo', '+46 70 123 45 67'); await page.click('#priceMake');
  const html = () => page.evaluate(() => generatedPagesForTest().find(p => p.slug === 'prices').html);
  let out = await html();
  expect(/class="mb-tag">This week</.test(out) && /<s>45 €<\/s><b>35 €<\/b>/.test(out) && (out.match(/class="mb-tag"/g) || []).length === 1, 'the offer is not on the page');
  expect(/href="https:\/\/wa\.me\/46701234567\?text=Haircut"/.test(out) && (out.match(/class="mb-book"/g) || []).length === 2 && /Colour &lt;b&gt;/.test(out), 'the Book buttons are not right');
  // the finished page: the offer shows until its last day and then takes itself away
  const shown = async doc => { const p = await page.context().newPage(); await p.setContent(doc, { waitUntil: 'domcontentloaded' }); const r = await p.evaluate(() => { const li = document.querySelector('.mb-prices li'); return { tag: !!li.querySelector('.mb-tag'), price: li.querySelector('b').textContent, old: !!li.querySelector('s') }; }); await p.close(); return r; };
  let r = await shown(out); expect(r.tag && r.price === '35 €' && r.old, 'before the last day it shows ' + JSON.stringify(r));
  r = await shown(out.replace('2999-01-31', '2020-01-31')); expect(!r.tag && r.price === '45 €' && !r.old, 'after the last day it shows ' + JSON.stringify(r));
  // all photos of a subject side by side
  await page.evaluate(() => { const p = generatedPagesForTest()[0], u = MigaPhotoList.photos.bread[0]; p.html = p.html.replace(/<img\b[^>]*>/gi, '').replace(/<\/header>/i, '</header><img src="' + MigaPhotoList.base + u + '/1280px-' + u.split('/').pop() + '" alt="Loaf of bread">'); [...document.querySelectorAll('#pageTabs button')][0].click(); });
  await page.click('#photosBtn'); await page.click('.photo-all'); await page.waitForSelector('.photo-choose button.now');
  expect(await page.locator('.photo-choose button').count() > 10, 'only ' + await page.locator('.photo-choose button').count() + ' photos to choose from');
  await page.locator('.photo-choose button').nth(3).click();
  await page.waitForFunction(() => { const p = generatedPagesForTest()[0]; return p.html.includes('/1280px-' + MigaPhotoList.photos.bread[3].split('/').pop()); }, null, { timeout: 5000 });
  await page.click('#undoBlockBtn');
  expect(await page.evaluate(() => generatedPagesForTest()[0].html.includes(MigaPhotoList.photos.bread[0])), 'Undo did not bring the old photo back');
});

test('coloring-forge: colour a page on the screen, undo, and put it with the pages to print', 'coloring-forge.html', async (page) => {
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 800); x.lineWidth = 6; x.strokeRect(100, 100, 200, 200); x.strokeRect(300, 100, 200, 200);
    window.painted = null; ColoringPaint.open({ cv: c }, { name: 'test', done: k => { window.painted = k; } });
  });
  await page.waitForFunction(() => document.querySelector('dialog[open] .cp-stage') && ColoringPaint.size[0]);
  const at = (fx, fy) => page.evaluate(([a, b]) => { const s = { w: ColoringPaint.size[0], h: ColoringPaint.size[1] }, p = ColoringPaint.pixel(Math.round(s.w * a), Math.round(s.h * b)); return Array.from(p).slice(0, 3); }, [fx, fy]);
  const white = c => c.every(v => v > 240);
  const box = await page.locator('dialog[open] .cp-stage').boundingBox(), view = await page.evaluate(() => { const v = ColoringPaint.view(), s = ColoringPaint.size; return { v: { x: v.x, y: v.y, k: v.k }, s: { w: s[0], h: s[1] } }; });
  const tap = (fx, fy) => page.mouse.click(box.x + view.v.x + view.s.w * fx * view.v.k, box.y + view.v.y + view.s.h * fy * view.v.k);
  await tap(200 / 600, 200 / 800); await page.waitForTimeout(300);
  expect(!white(await at(200 / 600, 200 / 800)), 'the tapped square is not coloured');
  expect(white(await at(400 / 600, 200 / 800)) && white(await at(50 / 600, 600 / 800)), 'the colour ran out of the lines');
  expect(await page.evaluate(() => ColoringPaint.isWall(Math.round(ColoringPaint.size[0] / 6), Math.round(ColoringPaint.size[1] / 4))), 'the black line is gone');
  await page.click('dialog[open] [data-act=undo]'); expect(white(await at(200 / 600, 200 / 800)), 'undo did not take the colour away');
  await tap(200 / 600, 200 / 800); await page.waitForTimeout(300);
  await page.click('dialog[open] [data-act=done]');
  await page.waitForFunction(() => window.painted, null, { timeout: 10000 }).catch(() => {}); // the dialog closes a moment after the click
  expect(await page.evaluate(() => !!painted && painted.getContext('2d').getImageData(painted.width / 3 | 0, painted.height / 4 | 0, 1, 1).data.slice(0, 3).some(v => v < 240)), 'the coloured page was not handed back');
});

test('cad-forge: furniture goes to scale against the wall, warns when it is in the way, and is in the list and the DXF', 'cad-forge.html', async (page) => {
  const load = f => page.setInputFiles('#openJsonInput', { name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) });
  const room = { app: 'cad-forge', version: 1, name: 'Room', walls: [['a', 0, 0, 5000, 0], ['b', 5000, 0, 5000, 4000], ['c', 5000, 4000, 0, 4000], ['d', 0, 4000, 0, 0]].map(w => ({ id: w[0], x1: w[1], y1: w[2], x2: w[3], y2: w[4], kind: 'ext' })), openings: [{ id: 'o1', wallId: 'c', type: 'door', offset: 2500, width: 900, height: 2100, sill: 0, flip: 0 }], rooms: [], furniture: [] };
  await load(room);
  await page.waitForFunction(() => document.querySelectorAll('#plan [data-x], #plan path').length > 0);
  await page.click('[data-tool=furniture]'); await page.click('[data-piece=sofa3]');
  // the plan's own coordinates: where 2500,700 mm is on the screen
  const spot = (x, y) => page.evaluate(([a, b]) => { const s = document.querySelector('#plan'), m = s.getScreenCTM(); return { x: a * m.a + m.e, y: b * m.d + m.f }; }, [x, y]);
  const p = await spot(2500, 700); await page.mouse.click(p.x, p.y);
  const still = await spot(2500, 700); expect(Math.abs(still.y - p.y) < 2 && Math.abs(still.x - p.x) < 2, 'the plan jumped when the sofa was placed');
  const values = () => page.evaluate(() => ({ w: +document.querySelector('#pFW').value, d: +document.querySelector('#pFD').value, r: +document.querySelector('#pFR').value }));
  const v = await values(); expect(v.w === 2200 && v.d === 950 && v.r === 0, 'the sofa is ' + JSON.stringify(v));
  expect(!/⚠/.test(await page.textContent('#props')), 'a free sofa should not be warned about: ' + await page.textContent('#props'));
  const from = await spot(2500, 700), to = await spot(2500, 3400);
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x, from.y + 30, { steps: 3 }); await page.mouse.move(to.x, to.y, { steps: 5 }); await page.mouse.up();
  expect(Math.round((await values()).r) === 180, 'the back should turn to the other wall, it is turned ' + (await values()).r);
  await page.waitForFunction(() => /⚠/.test(document.querySelector('#hud').textContent));
  await page.click('[data-tab=materials]');
  expect(/2200 × 950/.test(await page.textContent('#bomTable')), 'the sofa is not in the material list');
  await page.click('[data-tab=drawings]');
  const dxf = (await downloadOf(page, () => page.click('#dxfBtn'))).buf.toString();
  expect(/FURNITURE/.test(dxf), 'no FURNITURE layer in the DXF');
});

test('cad-forge: walk through the rooms, check for a wheelchair, keep an own piece, and draw over a photo at the right scale', 'cad-forge.html', async (page) => {
  const load = f => page.setInputFiles('#openJsonInput', { name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(f)) });
  // two rooms side by side: a wide door from outside into A, a 700 mm door between A and B
  const wall = w => ({ id: w[0], x1: w[1], y1: w[2], x2: w[3], y2: w[4], kind: w[5] || 'ext' }), door = (id, wallId, offset, width) => ({ id, wallId, type: 'door', offset, width, height: 2100, sill: 0, flip: 0 });
  const house = (between) => ({ app: 'cad-forge', version: 1, name: 'Two', walls: [['a', 0, 0, 4000, 0], ['b', 4000, 0, 8000, 0], ['c', 8000, 0, 8000, 4000], ['d', 8000, 4000, 4000, 4000], ['e', 4000, 4000, 0, 4000], ['f', 0, 4000, 0, 0], ['g', 4000, 0, 4000, 4000, 'int']].map(wall), openings: [door('o1', 'f', 2000, 1000), door('o2', 'g', 2000, between)], rooms: [{ x: 2000, y: 1000, name: 'Hall' }, { x: 6000, y: 1000, name: 'Study' }], furniture: [] });
  await load(house(700)); await page.click('#chairBtn');
  await page.waitForFunction(() => /Study/.test(document.querySelector('#chairBox').textContent));
  let said = await page.textContent('#chairBox'); expect(/800 mm wide: 1/.test(said) && /cannot get into: Study/.test(said) && !/Hall/.test(said), 'with a 700 mm door it says: ' + said);
  await load(house(800)); await page.waitForFunction(() => /every room/.test(document.querySelector('#chairBox').textContent), null, { timeout: 5000 }).catch(() => {});
  said = await page.textContent('#chairBox'); expect(/every room/.test(said), 'with an 800 mm door it says: ' + said);
  await page.click('#chairBtn');
  // walking: through the door from the hall to the study, but not through the wall
  await page.click('#walkBtn'); await page.waitForSelector('#walkPad:not([hidden])');
  const go = async (x, y, a, ms) => { await page.evaluate(([x, y, a]) => { CadExtras.walker.x = x; CadExtras.walker.y = y; CadExtras.walker.a = a; }, [x, y, a]); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(ms); await page.keyboard.up('ArrowUp'); return page.evaluate(() => CadExtras.walker.x); };
  await page.evaluate(() => document.querySelector('#view3d').focus());
  expect(await go(3000, 600, 0, 1800) < 3750, 'you can walk through a wall');
  await page.evaluate(() => { CadExtras.walker.x = 3000; CadExtras.walker.y = 2000; CadExtras.walker.a = 0; }); await page.keyboard.down('w');
  await page.waitForFunction(() => document.querySelector('#walkWhere').textContent === 'Study', null, { timeout: 15000 }).catch(() => {}); await page.keyboard.up('w');
  expect(await page.textContent('#walkWhere') === 'Study', 'the door does not let you through, you are in ' + await page.textContent('#walkWhere'));
  await page.click('#walkBtn'); expect(await page.isHidden('#walkPad') && !(await page.$('#walker')), 'walking does not stop');
  // an own piece: in the list, in the plan, in the material list, and still there after a reload
  await page.click('[data-tool=furniture]'); await page.click('#ownNew'); await page.fill('#ownName', 'Loom'); await page.fill('#ownW', '1450'); await page.fill('#ownD', '1200'); await page.fill('#ownH', '1300'); await page.click('#ownPiece button');
  const spot = (x, y) => page.evaluate(([a, b]) => { const s = document.querySelector('#plan'), m = s.getScreenCTM(); s.scrollIntoView({ block: 'center' }); const k = s.getScreenCTM(); return { x: a * k.a + k.e, y: b * k.d + k.f }; }, [x, y]);
  let p = await spot(6000, 2500); await page.mouse.click(p.x, p.y);
  expect(/Loom/.test(await page.textContent('#props')), 'the own piece has no name in the plan');
  await page.click('[data-tab=materials]'); expect(/Loom[^]*1450 × 1200/.test(await page.textContent('#bomTable')), 'the own piece is not in the material list'); await page.click('[data-tab=model]');
  await page.waitForTimeout(500); await page.reload(); await page.click('[data-tool=furniture]');
  expect(/Loom/.test(await page.textContent('#furniturePick')) && /Loom/.test(await page.evaluate(() => localStorage.getItem('cad-forge-model') || JSON.stringify(localStorage))), 'the own piece is gone after a reload');
  await page.click('[data-tool=select]');
  // a photo with a wall of 600 pixels that is 6 metres long
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#000'; g.fillRect(100, 100, 600, 14); return c.toDataURL().split(',')[1]; });
  await page.click('#photoBtn'); await page.setInputFiles('#photoFile', { name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await page.waitForSelector('#photoTools:not([hidden])');
  page.once('dialog', d => d.accept('6,00'));
  const inPhoto = (x, y) => page.evaluate(([x, y]) => { const f = CadExtras.photo; return [f.x + f.w * x / 800, f.y + f.h * y / 600]; }, [x, y]);
  p = await spot(...await inPhoto(100, 107)); await page.mouse.click(p.x, p.y); p = await spot(...await inPhoto(700, 107)); await page.mouse.click(p.x, p.y);
  await page.waitForFunction(() => CadExtras.photo.w > 7800 && CadExtras.photo.w < 8200, null, { timeout: 5000 }).catch(() => {});
  const wide = await page.evaluate(() => CadExtras.photo.w); expect(Math.abs(wide - 8000) < 120, 'the photo should be 8 m wide, it is ' + wide + ' mm');
  await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => !!CadExtras.photo && !!document.querySelector('#plan image'), null, { timeout: 8000 });
});

test('website-builder: a site loaded from a multi-site ZIP keeps its design and settings', 'website-builder.html', async (page) => {
  await page.setInputFiles('#loadPageInput', path.join(FIX, 'two-sites.zip'));
  await page.waitForSelector('#zipSitePicker:not([hidden]) button', { timeout: 15000 });
  const sites = await page.$$eval('#zipSitePicker button', bs => bs.map(b => b.textContent));
  expect(sites.join(',') === 'Bakery,Garage', 'site picker shows ' + sites.join(','));
  await page.click('#zipSitePicker button:has-text("Bakery")');
  await page.waitForSelector('#zipSitePicker form.zip-details input[name=name]');
  expect(await page.inputValue('#zipSitePicker input[name=name]') === 'Test Bakery', 'details form is not pre-filled from settings.js');
  await page.fill('#zipSitePicker input[name=name]', 'Fixture Bakery');
  await page.click('#zipSitePicker button[type=submit]');
  await page.waitForFunction(() => /LOADED · 2 pages/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 15000 });
  const tabs = await page.$$eval('#pageTabs button', bs => bs.map(b => b.textContent));
  expect(tabs.join(',') === 'Home,Our story', 'tabs are ' + tabs.join(','));
  const out = await downloadOf(page, () => page.click('#downloadZipBtn'));
  expect(magic(out.buf, 0x50, 0x4b, 0x03, 0x04), 'download is not a ZIP');
  const files = await page.evaluate(async b64 => { const zip = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(zip.files)) if (!zip.files[n].dir) o[n] = await zip.file(n).async('string'); return o; }, out.buf.toString('base64'));
  ['index.html', 'about.html', 'style.css'].forEach(n => expect(files[n], n + ' missing from the ZIP (has ' + Object.keys(files).join(', ') + ')'));
  expect(/\.brand\{color:var\(--primary\)\}/.test(files['style.css']), 'the site CSS was not carried into style.css');
  expect(/--primary:#123456/.test(files['style.css']), 'the colours from settings.js were not applied');
  expect(Object.keys(files).some(n => /^images\/.+\.svg$/.test(n)), 'the logo picture was not exported to images/');
  expect(/<span data-site="name">Fixture Bakery<\/span>/.test(files['index.html']) && /<span data-site="name">Fixture Bakery<\/span>/.test(files['about.html']), 'the business name from the details form was not applied to every page');
  expect(/<title>Fixture Bakery \| Home<\/title>/.test(files['index.html']), 'the page title still has the old name');
  expect(/href="tel:\+46701234567"/.test(files['index.html']), 'the phone link was not set from settings.js');
  expect(!/var SITE =/.test(files['index.html']), 'settings.js code was left in the page');
  expect(/url\("images\/hero\.jpg"\)/.test(files['style.css']), 'a picture not added yet should keep its images/ slot in style.css');
});

test('website-builder: Check & fix repairs a weak page, Undo restores it, the style panel restyles text', 'website-builder.html', async (page) => {
  await page.setInputFiles('#loadPageInput', path.join(FIX, 'weak-page.html'));
  await page.waitForFunction(() => /LOADED/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 15000 });
  await page.click('#healthBtn');
  const before = +(await page.textContent('#healthScore'));
  expect(before <= 40, 'the weak page scored ' + before);
  await page.fill('#ghRepo', 'someone/fixit-site');
  await page.click('#healthFixBtn');
  await page.waitForFunction(b => +document.querySelector('#healthScore').textContent > b, before, { timeout: 5000 });
  const html = await page.$eval('#codePane', e => e.value);
  expect(/<html lang="en"/.test(html), 'page language was not set');
  expect(/name="viewport"/.test(html), 'viewport was not added');
  expect((html.match(/<h1\b/g) || []).length === 1, 'still more than one h1');
  expect(/<h3\b[^>]*>Opening hours<\/h3>/.test(html), 'the skipped heading level was not repaired');
  expect(/alt="Bathroom renovation"/.test(html), 'the picture did not get a description from its file name');
  expect(/<meta name="description" content="Fixit Plumbing repairs leaks/.test(html), 'meta description was not written from the page text');
  expect(/<link rel="canonical" href="https:\/\/someone\.github\.io\/fixit-site\/weak-page\.html">/.test(html), 'canonical link was not added from the GitHub repo');
  expect(await page.isEnabled('#healthAiBtn'), '"Ask the AI" should be offered for the vague link');
  await page.click('#undoBlockBtn');
  expect(!/name="viewport"/.test(await page.$eval('#codePane', e => e.value)), 'Undo did not take the fixes back');
  await page.click('#editModeBtn');
  const frame = page.frameLocator('#preview');
  await frame.locator('p[data-miga-edit]').first().waitFor();
  await frame.locator('p').first().click();
  await page.waitForSelector('#stylePanel:not([hidden])');
  await page.$eval('#stSize', e => { e.value = '22'; e.dispatchEvent(new Event('input')); });
  await page.click('#stylePanel [data-align="center"]');
  await page.waitForFunction(() => /<p style="font-size: 22px; text-align: center;">Fixit Plumbing repairs/.test(document.querySelector('#codePane').value), null, { timeout: 5000 });
  expect(!/data-miga-(selected|edit)/.test(await page.$eval('#codePane', e => e.value)), 'edit-mode markers leaked into the page');
});

test('website-builder: the industry and style start step reaches the AI planner', 'website-builder.html', async (page) => {
  await page.click('#industryChips [data-value="restaurant"]');
  await page.click('#styleChips [data-value="luxury"]');
  await page.fill('#brief', 'Sunrise Bakery is a neighbourhood bakery in Nairobi.');
  await page.click('#draftBtn');
  await page.waitForFunction(() => /READY/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 60000 });
  expect(/Type of business: Restaurant or café/.test(plannerBrief) && /Visual style the owner picked: Luxury/.test(plannerBrief), 'the planner did not get the start-step choices: ' + plannerBrief.slice(-200));
}, { setup: ctx => fakeAi(ctx, body => { if (/information architect/.test(body.systemPrompt)) { plannerBrief = JSON.stringify(body); return JSON.stringify(SITE_PLAN); } return SITE_PAGE; }) });
let plannerBrief = '';

// What a careless AI writes: reviews, ratings, contact details and prices nobody gave it.
const LYING_PAGE = '<title>Bella Forno</title>\n<main><section class="hero"><div class="container"><h1>Pizza</h1><p>Baked at 450 degrees.</p><div class="trust"><span>★ 4.9 from 350+ foodies</span><span>✓ Kids welcome</span></div><img src="{{STOCK:pizza,oven}}" alt="Pizza"><img src="{{STOCK:zeppelin}}" alt="Airship"><img src="{{STOCK:unicycle}}" alt="Unicycle"><a class="btn" href="tel:+4618123456">Call us</a><a class="btn" id="mailus" href="mailto:<mark class="todo">Email address</mark>?subject=Hi">Mail us</a><form action="mailto:<mark class="todo">Email address</mark>" enctype="text/plain"><input name="n"></form></div></section>' +
  '<section class="section section-dark"><div class="container"><div class="grid"><article class="card"><h3>Margherita</h3><p class="muted">Tomato and basil</p><p class="price">145 kr</p></article><article class="card"><h3>Lunch</h3><p>Lunch deal 99 kr</p></article><article class="card"><h3>Diavola</h3><p><mark class="todo">Price of Margherita</mark></p><p>Only a 10-minute walk from the station</p></article></div></div></section>' +
  '<section class="section" id="reviews"><h2>Warm words</h2><figure class="card testimonial"><blockquote>“Best crust in town!”</blockquote><figcaption>Eva</figcaption></figure></section>' +
  '<section class="section"><ul class="info-list"><li><strong>Call</strong> <a href="tel:+4618123456">+46 18 12 34 56</a></li><li><strong>Write</strong> hej@bellaforno.se</li><li><strong>Monday</strong> 11:00 – 14:00</li></ul></section></main>';
test('website-builder: invented facts are taken out, the owner fills in the real ones, cards on dark bands can be read and no picture is empty', 'website-builder.html', async (page, ctx) => {
  await ctx.route(/commons\.wikimedia\.org/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(/zeppelin/.test(r.request().url()) ? { query: { pages: { 1: { index: 1, title: 'File:Zeppelin (Unsplash).jpg', imageinfo: [{ mime: 'image/jpeg', width: 3000, height: 2000, thumburl: 'https://upload.wikimedia.org/x/1280px-Zeppelin.jpg' }] } } } } : {}) }));
  await ctx.route(/(upload|thumb)\.wikimedia\.org/, r => r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(FIX, 'gps-photo.jpg')) }));
  await page.fill('#brief', 'Pizza restaurant Bella Forno in Uppsala. Lunch deal 99 kr.'); await page.click('#draftBtn');
  const ready = () => page.waitForFunction(() => /READY/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 30000 }); await ready();
  const site = () => page.evaluate(() => generatedPagesForTest().map(p => /<main[\s\S]*<\/main>/.exec(p.html)[0]).join('\n')); let html = await site();
  expect(!/4\.9|foodies|Best crust|Warm words|hej@bella|123456|12 34 56|145 kr|11:00|minute walk/.test(html), 'an invented fact is still on the site: ' + (/.{30}(4\.9|foodies|Best crust|Warm words|hej@bella|123456|12 34 56|145 kr|11:00).{20}/.exec(html) || [])[0]);
  expect(/99 kr/.test(html) && /450 degrees/.test(html) && /Kids welcome/.test(html), 'a true fact was taken out');
  const pics = await page.evaluate(() => [...generatedPagesForTest()[0].html.matchAll(/<img[^>]* src="([^"]*)/g)].map(m => [m[1].slice(0, 60), MigaPhotoList.photos.pizza.some(p => m[1].includes(p))])).then(l => l.slice(-3));
  expect(pics[0][1], 'the pizza photo is not from the hand-picked list: ' + pics[0][0]); expect(/Zeppelin/.test(html), 'a rare subject was not searched for'); expect(/^data:image\/svg/.test(pics[2][0]), 'no drawing where no photo exists: ' + pics[2][0]);
  const names = await page.$$eval('#factRows input', i => i.map(x => x.dataset.name)); expect(['Phone number', 'Email address', 'Price of Margherita', 'Price of Diavola', 'Opening hours: Monday'].every(n => names.includes(n)), 'facts asked for: ' + names.join(', '));
  const cards = await page.evaluate(async () => { const f = document.createElement('iframe'); document.body.append(f); await new Promise(r => { f.onload = r; f.srcdoc = generatedPagesForTest()[0].html; }); const c = f.contentDocument.querySelector('.section-dark .card'), cs = e => f.contentWindow.getComputedStyle(e); const o = [cs(c).backgroundColor, cs(c.querySelector('h3')).color, cs(c.querySelector('.muted')).color]; f.remove(); return o; });
  expect(cards[1] !== cards[0] && !/255, 255, 255/.test(cards[1] + cards[2]), 'white text on a white card: ' + cards.join(' '));
  await page.fill('#factRows input[data-name="Phone number"]', '+46 70 111 22 33'); await page.click('#factsFill'); html = await site();
  expect(/href="tel:\+46701112233"/.test(html) && /class="btn" href="tel:\+46701112233"|href="tel:\+46701112233"[^>]*class="btn"/.test(html), 'the phone number is not on the site');
  expect(!/subject=Hi"|&gt;Mail us|enctype="text\/plain"&gt;/.test(html) && /<form action="mailto:" enctype="text\/plain" data-todo-action="Email address">/.test(html), 'a note inside a link or form broke the page: ' + (/<a class="btn" id="mailus[\s\S]{0,330}/.exec(html) || [html.slice(0, 900)])[0]);
  await page.click('#factsDrop'); html = await site(); expect(!/data-fact|data-todo/.test(html) && /Margherita/.test(html) && await page.isHidden('#factsPanel'), 'notes are left after leaving them out');
  const out = await downloadOf(page, () => page.click('#downloadZipBtn'));
  const inZip = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); return [Object.keys(z.files).filter(n => /^images\/.*jpe?g$/.test(n)).length, /wikimedia/.test(await z.file('index.html').async('string'))]; }, out.buf.toString('base64'));
  expect(inZip[0] >= 1 && !inZip[1], 'the download does not carry its own photo: ' + inZip);
}, { setup: ctx => fakeAi(ctx, body => /information architect/.test(body.systemPrompt) ? JSON.stringify(SITE_PLAN) : LYING_PAGE) });

test('cartoon-forge: an AI answer that comes in two parts is read to the end', 'cartoon-forge.html', async (page) => {
  await page.fill('#brief', 'A fox finds a lamp.'); await page.click('#generateBtn');
  await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => /THE-LAST-LINE/.test(f.srcdoc || '')), null, { timeout: 15000 });
}, { setup: ctx => fakeAi(ctx, () => '<!DOCTYPE html><html><body><h1>The fox</h1><canvas></canvas>' + '<p>Scene with the lamp</p>'.repeat(30) + '<b>THE-LAST-LINE</b></body></html>') });
for (const atlas of ['weapons', 'surgery', 'medicine', 'castle', 'invention', 'space']) test(atlas + '-atlas: the guide text is complete and buttons do not stumble over it', atlas + '-atlas.html', async (page) => {
  await page.waitForTimeout(400); const text = await page.evaluate(() => { const b = document.querySelector('main button'); if (b) b.click(); return document.body.innerText; }); expect(!/", "/.test(text), 'the guide shows broken text');
});
test('circuit-forge: the share button copies a link and does not fail', 'circuit-forge.html', async (page) => {
  await page.click('#linkBtn'); await page.waitForFunction(() => /[#?]./.test(location.href), null, { timeout: 5000 });
});
test('form-forge: the example questions are on lines of their own', 'form-forge.html', async (page) => {
  const hint = await page.$eval('textarea[placeholder*="|"]', t => t.placeholder); expect(hint.split('\n').length > 2 && !hint.includes('\\n'), 'the example is on one line: ' + hint);
});

test('website-builder: a busy AI is asked again, finished pages survive a failure and the missing one can be written later', 'website-builder.html', async (page, ctx) => {
  let plans = 0, tries = 0, halves = 0, hung = 0, down = true;
  await ctx.route(/migabuilder-gemini/, async route => {
    const sys = JSON.parse(route.request().postData() || '{}').systemPrompt || '', send = (status, text) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(status === 200 ? { candidates: [{ content: { parts: inTwo(text) } }] } : { error: { code: status, message: 'This model is currently experiencing high demand.' } }) });
    if (/information architect/.test(sys)) { plans++; return plans === 1 ? send(503) : plans === 2 ? send(503) : plans === 3 ? send(200, '{"siteName": "Sun') : send(200, 'Here is the plan:\n' + JSON.stringify(SITE_PLAN) + '\nEnjoy!'); }
    if (/This page: "Menu"/.test(sys) && down) { tries++; return send(503); }
    if (/This page: "Home"/.test(sys) && !hung++) return; // never answers
    if (/This page: "Contact"/.test(sys) && !halves++) return send(200, '<title>Contact</title>\n<meta name="description" content="Find us" class'); return send(200, SITE_PAGE);
  });
  await page.evaluate(() => { window.MIGA_AI_WAITS = [50, 50]; window.MIGA_AI_LIMIT = 1500; }); await page.fill('#brief', 'Sunrise Bakery in Nairobi.'); await page.click('#draftBtn');
  await page.waitForFunction(() => /READY/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 30000 });
  const tabs = () => page.$$eval('#pageTabs button', b => b.map(x => x.textContent).join()); expect(plans === 4 && tries >= 3, 'plan asked ' + plans + ' times, menu ' + tries);
  expect(await tabs() === 'Home,Contact' && await page.isVisible('#missingPages') && /Menu/.test(await page.textContent('#missingNames')), 'finished pages were lost: ' + await tabs());
  expect(/very busy/.test(await page.textContent('#errorBox')), 'the message does not help: ' + await page.textContent('#errorBox'));
  expect(halves === 2 && await page.evaluate(() => /Real sourdough/.test(generatedPagesForTest()[1].html)), 'a page that stopped half way was not asked for again');
  down = false; await page.click('#missingBtn'); await page.waitForFunction(() => /3 pages/.test(document.querySelector('#titleBlockRight').textContent), null, { timeout: 15000 });
  expect(await tabs() === 'Home,Menu,Contact' && await page.isHidden('#missingPages'), 'the missing page was not added in its place: ' + await tabs());
});

for (const tool of ['website-builder', 'cartoon-forge', 'game-forge', 'app-forge', 'logo-forge', 'slide-forge']) test(tool + ': opens with the question, the AI settings are folded away and open when a key is needed', tool + '.html', async (page) => {
  expect(await page.isHidden('#provider') && await page.isVisible('.ai-settings summary'), 'the AI settings are not folded'); await page.click('.ai-settings summary'); await page.selectOption('#provider', 'openai'); expect(await page.isVisible('#apiKey'), 'no key field');
  await page.click('.ai-settings summary'); await page.selectOption('#provider', 'anthropic', { force: true }).catch(() => {});
  const over = await page.evaluate(() => { const b = document.querySelector('.miga-bar'); return b && getComputedStyle(b).position; }); expect(over !== 'fixed', 'the toolbar still floats over the page');
});

const APP = bug => '<!DOCTYPE html><html><head><title>Tally</title></head><body><div class="app"><header class="app-header"><div class="app-title"><span class="logo">➕</span><h1>Tally</h1></div></header><div class="card"><button class="btn btn-primary" id="inc">Add one</button> <span id="n">0</span></div></div><script>' + (bug ? 'missingFunction();' : '') + 'let n=0;document.getElementById("inc").onclick=()=>{document.getElementById("n").textContent=++n};</' + 'script></body></html>';
test('app-forge: a broken app is fixed automatically and downloads as an installable ZIP', 'app-forge.html', async (page) => {
  await page.fill('#appName', 'Tally');
  await page.fill('#appBrief', 'A counter with one big button.');
  await page.click('#generateBtn');
  await page.waitForFunction(() => !document.querySelector('#downloadBtn').disabled, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  expect(/checked and fixed/.test(await page.textContent('#statusBox')), 'the startup error was not caught and fixed');
  const out = await downloadOf(page, () => page.click('#downloadBtn'));
  expect(magic(out.buf, 0x50, 0x4b, 0x03, 0x04), 'download is not a ZIP');
  const files = await page.evaluate(async b64 => { const zip = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(zip.files)) o[n] = n.endsWith('.png') ? 'png' : await zip.file(n).async('string'); return o; }, out.buf.toString('base64'));
  ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png'].forEach(n => expect(files[n], n + ' missing from the ZIP'));
  expect(/id="miga-ui"/.test(files['index.html']), 'the app does not include the Miga UI kit');
  expect(!/missingFunction/.test(files['index.html']), 'the downloaded app still has the bug');
  expect(JSON.parse(files['manifest.json']).name === 'Tally', 'manifest has the wrong name');
}, { expectErrors: /missingFunction/, setup: (() => { let calls = 0; return ctx => { calls = 0; return fakeAi(ctx, () => APP(++calls === 1)); }; })() });

test('app-forge: Try it on my phone sends the app to a phone, which runs it', 'app-forge.html', async (page, ctx) => {
  await page.fill('#appName', 'Tally'); await page.fill('#appBrief', 'A counter with one big button.');
  await page.click('#generateBtn');
  await page.waitForFunction(() => !document.querySelector('#phoneBtn').disabled, null, { timeout: 60000 });
  await page.click('#phoneBtn'); await page.waitForSelector('#phoneInvite input', { timeout: 20000 });
  const url = await page.inputValue('#phoneInvite input');
  const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c);
  const p = await c.newPage(); await p.goto(url);
  await p.waitForFunction(() => /Tally/.test((document.getElementById('tryFrame') || {}).srcdoc || ''), null, { timeout: 40000 });
  const fr = p.frameLocator('#tryFrame'); await fr.locator('#inc').click(); await fr.locator('#inc').click();
  expect(await fr.locator('#n').textContent() === '2', 'the app should run on the phone');
  await c.close();
}, { setup: async ctx => { await fakeLink(ctx); await fakeAi(ctx, () => APP(false)); }, timeout: 120000 });

test('utility-forge: the JSON viewer finds the broken line, formats and downloads; Base64, JWT and lorem ipsum work', 'utility-forge.html', async (page) => {
  await page.fill('#jsonInput', '{"name": "Alex",\n "tags": ["a", "b",]\n}');
  await page.click('#jsonFormat');
  expect(/line 2/.test(await page.textContent('#jsonStatus')), 'the JSON error does not name line 2: ' + await page.textContent('#jsonStatus'));
  await page.fill('#jsonInput', '{"b":1,"a":{"city":"Gothenburg","list":[1,2,{"deep":true}]}}');
  await page.click('#jsonSort');
  await page.fill('#jsonSearch', 'gothen');
  await page.waitForSelector('#jsonTree mark');
  const out = await downloadOf(page, () => page.click('#jsonDownload'));
  const json = out.buf.toString('utf8');
  expect(out.name === 'formatted.json' && json.startsWith('{\n  "a": {') && JSON.parse(json).a.list[2].deep === true, 'formatted JSON is wrong:\n' + json);
  await page.click('.card[data-mode="encode"]');
  await page.fill('#encInput', 'Hej världen 👋');
  await page.click('#encRun');
  const b64 = await page.inputValue('#encOutput');
  await page.click('#encSwap'); await page.selectOption('#encOp', 'b64d'); await page.click('#encRun');
  expect(await page.inputValue('#encOutput') === 'Hej världen 👋', 'Base64 did not round-trip UTF-8 text: ' + b64);
  const enc = s => Buffer.from(JSON.stringify(s)).toString('base64url');
  await page.selectOption('#encOp', 'jwt');
  await page.fill('#encInput', enc({ alg: 'HS256', typ: 'JWT' }) + '.' + enc({ sub: '42', name: 'Alex', exp: 1000 }) + '.sig');
  await page.click('#encRun');
  expect(/"name": "Alex"/.test(await page.inputValue('#encOutput')) && /expired/.test(await page.textContent('#jwtOut')), 'the JWT payload or expiry is not shown');
  await page.fill('#encInput', 'data:text/plain;base64,' + Buffer.from('hello file').toString('base64'));
  const file = await downloadOf(page, () => page.click('#b64ToFile'));
  expect(file.name === 'decoded.txt' && file.buf.toString() === 'hello file', 'Base64 to file is wrong: ' + file.name);
  await page.click('.card[data-mode="lorem"]');
  await page.fill('#lorCount', '4'); await page.selectOption('#lorUnit', 'p'); await page.selectOption('#lorFormat', 'html'); await page.click('#lorRun');
  const lor = (await downloadOf(page, () => page.click('#lorDownload'))).buf.toString();
  expect(lor.startsWith('<p>Lorem ipsum dolor sit amet') && (lor.match(/<p>/g) || []).length === 4, 'lorem ipsum HTML is wrong:\n' + lor.slice(0, 200));
  expect(/^[0-9a-f-]{36}$/m.test(await page.textContent('#uuidOut')), 'no UUIDs generated');
  await page.click('.card[data-mode="time"]');
  await page.fill('#tsInput', '1700000000'); await page.click('#tsRun');
  expect((await page.textContent('#tsOut')).includes('2023-11-14T22:13:20.000Z'), 'Unix timestamp converted wrongly');
});

test('palette-forge: a photo gives its main colours, the gradient downloads as a 1920×1080 PNG, the shadow CSS is copied', 'palette-forge.html', async (page) => {
  await page.setInputFiles('#photoInput', path.join(FIX, 'small-photo.png'));
  await page.waitForFunction(() => /main colors/.test(document.getElementById('photoStatus').textContent));
  const cols = await page.$$eval('#swatches .swatch-hex', els => els.map(e => e.textContent));
  expect(cols.length === 5 && cols.every(c => /^#[0-9A-F]{6}$/.test(c)), 'the photo did not give 5 colours: ' + cols.join(' '));
  expect(await page.$$eval('#grStops .gr-stop', r => r.length) === 5, 'the gradient did not take the photo colours');
  await page.selectOption('#grType', 'conic');
  expect((await page.textContent('#grCss')).includes('conic-gradient(from 135deg'), 'gradient CSS is wrong: ' + await page.textContent('#grCss'));
  const png = await downloadOf(page, () => page.click('#grPng'));
  expect(png.name === 'gradient.png' && magic(png.buf, 0x89, 0x50, 0x4e, 0x47) && png.buf.readUInt32BE(16) === 1920 && png.buf.readUInt32BE(20) === 1080, 'the gradient is not a 1920×1080 PNG');
  await page.click('#shPresets [data-p="inset"]');
  expect(/box-shadow: inset 0px 4px 12px 0px rgba\(22, 32, 43, 0\.3\);/.test(await page.textContent('#shCss')), 'shadow CSS is wrong: ' + await page.textContent('#shCss'));
});

test('everyday-forge: the loan and savings calculators give the textbook answers and download their tables', 'everyday-forge.html', async (page) => {
  await page.click('.tab[data-mode="finance"]');
  await page.selectOption('#finCur', 'USD');
  await page.fill('#lnAmount', '200000'); await page.fill('#lnRate', '6'); await page.fill('#lnYears', '30');
  // Amounts are formatted for the browser's language, so compare the digits only.
  const digits = async sel => (await page.textContent(sel)).replace(/[^\d]/g, '');
  expect((await digits('#lnKpis')).startsWith('119910'), 'a 200,000 loan at 6% for 30 years should cost $1,199.10 a month: ' + await page.textContent('#lnKpis'));
  const loan = (await downloadOf(page, () => page.click('#lnCsv'))).buf.toString();
  const rows = loan.trim().split('\n');
  expect(rows.length === 31 && rows[30].startsWith('30,') && rows[30].endsWith(',0.00'), 'the loan schedule should end with nothing owed after 30 years:\n' + rows.slice(-2).join('\n'));
  await page.fill('#lnExtra', '200');
  expect(/Interest saved/.test(await page.textContent('#lnKpis')), 'an extra payment does not show the interest saved');
  await page.click('.fsub[data-f="save"]');
  await page.fill('#svStart', '1000'); await page.fill('#svMonthly', '0'); await page.fill('#svRate', '10'); await page.fill('#svYears', '10'); await page.selectOption('#svComp', '1');
  expect((await digits('#svKpis')).startsWith('2594'), '1,000 at 10% a year for 10 years should grow to $2,594: ' + await page.textContent('#svKpis'));
  const sav = (await downloadOf(page, () => page.click('#svCsv'))).buf.toString();
  expect(sav.startsWith('Year,Put in,Interest earned,Balance\n1,1000.00,100.00,1100.00'), 'the savings table is wrong:\n' + sav.slice(0, 120));
  await page.click('.fsub[data-f="margin"]');
  await page.fill('#mgCost', '60'); await page.selectOption('#mgMode', 'margin'); await page.fill('#mgValue', '40'); await page.fill('#mgVat', '25');
  const mg = await page.textContent('#mgKpis');
  expect(/100[.,]00/.test(mg) && /125[.,]00/.test(mg) && /66[.,]7 %/.test(mg), 'a 40% margin on a cost of 60 should be a price of 100 (125 with VAT), markup 66.7%: ' + mg);
});

test('markdown-forge: the toolbar formats text, the preview updates, Word-style HTML becomes Markdown, .md and .html download', 'markdown-forge.html', async (page) => {
  await page.evaluate(() => { try { localStorage.removeItem('miga-markdown-doc'); } catch (e) {} });
  await page.fill('#mdInput', '# Shopping list\n\nBuy milk');
  await page.evaluate(() => { const t = document.getElementById('mdInput'); t.focus(); t.setSelectionRange(t.value.length - 4, t.value.length); });
  await page.click('[data-md="bold"]');
  expect((await page.inputValue('#mdInput')).endsWith('Buy **milk**'), 'Bold did not wrap the selection: ' + await page.inputValue('#mdInput'));
  await page.press('#mdInput', 'End'); await page.press('#mdInput', 'Enter'); await page.click('[data-md="task"]'); await page.type('#mdInput', 'Bread');
  await page.click('[data-md="table"]');
  expect(await page.$eval('#mdPreview', p => !!p.querySelector('h1#shopping-list') && !!p.querySelector('strong') && !!p.querySelector('input[type=checkbox]') && !!p.querySelector('table th')), 'the preview is missing the heading, bold, task or table');
  const md = await downloadOf(page, () => page.click('#mdDownloadMd'));
  expect(md.name === 'shopping-list.md' && md.buf.toString().includes('- [ ] Bread') && md.buf.toString().includes('| Column 1 |'), 'the .md download is wrong: ' + md.name + '\n' + md.buf.toString().slice(0, 200));
  await page.click('#mdMore');
  const html = (await downloadOf(page, () => page.click('#mdDownloadHtml'))).buf.toString();
  expect(/^<!doctype html>/.test(html) && html.includes('<title>Shopping list</title>') && html.includes('<strong>milk</strong>') && html.includes('.md-body'), 'the HTML page is wrong:\n' + html.slice(0, 300));
  const conv = await page.evaluate(() => window.MarkdownForge.htmlToMd('<h2>Plan</h2><p>Some <b>bold</b> and a <a href="https://example.com">link</a>.</p><ul><li>One</li><li>Two</li></ul><table><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></table>'));
  expect(conv.includes('## Plan') && conv.includes('**bold**') && conv.includes('[link](https://example.com)') && /-\s+One/.test(conv) && conv.includes('| A | B |'), 'HTML to Markdown is wrong:\n' + conv);
  const safe = await page.evaluate(() => window.MarkdownForge.toHtml('<img src=x onerror="alert(1)"><script>alert(2)</script>'));
  expect(!/onerror|<script/i.test(safe), 'the preview lets scripts through: ' + safe);
});

test('cipher-forge: every code round-trips, Crack it finds a shift, a link opens ready to decode, a picture and a password-locked photo message download', 'cipher-forge.html', async (page) => {
  const res = await page.evaluate(() => {
    const C = window.CipherForge, msg = 'Meet me at the tree house at four', o = { shift: 7, keyword: 'lemon', rails: 3 }, bad = [];
    for (const c of ['caesar', 'rot13', 'atbash', 'vigenere', 'a1z26', 'morse', 'keypad', 'binary', 'reverse', 'railfence']) {
      const e = C.encode(c, msg, o), d = C.decode(c, e, o);
      if (e === msg || d.toUpperCase() !== msg.toUpperCase()) bad.push(c + ': ' + e + ' → ' + d);
    }
    return { bad, caesar: C.encode('caesar', 'Hello, World!', { shift: 3 }), morse: C.encode('morse', 'SOS'), crack: C.crack(C.encode('caesar', msg, { shift: 11 }))[0] };
  });
  expect(!res.bad.length, 'codes that do not round-trip:\n' + res.bad.join('\n'));
  expect(res.caesar === 'Khoor, Zruog!' && res.morse === '... --- ...', 'wrong codes: ' + res.caesar + ' / ' + res.morse);
  expect(res.crack.cipher === 'caesar' && res.crack.shift === 11 && res.crack.text === 'Meet me at the tree house at four', 'Crack it did not find shift 11: ' + JSON.stringify(res.crack));
  await page.fill('#input', 'Hello friend'); await page.check('#shareKey');
  const url = await page.evaluate(() => window.CipherForge.shareUrl());
  await page.goto('about:blank'); await page.goto(url); await page.waitForTimeout(500);
  expect((await page.textContent('#output')).trim() === 'Hello friend', 'the shared link did not decode: ' + await page.textContent('#output'));
  await page.selectOption('#cipher', 'pigpen'); await page.click('[data-mode="encode"]'); await page.fill('#input', 'ABC');
  expect(await page.$$eval('#output svg', s => s.length) === 3, 'Pigpen did not draw three symbols');
  const pic = await downloadOf(page, () => page.click('#pictureBtn'));
  expect(pic.name === 'secret-message.png' && magic(pic.buf, 0x89, 0x50, 0x4E, 0x47), 'the picture is not a PNG: ' + pic.name);
  await page.setInputFiles('#hidePhoto', path.join(FIX, 'small-photo.png'));
  await page.fill('#hideMsg', 'The key is under the mat'); await page.fill('#hidePass', 'tiger');
  const hidden = await downloadOf(page, () => page.click('#hideBtn'));
  expect(magic(hidden.buf, 0x89, 0x50, 0x4E, 0x47) && hidden.name.endsWith('-secret.png'), 'the photo with the hidden message is not a PNG: ' + hidden.name);
  const tmp = path.join(os.tmpdir(), 'cipher-secret.png'); fs.writeFileSync(tmp, hidden.buf);
  await page.setInputFiles('#revealPhoto', tmp); await page.fill('#revealPass', 'wrong'); await page.click('#revealBtn');
  await page.waitForFunction(() => /Wrong password/.test(document.getElementById('stegoStatus').textContent), null, { timeout: 15000 });
  await page.fill('#revealPass', 'tiger'); await page.click('#revealBtn');
  await page.waitForFunction(() => document.getElementById('revealOut').textContent === 'The key is under the mat', null, { timeout: 15000 });
});

test('coloring-forge: AI page, tracing, Chinese stroke order, paint by numbers, maze and cover make pages, and the book downloads as one PDF', 'coloring-forge.html', async (page, ctx) => {
  const png = fs.readFileSync(path.join(FIX, 'small-photo.png')).toString('base64');
  let prompt = '';
  // Free AI pictures are off, so "Describe it" uses a Gemini key saved in Picture Forge.
  await ctx.route(/generativelanguage\.googleapis\.com/, async route => {
    const body = JSON.parse(route.request().postData() || '{}');
    prompt = (body.contents && body.contents[0].parts[0].text) || '';
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: png } }] } }] }) });
  });
  const pages = () => page.evaluate(() => window.ColoringForge.pages.length);
  expect(await page.evaluate(() => document.querySelector('input[name=csrc]:checked').value) === 'library', 'the page should start on the picture library');
  await page.evaluate(() => localStorage.setItem('migaGeminiKey', 'test-key')); await page.reload();
  await page.waitForFunction(() => window.ColoringForge); await page.check('input[name=csrc][value=ai]');
  await page.fill('#colorPrompt', 'a smiling elephant'); await page.click('#colorMake');
  await page.waitForFunction(() => window.ColoringForge.pages.length === 1, null, { timeout: 30000 });
  expect(/coloring book page/.test(prompt) && prompt.includes('a smiling elephant'), 'the AI prompt is wrong: ' + prompt);
  // The AI picture is turned into pure black and white.
  const grey = await page.evaluate(() => { const c = window.ColoringForge.pages[0].cv, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 40 && d[i] < 215 && d[i] === d[i + 1]) n++; return n / (d.length / 4); });
  expect(grey < 0.02, 'the AI page is not black and white (' + (grey * 100).toFixed(1) + '% grey)');
  await page.click('#addBtn');
  await page.click('[data-tab="trace"]'); await page.selectOption('#traceKind', 'upper'); await page.click('#traceMake');
  await page.waitForFunction(() => window.ColoringForge.pages.length >= 2, null, { timeout: 15000 });
  const tracePages = await pages(); await page.click('#addBtn');
  await page.click('[data-tab="hanzi"]'); await page.selectOption('#hanSet', 'han:numbers'); await page.click('#hanMake');
  await page.waitForFunction(() => /Practice sheet ready/.test(document.getElementById('hanProgress').textContent), null, { timeout: 60000 });
  expect(!/no stroke data/.test(await page.textContent('#hanProgress')), 'stroke order did not load: ' + await page.textContent('#hanProgress'));
  await page.click('#addBtn');
  await page.click('[data-tab="paint"]'); await page.setInputFiles('#paintPhoto', path.join(FIX, 'small-photo.png')); await page.selectOption('#paintColors', '6'); await page.click('#paintMake');
  await page.waitForFunction(() => /colours and \d+ areas/.test(document.getElementById('paintProgress').textContent), null, { timeout: 60000 });
  const used = +(await page.textContent('#paintProgress')).match(/(\d+) colours/)[1];
  expect(used >= 2 && used <= 6 && await pages() === 2, 'paint by numbers made ' + used + ' colours / ' + await pages() + ' pages');
  await page.click('[data-tab="maze"]'); await page.click('#mazeMake');
  const sol = await page.evaluate(() => { const F = window.ColoringForge, m = F.makeMaze(10, 12, Math.random), p = F.solveMaze(m); return p[0] === 0 && p[p.length - 1] === 119; });
  expect(sol && await pages() === 2, 'the maze or its answer page is missing');
  const mazePng = await downloadOf(page, () => page.click('#pngBtn'));
  expect(magic(mazePng.buf, 0x89, 0x50, 0x4E, 0x47) && mazePng.buf.length > 20000, 'the maze PNG is wrong: ' + mazePng.name);
  const before = await page.evaluate(() => window.ColoringForge.book.length);
  await page.click('[data-tab="cover"]'); await page.click('#coverMake'); await page.click('#addBtn');
  await page.waitForFunction(n => window.ColoringForge.book.length === n + 1, before, { timeout: 15000 });
  const total = before + 1;
  expect(total >= 1 + tracePages + 2, 'the book has only ' + total + ' pages');
  const pdf = await downloadOf(page, () => page.click('#pdfBtn'), 60000);
  const pdfPages = (pdf.buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  expect(ascii(pdf.buf, 0, '%PDF') && pdf.name === 'emma-coloring-book.pdf' && pdfPages === total, 'the book PDF is wrong: ' + pdf.name + ', ' + pdfPages + ' pages, expected ' + total);
});

test('coloring-forge: the picture library makes pages without AI (hand-drawn, bold, flag with colour guide, four to a page)', 'coloring-forge.html', async (page) => {
  await page.waitForFunction(() => /\d,\d{3} pictures/.test(document.getElementById('libCount').textContent), null, { timeout: 20000 });
  const total = +(await page.textContent('#libCount')).match(/([\d,]+) pictures/)[1].replace(',', '');
  expect(total >= 3000, 'the library has only ' + total + ' pictures');
  const made = () => page.evaluate(() => window.ColoringForge.pages.length && window.ColoringForge.pages[0].label);
  const ink = () => page.evaluate(() => { const c = window.ColoringForge.pages[0].cv, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 100) n++; return n / (d.length / 16); });
  await page.fill('#libSearch', 'lion'); await page.waitForTimeout(400);
  for (const style of ['hand', 'bold']) {
    await page.selectOption('#libStyle', style); await page.waitForTimeout(200);
    await page.click('#libGrid button >> nth=0');
    await page.waitForFunction(() => window.ColoringForge.pages.length === 1 && window.ColoringForge.pages[0].label === 'Lion', null, { timeout: 20000 });
    const k = await ink(); expect(k > 0.01 && k < 0.3, style + ' lion page has ' + (k * 100).toFixed(1) + '% ink');
  }
  // A flag gets a colour guide: the page must contain colour.
  await page.selectOption('#libStyle', 'all'); await page.fill('#libSearch', 'japan'); await page.waitForTimeout(400);
  await page.click('#libGrid button >> nth=0');
  await page.waitForFunction(() => window.ColoringForge.pages[0].label === 'Japan', null, { timeout: 20000 });
  const red = await page.evaluate(() => { const c = window.ColoringForge.pages[0].cv, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 90) n++; return n; });
  expect(red > 500, 'the flag page has no colour guide');
  await page.fill('#libSearch', ''); await page.selectOption('#libCat', '7'); await page.selectOption('#libPer', '4'); await page.waitForTimeout(400);
  await page.click('#libGrid button >> nth=2');
  await page.waitForFunction(() => / and more$/.test(window.ColoringForge.pages[0].label || ''), null, { timeout: 20000 });
  expect(/and more/.test(await made()), 'four-to-a-page did not work');
  const png = await downloadOf(page, () => page.click('#pngBtn'));
  expect(magic(png.buf, 0x89, 0x50, 0x4E, 0x47) && png.buf.length > 20000, 'the page PNG is wrong: ' + png.name);
});

test('chess-forge: lessons and puzzles are solvable, the coach answers and the game downloads as PGN', 'chess-forge.html', async (page) => {
  // Every lesson exercise and puzzle has a legal answer that does what it promises.
  const bad = await page.evaluate(() => window.ChessForge.verify());
  expect(bad.length === 0, 'puzzles or lessons without a working answer: ' + bad.join(', '));
  await page.click('[data-tab="puzzles"]');
  const pz = await page.$$eval('#pzGrid button', b => b.length);
  expect(pz >= 15, 'too few puzzles: ' + pz);
  await page.click('[data-tab="play"]');
  await page.selectOption('#gLevel', '3'); await page.selectOption('#gColor', 'w'); await page.click('#newGame');
  const tap = async sq => { await page.locator('#playBoard').scrollIntoViewIfNeeded(); await page.evaluate(() => document.getElementById('playBoard').scrollIntoView({ block: 'center' })); const r = await page.locator('#playBoard').boundingBox(); const f = 'abcdefgh'.indexOf(sq[0]), k = +sq[1] - 1; await page.mouse.click(r.x + (f + 0.5) * r.width / 8, r.y + (7 - k + 0.5) * r.height / 8); };
  await tap('e2'); await tap('e4');
  await page.waitForFunction(() => window.ChessForge.game.moves.length >= 2, null, { timeout: 90000 });
  await page.click('#adviceBtn'); await page.waitForFunction(() => /Best move/.test(document.getElementById('coach').textContent), null, { timeout: 90000 });
  await page.click('#feedbackBtn'); await page.waitForFunction(() => /Best move|Good|Inaccuracy|Mistake|Blunder/.test(document.querySelector('#coach .rate')?.textContent || ''), null, { timeout: 90000 });
  const out = await downloadOf(page, () => page.click('#pgnBtn'));
  const pgn = out.buf.toString('utf8');
  expect(out.name === 'chess-forge-game.pgn', 'unexpected file name ' + out.name);
  expect(/\[White "You"\]/.test(pgn) && /1\. e4 /.test(pgn), 'the PGN is missing the header or the first move: ' + pgn.slice(0, 200));
  const back = await page.evaluate(t => { const c = new window.Chess(); return c.load_pgn(t) ? c.history().length : -1; }, pgn);
  expect(back >= 2, 'the PGN cannot be read back');
});

test('timer-forge: presets build the right plan and cues, a sped-up Tabata finishes, and stopwatch laps download as CSV', 'timer-forge.html', async (page) => {
  await page.click('[data-preset=tabata]');
  const tab = await page.evaluate(() => ({ total: TimerForge.plan.total, work: TimerForge.plan.segs.filter(s => s.kind === 'work').length, ticks: TimerForge.cues.filter(c => c.type === 'tick').length }));
  expect(tab.total === 240 && tab.work === 8, 'Tabata should be 8 rounds in 4:00 with 10 s to get ready: ' + JSON.stringify(tab));
  expect(tab.ticks === 48, 'every part longer than 5 s should end with 3-2-1 ticks: ' + tab.ticks);
  await page.click('[data-preset=study45]');
  const study = await page.evaluate(() => TimerForge.cues.filter(c => c.type === 'minute').map(c => c.t));
  expect(JSON.stringify(study) === '[900,1800]', 'Study 45 min should beep at 15 and 30 minutes: ' + JSON.stringify(study));
  await page.click('[data-preset=tabata]');
  await page.click('#startBtn');
  await page.evaluate(() => TimerForge.speed(60));
  await page.waitForFunction(() => TimerForge.finished, null, { timeout: 15000 });
  expect(/Done/.test(await page.textContent('#phase')), 'no Done screen');
  await page.click('#mode-stopwatch');
  await page.click('#startBtn');
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(300); await page.click('#lapBtn'); }
  const csv = await downloadOf(page, () => page.click('#lapCsvBtn'));
  const lines = csv.buf.toString().trim().split('\n');
  expect(csv.name === 'timer-forge-laps.csv' && lines.length === 4 && lines[0].startsWith('lap,'), 'the laps CSV is wrong: ' + csv.buf.toString());
  // Race, one Finish button: 3 runners, 3 presses, then name the winner.
  await page.click('#resetBtn'); await page.click('#mode-race'); await page.click('#raceOne');
  await page.fill('#runners', 'Anna\nBen\nCarlos'); await page.dispatchEvent('#runners', 'change');
  await page.click('#startBtn');
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(150); await page.click('#finishBtn'); }
  expect(!(await page.evaluate(() => TimerForge.running)), 'the clock should stop when every runner has finished');
  await page.selectOption('select[data-fin="0"]', '2');
  // Race, a button per runner: Ben, then Anna, Carlos is still out.
  await page.click('#resetBtn'); await page.click('#raceEach'); await page.click('#startBtn');
  await page.waitForTimeout(150); await page.click('#runnerBtns [data-runner="1"]'); await page.waitForTimeout(150); await page.click('#runnerBtns [data-runner="0"]'); await page.click('#startBtn');
  const race = await downloadOf(page, () => page.click('#raceCsvBtn'));
  const rl = race.buf.toString().trim().split('\n');
  expect(race.name === 'timer-forge-race.csv' && /^1,Ben,\d+:\d\d\.\d\d,/.test(rl[1]) && /^2,Anna,/.test(rl[2]) && rl[3].startsWith('DNF,Carlos,'), 'the race CSV is wrong: ' + race.buf.toString().replace(/\n/g, ' / '));
  await page.evaluate(() => TimerForge.speed(1));
  // Relay: two teams of two, tap each team twice.
  await page.click('[data-preset=relay]'); await page.fill('#teams', 'Red: Anna, Ben\nBlue: Cleo, Dan'); await page.dispatchEvent('#teams', 'change');
  await page.click('#startBtn');
  for (const i of [0, 1, 1, 0]) { await page.waitForTimeout(120); await page.click('#runnerBtns [data-runner="' + i + '"]'); }
  const relay = await page.evaluate(() => TimerForge.raceRows().rows.map(r => r.name + ':' + r.splits.length));
  expect(JSON.stringify(relay) === '["Blue:2","Red:2"]', 'relay results are wrong: ' + JSON.stringify(relay));
  // Head starts: the later runners get their own start cues and a net time.
  await page.click('[data-preset=handicap]');
  const starts = await page.evaluate(() => TimerForge.cues.filter(c => c.type === 'go').map(c => c.t));
  expect(JSON.stringify(starts) === '[0,5,10,15]', 'head-start cues are wrong: ' + JSON.stringify(starts));
  // Circuit: 6 stations, everyone moves 5 times.
  await page.click('[data-preset=circuit]');
  expect(await page.evaluate(() => TimerForge.plan.segs.filter(s => s.name === 'Move').length) === 5, 'the circuit should have 5 moves');
  // Chess clock: the increment is added after a move.
  await page.click('[data-preset=blitz]'); await page.click('#chessB'); await page.waitForTimeout(300); await page.click('#chessA');
  const ch = await page.evaluate(() => ({ a: TimerForge.chess.a[0], act: TimerForge.chess.act }));
  expect(ch.act === 1 && ch.a > 302 && ch.a < 303, 'the chess clock is wrong: ' + JSON.stringify(ch));
  // Turn timer: Next passes the turn on.
  await page.click('[data-preset=board]'); await page.click('#turnNext'); await page.click('#turnNext');
  expect(await page.textContent('#turnWho') === 'Player 2', 'the turn timer did not move to Player 2');
});

test('chess-forge: two friends on one device with a chess clock, and the game downloads as PGN', 'chess-forge.html', async (page) => {
  await page.click('[data-tab="play"]');
  await page.selectOption('#gOpp', 'friend'); await page.selectOption('#gClock', '180+2'); await page.click('#newGame');
  expect(!(await page.isVisible('#levelLab')), 'the computer level should be hidden in a friend game');
  for (const m of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7']) expect(await page.evaluate(m => window.ChessForge.move(m), m), 'move ' + m + ' was refused');
  const g = await page.evaluate(() => ({ r: window.ChessForge.game.result, c: window.ChessForge.clock.state(), user: window.ChessForge.game.user }));
  expect(/White won by checkmate/.test(g.r), 'Scholar’s mate should end the game: ' + g.r);
  expect(g.c.started && g.c.done && g.c.t.w > 184000 && g.c.t.w < 186500, 'White should have 3 min plus three 2-second increments: ' + JSON.stringify(g.c));
  const out = await downloadOf(page, () => page.click('#pgnBtn'));
  expect(/Qxf7#/.test(out.buf.toString('utf8')), 'the PGN is missing the mate');
  // Running out of time ends the game.
  await page.click('#newGame'); await page.evaluate(() => window.ChessForge.move('d4'));
  await page.evaluate(() => { const c = window.ChessForge.clock, s = c.state(); s.t.b = 300; c.load(s); c.resume(); });
  await page.waitForFunction(() => /ran out of time/.test(window.ChessForge.game.result || ''), null, { timeout: 5000 });
});

test('go-forge: two friends play a capture game with a clock', 'go-forge.html', async (page) => {
  await page.click('[data-tab="play"]');
  await page.selectOption('#gOpp', 'friend'); await page.selectOption('#gMode', 'capture'); await page.selectOption('#gClock', '300+5'); await page.uncheck('#optWarn');
  await page.click('#newGame');
  for (const m of ['E5', 'E6', 'D6', 'A1', 'F6', 'A2', 'E7']) await page.evaluate(m => window.__goForge.playUser(m), m);
  const g = await page.evaluate(() => ({ over: window.__goForge.game.over, r: window.__goForge.game.result, c: window.__goForge.clock.state(), n: window.__goForge.game.moves.length }));
  expect(g.n === 7 && g.over && /Black captured 1 stone/.test(g.r), 'Black should win the capture game: ' + JSON.stringify(g));
  expect(g.c.done && g.c.t[1] > 309000, 'Black should have 5 min plus three 5-second increments: ' + JSON.stringify(g.c.t));
  const sgf = await downloadOf(page, () => page.click('#sgfBtn'));
  expect(/;B\[/.test(sgf.buf.toString('utf8')), 'the SGF has no moves');
});

test('meet-forge: raised hands join the speaker queue, the talk timer runs and the speakers download as CSV', 'meet-forge.html', async (page) => {
  await page.fill('#displayName', 'Teacher');
  await page.click('#newMeeting'); await page.waitForTimeout(300);
  await page.click('#speakBtn');
  await page.fill('#spAddName', 'Carla'); await page.press('#spAddName', 'Enter');
  await page.evaluate(() => window.fakeJitsi.listeners.raiseHandUpdated({ id: 'a1', handRaised: true }));
  await page.click('#spEveryone');
  const q = await page.evaluate(() => window.MeetSpeakers.state.queue.map(x => x.name));
  expect(JSON.stringify(q) === '["Carla","Ana","Teacher","Ben"]', 'the queue is wrong: ' + JSON.stringify(q));
  await page.check('#spChat'); await page.selectOption('#spTalk', '60');
  await page.click('#spNext'); await page.waitForTimeout(1200);
  const now = await page.evaluate(() => window.MeetSpeakers.current);
  expect(now.name === 'Carla' && now.left < 59.5 && now.left > 55, 'Carla should be speaking with about a minute left: ' + JSON.stringify(now));
  await page.click('#spNext');
  expect((await page.evaluate(() => window.fakeJitsi.chat)).length === 2, 'two "now speaking" chat messages should be sent');
  await page.click('.sp-log summary');
  const csv = await downloadOf(page, () => page.click('#spCsv'));
  const lines = csv.buf.toString().trim().split('\n');
  expect(csv.name === 'speakers.csv' && lines.length === 2 && /^"Carla",1,60,/.test(lines[1]), 'the speakers CSV is wrong: ' + csv.buf.toString());
}, { setup: ctx => ctx.route(/meet\.jit\.si\/external_api/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.JitsiMeetExternalAPI=function(){const me=this;window.fakeJitsi={listeners:{},chat:[]};me.addListener=(n,f)=>{window.fakeJitsi.listeners[n]=f};me.getParticipantsInfo=()=>[{participantId:"a1",displayName:"Ana"},{participantId:"b2",displayName:"Ben"}];me.executeCommand=(c,m)=>{if(c==="sendChatMessage")window.fakeJitsi.chat.push(m)};me.dispose=()=>{}}' })) });

test('meet-forge: breakout rooms open with topics, share everyone out and the timer calls them back', 'meet-forge.html', async (page) => {
  await page.fill('#displayName', 'Teacher');
  await page.click('#newMeeting'); await page.waitForTimeout(300);
  await page.click('#breakBtn');
  await page.selectOption('#brRooms', '2'); await page.selectOption('#brMins', '3');
  await page.fill('#brTopics', 'Party ideas\nBudget');
  await page.click('#brStart');
  await page.waitForFunction(() => window.MeetBreakout.running, null, { timeout: 5000 });
  const rooms = await page.evaluate(() => Object.values(window.fakeJitsi.rooms).filter(r => !r.isMainRoom).map(r => r.name + ':' + Object.keys(r.participants).length));
  expect(JSON.stringify(rooms) === '["Party ideas:2","Budget:1"]', 'the rooms or the sharing out are wrong: ' + JSON.stringify(rooms));
  const left = await page.evaluate(() => window.MeetBreakout.running.left);
  expect(left > 170 && left <= 180, 'the room timer should start at 3 minutes: ' + left);
  await page.click('#brMore');
  expect((await page.evaluate(() => window.MeetBreakout.running.left)) > 230, '+1 min did not add a minute');
  await page.evaluate(() => window.MeetBreakout.callBack('back'));
  const main = await page.evaluate(() => Object.keys(window.fakeJitsi.rooms.main.participants).length);
  expect(main === 3 && !(await page.evaluate(() => window.MeetBreakout.running)), 'everyone should be back in the main room: ' + main);
}, { setup: ctx => ctx.route(/meet\.jit\.si\/external_api/, r => r.fulfill({ contentType: 'text/javascript', body: 'window.JitsiMeetExternalAPI=function(){const me=this;const F=window.fakeJitsi={listeners:{},cmds:[],rooms:{main:{id:"main",jid:"main@x",name:"Main",isMainRoom:true,participants:{a:{displayName:"Ana"},b:{displayName:"Ben"},c:{displayName:"Cy"}}}}};let k=0;me.addListener=(n,f)=>{F.listeners[n]=f};me.getParticipantsInfo=()=>[];me.listBreakoutRooms=()=>Promise.resolve(F.rooms);me.executeCommand=(c,a)=>{F.cmds.push([c,a]);if(c==="addBreakoutRoom"){k++;F.rooms["r"+k]={id:"r"+k,jid:"r"+k+"@x",name:a,isMainRoom:false,participants:{}}}if(c==="autoAssignToBreakoutRooms"){const ps=Object.entries(F.rooms.main.participants);F.rooms.main.participants={};const rs=Object.values(F.rooms).filter(r=>!r.isMainRoom);ps.forEach(([id,p],i)=>{rs[i%rs.length].participants[id]=p})}if(c==="closeBreakoutRoom"){const r=F.rooms[a];Object.assign(F.rooms.main.participants,r.participants);r.participants={}}if(c==="removeBreakoutRoom"){for(const key in F.rooms)if(F.rooms[key].jid===a)delete F.rooms[key]}};me.dispose=()=>{}}' })) });

test('calendar-forge: shift hours per week and month, and find-a-time answers with times come back as links', 'calendar-forge.html', async (page, ctx) => {
  await page.evaluate(() => { document.getElementById('shHoursBox').open = true; });
  await page.selectOption('#shPreset', { index: 0 }); await page.fill('#shStart', '2027-01-04'); await page.fill('#shWeeks', '8');
  const sum = await page.textContent('#shHoursSum');
  expect(/^224 hours in 28 shifts/.test(sum) && /28 hours a week/.test(sum) && /128/.test(await page.textContent('#shHours')), 'hours: ' + sum);
  await page.click('.pl-tab[data-pl=find]'); await page.fill('#fdFrom', '2027-01-11'); await page.fill('#fdTo', '2027-01-13'); await page.fill('#fdTimes', '18:00, 9.30'); await page.click('#fdLink');
  const link = await page.inputValue('#fdUrl');
  const answer = async (name, picks) => { const q = await ctx.newPage(); await q.goto(link); const bx = await q.$$('#fdBoxes input');
    expect(bx.length === 6, 'should be 3 days x 2 times, got ' + bx.length); await q.fill('#fdName', name); for (const i of picks) await bx[i].check(); await q.click('#fdSend'); const v = await q.inputValue('#fdMine'); await q.close(); return v; };
  const a1 = await answer('Ana', [3, 5]), a2 = await answer('Bo', [3]);
  expect(/\?findans=/.test(a1), 'the answer is not a link: ' + a1);
  await page.goto(a1); await page.goto(a2); await page.waitForTimeout(300);
  const res = await page.textContent('#fdResult');
  expect(/Bo’s answer was added/.test(res) && /2 answers/.test(res) && /Best time: .*12.* 18:00 — 2 of 2/.test(res), 'result: ' + res);
  await page.click('#fdAddBest');
  const ev = await page.evaluate(() => window.CalendarForge.state.events.slice(-1)[0]);
  expect(ev.date === '2027-01-12' && ev.time === '18:00' && !ev.allDay, 'event: ' + JSON.stringify(ev));
});

test('calendar-forge: quick add, repeats, .ics export and import, CSV, print, share link and device sync', 'calendar-forge.html', async (page, ctx) => {
  await page.evaluate(() => window.CalendarForge.go('2026-12-12'));
  for (const q of ['Dentist 2026-12-15 14:30', 'Football every Saturday 10am', 'Anna birthday 3 January']) { await page.fill('#quick', q); await page.press('#quick', 'Enter'); }
  const evs = await page.evaluate(() => window.CalendarForge.state.events.map(e => [e.title, e.date, e.time, e.rep.f, e.cal].join('|')));
  expect(evs.some(e => e.startsWith('Dentist|2026-12-15|14:30|none')) && evs.some(e => /^Football\|\d{4}-\d\d-\d\d\|10:00\|week\|/.test(e)) && evs.some(e => /^Anna’s birthday\|\d{4}-01-03\|\|year\|birthdays$/.test(e)), 'quick add made the wrong events: ' + evs.join(' / '));
  // a reminder on the dentist, then export
  await page.click('[data-view=agenda]'); await page.fill('#agendaQ', 'Dentist'); await page.waitForTimeout(400);
  await page.click('.ev[data-ev] b:text-is("Dentist")'); await page.selectOption('#fRemind', '30'); await page.fill('#fLoc', 'Main St 4'); await page.click('#fSave');
  const ics = await downloadOf(page, () => page.click('#icsBtn'));
  const t = ics.buf.toString();
  expect(ics.name === 'calendar-forge.ics' && /SUMMARY:Dentist\r\nDTSTART:20261215T143000/.test(t) && /RRULE:FREQ=WEEKLY;BYDAY=SA/.test(t) && /TRIGGER:-PT30M/.test(t) && /LOCATION:Main St 4/.test(t) && /RRULE:FREQ=YEARLY/.test(t), 'the .ics file is wrong: ' + JSON.stringify(t.slice(0, 1600)));
  // import a school calendar (all-day, multi-day, time zone, COUNT, alarm)
  await page.setInputFiles('#icsFile', path.join(ROOT, 'scripts/fixtures/calendar.ics')); await page.waitForTimeout(400);
  const imp = await page.evaluate(() => { const S = window.CalendarForge.state; const cal = S.cals.find(c => c.name === 'School'); return cal && S.events.filter(e => e.cal === cal.id).map(e => [e.title, e.date, e.end, e.time, e.endTime, e.rep.f, e.rep.until || '', e.remind, e.loc].join('|')).sort(); });
  expect(JSON.stringify(imp) === JSON.stringify(['Chess club|2027-01-13||15:30|16:30|week|2027-02-17|30|Room 12', 'Half-term break|2027-02-15|2027-02-19|||none|||', 'Spring term, first day|2027-01-11||||none|||']), 'the .ics import is wrong: ' + JSON.stringify(imp));
  const club = await page.evaluate(() => window.CalendarForge.between('2027-01-01', '2027-03-31').filter(o => o.ev.title === 'Chess club').length);
  expect(club === 6, 'Chess club should happen 6 times, not ' + club);
  const csv = await downloadOf(page, () => page.click('#csvBtn'));
  expect(csv.name === 'calendar-forge.csv' && /Chess club,2027-01-13,,no,15:30,16:30,every week on Wed until Wed 17 Feb,School,Room 12/.test(csv.buf.toString()), 'the CSV is wrong: ' + csv.buf.toString().slice(0, 600));
  // printable year
  await page.evaluate(() => window.CalendarForge.go('2026-12-12'));
  await page.click('#printBtn'); await page.selectOption('#pWhat', 'year'); await page.fill('#pTitle', 'Class 4B');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#pGo')]);
  await pop.waitForLoadState();
  const pages = await pop.evaluate(() => [document.querySelectorAll('.pg').length, document.body.innerText.includes('Class 4B — December 2026'), document.body.innerText.includes('Dentist')]);
  expect(pages[0] === 12 && pages[1] && pages[2], 'the printable year is wrong: ' + JSON.stringify(pages));
  await pop.close();
  // share the School calendar as a link and open it in a fresh browser
  await page.click('#shareBtn'); await page.selectOption('#sCal', { label: 'School' }); await page.check('#sPast'); await page.waitForTimeout(400);
  const url = await page.inputValue('#sUrl'); await page.click('#sClose');
  const other = await ctx.browser().newContext(); await fakeLink(other);
  const p2 = await other.newPage(); await p2.goto(url); await p2.click('#shAdd'); await p2.waitForTimeout(300);
  const got = await p2.evaluate(() => window.CalendarForge.state.events.filter(e => /Chess club|Half-term|Spring term/.test(e.title)).length);
  expect(got === 3, 'the share link should add the 3 school events, got ' + got);
  // sync the two devices: each ends up with the other's events
  await page.click('#syncBtn'); await page.waitForSelector('#syncInvite input');
  const p3 = await other.newPage(); await p3.goto(await page.inputValue('#syncInvite input'));
  await page.waitForFunction(() => /✓/.test(document.getElementById('syncStatus').textContent), null, { timeout: 20000 });
  await p3.waitForFunction(() => /✓/.test((document.getElementById('syncStatus') || {}).textContent || ''), null, { timeout: 20000 });
  const [a, b] = [await page.evaluate(() => window.CalendarForge.state.events.map(e => e.id).sort().join()), await p3.evaluate(() => window.CalendarForge.state.events.map(e => e.id).sort().join())];
  expect(a === b && a.split(',').length >= 10, 'after syncing both devices should have the same events');
  await other.close();
}, { setup: fakeLink });

test('idea-atlas: a class game — two phones join by code, answer, and the results download as CSV', 'idea-atlas.html', async (page, ctx) => {
  await page.click('#classQuiz'); await page.waitForSelector('.mc-code', { timeout: 20000 });
  const code = (await page.textContent('.mc-code')).replace(/\s/g, '');
  const phones = [];
  for (const name of ['Ana', 'Ben']) {
    const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c);
    const p = await c.newPage(); await p.goto(page.url().replace(/[a-z-]+\.html.*/, 'class.html?c=' + code));
    await p.fill('#mcName', name); await p.click('#mcGo'); phones.push(p);
  }
  await page.waitForFunction(() => window.MigaClass.current.room.students.size === 2, null, { timeout: 40000 });
  await page.click('[data-x=start]');
  for (const p of phones) await p.waitForSelector('.mc-opt[data-c]', { timeout: 15000 });
  const right = await page.evaluate(() => { const c = window.MigaClass.current; return c.questions ? c.questions[0].a : null; });
  await phones[0].click('[data-c="' + (right == null ? 0 : right) + '"]'); await phones[1].click('[data-c="' + (right === 0 ? 1 : 0) + '"]');
  await page.waitForFunction(() => window.MigaClass.current.phase === 'reveal', null, { timeout: 10000 });
  await page.click('[data-x=end]').catch(async () => { await page.evaluate(() => window.MigaClass.current.end()); });
  const csv = await downloadOf(page, () => page.click('[data-x=csv]'));
  const t = csv.buf.toString();
  expect(csv.name === 'class-game-results.csv' && /Ana/.test(t) && /Ben/.test(t), 'the class results CSV is wrong: ' + t.slice(0, 300));
  for (const p of phones) await p.context().close();
}, { setup: fakeLink, timeout: 150000 });

test('slide-forge: slides arrive from Markdown Forge and Mind Map, and a live poll collects phone votes', 'markdown-forge.html', async (page, ctx) => {
  await page.fill('#mdInput', '# Club plan\n\n## Why\n- fun\n- cheap\n\n## When\nEvery Friday at five.\n\n## Next steps\n1. book a room\n2. tell friends');
  await page.evaluate(() => document.getElementById('mdSlides').click());
  await page.waitForURL(/slide-forge\.html/); await page.waitForTimeout(600);
  const deck = await page.evaluate(() => [window.SlideForgeDeck.title, window.SlideForgeDeck.slides.map(s => s.title + ':' + s.bullets.join('/')).join('|')]);
  expect(deck[0] === 'Club plan' && deck[1] === 'Why:fun/cheap|When:Every Friday at five.|Next steps:book a room/tell friends', 'Markdown → slides is wrong: ' + JSON.stringify(deck));
  await page.goto(page.url().replace('slide-forge.html', 'mind-map.html')); await page.waitForTimeout(600);
  await page.click('#toSlides'); await page.waitForURL(/slide-forge\.html/); await page.waitForTimeout(600);
  const n = await page.evaluate(() => window.SlideForgeDeck.slides.length);
  expect(n >= 2, 'Mind Map → slides should give a slide per branch, got ' + n);
  // live poll
  await page.click('#pollBtn'); await page.fill('#pollText', 'Pizza or pasta?\nPizza\nPasta'); await page.click('#pollStart');
  await page.waitForSelector('.mc-code', { timeout: 20000 });
  const code = (await page.textContent('.mc-code')).replace(/\s/g, '');
  const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c);
  const p = await c.newPage(); await p.goto(page.url().replace(/[a-z-]+\.html.*/, 'class.html?c=' + code)); await p.fill('#mcName', 'Kim'); await p.click('#mcGo');
  await page.waitForFunction(() => window.MigaClass.current.room.students.size === 1, null, { timeout: 40000 });
  await page.click('[data-x=start]'); await p.waitForSelector('.mc-opt[data-c]', { timeout: 15000 }); await p.click('[data-c="1"]');
  await page.waitForFunction(() => window.MigaClass.current.phase === 'reveal', null, { timeout: 10000 });
  const shown = await page.evaluate(() => document.querySelector('.mclass').innerText);
  expect(/Pasta\s*1/.test(shown.replace(/\n/g, ' ')) || /Pasta[\s\S]{0,40}1/.test(shown), 'the poll should show 1 vote for Pasta: ' + shown.slice(0, 300));
  await c.close();
}, { setup: fakeLink, timeout: 150000 });

test('random-forge: teams split everyone, a bracket crowns a champion, and a secret Santa link shows only that person\'s match', 'random-forge.html', async (page, ctx) => {
  await page.fill('#drawNames', 'Ana\nBen\nChloe\nDavid\nEmil\nFatima');
  await page.fill('#drawTeamN', '2');
  await page.click('#drawTeams');
  const teams = await page.evaluate(() => document.getElementById('drawOut').innerText);
  expect(['Ana', 'Ben', 'Chloe', 'David', 'Emil', 'Fatima'].every(n => teams.includes(n)), 'every name should be in a team: ' + teams);
  await page.click('#drawBracket');
  for (let i = 0; i < 8; i++) { const b = await page.$('#drawOut .br-match:not(:has(.br-win)):not(:has(button[disabled])) button'); if (!b) break; await b.click(); await page.waitForTimeout(80); if (/🏆/.test(await page.textContent('#drawOut'))) break; }
  expect(/🏆/.test(await page.textContent('#drawOut')), 'clicking winners should end with a champion');
  await page.click('#drawSanta'); await page.fill('#santaBudget', '20 €'); await page.waitForTimeout(200);
  const links = await page.$$eval('#santaList [data-copy]', bs => bs.map(b => b.dataset.copy));
  expect(links.length === 6, 'one secret Santa link per person, got ' + links.length);
  const p2 = await (await ctx.browser().newContext()).newPage(); await p2.goto(links[0]);
  await p2.waitForSelector('#santaReveal'); const before = await p2.textContent('body');
  expect(!/→/.test(await p2.textContent('#santaWho')) && /20 €/.test(before), 'the match should stay hidden until the button, and the budget show');
  await p2.click('#santaReveal'); const who = (await p2.textContent('#santaWho')).replace('→', '').trim();
  expect(['Ana', 'Ben', 'Chloe', 'David', 'Emil', 'Fatima'].includes(who) && !before.includes('→ ' + who), 'the reveal should show one name, got ' + who);
  await p2.context().close();
});

test('jam-forge: the song sheet scrolls on the leader and on a band member\'s phone together', 'jam-forge.html', async (page, ctx) => {
  await page.fill('#sheetText', 'Verse\nG       C\nHello there my friend\n[D]We play this [G]song');
  await page.fill('#sheetDur', '30'); await page.click('#sheetBand'); await page.waitForSelector('#sheetQr input', { timeout: 20000 });
  const url = await page.inputValue('#sheetQr input');
  const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c);
  const p = await c.newPage(); await p.goto(url); await p.waitForSelector('.js-view', { timeout: 40000 });
  expect(/Hello there my friend/.test(await p.textContent('.js-view')), 'the phone should show the song');
  await page.click('#sheetPlay'); await page.click('.js-play'); await page.waitForTimeout(3000);
  const [a, b] = [await page.evaluate(() => window.JamSheet.pos), await p.evaluate(() => window.JamSheet.pos)];
  expect(a > 0.03 && Math.abs(a - b) < 0.05 && await p.evaluate(() => window.JamSheet.playing), 'leader and phone should scroll together: ' + a + ' / ' + b);
  await c.close();
}, { setup: fakeLink, timeout: 120000 });

test('bot-forge: Test my bot lists weak answers first, and the widget still works with quotes and </script> in the facts', 'bot-forge.html', async (page) => {
  await page.fill('#knowledge', 'We are "open" Mon-Fri 8am-6pm.\nCall-outs $150. </scr' + 'ipt> test');
  await page.fill('#handoff', 'hello@example.com');
  await page.evaluate(() => document.getElementById('testBotBtn').click()); await page.waitForSelector('.bot-test');
  const items = await page.$$eval('.bot-test li', ls => ls.map(l => l.textContent));
  expect(items.length === 2 && /cards/.test(items[0]) && /Payment methods/.test(items[0]), 'the missing answer should come first with its tip: ' + JSON.stringify(items));
}, { setup: ctx => fakeAi(ctx, () => JSON.stringify([{ q: 'When are you open?', a: 'Mon-Fri 8-6.', grade: 'good' }, { q: 'Do you take cards?', a: 'Not sure.', grade: 'missing', add: 'Payment methods' }])) });

test('theory-forge: my own song moves up two semitones with the chords kept over the words, and a capo is suggested', 'theory-forge.html', async (page) => {
  await page.click('#tab-songs');
  await page.fill('#myTrIn', 'G        C        G\nAmazing grace, how sweet the sound\n[Em]That saved a [D/F#]wretch like me');
  await page.click('#myTrUp'); await page.click('#myTrUp');
  const out = await page.textContent('#myTrOut');
  expect(out.split('\n')[0] === 'A        D        A' && /\[F#m\]That saved a \[E\/G#\]wretch/.test(out), 'transposed wrongly: ' + out);
  await page.click('#myTrDown'); await page.click('#myTrDown'); await page.click('#myTrDown');
  expect(/Capo on fret \d/.test(await page.textContent('#myTrCapo')), 'a song in F# should suggest a capo: ' + await page.textContent('#myTrCapo'));
});

test('noise-forge: wake-up birds start ten minutes before the alarm time and the sound plays', 'noise-forge.html', async (page) => {
  await page.clock.install({ time: new Date('2027-01-15T05:30:20') }); await page.reload(); // a set time: started in the last second of a minute, the birds would sing at once
  const t = await page.evaluate(() => { const d = new Date(Date.now() + 11 * 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); });
  await page.fill('#wakeAt', t); await page.dispatchEvent('#wakeAt', 'change'); await page.clock.runFor(1500);
  expect(/Birds start in/.test(await page.textContent('#wakeLeft')), 'the alarm should count down');
  await page.clock.runFor(2 * 60000);
  expect(await page.evaluate(() => window.NoiseWake.fired) && /Pause/.test(await page.textContent('#playBtn')), 'the birds should be playing');
});

test('chess-forge: two devices play one game through a game link, with the clock and resign', 'chess-forge.html', async (page, ctx) => {
  await page.click('[data-tab=play]');
  await page.selectOption('#gOpp', 'link'); await page.selectOption('#gColor', 'w'); await page.selectOption('#gClock', '300+3');
  await page.click('#newGame');
  await page.waitForSelector('.mlink input');
  const guest = await ctx.newPage(); await guest.goto(await page.inputValue('.mlink input'));
  await page.waitForFunction(() => !window.ChessForge.game.waiting, null, { timeout: 20000 });
  await guest.waitForFunction(() => window.ChessForge.game && window.ChessForge.game.remote, null, { timeout: 20000 });
  expect(await guest.evaluate(() => window.ChessForge.game.user) === 'b', 'the guest should play black');
  for (const [p, m] of [[page, 'e4'], [guest, 'e5'], [page, 'Qh5'], [guest, 'Nc6'], [page, 'Bc4'], [guest, 'Nf6'], [page, 'Qxf7']]) { await p.evaluate(m => window.ChessForge.move(m), m); await p.waitForTimeout(250); }
  expect(/won by checkmate/.test(await page.textContent('#turnInfo')) && /opponent won/.test(await guest.textContent('#turnInfo')), 'both devices should see the checkmate: ' + await guest.textContent('#turnInfo'));
  await guest.click('#againBtn'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.ChessForge.game.user) === 'b' && await guest.evaluate(() => window.ChessForge.game.user) === 'w', 'Play again should swap colours on both devices');
  page.once('dialog', d => d.accept());
  await page.click('#resignBtn'); await guest.waitForTimeout(400);
  expect(/resigned — you win/.test(await guest.textContent('#turnInfo')), 'the guest should win when the host resigns');
}, { setup: fakeLink });

test('go-forge: two devices play through a game link and agree on the count', 'go-forge.html', async (page, ctx) => {
  await page.click('[data-tab=play]');
  await page.selectOption('#gOpp', 'link'); await page.selectOption('#gColor', '1');
  await page.click('#newGame');
  await page.waitForSelector('.mlink input');
  const guest = await ctx.newPage(); await guest.goto(await page.inputValue('.mlink input'));
  await page.waitForFunction(() => !window.__goForge.game.waiting, null, { timeout: 20000 });
  await guest.waitForFunction(() => window.__goForge.game && window.__goForge.game.remote, null, { timeout: 20000 });
  for (const [a, b] of [['C3', 'G7'], ['C4', 'G6'], ['C5', 'G5']]) { await page.evaluate(m => window.__goForge.playUser(m), a); await guest.waitForTimeout(250); await guest.evaluate(m => window.__goForge.playUser(m), b); await page.waitForTimeout(250); }
  await page.click('#passBtn'); await guest.waitForTimeout(300); await guest.click('#passBtn');
  await page.waitForFunction(() => window.__goForge.game.over, null, { timeout: 20000 }); await guest.waitForFunction(() => window.__goForge.game.over, null, { timeout: 20000 });
  const [a, b] = [await page.evaluate(() => window.__goForge.game.result), await guest.evaluate(() => window.__goForge.game.result)];
  expect(a && a === b, 'both devices should show the same result: ' + a + ' / ' + b);
}, { setup: fakeLink });

test('slide-forge: a phone remote moves the slides and shows the notes', 'slide-forge.html', async (page, ctx) => {
  await page.evaluate(() => window.SlideForgeDeck.load('Bakery plan', [{ title: 'Why bread', bullets: ['Fresh'], notes: 'Ask who had toast today.' }, { title: 'Hours', bullets: ['6–14'], notes: '' }]));
  await page.click('#presentBtn'); await page.click('#spvPhone');
  await page.waitForSelector('.spv-phone .mlink input');
  const phone = await ctx.newPage(); await phone.goto(await page.inputValue('.spv-phone .mlink input'));
  await phone.waitForFunction(() => /^Slide 1/.test(document.getElementById('sprPos').textContent), null, { timeout: 20000 });
  await phone.click('#sprNext'); await phone.waitForFunction(() => /^Slide 2/.test(document.getElementById('sprPos').textContent));
  expect((await page.evaluate(() => window.SlidePresent.state.i)) === 1, 'the laptop did not move to slide 2');
  expect(/Ask who had toast/.test(await phone.textContent('#sprMain')), 'the phone does not show the notes');
  await phone.click('#sprPause'); await page.waitForTimeout(300);
  expect(/Continue/.test(await page.textContent('#spvPause')), 'pause on the phone should pause the laptop');
}, { setup: fakeLink });

test('timer-forge: field event results rank the best attempts, add team points and print certificates', 'timer-forge.html', async (page) => {
  await page.click('#mode-race');
  await page.evaluate(() => { document.getElementById('fieldBox').open = true; document.getElementById('certBox').open = true; });
  await page.fill('#fieldEvent', 'Long jump');
  await page.fill('#fieldText', 'Anna [Red] 3.42 3.55 x\nBen [Blue] 3.10 3,61\nCarlos [Red] 2.95\nDina [Green] x x\nEli [Blue] 3.55');
  await page.dispatchEvent('#fieldText', 'input');
  const csv = await downloadOf(page, () => page.click('#fieldCsvBtn'));
  const lines = csv.buf.toString().trim().split('\n');
  expect(csv.name === 'timer-forge-field.csv' && lines[1] === '1,Ben,Blue,3.61,3.10 3,61'.replace('3.10 3,61', '"3.10 3,61"') && lines[2] === '2,Anna,Red,3.55,3.42 3.55 x' && lines[3] === '2,Eli,Blue,3.55,3.55' && lines[5] === ',Dina,Green,,x x', 'the field CSV is wrong: ' + lines.join(' / '));
  await page.click('#fieldAddBtn');
  const board = await downloadOf(page, () => page.click('#boardCsvBtn'));
  expect(board.buf.toString().split('\n')[1] === '1,Blue,9,9' && board.buf.toString().split('\n')[2] === '2,Red,6,6', 'the field points are wrong: ' + board.buf.toString());
  await page.fill('#certOrg', 'Hillside School'); await page.dispatchEvent('#certOrg', 'change');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#fieldCertBtn')]);
  await pop.waitForLoadState();
  const certs = await pop.locator('.c').allInnerTexts();
  expect(certs.length === 3 && /Gold — 1st place/.test(certs[0]) && /Ben/.test(certs[0]) && /Hillside School/i.test(certs[0]) && /Silver/.test(certs[2]) && /Eli/.test(certs[2]), 'the certificates are wrong: ' + certs.join(' // '));
});

test('slide-forge: rehearse mode paces the talk and the slide times download as CSV', 'slide-forge.html', async (page) => {
  await page.evaluate(() => window.SlideForgeDeck.load('Bakery plan', [{ title: 'Why bread', bullets: ['Fresh', 'Local flour'], notes: 'Ask who had toast today.' }, { title: 'Hours', bullets: ['6–14'], notes: '' }]));
  await page.click('#presentBtn');
  await page.selectOption('#spvTarget', '3');
  const st = await page.evaluate(() => window.SlidePresent.state);
  expect(st.n === 3 && Math.abs(st.planned.reduce((a, b) => a + b, 0) - 180000) < 5, 'three slides should share 3 minutes: ' + JSON.stringify(st.planned));
  await page.click('#spvNext');
  expect(/Ask who had toast/.test(await page.textContent('.spv-notes')), 'the speaker notes are not shown');
  expect(/left on this slide/.test(await page.textContent('#spvSlide')), 'no time left for the slide');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  expect((await page.evaluate(() => window.SlidePresent.state.done)), 'Finish should end the rehearsal');
  const csv = await downloadOf(page, () => page.click('#spvCsv'));
  const lines = csv.buf.toString().trim().split('\n');
  expect(csv.name === 'rehearsal-times.csv' && lines.length === 4 && lines[2].startsWith('2,"Why bread",'), 'the rehearsal CSV is wrong: ' + csv.buf.toString());
});

test('timer-forge: sports-day team scoreboard adds up points over races and downloads as CSV', 'timer-forge.html', async (page) => {
  await page.click('#mode-race'); await page.click('#raceEach');
  await page.fill('#runners', 'Anna [Red]\nBen [Blue]\nCarlos [Red]\nDina [Green]'); await page.dispatchEvent('#runners', 'change');
  const race = async order => { await page.click('#resetBtn'); await page.click('#startBtn'); for (const i of order) { await page.waitForTimeout(60); await page.click('#runnerBtns [data-runner="' + i + '"]'); } await page.click('#boardBox summary').catch(() => {}); await page.evaluate(() => { document.getElementById('boardBox').open = true; }); await page.click('#boardAddBtn'); };
  await race([1, 0, 3, 2]); await race([0, 2, 1, 3]);
  const csv = await downloadOf(page, () => page.click('#boardCsvBtn'));
  const lines = csv.buf.toString().trim().split('\n');
  expect(csv.name === 'timer-forge-scoreboard.csv' && lines[1] === '1,Red,15,6,9' && lines[2] === '2,Blue,8,5,3' && lines[3] === '3,Green,5,3,2', 'the scoreboard is wrong: ' + lines.join(' / '));
});

test('build-forge: all 100 puzzles can be solved, a wrong part is caught, and the board downloads as PNG', 'build-forge.html', async (page) => {
  const bad = await page.evaluate(() => window.BuildForge.verifyAll());
  expect(bad.length === 0, 'puzzles with problems: ' + bad.join('; '));
  expect(await page.evaluate(() => window.BuildForge.puzzles.length) === 100, 'there should be 100 puzzles');
  // Play the toilet by tapping, with one part on the wrong spot first.
  await page.evaluate(() => window.BuildForge.open('toilet'));
  const nodes = await page.evaluate(() => window.BuildForge.current.nodes.filter(n => !n.fixed).map(n => ({ id: n.id, name: n.name })));
  const decoy = await page.evaluate(() => { const B = window.BuildForge, need = B.current.nodes.map(n => n.name); return B.trayFor(B.current).find(x => !need.includes(x)); });
  await page.click('#tray button[data-part="' + decoy + '"]'); await page.click('#board [data-node="' + nodes[0].id + '"]');
  for (const n of nodes.slice(1)) { await page.click('#tray button[data-part="' + n.name + '"]'); await page.click('#board [data-node="' + n.id + '"]'); }
  for (const l of await page.evaluate(() => window.BuildForge.current.links)) { await page.click('#tray button[data-kind="' + l.k + '"]'); await page.click('#board [data-node="' + l.a + '"]'); await page.click('#board [data-node="' + l.b + '"]'); await page.click('#tray button[data-kind="' + l.k + '"]'); }
  const r1 = await page.evaluate(() => window.BuildForge.run(true));
  expect(!r1.ok && /this spot needs a part that/.test(r1.why), 'a wrong part should stop the machine: ' + JSON.stringify(r1.why));
  await page.click('#tray button[data-part="' + nodes[0].name + '"]'); await page.click('#board [data-node="' + nodes[0].id + '"]');
  const r2 = await page.evaluate(() => window.BuildForge.run(true));
  expect(r2.ok, 'the toilet should work once every part is right: ' + JSON.stringify(r2.why));
  expect(/It works/.test(await page.textContent('#infoCard')), 'no success message');
  const png = await downloadOf(page, () => page.click('#pngBtn'));
  expect(png.name === 'build-forge-toilet.png' && png.buf.slice(1, 4).toString() === 'PNG' && png.buf.length > 20000, 'the PNG is missing or empty');
});

test('circuit-forge: the solver gets Ohm\'s law right, and the circuit saves as JSON and PNG', 'circuit-forge.html', async (page) => {
  const r = await page.evaluate(() => { const C = window.CircuitForge; C.loadParts(C.EXAMPLES['LED with a resistor']); const led = C.parts.find(p => p.type === 'led'); const res = C.parts.find(p => p.type === 'resistor'); return { led: C.sim.I.get(led.id).i, res: C.sim.I.get(res.id).v }; });
  expect(Math.abs(r.led - 0.01505) < 0.0003, 'LED current should be about 15.05 mA, got ' + (r.led * 1000).toFixed(2));
  const sp = await page.evaluate(() => { const C = window.CircuitForge; C.loadParts(C.EXAMPLES['Two bulbs in series']); return C.parts.filter(p => p.type === 'bulb').map(p => C.sim.I.get(p.id).v); });
  expect(sp.length === 2 && Math.abs(Math.abs(sp[0]) - Math.abs(sp[1])) < 0.01 && Math.abs(sp[0]) > 4 && Math.abs(sp[0]) < 4.6, 'series bulbs should share the voltage: ' + sp);
  const js = await downloadOf(page, () => page.click('#saveBtn'));
  const j = JSON.parse(js.buf.toString('utf8'));
  expect(js.name === 'my-circuit.json' && j.app === 'circuit-forge' && j.parts.length === 7, 'the saved circuit is wrong');
  const png = await downloadOf(page, () => page.click('#pngBtn'));
  expect(png.name === 'my-circuit.png' && png.buf.slice(1, 4).toString() === 'PNG' && png.buf.length > 5000, 'the PNG is missing or empty');
});

test('graph-forge: formulas, key points and the PNG download', 'graph-forge.html', async (page) => {
  const v = await page.evaluate(() => window.GraphForge.parse('(x-1)(x+2) + 2sin(pi/2)').f({ x: 2, a: 1, b: 1, c: 0, d: 1 }));
  expect(Math.abs(v - 6) < 1e-9, 'formula evaluated wrong: ' + v);
  await page.fill('#fnList input >> nth=0', 'x^2 - 2'); await page.fill('#fnList input >> nth=1', '');
  await page.waitForTimeout(300);
  const zeros = await page.evaluate(() => window.GraphForge.points.filter(p => p.kind === 'zero').map(p => p.x).sort((a, b) => a - b));
  expect(zeros.length === 2 && Math.abs(zeros[0] + Math.SQRT2) < 1e-6 && Math.abs(zeros[1] - Math.SQRT2) < 1e-6, 'zeros of x^2-2 should be ±1.4142: ' + zeros);
  const png = await downloadOf(page, () => page.click('#pngBtn'));
  expect(png.name === 'graph.png' && png.buf.slice(1, 4).toString() === 'PNG' && png.buf.length > 5000, 'the PNG is missing or empty');
});

test('go-forge: every lesson can be solved, the coach reviews a move and the game downloads as SGF', 'go-forge.html', async (page) => {
  const bad = await page.evaluate(() => window.__goForge.verifyLessons());
  expect(bad.length === 0, 'lessons without a working answer: ' + bad.join(', '));
  await page.click('[data-tab="play"]');
  await page.selectOption('#gSize', '9'); await page.selectOption('#gLevel', '2'); await page.selectOption('#gColor', '1');
  await page.click('#newGame');
  const idle = n => page.waitForFunction(k => !window.__goForge.busy && window.__goForge.game.moves.length === k, n, { timeout: 60000 });
  await page.evaluate(() => window.__goForge.playUser('E5')); await idle(2);
  // Now and then the computer's own first move is C3; then that square is taken.
  const [square, inSgf] = await page.evaluate(() => /;W\[cg\]/.test(window.__goForge.toSgf())) ? ['G7', 'gc'] : ['C3', 'cg'];
  await page.evaluate(q => window.__goForge.playUser(q), square); await idle(4);
  await page.click('#adviceBtn'); await page.waitForFunction(() => !window.__goForge.busy && /Best idea|pass/.test(document.getElementById('coach').textContent), null, { timeout: 60000 });
  const adv = await page.$eval('#coach', e => e.textContent);
  expect(/pass/.test(adv) || (/Why it comes up/.test(adv) && /What it exposes/.test(adv)), 'the advice does not explain its options: ' + adv.slice(0, 200));
  await page.click('#feedbackBtn'); await page.waitForFunction(() => !window.__goForge.busy && /move|Blunder|Mistake|Inaccuracy/.test(document.querySelector('#coach .rate')?.textContent || ''), null, { timeout: 60000 });
  const out = await downloadOf(page, () => page.click('#sgfBtn'));
  const sgf = out.buf.toString('utf8');
  expect(/^go-forge-9x9-\d{4}-\d{2}-\d{2}\.sgf$/.test(out.name), 'unexpected file name ' + out.name);
  expect(sgf.startsWith('(;GM[1]FF[4]') && /SZ\[9\]/.test(sgf) && /KM\[7\.5\]/.test(sgf), 'the SGF header is wrong: ' + sgf.slice(0, 120));
  expect(/;B\[ee\]/.test(sgf) && sgf.includes(';B[' + inSgf + ']'), 'the SGF does not contain the moves E5 and ' + square);
  expect((sgf.match(/;[BW]\[/g) || []).length === 4, 'the SGF should have 4 moves');
  expect(/C\[(Best move|Good move|Inaccuracy|Mistake|Blunder)/.test(sgf), 'the coach review is missing from the SGF');
  const back = await page.evaluate(s => window.__goForge.parseSgf(s), sgf);
  expect(back.n === 9 && back.moves.length === 4, 'the SGF cannot be read back');
});

test('noise-forge: a mix plays without errors and downloads as a WAV file', 'noise-forge.html', async (page) => {
  await page.click('#mix-3'); // Rainy night
  await page.waitForFunction(() => /Pause/.test(document.getElementById('playBtn').textContent));
  expect(await page.evaluate(() => window.__noiseForge.encode()) === 'rain:60:1,thunder:55,crickets:20', 'the Rainy night mix is wrong: ' + await page.evaluate(() => window.__noiseForge.encode()));
  await page.click('[data-tog="pink"]');
  await page.click('#playBtn');
  await page.selectOption('#dlLen', '0.5');
  const out = await downloadOf(page, () => page.click('#dlBtn'), 120000);
  expect(/^noise-forge-.*-30s\.wav$/.test(out.name), 'unexpected file name ' + out.name);
  expect(ascii(out.buf, 0, 'RIFF') && ascii(out.buf, 8, 'WAVE'), 'download is not a WAV file');
  const channels = out.buf.readUInt16LE(22), rate = out.buf.readUInt32LE(24), samples = (out.buf.length - 44) / 2 / channels;
  expect(channels === 2 && rate === 44100 && Math.abs(samples - 30 * 44100) < 10, 'WAV format is wrong: ' + channels + ' ch, ' + rate + ' Hz, ' + samples + ' samples');
  let sum = 0, peak = 0; for (let i = 44 + 44100 * 4 * 5; i < 44 + 44100 * 4 * 25; i += 2) { const v = Math.abs(out.buf.readInt16LE(i)) / 32768; sum += v * v; if (v > peak) peak = v; }
  const rms = Math.sqrt(sum / (44100 * 2 * 20));
  expect(rms > 0.03 && peak < 0.99, 'the sound level is wrong: rms ' + rms.toFixed(3) + ', peak ' + peak.toFixed(2));
});

test('music-forge: two tracks layered in My mix play together, one can be removed, and the mix downloads as one WAV', 'music-forge.html', async (page) => {
  const make = async (words) => {
    await page.fill('#mfPrompt', words); await page.click('#mfMake');
    await page.waitForFunction(() => document.getElementById('mfMake').disabled === false && document.getElementById('mfProgress').hidden && !document.getElementById('finisherWrap').hidden, null, { timeout: 60000 });
    await page.click('#mixAdd');
  };
  await make('calm piano, 8 seconds');
  await make('energetic drums, 12 seconds');
  await page.click('#mfSfx button'); await page.waitForFunction(() => /Sound effect/.test(document.getElementById('fnTitle').textContent)); await page.click('#mixAdd');
  expect(await page.locator('.mix-row').count() === 3, 'the mix does not hold 3 tracks');
  await page.locator('.mix-row').nth(2).locator('[data-k=del]').click();
  expect(await page.locator('.mix-row').count() === 2, 'removing a track did not work');
  await page.locator('.mix-row').nth(0).locator('[data-k=at]').fill('2');
  await page.click('#mixPlay');
  await page.waitForFunction(() => !document.getElementById('mixAudio').paused);
  const out = await downloadOf(page, () => page.click('#mixWav'), 60000);
  expect(out.name === 'my-mix-2-tracks.wav', 'unexpected file name ' + out.name);
  expect(ascii(out.buf, 0, 'RIFF') && ascii(out.buf, 8, 'WAVE'), 'download is not a WAV file');
  const channels = out.buf.readUInt16LE(22), rate = out.buf.readUInt32LE(24), secs = (out.buf.length - 44) / 2 / channels / rate;
  // The mix is as long as its longest track: 12 s of drums (plus their short tail), or the piano moved to start at 2 s.
  expect(channels === 2 && rate === 44100 && secs >= 11.5 && secs < 16, 'mix length or format is wrong: ' + channels + ' ch, ' + rate + ' Hz, ' + secs.toFixed(2) + ' s');
  let peak = 0, sum = 0, n = 0; for (let i = 44; i < out.buf.length - 1; i += 2) { const v = Math.abs(out.buf.readInt16LE(i)) / 32768; if (v > peak) peak = v; sum += v * v; n++; }
  expect(peak < 0.97 && Math.sqrt(sum / n) > 0.02, 'the mix level is wrong: peak ' + peak.toFixed(2));
});

test('theory-forge: a song tab downloads with every note on the right string and fret, chords are spelled right and the instruments are in tune', 'theory-forge.html', async (page) => {
  await page.selectOption('#inst', 'guitar');
  await page.evaluate(() => window.__theoryForge.openSong('twinkle'));
  // every tab position plays the written note
  const chk = await page.evaluate(() => {
    const TF = window.__theoryForge, TE = TF.engine, B = TF.buildSong(), T = TE.INSTRUMENTS.guitar.tuning;
    const wrong = B.events.filter((e, i) => e.midi != null && (!B.path[i] || T[B.path[i].s] + B.path[i].f !== e.midi)).length;
    const shapes = ['C', 'G', 'D', 'Am', 'F'].map(sym => { const c = TE.parseChord(sym), ch = TE.chord(c.root, c.q); return TE.voicings('guitar', ch.pcs, ch.pcs[0], 1)[0].frets.map(f => f < 0 ? 'x' : f).join(''); });
    return { wrong, notes: B.events.length, shapes, f: TE.scale('F', 'major').map(n => n.name).join(' '), dia: TE.diatonic('G', 'major').map(c => c.roman + ':' + c.sym).join(' '), pitch: ['guitar', 'piano', 'ukulele'].map(s => TF.pitchOf(64, s)) };
  });
  expect(chk.notes === 42 && chk.wrong === 0, 'tab positions do not match the melody: ' + JSON.stringify(chk));
  expect(chk.shapes.join(' ') === 'x32010 320003 xx0232 x02210 133211', 'wrong chord shapes: ' + chk.shapes.join(' '));
  expect(chk.f === 'F G A Bb C D E' && chk.dia === 'I:G ii:Am iii:Bm IV:C V:D vi:Em vii°:F#dim', 'wrong spelling: ' + chk.f + ' | ' + chk.dia);
  expect(chk.pitch.every(f => f && Math.abs(1200 * Math.log2(f / 329.63)) < 15), 'an instrument is out of tune: ' + chk.pitch.join(', '));
  const out = await downloadOf(page, () => page.click('#songTab'));
  const txt = out.buf.toString('utf8'), lines = txt.split('\n');
  expect(out.name === 'twinkle-guitar-tab.txt', 'unexpected file name ' + out.name);
  expect(/^Twinkle, Twinkle, Little Star/.test(lines[0]) && /tuning E A D G B e/.test(txt), 'the tab header is wrong: ' + lines.slice(0, 2).join(' | '));
  const strings = lines.filter(l => /^[eBGDAE]\|/.test(l));
  expect(strings.length >= 18 && strings.length % 6 === 0, 'the tab does not have six string lines per system: ' + strings.length);
  expect(/x32010/.test(txt) && /\bF\b/.test(txt) && /\bG\b/.test(txt), 'chord names or shapes are missing from the tab');
  // practice mode waits for the right note: C (A key) moves on, a wrong note does not
  await page.click('#songPractice');
  await page.keyboard.press('j');
  const p1 = await page.evaluate(() => window.__theoryForge.songPlay.pos);
  await page.keyboard.press('a'); await page.keyboard.press('a');
  const p2 = await page.evaluate(() => window.__theoryForge.songPlay.pos);
  expect(p1 === 0 && p2 === 2, 'practice mode did not wait for the right notes: ' + p1 + ', ' + p2);
});

test('grow-forge: search finds a plant, the calendar follows the hemisphere and the grow plan downloads with dates and steps', 'grow-forge.html', async (page) => {
  await page.evaluate(() => { try { localStorage.removeItem('growForge.garden'); } catch (e) {} });
  await page.fill('#search', 'tomatoes');
  const first = await page.textContent('#list .pcard b');
  expect(first === 'Tomato', 'searching "tomatoes" did not find Tomato first: ' + first);
  for (const [q, want] of [['strawberries', 'Strawberry'], ['blueberries', 'Blueberry'], ['potatoes', 'Potato'], ['herbs', 'Basil']]) {
    await page.fill('#search', q);
    const names = await page.$$eval('#list .pcard b', b => b.map(x => x.textContent));
    expect(names.includes(want), 'searching "' + q + '" did not find ' + want + ': ' + names.join(', '));
  }
  await page.fill('#search', 'tomatoes');
  await page.click('#list .pcard');
  const north = await page.$$eval('.cal tr:nth-child(2) td i', els => els.map(e => e.title).join(','));
  await page.selectOption('#climate', 'south');
  const south = await page.$$eval('.cal tr:nth-child(2) td i', els => els.map(e => e.title).join(','));
  expect(/Feb/.test(north) && /Aug/.test(south) && !/Feb/.test(south), 'sowing months did not move for the southern hemisphere: ' + north + ' | ' + south);
  // every plant has the parts a guide needs
  const bad = await page.evaluate(() => window.__growForge.plants.filter(p => !(p.steps.length >= 3 && p.gear.length && p.nogear.length && p.problems.length && p.harvest && p.wild && p.germ[0] <= p.germ[1] && p.days[0] <= p.days[1])).map(p => p.id));
  expect(bad.length === 0, 'incomplete plant guides: ' + bad.join(', '));
  await page.click('#tab-gear');
  expect(await page.isVisible('.col.no .item2'), 'the without-equipment list is not shown');
  await page.fill('#addDate', '2026-03-01');
  await page.click('#addBtn');
  // a plant that is not in the list gets a general guide
  await page.fill('#search', 'mango');
  await page.selectOption('#otherType', 'tropical');
  await page.click('#otherGo');
  expect(/mango/.test(await page.textContent('#plant h2')) && /rainy season/.test(await page.textContent('#plant')), 'no general guide for an unlisted plant');
  await page.click('#findBtn');
  expect(await page.$$eval('#recs .rec', r => r.length) >= 3, 'the plant finder recommended fewer than 3 plants');
  const out = await downloadOf(page, () => page.click('#dlPlan'));
  const txt = out.buf.toString('utf8');
  expect(out.name === 'my-grow-plan.txt', 'unexpected file name ' + out.name);
  expect(/^MY GROW PLAN/.test(txt) && /1\. TOMATO/.test(txt) && /Sown\/planted: 1 Mar 2026/.test(txt), 'plan header or plant missing: ' + txt.slice(0, 200));
  expect(/Expect sprouts: 6 Mar 2026 – 11 Mar 2026/.test(txt) && /First harvest: 30 May 2026 – 29 Jun 2026/.test(txt), 'wrong sprout or harvest dates');
  expect((txt.match(/\[ \] /g) || []).length === 9 && /Blossom end rot|blossom end rot/.test(txt), 'steps or problems missing from the plan');
});

test('tune-forge: the demo string is tuned to E2 and the sound level log downloads as CSV', 'tune-forge.html', async (page) => {
  await page.click('#demoBtn'); // a plucked string tuned up step by step — no microphone needed
  await page.waitForFunction(() => { const s = window.__tuneForge.tuner(); return s.note === 'E2' && s.inTune; }, null, { timeout: 20000 });
  const st = await page.evaluate(() => window.__tuneForge.tuner());
  expect(Math.abs(st.freq - 82.41) < 0.6 && st.string === 0, 'the tuner reads the low E string wrongly: ' + JSON.stringify(st));
  await page.click('#tab-level');
  await page.waitForFunction(() => window.__tuneForge.level().rows >= 3, null, { timeout: 15000 });
  const out = await downloadOf(page, () => page.click('#lvlCsv'));
  const csv = out.buf.toString('utf8'), rows = csv.trim().split(/\r\n/);
  expect(out.name === 'sound-level-log.csv', 'unexpected file name ' + out.name);
  expect(rows[0] === 'Tune Forge sound level log' && /^Weighting,dB\(A\)$/.test(rows[1]), 'the CSV header is wrong: ' + rows.slice(0, 2).join(' | '));
  const at = rows.indexOf('Time,Seconds,Leq 1 s (dB),Max 1 s (dB),Peak (dBFS)');
  const data = rows.slice(at + 1).map(r => r.split(','));
  expect(at > 0 && data.length >= 3, 'the CSV has no measurements');
  // the first second can still be near-silent while the demo starts; levels never go below the 20 dB floor
  expect(data.every(r => r.length === 5 && +r[2] >= 20 && +r[2] < 130 && +r[4] <= 0), 'a measurement row is wrong: ' + rows.slice(at + 1, at + 4).join(' | '));
  expect(data.some(r => +r[2] > 40), 'no measurement picked up the demo sound: ' + rows.slice(at + 1, at + 4).join(' | '));
});

test('puzzle-forge: a crossword from your own words is valid and solves, and every sudoku has one answer', 'puzzle-forge.html', async (page) => {
  const gen = await page.evaluate(() => {
    const P = window.PuzzleForge, out = {};
    for (const [l, list] of Object.entries(MigaWords.words)) {
      const c = P.makeCrossword(l === 'zh' ? list.concat(MigaWords.idioms.zh) : list, 12);
      // Every placed letter must agree where words cross.
      const grid = new Map(); let clash = 0;
      c.placed.forEach(p => p.L.forEach((ch, k) => { const key = (p.x + (p.d === 'a' ? k : 0)) + ',' + (p.y + (p.d === 'd' ? k : 0)); if (grid.has(key) && grid.get(key) !== ch) clash++; grid.set(key, ch); }));
      out[l] = { words: c.placed.length, clash };
    }
    out.sudoku = [[9, 'expert'], [6, 'hard'], [4, 'easy']].map(([n, lv]) => { const s = P.makeSudoku(n, lv); return { n, answers: P.solve(s.puzzle, n, 2), keeps: s.puzzle.every((v, i) => !v || v === s.solution[i]) }; });
    return out;
  });
  for (const l of ['en', 'es', 'ar', 'zh', 'sw', 'sv', 'de', 'pt', 'fr']) expect(gen[l].clash === 0 && gen[l].words >= (l === 'zh' ? 5 : 10), 'the ' + l + ' crossword is wrong: ' + JSON.stringify(gen[l]));
  expect(gen.sudoku.every(s => s.answers === 1 && s.keeps), 'a sudoku does not have exactly one answer: ' + JSON.stringify(gen.sudoku));
  await page.click('#tab-words');
  await page.fill('#wordsIn', 'volcano = A mountain that can erupt\nglacier = A slow river of ice\ndesert = A dry place with little rain\nisland = Land with water all around it\nvalley = Low land between hills\nlagoon = A lake cut off from the sea');
  await page.click('#wCross');
  await page.waitForSelector('#cw .x.l input');
  const n = await page.locator('#clues li').count();
  expect(n >= 4, 'only ' + n + ' of the 6 words went into the crossword');
  // Type the first word, check it, then show the rest.
  // Pick the word by its clue: tapping its first square is ambiguous when an across and a down word both start there.
  const first = await page.evaluate(() => { const s = window.PuzzleForge.state().cw; return { word: s.placed[0].L.join('') }; });
  await page.click('#clues li[data-w="0"]');
  await page.keyboard.type(first.word.toLowerCase());
  expect(await page.locator('#clues li.solved').count() >= 1, 'typing ' + first.word + ' did not solve its clue');
  await page.click('#cwAll');
  expect(/Finished/.test(await page.textContent('#cwWin')), 'the finished crossword was not recognised');
  // Word scramble: hints alone solve the word.
  await page.click('#tab-scramble');
  await page.selectOption('#lang', 'es');
  const len = await page.locator('#scSlots .slot').count();
  for (let i = 0; i < len; i++) await page.click('#scHint');
  expect(/✓/.test(await page.textContent('#scMsg')), 'the scramble was not solved by its hints: ' + await page.textContent('#scMsg'));
});

test('puzzle-forge: on a phone the crossword keeps its square when the keyboard opens, and keyboard-composed letters fill in', 'puzzle-forge.html', async (page, ctx) => {
  await page.setViewportSize({ width: 412, height: 860 });
  await page.click('#tab-crossword');
  await page.waitForSelector('#cw .x.l input');
  const w = await page.evaluate(() => { const c = window.PuzzleForge.state().cw, p = c.placed[0]; return { key: p.cells[0], word: p.L.join(''), label: p.n + ' ' + (p.d === 'a' ? 'across' : 'down') }; });
  await page.click('#cw [data-k="' + w.key + '"] input');
  // When an across and a down word both start on this square, a second tap switches to the other one.
  if (!(await page.textContent('#cwCur')).startsWith(w.label)) await page.click('#cw [data-k="' + w.key + '"] input');
  expect((await page.textContent('#cwCur')).startsWith(w.label), 'tapping the square twice did not pick ' + w.label);
  await page.setViewportSize({ width: 412, height: 470 }); // the on-screen keyboard opens
  await page.waitForTimeout(300);
  expect(await page.evaluate(k => document.activeElement.closest('.x.l')?.dataset.k === k, w.key), 'the square lost focus when the keyboard opened');
  // Gboard and other phone keyboards send each letter as "composition" text.
  const cdp = await ctx.newCDPSession(page);
  for (const ch of w.word.slice(0, 2).toLowerCase()) { await cdp.send('Input.imeSetComposition', { text: ch, selectionStart: 1, selectionEnd: 1 }); await page.waitForTimeout(100); }
  const got = await page.evaluate(() => { const c = window.PuzzleForge.state().cw; return c.placed[0].cells.map(k => c.cells.get(k).val || '_').join(''); });
  expect(got.startsWith(w.word.slice(0, 2)) && got[2] === '_', 'phone typing filled ' + got + ' for ' + w.word);
});

const DICT_WIKI = { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: '<a rel="mw:WikiLink" href="/wiki/house" title="house">house</a>', parsedExamples: [{ example: 'Mi <b>casa</b> es tu casa.' }] }] }], pt: [{ partOfSpeech: 'Noun', language: 'Portuguese', definitions: [{ definition: 'house' }] }] };
const DICT_AI = { found: true, word: 'casa', base: '', pronunciation: 'ˈka.sa', part_of_speech: 'noun', meaning: 'A building where people live.', short: 'a house or home', more: '', forms: 'plural: casas', examples: [{ text: 'Mi casa es pequeña.', translation: 'My house is small.' }], synonyms: ['hogar'], opposites: [], translations: { en: 'house', es: 'casa', ar: 'بيت', zh: '房子', sw: 'nyumba', sv: 'hus', de: 'Haus', pt: 'casa', fr: 'maison' }, tip: 'Casa is feminine: la casa.' };
test('dictionary-forge: a Spanish word is explained, saved and downloaded as CSV, and becomes a crossword', 'dictionary-forge.html', async (page) => {
  await page.selectOption('#from', 'es');
  await page.selectOption('#to', 'en');
  await page.fill('#q', 'casa');
  await page.click('#go');
  await page.waitForSelector('#aiOut .meaning');
  expect(/house/.test(await page.textContent('#wikiOut')), 'the Wiktionary meaning is missing');
  expect(/Português/.test(await page.textContent('#alsoChips')), 'the other languages are missing');
  expect(await page.locator('#aiOut .tr button').count() === 8, 'the translations into the eight other languages are missing');
  await page.click('#saveBtn');
  const out = await downloadOf(page, () => page.click('#csvBtn'));
  const rows = out.buf.toString('utf8').replace(/^﻿/, '').trim().split(/\r\n/);
  expect(out.name === 'my-words.csv', 'unexpected file name ' + out.name);
  expect(rows[0] === 'Word,Language,Meaning,Meaning language' && rows[1] === 'casa,Spanish,a house or home,English', 'the CSV is wrong: ' + rows.join(' | '));
  // The saved word opens in Puzzle Forge as a word scramble, with its meaning as the clue.
  await Promise.all([page.waitForURL(/puzzle-forge\.html#words=/), page.click('#toScr')]);
  await page.waitForSelector('#scSlots .slot');
  expect(await page.textContent('#scClue') === 'a house or home' && await page.locator('#scSlots .slot').count() === 4, 'the saved word did not reach Puzzle Forge: ' + await page.textContent('#scClue'));
}, { setup: async ctx => {
  await ctx.route(/en\.wiktionary\.org\/api\/rest_v1\/page\/definition\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(DICT_WIKI) }));
  await ctx.route(/en\.wiktionary\.org\/w\/api\.php/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '["casa",[],[],[]]' }));
  await fakeAi(ctx, () => JSON.stringify(DICT_AI));
} });

test('dictionary-forge: when Wiktionary is busy it says so, and Try again loads the meanings', 'dictionary-forge.html', async (page, ctx) => {
  let busy = true;
  await ctx.route(/en\.wiktionary\.org\/api\/rest_v1\/page\/definition\//, r => busy ? r.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(DICT_WIKI) }));
  await page.selectOption('#from', 'es');
  await page.fill('#q', 'casa');
  await page.click('#go');
  await page.waitForSelector('#wikiRetry', { timeout: 15000 });
  expect(/busy right now/.test(await page.textContent('#wikiOut')), 'the busy message is missing: ' + await page.textContent('#wikiOut'));
  busy = false;
  await page.click('#wikiRetry');
  await page.waitForFunction(() => /house/.test(document.getElementById('wikiOut').textContent));
}, { setup: ctx => fakeAi(ctx, () => JSON.stringify(DICT_AI)) });

const aiModelsAsked = [];
test('ai-client: when the free Gemini model is overloaded, the answer comes from Flash-Lite instead', 'dictionary-forge.html', async (page) => {
  await page.selectOption('#from', 'es');
  await page.fill('#q', 'casa');
  await page.click('#go');
  await page.waitForSelector('#aiOut .meaning, #aiOut .warn', { timeout: 20000 });
  expect(await page.locator('#aiOut .meaning').count() === 1, 'no answer after the fallback: ' + await page.textContent('#aiOut'));
  expect(aiModelsAsked.join(',') === 'gemini-3.5-flash,gemini-3.5-flash-lite', 'the models asked were ' + aiModelsAsked.join(','));
}, { setup: async ctx => {
  aiModelsAsked.length = 0;
  await ctx.route(/en\.wiktionary\.org/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(DICT_WIKI) }));
  await ctx.route(/migabuilder-gemini/, async route => {
    const body = JSON.parse(route.request().postData() || '{}');
    aiModelsAsked.push(body.model);
    if (body.model === 'gemini-3.5-flash') return route.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.' }) });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: inTwo(JSON.stringify(DICT_AI)) } }] }) });
  });
} });

test('motor-forge: a bigger engine makes a car quicker, the spec sheet downloads, and a saved design opens again', 'motor-forge.html', async (page) => {
  const read = () => page.evaluate(() => { const G = window.MotorForge.G; return { hp: G.E.hp, t100: G.S.t100, top: G.top.v * 3.6, range: G.ec.range, mode: window.MotorForge.P.mode, fuel: window.MotorForge.P.fuel }; });
  await page.click('#preset-sedan');
  const before = await read();
  expect(before.hp > 120 && before.hp < 180 && before.t100 > 6 && before.t100 < 11, 'the family sedan is not realistic: ' + JSON.stringify(before));
  // A turbo and a longer stroke: more power, quicker to 100 km/h.
  await page.selectOption('#p_induction', 'turbo');
  await page.$eval('#p_stroke', e => { e.value = 95; e.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => window.MotorForge.P.stroke === 95 && window.MotorForge.G.E.liters > 2.1);
  const after = await read();
  expect(after.hp > before.hp * 1.4 && after.t100 < before.t100 - 1, 'the turbo did not make it faster: ' + JSON.stringify([before, after]));
  await page.click('#tabEngine');
  expect(await page.locator('#engineBox svg path').count() >= 2, 'the power and torque curve is missing');
  await page.click('#tabPerf');
  const spec = await downloadOf(page, () => page.click('#dlSpec'));
  const rows = spec.buf.toString('utf8').replace(/^\ufeff/, '').trim().split(/\r\n/).map(r => r.split(','));
  const val = k => (rows.find(r => r[0] === k) || [])[1];
  expect(/-spec\.csv$/.test(spec.name) && rows[0].join() === 'Item,Value,Unit', 'unexpected spec sheet: ' + spec.name + ' ' + rows[0]);
  expect(Math.abs(+val('0-100 km/h') - after.t100) < 0.01 && Math.abs(+val('Top speed') - after.top) < 1, 'the spec sheet does not match the page: ' + rows.slice(0, 20).join(' | '));
  const runCsv = await downloadOf(page, () => page.click('#dlCSV'));
  expect(runCsv.buf.toString('utf8').split(/\r\n/).length > 100, 'the test run CSV is too short');
  // Motorcycle: the superbike wheelies, an electric motor gives a range.
  await page.click('#modeBike');
  await page.click('#preset-superbike');
  const bike = await read();
  expect(bike.mode === 'bike' && bike.t100 < 4 && bike.top > 250, 'the superbike is not realistic: ' + JSON.stringify(bike));
  expect(/wheelie/.test(await page.textContent('#checks')), 'the wheelie check is missing');
  await page.selectOption('#p_fuel', 'electric');
  await page.waitForFunction(() => window.MotorForge.G.E.electric);
  const ev = await read();
  expect(ev.fuel === 'electric' && ev.range > 50 && ev.range < 600 && /kWh/.test(await page.textContent('#results')), 'the electric motorcycle has no range: ' + JSON.stringify(ev));
  // Save the design and open it again after a reset.
  const saved = await downloadOf(page, () => page.click('#saveJson'));
  const file = path.join(os.tmpdir(), 'motor-test.motor.json');
  fs.writeFileSync(file, saved.buf);
  await page.click('#modeCar');
  await page.setInputFiles('#openJson', file);
  await page.waitForFunction(() => window.MotorForge.P.mode === 'bike' && window.MotorForge.P.fuel === 'electric');
  await page.click('#tab3d');
  await page.click('#pinBtn');
  await page.click('#tabCompare');
  expect(await page.locator('#compareBox tr').count() === 2, 'the pinned design is not in the comparison');
});

test('plane-forge: a trainer flies like a real one, a heavier load and a tail-heavy CG are caught, and the spec sheet downloads', 'plane-forge.html', async (page) => {
  const read = () => page.evaluate(() => { const G = window.PlaneForge.G; return { to: G.to.ok ? G.to.ground : null, roc: G.c0.roc * 196.85, vmax: G.c0.vmax * 1.944, ceil: G.ceiling * 3.281, sm: G.sm, ld: G.ld, range: G.range }; });
  await page.click('#preset-trainer');
  const tr = await read();
  // Roughly a Cessna 172: 300 m take-off run, 700 ft/min, 120 kt, 14,000 ft.
  expect(tr.to > 150 && tr.to < 350 && tr.roc > 500 && tr.roc < 1000 && tr.vmax > 105 && tr.vmax < 140 && tr.ceil > 11000 && tr.ceil < 20000 && tr.sm > 0.05 && tr.sm < 0.25, 'the trainer is not realistic: ' + JSON.stringify(tr));
  await page.$eval('#p_structure', e => { e.value = 900; e.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => window.PlaneForge.P.structure === 900 && window.PlaneForge.G.A.m > 1300);
  const heavy = await read();
  expect(heavy.to > tr.to * 1.3 && heavy.roc < tr.roc - 150, 'a heavier plane did not take off longer and climb slower: ' + JSON.stringify([tr, heavy]));
  await page.$eval('#p_cg', e => { e.value = 58; e.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => window.PlaneForge.P.cg === 58 && window.PlaneForge.G.sm < 0);
  expect(/neutral point/.test(await page.textContent('#checks')) && (await read()).sm < 0, 'a tail-heavy plane was not called unstable');
  // A glider glides far and a business jet flies high and fast.
  await page.click('#preset-glider');
  const gl = await read();
  expect(gl.ld > 30 && /tow/.test(await page.textContent('#results')), 'the glider is wrong: ' + JSON.stringify(gl));
  await page.click('#preset-bizjet');
  const jet = await read();
  expect(jet.vmax > 380 && jet.ceil > 35000 && jet.range > 1500, 'the business jet is wrong: ' + JSON.stringify(jet));
  for (const t of ['#tabPerf', '#tabClimb', '#tabEngine', '#tabStab']) { await page.click(t); }
  expect(await page.locator('#stabBox svg').count() === 1, 'the stability drawing is missing');
  await page.click('#tabPerf');
  expect(await page.locator('#perfBox svg path').count() >= 4, 'the thrust and drag curves are missing');
  const spec = await downloadOf(page, () => page.click('#dlSpec'));
  const rows = spec.buf.toString('utf8').replace(/^\ufeff/, '').trim().split(/\r\n/).map(r => r.split(','));
  const val = k => (rows.find(r => r[0] === k) || [])[1];
  expect(/-spec\.csv$/.test(spec.name) && Math.abs(+val('Service ceiling') - jet.ceil / 3.281) < 1 && +val('Range with reserve') === Math.round(jet.range), 'the spec sheet does not match the page: ' + rows.slice(0, 30).join(' | '));
  const env = await downloadOf(page, () => page.click('#dlCSV'));
  expect(env.buf.toString('utf8').split(/\r\n/).length > 100, 'the flight envelope CSV is too short');
  // Save the jet, change it, and open it again.
  const saved = await downloadOf(page, () => page.click('#saveJson'));
  const file = path.join(os.tmpdir(), 'plane-test.plane.json');
  fs.writeFileSync(file, saved.buf);
  await page.click('#preset-micro');
  await page.setInputFiles('#openJson', file);
  await page.waitForFunction(() => window.PlaneForge.P.engine === 'jet' && window.PlaneForge.P.engines === 2);
});

test('cube-forge: solves a scrambled 3×3 and 2×2 step by step, spots a flipped edge, takes back a 4×4, and the solution downloads', 'cube-forge.html', async (page) => {
  const idle = () => page.evaluate(() => window.CubeForge.waitIdle());
  const solveAll = async () => {
    await page.click('#solveBtn');
    await page.waitForSelector('#solveOut .mv');
    const n = await page.locator('#solveOut .mv').count();
    await page.locator('#solveOut .mv').nth(n - 1).click();
    await page.click('#nextBtn'); await idle();
    return n;
  };
  await page.click('#preset-c3');
  const scramble = "R U R' F2 D L' B U2 R2 F' L D2 B' U";
  await page.fill('#algInput', scramble);
  await page.click('#algPlay'); await idle();
  expect(!(await page.evaluate(() => window.CubeForge.isSolved())), 'the scramble did not scramble the cube');
  await page.click('#solveBtn');
  const titles = await page.locator('#solveOut .stage h4').allTextContents();
  expect(['White cross', 'White corners', 'Middle layer', 'Twist yellow corners'].every(t => titles.some(x => x.includes(t))), 'the beginner steps are missing: ' + titles.join(' | '));
  const out = await downloadOf(page, () => page.click('#dlSolution'));
  const txt = out.buf.toString('utf8');
  const moves = (/All moves: (.*)/.exec(txt) || [])[1];
  expect(/-solution\.txt$/.test(out.name) && moves && /Step 1/.test(txt), 'the solution file is wrong: ' + txt.slice(0, 300));
  expect(await page.evaluate(([s, m]) => { const E = window.CubeForge.E, p = new E.Puzzle([3, 3, 3]); p.apply(s); p.apply(m); return p.isSolved(); }, [scramble, moves.trim()]), 'the downloaded moves do not solve the cube');
  const n3 = await solveAll();
  expect(n3 > 20 && await page.evaluate(() => window.CubeForge.isSolved()) && /Solved/.test(await page.textContent('#badge')), 'playing the solution did not solve the 3×3');
  // 2×2
  await page.click('#preset-c2');
  await page.click('#scrambleBtn'); await idle();
  await solveAll();
  expect(await page.evaluate(() => window.CubeForge.isSolved()), 'the 2×2 solution did not solve it');
  // A flipped edge painted on a 3×3 is caught.
  await page.click('#preset-c3');
  await page.click('#tabNet');
  const [a, b] = await page.evaluate(() => { const p = window.CubeForge.pz; return [p.slotAt([0, 2, 2], [0, 1, 0]), p.slotAt([0, 2, 2], [0, 0, 1])]; });
  await page.click('#paint-green'); await page.click(`#netBox rect[data-slot="${a}"]`);
  await page.click('#paint-yellow'); await page.click(`#netBox rect[data-slot="${b}"]`);
  await page.click('#netSolve');
  expect(/flipped/.test(await page.textContent('#solveOut')), 'a flipped edge was not reported: ' + await page.textContent('#solveOut'));
  // 4×4: scramble, undo, then take back every turn.
  await page.click('#paintOff').catch(() => {});
  await page.click('#preset-c4');
  await page.click('#scrambleBtn'); await idle();
  await page.click('#pad button[data-f="R"][data-s=""]'); await idle();
  await page.click('#undoBtn'); await idle();
  await solveAll();
  expect(await page.evaluate(() => window.CubeForge.isSolved()), 'taking back the 4×4 turns did not solve it');
  // A cuboid only allows half turns on its non-square sides.
  await page.click('#preset-domino');
  expect(await page.locator('#pad button[data-f="R"][data-s=""]').isDisabled() && !(await page.locator('#pad button[data-f="U"][data-s=""]').isDisabled()), 'the 3×3×2 allows the wrong turns');
});

const fallbackModels = [];
test('gemini-fallback: Game Forge (an older AI tool) switches to Flash-Lite when Gemini Flash is overloaded', 'game-forge.html', async (page) => {
  await page.fill('#brief', 'A cat jumps between rooftops collecting fish.');
  await page.click('#draftBtn');
  await page.waitForFunction(() => !document.getElementById('draftBtn').disabled && /fish-game-ok/.test(document.getElementById('preview').srcdoc || ''), null, { timeout: 30000 });
  expect(fallbackModels.join(',') === 'gemini-3.5-flash,gemini-3.5-flash-lite', 'the models asked were ' + fallbackModels.join(','));
}, { setup: async ctx => {
  fallbackModels.length = 0;
  await ctx.route(/migabuilder-gemini/, async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
    const body = JSON.parse(route.request().postData() || '{}');
    fallbackModels.push(body.model);
    if (body.model === 'gemini-3.5-flash') return route.fulfill({ status: 503, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ error: { code: 503, message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.' } }) });
    const game = '<!doctype html><html><body><canvas width="400" height="300"></canvas><script>/* fish-game-ok */</script></body></html>';
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: inTwo(game) } }] }) });
  });
} });

// Question banks built in the page's own code: every answer key must be right and listed exactly once.
function questionBank(file, start, end, globals) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const js = src.slice(src.indexOf(start), src.indexOf(end));
  return new Function(globals + js + ';buildBank();return bank;')();
}
test('reasoning-test: the 1,050 questions are all different, each has one right answer among four choices, and every kind of logic question is used', 'reasoning-test.html', async (page) => {
  const bank = await page.evaluate(() => MigaQuestions.bank());
  const texts = new Set(), kinds = {}; let n = 0;
  for (const b of Object.keys(bank)) for (const q of bank[b]) {
    n++; texts.add(q.text.toLowerCase()); (kinds[q.type] = kinds[q.type] || new Set()).add(q.shape);
    expect(!/undefined|NaN|null/.test(JSON.stringify(q)), 'broken question: ' + q.text);
    expect(q.options.length === 4 && new Set(q.options).size === 4, 'choices repeat: ' + q.text + ' → ' + q.options.join(' / '));
    expect(q.options.filter(o => o === q.correct).length === 1, 'the answer is not a choice: ' + q.text);
    // The hint never gives the answer away; only the last step does.
    expect(q.hint && q.steps.length >= 2 && q.steps[q.steps.length - 1].includes(q.correct), 'no hint or no steps to the answer: ' + q.text);
    expect(!q.steps.slice(0, -1).some(x => x.endsWith(': ' + q.correct)), 'the answer comes before the last step: ' + q.text);
    let m = q.text.match(/It turns (\d+) into (\d+) and (\d+) into (\d+)\. What does it turn (\d+) into/);
    if (m) { const k = (m[4] - m[2]) / (m[3] - m[1]); expect(String(+m[2] + (m[5] - m[1]) * k) === q.correct, 'wrong key: ' + q.text + ' → ' + q.correct); }
    // Work out "who is oldest / second tallest / in the middle" again from the clues alone.
    m = q.text.match(/^(.*) Who is (.*)\?$/);
    if (m && /than/.test(m[1])) {
      const over = [...m[1].matchAll(/(\w+) is (\w+) than (\w+)\./g)].map(c => /older|taller|faster/.test(c[2]) ? [c[1], c[3]] : [c[3], c[1]]);
      const rank = {}; for (const c of over) { rank[c[0]] = rank[c[0]] || 0; rank[c[1]] = rank[c[1]] || 0; }
      for (let i = 0; i < 6; i++) for (const [x, y] of over) rank[y] = Math.max(rank[y], rank[x] + 1);
      const line = Object.keys(rank).sort((x, y) => rank[x] - rank[y]), low = /youngest|shortest|slowest/.test(m[2]);
      const at = /middle/.test(m[2]) ? 2 : (/second/.test(m[2]) ? 1 : 0);
      expect((low ? line.reverse() : line)[at] === q.correct, 'wrong order: ' + q.text + ' → ' + q.correct);
    }
  }
  expect(n === 1050 && texts.size === 1050, 'expected 1,050 different questions, found ' + texts.size + ' of ' + n);
  expect(kinds.Logic.size >= 10, 'too few kinds of logic question: ' + [...kinds.Logic].join(', '));
});
test('reasoning-test: visual puzzles have one right picture among six, the time limit ends the test, and nothing is sent', 'reasoning-test.html', async (page) => {
  const sent = []; page.on('request', r => { if (/test-result/.test(r.url())) sent.push(r.url()); });
  const bad = await page.evaluate(() => {
    const bits = { 'The third picture is the first two laid on top of each other.': (x, y) => x | y, 'Lay the first two pictures on top of each other: parts that are in both disappear.': (x, y) => x ^ y, 'Only the parts that are in both of the first two pictures stay.': (x, y) => x & y, 'Take the parts of the second picture away from the first.': (x, y) => x & ~y };
    const out = [];
    for (let k = 0; k < 20; k++) for (const p of MigaVisual.make(70)) {
      const c = p.data.cells, a = p.data.answer, say = m => out.push(m + ': ' + p.why.join(' '));
      if (p.options.length !== 6 || new Set(p.options).size !== 6) say('choices repeat');
      if (JSON.stringify(p.data.options[p.correct]) !== JSON.stringify(a)) say('wrong key');
      for (const w of p.why) {
        const f = bits[w]; if (f && f(c[6].set, c[7].set) !== a.set) say('wrong combination');
        const m = w.match(/^The (arrow|long hand|short hand) turns (\d+)° (counter-)?clockwise/);
        if (m) { const key = { arrow: 'turn', 'long hand': 'long', 'short hand': 'short' }[m[1]]; if ((c[7][key] + (m[3] ? -m[2] : +m[2]) + 360) % 360 !== a[key]) say('wrong turn'); }
        const d = w.match(/^The (black|white) dot moves (counter-)?clockwise.*: (\d)\.$/);
        if (d && (c[7][d[1]] + (d[2] ? -d[3] : +d[3]) + 8) % 8 !== a[d[1]]) say('wrong move');
        if (/first two together/.test(w) && c[6].count + c[7].count !== a.count) say('wrong sum');
        const u = w.match(/^Every row uses each (shape|shading|size|number of shapes) once/);
        if (u) { const key = { shape: 'shape', shading: 'fill', size: 'size', 'number of shapes': 'count' }[u[1]]; if (new Set([c[6][key], c[7][key], a[key]]).size !== 3) say('repeated in the row'); }
      }
    }
    return out;
  });
  expect(!bad.length, bad.slice(0, 3).join(' | '));
  await page.selectOption('#kind', 'visual'); await page.selectOption('#limit', 'yes'); await page.selectOption('#length', '21'); await page.click('#startBtn');
  expect(await page.locator('#puzzle svg').count() === 8 && await page.locator('#answers svg').count() === 6, 'the puzzle is not drawn');
  await page.click('.answer >> nth=2'); await page.click('#nextBtn'); await page.click('#nextBtn');
  expect((await page.textContent('#answered')) === '1' && /^3 /.test(await page.textContent('#pos')), 'skipping a question does not work');
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 15 * 60000; });
  await page.waitForSelector('#timeUp:visible', { timeout: 5000 });
  expect(await page.locator('.review').count() === 21, 'not every puzzle is in the review');
  expect(!(await page.isVisible('#communityBenchmark')) && !sent.length, 'a visual test was sent to the community average');
});
test('reasoning-test: a shared link gives the same questions, one skill can be practised, a worksheet has its answers, and progress is remembered', 'reasoning-test.html', async (page, ctx) => {
  const answerAll = async p => { const seen = []; for (;;) { seen.push(await p.innerHTML('#puzzle') + await p.textContent('#question')); await p.click('.answer >> nth=0'); const [at, of] = (await p.textContent('#pos')).split(' / '); await p.click('#nextBtn'); if (at === of) return seen.join(); } };
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await page.selectOption('#kind', 'visual'); await page.selectOption('#focus', '2'); await page.selectOption('#length', '7');
  await page.click('#shareSet'); const url = await page.inputValue('#shareBox input');
  await page.click('#printSet'); await page.waitForFunction(() => window.__printed);
  expect(await page.locator('#sheet .item').count() === 7 && await page.locator('#sheet .key > div').count() === 7 && (await page.textContent('#sheet .key')).includes(url), 'the worksheet or its answers are not complete');
  await page.click('#startBtn'); const mine = await answerAll(page);
  expect(/Turning/.test(await page.textContent('#categoryGrid')) && await page.locator('#categoryGrid .category').count() === 1, 'the test is not only about turning');
  const other = await page.context().newPage(); await other.goto(url);
  expect(await other.isVisible('#sharedNote') && await other.isVisible('#history') && /\/ 7/.test(await other.textContent('#history')), 'the shared note or the saved progress is missing');
  await other.click('#startBtn'); expect((await answerAll(other)) === mine, 'the shared link gives other questions');
  await other.click('#restartBtn'); await other.selectOption('#kind', 'kids'); await other.selectOption('#length', '21'); await other.click('#startBtn');
  expect(await other.locator('#answers svg').count() === 4, 'the children\'s puzzles do not have four choices');
  await other.close();
});
test('reasoning-test: number and logic questions are translated in every language, with four different choices', 'reasoning-test.html', async (page) => {
  for (const lang of ['es', 'ar', 'zh', 'sw', 'sv', 'de', 'pt', 'fr']) {
    const bad = await page.evaluate(l => {
      I18N.setLang(l); const S = MigaQuestions.show, out = [], names = /\b(Lina|Omar|Kai|Maya|Noah|Zuri|Ines|Tomas|nims|tals|rofs|bliks|dorps|zeps|wugs|mibs|plons|kests)\b/g;
      for (const q of Object.values(MigaQuestions.bank()).flat()) {
        if (q.type === 'Verbal reasoning') continue;
        for (const t of [q.text, q.hint].concat(q.steps)) { const x = S(t); if (/\{\d/.test(x) || (x === t && /[a-z]{3}/i.test(t.replace(names, '')))) out.push(t + ' → ' + x); }
        if (new Set(q.options.map(S)).size !== 4) out.push('choices repeat: ' + q.options.map(S).join(' / '));
      }
      return out;
    }, lang);
    expect(!bad.length, lang + ': ' + bad.slice(0, 3).join(' | '));
    expect(await page.inputValue('#kind') === 'logic', lang + ' does not start with the translated questions');
  }
});
test('reasoning-test: a hint, step-by-step reasoning, stars after each answer, and three daily puzzles that are the same for everybody', 'reasoning-test.html', async (page, ctx) => {
  await page.selectOption('#kind', 'kids'); await page.selectOption('#length', '7');
  expect(await page.inputValue('#when') === 'each', 'children do not get their stars after each question');
  await page.click('#startBtn'); await page.click('#hintBtn');
  expect(/💡 \w/.test(await page.textContent('#hintText')) && !(await page.isVisible('#thinkSteps')), 'the hint is missing');
  while (await page.isVisible('#thinkBtn')) await page.click('#thinkBtn');
  const letter = (await page.textContent('#thinkSteps li:last-child')).match(/answer is: ([A-D])$/)[1];
  await page.click(`.answer:has(b:text-is("${letter}"))`);
  expect(await page.isVisible('.answer.is-right') && /with help/.test(await page.textContent('#feedback')) && /Stars: 0/.test(await page.textContent('#feedback')), 'an opened answer earned a star');
  await page.click('#nextBtn'); await page.click('.answer >> nth=0');
  expect(await page.locator('.answer:disabled').count() === 4 && /Stars: [01]/.test(await page.textContent('#feedback')), 'no feedback after the answer');
  const daily = async p => { const seen = []; for (let i = 0; i < 3; i++) { seen.push(await p.textContent('#question') + await p.innerHTML('#puzzle')); await p.click('.answer >> nth=0'); await p.click('#nextBtn'); } return seen.join(); };
  await page.goto(page.url().split('?')[0] + '?daily=1'); const mine = await daily(page);
  expect(/Days in a row: 1/.test(await page.textContent('#dailyDone')) && /^[⬛🟩🟨]{3}$/u.test((await page.textContent('#dailyDone .grid3')).trim()), 'the daily result is missing');
  const c = await ctx.browser().newContext(); const other = await c.newPage(); await other.goto(page.url()); expect(await daily(other) === mine, 'another device gets other daily puzzles'); await c.close();
  // The next day the streak grows and the puzzles change.
  await page.evaluate(() => { const d = JSON.parse(localStorage.migabuilderReasoningDaily); d.day--; localStorage.migabuilderReasoningDaily = JSON.stringify(d); });
  await page.reload(); await daily(page); expect(/Days in a row: 2/.test(await page.textContent('#dailyDone')), 'the streak did not grow');
});
test('reasoning-test: pupils join by link and the teacher sees their scores, the hardest questions and a CSV', 'reasoning-test.html', async (page, ctx) => {
  await page.selectOption('#length', '7'); await page.click('#classBtn'); await page.waitForSelector('#classInvite input', { timeout: 20000 });
  const link = await page.inputValue('#classInvite input'), phones = [];
  for (const name of ['Ana', '=Ben <b>']) {
    const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c);
    const p = await c.newPage(); await p.goto(link); await p.fill('#pupilName', name); await p.click('#joinBox .btn'); phones.push(p);
    await p.waitForFunction(() => /Connected/.test(document.getElementById('classStatus').textContent), null, { timeout: 40000 });
  }
  const [ana, ben] = phones; expect(await ana.textContent('#question') === await ben.textContent('#question'), 'pupils get different questions');
  // Ana answers everything right (the key comes from the question bank); Ben skips everything.
  for (let i = 0; i < 7; i++) {
    await ana.evaluate(() => { const t = document.getElementById('question').textContent, q = Object.values(MigaQuestions.bank()).flat().find(x => x.text === t); [...document.querySelectorAll('.answer')].find(b => b.dataset.value === q.correct).click(); });
    await ana.click('#nextBtn');
  }
  ben.on('dialog', d => d.accept()); await ben.click('#hintBtn'); for (let i = 0; i < 7; i++) await ben.click('#nextBtn');
  await page.waitForFunction(() => (document.getElementById('classTable').textContent.match(/✓/g) || []).length === 2, null, { timeout: 15000 });
  const rows = await page.$$eval('#classTable tbody tr', r => r.map(x => [...x.cells].slice(0, 4).map(c => c.textContent).join('|')));
  expect(rows[0] === 'Ana|✓ 7 / 7|7|0' && rows[1] === '=Ben <b>|✓ 0 / 7|0|1', 'wrong table: ' + rows.join(' // '));
  expect(/1 \(1×\)/.test(await page.textContent('#classHard')), 'the missed questions are not listed');
  expect(/teacher’s screen/.test(await ana.textContent('#sentNote')), 'the pupil is not told that the result arrived');
  const csv = (await downloadOf(page, () => page.click('#classCsv'))).buf.toString('utf8');
  expect(/"Ana","7","7","0"/.test(csv) && /"'=Ben <b>","0","0","1"/.test(csv), 'wrong CSV: ' + csv);
  for (const p of phones) await p.context().close();
}, { setup: fakeLink });
test('reasoning-test: missed kinds come back as new questions until they are right, and are read aloud on request', 'reasoning-test.html', async (page) => {
  await page.evaluate(() => { window.said = []; speechSynthesis.speak = u => said.push(u.lang + '|' + u.text); speechSynthesis.getVoices = () => []; });
  page.removeAllListeners('dialog'); page.on('dialog', d => d.accept());
  const right = p => p.evaluate(() => {
    const t = document.getElementById('question').textContent, q = Object.values(MigaQuestions.bank()).flat().find(x => x.text === t);
    [...document.querySelectorAll('.answer')].find(b => b.dataset.value === q.correct).click(); });
  expect(!(await page.isVisible('#mistakesCard')), 'mistakes are offered before a test');
  await page.selectOption('#kind', 'logic'); await page.selectOption('#length', '7'); await page.click('#startBtn');
  await page.click('#readBtn'); const q = await page.textContent('#question');
  let said = await page.evaluate(() => said); expect(said[0].startsWith('en-US|' + q.slice(0, 15)) && said.length === 5, 'the question and choices are not read: ' + said.join(' / '));
  await page.click('#hintBtn'); said = await page.evaluate(() => said); expect(said.length === 6, 'the hint is not read');
  await page.click('#readBtn');
  // Two questions are missed, five are right.
  for (let i = 0; i < 7; i++) { if (i > 1) await right(page); await page.click('#nextBtn'); }
  expect(await page.evaluate(() => said.length) === 6, 'it still reads after it was turned off');
  await page.click('#mistakesDone');
  const kinds = await page.evaluate(() => JSON.parse(localStorage.migabuilderReasoningMissed)); expect(kinds.length === 2, 'wrong list of mistakes: ' + JSON.stringify(kinds));
  const seen = []; for (let i = 0; i < 7; i++) { seen.push(await page.evaluate(() => { const t = document.getElementById('question').textContent; return Object.values(MigaQuestions.bank()).flat().find(x => x.text === t).type; })); await right(page); await page.click('#nextBtn'); }
  expect(seen.every(t => kinds.some(k => k.t === t)), 'other skills were asked: ' + seen.join());
  expect(/All your mistakes are practised/.test(await page.textContent('#resultCopy')) && !(await page.isVisible('#mistakesDone')), 'practised mistakes are not cleared');
  // Picture puzzles, for children too.
  for (const kind of ['visual', 'kids']) {
    await page.reload(); await page.selectOption('#kind', kind); await page.selectOption('#length', '7'); await page.selectOption('#when', 'end'); await page.click('#startBtn');
    for (let i = 0; i < 7; i++) await page.click('#nextBtn');
    await page.click('#mistakesDone'); expect(await page.locator('#answers.pics .answer').count() === (kind === 'kids' ? 4 : 6), 'wrong pictures for ' + kind);
    await page.evaluate(() => localStorage.removeItem('migabuilderReasoningMissed'));
  }
});
test('reasoning-test: each child has a profile, a diploma is printed, and the four-week plan moves on one step a day', 'reasoning-test.html', async (page) => {
  page.on('dialog', d => d.accept('Mia').catch(() => {}));
  const fake = () => { window.print = () => { window.__printed = document.body.classList.contains('sheet-on') ? document.getElementById('sheet').textContent : 'report'; }; }; await page.addInitScript(fake); await page.evaluate(fake);
  await page.evaluate(() => { localStorage.setItem('migabuilderReasoningDaily', JSON.stringify({ day: 5, streak: 1, marks: [2, 2, 2] })); });
  const add = async n => { await page.click('#whoBox [data-add]'); await page.fill('#whoName', n); await page.click('#whoForm .btn'); };
  const solve = async wrong => { for (let i = 0; await page.isVisible('#test'); i++) { await page.evaluate(wrong => { const b = [...document.querySelectorAll('#answers .answer')]; window.__n = (window.__n || 0) + 1; b[wrong ? 0 : window.__n % b.length].click(); }, wrong); await page.click('#nextBtn'); if (i > 40) throw new Error('the test does not end'); } };
  await add('Ana <b>'); await page.selectOption('#length', '7'); await page.click('#startBtn'); await solve();
  await page.click('#diplomaBtn'); await page.waitForFunction(() => window.__printed); const paper = await page.evaluate(() => window.__printed);
  expect(/Ana <b>/.test(paper) && /Right answers: \d of 7/.test(paper) && /Not an IQ score/.test(paper), 'the diploma is wrong: ' + paper);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Print report').click()); expect(await page.evaluate(() => window.__printed) === 'report', 'the report prints the diploma');
  await page.click('#restartBtn'); expect(await page.isVisible('#history'), 'the result is not kept');
  await add('Ben'); expect(!await page.isVisible('#history'), 'Ben sees the results of Ana'); await page.click('#whoBox [data-id=""]'); expect(!await page.isVisible('#history') && /Days in a row/.test(await page.textContent('#dailyState')), 'the results from before the profiles are gone');
  await page.click('#whoBox .who:has-text("Ana")'); await page.reload(); expect(await page.isVisible('#history') && await page.getAttribute('#whoBox .who:has-text("Ana")', 'aria-pressed') === 'true', 'the chosen profile is not kept');
  await page.click('#whoBox [data-del]'); expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('@')).length) === 0 && await page.evaluate(() => !!localStorage.getItem('migabuilderReasoningDaily')), 'deleting a profile leaves or removes the wrong results');
  // the plan
  await page.click('#planCard summary'); await page.click('[data-plan=self]'); await page.click('[data-plan=go]');
  expect(await page.textContent('#pos') === '1 / 8', 'the plan has the wrong length'); for (let i = 0; i < 4; i++) { await page.click('#answers .answer >> nth=0'); await page.click('#nextBtn'); } expect(await page.isVisible('#breakNote'), 'no break halfway'); await solve(true);
  expect(/Day 1 of 28 is done/.test(await page.textContent('#resultTitle')) && !await page.isVisible('#diplomaBtn'), 'the day is not counted'); await page.click('#restartBtn'); expect(/Today is done/.test(await page.textContent('#planBox')), 'a second day can be played today');
  const step = (n, ago, kids) => page.evaluate(([n, ago, kids]) => { const d = new Date(), day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); localStorage.setItem('migabuilderReasoningPlan', JSON.stringify({ step: n, last: day - ago, kids })); }, [n, ago, kids]).then(() => page.reload()).then(() => page.click('#planCard summary'));
  await step(6, 1); expect(/Rest day/.test(await page.textContent('#planBox')) && !await page.isVisible('[data-plan=go]'), 'no rest day'); await step(6, 2); expect(/Day 8 of 28/.test(await page.textContent('#planBox')), 'the rest day does not pass');
  for (const [n, kids] of [[2, false], [4, false], [26, false], [22, true], [24, false]]) { await step(n, 1, kids); await page.click('[data-plan=go]'); const m = await page.textContent('#qmeta'); expect(/^1 \/ [5-8]$/.test(await page.textContent('#pos')) && (n < 20 || /Level [4-7]/.test(m)), 'plan step ' + n + ' is wrong: ' + m); }
  await step(28, 1); await add('Cid'); expect(await page.isVisible('[data-plan=self]'), 'the plan is shared between profiles'); await page.click('#whoBox [data-id=""]'); await page.click('[data-plan=dip]'); await page.waitForFunction(() => /Mia[^]*four weeks/.test(window.__printed || ''));
});
test('reasoning-test: own questions are mixed in, shared by link, sent to the class, and the class gets diplomas', 'reasoning-test.html', async (page, ctx) => {
  await page.click('#ownCard summary'); await page.fill('#ownText', 'Half of 90?\n* 45\n40\n> 90 : 2\n\nNo star here\na\nb\n\nWhich <b> is a fruit?\nChair\n* Äpple'); expect(/not ready: 1/.test(await page.textContent('#ownSay')) && await page.isChecked('#ownMix'), 'the own questions are read wrong');
  await page.selectOption('#kind', 'kids'); await page.selectOption('#length', '7'); await page.click('#shareSet'); const url = await page.inputValue('#shareBox input'); expect(/&?#own=/.test(url), 'the own questions are not in the link');
  const c = await ctx.browser().newContext(), p = await c.newPage(); p.on('dialog', d => d.accept()); await p.addInitScript(() => localStorage.setItem('migabuilderReasoningOwn', JSON.stringify({ on: true, text: 'Mine?\n* a\nb' }))); await p.goto(url); await p.click('#startBtn'); const seen = [];
  for (let i = 0; i < 9; i++) { seen.push(await p.textContent('#question')); if (/Half of 90/.test(seen[i])) { await p.click('#answers .answer[data-value="45"]'); expect(/90 : 2/.test(await p.textContent('#feedback')), 'the explanation is missing'); } await p.click('#nextBtn'); }
  expect(seen.includes('Half of 90?') && seen.includes('Which <b> is a fruit?') && !seen.includes('Mine?'), 'the shared set is wrong: ' + seen); expect(/Own questions/.test(await p.textContent('#categoryGrid')) && !/Level 0/.test(await p.textContent('#results')), 'the result of the own questions is wrong');
  await p.goto(url.split('#')[0]); await p.click('#startBtn'); expect(await p.textContent('#pos') === '1 / 7', 'my own questions sneak into a shared set'); await c.close();
  // a class
  await page.click('#classBtn'); await page.waitForSelector('#classInvite input', { timeout: 20000 }); const link = await page.inputValue('#classInvite input'); expect(/&own=1$/.test(link), 'the class link is wrong: ' + link);
  const c2 = await ctx.browser().newContext(); await fakeLink(c2); const k = await c2.newPage(); k.on('dialog', d => d.accept()); await k.goto(link); await k.fill('#pupilName', 'Ana <i>'); await k.click('#joinBox .btn'); await k.waitForSelector('#test:not(.hidden)', { timeout: 40000 }); expect(await k.textContent('#pos') === '1 / 9', 'the pupil has another set');
  for (let i = 0; i < 9; i++) { if (/Half of 90/.test(await k.textContent('#question'))) await k.click('#answers .answer[data-value="45"]'); await k.click('#nextBtn'); }
  await page.waitForFunction(() => /✓ 1 \/ 9/.test(document.getElementById('classTable').textContent)); await page.evaluate(() => { window.print = () => { window.__printed = document.getElementById('sheet').textContent; }; }); await page.click('#classDiplomas'); await page.waitForFunction(() => /Ana <i>[^]*Right answers: 1 of 9/.test(window.__printed || ''));
  await c2.close(); await page.click('#classEnd');
  // a team race with picture puzzles
  await page.click('#teamBtn'); await page.waitForSelector('.mc-teams', { timeout: 20000 }); const qs = await page.evaluate(() => MigaClass.current.questions.map(q => [q.opts.length, q.a, !!q.pic]));
  expect(qs.length === 12 && qs.every(q => q[1] >= 0 && q[1] < q[0]) && qs.filter(q => q[2]).length === 10, 'the team race is wrong: ' + JSON.stringify(qs));
}, { setup: fakeLink, timeout: 120000 });
test('reasoning-test: the calendar shows the solved days and the reminder repeats every day', 'reasoning-test.html', async (page) => {
  await page.goto(page.url() + '?daily=1'); for (let i = 0; i < 3; i++) { await page.click('.answer >> nth=0'); await page.click('#nextBtn'); }
  await page.click('#restartBtn'); await page.click('#calBtn');
  expect(/played this month: 1/.test(await page.textContent('#calCount')) && /\d\/3/.test(await page.textContent('#calGrid .today')), 'today is not in the calendar');
  await page.fill('#remindAt', '07:58');
  const ics = (await downloadOf(page, () => page.click('#remindBtn'))).buf.toString('utf8');
  expect(/DTSTART:\d{8}T075800\r\nDTEND:\d{8}T080300\r\nRRULE:FREQ=DAILY/.test(ics) && /reasoning-test(\.html)?\?daily=1/.test(ics) && /BEGIN:VALARM/.test(ics), 'wrong reminder: ' + ics);
  expect(/T075800%2F|T075800\//.test(await page.getAttribute('#remindGoogle', 'href')), 'the Google link has another time');
});
test('reasoning-test: a missed question opens on the big screen with its steps, one at a time', 'reasoning-test.html', async (page, ctx) => {
  await page.selectOption('#length', '7'); await page.click('#classBtn'); await page.waitForSelector('#classInvite input', { timeout: 20000 });
  const c = await ctx.browser().newContext(); await fakeLink(c); const p = await c.newPage(); p.on('dialog', d => d.accept());
  await p.goto(await page.inputValue('#classInvite input')); await p.fill('#pupilName', 'Ana'); await p.click('#joinBox .btn');
  await p.waitForFunction(() => /Connected/.test(document.getElementById('classStatus').textContent), null, { timeout: 40000 });
  const asked = []; for (let i = 0; i < 7; i++) { asked.push(await p.textContent('#question')); await p.click('#nextBtn'); }
  await page.waitForFunction(() => /✓/.test(document.getElementById('classTable').textContent), null, { timeout: 15000 });
  await page.click('#classHard [data-q="2"]');
  expect(await page.textContent('.bigscreen .question') === asked[1] && /missed it: 1 of 1/.test(await page.textContent('.bigscreen .bighead')), 'the big screen shows another question');
  expect(await page.locator('.bigscreen .is-right').count() === 0, 'the answer shows at once');
  await page.setViewportSize({ width: 390, height: 640 });
  while (await page.isEnabled('.bigscreen [data-a=step]')) {
    await page.click('.bigscreen [data-a=step]');
    expect(await page.evaluate(() => document.querySelector('.bigscreen ol li:last-child').getBoundingClientRect().bottom <= document.querySelector('.bigscreen .navrow').getBoundingClientRect().top + 1), 'a new step is out of sight on a small screen');
  }
  expect(await page.locator('.bigscreen .is-right').count() === 1 && await page.locator('.bigscreen ol li').count() > 1, 'the steps or the answer are missing');
  await page.click('.bigscreen [data-a="1"]'); expect(await page.textContent('.bigscreen .question') === asked[2], 'Next does not show the next question');
  await page.click('.bigscreen [data-a=close]'); expect(await page.locator('.bigscreen').count() === 0, 'the big screen stays open');
}, { setup: fakeLink });
test('reasoning-test: a race on two phones gives the point to the fastest right answer, and can be played again', 'reasoning-test.html', async (page, ctx) => {
  await page.selectOption('#kind', 'logic'); await page.click('#raceBtn'); await page.waitForSelector('#raceInvite input', { timeout: 20000 });
  const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c); const other = await c.newPage(); other.on('dialog', d => d.accept());
  await other.goto(await page.inputValue('#raceInvite input')); await other.click('#raceBox .btn');
  const pick = (p, ok) => p.evaluate(ok => { const t = document.querySelector('#raceBox .question').textContent, q = Object.values(MigaQuestions.bank()).flat().find(x => x.text === t), b = [...document.querySelectorAll('#raceBox .answer')]; b[(q.options.indexOf(q.correct) + (ok ? 0 : 1)) % 4].click(); }, ok);
  const at = (p, n) => p.waitForFunction(n => document.querySelector('#raceBox .bank')?.textContent.includes(n + ' / 7') && !document.querySelector('#raceBox .racewhy'), n, { timeout: 40000 });
  const score = async p => (await p.textContent('#raceScore strong')).trim();
  await at(page, 1); await at(other, 1); expect(await page.textContent('#raceBox .question') === await other.textContent('#raceBox .question'), 'the phones show different questions');
  await pick(other, true); await other.waitForTimeout(400); await page.waitForSelector('#raceBox .racewhy', { timeout: 5000 });
  expect(await score(page) === '0 – 1' && await score(other) === '1 – 0', 'the faster phone did not get the point');
  await at(page, 2); await at(other, 2); await pick(other, false); await page.waitForTimeout(600);
  expect(/Take your time/.test(await page.textContent('#raceStatus')), 'the other is not told about the miss');
  await pick(page, true); await other.waitForSelector('#raceBox .racewhy'); expect(await score(page) === '1 – 1' && await score(other) === '1 – 1', 'a wrong but faster answer took the point');
  for (let i = 3; i <= 7; i++) { await at(page, i); await at(other, i); await pick(page, true); await other.waitForSelector('#raceBox .racewhy'); }
  await page.waitForSelector('#raceBox h2:has-text("You won")', { timeout: 15000 }); await other.waitForSelector('#raceBox h2:has-text("The other won")');
  await other.click('#raceBox .btn'); await at(other, 1); expect(await score(other) === '0 – 0', 'the new race keeps the old score');
  await page.click('#raceQuit'); await other.waitForFunction(() => /left the race/.test(document.getElementById('raceStatus').textContent), null, { timeout: 20000 });
}, { setup: fakeLink, timeout: 180000 });
test('miga-class: when the first messages on a new line get lost, the teacher still hears the name and the pupil the answer', 'coloring-forge.html', async (page, ctx) => {
  // Chrome sometimes loses what is sent in the instant a line opens. Here that always happens: to one side, to the other, or to both.
  const lose = ms => { const send = RTCDataChannel.prototype.send; RTCDataChannel.prototype.send = function (d) { this.first = this.first || performance.now(); if (performance.now() - this.first >= ms) return send.call(this, d); }; };
  const ready = async p => { await p.addScriptTag({ url: 'miga-class.js' }); await p.evaluate(() => MigaClass.ready()); };
  await ready(page); const link = page.url().split('?')[0];
  for (const [teacher, pupil] of [[0, 100], [100, 0], [100, 100]]) {
    await page.reload(); await ready(page); await page.evaluate(lose, teacher);
    const code = await page.evaluate(() => { window.got = []; window.room = MigaClass.host({ onJoin: st => { got.push('joined ' + st.name); st.link.send({ t: 'task', n: 1 }); }, onMessage: (st, m) => got.push(m.t) }); return room.code; });
    const c = await ctx.browser().newContext(); await fakeLink(c); const p = await c.newPage(); await p.goto(link); await ready(p); await p.evaluate(lose, pupil);
    await p.evaluate(code => { window.got = []; const l = MigaClass.join(code, 'Cleo', { onMessage: m => { got.push(m.t); if (m.t === 'task') { l.send({ t: 'one' }); l.send({ t: 'two' }); } } }); }, code);
    const where = ' (lost at the start: teacher ' + teacher + ' ms, pupil ' + pupil + ' ms)';
    await page.waitForFunction(() => got.length >= 3, null, { timeout: 9000 }).catch(async () => { throw new Error('the teacher got: ' + await page.evaluate(() => got.join()) + where); });
    const t = await page.evaluate(() => got.join()), q = await p.evaluate(() => got.join());
    expect(t === 'joined Cleo,one,two' && q === 'welcome,task', 'teacher: ' + t + ', pupil: ' + q + where); await c.close();
  }
}, { setup: fakeLink });

test('miga-class: a browser that says twice that the line is open does not put the pupil on the list twice', 'coloring-forge.html', async (page, ctx) => {
  const ready = async p => { await p.addScriptTag({ url: 'miga-class.js' }); await p.evaluate(() => MigaClass.ready()); };
  await ready(page); const code = await page.evaluate(() => { window.got = []; window.room = MigaClass.host({ onJoin: st => got.push('joined ' + st.name), onMessage: (st, m) => got.push(m.t) }); return room.code; });
  const c = await ctx.browser().newContext(); await fakeLink(c); const p = await c.newPage(); await p.goto(page.url().split('?')[0]); await ready(p);
  await p.evaluate(code => { // Chrome does this now and then, when a line arrives just as it opens
    window.got = []; const add = RTCPeerConnection.prototype.createAnswer; RTCPeerConnection.prototype.createAnswer = function (...a) { this.addEventListener('datachannel', e => e.channel.addEventListener('open', () => e.channel.dispatchEvent(new Event('open')), { once: true })); return add.apply(this, a); };
    const l = MigaClass.join(code, 'Cleo', { onMessage: m => { got.push(m.t); if (m.t === 'welcome') l.send({ t: 'one' }); } });
  }, code);
  await page.waitForFunction(() => got.includes('one'), null, { timeout: 20000 }); await page.waitForTimeout(700); const t = await page.evaluate(() => got.join()), q = await p.evaluate(() => got.join()); expect(t === 'joined Cleo,one' && q === 'welcome', 'teacher: ' + t + ', pupil: ' + q); await c.close();
}, { setup: fakeLink });

test('miga-class: five pupils who all want the same seat in the same instant get one each, without long waits', 'coloring-forge.html', async (page, ctx) => {
  const ready = async p => { await p.addScriptTag({ url: 'miga-class.js' }); await p.evaluate(() => { Math.random = () => 0; return MigaClass.ready(); }); }; // everybody chooses the first free seat
  await ready(page); const code = await page.evaluate(() => { window.room = MigaClass.host({}); return room.code; });
  const names = ['Ada', 'Bo', 'Cleo', 'Dan', 'Eve'], pupils = await Promise.all(names.map(async () => { const c = await ctx.browser().newContext(); await fakeLink(c); const p = await c.newPage(); await p.goto(page.url().split('?')[0]); await ready(p); return p; }));
  await page.waitForTimeout(5000); // the seats are open
  const ms = await Promise.all(pupils.map((p, i) => p.evaluate(([code, name]) => new Promise(ok => { const t = Date.now(); MigaClass.join(code, name, { onMessage: m => { if (m.t === 'welcome') ok(Date.now() - t); } }); }), [code, names[i]])));
  expect(ms.every(x => x < 11000), 'the pupils got in after ' + ms.join(', ') + ' ms'); // a phone that is blocked gives up only after 12 seconds
  expect(await page.evaluate(() => [...room.students.values()].map(s => s.name).sort().join()) === names.join(), 'not everybody is on the list');
  for (const p of pupils) await p.context().close();
}, { setup: fakeLink });

test('miga-class: on a network that allows six requests at a time, a pupil is still heard at once in every seat', 'coloring-forge.html', async (page, ctx) => {
  // A real waiting service with six places: the seventh request stands in line, as in a browser behind such a network.
  const answers = new Map(), heard = new Set(), line = []; let busy = 0;
  const place = async () => { if (busy < 6) busy++; else await new Promise(r => line.push(r)); }, leave = () => { if (line.length) line.shift()(); else busy--; };
  const h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
  await page.route('https://signal.test/**', async r => {
    const u = new URL(r.request().url()), k = u.pathname, wait = +u.searchParams.get('wait') * 1000;
    if (r.request().method() !== 'GET') return r.fulfill({ status: r.request().method() === 'OPTIONS' ? 204 : 200, headers: h, body: r.request().method() === 'OPTIONS' ? '' : '{}' });
    await place(); heard.add(k); const end = Date.now() + wait; while (!answers.has(k) && Date.now() < end) await new Promise(s => setTimeout(s, 50)); heard.delete(k); leave();
    if (answers.has(k) && !answers.get(k)) answers.set(k, Date.now());
    await r.fulfill({ status: answers.has(k) ? 200 : 404, headers: h, contentType: 'application/json', body: answers.has(k) ? '{"type":"answer","sdp":"v=0"}' : '{}' }).catch(() => {});
  });
  await page.addScriptTag({ url: 'miga-class.js' }); await page.evaluate(async () => { await MigaClass.ready(); window.room = MigaClass.host({}); });
  const code = await page.evaluate(() => room.code), slow = [];
  await page.waitForTimeout(11000); // past the first short waits
  // The pupils take the seats that nobody is listening to at this moment.
  const left = [...'23456789'].filter(c => !heard.has('/' + code + '2' + c + '/answer')); expect(left.length >= 2, 'the line was not full: ' + heard.size);
  const late = left.map(async c => { const k = '/' + code + '2' + c + '/answer', t = Date.now(); answers.set(k, 0); while (!answers.get(k) && Date.now() - t < 15000) await new Promise(s => setTimeout(s, 50)); const took = (answers.get(k) || Date.now()) - t; if (took > 6000) slow.push(c + ' after ' + took + ' ms'); });
  await Promise.all(late); expect(!slow.length, 'these seats were not heard in time: ' + slow.join(', '));
  await page.evaluate(() => room.close());
}, { setup: fakeLink, timeout: 60000 });

test('quiz-forge: pasted text and spreadsheet rows become questions, a quiz is kept, shared as a link and played alone', 'quiz-forge.html', async (page, ctx) => {
  await page.evaluate(() => QuizForge.ready);
  const k = t => page.evaluate(t => QuizForge.fromText(t).map(d => [d.k, d.q, d.o.join('|'), d.r.join(), d.t, d.why].join('~')), t);
  expect(JSON.stringify(await k('1. Biggest planet?\nA) Mars\n* B) Jupiter\n> It is wide.\n\nCapital of Kenya?\n* Nairobi / Nairobi City\n\nTea or coffee?\nTea\nCoffee')) === JSON.stringify(['pick~Biggest planet?~Mars|Jupiter~1~20~It is wide.', 'text~Capital of Kenya?~Nairobi|Nairobi City~~20~', 'poll~Tea or coffee?~Tea|Coffee~~20~']), 'pasted text is read wrong: ' + JSON.stringify(await k('1. Biggest planet?\nA) Mars\n* B) Jupiter\n> It is wide.')));
  expect(JSON.stringify(await k('\tQuestion - max 120 characters\tAnswer 1\tAnswer 2\tAnswer 3\tAnswer 4\tTime limit (sec)\tCorrect answer(s)\n1\t2 + 2?\t3\t4\t5\t\t30\t2\n2\tEven numbers?\t2\t3\t4\t5\t10\t1,3')) === JSON.stringify(['pick~2 + 2?~3|4|5~1~30~', 'pick~Even numbers?~2|3|4|5~0,2~10~']), 'a quiz spreadsheet is read wrong');
  expect(JSON.stringify(await k('What is 5 x 2?,8,10,12,14,20,2\nWhat is 3 x 3?,6,9,12,15,20,2')) === JSON.stringify(['pick~What is 5 x 2?~8|10|12|14~1~20~', 'pick~What is 3 x 3?~6|9|12|15~1~20~']), 'rows without a heading are read wrong');
  await page.click('#live'); expect(/Write at least one question/.test(await page.textContent('#say')), 'an empty quiz starts');
  await page.fill('#title', 'Space <b>'); await page.click('#pasteBtn'); await page.fill('#pasteText', 'Biggest planet?\nMars\n* Jupiter\n> Very wide.\n\nCapital of Kenya?\n* Nairobi'); await page.click('#pasteAdd');
  await page.click('[data-add=pick]'); await page.fill('.q:last-child textarea', 'No right one?'); await page.fill('.q:last-child [data-opt="0"]', 'a'); await page.fill('.q:last-child [data-opt="1"]', 'b'); await page.uncheck('.q:last-child [data-right="0"]');
  await page.click('#alone'); expect(/Question 3 has no right answer/.test(await page.textContent('#say')), 'a question without a right answer is not reported'); await page.check('.q:last-child [data-right="1"]');
  await page.waitForTimeout(600); await page.reload(); await page.evaluate(() => QuizForge.ready);
  expect(await page.inputValue('#title') === 'Space <b>' && await page.locator('.q').count() === 3 && await page.isChecked('.q:last-child [data-right="1"]'), 'the quiz is not kept');
  await page.click('#share'); await page.waitForFunction(() => document.getElementById('shareUrl').value); const url = await page.inputValue('#shareUrl');
  const c = await ctx.browser().newContext(), p = await c.newPage(); p.on('dialog', d => d.accept()); await p.goto(url); await p.waitForSelector('#sharedPlay');
  await p.click('#sharedPlay'); await p.click('#solo .pick >> nth=0'); expect(/The answer was Jupiter[^]*Very wide/.test(await p.textContent('#solo .say')), 'the explanation is missing');
  await p.click('#solo [data-x=next]'); await p.fill('#solo input', 'nairobbi'); await p.click('#solo form button'); expect(/Right/.test(await p.textContent('#solo .say')), 'one slip of the finger is counted as wrong');
  await p.click('#solo [data-x=next]'); await p.click('#solo .pick >> nth=1'); await p.click('#solo [data-x=next]'); expect(/2 of 3 right/.test(await p.textContent('#solo')), 'the result is wrong');
  await p.click('#solo [data-x=stop]'); await p.click('#sharedKeep'); expect(await p.inputValue('#title') === 'Space <b>', 'the shared quiz is not saved');
  const f = await downloadOf(p, () => p.click('#saveFile')); expect(f.name === 'Space-b.quiz.json' && JSON.parse(f.buf).qs.length === 3, 'the quiz file is wrong: ' + f.name);
  await c.close();
  for (const s of ['tables', 'capitals', 'science', 'poll']) { await page.click('[data-start=' + s + ']'); expect(await page.evaluate(() => QuizForge.playable(QuizForge.cur) && QuizForge.cur.qs.every(d => new Set(d.o).size === d.o.length)), 'the ready-made quiz ' + s + ' is broken'); }
  expect(await page.evaluate(() => { const q = (a, v) => MigaClass.check({ type: 'text', accept: [a] }, v); return [q('12', '12.0'), q('12', '1.2'), q('-3', '3'), q('1.5', '1,5'), q('The Nile', 'nile'), q('São Paulo', 'sao paulo'), q('cat', 'car'), q('东京', '东京')].join(); }) === 'true,false,false,true,true,true,false,true', 'typed answers are judged wrong');
});
test('quiz-forge: a live quiz in teams with a typed answer, double points, a streak, a removed player and results', 'quiz-forge.html', async (page, ctx) => {
  await page.evaluate(() => QuizForge.ready); await page.click('#pasteBtn'); await page.fill('#pasteText', 'One?\nno\n* yes\n\nCapital of Kenya?\n* Nairobi\n\nTea or coffee?\nTea\nCoffee'); await page.click('#pasteAdd');
  await page.selectOption('.q[data-q="1"] [data-f=x]', '2'); await page.selectOption('#teams', '2'); await page.uncheck('#sound'); await page.click('#live'); await page.waitForSelector('.mc-code', { timeout: 20000 });
  const url = await page.evaluate(() => MigaClass.current.joinUrl), phones = [];
  for (const name of ['Ana', '=Ben <i>', 'Rude']) { const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c); const p = await c.newPage(); await p.goto(url); await p.fill('#mcName', name); await p.click('#mcGo'); phones.push(p); await p.waitForSelector('text=You’re in!', { timeout: 40000 }); }
  const [ana, ben, rude] = phones;
  expect(/Red team/.test(await ana.textContent('.mteam')) && /Blue team/.test(await ben.textContent('.mteam')), 'the teams are not even');
  await page.click('.mc-names span:has(em:text-is("Rude")) [data-x=kick]'); await rude.waitForSelector('text=The game has ended.'); expect(await page.evaluate(() => MigaClass.current.room.students.size) === 2, 'the player was not removed');
  const phase = x => page.waitForFunction(x => MigaClass.current.phase === x, x, { timeout: 15000 });
  const shown = async () => { await phase('reveal'); for (const p of [ana, ben]) await p.waitForSelector('.res'); };
  await page.click('[data-x=start]'); await phase('q'); await ana.click('.mc-opt[data-c="1"]'); await ben.click('.mc-opt[data-c="0"]'); await shown();
  expect(/Right!/.test(await ana.textContent('.res')) && /The answer was yes/.test(await ben.textContent('.mstu')), 'the phones show a wrong result');
  await page.click('[data-x=next]'); await phase('q'); for (const [p, v] of [[ana, 'nairobi'], [ben, 'Mombasa']]) { await p.fill('.mstu form input', v); await p.click('.mstu form button'); } await shown();
  const a = await page.evaluate(() => [...MigaClass.current.room.students.values()].find(s => s.name === 'Ana').answers[1]); expect(a.ok && a.bonus === 100 && a.pts > 1500 && a.pts <= 2100, 'double points or the streak are wrong: ' + JSON.stringify(a));
  expect(/2 in a row/.test(await ana.textContent('.mstu')), 'the streak is not shown');
  await page.click('[data-x=next]'); await phase('q'); await ana.click('.mc-opt[data-c="0"]'); await ben.click('.mc-opt[data-c="0"]'); await shown(); await page.click('[data-x=end]'); await ana.waitForSelector('text=2 of 2 right');
  expect(/Red team/.test(await page.textContent('.mclass h1')) && /Ana/.test(await page.textContent('.mc-pod .p0')) && /Your team won/.test(await ana.textContent('.mstu')) && /2 of 2 right/.test(await ana.textContent('.mstu')), 'the winners are wrong');
  const csv = (await downloadOf(page, () => page.click('[data-x=csv]'))).buf.toString('utf8');
  expect(/^\ufeffplayer,points,right,team,Q1,Q2,Q3\nAna,\d+,2,Red team,yes ✓,nairobi ✓,Tea\n'=Ben <i>,0,0,Blue team,no ✗,Mombasa ✗,Tea/.test(csv), 'wrong CSV: ' + csv);
  await page.click('[data-x=again]'); await ana.waitForSelector('text=New game!'); await page.click('.mclass [data-x=start]'); await ana.waitForSelector('.mc-opt[data-c="1"]', { timeout: 10000 });
}, { setup: fakeLink, timeout: 150000 });
test('miga-class: ten pupils who join in the same second all get in', 'class.html', async (page, ctx) => {
  const code = await page.evaluate(async () => { await MigaClass.ready(); window.room = MigaClass.host({}); return room.code; });
  const c = await ctx.browser().newContext(); await fakeLink(c); const phones = await c.newPage(); await phones.goto(page.url());
  await page.waitForTimeout(5000); // the first seats are ready
  await phones.evaluate(async code => { await MigaClass.ready(); for (let i = 0; i < 10; i++) MigaClass.join(code, 'Pupil ' + i, {}); }, code);
  await page.waitForFunction(() => room.students.size === 10, null, { timeout: 60000 });
  await c.close();
}, { setup: fakeLink, timeout: 120000 });
test('miga-class: a pupil gets in when the first thing the phone says is lost', 'class.html', async (page, ctx) => {
  // On GitHub the browser now and then lost the first message after a connection opened, and the teacher never saw the pupil.
  await page.evaluate(() => { const make = RTCPeerConnection.prototype.createDataChannel; window.lost = 0; RTCPeerConnection.prototype.createDataChannel = function (...a) { const ch = make.apply(this, a); let first = true; ch.addEventListener('message', e => { if (first) { first = false; window.lost++; e.stopImmediatePropagation(); } }); return ch; }; });
  const code = await page.evaluate(async () => { await MigaClass.ready(); window.room = MigaClass.host({ onJoin: s => room.send(s, { t: 'hello' }) }); return room.code; });
  const c = await ctx.browser().newContext(); await fakeLink(c); const phone = await c.newPage(); await phone.goto(page.url());
  await phone.evaluate(async code => { await MigaClass.ready(); window.got = []; MigaClass.join(code, 'Ana', { onMessage: m => got.push(m.t) }); }, code);
  await phone.waitForFunction(() => got.includes('hello'), null, { timeout: 20000 }); await page.waitForTimeout(1000);
  expect(await page.evaluate(() => lost) === 1 && await page.evaluate(() => [...room.students.values()].map(s => s.name).join()) === 'Ana' && await phone.evaluate(() => got.join()) === 'welcome,hello', 'the phone got ' + await phone.evaluate(() => got.join())); await c.close();
}, { setup: fakeLink, timeout: 60000 });
test('screen-forge: two devices link for files and write to each other at once', 'screen-forge.html', async (page, ctx) => {
  await page.click('#startFilesBtn'); await page.waitForSelector('#filesInvite input'); const link = await page.inputValue('#filesInvite input');
  const c = await ctx.browser().newContext(); await fakeLink(c); const other = await c.newPage(); await other.goto(link);
  for (const p of [page, other]) await p.waitForFunction(() => /Connected/.test(document.getElementById('filesStatus').textContent), null, { timeout: 20000 });
  for (const [a, b, t] of [[page, other, 'from the first'], [other, page, 'from the second']]) { await a.evaluate(t => window.__filesLink.send({ type: 'chat', text: t }), t); await b.waitForFunction(t => document.getElementById('filesChatSlot').textContent.includes(t), t, { timeout: 5000 }); }
  await c.close();
}, { setup: fakeLink, timeout: 60000 });
test('pattern-lab: every question has its answer among different choices, with no "undefined" letters', 'pattern-lab.html', async () => {
  const bank = questionBank('pattern-lab.html', 'function shuffle', 'function signature', 'var categories=["Number sequences","Symbol patterns","Matrix rules","Rule transformations"],bank=[];');
  for (const q of bank) {
    expect(!/undefined|NaN/.test(q.text + q.options.join()), 'broken question: ' + q.text.replace(/\n/g, ' '));
    expect(new Set(q.options).size === q.options.length && q.options.filter(o => o === q.correct).length === 1, 'bad choices: ' + q.text.replace(/\n/g, ' ') + ' → ' + q.options.join(' / '));
  }
});
test('grammar-forge: a/an follows the sound (an hour, a university, an MBA) and common English slips are caught', 'grammar-forge.html', async (page) => {
  const run = async t => { await page.fill('#editor', t); await page.click('#check'); await page.waitForTimeout(300); return (await page.textContent('#issues')).replace(/\s+/g, ' '); };
  for (const ok of ['We waited an hour at a university.', 'It is an honest answer from a European user.', 'A one-time fee and an MBA for a unicorn.', 'Is there going to be a test? I liked their going early.'])
    expect(!/Suggestion/.test(await run(ok)), 'a correct sentence got a suggestion: ' + ok);
  const found = await run('I could of gone. Their going home. It was alot of fun. Your welcome. See you tomorow. I saw an big dog and a old cat.');
  for (const fix of ['could have', "They're", 'a lot', "You're welcome", 'tomorrow', 'an → a', 'a → an']) expect(found.includes(fix), 'missed: ' + fix + ' in ' + found.slice(0, 300));
});
test('site-checkup: skipped heading levels are found even with text between them, and unlabelled form fields are flagged', 'site-checkup.html', async (page) => {
  await page.fill('#htmlInput', '<!doctype html><html><head></head><body><h1>Shop</h1><p>Hi</p><h3>Cakes</h3><h2>About</h2><h4>Team</h4><form><label for="n">Name</label><input id="n"><input type="email"><label>City <input></label><input aria-label="Phone"></form></body></html>');
  await page.click('#audit'); await page.waitForTimeout(300);
  const r = (await page.textContent('#results')).replace(/\s+/g, ' ');
  expect(/\d\. Heading order Medium[^]*?2 heading\(s\) skip a level/.test(r), 'skipped headings not found: ' + r.slice(0, 300));
  expect(/\d\. Form labels Medium[^]*?1 form field/.test(r) && r.indexOf('Mobile viewport') < r.indexOf('Form labels'), 'the unlabelled field was not found: ' + r.slice(0, 400));
  await page.click('#fix'); await page.waitForTimeout(500);
  expect((await page.inputValue('#htmlInput')).match(/<h\d/g).join(' ') === '<h1 <h2 <h2 <h3', 'the headings were not renumbered: ' + (await page.inputValue('#htmlInput')).match(/<h\d/g).join(' '));
});
test('form-forge: the answer file a respondent saves is labelled with the questions', 'form-forge.html', async (page, ctx) => {
  await page.fill('#title', 'Feedback'); await page.fill('#questions', 'Your name | short\nHow happy are you? | choice | Very, Somewhat\nAge | number');
  const form = await downloadOf(page, () => page.click('#download'));
  const tmp = path.join(os.tmpdir(), 'miga-form-test.html'); fs.writeFileSync(tmp, form.buf);
  const f = await ctx.newPage(); await f.goto('file://' + tmp);
  await f.fill('input[type=text]', 'Ana'); await f.selectOption('select', { index: 1 }); await f.fill('input[type=number]', '34');
  const ans = JSON.parse((await downloadOf(f, () => f.click('button'))).buf.toString('utf8'));
  expect(ans.form === 'Feedback' && ans.answers['Your name'] === 'Ana' && ans.answers['How happy are you?'] === 'Very' && ans.answers.Age === '34', 'the answers are not labelled: ' + JSON.stringify(ans.answers));
});
test('repurpose-forge: the pack is built from your own sentences, with your own hashtags', 'repurpose-forge.html', async (page) => {
  await page.fill('#source', 'We are opening a new bakery in Malmö on 12 December. Sourdough, cinnamon buns and gluten-free cakes are baked every morning. The first 50 visitors get a free cinnamon bun.');
  await page.fill('#goal', 'Come and taste it'); await page.click('#generate');
  const out = await page.textContent('#outputs');
  expect(!/MigaBuilder|#Productivity|A clearer problem|The problem/.test(out), 'stock phrases are still in the pack: ' + out.slice(0, 300));
  expect(/• The first 50 visitors get a free cinnamon bun/.test(out) && /#Malmö/.test(out) && /#Cinnamon/.test(out), 'the pack does not use the text: ' + out.slice(0, 400));
});
test('pdf-edit-forge: a signature and a date added one after the other do not overlap', 'pdf-edit-forge.html', async (page) => {
  await page.setInputFiles('#doc', path.join(FIX, 'three-pages.pdf'));
  await page.waitForFunction(() => /3 pages/.test(document.getElementById('docInfo').textContent), null, { timeout: 20000 });
  await page.locator('#pad').scrollIntoViewIfNeeded(); const bb = await page.locator('#pad').boundingBox();
  await page.mouse.move(bb.x + 30, bb.y + bb.height * 0.6); await page.mouse.down();
  for (let i = 0; i <= 20; i++) await page.mouse.move(bb.x + 30 + i * 12, bb.y + bb.height * (0.6 - 0.3 * Math.sin(i / 3)));
  await page.mouse.up(); await page.click('#useSig'); await page.click('#addSig'); await page.waitForTimeout(400); await page.click('#addDate'); await page.waitForTimeout(400);
  const boxes = await page.$$eval('.placed', els => els.map(e => e.getBoundingClientRect()).map(r => [r.top, r.bottom]));
  expect(boxes.length === 2 && (boxes[0][1] <= boxes[1][0] + 1 || boxes[1][1] <= boxes[0][0] + 1), 'the date overlaps the signature: ' + JSON.stringify(boxes));
});

// The printable quiz + answer key of each map: every question must have its answer listed once among different choices.
for (const map of ['chemistry-map', 'biology-map', 'body-map', 'physics-map', 'idea-atlas', 'psychology-atlas', 'weapons-atlas', 'surgery-atlas', 'medicine-atlas', 'castle-atlas', 'invention-atlas', 'space-atlas']) {
  test(map + ': printable quizzes have one right answer per question, among different choices', map + '.html', async (page) => {
    await page.waitForTimeout(1500);
    const btn = page.locator('button:visible').filter({ hasText: /Printable quiz/i }).first();
    const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
    let checked = 0;
    for (let k = 0; k < 5; k++) {
      const html = (await downloadOf(page, () => btn.click())).buf.toString('utf8');
      const qs = [...html.slice(0, html.indexOf('<h2')).matchAll(/<li><p>([\s\S]*?)<\/p>(?:<div class="pic">[\s\S]*?<\/div>)?<ol type="A">([\s\S]*?)<\/ol><\/li>/g)].map(m => ({ q: strip(m[1]), opts: [...m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => strip(x[1])) }));
      const keys = [...html.slice(html.indexOf('Answer key')).matchAll(/<li>([A-Z])\) /g)].map(m => m[1].charCodeAt(0) - 65);
      expect(qs.length && qs.length === keys.length, 'the answer key does not match the questions (' + qs.length + ' / ' + keys.length + ')');
      qs.forEach((q, i) => {
        const a = q.opts[keys[i]];
        expect(a !== undefined && q.opts.filter(o => o === a).length === 1 && new Set(q.opts).size === q.opts.length, 'bad choices: ' + q.q + ' → ' + q.opts.join(' / '));
        // Whole words only: sodium nitrate is NaNO₃.
        expect(!/\bundefined\b|\bNaN\b|\[object/.test(q.q + ' ' + q.opts.join(' ')), 'broken text: ' + q.q + ' → ' + q.opts.join(' / '));
        if (map === 'body-map' && /mainly affect|body system is the/.test(q.q)) expect(!q.q.toLowerCase().includes(a.toLowerCase().replace(/s$/, '')), 'the question gives the answer away: ' + q.q + ' → ' + a);
        if (map === 'physics-map') expect(!/\?\s*\(/.test(q.q), 'garbled question: ' + q.q);
        checked++;
      });
    }
    expect(checked >= 40, 'only ' + checked + ' questions were checked');
  });
}

test('paint-forge: the whole canvas can be painted on a laptop-sized screen, and the export shows the strokes', 'paint-forge.html', async (page) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const c = page.locator('#viewCanvas');
  await c.scrollIntoViewIfNeeded();
  const bb = await c.boundingBox();
  // The left edge of the canvas must be on screen and under the pointer (it was cut off when the canvas was wider than its box).
  const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [bb.x + 10, bb.y + 60]);
  expect(top === 'viewCanvas', 'the left edge of the canvas is hidden under "' + top + '"');
  await page.mouse.move(bb.x + 15, bb.y + 60); await page.mouse.down(); await page.mouse.move(bb.x + 220, bb.y + 220, { steps: 12 }); await page.mouse.up();
  const out = await downloadOf(page, () => page.click('#exportPngBtn'));
  const painted = await page.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, 60, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 0 && d[k] < 200) n++; return n; }, out.buf.toString('base64'));
  expect(painted > 100, 'the stroke near the left edge is missing from the export (' + painted + ' pixels)');
});

test('paint-forge: pixel art in bead colours downloads as a bead pattern PDF with a shopping list', 'paint-forge.html', async (page) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.check('#pixMode'); await page.click('[data-bead="#c8202f"]');
  const c = page.locator('#viewCanvas'); await c.scrollIntoViewIfNeeded(); const bb = await c.boundingBox();
  await page.mouse.move(bb.x + 60, bb.y + 60); await page.mouse.down(); await page.mouse.move(bb.x + 300, bb.y + 70, { steps: 20 }); await page.mouse.up();
  await page.click('[data-bead="#233a8b"]');
  await page.mouse.move(bb.x + 60, bb.y + 150); await page.mouse.down(); await page.mouse.move(bb.x + 200, bb.y + 160, { steps: 20 }); await page.mouse.up();
  const pdf = await downloadOf(page, () => page.click('#beadPdf'));
  expect(pdf.name === 'bead-pattern.pdf' && ascii(pdf.buf, 0, '%PDF'), 'not a PDF: ' + pdf.name);
  const text = (await pdfPageTexts(page, pdf.buf)).join(' ');
  expect(/Bead pattern/.test(text) && /Red\s+x \d+/.test(text) && /Dark blue\s+x \d+/.test(text) && /in 2 colours/.test(text), 'the PDF text: ' + text.slice(0, 300));
  expect(/beads in 2 colours on 1 pegboard/.test(await page.textContent('#beadNote')), 'note: ' + await page.textContent('#beadNote'));
});

test('small fixes: Name Forge splits keywords, Contract Forge keeps one number, Merge and Video Forge keep the file order', 'name-forge.html', async (page) => {
  await page.fill('#keywordInput', 'bakery, cardamom, fresh');
  await page.click('#generateBtn');
  const names = await page.$$eval('#nameList .name-text', e => e.map(x => x.textContent));
  expect(names.length >= 6 && names.every(n => !/,/.test(n)) && names.some(n => /Cardamom/.test(n)) && names.some(n => /Fresh/.test(n)), 'Name Forge names: ' + names.join(' | '));
  await page.goto(page.url().replace('name-forge.html', 'contract-forge.html'));
  await page.fill('#otherParty', 'Ana Lopez'); await page.fill('#scope', 'Weekly delivery of buns.');
  await page.waitForTimeout(300);
  const shown = (await page.frameLocator('#previewFrame').locator('.meta').innerText()).match(/C-\d+/)[0];
  const file = await downloadOf(page, () => page.click('#downloadBtn'));
  expect(file.name.includes(shown) && file.buf.toString().includes(shown), 'the preview says ' + shown + ' but the download is ' + file.name);
  for (const [tool, input, list, files] of [['merge-forge.html', '#mediaInput', '#mediaItemsList > *', ['clip.webm', 'small-photo.png', 'text-1.png']], ['video-forge.html', '#drawingInput', '#frames > *', ['text-1.png', 'small-photo.png', 'text-2.png']]]) {
    await page.goto(page.url().replace(/[a-z-]+\.html.*/, tool));
    await page.setInputFiles(input, files.map(f => path.join(FIX, f)));
    await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length === n, [list, files.length], { timeout: 20000 });
    const order = await page.$$eval(list, e => e.map(x => (x.textContent.match(/[\w-]+\.(mp4|png|webm)/) || [''])[0]));
    expect(order.join() === files.join(), tool + ' changed the order: ' + order.join(' → '));
  }
});

test('afford-forge: the example car is "tight" and the month-by-month plan downloads as CSV', 'afford-forge.html', async (page) => {
  await page.click('#exampleBtn');
  const st = await page.evaluate(() => window.__affordForge.state());
  // 2800 in, 2080 out = 720 left; the car adds 490 a month; 6500 savings minus a 2500 deposit = 4000.
  expect(st && st.level === 'tight' && st.leftNow === 720 && st.leftAfter === 230 && st.lowest === 4000, 'wrong answer for the example: ' + JSON.stringify(st));
  await page.check('#sJob');
  const bad = await page.evaluate(() => window.__affordForge.state());
  expect(bad.level === 'no' && bad.firstNeg !== null, 'losing the job for 3 months should make it unaffordable: ' + JSON.stringify(bad));
  await page.uncheck('#sJob');
  const out = await downloadOf(page, () => page.click('#csvBtn'));
  const rows = out.buf.toString('utf8').trim().split(/\r\n/);
  expect(out.name === 'afford-forge-car.csv', 'unexpected file name ' + out.name);
  expect(rows[0] === 'Afford Forge plan' && rows.includes('Verdict,Tight'), 'the CSV header is wrong: ' + rows.slice(0, 4).join(' | '));
  const at = rows.indexOf('Month,Money in,Money out,Left over,Savings without the change,Savings with the change');
  const data = rows.slice(at + 1).map(r => r.split(',').map(Number));
  expect(at > 0 && data.length === 36, 'the CSV should have 36 months, has ' + data.length);
  expect(data[0][0] === 1 && data[0][3] === 230 && data[0][5] === 4230 && data[35][5] === 4000 + 36 * 230, 'month rows are wrong: ' + rows.slice(at + 1, at + 3).join(' | '));
});

test('letter-forge: personal details never reach the AI, and come back in the downloaded explanation', 'letter-forge.html', async (page) => {
  await page.click('#exampleBtn');
  await page.click('#explainBtn');
  await page.waitForSelector('#outPanel:not(.hidden) .urg', { timeout: 20000 });
  const sent = letterSent.join('\n');
  expect(sent.includes('£284.00') && sent.includes('20 October 2026'), 'the amounts and dates should still be sent');
  for (const secret of ['Rivera', '50128847', 'Elm Street', 'RV4 7QT', 'counciltax@', '0300 123 4567'])
    expect(!sent.includes(secret), 'the AI was sent "' + secret + '"');
  expect(/\[NAME 1\]/.test(sent) && /\[REF 1\]/.test(sent), 'the labels are missing from what was sent');
  const shown = await page.textContent('#out');
  expect(shown.includes('Sam Rivera') && shown.includes('50128847') && !shown.includes('[NAME 1]'), 'the real details were not put back on the page: ' + shown.slice(0, 200));
  const txt = (await downloadOf(page, () => page.click('#dlTxt'))).buf.toString('utf8');
  expect(/^LETTER EXPLAINED — Council Tax final notice/.test(txt) && txt.includes('Urgency: Act now') && txt.includes('27 October') && txt.includes('Sam Rivera') && txt.includes('50128847') && /HAVE THESE READY[\s\S]*number 50128847/.test(txt), 'the explanation download is wrong: ' + txt.slice(0, 300));
  const ics = await downloadOf(page, () => page.click('#dlIcs'));
  const cal = ics.buf.toString('utf8');
  expect(ics.name === 'letter-deadlines.ics' && /BEGIN:VCALENDAR/.test(cal) && /DTSTART;VALUE=DATE:20261027/.test(cal) && cal.includes('50128847'), 'the calendar file is wrong: ' + cal.slice(0, 300));
}, { setup: ctx => fakeAi(ctx, body => { letterSent.push(body.userPrompt); return JSON.stringify(LETTER_ANSWER); }) });

test('species-atlas: the life list of sightings downloads as a CSV', 'species-atlas.html', async (page) => {
  await page.evaluate(() => { localStorage.setItem('speciesLifeList', JSON.stringify([{ id: 1, common: 'Robin, European', name: 'Erithacus rubecula', date: '2026-05-01', place: 'Park "north"' }])); location.reload(); });
  await page.waitForSelector('#lifeCsv', { state: 'attached' });
  const csv = await downloadOf(page, () => page.evaluate(() => document.getElementById('lifeCsv').click()));
  const txt = csv.buf.toString('utf8');
  expect(csv.name === 'my-life-list.csv', 'file name ' + csv.name);
  expect(txt.includes('"Robin, European","Erithacus rubecula",2026-05-01,"Park ""north"""'), 'row: ' + txt);
});

test('qr-forge: a list of links downloads as an A4 PDF sheet of labelled codes', 'qr-forge.html', async (page) => {
  await page.fill('#bulkList', Array.from({ length: 14 }, (_, i) => 'Table ' + (i + 1) + ' | https://example.com/menu?t=' + (i + 1)).join('\n'));
  const pdf = await downloadOf(page, () => page.click('#bulkPdf'));
  expect(pdf.name === 'qr-codes-sheet.pdf' && pdf.buf.slice(0, 4).toString() === '%PDF', 'not a PDF: ' + pdf.name);
  expect((pdf.buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length === 2, '14 codes at 12 per page should make 2 pages');
  expect(/14 codes on 2 pages/.test(await page.textContent('#bulkNote')), 'note: ' + await page.textContent('#bulkNote'));
});

test('qr-forge: price tags with name and price print on an Avery L7160 label sheet', 'qr-forge.html', async (page) => {
  await page.fill('#bulkList', Array.from({ length: 22 }, (_, i) => 'Blue mug ' + (i + 1) + ' | ' + (i + 10) + '.50 € | https://example.com/p' + (i + 1)).join('\n'));
  await page.selectOption('#bulkGrid', 'L7160');
  const pdf = await downloadOf(page, () => page.click('#bulkPdf'));
  expect(pdf.name === 'qr-codes-sheet.pdf' && ascii(pdf.buf, 0, '%PDF'), 'not a PDF: ' + pdf.name);
  expect((pdf.buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length === 2, '22 labels at 21 per sheet should make 2 pages');
  expect(/\/MediaBox\s*\[0 0 595\.2/.test(pdf.buf.toString('latin1')), 'the page is not A4');
  expect(/22 labels on 2 sheets/.test(await page.textContent('#bulkNote')), 'note: ' + await page.textContent('#bulkNote'));
});

test('model-forge: the key ring maker downloads a printable STL with raised letters', 'model-forge.html', async (page) => {
  await page.fill('#tagText', 'SAM');
  const stl = await downloadOf(page, () => page.click('#tagStl'));
  const tris = stl.buf.readUInt32LE(80);
  expect(stl.name === 'sam-ring.stl', 'file name ' + stl.name);
  expect(stl.buf.length === 84 + tris * 50 && tris > 500, 'binary STL has ' + tris + ' triangles, ' + stl.buf.length + ' bytes');
  let zmax = 0; for (let i = 0; i < tris; i++) for (let v = 0; v < 3; v++) zmax = Math.max(zmax, stl.buf.readFloatLE(84 + i * 50 + 12 + v * 12 + 8));
  expect(Math.abs(zmax - 3.2) < 0.01, 'letters should top out at 2 + 1.2 mm, got ' + zmax);
});

test('model-forge: a class list of names becomes one STL plate of tags that fits the print bed', 'model-forge.html', async (page) => {
  await page.evaluate(() => { document.getElementById('tagClassBox').open = true; });
  await page.selectOption('#tagKind', 'tag');
  await page.fill('#tagNames', 'MAYA\nLEO\nSAM\nNOOR\nALEXANDRA\nBEN\nZOE\nKAI');
  const stl = await downloadOf(page, () => page.click('#tagClassStl'));
  const tris = stl.buf.readUInt32LE(80);
  expect(stl.name === 'class-tags.stl' && stl.buf.length === 84 + tris * 50 && tris > 3000, stl.name + ': ' + tris + ' triangles');
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < tris; i++) for (let v = 0; v < 3; v++) { const o = 84 + i * 50 + 12 + v * 12, x = stl.buf.readFloatLE(o), y = stl.buf.readFloatLE(o + 4); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  expect(x0 >= 3.9 && x1 <= 216.1 && y0 >= 3.9 && y1 <= 216.1 && y1 - y0 > 30, 'the plate should sit inside a 220 mm bed with several rows: x ' + x0.toFixed(1) + '–' + x1.toFixed(1) + ', y ' + y0.toFixed(1) + '–' + y1.toFixed(1));
  expect(/8 name tags on 1 print bed/.test(await page.textContent('#tagClassNote')), 'note: ' + await page.textContent('#tagClassNote'));
  expect(await page.inputValue('#tagText') === 'MAYA', 'the single name field should be left as it was');
});

test('image-studio: the privacy tab finds the GPS location and downloads a clean JPG without it', 'image-studio.html', async (page) => {
  await page.click('.tab[data-mode=privacy]');
  await page.setInputFiles('#images', path.join(FIX, 'gps-photo.jpg'));
  await page.waitForFunction(() => /Location/.test(document.getElementById('exifBox').textContent));
  expect(/59\.33000, 18\.06867/.test(await page.textContent('#exifBox')), 'GPS not read: ' + await page.textContent('#exifBox'));
  const jpg = await downloadOf(page, () => page.click('#cleanJpg'));
  expect(jpg.name === 'gps-photo-clean.jpg' && jpg.buf[0] === 0xff && jpg.buf[1] === 0xd8, 'not a JPG: ' + jpg.name);
  expect(!jpg.buf.includes(Buffer.from('Exif')), 'the clean copy still has EXIF data');
});

test('image-studio: several photos are cleaned at once into one ZIP with no hidden data', 'image-studio.html', async (page) => {
  await page.click('.tab[data-mode=privacy]');
  await page.setInputFiles('#images', [path.join(FIX, 'gps-photo.jpg'), path.join(FIX, 'small-photo.png'), path.join(FIX, 'passport-portrait.png')]);
  const z = await downloadOf(page, () => page.click('#cleanZip'));
  expect(z.name === 'clean-photos.zip', 'file name ' + z.name);
  const files = await page.evaluate(async b64 => { const zip = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(zip.files)) { const u = await zip.file(n).async('uint8array'); o[n] = [u[0], u[1], new TextDecoder('latin1').decode(u.slice(0, 4000)).includes('Exif')]; } return o; }, z.buf.toString('base64'));
  expect(Object.keys(files).sort().join(',') === 'gps-photo-clean.jpg,passport-portrait-clean.jpg,small-photo-clean.jpg', 'files: ' + Object.keys(files).join(','));
  expect(Object.values(files).every(f => f[0] === 0xff && f[1] === 0xd8 && !f[2]), 'every file should be a JPG without EXIF: ' + JSON.stringify(files));
  expect(/3 clean photos in the ZIP/.test(await page.textContent('#batchNote')), 'note: ' + await page.textContent('#batchNote'));
});

test('redact-forge: an email in a PDF is burnt into a picture page and a Word file has it replaced', 'redact-forge.html', async (page) => {
  const pdf = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.pdf')), 60000);
  expect(pdf.name === 'redact-letter.redacted.pdf' && pdf.buf.slice(0, 4).toString() === '%PDF', 'not a PDF: ' + pdf.name);
  expect(/1 item hidden on 1 page/.test(await page.textContent('#docNote')), 'note: ' + await page.textContent('#docNote'));
  const [stored, pages] = await storedPageObjects(page, pdf.buf);
  expect(stored === pages && pages === 2, 'the removed page is still stored in the file (' + stored + ' page objects for ' + pages + ' pages)');
  const docx = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.docx')), 60000);
  expect(docx.name === 'redact-letter.redacted.docx' && docx.buf[0] === 0x50 && docx.buf[1] === 0x4b, 'not a docx: ' + docx.name);
  const xml = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); return z.file('word/document.xml').async('string'); }, docx.buf.toString('base64'));
  expect(!/anna\.|berg@example/.test(xml) && xml.includes('[EMAIL_1]'), 'the Word file still has the email: ' + xml.slice(0, 300));
});

test('redact-forge: Word tracked changes are accepted and comments removed, and a scanned PDF is read and blacked out', 'redact-forge.html', async (page) => {
  const docx = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-tracked.docx')), 60000);
  const parts = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); return [await z.file('word/document.xml').async('string'), await z.file('word/comments.xml').async('string')]; }, docx.buf.toString('base64'));
  expect(!/3 900|delText|w:del\b|w:ins\b|commentReference|commentRange/.test(parts[0]) && /4 500 EUR/.test(parts[0]) && /Delivery in March/.test(parts[0]), 'document.xml: ' + parts[0]);
  expect(!/lower|Kim Ross/.test(parts[1]), 'comments.xml still has the comment: ' + parts[1]);
  expect(/2 tracked changes accepted/.test(await page.textContent('#docNote')) && /1 comment removed/.test(await page.textContent('#docNote')), 'note: ' + await page.textContent('#docNote'));
  const pdf = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-scan.pdf')), 180000);
  expect(pdf.name === 'redact-scan.redacted.pdf' && ascii(pdf.buf, 0, '%PDF'), 'not a PDF: ' + pdf.name);
  const note = await page.textContent('#docNote'), found = await page.textContent('#docFound');
  expect(/1 item hidden on 1 page \(1 scanned/.test(note) && /jonas\.lind@example\.com/.test(found), 'note: ' + note + ' / ' + found);
  // the black box covers the address: the line with the address is mostly dark in the middle
  const dark = await page.evaluate(async b64 => { const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }).promise, pg = await doc.getPage(1), vp = pg.getViewport({ scale: 1 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const k = vp.width / 1240, d = c.getContext('2d').getImageData(Math.round(560 * k), Math.round(272 * k), Math.round(300 * k), 4).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 60) n++; return n / (d.length / 4); }, pdf.buf.toString('base64'));
  expect(dark > 0.9, 'the email in the scan is not covered (' + Math.round(dark * 100) + '% dark)');
});

test('regex-forge: many example lines are checked as pass or fail and download as CSV', 'regex-forge.html', async (page) => {
  await page.fill('#pattern', '\\d{4}-\\d{2}-\\d{2}');
  await page.fill('#suiteYes', '2026-12-13\n1999-01-31');
  await page.fill('#suiteNo', '13/12/2026\n2026-12-13x');
  expect(/All 4 right/.test(await page.textContent('#suiteSum')), 'summary: ' + await page.textContent('#suiteSum'));
  const csv = await downloadOf(page, () => page.click('#suiteCsv'));
  const txt = csv.buf.toString('utf8');
  expect(csv.name === 'regex-tests.csv' && txt.includes('"2026-12-13x",no match,no match,yes'), 'csv: ' + txt);
});

test('meet-forge: the attendance list records joins and leaves and downloads as CSV', 'meet-forge.html', async (page) => {
  await page.evaluate(() => { const ls = {}; window.dispatchEvent(new CustomEvent('meetforge:api', { detail: { addListener: (k, f) => { ls[k] = f; } } }));
    ls.videoConferenceJoined({ id: 'me', displayName: 'Teacher' }); ls.participantJoined({ id: 'a', displayName: 'Ali' }); ls.participantLeft({ id: 'a' }); });
  const csv = await downloadOf(page, () => page.evaluate(() => document.getElementById('attCsv').click()));
  const lines = csv.buf.toString('utf8').replace(/^﻿/, '').split('\r\n');
  expect(/^attendance-/.test(csv.name) && lines[0] === 'name,date,joined,left,minutes' && lines.length === 3, 'csv: ' + lines.join(' | '));
  expect(/^"Ali",\d{4}-\d\d-\d\d,[^,]+,[^,]+,/.test(lines[2]) && /^"Teacher",[^,]+,[^,]+,,/.test(lines[1]), 'rows: ' + lines.join(' | '));
});

test('meet-forge: a class list shows who never joined and they are in the attendance CSV', 'meet-forge.html', async (page) => {
  await page.evaluate(() => { const ls = {}; window.dispatchEvent(new CustomEvent('meetforge:api', { detail: { addListener: (k, f) => { ls[k] = f; } } }));
    ls.videoConferenceJoined({ id: 'me', displayName: 'Teacher' }); ls.participantJoined({ id: 'a', displayName: 'ali' }); ls.participantJoined({ id: 'b', displayName: 'Bea Lund' }); });
  await page.evaluate(() => { document.getElementById('attBtn').click(); document.getElementById('attClassBox').open = true; });
  await page.evaluate(() => { const t = document.getElementById('attClass'); t.value = 'Ali Hassan\nBea Lund\nChris Ode\nDana Park'; t.dispatchEvent(new Event('input')); });
  const txt = await page.textContent('#attMissing');
  expect(/2 of 4 on the list joined/.test(txt) && /Chris Ode/.test(txt) && /Dana Park/.test(txt) && !/Bea Lund/.test(txt), 'missing list: ' + txt);
  const csv = await downloadOf(page, () => page.evaluate(() => document.getElementById('attCsv').click()));
  const body = csv.buf.toString('utf8');
  expect(/"Chris Ode",[^,]+,never joined/.test(body) && /"Dana Park",[^,]+,never joined/.test(body), 'csv: ' + body);
});

test('visit-forge: the example summary downloads as a PDF with the reason and the top questions', 'visit-forge.html', async (page) => {
  await page.click('#exampleBtn');
  const opening = await page.evaluate(() => window.__visitForge.opening());
  expect(/^The main reason I’m here is headaches most mornings/.test(opening) && /6 out of 10/.test(opening), 'the opening is wrong: ' + opening);
  const out = await downloadOf(page, () => page.click('#pdfBtn'));
  expect(out.name === 'visit-summary.pdf' && ascii(out.buf, 0, '%PDF'), 'download is not a PDF: ' + out.name);
  const text = (await pdfPageTexts(page, out.buf)).join(' ');
  for (const want of ['Visit summary - Sam Rivera', 'Headaches most mornings for the last 3 weeks', 'Salbutamol inhaler', 'Allergies: Penicillin - rash', '1. * Could this be my blood pressure?', '4. Is it safe to keep taking paracetamol every day?'])
    expect(text.includes(want), 'the PDF is missing "' + want + '": ' + text.slice(0, 400));
});

// Size of a JPEG from its start-of-frame marker.
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xC3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

test('typing-test: a timed test scores net WPM, the job tests score KPH and accuracy, and the certificate and results download', 'typing-test.html', async (page) => {
  await page.evaluate(() => { try { localStorage.removeItem('typingForge.results'); } catch (e) {} });
  await page.selectOption('#tDur', '30');
  const target = await page.evaluate(() => window.__typingForge.tt.st.target);
  await page.click('#tInput');
  await page.keyboard.type(target.slice(0, 40) + '#' + target.slice(41, 100)); // 100 characters, one mistake left in
  // pretend the 30 seconds are over: 100 characters = 20 words in half a minute = 40 gross WPM, minus 2 for the error
  await page.evaluate(() => { window.__typingForge.tt.st.start -= 30000; });
  await page.waitForSelector('#tResult .result-card', { timeout: 5000 });
  const r = await page.evaluate(() => window.__typingForge.results.at(-1));
  expect(r.test === 'typing' && r.gross === 40 && r.wpm === 38 && r.uncorr === 1, 'wrong typing score: ' + JSON.stringify(r));
  expect(r.acc >= 98 && r.acc < 100, 'accuracy should count the one mistake: ' + r.acc);
  // 10-key: two right, one wrong
  await page.click('.tab[data-tab=tenkey]');
  await page.selectOption('#kDur', '60');
  await page.click('#kStart');
  for (let i = 0; i < 3; i++) {
    const src = await page.evaluate(i => window.__typingForge.K.rows[i].src, i);
    await page.keyboard.type(i === 1 ? src + '9' : src);
    await page.keyboard.press(i === 2 ? 'Tab' : 'Enter');
  }
  await page.evaluate(() => { window.__typingForge.K.start -= 60000; });
  await page.waitForSelector('#kResult .result-card', { timeout: 5000 });
  const k = await page.evaluate(() => window.__typingForge.results.at(-1));
  expect(k.test === 'tenkey' && k.entries === 3 && k.wrong === 1 && Math.abs(k.acc - 66.7) < 0.1 && k.kph > 0, 'wrong 10-key score: ' + JSON.stringify(k));
  // data entry: one record typed exactly
  await page.click('.tab[data-tab=dataentry]');
  await page.click('#dStart');
  const rec = await page.evaluate(() => window.__typingForge.D.rec);
  for (const f of ['name', 'address', 'city', 'state', 'zip', 'phone', 'account']) { await page.keyboard.type(rec[f]); await page.keyboard.press('Tab'); }
  await page.keyboard.type(rec.amount); await page.keyboard.press('Enter');
  await page.evaluate(() => window.__typingForge.deEnd());
  const d = await page.evaluate(() => window.__typingForge.results.at(-1));
  expect(d.test === 'dataentry' && d.records === 1 && d.acc === 100, 'wrong data entry score: ' + JSON.stringify(d));
  // clerical checking: answer every pair right
  await page.click('.tab[data-tab=clerical]');
  await page.click('#cStart');
  for (let i = 0; i < 6; i++) { const same = await page.evaluate(() => { const C = window.__typingForge.C; return C.items[C.i].same; }); await page.keyboard.press(same ? 's' : 'd'); }
  await page.evaluate(() => window.__typingForge.cEnd());
  const c = await page.evaluate(() => window.__typingForge.results.at(-1));
  expect(c.test === 'clerical' && c.right === 6 && c.wrong === 0, 'wrong clerical score: ' + JSON.stringify(c));
  // proofreading: mark every hidden mistake
  await page.click('.tab[data-tab=proof]');
  await page.evaluate(() => window.__typingForge.proof.toks.forEach((t, k) => { if (t.err) document.querySelector('#pBox [data-k="' + k + '"]').classList.add('mark'); }));
  await page.click('#pCheck');
  const p = await page.evaluate(() => window.__typingForge.results.at(-1));
  expect(p.test === 'proof' && p.score === 100 && p.found === p.total && p.total >= 8, 'wrong proofreading score: ' + JSON.stringify(p));
  // the transcription scorer counts matching words
  const w = await page.evaluate(() => window.__typingForge.wordDiff('The patient is fifty two years old.', 'the patient is 52 years old'));
  expect(w.match === 5 && w.refN === 7, 'transcription word matching is wrong: ' + JSON.stringify(w));
  // certificate (PNG) for the typing result, and the results report
  await page.fill('#certName', 'Test Person');
  await page.selectOption('#certWhich', 'last-typing');
  const cert = await downloadOf(page, () => page.click('#certBtn'));
  expect(cert.name === 'typing-certificate.png' && magic(cert.buf, 0x89, 0x50, 0x4e, 0x47) && cert.buf.length > 30000, 'certificate is not a PNG: ' + cert.name + ' ' + cert.buf.length);
  expect(cert.buf.readUInt32BE(16) === 1600 && cert.buf.readUInt32BE(20) === 1130, 'certificate has the wrong size');
  await page.click('.tab[data-tab=jobs]');
  expect(/✓ typing 35 WPM/.test(await page.textContent('#jobTable')), 'the job table does not compare the 38 WPM result');
  const rep = await downloadOf(page, () => page.click('#dlReport'));
  const txt = rep.buf.toString('utf8');
  expect(rep.name === 'typing-results.txt' && /Typing test: 38 net WPM/.test(txt) && /10-key: [\d,]+ KPH/.test(txt) && /Proofreading: 100%/.test(txt), 'results report is wrong: ' + txt.slice(0, 300));
});

test('passport-photo: light glare over the eyes is flagged, a plain face is not', 'passport-photo.html', async (page) => {
  const checks = async (file) => { await page.setInputFiles('#file', path.join(FIX, file));
    await page.waitForFunction(() => window.__passport.face && window.__passport.face.ears, null, { timeout: 60000 }); await page.waitForTimeout(500);
    return (await page.evaluate(() => window.__passport.checks)).map(c => c.join(' ')); };
  const plain = await checks('passport-portrait.png');
  expect(plain.some(c => /^ok Mouth closed/.test(c)) && !plain.some(c => /glare/.test(c)) && !plain.some(c => /Eyes look/.test(c)), 'plain face: ' + plain.join(' | '));
  await page.evaluate(() => { window.__passport.face.ears = null; });
  const glare = await checks('passport-glare.png');
  expect(glare.some(c => /^warn Bright glare over the eyes/.test(c)), 'glare not found: ' + glare.join(' | '));
});

test('passport-photo: a head placed by hand is sized to the US rules, and the 4×6 sheet, photo and digital file download at 300 dpi', 'passport-photo.html', async (page) => {
  await page.selectOption('#preset', 'us');
  await page.setInputFiles('#file', path.join(FIX, 'passport-portrait.png'));
  // automatic face finding needs the CDN; wait until it has answered either way
  await page.waitForFunction(() => { const s = document.querySelector('#status').textContent; return s && !/Opening|Finding/.test(s); }, null, { timeout: 90000 });
  await page.click('#pickBtn');
  await page.locator('#guide').scrollIntoViewIfNeeded();
  await page.waitForTimeout(600); // the page scrolls the photo into view
  // passport-portrait.png: top of the hair at (450, 349), chin at (450, 671)
  for (const pt of [{ x: 450, y: 349 }, { x: 450, y: 671 }]) {
    const xy = await page.evaluate(pt => { const o = window.__passport.toOut(pt), r = document.querySelector('#guide').getBoundingClientRect(), c = document.querySelector('#guide'); return [r.left + o.x * r.width / c.width, r.top + o.y * r.height / c.height]; }, pt);
    await page.mouse.click(xy[0], xy[1]);
  }
  const checks = await page.evaluate(() => window.__passport.checks.map(c => c.join(' ')));
  expect(checks.includes('ok Head placed by hand'), 'the head was not placed by hand: ' + checks.join(' | '));
  const head = checks.find(c => /Head height/.test(c)) || '';
  expect(/^ok Head height 30\.\d mm/.test(head), 'the head is not sized to 25–35 mm: ' + head);
  expect(checks.some(c => c === 'ok Photo fills the whole frame') && checks.some(c => c === 'ok Background plain and light'), 'frame or background check failed: ' + checks.join(' | '));
  const sheet = await downloadOf(page, () => page.click('#dlSheet'));
  expect(sheet.name === 'passport-photos-4x6-us.jpg' && magic(sheet.buf, 0xFF, 0xD8), 'the sheet is not a JPG: ' + sheet.name);
  const ss = jpegSize(sheet.buf);
  expect(ss && ss.w === 1800 && ss.h === 1200, 'the 4×6 sheet is not 1800×1200: ' + JSON.stringify(ss));
  expect(sheet.buf[13] === 1 && sheet.buf.readUInt16BE(14) === 300, 'the sheet is not marked 300 dpi');
  expect(await page.evaluate(() => window.__passport.sheetLayout(1800, 1200).n) === 6, 'a 4×6 sheet should hold six 2×2 in photos');
  const one = await downloadOf(page, () => page.click('#dlOne'));
  const os = jpegSize(one.buf);
  expect(os && os.w === 600 && os.h === 600, 'the single photo is not 600×600 (2×2 in at 300 dpi): ' + JSON.stringify(os));
  await page.fill('#maxKb', '40');
  const dig = await downloadOf(page, () => page.click('#dlDigital'));
  expect(magic(dig.buf, 0xFF, 0xD8) && dig.buf.length <= 40 * 1024, 'the digital photo is over 40 KB: ' + dig.buf.length);
  // the UK preset changes the size to 35×45 mm
  await page.selectOption('#preset', 'uk');
  const uk = await downloadOf(page, () => page.click('#dlOne'));
  const us = jpegSize(uk.buf);
  expect(us && us.w === 413 && us.h === 531, 'the UK photo is not 35×45 mm at 300 dpi: ' + JSON.stringify(us));
});

// ---------- Round 4 ----------
test('everyday-forge: working days follow a German state’s holidays, and a half day off counts as half', 'everyday-forge.html', async (page) => {
  await page.click('.tab[data-mode="dates"]');
  await page.selectOption('#dtCountry', 'DE');
  expect(await page.isVisible('#dtRegion'), 'Germany should offer its states');
  await page.selectOption('#dtRegion', 'DE-BY');
  await page.fill('#dtA', '2027-10-25'); await page.fill('#dtB', '2027-11-08'); await page.dispatchEvent('#dtB', 'change');
  const out = await page.textContent('#dtOut');
  expect(/(^|\D)9\s*working days/.test(out) && /Allerheiligen|All Saints/.test(await page.textContent('#dtHolNote')), 'Bavaria 25 Oct–8 Nov 2027: ' + out + ' / ' + await page.textContent('#dtHolNote'));
  await page.selectOption('#dtCountry', 'SE');
  expect(!(await page.isVisible('#dtRegion')), 'Sweden has no regions to choose');
  await page.evaluate(() => { document.querySelector('#dtHol').closest('details').open = true; });
  await page.fill('#dtHol', '2027-10-29 half'); await page.dispatchEvent('#dtHol', 'input');
  expect(/9[.,]5\s*working days/.test(await page.textContent('#dtOut')), 'a half day off: ' + await page.textContent('#dtOut'));
  const sub = await page.evaluate(() => Object.keys(MigaHolidays.get('GB-SCT', 2027)).filter(d => /^2027-(01-0[1-4]|12-2[5-8])/.test(d)).join(','));
  expect(/2027-01-04/.test(sub) && /2027-12-27/.test(sub) && /2027-12-28/.test(sub), 'Scotland 2027 substitute days: ' + sub);
});

test('calendar-forge: shift pay with night and weekend extras, an answer deadline, and an invite link for the chosen time', 'calendar-forge.html', async (page, ctx) => {
  await page.evaluate(() => { document.getElementById('shHoursBox').open = true; });
  await page.selectOption('#shPreset', { index: 2 }); await page.dispatchEvent('#shPreset', 'change');
  await page.fill('#shStart', '2027-01-04'); await page.fill('#shWeeks', '8');
  await page.fill('#shWage', '20'); await page.fill('#shNightX', '25'); await page.fill('#shWkndX', '50');
  const tbl = await page.textContent('#shHours');
  expect(/Pay before tax/.test(tbl) && /\d[\d,. ]*\d{2}/.test(await page.textContent('#shHoursSum')), 'pay: ' + await page.textContent('#shHoursSum') + ' / ' + tbl.slice(0, 200));
  await page.click('.pl-tab[data-pl=find]'); await page.fill('#fdTitle', 'Team dinner').catch(() => {});
  await page.fill('#fdFrom', '2027-01-11'); await page.fill('#fdTo', '2027-01-12'); await page.fill('#fdBy', '2027-01-05'); await page.click('#fdLink');
  const link = await page.inputValue('#fdUrl');
  const due = await page.evaluate(() => CalendarForge.state.events.filter(e => /Answers due/.test(e.title)).map(e => e.date));
  expect(due.join() === '2027-01-05', 'the deadline should be in the calendar: ' + due.join());
  const q = await ctx.newPage(); await q.goto(link);
  expect(/5|Jan/.test(await q.textContent('#fdByNote')), 'the answer page does not say when answers are due: ' + await q.textContent('#fdByNote'));
  await q.fill('#fdName', 'Ana'); await q.locator('#fdBoxes input').nth(1).check(); await q.click('#fdSend');
  const ans = await q.inputValue('#fdMine'); await q.close();
  await page.goto(ans); await page.waitForTimeout(300); await page.click('#fdAddBest'); await page.waitForTimeout(200);
  const inv = await page.inputValue('#fdInvite textarea');
  expect(/#cal=/.test(inv), 'no invite link: ' + inv);
  const r = await (await page.context().browser().newContext()).newPage(); await r.goto(inv); await r.waitForTimeout(600); await r.click('#shAdd');
  const got = await r.evaluate(() => CalendarForge.state.events.map(e => e.date));
  expect(got.includes('2027-01-12'), 'the invite did not add the event: ' + got.join());
  await r.context().close();
});

test('qr-forge: a price list CSV becomes sale price tags with the old price and the chosen currency', 'qr-forge.html', async (page) => {
  await page.selectOption('#bulkCur', '€|after');
  await page.setInputFiles('#bulkCsv', path.join(FIX, 'price-list.csv')); await page.waitForTimeout(300);
  const items = await page.evaluate(() => QrSheet.parse(document.getElementById('bulkList').value));
  expect(items.length === 2 && items[0].label === 'Blue mug, large' && items[0].was, 'imported: ' + JSON.stringify(items));
  expect(await page.evaluate(() => QrSheet.money('15')) === '15,00 €', 'currency: ' + await page.evaluate(() => QrSheet.money('15')));
  await page.selectOption('#bulkGrid', 'L7160');
  const pdf = await downloadOf(page, () => page.click('#bulkPdf'));
  expect(pdf.name === 'qr-codes-sheet.pdf' && ascii(pdf.buf, 0, '%PDF'), 'not a PDF: ' + pdf.name);
  expect(/2 labels on 1 sheet/.test(await page.textContent('#bulkNote')), 'note: ' + await page.textContent('#bulkNote'));
});

test('model-forge: a magnet hole in the back, and two colours as a ZIP of plate and letters', 'model-forge.html', async (page) => {
  const zr = buf => { const n = buf.readUInt32LE(80); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) for (let v = 0; v < 3; v++) { const z = buf.readFloatLE(84 + i * 50 + 12 + v * 12 + 8); lo = Math.min(lo, z); hi = Math.max(hi, z); } return [lo, hi]; };
  await page.selectOption('#tagBack', 'magnet');
  const stl = await downloadOf(page, () => page.click('#tagStl'));
  const [lo, hi] = zr(stl.buf);
  expect(Math.abs(lo) < 0.01 && hi > 4 && hi < 5, 'with a magnet hole the base gets thicker: z ' + lo + '–' + hi);
  await page.check('#tagSplit');
  const zip = await downloadOf(page, () => page.click('#tagStl'));
  const parts = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); const o = {}; for (const n of Object.keys(z.files)) o[n] = (await z.file(n).async('uint8array')).length; return o; }, zip.buf.toString('base64'));
  expect(/\.zip$/.test(zip.name) && Object.keys(parts).length === 2 && Object.keys(parts).some(n => /plate/.test(n)) && Object.keys(parts).some(n => /letters/.test(n)), 'ZIP: ' + JSON.stringify(parts));
});

test('meet-forge: saved class lists and a term register count who came to each lesson', 'meet-forge.html', async (page) => {
  page.on('dialog', d => d.accept('Class 4B'));
  const lesson = who => page.evaluate(who => { const ls = {}; window.dispatchEvent(new CustomEvent('meetforge:api', { detail: { addListener: (k, f) => { ls[k] = f; } } })); ls.videoConferenceJoined({ id: 'me', displayName: 'Teacher' }); who.forEach((n, i) => ls.participantJoined({ id: 'p' + i, displayName: n })); }, who);
  await page.evaluate(() => { document.getElementById('attPanel').hidden = false; document.getElementById('meeting').classList.add('show'); document.getElementById('attClassBox').open = true; });
  await page.click('#attListNew'); await page.fill('#attClass', 'Ali Hassan\nBea Lund\nChris Ode');
  await lesson(['Ali', 'Bea Lund']); await page.click('#regAdd');
  await lesson(['Ali']); await page.click('#regAdd');
  const csv = await downloadOf(page, () => page.click('#regCsv'));
  const body = csv.buf.toString('utf8').replace(/^﻿/, '');
  expect(/register-class-4b/i.test(csv.name), 'file name ' + csv.name);
  expect(/Ali Hassan.*,2,100/.test(body) && /Bea Lund.*,1,50/.test(body) && /Chris Ode.*,0,0/.test(body), 'register: ' + body);
  expect((await page.$$eval('#attListSel option', o => o.map(x => x.textContent))).includes('Class 4B'), 'the list was not saved by name');
});

test('paint-forge: a photo becomes a bead pattern in a few colours, printed at real bead size over several pages', 'paint-forge.html', async (page) => {
  await page.check('#pixMode'); await page.evaluate(() => { document.getElementById('beadPhotoBox').open = true; });
  await page.fill('#beadWidth', '40'); await page.selectOption('#beadLimit', '6');
  await page.setInputFiles('#beadPhoto', path.join(FIX, 'passport-portrait.png'));
  await page.waitForFunction(() => /colour/.test(document.getElementById('beadNote').textContent));
  const g = await page.evaluate(() => { const g = PaintBeads.grid(); const s = new Set(); g.forEach(r => r.forEach(c => c && s.add(c))); return [g[0].length, s.size]; });
  expect(g[0] >= 38 && g[0] <= 42 && g[1] <= 6 && g[1] >= 2, 'grid ' + g.join(' wide, ') + ' colours');
  await page.selectOption('#beadSize', '10'); await page.check('#beadReal');
  const pdf = await downloadOf(page, () => page.click('#beadPdf'));
  const pages = await pdfPageTexts(page, pdf.buf);
  expect(pages.length > 2 && /Part 1 of/.test(pages.join(' ')) && /Bead size/.test(pages.join(' ')), pages.length + ' pages: ' + pages.join(' ').slice(0, 200));
});

test('redact-forge: an email inside a picture in a Word file is blacked out, and Check first lets one hit stay', 'redact-forge.html', async (page) => {
  const docx = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-picture.docx')), 180000);
  expect(/picture/i.test(await page.textContent('#docNote')) && /jonas\.lind@example\.com/.test(await page.textContent('#docFound')), 'note: ' + await page.textContent('#docNote') + ' / ' + await page.textContent('#docFound'));
  const media = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); const n = Object.keys(z.files).find(n => /^word\/media\//.test(n)); return n && Array.from(await z.file(n).async('uint8array')).slice(0, 4); }, docx.buf.toString('base64'));
  expect(media && media[0] === 0x89, 'the picture should still be in the file (as a new PNG): ' + media);
  await page.check('#docReview');
  await page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.docx'));
  await page.waitForSelector('#docReviewBox:not([hidden])');
  const boxes = page.locator('#docReviewList input');
  expect(await boxes.count() >= 1, 'nothing to review');
  const kept = (await page.textContent('#docReviewList')).match(/[\w.]+@example\.com/)[0];
  await page.locator('#docReviewList label', { hasText: kept }).locator('input').uncheck();
  const out = await downloadOf(page, () => page.click('#docReviewGo'));
  const xml = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }); return z.file('word/document.xml').async('string'); }, out.buf.toString('base64'));
  const plain = xml.replace(/<[^>]+>/g, '');
  expect(plain.includes(kept) && /\[PHONE_1\]/.test(plain), 'the unticked email should stay and the phone go: ' + plain.slice(0, 300));
});

test('regex-forge: a line that does not match says where it stops matching', 'regex-forge.html', async (page) => {
  await page.fill('#pattern', '\\d{3}-\\d{4}');
  await page.fill('#suiteYes', '952-712'); await page.fill('#suiteNo', '');
  const t = await page.textContent('#suiteTable');
  expect(/Why it does not match/.test(t) && /4 digits|digit/.test(t), 'table: ' + t.slice(0, 300));
  const w = (await page.evaluate(() => RegexSuite.why('[A-Z]{2}\\d{4}', '', 'qp1172', true))).replace(/<[^>]+>/g, '');
  expect(/capital|A–Z|A-Z/i.test(w), 'why: ' + w);
});

test('image-studio: a face marked Keep is remembered and kept when a batch of photos is cleaned with faces hidden', 'image-studio.html', async (page) => {
  await page.click('.tab[data-mode=privacy]');
  await page.setInputFiles('#images', path.join(FIX, 'passport-portrait.png')); await page.waitForTimeout(500);
  await page.click('#pickFaces'); await page.waitForSelector('#faceList button', { timeout: 90000 });
  await page.click('#faceList button >> nth=0'); await page.click('#applyFaces');
  await page.click('#rememberFaces');
  await page.waitForFunction(() => /Remembered|Could not/.test(document.getElementById('status').textContent), null, { timeout: 120000 });
  expect(/Remembered/.test(await page.textContent('#status')), 'status: ' + await page.textContent('#status'));
  await page.setInputFiles('#images', [path.join(FIX, 'passport-portrait.png'), path.join(FIX, 'gps-photo.jpg')]); await page.check('#batchFaces');
  const z = await downloadOf(page, () => page.click('#cleanZip'));
  expect(z.name === 'clean-photos.zip' && /1 remembered face kept/.test(await page.textContent('#batchNote')), 'note: ' + await page.textContent('#batchNote'));
}, { timeout: 240000 });

// ---------- Round 5 ----------
test('meet-forge: an excused absence is not counted and the register CSV and parent emails show it', 'meet-forge.html', async (page) => {
  page.on('dialog', d => d.accept('Class 4B'));
  const lesson = who => page.evaluate(who => { const ls = {}; window.dispatchEvent(new CustomEvent('meetforge:api', { detail: { addListener: (k, f) => { ls[k] = f; } } })); ls.videoConferenceJoined({ id: 'me', displayName: 'Teacher' }); who.forEach((n, i) => ls.participantJoined({ id: 'p' + i, displayName: n })); }, who);
  await page.evaluate(() => { document.getElementById('attPanel').hidden = false; document.getElementById('meeting').classList.add('show'); document.getElementById('attClassBox').open = true; });
  await page.click('#attListNew'); await page.fill('#attClass', 'Ali Hassan\nBea Lund, bea.parent@example.com\nChris Ode');
  await lesson(['Ali', 'Bea Lund']); await page.click('#regAdd'); await lesson(['Ali']); await page.click('#regAdd'); await lesson(['Ali']); await page.click('#regAdd');
  await page.click('.regCell[data-n="Bea Lund"][data-i="1"]');
  const st = await page.evaluate(() => MeetRegister.stats('Bea Lund'));
  expect(st.c === 1 && st.due === 2 && st.pc === 50, 'stats ' + JSON.stringify(st));
  const mail = await page.$$eval('#regMail a', a => a.map(x => x.href));
  expect(mail.some(h => decodeURIComponent(h).startsWith('mailto:bea.parent@example.com')), 'mail ' + mail);
  const csv = (await downloadOf(page, () => page.click('#regCsv'))).buf.toString();
  expect(/excused/.test(csv) && /Bea Lund[^\n]*excused[^\n]*50/.test(csv), csv);
});

test('qr-forge: a size column gives the price per kg/litre and shelf-edge strips download', 'qr-forge.html', async (page) => {
  await page.selectOption('#bulkCur', '€|after');
  await page.fill('#bulkList', 'Coffee beans | 4.99 | 500 g | https://example.com/coffee\nOlive oil | 7.50 | 750 ml | https://example.com/oil');
  const units = await page.evaluate(() => QrSheet.parse(document.getElementById('bulkList').value).map(i => i.unit));
  expect(/9,98 € per kg/.test(units[0]) && /10 € per l|10,00 € per l/.test(units[1]), 'units ' + units);
  await page.selectOption('#bulkGrid', 'strip');
  const d = await downloadOf(page, () => page.click('#bulkPdf'));
  expect(d.buf.slice(0, 4).toString() === '%PDF' && /shelf/i.test(await page.textContent('#bulkNote')), await page.textContent('#bulkNote'));
});

test('calendar-forge: take-home pay is estimated and a payslip with missing hours is caught', 'calendar-forge.html', async (page) => {
  await page.evaluate(() => { document.getElementById('shHoursBox').open = true; document.getElementById('shSlipBox').open = true; });
  await page.selectOption('#shPreset', { index: 2 }); await page.dispatchEvent('#shPreset', 'change'); await page.fill('#shStart', '2027-01-04'); await page.fill('#shWeeks', '8');
  await page.fill('#shWage', '20'); await page.fill('#shTax', '30'); await page.fill('#shPension', '5');
  expect(/take-home/.test(await page.textContent('#shHoursSum')), await page.textContent('#shHoursSum'));
  await page.selectOption('#shSlipMonth', '2027-01'); await page.fill('#shSlipHours', '100'); await page.fill('#shSlipGross', '2000');
  expect(/hours? (fewer|less|missing)|missing/i.test(await page.textContent('#shSlipNote')), await page.textContent('#shSlipNote'));
});

test('calendar-forge: find-a-time with one family per time shares the times out', 'calendar-forge.html', async (page) => {
  const r = await page.evaluate(() => { const A = 'a', B = 'b', C = 'c'; return CalPlan.assign({ d: [A, B, C], cap: 1 }, [{ n: 'Ali', y: [A, B, C], m: [] }, { n: 'Bea', y: [A], m: [] }, { n: 'Cy', y: [A, B], m: [] }, { n: 'Dan', y: [A], m: [] }]); });
  expect(r.plan.a.length === 1 && r.plan.b[0] === 'Cy' && r.plan.c[0] === 'Ali' && r.none.length === 1, JSON.stringify(r));
});

test('everyday-forge: long weekends are found from Swedish, Australian and US state holidays', 'everyday-forge.html', async (page) => {
  await page.click('.tab[data-mode="dates"]');
  await page.selectOption('#dtCountry', 'SE'); await page.selectOption('#brYear', '2027'); await page.selectOption('#brMax', '3');
  expect(/days? off|in a row/i.test(await page.textContent('#brOut')), await page.textContent('#brOut'));
  const h = await page.evaluate(() => [Object.keys(MigaHolidays.get('AU', 2027, 'AU-VIC')).length, Object.keys(MigaHolidays.get('US', 2027, 'US-CA')).length, Object.keys(MigaHolidays.get('PL', 2027)).length]);
  expect(h.every(n => n >= 9), 'holidays ' + h);
});

test('model-forge: a Braille name tag and a lanyard badge with a scannable QR download as STL', 'model-forge.html', async (page) => {
  await page.selectOption('#tagExtra', 'braille'); await page.fill('#tagText', 'LEO');
  expect(/Braille/.test(await page.textContent('#tagInfo')), await page.textContent('#tagInfo'));
  let d = await downloadOf(page, () => page.click('#tagStl'));
  const tris = d.buf.readUInt32LE(80); expect(/\.stl$/.test(d.name) && tris > 500, d.name + ' ' + tris);
  await page.selectOption('#tagExtra', 'qr'); await page.fill('#tagQr', 'https://migabuilder.com/x'); await page.selectOption('#tagKind', 'lan'); await page.waitForTimeout(2000);
  d = await downloadOf(page, () => page.click('#tagStl'));
  expect(d.buf.readUInt32LE(80) > tris && /QR/.test(await page.textContent('#tagInfo')), await page.textContent('#tagInfo'));
});

test('paint-forge: bead pattern steps through rows and the PDF ends with ironing instructions', 'paint-forge.html', async (page) => {
  await page.check('#pixMode'); await page.evaluate(() => { document.getElementById('beadPhotoBox').open = true; }); await page.fill('#beadWidth', '30'); await page.selectOption('#beadLimit', '6');
  await page.setInputFiles('#beadPhoto', path.join(FIX, 'passport-portrait.png')); await page.waitForTimeout(1500);
  await page.click('#beadSteps'); await page.click('#bsNext');
  expect(/2/.test(await page.textContent('#bsTitle')) && /\d/.test(await page.textContent('#bsSay')), await page.textContent('#bsTitle'));
  await page.click('#bsClose');
  const d = await downloadOf(page, () => page.click('#beadPdf'));
  expect(d.buf.slice(0, 4).toString() === '%PDF' && d.buf.length > 5000, 'pdf ' + d.buf.length);
});

test('image-studio: Hide text finds the name tag and school name and blurs them', 'image-studio.html', async (page) => {
  await page.click('.tab[data-mode=privacy]'); await page.setInputFiles('#images', path.join(FIX, 'name-tag-photo.jpg')); await page.waitForTimeout(600);
  await page.click('#hideText');
  await page.waitForFunction(() => /hidden|No readable|could not/i.test(document.getElementById('status').textContent), null, { timeout: 150000 });
  const w = await page.evaluate(() => (window.__hiddenWords || []).join(' '));
  expect(/LUCAS/i.test(w) && /SCHOO|MARY/i.test(w), 'hid: ' + w);
}, { timeout: 200000 });

test('redact-forge: a value kept for one case stays visible in its next file but not in another case', 'redact-forge.html', async (page) => {
  await page.fill('#docCase', 'Berg v. Lund'); await page.check('#docReview'); await page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.docx')); await page.waitForSelector('#docReviewBox:not([hidden])');
  await page.locator('#docReviewList label', { hasText: '+46' }).locator('input').uncheck();
  await downloadOf(page, () => page.click('#docReviewGo'));
  await page.uncheck('#docReview');
  const keep = await page.evaluate(() => JSON.parse(localStorage.getItem('redactKeep') || '{}'));
  expect(Object.values(keep).flat().some(v => /\+46/.test(v)), JSON.stringify(keep));
  const a = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.docx')));
  await page.fill('#docCase', 'Other');
  const b = await downloadOf(page, () => page.setInputFiles('#docFile', path.join(FIX, 'redact-letter.docx')));
  expect(a.buf.length !== b.buf.length || !a.buf.equals(b.buf), 'the two cases gave the same file');
});

test('regex-forge: Fix it for me suggests a change that makes every test line right, and the i flag is used', 'regex-forge.html', async (page) => {
  await page.fill('#pattern', 'colou?r'); await page.fill('#suiteYes', 'color\ncolour\nColour'); await page.fill('#suiteNo', 'colr'); await page.waitForTimeout(200);
  await page.click('#suiteFix'); await page.waitForSelector('[data-fix="0"]');
  await page.click('[data-fix="0"]'); await page.waitForTimeout(300);
  expect(/All 4 right/.test(await page.textContent('#suiteSum')), await page.textContent('#suiteSum'));
});

// ---------- Round 6 ----------
test('calendar-forge: kept payslip checks add up to a year view and download as CSV', 'calendar-forge.html', async (page) => {
  await page.evaluate(() => { document.getElementById('shHoursBox').open = true; document.getElementById('shSlipBox').open = true; });
  await page.selectOption('#shPreset', { index: 2 }); await page.dispatchEvent('#shPreset', 'change'); await page.fill('#shStart', '2027-01-04'); await page.fill('#shWeeks', '8'); await page.fill('#shWage', '20');
  await page.selectOption('#shSlipMonth', '2027-01'); await page.fill('#shSlipHours', '120'); await page.fill('#shSlipGross', '2400'); await page.click('#shSlipSave');
  await page.selectOption('#shSlipMonth', '2027-02'); await page.fill('#shSlipHours', '96'); await page.fill('#shSlipGross', '1920'); await page.click('#shSlipSave');
  expect(/Total \(2 months\)/.test(await page.textContent('#shSlipYear')), await page.textContent('#shSlipYear'));
  const csv = (await downloadOf(page, () => page.click('#shSlipCsv'))).buf.toString();
  expect(/^"total",224\.00,216\.00,4480\.00,4320\.00,160\.00$/m.test(csv), csv);
});

test('calendar-forge: people per time can be swapped and each person gets a reminder email with a calendar link', 'calendar-forge.html', async (page, ctx) => {
  await page.click('.pl-tab[data-pl=find]'); await page.fill('#fdFrom', '2027-01-11'); await page.fill('#fdTo', '2027-01-11'); await page.fill('#fdTimes', '16:00, 16:15, 16:30'); await page.fill('#fdCap', '1'); await page.click('#fdLink');
  const link = await page.inputValue('#fdUrl');
  const ans = async (n, yes, em) => { const q = await ctx.newPage(); await q.goto(link); await q.fill('#fdName', n); if (em) await q.fill('#fdEmail', em); for (const i of yes) await q.locator('#fdBoxes input').nth(i).check(); await q.click('#fdSend'); const v = await q.inputValue('#fdMine'); await q.close(); return v; };
  for (const l of [await ans('Ali', [0, 1, 2], 'ali@example.com'), await ans('Bea', [0, 1]), await ans('Cy', [1, 2])]) await page.goto(l);
  const before = await page.evaluate(() => { const o = {}; document.querySelectorAll('.fd-move').forEach(s => { o[s.dataset.n] = s.value; }); return o; });
  await page.selectOption('.fd-move[data-n="Cy"]', before.Ali);
  const after = await page.evaluate(() => { const o = {}; document.querySelectorAll('.fd-move').forEach(s => { o[s.dataset.n] = s.value; }); return o; });
  expect(after.Cy === before.Ali && after.Ali === before.Cy, JSON.stringify([before, after]));
  await page.click('#fdMails'); await page.waitForSelector('#fdMailList a');
  const hrefs = await page.$$eval('#fdMailList a', a => a.map(x => decodeURIComponent(x.href)));
  expect(hrefs.some(h => h.startsWith('mailto:ali@example.com') && /#cal=/.test(h)), hrefs[0]);
});

test('everyday-forge: school holidays from a calendar file line up with long weekends', 'everyday-forge.html', async (page) => {
  await page.click('.tab[data-mode="dates"]'); await page.selectOption('#dtCountry', 'SE'); await page.selectOption('#brYear', '2027'); await page.selectOption('#brMax', '5');
  await page.evaluate(() => { document.getElementById('brSchoolBox').open = true; });
  await page.setInputFiles('#brSchoolIcs', { name: 'school.ics', mimeType: 'text/calendar', buffer: Buffer.from('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270222\r\nDTEND;VALUE=DATE:20270227\r\nSUMMARY:Sportlov\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270310\r\nDTEND;VALUE=DATE:20270311\r\nSUMMARY:Parents evening\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n') });
  await page.waitForFunction(() => /added|No holidays/.test(document.getElementById('brSchoolNote').textContent));
  expect(/1 school holiday added/.test(await page.textContent('#brSchoolNote')), await page.textContent('#brSchoolNote'));
  await page.check('#brSchoolOnly');
  expect(/9 days off in a row[\s\S]*Sportlov/.test(await page.textContent('#brOut')), await page.textContent('#brOut'));
});

test('qr-forge: only the labels whose price changed since the last sheet are printed', 'qr-forge.html', async (page) => {
  await page.fill('#bulkList', 'Coffee | 4.99 | https://e.com/c\nTea | 2.50 | https://e.com/t\nMilk | 1.20 | https://e.com/m');
  await downloadOf(page, () => page.click('#bulkPdf'));
  await page.fill('#bulkList', 'Coffee | 5.49 | https://e.com/c\nTea | 2.50 | https://e.com/t\nMilk | 1.20 | https://e.com/m');
  await page.check('#bulkChanged');
  const d = await downloadOf(page, () => page.click('#bulkPdf'));
  expect(d.name === 'qr-codes-changed-prices.pdf' && /✓ 1 code/.test(await page.textContent('#bulkNote')), d.name + ' ' + await page.textContent('#bulkNote'));
});

test('model-forge: Braille flash cards for the alphabet download as one STL', 'model-forge.html', async (page) => {
  await page.evaluate(() => { document.getElementById('tagBrBox').open = true; }); await page.fill('#tagH', '8');
  const d = await downloadOf(page, () => page.click('#tagBrStl'));
  expect(d.name === 'braille-cards.stl' && d.buf.readUInt32LE(80) > 5000 && /26 Braille cards/.test(await page.textContent('#tagBrNote')), d.name + ' ' + await page.textContent('#tagBrNote'));
});

test('meet-forge: a pupil who missed the last two lessons is flagged before falling under 75 %', 'meet-forge.html', async (page) => {
  page.on('dialog', d => d.accept('Class 4B'));
  const lesson = who => page.evaluate(who => { const ls = {}; window.dispatchEvent(new CustomEvent('meetforge:api', { detail: { addListener: (k, f) => { ls[k] = f; } } })); ls.videoConferenceJoined({ id: 'me', displayName: 'T' }); who.forEach((n, i) => ls.participantJoined({ id: 'p' + i, displayName: n })); }, who);
  await page.evaluate(() => { document.getElementById('attPanel').hidden = false; document.getElementById('meeting').classList.add('show'); document.getElementById('attClassBox').open = true; });
  await page.click('#attListNew'); await page.fill('#attClass', 'Ali Hassan\nBea Lund, bea.parent@example.com');
  for (const w of [...Array(8).fill(['Ali', 'Bea Lund']), ['Ali'], ['Ali']]) { await lesson(w); await page.click('#regAdd'); }
  const t = await page.textContent('#regMail');
  expect(/Missed the last lessons in a row/.test(t) && /Bea Lund \(2 in a row\)/.test(t), t);
});

test('paint-forge: rows ticked off in step mode count down the beads left per colour', 'paint-forge.html', async (page) => {
  await page.check('#pixMode'); await page.evaluate(() => { document.getElementById('beadPhotoBox').open = true; }); await page.fill('#beadWidth', '20'); await page.selectOption('#beadLimit', '6');
  await page.setInputFiles('#beadPhoto', path.join(FIX, 'passport-portrait.png')); await page.waitForTimeout(1500);
  await page.click('#beadSteps'); const n0 = +(/Beads left: (\d+)/.exec(await page.textContent('#bsLeft b')) || [])[1];
  await page.click('#bsNext'); await page.click('#bsTick');
  const n1 = +(/Beads left: (\d+)/.exec(await page.textContent('#bsLeft b')) || [])[1];
  expect(n0 === 480 && n1 === 440 && /2 done/.test(await page.textContent('#bsTitle')), n0 + ' → ' + n1 + ' ' + await page.textContent('#bsTitle'));
});

test('image-studio: a badge marked once is found and hidden in other photos of a batch', 'image-studio.html', async (page) => {
  await page.click('.tab[data-mode=privacy]'); await page.setInputFiles('#images', path.join(FIX, 'badge-photo-1.jpg')); await page.waitForTimeout(700);
  await page.evaluate(() => ImageLogos.mark(396, 196, 68, 80));
  await page.setInputFiles('#images', [path.join(FIX, 'badge-photo-1.jpg'), path.join(FIX, 'badge-photo-2.jpg'), path.join(FIX, 'gps-photo.jpg')]);
  expect(await page.isChecked('#batchLogos'), 'the logo box should be ticked');
  await downloadOf(page, () => page.click('#cleanZip'));
  expect(/2 marked logos hidden/.test(await page.textContent('#batchNote')), await page.textContent('#batchNote'));
});

test('redact-forge: a keep list shared as a file is added on another device', 'redact-forge.html', async (page, ctx, base) => {
  await page.evaluate(() => localStorage.setItem('redactKeep', JSON.stringify({ 'Berg v. Lund': ['+46 70 123 45 67'] }))); await page.reload();
  await page.fill('#docCase', 'Berg v. Lund');
  const d = await downloadOf(page, () => page.click('#docCaseExport'));
  await page.evaluate(() => localStorage.removeItem('redactKeep')); await page.reload();
  await page.setInputFiles('#docCaseImport', { name: d.name, mimeType: 'application/json', buffer: d.buf });
  await page.waitForFunction(() => document.getElementById('docCaseIo').textContent.length > 0);
  expect(/1 case added/.test(await page.textContent('#docCaseIo')) && await page.inputValue('#docCase') === 'Berg v. Lund' && /\+46 70/.test(await page.textContent('#docCaseNote')), await page.textContent('#docCaseNote'));
});

test('regex-forge: a suggested fix shows before and after and says which lines it puts right', 'regex-forge.html', async (page) => {
  await page.fill('#pattern', '\\d{3}-\\d{4}'); await page.fill('#suiteYes', '555-1234\n555 1234'); await page.fill('#suiteNo', '5551234x\nabc'); await page.waitForTimeout(200);
  await page.click('#suiteFix'); await page.waitForSelector('.fix-why');
  const t = await page.textContent('#suiteFixOut');
  expect(/before/.test(t) && /after/.test(t) && /“555 1234” now matches/.test(t) && await page.locator('#suiteFixOut ins').count() > 0, t);
});

test('mp4: a WebM recording becomes an MP4 with the browser\'s own encoder, without the FFmpeg download', 'clip-forge.html', async (page, ctx) => {
  let ffmpeg = 0; await ctx.route(/@ffmpeg\//, r => { ffmpeg++; return r.abort(); });
  const webm = fs.readFileSync(path.join(FIX, 'clip.webm')).toString('base64');
  const r = await page.evaluate(async b64 => {
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'video/webm' });
    const length = async b => { const v = document.createElement('video'); v.src = URL.createObjectURL(b); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error('the video does not play')); }); if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise(ok => { v.ondurationchange = () => isFinite(v.duration) && ok(); }); } return [v.duration, v.videoWidth, v.videoHeight]; };
    const out = await MigaMp4.convert(blob), head = new TextDecoder('latin1').decode(await out.arrayBuffer());
    return { type: out.type, ftyp: head.slice(4, 8), h264: head.includes('avc1'), sound: head.includes('mp4a'), fast: head.indexOf('moov') < head.indexOf('mdat'), before: await length(blob), after: await length(out) };
  }, webm);
  expect(ffmpeg === 0, 'FFmpeg was downloaded');
  expect(r.type === 'video/mp4' && r.ftyp === 'ftyp' && r.h264 && r.fast, JSON.stringify(r));
  expect(Math.abs(r.before[0] - r.after[0]) < 0.3, 'length changed: ' + JSON.stringify(r));
});

test('mp4: a browser that cannot encode H.264 gets its MP4 from FFmpeg instead', 'clip-forge.html', async (page, ctx) => {
  let ffmpeg = 0; await ctx.route(/@ffmpeg\//, r => { ffmpeg++; return r.fallback(); });
  const webm = fs.readFileSync(path.join(FIX, 'clip.webm')).toString('base64');
  const r = await page.evaluate(async b64 => {
    VideoEncoder.isConfigSupported = async config => ({ supported: false, config });
    const out = await MigaMp4.convert(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'video/webm' })), head = new TextDecoder('latin1').decode(await out.arrayBuffer());
    return { type: out.type, ftyp: head.slice(4, 8), h264: head.includes('avc1') };
  }, webm);
  expect(ffmpeg > 0 && r.type === 'video/mp4' && r.ftyp === 'ftyp' && r.h264, ffmpeg + ' ' + JSON.stringify(r));
}, { timeout: 120000 });

// A browser that records only WebM (Firefox): the finished video gets a "Save as MP4" button.
const webmOnly = ctx => ctx.addInitScript(() => { const ok = MediaRecorder.isTypeSupported.bind(MediaRecorder); MediaRecorder.isTypeSupported = t => !/mp4/i.test(t) && ok(t); });

test('merge-forge: a photo becomes a video, and a WebM can be saved as an MP4 for phones', 'merge-forge.html', async (page) => {
  await page.setInputFiles('#mediaInput', fixture('small-photo.png', 'image/png'));
  await page.waitForSelector('.item-duration'); await page.fill('.item-duration', '1'); await page.dispatchEvent('.item-duration', 'change');
  await page.click('#renderBtn'); await page.waitForFunction(() => !document.getElementById('downloadVideoBtn').disabled, null, { timeout: 30000 });
  const webm = await downloadOf(page, () => page.click('#downloadVideoBtn'));
  expect(webm.name === 'merge-forge.webm' && magic(webm.buf, 0x1a, 0x45, 0xdf, 0xa3), 'not a WebM: ' + webm.name);
  const mp4 = await downloadOf(page, () => page.click('#mp4Offer button'));
  expect(mp4.name === 'merge-forge.mp4' && ascii(mp4.buf, 4, 'ftyp') && mp4.buf.includes('avc1'), 'not an H.264 MP4: ' + mp4.name);
  await page.waitForSelector('text=MP4 saved to your downloads');
}, { setup: webmOnly });

test('3d-cartoon: a ready-made idea becomes a cartoon, plays to the end and is saved as a video', '3d-cartoon.html', async (page) => {
  await page.click('#ideas button');
  expect(/dragon/i.test(await page.inputValue('#story')), 'the idea did not fill the story');
  await page.click('#makeBtn'); await page.waitForSelector('text=Your cartoon is ready');
  await page.click('#startBtn'); await page.waitForSelector('#endSaveBtn:not([hidden])', { timeout: 60000 });
  const vid = await downloadOf(page, () => page.click('#endSaveBtn'));
  expect(/^sniffles-the-dragon\.(mp4|webm)$/.test(vid.name) && vid.buf.length > 20000, 'video: ' + vid.name + ' ' + vid.buf.length);
  expect(vid.name.endsWith('.mp4') ? ascii(vid.buf, 4, 'ftyp') : magic(vid.buf, 0x1a, 0x45, 0xdf, 0xa3), 'the file is not the video it says');
  expect(await page.isVisible('#mp4Offer'), 'no note about the video format');
}, { timeout: 120000, setup: ctx => fakeAi(ctx, () => JSON.stringify({ title: 'Sniffles the Dragon', characters: [{ name: 'Sniffles', species: 'dragon', color: '#e05050' }, { name: 'Tom', species: 'cat', color: '#f0a040' }], beats: [{ setting: 'castle', who: 'Sniffles', action: 'sad', line: 'Achoo! Only bubbles!' }, { who: 'Tom', action: 'talk', line: 'Try some honey tea.' }, { who: 'Sniffles', action: 'dance', line: 'Fire is back!' }] })) });

test('clip-forge: one render also makes a 15-second vertical teaser, and the full video is kept', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip.webm', 'video/webm'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 });
  await page.check('#teaserChk'); await page.click('#quickRenderBtn');
  await page.waitForFunction(() => /teaser is ready/.test(document.getElementById('saveNudge').textContent), null, { timeout: 90000 });
  await page.waitForFunction(() => document.querySelectorAll('#lastVideoList .lv-row').length >= 2, null, { timeout: 10000 }).catch(() => {});
  expect(await page.$$eval('#lastVideoList .lv-row', l => l.length) >= 2, 'the full video and the teaser should both be kept: ' + await page.$$eval('#lastVideoList .lv-row', l => l.map(x => x.querySelector('input').value)));
  expect(await page.inputValue('#aspectSelect') === 'original', 'the settings were not put back after the teaser');
  const names = await page.$$eval('#lastVideoList .lv-row input', l => l.map(x => x.value));
  expect(names.join() === 'clip teaser 15s,clip', 'kept names: ' + names);
  const d = await downloadOf(page, () => page.click('#downloadVideoBtn'));
  expect(/^clip-forge-teaser\./.test(d.name), 'download: ' + d.name);
  const wh = await page.evaluate(() => [document.getElementById('resultVideo').videoWidth, document.getElementById('resultVideo').videoHeight]);
  expect(wh[1] > wh[0], 'the teaser is not vertical: ' + wh);
}, { timeout: 150000 });

test('clip-forge: the teaser uses the part you pick and ends with a "Shop now" card', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip-long.mp4', 'video/mp4'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 });
  await page.fill('#trimEndInput', '20'); await page.dispatchEvent('#trimEndInput', 'change');
  await page.check('#teaserChk'); await page.waitForSelector('#teaserOpts:not([hidden])');
  expect(await page.getAttribute('#teaserFrom', 'max') === '5.0', 'the teaser part can start up to 5 s in: ' + await page.getAttribute('#teaserFrom', 'max'));
  await page.$eval('#teaserFrom', e => { e.value = '4'; e.dispatchEvent(new Event('input')); });
  expect(await page.textContent('#teaserFromOut') === '0:04–0:19', 'part: ' + await page.textContent('#teaserFromOut'));
  await page.check('#endCardChk'); await page.fill('#endCardSub', '@mia.cakes');
  await page.click('#quickRenderBtn');
  await page.waitForFunction(() => /teaser is ready/.test(document.getElementById('saveNudge').textContent), null, { timeout: 120000 });
  const info = await page.evaluate(async () => { const v = document.getElementById('resultVideo'); if (!isFinite(v.duration) || !v.duration) { v.currentTime = 1e6; await new Promise(r => v.onseeked = r); } const d = v.duration; v.currentTime = Math.max(0, d - 0.6); await new Promise(r => v.onseeked = r);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0); const p = g.getImageData(Math.round(c.width / 2), Math.round(c.height * 0.46 - Math.round(Math.min(c.width, c.height) * 0.13) * 0.72), 1, 1).data; return { d, w: c.width, h: c.height, p: [...p].slice(0, 3) }; });
  expect(info.d > 13 && info.d < 17, 'teaser length ' + info.d);
  expect(info.h > info.w, 'not vertical');
  expect(info.p[0] > 180 && info.p[1] > 120 && info.p[2] < 120, 'no end card button at the end: ' + info.p);
  expect(await page.inputValue('#trimEndInput') === '20', 'the trim was changed');
}, { timeout: 180000 });

test('clip-forge: a 6-second teaser for a short ad, with a price on the end card', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip-long.mp4', 'video/mp4'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 });
  await page.check('#teaserChk'); await page.selectOption('#teaserLen', '6');
  expect(/6-second/.test(await page.textContent('#teaserChk + span')) && /–0:06$/.test(await page.textContent('#teaserFromOut')), 'the 6 seconds are not shown: ' + await page.textContent('#teaserFromOut'));
  await page.check('#endCardChk'); await page.fill('#endCardPrice', '-20% this week');
  await page.click('#quickRenderBtn');
  await page.waitForFunction(() => /6-second teaser is ready/.test(document.getElementById('saveNudge').textContent), null, { timeout: 120000 });
  const info = await page.evaluate(async () => { const v = document.getElementById('resultVideo'); if (!isFinite(v.duration) || !v.duration) { v.currentTime = 1e6; await new Promise(r => v.onseeked = r); } const d = v.duration; v.currentTime = Math.max(0, d - 0.4); await new Promise(r => v.onseeked = r);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0); const big = Math.round(Math.min(c.width, c.height) * 0.13), y = Math.round(c.height * 0.46 - big * 1.7 * 1.15);
    let gold = 0; const row = g.getImageData(0, y - 4, c.width, 9).data; for (let i = 0; i < row.length; i += 4) if (row[i] > 180 && row[i + 1] > 120 && row[i + 2] < 110) gold++; return { d, gold }; });
  expect(info.d > 5 && info.d < 7.5, 'teaser length ' + info.d);
  expect(info.gold > 30, 'no price line on the end card: ' + info.gold);
}, { timeout: 180000 });

test('clip-forge: "all three" makes the teasers one after the other, with the shop\'s logo on the end card', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip-long.mp4', 'video/mp4'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 });
  await page.fill('#trimEndInput', '20'); await page.dispatchEvent('#trimEndInput', 'change'); // 20 seconds: the 30-second teaser is left out
  await page.check('#teaserChk'); await page.selectOption('#teaserLen', 'all'); await page.check('#endCardChk');
  const logo = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, 200, 100); return c.toDataURL().split(',')[1]; }), 'base64');
  await page.setInputFiles('#endCardLogoIn', { name: 'logo.png', mimeType: 'image/png', buffer: logo });
  await page.waitForSelector('#endCardLogoPic:not([hidden])');
  await page.click('#quickRenderBtn');
  await page.waitForFunction(() => /teasers are ready/.test(document.getElementById('saveNudge').textContent), null, { timeout: 200000 });
  await page.waitForFunction(() => document.querySelectorAll('#lastVideoList input').length === 3, null, { timeout: 10000 }).catch(() => {});
  const names = await page.$$eval('#lastVideoList input', l => l.map(x => x.value));
  expect(names.length === 3 && /teaser 15s/.test(names[0]) && /teaser 6s/.test(names[1]), 'kept videos: ' + JSON.stringify(names));
  const info = await page.evaluate(async () => { const v = document.getElementById('resultVideo'); if (!isFinite(v.duration) || !v.duration) { v.currentTime = 1e6; await new Promise(r => v.onseeked = r); } const d = v.duration; v.currentTime = Math.max(0, d - 0.5); await new Promise(r => v.onseeked = r);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0); const px = g.getImageData(0, 0, c.width, Math.round(c.height * 0.4)).data;
    let pink = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 200 && px[i + 1] < 90 && px[i + 2] > 200) pink++; return { d, pink }; });
  expect(info.d > 13 && info.d < 17, 'the last teaser should be the 15-second one: ' + info.d);
  expect(info.pink > 500, 'no logo on the end card: ' + info.pink);
  await page.reload(); await page.waitForSelector('#endCardLogoPic[src]', { state: 'attached' });
  expect(await page.evaluate(() => !!localStorage.getItem('cfEndLogo')), 'the logo is not kept for the next video');
}, { timeout: 300000 });

test('clip-forge: a teaser with big word-by-word captions and a QR code to the shop on the end card', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip-long.mp4', 'video/mp4'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 });
  await page.fill('#captionTextInput', 'Fresh cakes every morning'); await page.fill('#captionDurationInput', '4'); await page.selectOption('#captionPositionInput', 'bottom'); await page.click('#addCaptionBtn');
  await page.check('#teaserChk'); await page.selectOption('#teaserLen', '6'); await page.check('#teaserWords'); await page.check('#endCardChk');
  await page.$eval('#teaserWordColor', e => { e.value = '#00ff00'; e.dispatchEvent(new Event('input')); }); await page.check('#endCardJingle'); await page.check('#muteCheckbox'); /* only the jingle makes a sound now */
  await page.fill('#endCardQr', 'https://example.com/shop'); await page.dispatchEvent('#endCardQr', 'change');
  await page.click('#quickRenderBtn');
  await page.waitForFunction(() => /6-second teaser is ready/.test(document.getElementById('saveNudge').textContent), null, { timeout: 120000 });
  const info = await page.evaluate(async () => { const v = document.getElementById('resultVideo'); if (!isFinite(v.duration) || !v.duration) { v.currentTime = 1e6; await new Promise(r => v.onseeked = r); } const d = v.duration;
    const grab = async (at, y0, y1) => { v.currentTime = at; await new Promise(r => v.onseeked = r); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0); return g.getImageData(0, Math.round(c.height * y0), c.width, Math.round(c.height * (y1 - y0))).data; };
    let yellow = 0; const a = await grab(0.5, 0.6, 0.8); for (let i = 0; i < a.length; i += 4) if (a[i] < 90 && a[i + 1] > 200 && a[i + 2] < 90) yellow++; // the colour picked: green
    let white = 0, black = 0; const b = await grab(d - 0.3, 0.6, 0.95); for (let i = 0; i < b.length; i += 4) { if (b[i] > 235 && b[i + 1] > 235 && b[i + 2] > 235) white++; if (b[i] < 30 && b[i + 1] < 30 && b[i + 2] < 30) black++; }
    return { d, yellow, white, black, w: v.videoWidth, h: v.videoHeight }; });
  expect(info.yellow > 300, 'no big green word in the teaser: ' + info.yellow);
  expect(await page.evaluate(() => window.__jingles) === 1, 'the jingle did not play under the end card');
  const loud = await page.evaluate(async () => { const b = await (await fetch(document.getElementById('resultVideo').src)).arrayBuffer(); const ac = new OfflineAudioContext(1, 44100, 44100); const buf = await ac.decodeAudioData(b); const d = buf.getChannelData(0), from = Math.floor(d.length * 0.72); let e = 0, e0 = 0; for (let i = from; i < d.length; i++) e += d[i] * d[i]; for (let i = 0; i < from * 0.5; i++) e0 += d[i] * d[i]; return [Math.sqrt(e / (d.length - from)), Math.sqrt(e0 / (from * 0.5))]; });
  expect(loud[0] > 0.01 && loud[1] < 0.002, 'the jingle is not (only) under the end card: ' + loud);
  expect(info.white > 600 && info.black > 500, 'no QR code on the end card: ' + JSON.stringify(info));
}, { timeout: 180000 });

test('clip-forge: "tell me when it is ready" sends a notice when the video finishes in the background', 'clip-forge.html', async (page) => {
  await page.setInputFiles('#videoInput', fixture('clip.webm', 'video/webm'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 }); await page.click('#quickRenderBtn');
  await page.waitForSelector('#notifyBtn:not([hidden])', { timeout: 10000 }); await page.click('#notifyBtn');
  await page.waitForSelector('#notifyOn:not([hidden])');
  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }));
  await page.waitForSelector('#saveNudge:not([hidden])', { timeout: 60000 });
  await page.waitForFunction(() => window.__notes.length === 1);
  expect(/ready/.test(await page.evaluate(() => window.__notes[0])), 'notice: ' + await page.evaluate(() => window.__notes[0]));
}, { timeout: 120000, setup: ctx => ctx.addInitScript(() => { window.__notes = []; let perm = 'default'; window.Notification = function (t) { window.__notes.push(t); this.close = () => {}; }; Object.defineProperty(window.Notification, 'permission', { get: () => perm }); window.Notification.requestPermission = async () => (perm = 'granted'); }) });

test('clip-forge: a finished video says it is not saved yet, can be shared, and is still there after the page is closed', 'clip-forge.html', async (page, ctx, base) => {
  await page.evaluate(() => { window.__shared = []; navigator.canShare = d => !!(d && d.files); navigator.share = async d => { window.__shared.push(d.files[0].name); }; });
  await page.setInputFiles('#videoInput', fixture('clip.webm', 'video/webm'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 }); await page.click('#quickRenderBtn');
  await page.waitForSelector('#saveNudge:not([hidden])', { timeout: 60000 });
  expect(/not saved/.test(await page.textContent('#saveNudge')) && /not saved yet/.test(await page.title()), 'no "not saved yet" note');
  await page.click('#shareVideoBtn'); await page.waitForFunction(() => window.__shared.length === 1);
  expect(await page.$eval('#saveNudge', e => e.hidden), 'the note stays after sharing');
  // A second video: both are kept (up to three).
  page.on('dialog', d => d.accept()); await page.reload();
  await page.setInputFiles('#videoInput', fixture('clip.webm', 'video/webm'));
  await page.waitForSelector('#quickRender:not([hidden])', { timeout: 30000 }); await page.click('#quickRenderBtn');
  await page.waitForSelector('#saveNudge:not([hidden])', { timeout: 60000 }); await page.waitForTimeout(800);
  const again = await ctx.newPage(); await again.goto(base + '/clip-forge.html');
  await again.waitForSelector('#lastVideo:not([hidden])', { timeout: 10000 });
  expect(await again.locator('.lv-row').count() === 2, 'kept videos: ' + await again.locator('.lv-row').count());
  await again.fill('.lv-row .lv-name >> nth=0', 'Ski trip'); await again.press('.lv-row .lv-name >> nth=0', 'Enter');
  const kept = await downloadOf(again, () => again.click('.lv-row button[data-act="download"]'));
  expect(/^ski-trip\.(webm|mp4)$/.test(kept.name) && kept.buf.length > 10000, 'kept video: ' + kept.name + ' ' + kept.buf.length);
  for (let i = 0; i < 2; i++) { await again.click('.lv-row button[data-act="forget"]'); await again.waitForFunction(n => document.querySelectorAll('.lv-row').length === n, 1 - i); }
  await again.reload(); await again.waitForTimeout(1000);
  expect(!(await again.isVisible('#lastVideo')), 'the videos were not forgotten');
}, { timeout: 120000 });

test('3d-cartoon: a name goes into the story, a line is changed by hand and the video is tall for TikTok', '3d-cartoon.html', async (page) => {
  await page.fill('#kidName', 'Emma'); await page.click('#ideas button');
  expect(/Emma/.test(await page.inputValue('#story')), 'the name is not in the story');
  await page.click('#makeBtn'); await page.waitForSelector('#script .ln');
  const line = page.locator('#script .ln').nth(1); await line.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('Honey tea with Emma.'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Honey tea with Emma/.test(document.getElementById('script').textContent));
  // Add a line, give it to the other character, and remove the first one.
  await page.click('#addLineBtn'); await page.keyboard.type('Thank you!'); await page.keyboard.press('Enter');
  const last = page.locator('#script b.who').last(); const before = await last.textContent(); await last.click();
  expect(await page.locator('#script b.who').last().textContent() !== before, 'the speaker did not change');
  await page.click('#script button[data-act="remove"][data-i="0"]');
  const lines = await page.$$eval('#script .ln', l => l.map(x => x.textContent));
  expect(lines.length === 2 && lines[1] === 'Thank you!', 'lines: ' + lines);
  await page.selectOption('#shape', 'tall');
  const vid = await downloadOf(page, () => page.click('#recBtn'));
  const size = await page.evaluate(async b64 => { const v = document.createElement('video'); v.src = 'data:video/' + (atob(b64.slice(0, 40)).includes('ftyp') ? 'mp4' : 'webm') + ';base64,' + b64; await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); return [v.videoWidth, v.videoHeight]; }, vid.buf.toString('base64'));
  expect(size[0] === 720 && size[1] === 1280, 'video size ' + size);
}, { timeout: 120000, setup: ctx => fakeAi(ctx, () => JSON.stringify({ title: 'Sniffles the Dragon', characters: [{ name: 'Sniffles', species: 'dragon', color: '#e05050' }, { name: 'Emma', species: 'kid', color: '#f0a040' }], beats: [{ setting: 'castle', who: 'Sniffles', action: 'sad', line: 'Achoo!' }, { who: 'Emma', action: 'talk', line: 'Try some tea.' }] })) });

test('game-forge: the two-player idea asks for two players on one phone', 'game-forge.html', async (page) => {
  await page.locator('#gameIdeas button', { hasText: 'Two players' }).click();
  expect(await page.isChecked('#featTwoPlayer') && await page.isChecked('#featTouch'), 'two-player is not switched on');
});

test('game-forge: a play link holds the whole game and opens it on another device', 'game-forge.html', async (page, ctx) => {
  await page.click('#starterBtn'); await page.waitForFunction(() => !document.getElementById('gameLinkBtn').disabled);
  await page.click('#gameLinkBtn'); await page.waitForSelector('#gameLinkOut');
  const url = await page.inputValue('#gameLinkOut');
  expect(/#game=[\w-]{500,}$/.test(url), 'no game in the link');
  const phone = await ctx.newPage(); await phone.goto(url);
  await phone.waitForFunction(() => { const f = document.getElementById('playFrame'); return f && f.srcdoc.length > 2000; }, null, { timeout: 15000 });
  expect(/<canvas|getContext/.test(await phone.evaluate(() => document.getElementById('playFrame').srcdoc)), 'the game did not arrive');
  // The short link (for a QR code) opens the same game.
  await page.waitForSelector('#gameShortBox input', { timeout: 10000 });
  const short = await page.inputValue('#gameShortBox input');
  expect(/#g=[a-z2-7]{12}$/.test(short), 'short link: ' + short);
  const phone2 = await ctx.newPage(); await phone2.goto(short);
  await phone2.waitForFunction(() => { const f = document.getElementById('playFrame'); return f && f.srcdoc.length > 2000; }, null, { timeout: 15000 });
}, { setup: fakeLink });

test('game-forge: a class code sends the game to every phone that joins', 'game-forge.html', async (page, ctx) => {
  await page.click('#starterBtn'); await page.waitForFunction(() => !document.getElementById('gameClassBtn').disabled);
  await page.click('#gameClassBtn'); await page.waitForSelector('#gameClassInvite input', { timeout: 20000 });
  const url = await page.inputValue('#gameClassInvite input');
  const phones = [];
  for (let i = 0; i < 2; i++) { const c = await ctx.browser().newContext({ viewport: { width: 390, height: 780 } }); await fakeLink(c); const p = await c.newPage(); await p.goto(url); await p.fill('#playNameIn', ['Ana', 'Ben'][i]); await p.press('#playNameIn', 'Enter'); phones.push(p); }
  for (const p of phones) await p.waitForFunction(() => { const f = document.getElementById('playFrame'); return f && f.srcdoc.length > 2000; }, null, { timeout: 60000 });
  await page.waitForFunction(() => /2/.test(document.getElementById('gameClassCount').textContent));
  // Each pupil's best score shows on the teacher's screen, best first.
  for (const [i, p] of phones.entries()) { const fr = await (await p.$('#playFrame')).contentFrame(); await fr.waitForFunction(() => typeof window.mgScore === 'function'); await fr.evaluate(n => window.mgScore(n), [40, 75][i]); }
  await page.waitForFunction(() => { const l = [...document.querySelectorAll('#gameClassBoard li')].map(x => x.querySelector('span').textContent + x.querySelector('b').textContent); return l[0] === 'Ben75' && l[1] === 'Ana40'; }, null, { timeout: 15000 });
  // "Easier" for one pupil: only Ana's game runs slower (its clock goes at 0.6×), and her phone says so.
  await page.click('#gameClassBoard li:has-text("Ana") .easy-btn');
  await phones[0].waitForSelector('#playEasy', { timeout: 10000 }); expect(!(await phones[1].$('#playEasy')), 'Ben\'s game was made easier too');
  const clock = async p => { const fr = await (await p.$('#playFrame')).contentFrame(), a = await fr.evaluate(() => performance.now()), t0 = Date.now(); await p.waitForTimeout(1000); return (await fr.evaluate(() => performance.now()) - a) / (Date.now() - t0); };
  const slowA = await clock(phones[0]), slowB = await clock(phones[1]); expect(slowA > 0.5 && slowA < 0.7 && slowB > 0.9, 'game speed: Ana ' + slowA.toFixed(2) + ', Ben ' + slowB.toFixed(2));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gfSpeeds')).Ana) === 0.6, 'Ana\'s 🐢 is not remembered for the next lesson');
  await page.click('#gameClassBoard li:has-text("Ana") .easy-btn'); await phones[0].waitForSelector('#playEasy', { state: 'detached', timeout: 10000 });
  expect(await page.evaluate(() => !('Ana' in JSON.parse(localStorage.getItem('gfSpeeds')))), 'Ana\'s 🐢 is still remembered after undo');
  // "Harder" for Ben: his game runs faster.
  await page.click('#gameClassBoard li:has-text("Ben") .hard-btn'); await phones[1].waitForFunction(() => /Harder/.test((document.getElementById('playEasy') || {}).textContent || ''), null, { timeout: 10000 });
  const fastB = await clock(phones[1]); expect(fastB > 1.35 && fastB < 1.65, 'Ben\'s harder game speed: ' + fastB.toFixed(2));
  await page.click('#gameClassBoard li:has-text("Ben") .hard-btn'); await phones[1].waitForSelector('#playEasy', { state: 'detached', timeout: 10000 });
  // Time's up: every phone stops and shows its best; the big screen shows the winners.
  await page.click('#gameClassStop');
  for (const p of phones) await p.waitForSelector('#playStop', { timeout: 15000 });
  expect(/75/.test(await phones[1].textContent('#playStop')), 'phone does not show its best');
  await page.waitForFunction(() => /🥇 Ben/.test(document.getElementById('gameClassBoard').textContent));
  // The class league adds the round: 10 points for Ben, 8 for Ana, and each phone hears its place.
  expect((await page.$$eval('#gameLeague li', l => l.map(x => x.textContent.replace(/\s|🥇/g, '')))).join() === 'Ben10,Ana8', 'league: ' + await page.textContent('#gameLeague'));
  await phones[1].waitForFunction(() => /League: 10 points, number 1/.test(document.getElementById('playStop').textContent), null, { timeout: 10000 });
  const lcsv = (await downloadOf(page, () => page.click('#gameLeague [data-l=csv]'))).buf.toString();
  expect(/"1","Ben","10","1","1"/.test(lcsv), 'league CSV: ' + lcsv);
  // The league moves to another computer as a file.
  const lfile = await downloadOf(page, () => page.click('#gameLeague [data-l=file]'));
  page.once('dialog', d => d.accept()); await page.click('#gameLeague [data-l=reset]'); expect(await page.$$eval('#gameLeague li', l => l.length) === 0, 'the league was not cleared');
  await page.setInputFiles('#gameLeague [data-l=in]', { name: lfile.name, mimeType: 'application/json', buffer: lfile.buf });
  await page.waitForFunction(() => document.querySelectorAll('#gameLeague li').length === 2, null, { timeout: 5000 });
  expect(JSON.stringify(JSON.parse(lfile.buf.toString()).players.Ben.s) === '[10]', 'the league file has no round points: ' + lfile.buf.toString().slice(0, 300));
  // "Best 5 rounds": only each pupil's five best rounds count.
  const keep = await page.evaluate(() => { const k = localStorage.getItem('gfLeague'); localStorage.setItem('gfLeague', JSON.stringify({ rounds: 10, players: { Zed: { p: 28, r: 10, w: 2, s: [1, 10, 1, 1, 1, 10, 1, 1, 1, 1] }, Old: { p: 24, r: 4, w: 0 } } })); return k; });
  await page.check('#gameLeague [data-l=best5]');
  expect((await page.$$eval('#gameLeague li', l => l.map(x => x.textContent.replace(/\s|🥇/g, '')))).join() === 'Old24,Zed23', 'best 5: ' + await page.textContent('#gameLeague ol'));
  await page.uncheck('#gameLeague [data-l=best5]');
  expect((await page.$$eval('#gameLeague li', l => l.map(x => x.textContent.replace(/\s|🥇/g, '')))).join() === 'Zed28,Old24', 'all rounds: ' + await page.textContent('#gameLeague ol'));
  await page.evaluate(k => { localStorage.setItem('gfLeague', k); }, keep); await page.check('#gameLeague [data-l=best5]'); await page.uncheck('#gameLeague [data-l=best5]');
  expect(lfile.name === 'class-league.json' && (await page.$$eval('#gameLeague li', l => l.map(x => x.textContent.replace(/\s|🥇/g, '')))).join() === 'Ben10,Ana8', 'the league file did not bring the league back');
  // Teams: every phone gets a team, the big screen adds up each team, and a winner's certificate reaches their phone.
  await page.check('#gameClassTeams');
  for (const p of phones) await p.waitForFunction(() => /team/i.test(document.getElementById('playTeam').textContent), null, { timeout: 10000 });
  expect(/Blue team: \d+/.test(await page.textContent('#gameTeamTotals')) && /Red team: \d+/.test(await page.textContent('#gameTeamTotals')), 'team totals: ' + await page.textContent('#gameTeamTotals'));
  // A pupil renames their team and picks a colour on the phone; the big screen and the team-mates' phones follow.
  await phones[0].click('#playTeam'); await phones[0].fill('#playTeamBox input', 'Tigers'); await phones[0].click('#playTeamBox button:has-text("🟢")');
  await phones[0].click('#playTeamBox button:has-text("Done")');
  await page.waitForFunction(() => /🟢 Tigers: \d+/.test(document.getElementById('gameTeamTotals').textContent), null, { timeout: 10000 });
  expect(await phones[0].textContent('#playTeam') === '🟢 Tigers', 'the phone does not show the new team name: ' + await phones[0].textContent('#playTeam'));
  expect(/wins|draw/.test(await page.textContent('#gameClassBoard > b')), 'no team result: ' + await page.textContent('#gameClassBoard > b'));
  const cert = await downloadOf(page, () => page.click('#gameClassBoard li .cert-btn >> nth=0'));
  expect(/^certificate-[a-z0-9-]+\.jpg$/.test(cert.name) && cert.buf[0] === 0xff && cert.buf[1] === 0xd8, 'certificate: ' + cert.name);
  await phones[1].waitForSelector('#playCert img', { timeout: 15000 });
  await page.click('#gameClassGo');
  for (const p of phones) await p.waitForSelector('#playStop', { state: 'detached', timeout: 15000 });
  expect(!(await phones[1].$('#playCert')), 'the certificate still covers the game in the new round');
  // A timed round: the clock shows on every phone and the round stops by itself.
  await page.evaluate(() => { const sel = document.getElementById('gameClassTime'), o = document.createElement('option'); o.value = '3'; sel.appendChild(o); sel.value = '3'; });
  await page.click('#gameClassTimeGo');
  for (const p of phones) await p.waitForFunction(() => /⏱ 0:0\d/.test(document.getElementById('playName').textContent), null, { timeout: 10000 });
  for (const [i, p] of phones.entries()) { const fr = await (await p.$('#playFrame')).contentFrame(); await fr.waitForFunction(() => typeof window.mgScore === 'function'); await fr.evaluate(n => window.mgScore(n), [10, 30][i]); }
  for (const p of phones) await p.waitForSelector('#playStop', { timeout: 15000 });
  // With teams, the winning team's phones cheer and the others hear who won.
  const cheers = await Promise.all(phones.map(p => p.waitForSelector('#playStop .play-cheer', { timeout: 10000 }).then(e => e.textContent())));
  expect(cheers.filter(c => /Your team won/.test(c)).length === 1 && cheers.filter(c => /Well played! .+ won this round/.test(c)).length === 1, 'team cheers: ' + cheers);
  for (const p of phones) await p.context().close();
  // Next lesson: Cleo's 🔥 from last time is back on as soon as she joins.
  await page.evaluate(() => localStorage.setItem('gfSpeeds', JSON.stringify({ Cleo: 1.5 })));
  const cc = await ctx.browser().newContext({ viewport: { width: 390, height: 780 } }); await fakeLink(cc); const cleo = await cc.newPage(); await cleo.goto(url); await cleo.fill('#playNameIn', 'Cleo'); await cleo.press('#playNameIn', 'Enter');
  await cleo.waitForFunction(() => /Harder/.test((document.getElementById('playEasy') || {}).textContent || ''), null, { timeout: 15000 });
  await cc.close();
}, { timeout: 120000, setup: fakeLink });

test('3d-cartoon: a recorded voice is kept after the page is closed, and a pupil voices a character from a phone', '3d-cartoon.html', async (page, ctx) => {
  await page.fill('#story', 'Two frogs in space'); await page.click('#makeBtn'); await page.waitForSelector('#script .ln');
  const mic = page.locator('#script button[data-act="voice"]').first(); await mic.click(); await page.waitForTimeout(1500); await mic.click();
  await page.waitForSelector('#script button.has', { timeout: 15000 });
  await page.reload(); await page.waitForSelector('#script button.has', { timeout: 15000 });
  // Class: the phone gets a character and its lines, records one, and it arrives on the big screen.
  await page.click('#classVoiceBtn'); await page.waitForSelector('#cvInvite input', { timeout: 20000 });
  const url = await page.inputValue('#cvInvite input');
  const c = await ctx.browser().newContext({ viewport: { width: 390, height: 780 } }); await fakeLink(c);
  const phone = await c.newPage(); await phone.goto(url); await phone.fill('#cvNameIn', 'Ana'); await phone.click('#cvName button');
  await phone.waitForSelector('#cvLines button', { timeout: 60000 });
  const before = await page.$$eval('#script button.has', l => l.length);
  const b = phone.locator('#cvLines button').first(); await b.click(); await phone.waitForTimeout(1500); await b.click();
  await phone.waitForSelector('#cvLines button.sent', { timeout: 20000 });
  // Practice: the phone reads the other characters' lines and waits at the pupil's own.
  await phone.evaluate(() => { window.__said = []; speechSynthesis.speak = u => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 50); }; });
  await phone.click('#cvPracticeBtn');
  for (let k = 0; k < 40 && !/Well done/.test(await phone.textContent('.cv-pr-line')); k++) { if (await phone.isVisible('.cv-pr-next')) { expect(await phone.textContent('.cv-pr-who') === 'Your turn:', 'the pupil\'s line is not marked');
    if (!(await phone.$('#cvLines button.sent'))) { await phone.click('.cv-pr-rec'); await phone.waitForTimeout(1200); await phone.click('.cv-pr-rec'); await phone.waitForSelector('#cvLines button.sent', { timeout: 15000 }); } // recorded straight from practice
    await phone.click('.cv-pr-next'); } else await phone.waitForTimeout(200); }
  expect(/Well done/.test(await phone.textContent('.cv-pr-line')) && (await phone.evaluate(() => window.__said.length)) > 0, 'the practice did not read the other lines and finish');
  expect(await phone.isVisible('#cvPracticeBtn'), 'the pupil cannot practise again after the end');
  await phone.waitForSelector('#cvLines .cv-hear', { timeout: 20000 }); await phone.evaluate(() => { document.querySelector('#cvLines').dataset.old = 1; }); // a line that was voiced before is green from the start, so the ▶ is what tells that this recording is ready
  await page.waitForFunction(n => document.querySelectorAll('#script button.has').length > n || /Ana/.test(document.getElementById('cvCast').textContent), before);
  expect(/Ana/.test(await page.textContent('#cvCast')), 'the pupil is not on the big screen');
  // The big screen shows who still has lines to record: Ana recorded hers, so only the other characters are left.
  await page.click('#cvMissBtn'); await page.waitForSelector('#cvMiss:not([hidden]) li');
  const missTxt = await page.textContent('#cvMiss'); expect(/Still to record/.test(missTxt) && /lines? left/.test(missTxt) && !/Ana/.test(missTxt), 'still to record: ' + missTxt.slice(0, 300));
  await page.keyboard.press('Escape'); await page.waitForSelector('#cvMiss', { state: 'hidden' });
  // A sound effect on a line, then the finished cartoon goes back to the phone, which plays it with the voice.
  await page.selectOption('#script select[data-act=sfx] >> nth=0', 'boing');
  expect(await page.$eval('#script select[data-act=sfx]', e => e.value) === 'boing', 'the sound effect was not kept');
  await phone.waitForSelector('#cvLines:not([data-old]) .cv-line'); expect(await phone.isVisible('#cvLines .cv-hear'), 'the phone cannot listen back after the lines were sent again');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#cvPrintBtn')]); await pop.waitForLoadState();
  const castText = await pop.textContent('body'); await pop.close();
  expect(/Cast list/.test(castText) && /Played by: ?Ana/.test(castText) && /Look at the stars!/.test(castText), 'cast list: ' + castText.slice(0, 200));
  await page.selectOption('#script select[data-act=sfx] >> nth=1', '__rec');
  await page.waitForFunction(() => /Your sound is on this line/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  expect(await page.$eval('#script div[data-i="1"] select', e => e.value) === 'own', 'the recorded sound is not on the line');
  await page.click('#cvSendBtn'); await phone.waitForSelector('.cv-show button', { timeout: 30000 }); await phone.click('.cv-show button');
  await phone.waitForSelector('.cv-phone', { state: 'detached' });
  expect(await phone.textContent('#titleText') === 'Space Frogs' && await phone.$$eval('#script button.has', l => l.length) >= 1, 'the phone did not get the cartoon with the voice');
  await c.close();
  // The sound effects are kept for next time, the recorded one too.
  await page.reload(); await page.waitForFunction(() => { const s = document.querySelector('#script div[data-i="1"] select'); return s && s.value === 'own'; }, null, { timeout: 15000 });
  expect(await page.$eval('#script select[data-act=sfx]', e => e.value) === 'boing', 'the chosen sound effect was not kept');
}, { timeout: 150000, setup: async ctx => { await fakeLink(ctx); await fakeAi(ctx, () => JSON.stringify({ title: 'Space Frogs', characters: [{ name: 'Fred', species: 'frog' }, { name: 'Rob', species: 'robot' }], beats: [{ setting: 'space', who: 'Fred', action: 'talk', line: 'Look at the stars!' }, { who: 'Rob', action: 'talk', line: 'Beep. Pretty.' }] })); } });

test('3d-game-forge: a ghost-of-the-week club link keeps this week\'s best runs for the whole class', '3d-game-forge.html', async (page, ctx, base) => {
  const play = async p => { await p.evaluate(() => G3Forge.setSpec(Object.assign({}, G3Forge.spec, { distance: 60, lives: 9, timeLimit: 0 }))); await p.locator('#stage button:visible').first().click(); await p.waitForSelector('#challengeBox:not([hidden])', { timeout: 45000 }); };
  await play(page); await page.fill('#challengeName', 'Coach'); await page.click('#clubBtn'); await page.waitForSelector('#clubLink:not([hidden])', { timeout: 15000 });
  const link = await page.inputValue('#clubLink'); expect(/#club=[a-z2-7]{12}$/.test(link), 'club link: ' + link);
  const pupil = await ctx.newPage(); await pupil.goto(link.replace(/^https?:\/\/[^/]+/, base)); await pupil.waitForSelector('#challengeBanner:not([hidden])');
  const seen = await pupil.textContent('#challengeText');
  expect(/Coach leads/.test(seen) && /Last week’s winner: Old Champ/.test(seen), 'club banner: ' + seen);
  expect(/Coach/.test(await pupil.textContent('#challengeGhost')), 'the coach\'s ghost should race');
  await play(pupil); expect(await pupil.isHidden('#clubBtn'), 'a club page should not offer a new club link');
  await pupil.fill('#challengeName', 'Zoe'); await pupil.click('#clubSend');
  await pupil.waitForFunction(() => /number \d this week/.test(document.getElementById('challengeOut').textContent));
  const names = await pupil.$$eval('#challengeList li', l => l.map(x => x.textContent.split(' · ')[0]).sort());
  expect(names.join() === 'Coach,Zoe', 'club board: ' + names);
  // The big screen for a projector: the board and the link to scan.
  await pupil.click('#clubBig'); await pupil.waitForSelector('#clubWall li');
  const wall = await pupil.$$eval('#clubWall .wall-board > ol li', l => l.map(x => x.textContent));
  expect(wall.length === 2 && /Coach/.test(wall.join()) && /Zoe/.test(wall.join()) && /#club=[a-z2-7]{12}$/.test(await pupil.textContent('#clubWall .wall-url')), 'big screen: ' + wall);
  await pupil.click('#clubWall .wall-final'); await pupil.waitForFunction(() => document.querySelector('#clubWall .wall-win').textContent, null, { timeout: 60000 });
  const fin = await pupil.textContent('#clubWall .wall-win'); expect(/(Coach|Zoe) wins the week with \d+ points/.test(fin), 'the final: ' + fin);
  const cup = await pupil.textContent('#clubWall .wall-cup'); expect(/Monthly cup/.test(cup) && /🏆 Week 51 · Mia140/.test(cup) && /Week 52 · Old Champ99/.test(cup) && /3 of 4 weeks played/.test(cup), 'the monthly cup: ' + cup);
  // The final as a video for the club's group chat.
  const vid = await downloadOf(pupil, () => pupil.click('#clubWall .wall-save'), 90000);
  expect(/^ghost-of-the-week-final\.(mp4|webm)$/.test(vid.name) && vid.buf.length > 20000, 'final video: ' + vid.name + ' ' + vid.buf.length);
  const vlen = await pupil.evaluate(async b64 => { const v = document.createElement('video'); v.muted = true; v.src = 'data:video/' + (b64.startsWith('GkXf') ? 'webm' : 'mp4') + ';base64,' + b64; await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); if (!isFinite(v.duration)) { v.currentTime = 1e6; await new Promise(r => v.onseeked = r); } return v.duration; }, vid.buf.toString('base64'));
  expect(vlen > 3, 'the final video is too short: ' + vlen);
  await pupil.click('#clubWall .wall-close'); expect(!(await pupil.$('#clubWall')), 'the big screen did not close');
}, { timeout: 150000, setup: fakeLink });

test('3d-game-forge: a "beat my score" link shows the score to the friend, and a tall clip is 9:16', '3d-game-forge.html', async (page, ctx, base) => {
  await page.evaluate(() => G3Forge.setSpec(Object.assign({}, G3Forge.spec, { distance: 60, lives: 9, timeLimit: 0 })));
  await page.locator('#stage button:visible').first().click();
  await page.waitForSelector('#challengeBox:not([hidden])', { timeout: 30000 });
  const score = +(await page.textContent('#challengeBest')).match(/\d+/)[0];
  await page.evaluate(() => { delete Navigator.prototype.share; window.__copied = ''; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
  await page.fill('#challengeName', 'Anna'); await page.click('#challengeBtn'); await page.waitForFunction(() => window.__copied);
  const friend = await ctx.newPage(); await friend.goto((await page.evaluate(() => window.__copied)).replace(/^https?:\/\/[^/]+/, base));
  await friend.waitForSelector('#challengeBanner:not([hidden])');
  expect((await friend.textContent('#challengeBanner')).includes('Anna scored ' + score), await friend.textContent('#challengeBanner'));
  // The friend sends it on: the next friend sees both names in the score list.
  await friend.evaluate(() => { delete Navigator.prototype.share; window.__copied = ''; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
  await friend.evaluate(() => G3Forge.setSpec(Object.assign({}, G3Forge.spec, { distance: 60, lives: 9, timeLimit: 0 })));
  await friend.locator('#stage button:visible').first().click();
  await friend.waitForSelector('#challengeBox:not([hidden])', { timeout: 30000 });
  await friend.fill('#challengeName', 'Bo'); await friend.click('#challengeBtn'); await friend.waitForFunction(() => window.__copied);
  const third = await ctx.newPage(); await third.goto((await friend.evaluate(() => window.__copied)).replace(/^https?:\/\/[^/]+/, base));
  await third.waitForSelector('#challengeList li');
  const names = await third.$$eval('#challengeList li', l => l.map(x => x.textContent.split(' · ')[0]).sort());
  expect(names.join() === 'Anna,Bo', 'score list: ' + names);
  expect(/Anna/.test(await third.textContent('#challengeGhost')) && /Bo/.test(await third.textContent('#challengeGhost')), 'both ghosts should race: ' + await third.textContent('#challengeGhost'));
  expect(await friend.isVisible('#challengeGhost'), 'no ghost run in the challenge link');
  await page.selectOption('#clipShape', 'tall');
  const clip = await downloadOf(page, () => page.click('#clipBtn'), 40000);
  const size = await page.evaluate(async b64 => { const v = document.createElement('video'); v.src = 'data:video/' + (atob(b64.slice(0, 40)).includes('ftyp') ? 'mp4' : 'webm') + ';base64,' + b64; await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); return [v.videoWidth, v.videoHeight]; }, clip.buf.toString('base64'));
  expect(size[0] === 720 && size[1] === 1280, 'clip size ' + size);
}, { timeout: 120000 });

test('party-forge: three phones join, draw and guess, vote for a sentence and spot who wrote what', 'party-forge.html', async (page, ctx) => {
  await page.selectOption('#len', '1'); await page.click('#openRoom');
  await page.waitForSelector('#stage .code', { timeout: 20000 });
  const url = await page.evaluate(() => PartyForge.game.url);
  const phones = {};
  for (const n of ['Anna', 'Ben', 'Cleo']) {
    const c = await ctx.browser().newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); await fakeLink(c);
    const p = phones[n] = await c.newPage(); await p.goto(url); await p.fill('#pn', n); await p.click('#pgo'); await p.waitForSelector('text=You’re in!', { timeout: 40000 });
  }
  await page.waitForFunction(() => document.querySelectorAll('.crowd .pl').length === 3);
  await page.click('[data-x=start]');
  const state = () => page.evaluate(() => { const g = PartyForge.game; return { phase: g.phase, kind: (g.plan[g.at] || {}).k, artist: g.d && g.d.p.name, word: g.d && g.d.word, writer: g.w && g.w.i >= 0 && g.w.list[g.w.i] ? g.w.list[g.w.i].p.name : '', scores: [...g.room.students.values()].map(p => p.score) }; });
  const seen = new Set(); let drew = 0;
  for (let i = 0; i < 60; i++) {
    const s = await state();
    if (s.phase === 'end') break;
    if (s.phase === 'pick') { await phones[s.artist].click('[data-w] >> nth=1'); await page.waitForFunction(() => PartyForge.game.phase === 'draw'); }
    else if (s.phase === 'draw') {
      const a = phones[s.artist]; await a.waitForSelector('#pad'); const b = await a.locator('#pad').boundingBox();
      await a.mouse.move(b.x + 40, b.y + 40); await a.mouse.down(); await a.mouse.move(b.x + 200, b.y + 150, { steps: 8 }); await a.mouse.up();
      await page.waitForFunction(() => PartyForge.game.d.strokes.length > 0);
      const inked = await page.evaluate(() => { const c = document.getElementById('bigCv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) n++; return n; });
      expect(inked > 500, 'the drawing did not reach the big screen'); drew++;
      for (const [n, p] of Object.entries(phones)) if (n !== s.artist) { if (drew === 1) { await p.fill('#gi', 'zzzz'); await p.click('#gb'); await p.waitForSelector('text=Not “zzzz”'); } await p.fill('#gi', s.word.toUpperCase()); await p.click('#gb'); }
      await page.waitForFunction(() => PartyForge.game.phase === 'shown'); seen.add('draw');
    } else if (s.phase === 'write') { for (const [n, p] of Object.entries(phones)) { await p.waitForSelector('#wa'); await p.fill('#wa', n + ' <b>writes</b>'); await p.click('#wb'); } await page.waitForFunction(() => PartyForge.game.phase !== 'write'); }
    else if (s.phase === 'vote') {
      for (const [n, p] of Object.entries(phones)) { if (s.kind === 'who' && n === s.writer) continue; await p.waitForSelector('.choice'); expect(!(await p.locator('.choice').allTextContents()).some(t => t.includes(n)), n + ' can vote for their own'); await (s.kind === 'who' ? p.locator('.choice', { hasText: s.writer }) : p.locator('.choice').first()).click(); }
      await page.waitForFunction(() => PartyForge.game.phase !== 'vote'); seen.add(s.kind);
      expect(await page.locator('.ans b, .quote b').count() === 0, 'an answer was shown as HTML');
    } else await page.click('[data-x=next],[data-x=whonext]');
  }
  const s = await state();
  expect(s.phase === 'end' && seen.size === 4 && s.scores.every(x => x > 0), JSON.stringify([s, [...seen]]));
  await phones.Anna.waitForSelector('text=Thanks for playing'); await page.waitForSelector('text=wins!');
  for (const p of Object.values(phones)) await p.context().close();
}, { setup: fakeLink, timeout: 170000 });

test('party-forge: in Bluff the phones never get the true meaning early, a copy of it is refused, and finding it or fooling others gives points', 'party-forge.html', async (page, ctx) => {
  for (const k of ['draw', 'finish', 'who']) await page.uncheck('#rounds [value=' + k + ']');
  await page.evaluate(() => { document.getElementById('ownBluff').closest('details').open = true; });
  await page.fill('#ownBluff', 'fika = a coffee break with friends'); await page.click('#openRoom'); await page.waitForSelector('#stage .code', { timeout: 20000 });
  const url = await page.evaluate(() => PartyForge.game.url), phones = {};
  for (const n of ['Anna', 'Ben', 'Cleo']) {
    const c = await ctx.browser().newContext({ viewport: { width: 390, height: 780 } }); await fakeLink(c);
    const p = phones[n] = await c.newPage(); await p.goto(url); await p.fill('#pn', n); await p.click('#pgo'); await p.waitForSelector('text=You’re in!', { timeout: 40000 });
  }
  await page.waitForFunction(() => document.querySelectorAll('.crowd .pl').length === 3); await page.click('[data-x=start]');
  for (const p of Object.values(phones)) await p.waitForSelector('#wa');
  const early = await page.evaluate(() => JSON.stringify([...PartyForge.game.room.students.values()].map(p => p.view)) + document.getElementById('body').textContent);
  expect(/fika/.test(early) && !/coffee/.test(early), 'the true meaning was given away: ' + early);
  await phones.Anna.fill('#wa', 'Coffee break with some friends'); await phones.Anna.click('#wb'); await phones.Anna.waitForSelector('text=too close to the true meaning');
  for (const [n, t] of [['Anna', 'a wet sock'], ['Ben', 'a small boat'], ['Cleo', 'to sneeze twice']]) { await phones[n].fill('#wa', t); await phones[n].click('#wb'); }
  await page.waitForFunction(() => PartyForge.game.phase === 'vote');
  for (const [n, t] of [['Anna', 'a coffee break with friends'], ['Ben', 'a wet sock'], ['Cleo', 'a wet sock']]) await phones[n].click('.choice:has-text("' + t + '")');
  await page.waitForSelector('text=The true meaning');
  const s = await page.evaluate(() => Object.fromEntries([...PartyForge.game.room.students.values()].map(p => [p.name, p.score])));
  expect(s.Anna === 1000 && s.Ben === 0 && s.Cleo === 0, 'wrong points: ' + JSON.stringify(s));
  await phones.Anna.waitForSelector('text=You fooled 2');
  for (const p of Object.values(phones)) await p.context().close();
}, { setup: fakeLink, timeout: 120000 });

test('stopmotion-forge: a voice starts at its picture in the finished film, the music gets quieter under it, and it is kept', 'stopmotion-forge.html', async (page) => {
  await page.setInputFiles('#photos', [path.join(FIX, 'small-photo.png'), path.join(FIX, 'text-1.png'), path.join(FIX, 'small-photo.png'), path.join(FIX, 'text-1.png')]);
  await page.waitForFunction(() => StopMotion.frames.length === 4); await page.waitForTimeout(200);
  await page.fill('#fps', '2');
  // Record with the (made-up) microphone from picture 3: the film ends by itself and so does the recording.
  await page.click('.fr >> nth=2'); await page.click('#voiceBtn'); await page.waitForFunction(() => StopMotion.frames[2].snd, null, { timeout: 15000 });
  const rec = await page.evaluate(() => StopMotion.frames[2].snd.buf.duration); expect(rec > .5 && rec < 2, 'wrong length of the recording: ' + rec);
  // A steady 0.5 s tone on picture 3 and a low hum as music show exactly where each sound is.
  const wav = (sec, hz, amp) => { const n = Math.round(sec * 48000), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 48000 * hz * 2 * Math.PI) * amp * 32767), 44 + i * 2); return b; };
  await page.click('[data-e=sound]'); await page.setInputFiles('#sndFile', { name: 'beep.wav', mimeType: 'audio/wav', buffer: wav(.5, 4000, .5) }); await page.waitForFunction(() => Math.abs(StopMotion.frames[2].snd.buf.duration - .5) < .02);
  await page.setInputFiles('#musicFile', { name: 'hum.wav', mimeType: 'audio/wav', buffer: wav(6, 200, .3) }); await page.waitForFunction(() => StopMotion.music);
  const lv = await page.evaluate(async () => { const b = await StopMotion.mixSound(4, 2), d = b.getChannelData(0), band = (t, hz) => { let re = 0, im = 0; const n = 9600, o = Math.round(t * 48000); for (let i = 0; i < n; i++) { const w = i / 48000 * hz * 2 * Math.PI; re += d[o + i] * Math.cos(w); im += d[o + i] * Math.sin(w); } return Math.hypot(re, im) / n * 2; }; return { beepBefore: band(2.7, 4000), beep: band(3.15, 4000), beepAfter: band(3.6, 4000), hum: band(1, 200), humUnder: band(3.15, 200) }; });
  expect(lv.beepBefore < .01 && lv.beep > .4 && lv.beepAfter < .01, 'the sound is in the wrong place: ' + JSON.stringify(lv));
  expect(lv.humUnder < lv.hum * .4 && lv.humUnder > .02, 'the music did not step back: ' + JSON.stringify(lv));
  await page.click('[data-e=mute]'); expect(await page.evaluate(() => !StopMotion.frames[2].snd), 'the sound was not removed'); await page.click('[data-e=undo]');
  await page.waitForTimeout(800); await page.reload(); await page.waitForFunction(() => window.StopMotion && StopMotion.frames.length === 4 && StopMotion.frames[2].snd);
}, { timeout: 90000 });

test('stopmotion-forge: camera pictures, copies and holds become a video of the right length with music, and are kept for next time', 'stopmotion-forge.html', async (page) => {
  await page.click('#camBtn'); await page.waitForFunction(() => StopMotion.mode === 'live');
  for (let i = 1; i <= 3; i++) { await page.click('#snap'); await page.waitForFunction(n => StopMotion.frames.length === n, i); await page.waitForTimeout(150); }
  await page.setInputFiles('#photos', [path.join(FIX, 'small-photo.png'), path.join(FIX, 'text-1.png')]);
  await page.waitForFunction(() => StopMotion.frames.length === 5);
  await page.click('.fr >> nth=1'); await page.click('[data-e=hold]'); await page.click('[data-e=hold]'); await page.click('[data-e=copy]'); await page.click('[data-e=del]'); await page.click('[data-e=undo]');
  // pictures: 1, 2 (x3), 2 copy (x3), 3, 4, 5 = 10 steps; a 2 s title at 5 a second = 10 more
  await page.fill('#fps', '5'); await page.fill('#title', 'My Film');
  await page.setInputFiles('#musicFile', path.join(FIX, 'speech.mp3')); await page.waitForFunction(() => StopMotion.music);
  await page.click('#make'); await page.waitForSelector('#result:not([hidden])', { timeout: 60000 });
  const out = await downloadOf(page, () => page.click('#dl'));
  const s = out.buf.toString('latin1');
  expect(out.name === 'My-Film.mp4' && s.slice(4, 8) === 'ftyp' && s.includes('avc1') && s.includes('mp4a'), 'not an MP4 with sound: ' + out.name + ' ' + out.buf.length);
  const v = await page.evaluate(() => { const v = document.getElementById('out'); return [v.duration, v.videoWidth, v.videoHeight]; });
  expect(Math.abs(v[0] - 4) < 0.15 && v[1] === 1280 && v[2] === 720, 'wrong length or size: ' + v);
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => window.StopMotion && StopMotion.frames.length === 6);
  expect(await page.inputValue('#title') === 'My Film', 'the title was not kept');
}, { timeout: 120000 });

// ---------- Talk Forge ----------
/* A stand-in for the Piper voice library, so no voice is downloaded. Like the real one it keeps ONE session and hands
   it back for every voice; each voice hums at its own pitch, 0.06 s for each letter. */
const TALK_VOICES = { 'en_US-hfc_female-medium': 220, 'en_US-hfc_male-medium': 110, 'sv_SE-nst-medium': 150 };
async function fakePiper(ctx) {
  await ctx.route(/piper-tts-web@.*\/piper-tts-web\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: `
    const HZ = ${JSON.stringify(TALK_VOICES)}; export const PATH_MAP = Object.fromEntries(Object.keys(HZ).map(k => [k, k]));
    export class TtsSession { static _instance = null; constructor(o) { if (TtsSession._instance) return TtsSession._instance; this.hz = HZ[o.voiceId]; TtsSession._instance = this; } static async create(o) { (window.madeVoices = window.madeVoices || []).push(o.voiceId); return new TtsSession(o); }
      async predict(text) { const n = Math.round(22050 * .06 * text.length), v = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, 9000 * Math.sin(2 * Math.PI * this.hz * i / 22050) * (.55 + .45 * Math.sin(i / 700)), true); return new Blob([v], { type: 'audio/wav' }); } }
    export const voices = async () => Object.keys(HZ).map(key => ({ key, name: key.split('-')[1], quality: 'medium', num_speakers: 1, files: { [key + '.onnx']: { size_bytes: 63e6 } }, language: { code: key.slice(0, 5), family: key.slice(0, 2), region: key.slice(3, 5), name_native: 'English', name_english: 'English', country_english: 'United States' } })); export const stored = async () => [];` }));
}
// How high a piece of sound is, in Hz.
const TALK_HZ = `window.hzOf=(d,rate,a,b)=>{let c=0,p=0;for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){const s=d[i]>0?1:-1;if(p&&s!==p)c++;p=s}return c/2/(b-a)};`;
async function talkSample(page, times) { await page.evaluate(() => TalkForge.ready); for (let i = 1; i <= (times || 1); i++) { await page.click('#sampleBtn'); await page.waitForFunction(n => TalkForge.scenes.length === n && TalkForge.scenes[n - 1].faces.length === 1, i); } await page.evaluate(TALK_HZ); }

test('talk-forge: two people talk with two voices, the mouth moves only while its person speaks, and it becomes a tall MP4 with captions', 'talk-forge.html', async (page, ctx) => {
  await fakePiper(ctx); await talkSample(page, 2);
  await page.locator('.line-row textarea').nth(0).fill('Good morning to you.'); await page.locator('.line-row textarea').nth(1).fill('And to you, my friend!');
  const r = await page.evaluate(async () => {
    const p = await TalkForge.plan(), b = await TalkForge.mix(p), d = b.getChannelData(0), [x, y] = p.items, mid = i => hzOf(d, b.sampleRate, i.t + .2, i.t + i.d - .2);
    // the mouth of the first person, in the middle of their line and when the other one speaks
    const [W, H] = [400, 400], c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
    const dark = t => { document.getElementById('captions').checked = false; document.getElementById('move').checked = false; TalkForge.drawFilm(g, W, H, p, t); const k = W / 800, q = g.getImageData(370 * k, 508 * k, 60 * k, 40 * k).data; let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] < 90) n++; return n; };
    let most = 0; for (let t = x.t; t < x.t + x.d; t += .05) most = Math.max(most, dark(t)); const rest = dark(.02); document.getElementById('captions').checked = true; document.getElementById('move').checked = true;
    return { hz: [mid(x), mid(y)], gap: y.t - x.t - x.d, most, rest, made: window.madeVoices };
  });
  expect(Math.abs(r.hz[0] - 220) < 12 && Math.abs(r.hz[1] - 110) < 12, 'the two people do not have their own voices: ' + JSON.stringify(r));
  expect(r.most > 40 && r.rest === 0 && r.gap > .2, 'the mouth does not open for the speech: ' + JSON.stringify(r));
  await page.selectOption('#shape', '1080x1920'); await page.click('#recordBtn'); await page.waitForFunction(() => TalkForge.result, null, { timeout: 100000 });
  const out = await downloadOf(page, () => page.click('#downloadBtn')), s = out.buf.toString('latin1');
  expect(out.name === 'talk-forge.mp4' && s.slice(4, 8) === 'ftyp' && s.includes('avc1') && s.includes('mp4a'), 'not an MP4 with sound: ' + out.name);
  await page.waitForFunction(() => document.getElementById('resultVideo').readyState >= 1); const v = await page.evaluate(async () => { const v = document.getElementById('resultVideo'), p = await TalkForge.plan(); return [v.videoWidth, v.videoHeight, v.duration - p.sec]; });
  expect(v[0] === 1080 && v[1] === 1920 && Math.abs(v[2]) < .15, 'wrong size or length: ' + v);
  // Preview after the video shows the moving photo again, not the old video.
  await page.click('#previewBtn'); await page.waitForFunction(() => TalkForge.playing); expect(await page.isVisible('#stageCanvas') && !(await page.isVisible('#resultVideo')), 'Preview still shows the old video');
}, { timeout: 180000 });

test('talk-forge: your own voice replaces the made-up one, pitch and speed work apart from each other, and the sound can be saved alone', 'talk-forge.html', async (page, ctx) => {
  await fakePiper(ctx); await talkSample(page);
  await page.locator('.line-row textarea').first().fill('A line that is long enough to measure.');
  const set = (pitch, speed) => page.evaluate(async ([p, s]) => { const f = TalkForge.scenes[0].faces[0]; f.pitch = p; f.speed = s; const x = (await TalkForge.plan()).items[0]; return [hzOf(x.clip.pcm, x.clip.rate, .3, x.d - .3), x.d]; }, [pitch, speed]);
  const a = await set(1, 1), b = await set(1.4, 1), c = await set(1, 1.5);
  expect(Math.abs(b[0] / a[0] - 1.4) < .06 && Math.abs(b[1] / a[1] - 1) < .04, 'pitch also changed the length: ' + [a, b]);
  expect(Math.abs(c[0] / a[0] - 1) < .05 && Math.abs(c[1] * 1.5 / a[1] - 1) < .04, 'speed also changed the pitch: ' + [a, c]);
  await page.click('button:has-text("Record my voice")'); await page.waitForTimeout(1800); await page.click('button:has-text("Stop recording")');
  await page.waitForFunction(() => TalkForge.lines[0].snd, null, { timeout: 15000 });
  await page.setInputFiles('#soundInput', []); await page.click('.line-sound button:has-text("✕")'); expect(await page.evaluate(() => !TalkForge.lines[0].snd), 'the recording was not removed');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Add a sound file")')]); await ch.setFiles(path.join(FIX, 'speech.mp3')); await page.waitForFunction(() => TalkForge.lines[0].snd);
  const len = await page.evaluate(async () => (await TalkForge.plan()).sec); const out = await downloadOf(page, () => page.click('#recordAudioBtn'));
  expect(out.name === 'talk-forge-audio.wav' && ascii(out.buf, 0, 'RIFF') && Math.abs((out.buf.length - 44) / 2 / 48000 - len) < .1, 'wrong sound file: ' + out.name + ' ' + out.buf.length + ' for ' + len + ' s');
}, { timeout: 90000 });

test('talk-forge: Stop stops, a removed face hands its lines over, a broken photo is explained, and the work is kept', 'talk-forge.html', async (page, ctx) => {
  await fakePiper(ctx); await talkSample(page);
  await page.setInputFiles('#photoInput', { name: 'IMG.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }); await page.waitForFunction(() => /could not be opened/.test(document.getElementById('errorBox').textContent));
  await page.click('#addLineBtn'); await page.locator('.line-row textarea').nth(1).fill('The second line.');
  await page.click('#previewBtn'); await page.waitForFunction(() => TalkForge.playing); await page.click('#previewBtn'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => !TalkForge.playing) && /Preview/.test(await page.textContent('#previewBtn')), 'Stop did not stop');
  // A second face in the same photo, placed with three taps; it gets its own voice.
  await page.click('#manualAddBtn'); const box = await page.locator('#stageCanvas').boundingBox(), at = (x, y) => ({ position: { x: box.width * x, y: box.height * y } });
  await page.click('#stageCanvas', at(.2, .85)); await page.click('#stageCanvas', at(.3, .85)); await page.click('#stageCanvas', at(.25, .93));
  await page.waitForFunction(() => TalkForge.scenes[0].faces.length === 2); const f = await page.evaluate(() => TalkForge.scenes[0].faces.map(f => [f.voice, Math.round(f.mouth.x), Math.round(f.mouth.y)]));
  expect(f[0][0] !== f[1][0] && Math.abs(f[1][1] - 200) < 8 && Math.abs(f[1][2] - 744) < 8, 'the face is in the wrong place or has no voice of its own: ' + f);
  await page.locator('.line-row select').nth(1).selectOption({ label: 'Person 2' }); await page.locator('.face-item .remove').nth(1).click();
  expect(await page.evaluate(() => TalkForge.lines.every(l => l.faceId === TalkForge.scenes[0].faces[0].id)), 'the line was left without a face');
  await page.fill('.face-row input', 'Anna'); await page.selectOption('#shape', '1080x1080');
  // A slow computer may need a moment to save.
  await page.evaluate(async () => { for (let i = 0; i < 100; i++) { const d = await MigaStore.get('talkforge'); if (d && d.shape === '1080x1080' && d.scenes[0].faces[0].label === 'Anna') return; await new Promise(r => setTimeout(r, 100)); } throw new Error('the work was not saved within ten seconds'); }); await page.reload(); await page.evaluate(() => TalkForge.ready);
  const k = await page.evaluate(() => [TalkForge.scenes.length, TalkForge.scenes[0] && TalkForge.scenes[0].faces[0].label, TalkForge.lines.map(l => l.text).join('|').slice(-16), document.getElementById('shape').value, !document.getElementById('previewBtn').disabled]);
  expect(k.join() === '1,Anna,The second line.,1080x1080,true', 'the work was not kept: ' + k);
}, { timeout: 90000 });

test('talk-forge: on a phone the dots of a face move with a finger and the page stays still, and never end up in the video', 'talk-forge.html', async (page, ctx) => {
  await fakePiper(ctx); await talkSample(page); await page.setViewportSize({ width: 412, height: 839 });
  await page.click('button[title="Move the eyes and the mouth"]'); await page.waitForTimeout(900); const r = await page.locator('#stageCanvas').boundingBox(), y0 = await page.evaluate(() => scrollY);
  const s = await ctx.newCDPSession(page), X = r.x + r.width * 401 / 800, Y = r.y + r.height * 511 / 800, touch = (type, x, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
  await touch('touchStart', X, Y); for (let i = 1; i <= 8; i++) await touch('touchMove', X + i * 2, Y - i * 5); await touch('touchEnd'); await page.waitForTimeout(200);
  const m = await page.evaluate(() => TalkForge.scenes[0].faces[0].mouth), k = 800 / r.width;
  expect(Math.abs(m.x - 401 - 16 * k) < 6 && Math.abs(m.y - 505 + 40 * k) < 6 && await page.evaluate(() => scrollY) === y0, 'the finger did not move the mouth: ' + JSON.stringify(m));
  await page.click('#recordAudioBtn').catch(() => {}); expect(!(await page.locator('.manual-hint.show').count()) && !(await page.locator('.face-row .done').count()), 'the dots stay on while the film is made');
}, { timeout: 90000 });

test('talk-forge: a pasted dialogue gives every line to the right person, also when the photo comes later', 'talk-forge.html', async (page, ctx) => {
  await fakePiper(ctx); await page.evaluate(() => TalkForge.ready);
  const who = () => page.evaluate(() => TalkForge.lines.map(l => { const f = TalkForge.scenes.flatMap(s => s.faces).find(f => f.id === l.faceId); return (f ? f.label : '-') + '=' + l.text; }).join('|'));
  const read = await page.evaluate(() => TalkForge.readTalk('**Anna** (smiling): Hi!\n(they laugh)\n2. Tom：It is 10:30 now.\nSee you: soon, I hope.\nhttps://a.b/c\n- Old Mr Smith: Bye').map(x => x.who + '=' + x.text).join('|'));
  expect(read === 'Anna=Hi!|Tom=It is 10:30 now.|See you=soon, I hope. https://a.b/c|Old Mr Smith=Bye', 'the dialogue is read wrongly: ' + read);
  await page.click('#talkBtn'); await page.fill('#talkText', 'just some words'); await page.click('#talkGo'); expect(/No names/.test(await page.textContent('#errorBox')), 'no hint when there are no names');
  await page.fill('#talkText', 'Anna: Good morning, Tom!\nTom: Hello.\nNice to see you.\nNarrator: They sat down.\nANNA: Tea?'); await page.click('#talkGo');
  await talkSample(page, 2); expect(await who() === 'Anna=Good morning, Tom!|Tom=Hello. Nice to see you.|-=They sat down.|Anna=Tea?', 'wrong people: ' + await who());
  const hz = await page.evaluate(async () => (await TalkForge.plan()).items.map(x => Math.round(hzOf(x.clip.pcm, x.clip.rate, .1, x.d - .1) / 110))); expect(hz[0] === 2 && hz[1] === 1 && hz[3] === 2, 'wrong voices: ' + hz);
  // Named faces win over their order, and the old lines are only replaced after a question.
  let asked = 0; page.on('dialog', d => { asked++; d.accept(); }); await page.click('#talkBtn'); await page.fill('#talkText', 'Tom: First.\nAnna: Second.\nEva: Third.'); await page.click('#talkGo');
  expect(asked === 1 && await who() === 'Tom=First.|Anna=Second.|-=Third.', 'names are not respected: ' + await who()); expect(/more names than faces/.test(await page.textContent('#statusBox')), 'nothing said about the extra name');
  await page.click('#sampleBtn'); await page.waitForFunction(() => TalkForge.scenes.length === 3 && TalkForge.scenes[2].faces.length); expect((await who()).startsWith('Tom=First.|Anna=Second.|Eva=Third.'), 'the extra person did not get the line: ' + await who());
}, { timeout: 60000 });

test('voice-forge: a conversation between A and B is read with two different voices', 'voice-forge.html', async page => {
  await page.waitForSelector('#speakBtn:not([disabled])'); await page.evaluate(TALK_HZ);
  await page.selectOption('#voice', 'en_US-hfc_female-medium'); await page.selectOption('#voice2', 'en_US-hfc_male-medium');
  await page.fill('#script', 'A: Good morning, how are you?\nB: Very well, thank you, my friend.'); await page.click('#speakBtn'); await page.waitForSelector('#resultPanel:not(.hidden)');
  const hz = await page.evaluate(async () => { const b = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await (await fetch(document.getElementById('player').src)).arrayBuffer()), d = b.getChannelData(0); return [hzOf(d, 22050, .3, 1.3), hzOf(d, 22050, b.duration - 1.3, b.duration - .3)]; });
  expect(Math.abs(hz[0] - 220) < 12 && Math.abs(hz[1] - 110) < 12, 'both people have the same voice: ' + hz);
}, { setup: fakePiper });

test('recipe-forge: a recipe cuts out, resizes and price-tags a batch into a ZIP, and travels as a link without the price list', 'recipe-forge.html', async (page, ctx) => {
  await page.waitForFunction(() => RecipeForge.recipe.length === 3);
  const file = (name, w, h, bg) => page.evaluate(([name, w, h, bg]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#1c4ed8'; g.fillRect(w * .3, h * .3, w * .4, h * .4); g.fillStyle = bg; g.fillRect(w * .45, h * .45, w * .1, h * .1); return c.toDataURL('image/png').split(',')[1]; }, [name, w, h, bg]).then(b => ({ name, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));
  await page.evaluate(() => RecipeForge.use({ steps: [{ k: 'plain', o: { soft: 0 } }, { k: 'trim', o: { pad: 10 } }, { k: 'bg', o: { color: '#ffcc00' } }, { k: 'size', o: { w: 500, h: 400, how: 'fit', color: '#00ff00' } }, { k: 'tag', o: { list: 'red mug.png, £14\nblue-mug.png, £12' } }], out: { fmt: 'image/png', names: 'shop-{n3}-{name}' } }));
  await page.setInputFiles('#files', [await file('blue-mug.png', 900, 600, '#eeeeee'), await file('no-price.png', 300, 700, '#dddddd')]);
  await page.waitForFunction(() => RecipeForge.files.length === 2);
  const zip = await downloadOf(page, () => page.click('#run'));
  const r = await page.evaluate(async b64 => { const z = await JSZip.loadAsync(b64, { base64: true }), out = {}; for (const n of Object.keys(z.files)) { const b = await createImageBitmap(await z.files[n].async('blob')), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const at = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3).join(); let red = 0; const d = g.getImageData(0, 0, 500, 400).data; for (let i = 0; i < d.length; i += 4) if (d[i] === 192 && d[i + 1] === 57 && d[i + 2] === 43) red++; out[n] = { size: [b.width, b.height], edge: at(2, 200), bg: at(250, 5), hole: at(250, 200), body: at(250, 90), red }; } return out; }, zip.buf.toString('base64'));
  const a = r['shop-001-blue-mug.png'], b = r['shop-002-no-price.png'];
  expect(zip.name === 'pictures.zip' && a && b && a.size.join() === '500,400', 'wrong files: ' + JSON.stringify(r));
  expect(a.edge === '255,204,0' && a.bg === '0,255,0' && a.body === '28,78,216' && a.hole === '238,238,238', 'the cut-out is wrong: ' + JSON.stringify(a));
  expect(b.edge === '0,255,0' && a.red > 300 && b.red === 0, 'the edges or price tags are wrong: ' + JSON.stringify(r));
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await page.click('#linkR'); await page.waitForFunction(() => /Link copied/.test(document.getElementById('status').textContent));
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(!Buffer.from(link.split('#r=')[1], 'base64url').toString().includes('£14'), 'the price list is in the link');
  await page.evaluate(() => localStorage.clear()); await page.goto('about:blank'); await page.goto(link); await page.waitForFunction(() => window.RecipeForge && RecipeForge.recipe.length === 5);
});

test('recipe-forge: a picture is made small enough for a size limit', 'recipe-forge.html', async (page) => {
  await page.waitForFunction(() => RecipeForge.recipe.length === 3);
  await page.click('#presets button:has-text("Small for email")'); await page.selectOption('#maxKb', '100');
  const noise = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 1200; const g = c.getContext('2d'), d = g.createImageData(1200, 1200); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255; g.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', .9).split(',')[1]; });
  await page.setInputFiles('#files', { name: 'noise.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(noise, 'base64') }); await page.waitForFunction(() => RecipeForge.files.length === 1);
  const out = await downloadOf(page, () => page.click('#run'));
  expect(out.name === 'noise.jpg' && out.buf.length <= 100 * 1024 && out.buf.length > 5000 && out.buf[0] === 0xff, 'wrong size: ' + out.name + ' ' + out.buf.length);
});

test('recipe-forge: a logo lands in the chosen corner of every picture and never travels in a link', 'recipe-forge.html', async (page, ctx) => {
  await page.waitForFunction(() => RecipeForge.recipe.length === 3); await page.click('#presets button:has-text("My logo")');
  const flat = (w, h, col) => page.evaluate(([w, h, col]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, h); return c.toDataURL().split(',')[1]; }, [w, h, col]).then(b => ({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));
  await page.setInputFiles('[data-pic=img]', await flat(200, 100, '#ff0000')); await page.waitForSelector('#steps img');
  await page.fill('[data-k=op]', '100'); await page.selectOption('[data-k=pos]', 'tl'); await page.selectOption('#fmt', 'image/png');
  await page.setInputFiles('#files', await flat(1000, 800, '#ffffff')); await page.waitForFunction(() => RecipeForge.files.length === 1);
  const out = await downloadOf(page, () => page.click('#run'));
  const box = await page.evaluate(async b64 => { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))])), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data; let x0 = 9999, y0 = 9999, x1 = 0, y1 = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] < 100) { const x = i / 4 % b.width, y = Math.floor(i / 4 / b.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; }, out.buf.toString('base64'));
  expect(box.every((v, i) => Math.abs(v - [28, 28, 220, 110][i]) <= 1), 'the logo is in the wrong place: ' + box);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await page.click('#linkR'); await page.waitForFunction(() => /Link copied/.test(document.getElementById('status').textContent));
  expect(!/data:image/.test(Buffer.from((await page.evaluate(() => navigator.clipboard.readText())).split('#r=')[1], 'base64url').toString()), 'the logo is in the link');
  await page.reload(); await page.waitForSelector('#steps img');
});

test('pocketbook-forge: a bedtime story fills the 8 pages, and the name of the child never reaches the AI', 'pocketbook-forge.html', async (page) => {
  await page.evaluate(() => PocketBook.ready); await page.evaluate(() => { document.getElementById('storyBox').open = true; });
  await page.fill('#idea', 'Noor and a shy dragon in the northern Noorland'); await page.fill('#kid', 'Noor'); await page.click('#write');
  await page.waitForFunction(() => /story is ready/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  const sent = storySent.join('\n'), t = await page.evaluate(() => PocketBook.pages.map(p => p.text));
  expect(sent.includes('[NAME] and a shy dragon in the northern Noorland') && !/\bNoor\b/.test(sent), 'the name was sent, or a word was cut: ' + sent.slice(-200));
  expect(t.join('|') === 'Noor’s Dragon|Noor met a dragon 1.|Noor met a dragon 2.|Noor met a dragon 3.|Noor met a dragon 4.|Noor met a dragon 5.|Noor met a dragon 6.|Good night, Noor.', 'wrong pages: ' + t.join('|'));
  expect(/Idea for the picture: a dragon/.test(await page.textContent('#hint')), 'the picture idea is missing');
  const out = await downloadOf(page, () => page.click('#pdf')); expect(out.buf.toString('latin1').startsWith('%PDF'), 'not a PDF');
}, { setup: ctx => fakeAi(ctx, body => { storySent.push(JSON.stringify(body)); return '```json\n' + JSON.stringify({ title: '[NAME]’s Dragon', cover_picture: 'a dragon', pages: [1, 2, 3, 4, 5, 6].map(n => ({ text: '[NAME] met a dragon ' + n + '.', picture: 'a cave' })), end: 'Good night, [NAME].' }) + '\n```'; }) });

test('pocketbook-forge: photos and words land on the right part of the sheet, the PDF has the book and the folding page, and the book is kept', 'pocketbook-forge.html', async (page) => {
  await page.evaluate(() => PocketBook.ready);
  await page.evaluate(() => { PocketBook.pages.forEach((p, i) => { p.text = ''; p.bg = '#' + (i + 1).toString(16).repeat(1).padStart(2, '0') + '4080'; }); });
  await page.selectOption('#paper', 'a4');
  // The marker line at the top of each page shows which way up it is.
  const map = await page.evaluate(() => { PocketBook.pages.forEach(p => p.ink = [{ c: '#ff0000', w: .1, p: [.1, .05, .9, .05] }]); const c = PocketBook.sheet(4), g = c.getContext('2d'), w = c.width / 4, h = c.height / 2, out = []; for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const d = g.getImageData(Math.round((k + .5) * w), Math.round((r + .5) * h), 1, 1).data, up = g.getImageData(Math.round((k + .5) * w), Math.round((r + .05) * h), 1, 1).data; out.push(d[0] + (up[0] > 200 ? 'up' : 'down')); } return out.join(' '); });
  expect(map === '7down 6down 5down 4down 8up 1up 2up 3up', 'the pages are in the wrong places: ' + map);
  await page.setInputFiles('#photos', [path.join(FIX, 'small-photo.png'), path.join(FIX, 'gps-photo.jpg')]);
  await page.waitForFunction(() => PocketBook.pages.filter(p => p.img).length === 2);
  await page.fill('#text', 'Vår sommar 夏天');
  const out = await downloadOf(page, () => page.click('#pdf'));
  const s = out.buf.toString('latin1');
  expect(out.name === 'var-sommar.pdf' && s.startsWith('%PDF') && (s.match(/\/Type \/Page\b/g) || []).length === 2 && /MediaBox \[0 0 841\.8\d* 595\.2\d*\]/.test(s), 'wrong PDF: ' + out.name + ' ' + (s.match(/MediaBox[^\]]*/) || [''])[0]);
  await page.waitForTimeout(600); await page.reload(); await page.evaluate(() => PocketBook.ready);
  expect(await page.evaluate(() => PocketBook.pages[0].text === 'Vår sommar 夏天' && PocketBook.pages.filter(p => p.img).length === 2 && PocketBook.pages[3].ink.length === 1), 'the book was not kept');
});

test('airband-forge: hands from the camera hit drums, pluck strings and steer the siren, and a performance is recorded', 'airband-forge.html', async (page) => {
  await page.click('#touch');
  // A made-up hand whose pointing finger is at (x, y) on the 1280 × 720 stage; the camera picture is mirrored.
  await page.evaluate(() => { window.hand = (x, y) => Array.from({ length: 21 }, () => ({ x: 1 - x / 1280, y: y / 720 })); let t = performance.now(); window.at = (...tips) => AirBand.feed(tips.map(([x, y]) => hand(x, y)), 1280, 720, t += 33); });
  const drums = await page.evaluate(() => {
    const [snare, kick] = ['snare', 'kick'].map(id => AirBand.pads.find(p => p.id === id));
    at([snare.x, 250], [kick.x, 250]); at([snare.x, 320], [kick.x, 300]); at([snare.x, 430], [kick.x, 340]); at([snare.x, 450], [kick.x, 330]);  // only the first hand hits
    at([snare.x, 300], [kick.x, 300]);                                     // going up again makes no sound
    at([snare.x, 300], [kick.x, 700]);                                     // a very fast hand still hits the kick on its way
    return AirBand.log.map(l => l.id).join();
  });
  expect(drums === 'snare,kick', 'wrong drums: ' + drums);
  const harp = await page.evaluate(() => { AirBand.setInst('harp'); at(); const n = AirBand.log.length; at([100, 300]); at([150, 300]); at([300, 300]); at([300, 320]); return AirBand.log.slice(n).map(l => l.id).join(); });
  expect(harp === '0,1,2', 'wrong strings: ' + harp);
  const siren = await page.evaluate(() => { AirBand.setInst('siren'); const out = []; at([700, 300], [200, 100]); at([700, 300], [200, 100]); out.push({ ...AirBand.siren }); at([1100, 300], [200, 650]); out.push({ ...AirBand.siren }); at(); out.push({ ...AirBand.siren }); return out; });
  expect(siren[1].f > siren[0].f * 1.5 && siren[0].v > .8 && siren[1].v < .2 && siren[2].v === 0, 'the siren is wrong: ' + JSON.stringify(siren));
  await page.click('[data-i=chimes]'); await page.click('#beat'); await page.click('#recB');
  await page.locator('#cv').scrollIntoViewIfNeeded(); const b = await page.locator('#cv').boundingBox(); await page.mouse.click(b.x + b.width * 110 / 1280, b.y + b.height * 240 / 720); await page.keyboard.press('d');
  expect(await page.evaluate(() => AirBand.log.slice(-2).map(l => l.id).join()) === '0,2', 'the mouse or the keys did not play');
  await page.waitForTimeout(1500); await page.click('#recB'); await page.waitForSelector('#result:not([hidden])');
  const out = await downloadOf(page, () => page.click('#dl'));
  const s = out.buf.toString('latin1');
  expect(/^air-band\.(mp4|webm)$/.test(out.name) && out.buf.length > 20000 && (/mp4/.test(out.name) ? s.includes('mp4a') || s.includes('Opus') : /A_OPUS/.test(s)), 'the recording has no picture or sound: ' + out.name + ' ' + out.buf.length);
});

test('airband-forge: in the song game a hit on time scores, a hit on the wrong bell or at the wrong time does not, and the record is kept', 'airband-forge.html', async (page) => {
  await page.click('#touch'); await page.selectOption('#song', 'ode'); await page.selectOption('#lvl', '1.3'); await page.click('#game');
  const g0 = await page.evaluate(() => ({ n: AirBand.game.notes.length, pads: AirBand.pads.map(p => p.midi).join(), seq: AirBand.game.notes.slice(0, 5).map(n => AirBand.pads[n.pad].midi).join() }));
  expect(g0.n === 30 && g0.pads === '72,74,76,77,79' && g0.seq === '76,76,77,79,79', 'the melody is wrong: ' + JSON.stringify(g0));
  const r = await page.evaluate(async () => {
    const key = i => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'asdfghjk'[i], bubbles: true })), G = AirBand.game, wait = t => new Promise(ok => { const f = () => AirBand.now >= t ? ok() : setTimeout(f, 4); f(); }), out = {};
    key(G.notes[0].pad); out.early = G.score;
    await wait(G.notes[0].t); key((G.notes[0].pad + 1) % 5); out.wrong = G.score; key(G.notes[0].pad); out.first = G.score; key(G.notes[0].pad);
    for (let i = 1; i < 10; i++) { await wait(G.notes[i].t); key(G.notes[i].pad); }
    out.run = G.run; out.score = G.score; await wait(G.notes[12].t + .4); out.after = G.run; return out;
  });
  expect(r.early === 0 && r.wrong === 0 && r.first >= 70 && r.run === 10 && r.score > 900 && r.after === 0, 'wrong points: ' + JSON.stringify(r));
  await page.waitForFunction(() => !AirBand.game, null, { timeout: 30000 });
  expect(/points: 10 of 30 notes, 10 in a row/.test(await page.textContent('#status')) && await page.evaluate(() => +localStorage.getItem('miga-airband-ode')) === r.score, 'the end is wrong: ' + await page.textContent('#status'));
  // Every song must fit on the keys and the stage.
  const bad = await page.evaluate(() => { const bad = []; for (const id in AirBand.songs) { document.getElementById('song').value = id; AirBand.startGame(); const P = AirBand.pads, G = AirBand.game; if (P.length > 8 || G.notes.some(n => !P[n.pad]) || P.some((p, i) => p.x - p.r < 0 || p.x + p.r > 1280 || P.some((q, j) => j > i && Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r))) bad.push(id); const S = G.S; if (S.notes && (S.notes.reduce((n, x) => n + x[1], 0) - S.lead) % S.bar) bad.push(id + ' has a broken bar'); AirBand.startGame(); } return bad; });
  expect(!bad.length, 'broken songs: ' + bad);
}, { timeout: 90000 });

test('airband-forge: the hand finder loads and looks at the camera', 'airband-forge.html', async (page) => {
  await page.click('#cam'); await page.waitForFunction(() => AirBand.marker, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  expect(/Hold up your hands/.test(await page.textContent('#status')), await page.textContent('#status'));
}, { timeout: 90000 });

test('paint-forge: painted cells become a cross-stitch chart, and a photo becomes a knitting chart with the right shape and written rows', 'paint-forge.html', async (page) => {
  await page.check('#pixMode');
  const make = async () => { let r; const pdf = await downloadOf(page, async () => { r = await page.evaluate(() => PaintStitch.chart()); }); return { r, pdf, text: await page.evaluate(async b64 => { if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; const d = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)), isEvalSupported: false }).promise, out = []; for (let i = 1; i <= d.numPages; i++) out.push((await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' ')); return out; }, pdf.buf.toString('base64')) }; };
  // 28 × 14 cells: a red rectangle with a black left column
  await page.evaluate(() => { PaintSymmetry.set({ pixel: true, cell: 20 }); const c = document.getElementById('viewCanvas'); return c && 0; });
  const art = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 28; c.height = 14; const g = c.getContext('2d'); g.fillStyle = '#c72b3b'; g.fillRect(0, 0, 28, 14); g.fillStyle = '#101010'; g.fillRect(0, 0, 1, 14); return c.toDataURL().split(',')[1]; });
  await page.evaluate(() => { document.getElementById('stitchBox').open = true; }); await page.fill('#stWidth', '28');
  await page.setInputFiles('#stPhoto', { name: 'art.png', mimeType: 'image/png', buffer: Buffer.from(art, 'base64') }); await page.waitForFunction(() => /28 × 14/.test(document.getElementById('stNote').textContent));
  const a = await make();
  expect(a.pdf.name === 'cross-stitch-chart.pdf' && a.r.w === 28 && a.r.h === 14 && a.r.total === 392 && a.r.colours.join() === 'Bright red,Black' && Math.abs(a.r.cm[0] - 5.08) < .01, 'wrong chart: ' + JSON.stringify(a.r));
  expect(/DMC 666\s+Bright red\s+-\s+378 stitches, 1 skein/.test(a.text[0]) && /DMC 310/.test(a.text[0]) && a.text[1].split(' ').filter(x => x === 'X').length === 378, 'the thread list or symbols are wrong: ' + a.text[0].slice(0, 500));
  // Knitting: 22 stitches and 30 rows in 10 cm, so a square photo needs more rows than stitches.
  await page.selectOption('#stKind', 'knit'); await page.fill('#stWidth', '44'); await page.selectOption('#stLimit', '4');
  const sq = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 440; const g = c.getContext('2d'); g.fillStyle = '#1b2853'; g.fillRect(0, 0, 440, 440); g.fillStyle = '#ffd600'; g.fillRect(0, 220, 110, 220); g.fillStyle = '#fff'; g.fillRect(0, 0, 440, 110); return c.toDataURL().split(',')[1]; });
  await page.setInputFiles('#stPhoto', { name: 'sq.png', mimeType: 'image/png', buffer: Buffer.from(sq, 'base64') }); await page.waitForFunction(() => /44 × 60/.test(document.getElementById('stNote').textContent));
  const k = await make();
  expect(k.r.w === 44 && k.r.h === 60 && Math.abs(k.r.cm[0] - 20) < .01 && Math.abs(k.r.cm[1] - 20) < .01, 'the knitting would not be square: ' + JSON.stringify(k.r));
  const words = k.text.join(' ');
  expect(/Row 1 \(right side\): 33 navy, 11 yellow/.test(words) && /Row 2 \(wrong side\): 11 yellow, 33 navy/.test(words) && /Row 60 \(wrong side\): 44 white/.test(words), 'the written rows are wrong: ' + words.slice(-600));
});

test('paint-forge: stitches ticked on screen by tap, by row and by dragging are counted per colour and kept', 'paint-forge.html', async (page) => {
  await page.check('#pixMode'); await page.evaluate(() => { document.getElementById('stitchBox').open = true; });
  const art = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 20; c.height = 10; const g = c.getContext('2d'); g.fillStyle = '#c72b3b'; g.fillRect(0, 0, 20, 10); g.fillStyle = '#101010'; g.fillRect(0, 0, 5, 10); return c.toDataURL().split(',')[1]; });
  await page.fill('#stWidth', '20'); await page.setInputFiles('#stPhoto', { name: 'art.png', mimeType: 'image/png', buffer: Buffer.from(art, 'base64') }); await page.waitForFunction(() => /20 × 10/.test(document.getElementById('stNote').textContent));
  await page.click('#stTick'); const b = await page.locator('#ssCv').boundingBox(), k = (b.width - 40) / 20, at = (x, y) => [b.x + (x < 0 ? 15 : 38 + (x + .5) * k), b.y + (y + .5) * k], left = () => page.locator('#ssCols span').allTextContents().then(l => l.join()), count = () => page.textContent('#ssCount');
  await page.mouse.click(...at(0, 0)); expect(/^1 \/ 200/.test(await count()) && await left() === ' 150, 49', 'a tap: ' + await count() + await left());
  await page.mouse.click(...at(0, 0)); expect(/^0 \//.test(await count()), 'a second tap should remove the tick');
  await page.mouse.click(...at(-1, 2)); expect(/^20 \/ 200 \(10%\)/.test(await count()) && await left() === ' 135, 45', 'a row: ' + await count() + await left());
  await page.click('#ssDrag'); await page.mouse.move(...at(0, 5)); await page.mouse.down(); await page.mouse.move(...at(9, 5), { steps: 3 }); await page.mouse.up(); expect(/^30 \//.test(await count()), 'dragging: ' + await count());
  // With one colour chosen, only that colour is ticked.
  await page.click('#ssCols button >> nth=1'); await page.mouse.click(...at(-1, 7)); expect(/^35 \//.test(await count()), 'one colour: ' + await count());
  await page.click('#ssClose'); await page.click('#stTick'); expect(/^35 \//.test(await count()), 'the ticks were not kept');
  page.once('dialog', d => d.accept()); await page.click('#ssClear'); expect(/^0 \//.test(await count()), 'start over does not work');
});

test('share: files and text shared from the phone arrive through the service worker and open in the chosen tool', 'share.html', async (page, ctx, base) => {
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); });
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')).share_target;
  // What Android does: a form post with the names from the manifest.
  const share = (files, text) => page.evaluate(([m, files, text]) => { const f = document.createElement('form'); f.action = m.action; f.method = m.method; f.enctype = m.enctype; const add = (n, type) => { const i = document.createElement('input'); i.type = type; i.name = n; f.appendChild(i); return i; }; add(m.params.title, 'hidden').value = ''; add(m.params.text, 'hidden').value = text; const i = add(m.params.files[0].name, 'file'); i.multiple = true; const dt = new DataTransfer(); files.forEach(([n, t, b]) => dt.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: t }))); i.files = dt.files; document.body.appendChild(f); f.submit(); }, [m, files, text]);
  const png = fs.readFileSync(path.join(FIX, 'small-photo.png')).toString('base64'), pdf = fs.readFileSync(path.join(FIX, 'three-pages.pdf')).toString('base64');
  await share([['a.png', 'image/png', png], ['b.png', 'image/png', png]], ''); await page.waitForSelector('#got img >> nth=1');
  await page.click('#go button:has-text("Recipe Forge")'); await page.waitForFunction(() => window.RecipeForge && RecipeForge.files.map(f => f.name).join() === 'a.png,b.png');
  expect(!/handoff/.test(page.url()), 'the address still asks for the files');
  await page.goto(base + '/share.html'); await share([['c.png', 'image/png', png]], ''); await page.waitForSelector('#got img');
  expect(/same steps/.test((await page.locator('#go button').allTextContents())[0]), 'the tool used last time is not first');
  await page.goto(base + '/share.html'); await share([['doc.pdf', 'application/pdf', pdf]], ''); await page.waitForSelector('#got figure');
  expect(!(await page.locator('#go button').allTextContents()).some(t => /Image Studio/.test(t)), 'a PDF is offered to a picture tool');
  await page.click('#go button:has-text("PDF Compress")'); await page.waitForFunction(() => document.body && /doc\.pdf/.test(document.body.innerText));
  await page.goto(base + '/share.html'); await share([], 'https://example.com/a?b=1'); await page.waitForSelector('#txt:not([hidden])');
  await page.click('#go button:has-text("QR Forge")'); await page.waitForFunction(() => (document.getElementById('qrText') || {}).value === 'https://example.com/a?b=1');
  // Every tool offered must really have that file input.
  for (const [, tool, input] of fs.readFileSync(path.join(ROOT, 'share.html'), 'utf8').matchAll(/^ \['([a-z-]+)','(\w+)'/gm)) expect(new RegExp('id="?' + input + '["\\s>]').test(fs.readFileSync(path.join(ROOT, tool + '.html'), 'utf8')), tool + ' has no file input #' + input);
}, { timeout: 90000 });

test('cad-forge: an upper floor with stairs you can walk up, in the drawings, the material list and the project file', 'cad-forge.html', async (page) => {
  await page.click('#floor1'); expect(await page.isVisible('#floor0'), 'there is no button for the ground floor');
  const spot = (x, y) => page.evaluate(([a, b]) => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); const k = s.getScreenCTM(); return { x: a * k.a + k.e, y: b * k.d + k.f }; }, [x, y]);
  // the stairs wait to be placed; close to the wall there is no room to step off
  let p = await spot(3900, 2300); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); expect(/no room to step off|in the way|overlaps/.test(await page.textContent('#props')), 'stairs against the wall should be marked');
  await page.click('#undoBtn'); await page.evaluate(() => { document.querySelector('[data-piece=stairs]').click(); }); p = await spot(3900, 3900); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y);
  expect(/^Stairs/.test(await page.textContent('#hud')), 'the stairs were not placed: ' + await page.textContent('#hud'));
  // an inner wall upstairs makes two rooms there
  await page.click('#floor1'); await page.selectOption('#newWallKind', 'int'); await page.click('[data-tool=wall]');
  for (const q of [[6000, 0], [6000, 8000]]) { p = await spot(...q); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); } await page.keyboard.press('Escape');
  const stats = await page.innerText('#stats'); expect(/204\.2 m²/.test(stats) && /\b6\b/.test(stats) && /8\.10 m/.test(stats), 'the building is ' + stats.replace(/\s+/g, ' '));
  await page.click('[data-tab=materials]'); const list = await page.innerText('#bomTable'); expect(/Floor joists/.test(list) && /Stairs with 16 steps.*188 mm up and 250 mm deep/.test(list) && /upper floor/.test(list), 'the material list has no upper floor, or other stairs: ' + (/Stairs with.*/.exec(list) || ['none'])[0]);
  await page.click('[data-tab=drawings]'); const sheet = await page.textContent('#sheet'); expect(/GROUND FLOOR PLAN/.test(sheet) && /UPPER FLOOR PLAN/.test(sheet) && /\+3\.000 upper floor/.test(sheet), 'the drawing sheet has no upper floor');
  await page.click('[data-tab=model]'); const dxf = (await downloadOf(page, () => page.click('#dxfBtn'))).buf.toString('latin1'); expect(/UPPER-WALLS-OUTER/.test(dxf) && /UPPER-STAIRS/.test(dxf), 'the DXF has no upper floor');
  // up the stairs and down again
  await page.click('#floor0'); await page.click('#walkBtn'); await page.waitForSelector('#walkPad:not([hidden])');
  await page.evaluate(() => { const w = CadExtras.walker; w.x = 3900; w.y = 6200; w.a = -Math.PI / 2; document.querySelector('#view3d').focus(); }); await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => CadExtras.walker.y < 1700, null, { timeout: 20000 }).catch(() => {}); await page.keyboard.up('ArrowUp');
  expect(await page.textContent('#planLabel') === 'Upper floor' && await page.evaluate(() => CadExtras.walker.y) < 1750, 'the stairs do not lead up');
  await page.evaluate(() => { CadExtras.walker.a = Math.PI / 2; }); await page.keyboard.down('ArrowUp'); await page.waitForFunction(() => CadExtras.walker.y > 6000, null, { timeout: 20000 }).catch(() => {}); await page.keyboard.up('ArrowUp');
  expect(await page.textContent('#planLabel') === 'Ground floor', 'the stairs do not lead down'); await page.click('#walkBtn');
  // the file, a reload, and taking the floor away
  const file = JSON.parse((await downloadOf(page, () => page.click('#saveJsonBtn'))).buf.toString()); expect(file.other && file.other.walls.length === 5, 'the project file has no upper floor');
  await page.waitForTimeout(500); await page.reload(); expect(await page.isVisible('#floor0'), 'the upper floor is gone after a reload');
  page.once('dialog', d => d.accept()); await page.click('#floorDel'); expect(await page.isHidden('#floor0') && /102\.1 m²/.test(await page.innerText('#stats')), 'the upper floor stays'); await page.click('#undoBtn'); expect(await page.isVisible('#floor0'), 'Undo does not bring it back');
}, { timeout: 150000 });

test('invoice-forge: the photo of a receipt fills in the amount, tax, date and shop', 'invoice-forge.html', async (page) => {
  await page.click('#costBox summary');
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, 900, 1200); g.fillStyle = '#222'; g.font = 'bold 50px Arial'; g.fillText('CITY HARDWARE', 230, 110); g.font = '38px Arial';
    [['2026-12-03 14:22', ''], ['Screws', '89.00'], ['Timber', '156.00'], ['', ''], ['TOTAL', '245.00'], ['VAT 25%', '49.00'], ['Cash', '300.00'], ['Change', '55.00']].forEach((r, i) => { g.fillText(r[0], 90, 220 + i * 90); g.fillText(r[1], 650, 220 + i * 90); }); return c.toDataURL().split(',')[1]; });
  expect(await page.isHidden('#costReadRow'), 'the button should wait for a photo'); await page.setInputFiles('#costPhoto', { name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await page.click('#costRead');
  await page.waitForFunction(() => /Filled in|No amount|could not/.test(document.querySelector('#costReadSay').textContent), null, { timeout: 90000 });
  const got = await page.evaluate(() => ['costAmount', 'costTax', 'costDate', 'costWhat'].map(id => document.getElementById(id).value).join('|')); expect(got === '245.00|49.00|2026-12-03|CITY HARDWARE', 'the receipt was read as ' + got);
  // other receipts, as text
  const r = await page.evaluate(() => [['Kvitto\nICA Nära\nDelsumma 112,00\nSumma 112\nMoms 12% 12,00\nKontant 200,00\nVäxel 88,00\n2026-11-30'], ['BYGG AB\n2026-12-03\nTotalt SEK 245,00\nMoms% Moms Netto Brutto\n25,00 49,00 196,00 245,00'], ['DEPOT\n12/05/2026\nSUBTOTAL 19.97\nSALES TAX 1.65\nTOTAL $21.62\nCASH 40.00', true], ['REWE Markt\nSumme EUR 1.234,56\nA 19% MwSt 197,11\n03.10.2026'], ['no numbers here']].map(a => { const x = ReceiptRead.parse(a[0], { today: '2026-12-29', monthFirst: a[1] }); return [x.total, x.tax, x.date].join(); }).join(' | '));
  expect(r === '112,12,2026-11-30 | 245,49,2026-12-03 | 21.62,1.65,2026-12-05 | 1234.56,197.11,2026-10-03 | 0,0,', 'read as ' + r);
}, { timeout: 150000 });

test('website-builder: a sheet of QR codes for the tables opens the published price page', 'website-builder.html', async (page) => {
  await page.click('#priceListBtn'); await page.fill('#priceText', 'Coffee 30 kr\nTea 25 kr'); await page.click('#priceMake'); await page.click('#tableQrBtn'); await page.click('#tableQrMake');
  expect(/web address/.test(await page.textContent('#tableQrSay')), 'an empty address should be refused'); await page.fill('#tableQrUrl', 'cafe.example.com/prices.html'); await page.fill('#tableQrCount', '10');
  const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#tableQrMake')]); await win.waitForSelector('.card >> nth=9');
  const cards = await win.evaluate(() => ({ n: document.querySelectorAll('.card').length, last: document.querySelector('.card:last-child b').textContent, img: document.querySelector('.card img').src })); expect(cards.n === 10 && cards.last === 'Table 10', 'the sheet holds ' + cards.n + ' cards, the last is ' + cards.last);
  const read = await page.evaluate(async src => { if (!window.jsQR) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); return r && r.data; }, cards.img);
  expect(read === 'https://cafe.example.com/prices.html', 'the code opens ' + read);
});

test('coloring-forge: a class wall, where two children colour their pieces of one picture', 'coloring-forge.html', async (page, ctx) => {
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 1130; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1130); g.lineWidth = 8; g.strokeRect(60, 60, 680, 1010); window.wallDone = null; ColoringWall.host({ cv: c, label: 'Frame' }, { done: x => { window.wallDone = x; } }); });
  await page.selectOption('dialog.cw select', '4'); await page.click('.cw [data-a=start]'); await page.waitForFunction(() => /^[A-Z2-9]{8}$/.test(document.querySelector('.cw-code').textContent)); const code = await page.textContent('.cw-code');
  const child = async (name, color) => {
    const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c); const p = await c.newPage(); await p.goto(page.url().split('?')[0] + '?wall=' + code); await p.fill('[data-f=name]', name); await p.click('[data-k=join]'); await p.waitForSelector('dialog.cp[open]', { timeout: 40000 });
    await p.click('.cp-c[data-c="' + color + '"]'); const r = await p.locator('.cp-stage').boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); return { c, p };
  };
  const a = await child('Ada', '#1e88e5'), b = await child('Bo', '#e53935');
  await page.waitForFunction(() => [...document.querySelectorAll('.cw-grid span')].map(s => s.textContent).join() === 'Ada,Bo', null, { timeout: 15000 });
  const seen = () => page.evaluate(() => { const c = document.querySelector('.cw-pic canvas'), g = c.getContext('2d'), at = (x, y) => [...g.getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3).join(); return [at(.25, .25), at(.75, .25), at(.25, .75), at(.01, .01)]; });
  await page.waitForFunction(() => { const c = document.querySelector('.cw-pic canvas'), g = c.getContext('2d'), at = x => g.getImageData(c.width * x, c.height * .25, 1, 1).data[1]; return at(.25) < 200 && at(.75) < 200; }, null, { timeout: 15000 }).catch(() => {});
  const s = await seen(); expect(s[0] === '30,136,229' && s[1] === '229,57,53' && s[2] === '255,255,255' && s[3] === '255,255,255', 'the wall shows ' + s.join(' / '));
  // finished: the piece gets its tick, and the child can take another
  await a.p.click('.cp [data-act=done]'); await a.p.click('[data-k=more]', { timeout: 10000 }); await a.p.waitForSelector('dialog.cp[open]'); expect(/✓ Ada/.test(await page.textContent('.cw-grid')) && /1 of 4/.test(await page.textContent('.cw-say')), 'the finished piece has no tick');
  page.once('dialog', d => d.accept()); await page.click('.cw [data-a=done]'); expect(await page.evaluate(() => window.wallDone && window.wallDone.width) === 800, 'no finished picture'); const kids = await page.evaluate(() => JSON.stringify(window.wallDone.kids)); expect(kids === '[{"name":"Ada","parts":[[0,0,0.5,0.5]]},{"name":"Bo","parts":[[0.5,0,0.5,0.5]]}]', 'who coloured what: ' + kids);
  await b.p.waitForFunction(() => /big picture is finished/.test(document.body.innerText), null, { timeout: 10000 }); await a.c.close(); await b.c.close();
}, { setup: fakeLink, timeout: 180000 });

test('media-convert: joined clips with a soft fade and music that repeats under them', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', [path.join(FIX, 'clip.mp4'), path.join(FIX, 'clip.webm')]); await page.selectOption('#ffWidth', '640'); expect(await page.isHidden('#ffFade'), 'the fade belongs to joining'); await page.check('#ffJoin');
  // one second of a 440 Hz tone, shorter than the film
  const n = 22050, wav = Buffer.alloc(44 + n * 2); wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(n, 24); wav.writeUInt32LE(n * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / n * 440 * 6.28318) * 12000), 44 + i * 2);
  await page.selectOption('#ffFade', '1'); await page.setInputFiles('#ffMusic', { name: 'tone.wav', mimeType: 'audio/wav', buffer: wav }); await page.selectOption('#ffMusicVol', 'only');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  const r = await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
    const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }), light = async t => { v.currentTime = t; await new Promise(ok => { v.onseeked = ok; }); g.drawImage(v, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / 3072; };
    const a = (await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes.buffer.slice(0))), x = a.getChannelData(0), loud = t => { let s = 0; const i = Math.floor(t * 22050); for (let k = 0; k < 2000; k++) s += Math.abs(x[i + k] || 0); return s / 2000; };
    return { len: v.duration, start: await light(0), later: await light(.9), one: loud(.5), two: loud(1.6) };
  }, out.buf.toString('base64'));
  expect(r.start < r.later * .5, 'the film does not fade in: ' + JSON.stringify(r)); expect(r.one > .05 && (r.len < 4 || r.two > .05), 'the music is not there or does not repeat: ' + JSON.stringify(r));
}, { timeout: 300000 });

test('cad-forge: stairs with a turn, stairs that turn back and spiral stairs lead up and down, both ways round', 'cad-forge.html', async (page) => {
  const wall = (id, a) => ({ id, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' }), box = k => [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => wall(k + i, a));
  for (const [type, rot, flip, w, d, name] of [['stairsL', 0, 0, 2300, 2700, 'Stairs with a turn'], ['stairsU', 90, 1, 1900, 2900, 'Stairs that turn back'], ['spiral', 0, 1, 1900, 1900, 'Spiral stairs']]) {
    await page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', walls: box('a'), openings: [], rooms: [], furniture: [{ id: 's1', type, x: 4000, y: 3500, rot, flip, w, d, h: 2700 }], other: { walls: box('b'), openings: [], rooms: [], furniture: [] }, level: 0 })) });
    await page.waitForTimeout(300); await page.click('[data-tab=materials]'); const list = await page.textContent('#bomTable'); expect(list.includes(name + ': Stairs with'), 'the material list does not say ' + name); await page.click('[data-tab=model]');
    await page.click('#walkBtn'); await page.waitForSelector('#walkPad:not([hidden])');
    const r = await page.evaluate(f => {
      const W = CadExtras.walker, o = CadFurniture.stairs(f, true), mid = e => [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2], l = o.line, end = [mid(o.land)[0] + o.out[0] * 500, mid(o.land)[1] + o.out[1] * 500], a = l[1][0] - l[0][0], b = l[1][1] - l[0][1], q = Math.hypot(a, b), start = f.type === 'spiral' ? end : [l[0][0] - a / q * 500, l[0][1] - b / q * 500], floor = () => document.querySelector('#planLabel').textContent;
      const go = pts => { let n = 0; for (const t of pts) while (Math.hypot(t[0] - W.x, t[1] - W.y) > 40) { W.a = Math.atan2(t[1] - W.y, t[0] - W.x); CadExtras.step(.02); if (n++ > 1500) return false; } return true; };
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); W.x = start[0]; W.y = start[1]; const out = [go([...l, end]), floor(), go([...l.slice().reverse(), start]), floor()]; W.x = l[0][0]; W.y = l[0][1]; document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' })); return out.join();
    }, { type, rot, flip, w, d, x: 4000, y: 3500, h: 2700 });
    expect(r === 'true,Upper floor,true,Ground floor', name + ': ' + r); await page.click('#walkBtn');
  }
  const dxf = (await downloadOf(page, () => page.click('#dxfBtn'))).buf.toString('latin1'); expect((dxf.match(/UPPER-STAIRS/g) || []).length > 60, 'the steps are not in the DXF');
  // turned the other way in the properties, and the names of new rooms follow the language
  const before = await page.evaluate(() => document.querySelector('#plan').innerHTML.length && JSON.stringify(document.querySelector('#plan').innerHTML)); await page.evaluate(() => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); }); const p = await page.evaluate(() => { const k = document.querySelector('#plan').getScreenCTM(); return { x: 4400 * k.a + k.e, y: 3300 * k.d + k.f }; });
  await page.click('[data-tool=select]'); await page.mouse.click(p.x, p.y); await page.click('#pFlip'); expect(JSON.stringify(await page.evaluate(() => document.querySelector('#plan').innerHTML)) !== before, 'the stairs do not turn');
  await page.evaluate(() => I18N.setLang('sv')); await page.waitForFunction(() => /Rum 1/.test(document.querySelector('#plan').textContent), null, { timeout: 5000 });
}, { timeout: 120000 });

test('website-builder: guests put an order together, with the table from the QR code, and send it or show it', 'website-builder.html', async (page) => {
  await page.click('#priceListBtn'); await page.fill('#priceText', 'Pizza\nMargherita <b> 95 kr\nFunghi 105,50 kr\n\nDrinks\nLemonade 35 kr\nWine from 60 kr'); await page.check('#priceOrder'); await page.selectOption('#priceOrderHow', 'address'); await page.fill('#priceOrderTo', 'our-website'); await page.click('#priceMake');
  expect(/Write an e-mail address or a WhatsApp/.test(await page.textContent('#canvasNote')), 'an address that goes nowhere should be refused'); await page.fill('#priceOrderTo', '+46 70 123 45 67'); await page.click('#priceMake');
  const html = () => page.evaluate(() => generatedPagesForTest().find(p => p.slug === 'prices').html), visit = async doc => { const p = await page.context().newPage(); await p.setViewportSize({ width: 400, height: 800 }); await p.route('https://cafe.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: doc })); await p.goto('https://cafe.test/prices.html?table=7', { waitUntil: 'domcontentloaded' }); return p; };
  let p = await visit(await html()); const plus = n => p.locator('.mb-qty button:last-child').nth(n).click(); expect(await p.isHidden('.mb-bar'), 'an empty order should not show'); await plus(0); await plus(0); await plus(1); await p.click('.mb-bar');
  expect(/^2 × Margherita <b>1 × Funghi$/.test(await p.textContent('.mb-prices dialog ul')) && await p.textContent('.mb-sum') === 'Total: 295,50 kr' && await p.inputValue('.mb-table') === '7', 'the order reads ' + await p.textContent('.mb-prices dialog'));
  await p.fill('.mb-wish', 'no onions'); const to = decodeURIComponent(await p.getAttribute('.mb-send', 'href')); expect(to === 'https://wa.me/46701234567?text=Table 7\n2 × Margherita <b>\n1 × Funghi\nTotal: 295,50 kr\nWishes or allergies: no onions', 'the message is ' + to);
  await p.click('.mb-shut'); await plus(3); await p.click('.mb-bar'); expect(await p.textContent('.mb-sum') === '', 'a price that starts "from" cannot be added up'); await p.reload(); expect(await p.textContent('.mb-bar b') === '4', 'the order is gone after a reload'); await p.click('.mb-bar'); await p.click('.mb-empty'); expect(await p.isHidden('.mb-bar'), 'the order is not empty'); await p.close();
  // without an address the guest shows the list
  await page.selectOption('#priceOrderHow', 'staff'); await page.click('#priceMake'); p = await visit(await html()); await plus(2); await p.click('.mb-bar'); expect(/Show this to the staff/.test(await p.textContent('.mb-prices dialog')) && !(await p.$('.mb-send')), 'there should be nothing to send'); await p.close();
  // every table has its own code
  await page.click('#tableQrBtn'); await page.fill('#tableQrUrl', 'cafe.example.com/prices.html'); await page.fill('#tableQrCount', '3'); const [win] = await Promise.all([page.waitForEvent('popup'), page.click('#tableQrMake')]); await win.waitForSelector('.card >> nth=2'); const src = await win.evaluate(() => [...document.querySelectorAll('.card img')].map(i => i.src));
  const read = await page.evaluate(async list => { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); const out = []; for (const u of list) { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); out.push(r && r.data); } return out.join(' '); }, src);
  expect(read === [1, 2, 3].map(n => 'https://cafe.example.com/prices.html?table=' + n).join(' '), 'the codes open ' + read);
}, { timeout: 90000 });

test('invoice-forge: the whole year in one ZIP, with the list, the invoices as PDF and the receipts', 'invoice-forge.html', async (page) => {
  await page.evaluate(() => { const r = (n, date) => ({ id: 'i' + n, t: 1, type: 'Invoice', number: 'INV-' + n, date, due: date, paid: '', currency: 'EUR', client: 'Client ' + n, total: 100 * n, taxAmt: 0, items: [{ desc: 'Work', qty: '1', price: String(100 * n) }] }); localStorage.setItem('invoice-forge-book_v1', JSON.stringify([r(2, '2026-05-03'), r(1, '2026-02-01'), r(3, '2025-02-01')])); });
  await page.reload(); await page.click('#costBox summary'); await page.fill('#costWhat', '=Paint / brushes'); await page.fill('#costAmount', '60,50'); await page.fill('#costTax', '10.50'); await page.fill('#costDate', '2026-03-04'); await page.setInputFiles('#costPhoto', path.join(FIX, 'small-photo.png')); await page.waitForFunction(() => /✓/.test(document.querySelector('#costPhotoName').textContent)); await page.locator('#costBox button', { hasText: 'Add the cost' }).click(); await page.waitForFunction(() => /Added/.test(document.querySelector('#costMsg').textContent));
  await page.fill('#costWhat', 'Bus'); await page.fill('#costAmount', '4'); await page.fill('#costDate', '2026-03-05'); await page.locator('#costBox button', { hasText: 'Add the cost' }).click(); await page.waitForTimeout(300); await page.selectOption('#bookYear', '2026');
  const out = await downloadOf(page, () => page.click('#bookZip'), 90000); expect(out.name === 'year-2026.zip', 'the file is called ' + out.name);
  const z = await page.evaluate(async b => { const f = (await JSZip.loadAsync(b, { base64: true })).files, o = {}; for (const k in f) if (!f[k].dir) o[k] = /csv$/.test(k) ? await f[k].async('string') : (await f[k].async('uint8array')).length; return o; }, out.buf.toString('base64'));
  expect(Object.keys(z).sort().join() === 'invoices-2026.csv,invoices/2026-02-01_INV-1.pdf,invoices/2026-05-03_INV-2.pdf,receipts-2026.csv,receipts/2026-03-04_Paint-brushes_60.50.jpg', 'the ZIP holds ' + Object.keys(z).join(', '));
  expect(z['invoices/2026-02-01_INV-1.pdf'] > 2000 && /"'=Paint \/ brushes","Material","60\.50","10\.50","EUR|"'=Paint \/ brushes"/.test(z['receipts-2026.csv']) && /"receipts\/2026-03-04_Paint-brushes_60\.50\.jpg"/.test(z['receipts-2026.csv']) && /"Bus"/.test(z['receipts-2026.csv']), 'the list of receipts is wrong: ' + z['receipts-2026.csv']);
  expect(await page.textContent('#bookZip') === '📦 The whole year in one ZIP' && await page.evaluate(() => JSON.parse(localStorage.getItem('invoice-forge-book_v1')).length) === 3, 'the invoice list changed');
}, { timeout: 150000 });

test('media-convert: a title and a photo between the clips', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', [path.join(FIX, 'clip.mp4'), path.join(FIX, 'small-photo.png'), path.join(FIX, 'clip.webm')]);
  expect(await page.isChecked('#ffJoin') && await page.isDisabled('#ffJoin') && await page.isVisible('#ffPhotoSecs'), 'with a photo the files belong together'); await page.selectOption('#ffWidth', '640'); await page.selectOption('#ffPhotoSecs', '3'); await page.fill('#ffTitle', 'Our summer by the sea'); await page.fill('#ffTitle2', 'July 2026');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  const len = f => page.evaluate(([d, t]) => new Promise(ok => { const v = document.createElement('video'); v.onloadedmetadata = () => ok(v.duration); v.src = 'data:' + t + ';base64,' + d; }), [fs.readFileSync(path.join(FIX, f)).toString('base64'), f.endsWith('webm') ? 'video/webm' : 'video/mp4']), a = await len('clip.mp4'), b = await len('clip.webm');
  const r = await page.evaluate(async ([d, at]) => {
    const v = document.createElement('video'); v.muted = true; v.src = 'data:video/mp4;base64,' + d; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('does not play')); }); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d', { willReadFrequently: true });
    const see = async t => { v.currentTime = t; await new Promise(ok => { v.onseeked = ok; }); g.drawImage(v, 0, 0); const p = g.getImageData(0, 0, c.width, c.height).data; let white = 0, same = 0; for (let i = 0; i < p.length; i += 4) { if (p[i] > 200 && p[i + 1] > 200 && p[i + 2] > 200) white++; if (Math.abs(p[i] - p[0]) < 12) same++; } return { white: white / (p.length / 4), px: [...p.slice(0, 3)] }; };
    const i = new Image(); i.src = 'scripts/fixtures/small-photo.png'; await i.decode(); await see(at); const q = document.createElement('canvas'); q.width = q.height = 8; const s = q.getContext('2d'), k = Math.min(c.width / i.width, c.height / i.height), w = i.width * k, h = i.height * k; s.drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 0, 0, 8, 8); const x = [...s.getImageData(0, 0, 8, 8).data]; s.drawImage(i, 0, 0, 8, 8); const y = [...s.getImageData(0, 0, 8, 8).data];
    const same = x.reduce((t, n, j) => t + Math.abs(n - y[j]), 0) / x.length; return { len: v.duration, title: await see(2), photo: same };
  }, [out.buf.toString('base64'), 4 + a + 1.5]);
  expect(Math.abs(r.len - (4 + a + 3 + b)) < .8, 'the film is ' + r.len + ' seconds, expected ' + (7 + a + b)); expect(r.title.white > .005 && r.title.white < .3 && r.title.px[0] < 60, 'no title at the start: ' + JSON.stringify(r.title)); expect(r.photo < 25, 'the photo is not in its place, difference ' + r.photo);
}, { timeout: 300000 });

test('coloring-forge: a page printed large on several sheets of paper', 'coloring-forge.html', async (page) => {
  await page.click('[data-tab=maze]'); await page.click('#mazeMake'); await page.waitForSelector('#largeBtn:enabled');
  await page.click('#largeBtn'); await page.selectOption('.pp select', '3'); expect(await page.locator('.pp-map i').count() === 9 && /9 sheets: about 5\d × (7|8)\d cm/.test(await page.textContent('.pp option:checked')), 'the size is ' + await page.textContent('.pp option:checked'));
  const pdf = await downloadOf(page, () => page.click('.pp .go')); expect(/-large\.pdf$/.test(pdf.name) && ascii(pdf.buf, 0, '%PDF') && (pdf.buf.toString('latin1').match(/\/Type \/Page\b/g) || []).length === 9, 'the PDF does not have 9 pages'); await page.click('.pp [data-x]');
  // the sheets cover the whole picture, and neighbours share a strip
  const bad = await page.evaluate(() => { const out = []; for (const [w, h] of [[1000, 1414], [1414, 1000], [800, 800], [300, 1500]]) for (const n of [2, 3, 5]) for (const paper of ['a4', 'letter']) { const p = PosterPrint.plan(w, h, n, paper), l = p.tiles[p.tiles.length - 1]; if (Math.abs(l.x + l.w - p.W) > .1 || Math.abs(l.y + l.h - p.H) > .1 || Math.abs(p.W / p.H - w / h) > .01 || p.tiles.some(t => t.w < 12 || t.h < 12 || t.w > p.pw - 19.9 || t.h > p.ph - 19.9)) out.push([w, h, n, paper]); } return JSON.stringify(out); }); expect(bad === '[]', 'sheets do not fit: ' + bad);
});

test('shop: every template is free to download, nothing can be bought, and earlier orders are still checked', 'shop.html', async (page) => {
  const links = await page.$$eval('a.buy', l => l.map(a => a.textContent.trim() + ' ' + new URL(a.href).pathname + new URL(a.href).search)), skus = links.map(l => /^⬇ Download free \/free\?sku=(.+)$/.exec(l)?.[1]);
  expect(skus.length === 7 && skus.every(Boolean) && new Set(skus).size === 7, 'the download buttons are wrong: ' + links.join(' | ')); expect(!/buy\.stripe\.com|checkout\.stripe\.com/.test(await page.content()), 'there is still a way to pay'); expect(!/[€$]\s?\d|Buy now|Coming soon/.test(await page.innerText('main')), 'a price or a Buy button still shows');
  const worker = (await import('data:text/javascript;base64,' + fs.readFileSync(path.join(FIX, '../../cloudflare-worker/shop-download.js')).toString('base64'))).default;
  const env = { PRODUCT_FILES: { list: async ({ prefix }) => ({ objects: [{ key: prefix + '.zip', uploaded: '2026-01-01' }] }), get: async key => ({ body: 'ZIP ' + key, size: 4 + key.length }) } }, get = u => worker.fetch(new Request('https://shop.test' + u), env);
  for (const s of skus) { const r = await get('/free?sku=' + s); expect(r.status === 200 && await r.text() === 'ZIP ' + s + '.zip' && r.headers.get('Content-Disposition').includes(s + '.zip'), s + ' is not free'); }
  expect((await get('/free?sku=secret-pack-v9')).status === 403, 'only the products in the list are free'); expect((await get('/download?sku=cv-pack-v1&session_id=cs_live_1234567890ab')).status === 500 && (await get('/download?sku=cv-pack-v1')).status === 400, 'orders are no longer checked');
});

test('cad-forge: a railing round the stair opening, and a warning when it is taken away', 'cad-forge.html', async (page) => {
  const box = k => [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: k + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' }));
  const open = (x, y, more) => page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', walls: box('a'), openings: [], rooms: [], furniture: [Object.assign({ id: 's1', type: 'stairs', x, y, rot: 0, w: 1000, d: 4000, h: 2700 }, more)], other: { walls: box('b'), openings: [], rooms: [], furniture: [] }, level: 0 })) }).then(() => page.waitForTimeout(300));
  const metres = async () => { await page.click('[data-tab=materials]'); const m = /Railing round the stairs([\d.]+)m/.exec(await page.textContent('#bomTable')); await page.click('[data-tab=model]'); return m ? +m[1] : 0; };
  await open(4000, 3500); expect(await metres() === 9, 'free in the room it should be two sides and one end, 9 m: ' + await metres());
  const dxf = (await downloadOf(page, () => page.click('#dxfBtn'))).buf.toString('latin1'); expect(/RAILING/.test(dxf), 'no railing in the DXF');
  await open(650, 3500); expect(await metres() === 4.9, 'along a wall one side and one end are left, 4.9 m: ' + await metres());
  await page.locator('button', { hasText: /^Upper floor$/ }).click(); expect(await page.locator('#plan .railing').count() === 2, 'the plan upstairs has no railing'); await page.locator('button', { hasText: /^Ground floor$/ }).click();
  await open(4000, 3500, { norail: 1 }); expect(await metres() === 0, 'the railing was switched off'); await page.click('[data-tool=select]');
  const q = await page.evaluate(() => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); const k = s.getScreenCTM(); return { x: 4000 * k.a + k.e, y: 3000 * k.d + k.f }; }); await page.mouse.click(q.x, q.y);
  expect(/no railing/.test(await page.textContent('#props')) && !await page.isChecked('#pRail'), 'no warning'); await page.check('#pRail'); expect(!/no railing/.test(await page.textContent('#props')) && await metres() === 9, 'the warning stays');
});

test('invoice-forge: a pile of receipt photos is read, checked and added together', 'invoice-forge.html', async (page) => {
  await page.click('#costBox summary');
  const png = await page.evaluate(() => [['CITY HARDWARE', '2026-12-03', '245.00', '49.00'], ['GREEN CAFE', '2026-12-05', '31.50', '3.38'], ['']].map(r => { const c = document.createElement('canvas'); c.width = 900; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, 900, 900); g.fillStyle = '#222'; if (r[0]) { g.font = 'bold 50px Arial'; g.fillText(r[0], 230, 110); g.font = '38px Arial'; [[r[1] + ' 14:22', ''], ['Goods', r[2]], ['TOTAL', r[2]], ['VAT', r[3]]].forEach((x, i) => { g.fillText(x[0], 90, 220 + i * 90); g.fillText(x[1], 650, 220 + i * 90); }); } return c.toDataURL().split(',')[1]; }));
  const files = png.map((b, i) => ({ name: 'r' + i + '.png', mimeType: 'image/png', buffer: Buffer.from(b, 'base64') })), ready = () => page.waitForFunction(() => /Receipts read/.test(document.querySelector('#pileSay').textContent), null, { timeout: 90000 });
  await page.setInputFiles('#costPhoto', files); await ready();
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.pile-row')].map(r => ['amount', 'tax', 'date', 'what'].map(k => r.querySelector('[data-p=' + k + ']').value).join('|'))), r = await rows();
  expect(r[0] === '245.00|49.00|2026-12-03|CITY HARDWARE' && r[1] === '31.50|3.38|2026-12-05|GREEN CAFE' && /^\|\|/.test(r[2]), 'read as ' + r.join(' / ')); expect(/Without an amount: 1/.test(await page.textContent('#pileSay')), 'the empty one is not pointed out');
  await page.click('#pileAdd'); await page.waitForFunction(() => /added: 2/.test(document.querySelector('#costMsg').textContent)); expect((await rows()).length === 1, 'the one without an amount should stay');
  await page.fill('.pile-row [data-p=amount]', '12,50'); await page.fill('.pile-row [data-p=date]', '2026-12-07'); /* the same year: the list shows one year at a time */ await page.click('#pileAdd'); await page.waitForFunction(() => /added: 1/.test(document.querySelector('#costMsg').textContent)); expect(await page.isHidden('#pile') && await page.locator('#costRows .bk-row').count() === 3, 'three costs should be in the list');
  await page.setInputFiles('#costPhoto', files.slice(0, 2)); await ready(); expect(/already in your costs/.test(await page.textContent('.pile-row >> nth=0')), 'the same receipt twice is not pointed out');
}, { timeout: 200000 });

test('media-convert: a photo zooms slowly in the film', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]');
  const pic = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#000'; g.fillRect(220, 80, 200, 200); return c.toDataURL().split(',')[1]; }), 'base64'), f = n => ({ name: n, mimeType: 'image/png', buffer: pic });
  await page.setInputFiles('#ffFile', [f('a.png'), f('b.png')]); await page.selectOption('#ffPhotoSecs', '3'); await page.selectOption('#ffWidth', '640'); await page.check('#ffZoom');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000);
  const r = await page.evaluate(async d => { const v = document.createElement('video'); v.muted = true; v.src = 'data:video/mp4;base64,' + d; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('does not play')); }); const c = document.createElement('canvas'), w = c.width = v.videoWidth, h = c.height = v.videoHeight, g = c.getContext('2d', { willReadFrequently: true }), wide = async t => { v.currentTime = t; await new Promise(ok => { v.onseeked = ok; }); g.drawImage(v, 0, 0); const p = g.getImageData(0, h >> 1, w, 1).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] < 128) n++; return n / w; }; return { len: v.duration, w: [await wide(.1), await wide(2.8), await wide(3.2), await wide(5.8)] }; }, out.buf.toString('base64'));
  const near = (a, b) => Math.abs(a - b) < .012; expect(Math.abs(r.len - 6) < .4 && near(r.w[0], .3135) && near(r.w[1], .356) && near(r.w[2], .356) && near(r.w[3], .3135), 'the square should grow, then shrink: ' + JSON.stringify(r));
}, { timeout: 300000 });

test('coloring-forge: a class wall is saved, and next lesson the child gets the same piece back', 'coloring-forge.html', async (page, ctx) => {
  const link = page.url().split('?')[0]; await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 1130; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1130); g.lineWidth = 8; g.strokeRect(60, 60, 680, 1010); ColoringWall.host({ cv: c, label: 'Frame' }, { done() {} }); }); await page.selectOption('dialog.cw select', '4');
  const start = async () => { await page.click('.cw [data-a=start]'); await page.waitForFunction(() => /^[A-Z2-9]{8}$/.test(document.querySelector('.cw-code').textContent)); return page.textContent('.cw-code'); };
  const child = async (code, name) => { const errs = [], c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c); const p = await c.newPage(); await p.goto(link + '?wall=' + code); await p.fill('[data-f=name]', name); p.on('pageerror', e => errs.push(e.message)); await p.click('[data-k=join]'); await p.waitForSelector('dialog.cp[open]', { timeout: 40000 }).catch(async () => { throw new Error(name + ' did not get a piece. The phone said: ' + (await p.locator('dialog').last().innerText().catch(() => '')).replace(/\s+/g, ' ') + ' ' + errs.join(' | ') + ' The big screen said: ' + await page.textContent('.cw-say') ); }); return { c, p }; };
  const names = want => page.waitForFunction(w => [...document.querySelectorAll('.cw-grid button')].map(b => b.textContent).join() === w, want, { timeout: 15000 });
  const colour = () => page.evaluate(() => { const c = document.querySelector('.cw-pic canvas'); return [...c.getContext('2d').getImageData(c.width * .75, c.height * .25, 1, 1).data].slice(0, 3).join(); });
  let code = await start(); const a = await child(code, 'Ada'), b = await child(code, 'Bo'); await names('Ada,Bo,,'); await b.p.click('.cp-c[data-c="#e53935"]'); const r = await b.p.locator('.cp-stage').boundingBox(); await b.p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  for (let i = 0; i < 60 && await colour() !== '229,57,53'; i++) await page.waitForTimeout(200);
  await page.click('.cw [data-a=later]'); await b.p.waitForFunction(() => /saved for the next lesson/.test(document.body.innerText), null, { timeout: 10000 }); await a.c.close(); await b.c.close();
  await page.waitForFunction(() => !document.querySelector('dialog.cw[open]')); await page.reload(); await page.click('#wallList .saved-pic button'); await page.waitForSelector('dialog.cw[open]'); expect(!await page.isVisible('dialog.cw select'), 'the number of pieces is already decided'); code = await start(); await names('Ada,Bo,,'); expect(/^Children: 0 · 0 of 4/.test(await page.textContent('.cw-say')), 'the count says ' + await page.textContent('.cw-say')); expect(await colour() === '229,57,53', 'the colour is gone: ' + await colour());
  const cleo = await child(code, 'Cleo'); await names('Ada,Bo,Cleo,'); const bo = await child(code, 'bo'); await page.waitForFunction(() => document.querySelectorAll('.cw-grid button')[1].textContent === 'bo'); await cleo.c.close(); await bo.c.close();
  page.once('dialog', d => d.accept()); await page.click('.cw [data-a=done]'); await page.waitForFunction(() => document.querySelector('#savedWalls').hidden);
}, { setup: fakeLink, timeout: 180000 });

test('website-builder: an order goes from the guest’s phone to the kitchen screen, which must confirm it', 'website-builder.html', async (page, ctx) => {
  // The real Worker code runs here; only Cloudflare's own sockets are played by the test.
  const mod = await import('../cloudflare-worker/order-desk.js'), screens = [], kept = new Map(), real = globalThis.WebSocketRequestResponsePair; globalThis.WebSocketRequestResponsePair = class {};
  const desk = new mod.OrderDesk({ storage: { get: async k => kept.get(k), put: async (k, v) => { kept.set(k, v); } }, setWebSocketAutoResponse() {}, getWebSockets: () => screens }), env = { DESK: { idFromName: x => x, get: () => ({ fetch: (u, o) => desk.fetch(new Request(u, o)) }) } }; if (real) globalThis.WebSocketRequestResponsePair = real;
  await ctx.addInitScript(() => { window.__ORDER_DESK = 'https://desk.test'; });
  await ctx.route('https://desk.test/**', async r => { const q = r.request(), a = await mod.default.fetch(new Request(q.url(), { method: q.method(), body: q.method() === 'POST' ? q.postData() : undefined }), env); await r.fulfill({ status: a.status, headers: Object.fromEntries(a.headers), body: await a.text() }); });
  await ctx.routeWebSocket('wss://desk.test/**', w => { let tag = { id: new URL(w.url()).pathname.slice(1) }; const s = { serializeAttachment: t => { tag = t; }, deserializeAttachment: () => tag, send: m => w.send(m), close: (c, t) => { screens.splice(screens.indexOf(s), 1); w.close({ code: c, reason: t }); } }; screens.push(s); w.onMessage(m => m === 'ping' ? w.send('pong') : desk.webSocketMessage(s, m)); w.onClose(() => { const i = screens.indexOf(s); if (i >= 0) screens.splice(i, 1); }); });
  await page.reload(); await page.click('#priceListBtn'); await page.fill('#priceText', 'Pizza\nMargherita 95 kr\nFunghi 105 kr'); await page.check('#priceOrder'); await page.selectOption('#priceOrderHow', 'kitchen'); await page.click('#priceMake'); await page.waitForFunction(() => generatedPagesForTest().some(x => x.slug === 'prices'));
  const html = await page.evaluate(() => generatedPagesForTest().find(x => x.slug === 'prices').html), key = await page.evaluate(() => OrderDesk.key()); expect(/desk\.test\/[0-9a-f]{20}/.test(html) && !html.includes(key), 'the secret key must not be on the website');
  await ctx.route('https://cafe.example/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html })); const g = await ctx.newPage(); await g.goto('https://cafe.example/prices.html');
  const plus = n => g.locator('.mb-qty button:last-child').nth(n).click(), say = t => g.waitForFunction(x => document.querySelector('.mb-say').textContent.includes(x), t, { timeout: 12000 }); await plus(0); await plus(1); await plus(1); await g.click('.mb-bar');
  await g.click('.mb-send'); await say('table number first'); await g.fill('.mb-table', '7'); await g.fill('.mb-wish', 'no <b>onions</b>'); await g.click('.mb-send'); await say('did not reach the kitchen'); expect(/Margherita/.test(await g.textContent('.mb-in')), 'the order should still be there');
  const k = await ctx.newPage(), wrong = await ctx.newPage(); await wrong.goto(page.url().replace('website-builder', 'kitchen').split('?')[0] + '#' + 'a'.repeat(24)); await k.goto(wrong.url().split('#')[0] + '#' + key); expect(!k.url().includes(key), 'the key stays in the address'); await k.click('#begin'); await k.waitForSelector('#line.on');
  await g.click('.mb-send'); await say('The kitchen has your order'); await k.waitForSelector('.card'); const card = await k.innerText('.card'); expect(/Table 7/.test(card) && /1 ×\s*Margherita/.test(card) && /2 ×\s*Funghi/.test(card) && card.includes('no <b>onions</b>') && /305/.test(card), 'the kitchen sees ' + card); expect(!await g.isVisible('.mb-send'), 'the same order could be sent twice');
  await k.click('.card .tell'); await k.waitForSelector('.card .tell[aria-pressed=true]'); await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await g.waitForFunction(() => /ready/.test(document.querySelector('.mb-ready').textContent), null, { timeout: 12000 }); await say('You can pick it up'); await g.click('.mb-shut'); await g.click('.mb-heard'); expect(!await g.isVisible('.mb-ready') && await g.evaluate(() => Object.keys(localStorage).filter(x => /^mb-wait/.test(x)).every(x => localStorage[x] === '[]')), 'the message should go and not come back');
  const b = await ctx.newPage(); await k.click('#boardBtn'); const at = await k.getAttribute('#boardOpen', 'href'); await k.click('#boardShut'); expect(!at.includes(key), 'the board must not have the key'); await b.goto(at); await b.click('#begin'); await b.waitForFunction(() => document.querySelector('#ready').textContent === 'Table 7'); expect(desk.screens().length === 1 && desk.boards().length === 1, 'the board must not count as a kitchen');
  await k.click('.card .tell'); await b.waitForSelector('#boardEmpty:not([hidden])'); await k.click('.card .tell'); await b.waitForSelector('#ready .new'); const bad = await ctx.newPage(); await bad.goto('about:blank'); await bad.goto(at.slice(0, -4) + '0000'); await bad.click('#begin'); await bad.waitForSelector('#boardBad:not([hidden])'); await bad.close();
  await k.click('.card button:not(.tell)'); await b.waitForSelector('#boardEmpty:not([hidden])'); expect(kept.get('ready').length === 1 && !kept.get('ready')[0][2], 'the guest should still be able to see that it is ready'); await b.close(); expect(await k.locator('.card').count() === 0, 'done should take it away'); await k.click('#undo'); await k.reload(); expect(await k.isDisabled('.card .tell'), 'without a connection the guest cannot be told'); expect(await k.locator('.card').count() === 1, 'orders should survive a reload'); const day = await k.evaluate(() => Object.values(JSON.parse(localStorage['miga-kitchen-sold'])).map(d => d.o + ':' + JSON.stringify(d.l)).join()); expect(day === '1:[["Margherita",1],["Funghi",2]]', 'an order should be counted once, also when it is brought back and after a reload: ' + day);
  const post = b => page.evaluate(async ([u, x]) => (await fetch(u, { method: 'POST', body: x })).status, [/https:\/\/desk\.test\/[0-9a-f]{20}/.exec(html)[0], b]); expect(await post('{"items":[]}') === 400 && await post('x'.repeat(13000)) === 413, 'bad orders are let through');
  // a dish runs out while a guest already has it on the list
  await g.reload(); await plus(0); await plus(1); await g.click('.mb-bar'); await g.fill('.mb-table', '9'); await k.click('#begin'); await k.waitForSelector('#line.on'); await k.click('#soldBtn'); const dishes = await k.locator('#soldList button').allTextContents(); expect(dishes.join() === 'Margherita,Funghi', 'the kitchen should know the menu: ' + dishes);
  await k.click('#soldList button >> nth=1'); await k.waitForSelector('#soldList button[aria-pressed=true]'); expect(/\(1\)/.test(await k.textContent('#soldBtn')), 'no number on the button');
  await g.click('.mb-send'); await say('Sold out just now: Funghi'); expect(!/Funghi/.test(await g.textContent('dialog ul')) && /Margherita/.test(await g.textContent('dialog ul')), 'only the sold out dish should go'); await g.click('.mb-send'); await say('The kitchen has your order');
  await g.reload(); await g.waitForSelector('.mb-gone'); expect(await g.locator('.mb-gone').count() === 1 && !await g.locator('.mb-gone button').last().isVisible(), 'a sold out dish can still be ordered');
  await k.click('#soldFresh'); await k.waitForFunction(() => !document.querySelector('#soldList button[aria-pressed=true]')); await g.reload(); await g.waitForTimeout(500); expect(await g.locator('.mb-gone').count() === 0, 'the dish should be back');
  // the cook wrote how many are left: every order counts down, and at 0 the dish goes by itself
  const left = async (n, v) => { await k.fill('#soldList input >> nth=' + n, v); await k.locator('#soldList input').nth(n).blur(); }; await left(0, '3'); expect(await k.textContent('#few') === '⚠ Margherita: 3 left', 'no warning at 3: ' + await k.textContent('#few')); await k.fill('#leftWarn', '1'); await k.locator('#leftWarn').blur(); expect(await k.isHidden('#few'), 'a warning too early');
  const order = async n => { await g.reload(); for (let i = 0; i < n; i++) await plus(0); await g.click('.mb-bar'); await g.fill('.mb-table', '4'); await g.click('.mb-send'); await say('The kitchen has your order'); }; await order(2); await k.waitForFunction(() => document.querySelector('#few').textContent === '⚠ Margherita: 1 left' && document.querySelector('#soldList input').value === '1');
  await k.reload(); await k.click('#begin'); await k.waitForSelector('#line.on'); expect(await k.isVisible('#few'), 'the warning should survive a reload'); await order(1); await k.waitForFunction(() => /none left/.test(document.querySelector('#few').textContent) && /\(1\)/.test(document.querySelector('#soldBtn').textContent)); await g.reload(); await g.waitForSelector('.mb-gone');
  await k.click('#soldBtn'); await left(0, '12'); await k.waitForFunction(() => !document.querySelector('#soldList button[aria-pressed=true]')); expect(await k.isHidden('#few'), 'twelve new ones, and still a warning'); await left(1, ''); await k.click('#soldList button >> nth=1'); await k.waitForSelector('#soldList button[aria-pressed=true]'); await k.click('#soldList button >> nth=1'); await k.waitForFunction(() => !document.querySelector('#soldList button[aria-pressed=true]'));
});

test('cad-forge: stairs are checked against rules for homes, and one press makes them fit', 'cad-forge.html', async (page) => {
  const box = k => [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: k + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' }));
  const open = async f => { await page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', walls: box('a'), openings: [], rooms: [], furniture: [Object.assign({ id: 's1', x: 4000, y: 3500, rot: 0, h: 2700 }, f)], other: { walls: box('b'), openings: [], rooms: [], furniture: [] }, level: 0 })) }); await page.waitForTimeout(300); await page.click('[data-tool=select]'); const q = await page.evaluate(() => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); const k = s.getScreenCTM(); return { x: 4000 * k.a + k.e, y: 3300 * k.d + k.f }; }); await page.mouse.click(q.x, q.y); };
  const text = () => page.innerText('.stair-check'), bad = () => page.locator('.stair-check li.bad').count();
  await open({ type: 'stairs', w: 700, d: 3000 }); expect(await bad() >= 2 && /Width of the stairs: 700/.test(await text()), 'steep and narrow stairs should be marked: ' + await text());
  for (const rule of ['easy', 'england', 'usa']) { await page.selectOption('#pRule', rule); if (await page.locator('#pFit').count()) await page.click('#pFit'); expect(await bad() === 0, rule + ' still has marks: ' + await text()); }
  const size = await page.evaluate(() => [+document.querySelector('#pFW').value, +document.querySelector('#pFD').value]); const n = +/Height of a step: (\d+)/.exec(await text())[1], deep = +/Depth of a step: (\d+)/.exec(await text())[1]; expect(n <= 196 && deep >= 254 && size[0] >= 914 && size[1] < 4600, 'USA gives ' + size + ', step ' + n + '/' + deep);
  await page.click('[data-tab=materials]'); expect((await page.textContent('#bomTable')).includes(n + ' mm up and ' + deep + ' mm deep'), 'the material list says something else'); await page.click('[data-tab=model]');
  await open({ type: 'stairsU', w: 1500, d: 2200 }); expect(await bad() > 0, 'short stairs that turn back'); await page.click('#pFit'); expect(await bad() === 0, 'the turned stairs do not fit: ' + await text());
  await open({ type: 'spiral', w: 1900, d: 1900 }); expect(/rules of their own/.test(await text()) && !await page.locator('#pRule').count(), 'spiral stairs should not be judged');
});

test('invoice-forge: tax per quarter, by date and by payment', 'invoice-forge.html', async (page) => {
  const inv = (n, date, paid, net, tax, more) => Object.assign({ id: 'i' + n, t: 1, type: 'Invoice', number: 'N-' + n, client: 'C', date, due: '', paid, currency: 'USD', items: [], total: net + tax, taxAmt: tax }, more), cost = (n, date, amount, tax) => ({ id: 'c' + n, t: 1, date, what: 'x', cat: 'Other', amount, tax, currency: 'USD' });
  await page.evaluate(([l, c]) => { localStorage.setItem('invoice-forge-book_v1', JSON.stringify(l)); localStorage.setItem('invoice-forge-costs_v1', JSON.stringify(c)); }, [[inv(1, '2026-02-10', '2026-04-02', 1000, 250), inv(2, '2026-03-31', '2026-03-31', 400, 100), inv(3, '2026-11-01', '', 200, 50), inv(4, '2026-05-01', '', 900, 225, { type: 'Quote' }), inv(5, '2026-04-02', '2026-04-02', 1000, 250, { type: 'Receipt', of: 'N-1' })], [cost(1, '2026-01-01', 125, 25), cost(2, '2026-06-30', 500, 100)]]);
  await page.reload(); await page.selectOption('#bookYear', '2026'); await page.click('.bk-tax summary'); const rows = () => page.evaluate(() => [...document.querySelectorAll('.bk-tax tr')].slice(1).map(r => [...r.querySelectorAll('td')].map(c => c.textContent.replace(/[$,\s]/g, '')).join('|')));
  let r = await rows(); expect(r[0] === '325.00topay|1400.00|350.00|100.00|25.00' && r[1] === '100.00togetback|0.00|0.00|400.00|100.00' && r[3] === '50.00topay|200.00|50.00|0.00|0.00' && r[4] === '275.00topay|1600.00|400.00|500.00|125.00', 'by date: ' + r.join(' / '));
  await page.selectOption('[data-tax]', '1'); r = await rows(); expect(r[0] === '75.00topay|400.00|100.00|100.00|25.00' && r[1] === '150.00topay|1000.00|250.00|400.00|100.00' && r[3] === '0.00|0.00|0.00|0.00|0.00', 'by payment: ' + r.join(' / ')); expect(await page.isVisible('.bk-tax table'), 'the table closed itself');
  expect(await page.evaluate(() => { const q = s => document.querySelector(s); q('.bk-tax').open = false; q('[data-tax]').dispatchEvent(new Event('change', { bubbles: true })); const shut = !q('.bk-tax').open; q('.bk-tax').open = true; q('[data-tax]').dispatchEvent(new Event('change', { bubbles: true })); return shut && q('.bk-tax').open; }), 'open or closed is forgotten when it goes fast');
});

test('media-convert: clips and photos are dragged into the order of the film', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', ['clip.mp4', 'small-photo.png', 'clip.webm'].map(f => path.join(FIX, f)));
  const names = () => page.evaluate(() => [...document.querySelectorAll('#ffList .ff-row')].map(r => r.item.file.name).join()), drag = async (from, to, late) => { await page.locator('#ffList').evaluate(e => e.scrollIntoView({ block: 'center' })); const a = await page.locator('.ff-grip').nth(from).boundingBox(), b = await page.locator('.ff-row').nth(to).boundingBox(); await page.mouse.move(a.x + 8, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 8, b.y + b.height * (late ? .8 : .2), { steps: 8 }); await page.mouse.up(); };
  await drag(0, 2, true); expect(await names() === 'small-photo.png,clip.webm,clip.mp4', 'down: ' + await names()); await drag(2, 0); expect(await names() === 'clip.mp4,small-photo.png,clip.webm', 'up: ' + await names());
  await page.click('#ffList .ff-row >> nth=0 >> button'); expect(await names() === 'small-photo.png,clip.mp4,clip.webm', 'with the button: ' + await names());
});

test('coloring-forge: a saved class wall moves to another computer as a file', 'coloring-forge.html', async (page, ctx) => {
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 1130; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 1130); g.lineWidth = 8; g.strokeRect(60, 60, 680, 1010); ColoringWall.host({ cv: c, label: 'Frame' }, { done() {} }); }); await page.selectOption('dialog.cw select', '4'); await page.click('.cw [data-a=start]'); await page.waitForSelector('.cw-grid button'); await page.click('.cw [data-a=later]'); await page.waitForFunction(() => !document.querySelector('dialog.cw[open]')); await page.reload();
  const out = await downloadOf(page, () => page.click('.wall-get')), d = JSON.parse(out.buf); expect(out.name === 'class-wall-frame.json' && d.tiles.length === 4 && /^data:image\/png/.test(d.src), 'the file is ' + out.name); d.tiles[1].name = 'Bo';
  const c = await ctx.browser().newContext(), p = await c.newPage(); await p.goto(page.url()); await p.click('#wallFileBox summary'); const put = (b, n) => p.setInputFiles('#wallFile', { name: n || 'w.json', mimeType: 'application/json', buffer: Buffer.from(b) });
  await put('{"app":"other"}'); await p.waitForFunction(() => /not a saved class wall/.test(document.querySelector('#wallFileSay').textContent)); await put(JSON.stringify(d)); await p.waitForSelector('#wallList .saved-pic'); await put(JSON.stringify(d)); await p.waitForFunction(() => /already has/.test(document.querySelector('#wallFileSay').textContent));
  await p.click('#wallList .saved-pic button'); await p.waitForSelector('dialog.cw[open]'); expect(await p.evaluate(async () => (await ColoringWall.saved())[0].tiles[1].name) === 'Bo', 'the names are gone'); await c.close();
}, { setup: fakeLink, timeout: 90000 });

test('cad-forge: a gate for small children at the top of the stairs, and at the bottom too', 'cad-forge.html', async (page) => {
  const box = k => [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: k + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' }));
  for (const f of [{ type: 'stairs', w: 900, d: 4000 }, { type: 'stairsL', w: 2600, d: 2600 }, { type: 'stairsU', w: 2000, d: 2600 }, { type: 'spiral', w: 1900, d: 1900 }]) for (const flip of [0, 1]) {
    await page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', walls: box('a'), openings: [], rooms: [], furniture: [Object.assign({ id: 's1', x: 4000, y: 3500, rot: 90, h: 2700, flip, gate: 2 }, f)], other: { walls: box('b'), openings: [], rooms: [], furniture: [] }, level: 0 })) }); await page.waitForTimeout(250);
    // the gate swings away from the steps
    const away = up => page.evaluate(([t, u]) => { const n = (document.querySelector('#plan .gate + path').getAttribute('d').match(/-?[\d.]+/g) || []).map(Number), end = [n[7], n[8]], s = CadFurniture.stairs(t, true), mid = s.steps[u ? s.steps.length - 1 : 0].reduce((a, p, i, l) => [a[0] + p[0] / l.length, a[1] + p[1] / l.length], [0, 0]), g = [n[9], n[10]], other = [n[0], n[1]], c = [(g[0] + other[0]) / 2, (g[1] + other[1]) / 2]; return (end[0] - g[0]) * (mid[0] - c[0]) + (end[1] - g[1]) * (mid[1] - c[1]) < 0; }, [Object.assign({ x: 4000, y: 3500, rot: 90, h: 2700, flip }, f), up]);
    expect(await page.locator('#plan .gate').count() === 1 && await away(false), f.type + flip + ': the gate at the bottom is missing or swings over the steps'); await page.click('#floor1'); expect(await page.locator('#plan .gate').count() === 1 && await away(true), f.type + flip + ': the gate at the top is missing or swings over the steps'); await page.click('#floor0');
  }
  await page.click('[data-tab=materials]'); expect(/Gate for small children2pcs/.test(await page.textContent('#bomTable')), 'the list has no two gates'); await page.click('[data-tab=model]'); expect(/GATE/.test((await downloadOf(page, () => page.click('#dxfBtn'))).buf.toString('latin1')), 'no gate in the DXF');
  await page.click('[data-tool=select]'); const q = await page.evaluate(() => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); const k = s.getScreenCTM(); return { x: 4400 * k.a + k.e, y: 3500 * k.d + k.f }; }); await page.mouse.click(q.x, q.y); await page.selectOption('#pGate', '1'); expect(await page.locator('#plan .gate').count() === 0, 'only at the top'); await page.click('#undoBtn'); expect(await page.locator('#plan .gate').count() === 1, 'undo');
});

test('invoice-forge: trips with your own car become costs and a driving log', 'invoice-forge.html', async (page) => {
  await page.click('#tripBox summary'); const add = async o => { for (const k in o) await page.fill('#trip' + k, o[k]); }; await page.selectOption('#tripUnit', 'km');
  await page.click('#tripAdd'); expect(/where the trip started/.test(await page.textContent('#tripMsg')), 'an empty trip is let through');
  await add({ Date: '2026-03-02', From: 'Kiruna', To: 'Gällivare', Why: '=Client', Km: '12,5', Rate: '2.5' }); await page.check('#tripBack'); expect(/25 km × 2.5 = .*62\.50/.test(await page.textContent('#tripSay')), 'the sum says ' + await page.textContent('#tripSay')); await page.click('#tripAdd');
  await page.click('.trip-meter summary'); await add({ Date: '2026-03-03', From: 'Kiruna', To: 'Luleå', A: '10200', B: '10540' }); expect(await page.inputValue('#tripKm') === '340', 'the meter gives ' + await page.inputValue('#tripKm')); await page.click('#tripAdd'); expect(await page.inputValue('#tripA') === '10540' && await page.inputValue('#tripRate') === '2.5', 'the meter and the money should stay for the next trip');
  expect(/365 km · Trips: 2/.test(await page.textContent('#tripTotal')), 'the year says ' + await page.textContent('#tripTotal')); expect(/912\.50/.test(await page.textContent('#bookTotals')), 'the trips are not in the costs');
  const csv = (await downloadOf(page, () => page.click('#tripCsv'))).buf.toString('utf8').split('\r\n'); expect(csv.length === 5 && csv[1].includes('"2026-03-02","Kiruna","Gällivare","\'=Client","","","25","km","2.5","62.50"') && csv[2].includes('"10200","10540","340"') && csv[3].includes('"365","km","","912.50"'), 'the log is ' + csv.join(' / '));
  await page.click('#costBox summary'); await page.click('#costRows [data-c=again] >> nth=1'); expect(await page.inputValue('#tripKm') === '12.5' && await page.isChecked('#tripBack') && await page.inputValue('#tripTo') === 'Gällivare', 'the same trip again');
  const backup = (await downloadOf(page, () => page.click('#bookBackup'))).buf; await page.evaluate(() => localStorage.clear()); await page.reload(); await page.setInputFiles('#bookRestoreFile', { name: 'b.json', mimeType: 'application/json', buffer: backup }); await page.click('#tripBox summary'); await page.waitForFunction(() => /365 km/.test(document.querySelector('#tripTotal').textContent));
});

test('media-convert: each clip in the list is made shorter before they are joined', 'media-convert.html', async (page) => {
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', [path.join(FIX, 'clip-long.mp4'), path.join(FIX, 'clip.webm'), path.join(FIX, 'small-photo.png')]); await page.selectOption('#ffWidth', '640'); await page.selectOption('#ffFade', ''); expect(await page.locator('.ff-cut').count() === 3 && await page.textContent('.ff-cut >> nth=2') === 'T', 'a photo cannot be cut, only written on');
  await page.click('.ff-cut >> nth=0'); const long = await page.waitForFunction(() => { const v = document.querySelector('.ff-part video'); return v.duration > 0 && v.duration; }).then(h => h.jsonValue()); await page.fill('[data-part=from]', '2'); await page.fill('[data-part=to]', '1'); expect(/end must come after/.test(await page.textContent('.ff-part')), 'a wrong part is let through');
  await page.click('#ffConvert'); expect(await page.isEnabled('#ffConvert'), 'it should not start with a wrong part'); await page.fill('[data-part=from]', '0.5'); await page.fill('[data-part=to]', '1.5'); expect(/Only this part/.test(await page.textContent('.ff-part')), 'the part is not taken'); await page.click('.ff-cut >> nth=0'); expect(await page.locator('.ff-part').count() === 0 && /0:00\.5 – 0:01\.5|0:01/.test(await page.textContent('.ff-row >> nth=0')), 'the row says ' + await page.textContent('.ff-row >> nth=0'));
  const other = await page.evaluate(async () => { const v = document.createElement('video'); v.src = URL.createObjectURL(document.querySelectorAll('.ff-row')[1].item.file); await new Promise(ok => { v.onloadedmetadata = ok; }); if (!isFinite(v.duration)) { v.currentTime = 1e6; await new Promise(ok => { v.ondurationchange = ok; }); } return v.duration; });
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000), len = await page.evaluate(async b => { const v = document.createElement('video'); v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'video/mp4' })); await new Promise(ok => { v.onloadedmetadata = ok; }); return v.duration; }, out.buf.toString('base64'));
  expect(long > 3 && Math.abs(len - (1 + other + 4)) < .5, 'the film is ' + len + ' s, it should be ' + (5 + other) + ' (the clip was ' + long + ')');
}, { timeout: 300000 });

test('coloring-forge: the class wall becomes a short film of how it grew', 'coloring-forge.html', async (page, ctx) => {
  const link = page.url().split('?')[0]; await page.click('[data-tab=maze]'); await page.click('#mazeMake'); await page.waitForSelector('#wallBtn:enabled'); await page.click('#wallBtn'); await page.selectOption('.cw select', '4'); await page.click('.cw [data-a=start]'); await page.waitForFunction(() => /^[A-Z2-9]{8}$/.test(document.querySelector('.cw-code').textContent)); const code = await page.textContent('.cw-code');
  const c = await ctx.browser().newContext({ viewport: { width: 400, height: 800 } }); await fakeLink(c); const p = await c.newPage(); await p.goto(link + '?wall=' + code); await p.fill('[data-f=name]', 'Ada'); await p.click('[data-k=join]'); await p.waitForSelector('dialog.cp[open]', { timeout: 40000 }); const r = await p.locator('.cp-stage').boundingBox();
  for (const col of ['#1e88e5', '#e53935']) { await p.click('.cp-c[data-c="' + col + '"]'); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await page.waitForTimeout(4600); }
  await page.click('.cw [data-a=later]'); await page.waitForFunction(() => !document.querySelector('dialog.cw[open]')); await c.close(); const kept = await page.evaluate(async () => (await ColoringWall.saved())[0].film.length); expect(kept >= 3, 'pictures kept: ' + kept);
  const file = await downloadOf(page, () => page.click('.wall-get')); expect(JSON.parse(file.buf).film.length === kept, 'the film is not in the file'); await page.evaluate(async () => ColoringWall.forget((await ColoringWall.saved())[0].id)); await page.click('#wallFileBox summary'); await page.setInputFiles('#wallFile', { name: 'w.json', mimeType: 'application/json', buffer: file.buf }); await page.waitForFunction(() => /in the list above/.test(document.querySelector('#wallFileSay').textContent)); await page.click('#wallList .saved-pic button');
  await page.click('.cw [data-a=start]'); await page.waitForSelector('.cw-grid button'); page.on('dialog', d => d.accept()); await page.click('.cw [data-a=done]'); const film = await downloadOf(page, () => page.click('#filmBtn'), 60000); expect(/^class-wall-.*\.(mp4|webm)$/.test(film.name), film.name);
  const loud = f => page.evaluate(async b => { const a = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(Uint8Array.from(atob(b), x => x.charCodeAt(0)).buffer).catch(() => null); return a ? Math.max(...a.getChannelData(0).slice(0, 96000).map(Math.abs)) : 0; }, f.buf.toString('base64')), vol = await loud(film); expect(vol > .05 && vol < 1, 'the music is ' + vol); await page.uncheck('#filmMusic'); expect(await loud(await downloadOf(page, () => page.click('#filmBtn'), 60000)) === 0, 'without music it should be silent');
  const len = await page.evaluate(async b => { const v = document.createElement('video'); v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), x => x.charCodeAt(0))])); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; }); return v.duration; }, film.buf.toString('base64')); expect(len > 4 && len < 16, 'the film is ' + len + ' s');
}, { setup: fakeLink, timeout: 180000 });

test('kitchen: how many of each dish were sold, day by day', 'kitchen.html', async (page) => {
  const order = (no, at, ...items) => ({ no, table: '4', items: items.map(x => ({ n: x[0], name: x[1] })), at: +new Date(at) }); await page.clock.setFixedTime(new Date('2027-03-06T01:30:00'));
  const open = async l => { await page.evaluate(l => { localStorage.setItem('miga-kitchen-key', 'ab23'.repeat(6)); localStorage.setItem('miga-kitchen-orders', JSON.stringify({ orders: l })); }, l); await page.reload(); await page.click('#begin'); await page.click('#dayBtn'); };
  const rows = () => page.evaluate(() => document.querySelector('#daySum').textContent + ' ' + [...document.querySelectorAll('#dayList li')].map(l => l.children[0].textContent + '=' + l.children[1].textContent).join());
  await open([order('a1', '2027-03-05T19:00', [2, 'Pizza'], [1, '=Cola']), order('a2', '2027-03-06T00:40', [3, '=Cola']), order('test-1', '2027-03-06T01:00', [9, 'Cake'])]); expect(await rows() === 'Orders: 2 · Dishes: 6 =Cola=4,Pizza=2' && await page.inputValue('#dayPick') === '2027-03-05', 'late guests belong to the evening before: ' + await rows());
  const csv = await downloadOf(page, () => page.click('#dayCsv')); expect(csv.name === 'sold-2027-03-05.csv' && csv.buf.toString('utf8') === '\ufeff"Day","Dish","Sold"\r\n"2027-03-05","\'=Cola","4"\r\n"2027-03-05","Pizza","2"\r\n', csv.name + ': ' + csv.buf);
  await page.clock.setFixedTime(new Date('2027-03-06T12:00:00')); await open([order('a2', '2027-03-06T00:40', [3, '=Cola']), order('b1', '2027-03-06T11:50', [1, 'Soup'])]); expect(await rows() === 'Orders: 1 · Dishes: 1 Soup=1', 'the new day: ' + await rows()); await page.selectOption('#dayPick', '2027-03-05'); expect(await rows() === 'Orders: 2 · Dishes: 6 =Cola=4,Pizza=2', 'an order is counted twice: ' + await rows());
});

test('cad-forge: where you can stand under a sloping roof', 'cad-forge.html', async (page) => {
  const load = roof => page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', extThk: 300, roof, walls: [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: 'w' + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext', thk: 300 })), openings: [], rooms: [], furniture: [] })) });
  const say = () => page.evaluate(() => [...document.querySelectorAll('#loftSay li b')].map(b => parseFloat(b.textContent))), near = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < .11);
  // 45°: the roof rises 1 mm for each mm from the outside of the wall. Floor 300 mm, roof 250 mm thick, so 353.6 mm straight up.
  const want = raise => { const at = h => Math.max(0, 7000 - 2 * Math.max(150, h + 300 + 353.6 - raise - 150)) / 1000 * 7.7, s = at(2000), m = at(1500); return [s, m - s, 51.6 - m, (3650 + raise - 653.6) / 1000]; };
  await load({ type: 'gable', pitch: 45, overhang: 500, ridge: 'x' }); await page.click('#loftBtn'); let r = await say(); expect(near(r, want(0)), 'without low walls: ' + r + ' / ' + want(0));
  await page.fill('#roofRaise', '800'); await page.locator('#roofRaise').blur(); r = await say(); expect(near(r, want(800)), 'with low walls: ' + r + ' / ' + want(800)); expect(await page.locator('#loft text').count() === 4, 'the lines should have their heights'); await page.click('[data-tab=materials]'); expect(/Low walls under the roof24\.9/.test((await page.textContent('#bomTable')).replace(/\s+/g, ' ')), 'the low walls are not in the list: ' + /Low walls.{0,40}/.exec(await page.textContent('#bomTable'))); await page.click('[data-tab=model]');
  await load({ type: 'gable', pitch: 15, overhang: 500, ridge: 'x' }); await page.waitForFunction(() => document.querySelector('#roofPitch').value === '15'); expect(/cannot stand upright/.test(await page.textContent('#loftSay')), 'a flat roof should have no room'); await page.click('#loftPitch'); r = await say(); expect(+await page.inputValue('#roofPitch') > 40 && r[0] >= 51.6 / 3 - .1, 'the steeper roof gives ' + r); await page.click('#undoBtn'); expect(await page.inputValue('#roofPitch') === '15', 'undo');
  await page.click('#loftBtn'); expect(await page.isHidden('#loftBox') && await page.locator('#loft').count() === 0, 'it should go away');
});

test('invoice-forge: two cars, each with its own meter, money and driving log', 'invoice-forge.html', async (page) => {
  await page.click('#tripBox > summary'); await page.click('.trip-meter summary'); await page.selectOption('#tripUnit', 'km'); const add = async o => { for (const k in o) { await page.fill('#trip' + k, o[k]); await page.locator('#trip' + k).blur(); } await page.click('#tripAdd'); };
  await add({ Date: '2026-03-02', Car: 'Volvo ABC 123', From: 'Kiruna', To: 'Luleå', A: '1000', B: '1340', Rate: '2.5' }); expect(await page.isVisible('#tripCsv') && await page.isHidden('#tripLogs'), 'one car needs one log');
  await page.fill('#tripCar', 'Van'); await page.locator('#tripCar').blur(); expect(await page.inputValue('#tripA') === '', 'the van has the meter of the Volvo'); await add({ Date: '2026-03-03', From: 'Kiruna', To: 'Abisko', Km: '95', Rate: '3' });
  await page.fill('#tripCar', 'volvo abc 123'); await page.locator('#tripCar').blur(); expect(await page.inputValue('#tripA') === '1340' && await page.inputValue('#tripRate') === '2.5', 'the Volvo should go on at its own meter'); await add({ Date: '2026-03-04', From: 'Luleå', To: 'Kiruna', B: '1680' });
  const logs = (await page.innerText('#tripLogs')).replace(/\s+/g, ' '); expect(/Van: 95 km · Trips: 1/.test(logs) && /volvo abc 123: 680 km · Trips: 2/i.test(logs) && await page.isHidden('#tripCsv'), 'the cars are ' + logs);
  const f = await downloadOf(page, () => page.click('#tripLogs button >> nth=1')), c = f.buf.toString('utf8'); expect(f.name === 'trips-2026-volvo-abc-123.csv' && /"Currency","Car"/.test(c) && !/Abisko/.test(c) && /"680","km"/.test(c), f.name + ': ' + c);
  const backup = (await downloadOf(page, () => page.click('#bookBackup'))).buf; await page.evaluate(() => localStorage.clear()); await page.reload(); await page.setInputFiles('#bookRestoreFile', { name: 'b.json', mimeType: 'application/json', buffer: backup }); await page.click('#tripBox > summary'); await page.waitForFunction(() => /Van: 95 km/.test(document.querySelector('#tripLogs').textContent));
});

test('kitchen: the money of the day, and a week side by side', 'kitchen.html', async (page) => {
  let no = 0; const order = (at, total, ...items) => ({ no: 'm' + no++, table: '4', items: items.map(x => ({ n: x[0], name: x[1] })), total, at: +new Date(at) }); await page.clock.setFixedTime(new Date('2026-12-30T18:00:00'));
  const l = [order('2026-12-30T12:00', '10,50 kr', [3, 'Soup']), order('2026-12-30T13:00', '200 kr', [3, 'Cake']), order('2026-12-30T14:00', '', [1, 'Tea'])];
  await page.evaluate(l => { localStorage.setItem('miga-kitchen-key', 'ab23'.repeat(6)); localStorage.setItem('miga-kitchen-orders', JSON.stringify({ orders: l })); localStorage.setItem('miga-kitchen-sold', JSON.stringify({ '2026-12-27': { o: 1, l: [['Cake', 2]], m: [['$#', 9, '', 1]], no: ['x'] }, '2026-12-28': { o: 1, l: [['Cake', 4], ['Soup', 1]], m: [['# kr', 1300.5, ',', 1]], no: ['y'] } })); }, l); await page.reload(); await page.click('#begin'); await page.click('#dayBtn');
  const money = async () => (await page.innerText('#dayMoney')).replace(/\s+/g, ' ').trim(); expect(await money() === 'Money: 210,50 kr From 2 of 3 orders. The others came without a sum.', 'today: ' + await money());
  await page.click('#dayView [data-v=week]'); expect(await page.isHidden('#dayList') && /^Money: 1 511,00 kr From 3 of 4/.test(await money()), 'the week: ' + await money()); // Monday to Sunday, not the last seven days
  const rows = await page.$$eval('#weekTable tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ')).join())); expect(/^,Mon 28,Tue 29,.*,Sun 3,Total$/.test(rows[0]) && rows.slice(1).join(';') === 'Cake,4,–,3,–,–,–,–,7;Soup,1,–,3,–,–,–,–,4;Tea,–,–,1,–,–,–,–,1;Orders,1,–,3,–,–,–,–,4;Money,1 300,50 kr,–,210,50 kr,–,–,–,–,1 511,00 kr', 'the table is ' + JSON.stringify(rows));
  const f = await downloadOf(page, () => page.click('#dayCsv')), c = f.buf.toString('utf8'); expect(f.name === 'sold-week-2026-12-28.csv' && /"2026-12-28","Cake","4"/.test(c) && /"2026-12-30","Money \(kr\)","210\.50"/.test(c), f.name + ': ' + c);
  await page.selectOption('#dayPick', '2026-12-21'); expect(await money() === 'Money: $9', 'the week before: ' + await money());
});

test('cad-forge: a dormer gives more height, a roof window does not', 'cad-forge.html', async (page) => {
  const load = roof => page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', extThk: 300, roof, walls: [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: 'w' + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' })), openings: [], rooms: [], furniture: [] })) });
  const stand = async () => parseFloat(await page.textContent('#loftSay li b')), gain = async () => parseFloat(/give ([\d.]+) m²/.exec(await page.textContent('#roofItems'))[1]), near = (a, b) => Math.abs(a - b) < .11;
  // 45°, the front 1 m inside the outside of the wall and 2.5 m high: its ceiling is 2950 mm over the loft floor; the slope reaches 2 m at 2653.6 mm
  await load({ type: 'gable', pitch: 45, overhang: 500, ridge: 'x', items: [{ k: 'dormer', x: 4000, y: 850, w: 3000, h: 2500 }] }); await page.click('#loftBtn'); const bare = (7000 - 2 * (2653.6 - 150)) * 7.7 / 1e3, want = 2.7 * (2.6536 - 1.15);
  expect(near(await gain(), want) && near(await stand(), bare + want), 'the dormer gives ' + await gain() + ' / ' + want + ', together ' + await stand() + ' / ' + (bare + want));
  await page.click('#addRoofWin'); expect(near(await gain(), want) && await page.locator('#loft [data-roof]').count() === 2, 'a roof window gives no height'); await page.click('[data-f=o1]'); expect(near(await gain(), want), 'the same on the other side');
  await page.fill('[data-f=w1]', '4200'); await page.locator('[data-f=w1]').blur(); expect(near(await gain(), 3.9 * 1.5036), 'wider: ' + await gain()); await page.click('#undoBtn'); expect(await page.inputValue('[data-f=w1]') === '3000', 'undo');
  await page.evaluate(() => document.querySelector('#plan').scrollIntoView({ block: 'center' })); const box = await page.locator('[data-roof="1"]').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 4 }); await page.mouse.up(); const to = await page.locator('[data-roof="1"]').boundingBox(); expect(to.x > box.x + 20 && Math.abs(to.y - box.y) < 3, 'dragging moved it from ' + box.x + ' to ' + to.x);
  await page.click('[data-tab=materials]'); const list = (await page.textContent('#bomTable')).replace(/\s+/g, ' '); expect(/Dormer1 ?pcs3000×2500 mm/.test(list) && /Roof window1 ?pcs780×1180 mm/.test(list), 'the list says ' + /Roof.{0,300}/.exec(list)); await page.click('[data-tab=drawings]'); await page.waitForTimeout(300); expect(await page.locator('#sheet polygon[fill="#cfe3ee"]').count() >= 1, 'no window in the drawing'); await page.click('[data-tab=model]');
  // on a hip roof nothing may hang beside the roof
  await page.selectOption('#roofType', 'hip'); const out = await page.evaluate(() => [...document.querySelectorAll('#loft [data-roof]')].some(p => p.getAttribute('points').split(' ').some(q => { const [x, y] = q.split(',').map(Number); return x < -160 || y < -160 || x > 8160 || y > 7160; }))); expect(!out, 'something is beside the roof');
  await page.click('[data-f=x1]'); expect(await page.locator('#loft [data-roof]').count() === 1 && !/more to stand/.test(await page.textContent('#roofItems')), 'the dormer is still there'); await page.selectOption('#roofType', 'flat'); expect(await page.isHidden('#roofAdd'), 'no dormer on a flat roof');
});

test('invoice-forge: a month of trips as a page to sign', 'invoice-forge.html', async (page) => {
  await page.fill('#bizName', 'Nord & Co'); await page.click('#tripBox > summary'); await page.selectOption('#tripUnit', 'km'); expect(await page.isHidden('#tripSign'), 'nothing to sign yet'); const add = async o => { for (const k in o) { await page.fill('#trip' + k, o[k]); await page.locator('#trip' + k).blur(); } await page.click('#tripAdd'); };
  await add({ Date: '2026-02-27', From: 'Kiruna', To: 'Narvik', Km: '180', Rate: '2' }); await add({ Date: '2026-03-02', Car: 'Volvo', From: 'Kiruna', To: 'Lulea', Why: '<b>Meeting</b>', Km: '340', Rate: '2.5' }); await add({ Date: '2026-03-09', Car: 'Van', From: 'Kiruna', To: 'Abisko', Km: '95', Rate: '3' });
  expect(await page.$$eval('#signMonth option', l => l.map(o => o.value).join()) === '2026-03,2026-02', 'the months'); await page.fill('#signName', 'Alex Berg'); const [w] = await Promise.all([page.context().waitForEvent('page'), page.click('#signBtn')]); await w.waitForSelector('.sign');
  const t = (await w.innerText('body')).replace(/\s+/g, ' '); expect(/March 2026/.test(t) && /Nord & Co/.test(t) && /Alex Berg/.test(t) && /<b>Meeting<\/b>/.test(t) && !/Narvik/.test(t) && /Van.*95 km.*Volvo.*340 km/.test(t) && /All cars together: 435 km · .*1,135/.test(t) && /approved by/.test(t), 'the page says ' + t); expect(await w.locator('.sign img').count() === 0, 'nobody signed'); await w.close();
  // signed with a finger: on the page with today's date, and gone when another month is chosen
  await page.click('#signPads summary'); const draw = async () => { await page.locator('#signDriver').scrollIntoViewIfNeeded(); const b = await page.locator('#signDriver').boundingBox(); await page.mouse.move(b.x + 20, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 90, b.y + 20, { steps: 5 }); await page.mouse.move(b.x + 120, b.y + 60, { steps: 5 }); await page.mouse.up(); }, open = async () => { const [v] = await Promise.all([page.context().waitForEvent('page'), page.click('#signBtn')]); await v.waitForSelector('.sign'); return v; };
  await draw(); let v = await open(); const q = await v.$$eval('.sign img', l => l.map(i => [i.naturalWidth > i.naturalHeight, i.parentElement.parentElement.textContent].join())); expect(q.length === 1 && /^true,.*20\d\d.*driver/.test(q[0]), 'the signature: ' + q); await v.close(); await page.click('[data-clear=signDriver]'); v = await open(); expect(await v.locator('.sign img').count() === 0, 'cleared, and still there'); await v.close();
  await draw(); await page.selectOption('#signMonth', '2026-02'); v = await open(); expect(await v.locator('.sign img').count() === 0, 'a signature must not move to another month'); await v.close();
});

test('media-convert: wind and hum go, the voice stays', 'media-convert.html', async (page) => {
  const n = 22050 * 5, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(22050, 24); b.writeUInt32LE(44100, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  const s = (i, f) => Math.sin(i / 22050 * f * 2 * Math.PI); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * s(i, 40) + 3000 * s(i, 50) + 2000 * s(i, 150) + 4000 * s(i, 1000) * (.6 + .4 * s(i, 3))), 44 + i * 2); // wind, hum, and a tone that swells like speech
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', { name: 'beach.wav', mimeType: 'audio/wav', buffer: b }); await page.selectOption('#ffMode', 'mp3');
  const level = async () => { const out = await downloadOf(page, () => page.click('#ffConvert'), 120000); return page.evaluate(async b => { const x = (await new OfflineAudioContext(1, 1, 22050).decodeAudioData(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer)).getChannelData(0); return [40, 50, 150, 1000].map(f => { let c = 0, s = 0; for (let i = 0; i < 44100; i++) { const a = (i + 30000) / 22050 * f * 2 * Math.PI; c += x[i + 30000] * Math.cos(a); s += x[i + 30000] * Math.sin(a); } return Math.hypot(c, s) / 22050; }); }, out.buf.toString('base64')); };
  const was = await level(); await page.check('#ffWind'); expect(await page.isVisible('#ffWindNote'), 'the explanation'); const now = await level(); expect(was[0] > .15 && now[0] < was[0] / 30 && now[1] < was[1] / 15 && now[2] < was[2] / 8 && Math.abs(now[3] / was[3] - 1) < .15, 'before ' + was + ', after ' + now);
  await page.click('#ffHearBtn'); await page.waitForSelector('#ffHearOut:not([hidden])', { timeout: 60000 }); const two = await page.evaluate(async () => { const l = []; for (const i of ['ffHearA', 'ffHearB']) { const x = (await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await (await fetch(document.getElementById(i).src)).arrayBuffer())).getChannelData(0); let c = 0, s = 0; for (let j = 0; j < 44100; j++) { const a = j / 22050 * 40 * 2 * Math.PI; c += x[j + 30000] * Math.cos(a); s += x[j + 30000] * Math.sin(a); } l.push(Math.hypot(c, s) / 22050); } return l; }); expect(two[0] > .15 && two[1] < two[0] / 30, 'the two samples: ' + two);
  await page.setInputFiles('#ffFile', path.join(FIX, 'clip-long.mp4')); expect(await page.isHidden('#ffHearOut'), 'the samples of the old file');
  await page.selectOption('#ffMode', 'gif'); expect(await page.isHidden('#ffHear') && await page.isHidden('#ffWindRow'), 'a GIF has no sound');
}, { timeout: 180000 });

test('media-convert: a loud and a quiet clip come out equally loud', 'media-convert.html', async (page) => {
  const tone = loud => { const n = 22050 * 3, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(22050, 24); b.writeUInt32LE(44100, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 22050 * 1000 * 2 * Math.PI) * loud), 44 + i * 2); return b; };
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', [['loud', 24000], ['quiet', 1500], ['silent', 0]].map(x => ({ name: x[0] + '.wav', mimeType: 'audio/wav', buffer: tone(x[1]) }))); await page.selectOption('#ffMode', 'mp3'); await page.check('#ffJoin'); await page.check('#ffEven');
  const out = await downloadOf(page, () => page.click('#ffConvert'), 240000), r = await page.evaluate(async b => { const x = (await new OfflineAudioContext(1, 1, 22050).decodeAudioData(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer)).getChannelData(0), at = t => { let s = 0; for (let i = 0; i < 22050; i++) s += x[Math.floor(t * 22050) + i] ** 2; return Math.sqrt(s / 22050); }; return [at(1), at(4), at(7.5)]; }, out.buf.toString('base64'));
  expect(r[0] > .08 && r[0] < .3 && Math.abs(r[0] / r[1] - 1) < .15 && r[2] < .002, 'loud, quiet and silent come out as ' + r);
}, { timeout: 180000 });

test('cad-forge: furniture under the roof, and what does not fit there', 'cad-forge.html', async (page) => {
  const W = (id, x1, y1, x2, y2) => ({ id, x1, y1, x2, y2, t: 300, kind: 'ext' }), P = (id, type, x, y, w, d, h) => ({ id, type, x, y, w, d, h, rot: 0, free: 1 }); // 8 × 7 m, 45°: the middle is high, the sides are low
  await page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'T', roof: { type: 'gable', pitch: 45, overhang: 500, ridge: 'x', loft: [P('a', 'bed160', 2500, 3500, 1600, 2000, 500), P('b', 'own', 6000, 3500, 1000, 600, 2000), P('s', 'stairs', 4000, 3500, 900, 3000, 2700), { type: 'nothing', x: 1, y: 1 }] }, walls: [W('a', 0, 0, 8000, 0), W('b', 8000, 0, 8000, 7000), W('c', 8000, 7000, 0, 7000), W('d', 0, 7000, 0, 0)], openings: [], rooms: [], furniture: [P('z', 'sofa3', 3000, 1500, 2200, 900, 800)] })) });
  const at = (x, y) => page.evaluate(([x, y]) => { const s = document.querySelector('#plan'); s.scrollIntoView({ block: 'center' }); const m = s.getScreenCTM(); return [x * m.a + m.e, y * m.d + m.f]; }, [x, y]), fit = () => page.innerText('#loftFit'), saved = async () => JSON.parse((await downloadOf(page, () => page.click('#saveJsonBtn'))).buf);
  await page.waitForTimeout(300); await page.click('#loftBtn'); expect(/All the furniture fits/.test(await fit()), 'both stand in the middle: ' + await fit());
  await page.mouse.move(...await at(6000, 3500)); await page.mouse.down(); await page.mouse.move(...await at(6000, 1200), { steps: 6 }); await page.mouse.up(); expect(/2000 mm high there, and there are only \d{2,3} mm/.test(await fit()), 'a cupboard under the slope: ' + await fit());
  await page.click('#loftFit [data-piece]'); await page.fill('#pFH', '350'); await page.locator('#pFH').blur(); expect(/All the furniture fits/.test(await fit()), 'a low one fits: ' + await fit());
  await page.click('#loftPut'); await page.click('#furniturePick button >> nth=0'); await page.mouse.click(...await at(4800, 4200)); let j = await saved(); expect(j.roof.loft.length === 3 && j.furniture.length === 1 && !j.roof.loft.some(f => /stairs/.test(f.type)), 'up there ' + j.roof.loft.length + ', downstairs ' + j.furniture.length);
  await page.keyboard.press('Delete'); j = await saved(); expect(j.roof.loft.length === 2 && j.furniture.length === 1, 'only the new piece should go'); await page.click('.tab[data-tab=materials]'); expect(/Double bed/.test(await page.textContent('#tabMaterials')), 'the bed is not in the list'); await page.locator('.tab').first().click();
  await page.click('#loftBtn'); await page.mouse.click(...await at(3000, 1500)); await page.waitForSelector('#pFH'); expect(await page.inputValue('#pFH') === '800' && await page.isHidden('#loftFur'), 'downstairs you get the sofa again');
});

test('coloring-forge: a printed list of who has which piece', 'coloring-forge.html', async (page) => {
  await page.click('[data-tab=maze]'); await page.click('#mazeMake'); await page.waitForSelector('#wallBtn:enabled');
  await page.evaluate(() => { ColoringWall.host = (x, o) => { const s = x.lines || x.cv, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); c.film = []; c.kids = [{ name: 'Ada', parts: [[0, 0, .5, .5], [.5, .5, .5, .5]] }]; c.tiles = [{ name: 'Ada', done: true, part: [0, 0, .5, .5] }, { name: '<b>Bo</b>', done: false, part: [.5, 0, .5, .5] }, { name: '', done: false, part: [0, .5, .5, .5] }, { name: 'ada', done: true, part: [.5, .5, .5, .5] }]; o.done(c); }; });
  await page.click('#wallBtn'); await page.click('#certBtn'); await page.fill('#certNames input', 'Ada B.'); const [w] = await Promise.all([page.context().waitForEvent('page'), page.click('#certList')]); await w.waitForSelector('ol'); const l = (await w.$$eval('li', a => a.map(x => x.innerText.replace(/\s+/g, ' ').trim()))).join('|');
  expect(l === '1 Ada B. ✓ finished|2 <b>Bo</b> ☐ not finished|3 nobody yet ______________|4 Ada B. ✓ finished', 'the list says ' + l); expect(/2 of 4 pieces finished/.test(await w.innerText('p')) && await w.locator('.pic span').count() === 4 && await w.$eval('.pic img', i => i.naturalWidth > 200), 'the picture with the numbers'); await w.close();
});

test('kitchen: the busiest hours, for planning who works when', 'kitchen.html', async (page) => {
  let no = 0; const order = at => ({ no: 'h' + no++, table: '4', items: [{ n: 1, name: 'Soup' }], total: '', at: +new Date(at) }); await page.clock.setFixedTime(new Date('2027-01-02T00:30:00')); // Friday evening goes on after midnight
  const l = ['18:05', '19:10', '19:20', '19:50'].map(t => order('2027-01-01T' + t)).concat(order('2027-01-02T00:10'));
  await page.evaluate(l => { localStorage.setItem('miga-kitchen-key', 'ab23'.repeat(6)); localStorage.setItem('miga-kitchen-orders', JSON.stringify({ orders: l })); localStorage.setItem('miga-kitchen-sold', JSON.stringify({ '2026-12-20': { o: 9, l: [['Soup', 9]] }, '2026-12-28': { o: 2, l: [['Soup', 2]], h: { 12: 1, 19: 1 } } })); }, l); await page.reload(); await page.click('#begin'); await page.click('#dayBtn'); await page.click('#dayView [data-v=hours]');
  const rows = async () => page.$$eval('#hourList li', l => l.map(r => r.firstChild.textContent.replace(/\s+/g, ' ').replace(/ – .*/, '') + '=' + r.lastChild.textContent)); let r = await rows();
  expect(r.length === 13 && r[0] === '12 PM=0.5' && r[6] === '6 PM=0.5' && r[7] === '7 PM=2' && r[12] === '12 AM=0.5', 'the hours are ' + r); expect(/Busiest: 7.PM–8.PM · 3.5 orders on a usual day · Days counted: 2/.test(await page.textContent('#daySum')), await page.textContent('#daySum'));
  await page.selectOption('#dayPick', '5'); r = await rows(); expect(r.length === 7 && r[1] === '7 PM=3' && /Days counted: 1/.test(await page.textContent('#daySum')), 'only Friday: ' + r); const f = await downloadOf(page, () => page.click('#dayCsv')); expect(f.name === 'busiest-hours-fri.csv' && /"19:00","3.00"/.test(f.buf.toString()), f.name + ' ' + f.buf);
  await page.click('#dayView [data-v=day]'); expect(await page.isHidden('#hourList') && /Orders: 5/.test(await page.textContent('#daySum')), 'back to one day'); await page.click('#dayView [data-v=week]'); expect(await page.isVisible('#weekTable') && await page.isHidden('#hourList'), 'and to the week');
});

test('cad-forge: a cut through the house with the heights', 'cad-forge.html', async (page) => {
  const W = (id, x1, y1, x2, y2, kind) => ({ id, x1, y1, x2, y2, kind: kind || 'ext' }); // 8 × 7 m, 45° with the ridge along x; a wall in the middle
  const load = (roof, extra) => page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'T', roof, walls: [W('a', 0, 0, 8000, 0), W('b', 8000, 0, 8000, 7000), W('c', 8000, 7000, 0, 7000), W('d', 0, 7000, 0, 0), W('e', 5000, 0, 5000, 7000, 'int')], openings: [], rooms: [{ x: 2000, y: 3500, name: 'Kitchen' }, { x: 6500, y: 3500, name: 'Studio' }], furniture: [], ...extra })) });
  await load({ type: 'gable', pitch: 45, overhang: 500, ridge: 'x' }); await page.click('.tab[data-tab=drawings]'); expect(await page.isHidden('#cutBox') && /FRONT ELEVATION/.test(await page.textContent('#sheet')), 'the usual sheet first'); await page.selectOption('#elevSel', 'cut');
  let t = await page.$$eval('#sheet text', l => l.map(x => x.textContent)); const top = Math.round(7300 / 2 - 300 - 250 * Math.SQRT2) / 1000; // the ridge above the wall top, less the floor and the thickness of the roof
  expect(['Kitchen', 'Studio', '4.79 m', '2.79 m', '6.70 m', '2.70 m', top.toFixed(2) + ' m'].every(x => t.includes(x)) && t.some(x => /^SECTION A–A/.test(x)) && t.some(x => /^SECTION B–B/.test(x)) && !t.some(x => /ELEVATION/.test(x)), 'wanted ' + top.toFixed(2) + ' in ' + t.join('|'));
  const wide = t.filter(x => /↔/.test(x)); expect(wide.some(x => Math.abs(+/↔ ([\d.]+)/.exec(x)[1] - 2 * (top - 2)) < .05) && wide.some(x => /7\.70/.test(x)), 'as wide as you can stand: ' + wide); expect(await page.locator('#sheet .cut-line').count() === 2, 'the cuts are not on the plan');
  const at = () => page.$eval('#sheet .cut-line path', p => p.getAttribute('d')); const was = await at(); await page.fill('#cutA', '90'); expect(await at() !== was && (await page.$$eval('#sheet text', l => l.map(x => x.textContent).join('|'))).includes('Studio'), 'the cut does not move');
  for (const type of ['hip', 'shed', 'flat', 'none']) { await load({ type, pitch: 30, overhang: 400 }, { other: { walls: [W('u1', 0, 0, 8000, 0), W('u2', 8000, 0, 8000, 7000), W('u3', 8000, 7000, 0, 7000), W('u4', 0, 7000, 0, 0)], openings: [], rooms: [], furniture: [] } }); await page.click('.tab[data-tab=drawings]'); const s = await page.$eval('#sheet', x => x.innerHTML); expect(/SECTION B–B/.test(s) && /UPPER FLOOR PLAN/.test(s) && !/NaN|undefined|Infinity/.test(s), 'a broken drawing with the roof ' + type); }
  const f = await downloadOf(page, () => page.click('#dlSvgBtn')); expect(/SECTION A–A/.test(f.buf.toString()), 'the file is without the cut');
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; }); expect(await page.evaluate(() => { const s = document.querySelector('#sheet').getBoundingClientRect(); return [...document.querySelectorAll('#sheet > text')].every(t => t.getBoundingClientRect().left >= s.left); }), 'in Arabic the words stand outside the paper');
});

test('invoice-forge: the customer signs a quote on the phone, for exactly these sums', 'invoice-forge.html', async (page) => {
  const doc = () => page.evaluate(() => InvoiceForge.doc().body), draw = async () => { await page.locator('#custPad').scrollIntoViewIfNeeded(); const b = await page.locator('#custPad').boundingBox(); await page.mouse.move(b.x + 20, b.y + 50); await page.mouse.down(); await page.mouse.move(b.x + 120, b.y + 20, { steps: 5 }); await page.mouse.move(b.x + 200, b.y + 70, { steps: 5 }); await page.mouse.up(); };
  await page.selectOption('#docType', 'Quote'); await page.fill('.i-desc', ''); await page.click('#custSign'); expect(await page.isHidden('#custBox') && await page.textContent('#custState') !== '', 'an empty quote can be signed'); await page.fill('#bizName', 'Nord & Co'); await page.fill('#clientName', 'Sam Lind'); await page.fill('.i-desc', '<b>Paint</b> the hall'); await page.fill('.i-rate', '480'); await page.click('#custSign');
  const t = (await page.innerText('#custDoc')).replace(/\s+/g, ' '); expect(/Nord & Co Sam Lind <b>Paint<\/b> the hall \$480\.00 Total: \$480\.00/.test(t) && await page.inputValue('#custName') === 'Sam Lind', 'the customer reads ' + t); await page.click('#custOk'); expect(/box first/.test(await page.textContent('#custSay')), 'done without a signature'); await draw(); await page.click('#custOk');
  expect(/Signed by Sam Lind/.test(await page.textContent('#custState')) && /Accepted by the customer.*data:image\/png.*Sam Lind · /.test(await doc()), 'the signature is not on the quote'); const f = await downloadOf(page, () => page.click('#pdfBtn'), 60000); expect(f.buf.slice(0, 4).toString() === '%PDF', 'no PDF'); await page.waitForTimeout(1800); expect(/Accepted by/.test(await doc()), 'gone after the download, so it cannot be printed too'); const number = await page.inputValue('#docNumber');
  await page.fill('.i-rate', '580'); expect(!/Accepted by/.test(await doc()) && /changed after the signature/.test(await page.textContent('#custState')) && await page.isHidden('#custDel'), 'another price, and still signed'); expect(await page.inputValue('#docNumber') !== number, 'the changed quote needs a number of its own');
  await page.click('#custSign'); await draw(); await page.click('#custOk'); await page.click('#quoteToInv'); expect(!/Accepted by|Approved by/.test(await doc()), 'the signature moved to the invoice'); await page.click('#custSign'); await draw(); await page.click('#custOk'); expect(/Approved by the customer/.test(await doc()), 'an invoice'); await page.click('#custDel'); expect(!/Approved by/.test(await doc()) && await page.textContent('#custState') === '', 'removed');
});

test('media-convert: long pauses are cut out, short ones stay', 'media-convert.html', async (page) => {
  const R = 16000, n = R * 14, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  const talk = [[0, 3], [5, 7], [7.6, 9], [12, 14]]; for (let i = 0; i < n; i++) b.writeInt16LE(Math.round((talk.some(x => i / R >= x[0] && i / R < x[1]) ? 9000 * Math.sin(i / R * 6283.2) : 0) + 120 * Math.sin(i * 1.7) * Math.sin(i * .013)), 44 + i * 2); // two long pauses, one of 0.6 s, and a soft noise all the time
  await page.click('.tab[data-mode="convert"]'); await page.setInputFiles('#ffFile', { name: 'talk.wav', mimeType: 'audio/wav', buffer: b }); await page.selectOption('#ffMode', 'mp3'); expect(await page.isHidden('#ffPauseMore'), 'the choice of the length is too early'); await page.check('#ffPause');
  const parts = async f => page.evaluate(async b => { const d = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer), x = d.getChannelData(0), l = []; let on = false; for (let i = 0; i + 160 < x.length; i += 160) { let s = 0; for (let j = 0; j < 160; j++) s += x[i + j] ** 2; const q = Math.sqrt(s / 160) > .05; if (q !== on) { l.push(i / 16000); on = q; } } return [d.duration, l]; }, f.buf.toString('base64'));
  const [dur, l] = await parts(await downloadOf(page, () => page.click('#ffConvert'), 120000)), gaps = [l[2] - l[1], l[4] - l[3], l[6] - l[5]]; expect(Math.abs(dur - 9.8) < .15 && Math.abs(gaps[0] - .4) < .08 && Math.abs(gaps[1] - .6) < .06 && Math.abs(gaps[2] - .4) < .08, 'it lasts ' + dur + ' with the pauses ' + gaps); await page.waitForFunction(() => /Pauses cut out: 2\. It is 0:04\.2 shorter/.test(document.body.innerText));
  await page.selectOption('#ffPauseLen', '2'); await page.fill('#ffEnd', '8.5'); const [d2] = await parts(await downloadOf(page, () => page.click('#ffConvert'), 120000)); expect(Math.abs(d2 - 6.9) < .15, 'until 8.5 with one pause of 2 seconds shorter: ' + d2); await page.fill('#ffEnd', '2.5'); await downloadOf(page, () => page.click('#ffConvert'), 120000); await page.waitForFunction(() => /No long pauses were found/.test(document.body.innerText));
  await page.selectOption('#ffMode', 'gif'); expect(await page.isHidden('#ffPauseRow'), 'a GIF has no sound');
}, { timeout: 180000 });

test('coloring-forge: a certificate for each child after the class wall', 'coloring-forge.html', async (page) => {
  await page.click('[data-tab=maze]'); await page.click('#mazeMake'); await page.waitForSelector('#wallBtn:enabled'); expect(await page.isHidden('#certBtn'), 'certificates belong to a class wall');
  await page.evaluate(() => { ColoringWall.host = (x, o) => { const s = x.lines || x.cv, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); c.film = []; c.kids = [{ name: 'Ada', parts: [[0, 0, .5, .5]] }, { name: 'محمد', parts: [[.5, 0, .5, .5], [0, .5, .5, .5]] }, { name: 'Bo', parts: [[.5, .5, .5, .5]] }]; o.done(c); }; }); await page.click('#wallBtn'); await page.click('#certBtn');
  await page.fill('#certNames input >> nth=2', ''); await page.fill('#certFrom', 'Class 2B'); const f = await downloadOf(page, () => page.click('#certMake'), 60000), n = f.buf.toString('latin1').match(/\/Type \/Page\b(?!s)/g); expect(/^certificates-.*\.pdf$/.test(f.name) && n && n.length === 2, f.name + ' has ' + (n && n.length) + ' pages');
  await page.waitForFunction(() => /Certificates: 2/.test(document.querySelector('#certSay').textContent)); await page.fill('#certNames input >> nth=0', ''); await page.fill('#certNames input >> nth=1', ' '); await page.click('#certMake'); await page.waitForFunction(() => /at least one name/.test(document.querySelector('#certSay').textContent));
  // own heading, own words and a logo; they are still there next time
  await page.evaluate(() => { window.said = []; window.drawn = 0; const P = CanvasRenderingContext2D.prototype, f = P.fillText, d = P.drawImage; P.fillText = function (t) { said.push(String(t)); return f.apply(this, arguments); }; P.drawImage = function (i) { if (i instanceof HTMLImageElement) drawn++; return d.apply(this, arguments); }; });
  await page.fill('#certNames input >> nth=0', 'Ada'); await page.fill('#certHead', 'Well done!'); await page.fill('#certWords', 'helped to build the biggest maze our school has ever seen, and was kind to everybody'); await page.setInputFiles('#certLogo', path.join(FIX, 'small-photo.png')); await page.waitForSelector('#certLogoPic:not([hidden])'); await page.evaluate(() => { drawn = 0; said = []; }); await downloadOf(page, () => page.click('#certMake'), 60000);
  const seen = await page.evaluate(() => [said.join(' '), drawn]); expect(/Well done! Ada helped to build .* to everybody Class 2B/.test(seen[0]) && !/big picture|Certificate/.test(seen[0]) && seen[1] === 1, 'the certificate says ' + seen);
  // another border and other colours, seen in the small picture before anything is made
  const looks = () => page.evaluate(() => { const g = document.querySelector('#certShow').getContext('2d').getImageData(0, 0, 720, 30).data; const l = new Set(); for (let i = 0; i < g.length; i += 4) if (g[i] + g[i + 1] + g[i + 2] < 700) l.add([g[i] >> 5, g[i + 1] >> 5, g[i + 2] >> 5].join()); return l.size; }); await page.selectOption('#certInk', 'black'); await page.waitForTimeout(700); const plain = await looks();
  for (const e of ['stars', 'flowers', 'hearts', 'waves', 'confetti']) { await page.selectOption('#certEdge', e); await page.selectOption('#certInk', 'rainbow'); await page.waitForTimeout(500); expect(await looks() > plain + 5, e + ' has ' + await looks() + ' colours, black lines ' + plain); } await page.selectOption('#certEdge', 'none'); await page.waitForTimeout(500); expect(await looks() === 0, 'there is still a border'); await page.selectOption('#certEdge', 'stars');
  await page.reload(); await page.waitForFunction(() => document.querySelector('#certLogoPic').src.startsWith('data:image/png')); expect(await page.inputValue('#certEdge') === 'stars' && await page.inputValue('#certInk') === 'rainbow', 'the border is forgotten'); expect(await page.inputValue('#certHead') === 'Well done!' && /biggest maze/.test(await page.inputValue('#certWords')), 'the words are gone'); await page.evaluate(() => document.querySelector('#certLogoDel').click()); expect(await page.evaluate(() => !localStorage.getItem('coloring-logo')), 'the logo is still kept');
});

test('cad-forge: floor above the first steps, with enough head room', 'cad-forge.html', async (page) => {
  const box = k => [[0, 0, 8000, 0], [8000, 0, 8000, 7000], [8000, 7000, 0, 7000], [0, 7000, 0, 0]].map((a, i) => ({ id: k + i, x1: a[0], y1: a[1], x2: a[2], y2: a[3], kind: 'ext' }));
  const area = l => Math.abs(l.reduce((t, p, i) => { const q = l[(i + 1) % l.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2e6;
  for (const f of [{ type: 'stairs', w: 900, d: 4000 }, { type: 'stairsL', w: 2600, d: 3000 }, { type: 'stairsU', w: 2000, d: 3000 }]) {
    await page.setInputFiles('#openJsonInput', { name: 'h.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'cad-forge', version: 1, name: 'S', walls: box('a'), openings: [], rooms: [], furniture: [Object.assign({ id: 's1', x: 4000, y: 3500, rot: 90, h: 2700, flip: 1 }, f)], other: { walls: box('b'), openings: [], rooms: [], furniture: [] }, level: 0 })) }); await page.waitForTimeout(250);
    await page.click('[data-tool=select]'); await page.evaluate(() => document.querySelector('#plan').scrollIntoView({ block: 'center' }));
    const at = await page.evaluate(f => { const s = document.querySelector('#plan'), k = s.getScreenCTM(), p = CadFurniture.stairs(Object.assign({ x: 4000, y: 3500, rot: 90, h: 2700, flip: 1 }, f), true).steps[1], m = p.reduce((a, c) => [a[0] + c[0] / p.length, a[1] + c[1] / p.length], [0, 0]); return { x: m[0] * k.a + k.e, y: m[1] * k.d + k.f }; }, f); await page.mouse.click(at.x, at.y);
    const line = () => page.evaluate(() => [...document.querySelectorAll('.stair-check li')].pop().textContent), floor = async () => { await page.click('[data-tab=materials]'); const t = await page.textContent('#bomTable'); await page.click('[data-tab=model]'); return +/Floor boards 22 mm[\d.]+m²([\d.]+) m²/.exec(t)?.[1] || t; }; expect(/✓ Head room over the steps: 2700 mm/.test(await line()), f.type + ': ' + await line()); const before = await floor();
    await page.click('#pMost'); const cover = +await page.inputValue('#pCover'), mm = +/: (\d+) mm/.exec(await line())[1]; expect(cover >= 500 && cover % 50 === 0 && mm >= 2000 && mm < 2060 && /✓/.test(await line()), f.type + ': ' + cover + ' mm of floor leaves ' + mm);
    const now = await floor(), step = await page.evaluate(f => { const e = CadFurniture.stairs(f).enter; return Math.hypot(e[0][0] - e[1][0], e[0][1] - e[1][1]); }, f); expect(typeof now === 'number' && Math.abs(now - before - cover * step / 1e6) < .06, f.type + ': the floor went from ' + before + ' to ' + now);
    await page.click('#floor1'); const rail = await page.evaluate(([f, c]) => { const o = CadFurniture.stairs(Object.assign({}, f, { cover: c })); return o.open.length >= 3 && o.rails.length === CadFurniture.stairs(f).rails.length && o.holes.length; }, [f, cover]); expect(rail && await page.locator('#plan .railing').count() >= 3, f.type + ': no railing where the floor ends'); await page.click('#floor0');
    await page.mouse.click(at.x, at.y); await page.fill('#pCover', String(cover + 300)); await page.locator('#pCover').blur(); expect(/⚠/.test(await line()) && /too little head room/.test(await page.textContent('#props')), f.type + ': too low, but no warning'); await page.click('#undoBtn');
  }
  const again = JSON.parse((await downloadOf(page, () => page.click('#saveJsonBtn'))).buf); expect(again.furniture[0].cover >= 500, 'it is not in the project file');
});

test('invoice-forge: your usual trips take two taps', 'invoice-forge.html', async (page) => {
  await page.click('#tripBox summary'); const add = async o => { for (const k in o) await page.fill('#trip' + k, o[k]); await page.click('#tripAdd'); }; await page.selectOption('#tripUnit', 'km'); expect(await page.isHidden('#tripUsual'), 'nothing is usual yet');
  await add({ From: 'Home', To: '<b>Office</b>', Why: 'Work', Km: '12.5', Rate: '2' }); await add({ From: 'Office', To: 'Client A', Km: '40' }); await add({ From: 'home', To: '<b>office</b> ', Km: '12.5' });
  expect(await page.locator('#tripPicks button').count() === 2 && /^home → <b>office<\/b> 12\.5 km$/.test(await page.textContent('#tripPicks button')), 'the first is ' + await page.textContent('#tripPicks')); expect(await page.locator('#tripPlaces option').count() === 4, 'places: ' + await page.locator('#tripPlaces option').count());
  await page.click('#tripPicks button'); await page.click('#tripAdd'); expect(/Trips: 4/.test(await page.textContent('#tripTotal')) && /77\.5 km/.test(await page.textContent('#tripTotal')), 'two taps give ' + await page.textContent('#tripTotal'));
  await page.fill('#tripFrom', 'client a'); await page.fill('#tripTo', 'Office'); expect(await page.inputValue('#tripKm') === '40', 'the way back should know the distance'); await page.fill('#tripTo', 'Offic'); expect(await page.inputValue('#tripKm') === '', 'an unknown place has no distance'); await page.fill('#tripKm', '99'); await page.fill('#tripTo', 'Office'); expect(await page.inputValue('#tripKm') === '99', 'your own number must stay');
  await page.reload(); await page.click('#tripBox summary'); expect(await page.locator('#tripPicks button').count() === 2, 'they are gone after a reload');
});

test('media-convert: text over a clip and a photo, and over a single video', 'media-convert.html', async (page) => {
  // how many white letters are in the lower and the upper third of the film, at a time
  const white = (b, t) => page.evaluate(async ([b, t]) => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'video/mp4' })); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); v.currentTime = t; await new Promise(ok => { v.onseeked = ok; }); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, r = [0, 0, c.width, c.height]; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) { const y = i / 4 / c.width / c.height; if (y > .66) r[0]++; else if (y < .34) r[1]++; } return r; }, [b.toString('base64'), t]);
  await page.click('.tab[data-mode="convert"]'); await page.selectOption('#ffWidth', '640'); await page.setInputFiles('#ffFile', path.join(FIX, 'clip.mp4')); const plain = await white((await downloadOf(page, () => page.click('#ffConvert'), 240000)).buf, .5);
  await page.fill('#ffTextRow [data-text=text]', 'GOAL for the blue team'); const one = await white((await downloadOf(page, () => page.click('#ffConvert'), 240000)).buf, .5); expect(one[0] > plain[0] + 400 && Math.abs(one[1] - plain[1]) < 300 && one[2] === plain[2] && one[3] === plain[3], 'one video: ' + plain + ' → ' + one);
  await page.setInputFiles('#ffFile', [path.join(FIX, 'clip.mp4'), path.join(FIX, 'small-photo.png')]); await page.selectOption('#ffFade', ''); await page.click('.ff-cut >> nth=0'); await page.fill('.ff-part [data-text=text]', 'FIRST HALF HERE'); await page.fill('[data-part=to]', '2'); await page.selectOption('.ff-part [data-text=where]', 'top'); await page.waitForSelector('.ff-see canvas:visible'); await page.click('.ff-cut >> nth=0');
  await page.click('.ff-cut >> nth=1'); await page.fill('.ff-part [data-text=text]', 'The team with the cup'); await page.selectOption('.ff-part [data-text=secs]', '3'); await page.click('.ff-cut >> nth=1'); expect(/“The team with the cup”/.test(await page.textContent('.ff-row >> nth=1')), 'the row does not show the text');
  const film = (await downloadOf(page, () => page.click('#ffConvert'), 240000)).buf, a = await white(film, 1), p = await white(film, 3), late = await white(film, 5.6); expect(a[1] > plain[1] + 400 && p[0] > late[0] + 400, 'clip ' + a + ', photo ' + p + ', later ' + late);
  await page.selectOption('#ffMode', 'mp3'); await page.waitForTimeout(100); expect(await page.locator('.ff-cut').count() === 1, 'a photo has no text in a sound file');
}, { timeout: 300000 });

// ---------- Speak Forge: tones, and the connector for a visitor's own AI ----------
/* cloudflare-worker/ai-practice.js in Node, with its storage in memory. */
async function aiPractice() {
  const src = fs.readFileSync(path.join(ROOT, 'cloudflare-worker', 'ai-practice.js'), 'utf8'), mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64')), all = new Map();
  const env = { PRACTICE: { idFromName: n => n, get: n => { if (!all.has(n)) { const m = new Map(); all.set(n, new mod.PracticeBox({ storage: { get: async k => m.has(k) ? structuredClone(m.get(k)) : undefined, put: async (k, v) => { m.set(k, structuredClone(v)); }, deleteAll: async () => m.clear(), setAlarm: async () => {}, deleteAlarm: async () => {} } })); } return { fetch: (u, o) => all.get(n).fetch(new Request(u, o)) }; } } };
  const call = (p, o) => mod.default.fetch(new Request('https://ai.test' + p, o), env);
  const rpc = async (method, params) => (await call('/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json();
  return { mod, call, rpc, tool: async (name, args) => { const r = (await rpc('tools/call', { name, arguments: args })).result; return r.isError ? { error: r.content[0].text } : r.structuredContent; } };
}
/* A microphone that hears a hummed line (1–5 scale) instead of a person. */
const HUM = () => {
  window.__AI_PRACTICE_URL = 'https://ai.test'; window.hum = { line: [3, 3], s: 0.45 };
  navigator.mediaDevices.getUserMedia = async () => { const c = new AudioContext(); await c.resume(); const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), d = c.createMediaStreamDestination(), t = c.currentTime + 0.5, { line, s } = window.hum; o.type = 'sawtooth'; lp.frequency.value = 900; o.connect(lp); lp.connect(g); g.connect(d); g.gain.value = 0; line.forEach((v, i) => { const f = 130 * 2 ** ((v - 3) * 2.3 / 12), T = t + s * i / (line.length - 1); if (i) o.frequency.linearRampToValueAtTime(f, T); else o.frequency.setValueAtTime(f, T); }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.03); g.gain.setValueAtTime(0.3, t + s - 0.04); g.gain.linearRampToValueAtTime(0, t + s); o.start(); return d.stream; };
};
async function sayTone(page, nth, line) {
  await page.click('#tnList button:nth-child(' + nth + ')'); await page.evaluate(l => { window.hum = { line: l, s: 0.45 }; }, line); await page.click('#tnSay');
  await page.waitForSelector('#tnResult:not([hidden])', { timeout: 10000 }); return { score: +await page.textContent('#tnScore'), title: await page.textContent('#tnTitle') };
}
let practice = null;
const withPractice = async ctx => { practice = await aiPractice(); await ctx.addInitScript(HUM); await ctx.route('https://ai.test/**', async r => { const q = r.request(), u = new URL(q.url()), a = await practice.call(u.pathname + u.search, { method: q.method(), headers: { Origin: 'https://migabuilder.com' }, body: q.postData() || undefined }); await r.fulfill({ status: a.status, headers: Object.assign(Object.fromEntries(a.headers), { 'access-control-allow-origin': '*' }), body: await a.text() }); }); };

test('speak-forge: every tone line is recognised as itself, at any voice height, and a wrong tone is named', 'speak-forge.html', async (page) => {
  const bad = await page.evaluate(() => { const E = ToneEngine, out = []; for (const [k, L] of Object.entries(ToneData).flatMap(([k, L]) => [[k, L], ...Object.entries(L.per || {}).map(([s, p]) => [k + ' ' + s, Object.assign({}, L, p)])])) { for (const [n, ws] of Object.entries(L.sets)) for (const w of ws) if (!((L.per || {})[n] || {}).tones && !L.tones[w[3]] && !k.includes(' ') || ((L.per || {})[n] || {}).tones && !L.per[n].tones[w[3]]) out.push(k + ' ' + w[0]); if (k === 'id' || !L.tones.fall) for (const t in L.tones) for (const hz of [95, 210]) { const sr = 48000, n = sr * 0.5, x = new Float32Array(sr), sh = E.shape(L.tones[t].shape); let ph = 0; for (let i = 0; i < n; i++) { const q = i / n * 23, a = Math.floor(q), s = sh[a] + ((sh[a + 1] ?? sh[a]) - sh[a]) * (q - a); ph += hz * 2 ** (s / 12) / sr; x[i + 9000] = 0.2 * (Math.sin(6.283 * ph) + 0.5 * Math.sin(12.566 * ph) + 0.3 * Math.sin(18.85 * ph)); } const c = E.contour(E.track(x, sr), L.kind !== 'tone'), j = c && E.judge(c, L.tones, t, hz, { level: L.level }); if (!j || !j.right) out.push(k + ' ' + t + ' ' + hz + ' → ' + (j && j.heard)); } } return out; });
  expect(!bad.length, 'not recognised: ' + bad.join(', '));
  const one = await page.evaluate(() => { const E = ToneEngine, say = (l, sys, want) => E.judge({ st: E.shape(l), ms: 400 }, sys, want, 100, {}), vi = ToneData.vi.tones; return [say([5, 1], { x: { shape: [1, 5] } }, 'x').right, say([1, 5], { x: { shape: [1, 5] } }, 'x').right, say(vi.sac.shape, vi, 'nga').twin, say(vi.sac.shape, vi, 'hoi').right]; });
  const ref = await page.evaluate(() => { const E = ToneEngine, T = ToneData.zh.tones, h = {}; for (const t of ['t1', 't2', 't4']) h[t] = [E.implied({ st: E.shape(T[t].shape).map(v => v + 12 * Math.log2(1.6)) }, T[t])]; return [E.settle(200, h), E.settle(200, { t1: [160, 160, 160] })]; });
  expect(Math.abs(ref[0] - 160) < 1 && ref[1] === 200, 'the normal pitch is not corrected as it should: ' + ref);
  const odd = await page.evaluate(() => { const E = ToneEngine, T = ToneData.th.tones, say = (l, up) => ({ st: E.shape(l).map(v => v + (up || 0) + E.st(130, 100)), ms: 400 }); return [E.doubt(say([1, 1, 7, 7, 0]), 130, T.mid), E.doubt(say([3, 3, 3], -7), 130, T.mid), E.doubt(say(T.falling.shape), 130, T.rising), E.teaches(say([6, 6, 6, 6, 0]), 130, T.rising), E.teaches(say(T.mid.shape, 2), 130, T.mid), E.normal([...Array(30).fill(110), ...Array(30).fill(230)])]; });
  expect(JSON.stringify(odd) === '["mixed","far","",false,true,0]', 'a garbled recording is judged as a voice: ' + JSON.stringify(odd));
  expect(JSON.stringify(one) === '[false,true,"sac",false]', 'a lone line or a twin tone is judged wrongly: ' + JSON.stringify(one));
  await page.click('[data-tab=tone]'); expect(await page.isVisible('#tnVoiceCard'), 'it does not ask for the normal pitch first');
  await page.evaluate(() => { window.hum = { line: [3, 3], s: 2.5 }; }); await page.click('#tnVoice'); await page.waitForFunction(() => /Ready/.test(document.getElementById('tnHeard').textContent)); expect(/13\d Hz|12\d Hz/.test(await page.textContent('#tnVoiceInfo')), await page.textContent('#tnVoiceInfo'));
  const good = await sayTone(page, 5, [2, 1.4, 1.5, 2.7, 4.3]), wrong = await sayTone(page, 5, [4, 4.8, 4.2, 2.6, 1.3]); expect(good.score >= 85, 'a rising tone got ' + good.score); expect(wrong.score < 50 && /Falling/.test(wrong.title), 'a falling tone got ' + wrong.score + ' ' + wrong.title);
}, { setup: ctx => ctx.addInitScript(HUM) });

test('speak-forge: Japanese scores words in any spelling, shows the drop inside a word without a verdict, and hears a question', 'speak-forge.html', async (page) => {
  const r = await page.evaluate(() => { const s = (a, b) => SpeakForge.score(a, b, 'ja-JP').score; return [s('ありがとう', '有難う'), s('ビール', 'びーる'), s('わかりません。', '分かりません'), s('おばあさん', 'おばさん'), s('駅はどこですか。', '駅はどこですか'), s('水', '猫')]; });
  expect(r[0] === 100 && r[1] === 100 && r[2] === 100 && r[4] === 100 && r[3] < 100 && r[5] === 0, 'Japanese scores: ' + r);
  await page.selectOption('#langSel', 'ja-JP'); expect((await page.$$eval('#setSel option', o => o.map(x => x.textContent))).join() === 'Basics,Tricky sounds,Sentences', 'the Japanese sets are missing');
  await page.click('[data-tab=ear]'); expect(await page.locator('#pairBtns button').count() === 2, 'no Japanese sound pairs');
  await page.click('[data-tab=own]'); await page.fill('#ownText', '今日は寒いです。行きますか？はい。'); await page.click('#ownUse'); expect(await page.locator('#items button').count() === 3, 'Japanese sentences without spaces are not split');
  await page.evaluate(() => localStorage.setItem('toneVoice', '130')); await page.reload(); await page.click('[data-tab=tone]'); await page.selectOption('#tnLang', 'ja');
  const pick = async set => { await page.selectOption('#tnSet', set); };
  await pick('Everyday words'); const hl = [4, 4.9, 3.6, 2, 1.2], lh = [2, 2.4, 3.6, 3.8, 3.7];
  const good = await sayTone(page, 1, hl), bad = await sayTone(page, 1, lh), up = await sayTone(page, 2, lh); expect(good.score >= 85 && up.score >= 85, 'right words got ' + good.score + ' and ' + up.score); expect(bad.score < 50 && /Low, then high/.test(bad.title), 'a wrong melody got ' + bad.score + ' ' + bad.title);
  await pick('Up, then down'); const mid = await sayTone(page, 1, [2, 3.2, 4.3, 3, 1.3]); expect(mid.title === 'Compare the two lines.' && mid.score === 0 && await page.textContent('#tnScore') === '', 'a guide word gets a verdict: ' + JSON.stringify(mid));
  await pick('Statement or question?'); const q = await sayTone(page, 2, [3.1, 3.5, 3, 2.9, 5]), flat = await sayTone(page, 2, [3.2, 3.9, 3.4, 2.6, 1.4]); expect(q.score >= 85 && flat.score < 50 && /Statement/.test(flat.title), 'question: ' + JSON.stringify([q, flat]));
}, { setup: ctx => ctx.addInitScript(HUM) });

test('speak-forge: an AI connects, sends words in a language of its own, reads the pitch, and everything is deleted', 'speak-forge.html', async (page) => {
  const { mod, rpc, tool, call } = practice, ids = await page.evaluate(() => Object.fromEntries(Object.entries(ToneData).map(([k, v]) => [k, [v.name, Object.keys(v.tones).join(' ')]])));
  expect(JSON.stringify(ids) === JSON.stringify(mod.LANGUAGES), 'the connector and tone-data.js list different languages or tones');
  expect((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion === '2025-06-18' && (await rpc('tools/list')).result.tools.length === 3, 'the connector does not introduce itself');
  const s = await tool('start_practice', { language: 'lo', message: 'Two <b>words</b>', words: [{ text: 'one', expected_line: [4, 3, 2] }, { text: 'two', expected_line: [2, 1, 4] }] }); expect(/#practice=[a-z2-7]{12}$/.test(s.link), JSON.stringify(s));
  await page.evaluate(h => { localStorage.setItem('toneVoice', '130'); sessionStorage.clear(); location.hash = h; }, s.link.split('#')[1]); await page.reload(); await page.waitForSelector('#tnConsent:not([hidden])'); expect(!/practice=/.test(page.url()), 'the code stays in the address');
  expect((await tool('get_results', { code: s.code, wait_seconds: 0 })).page_open === false, 'the page talked to the AI before the visitor agreed');
  await page.click('#tnYes'); await page.waitForFunction(() => document.querySelectorAll('#tnList button').length === 2); expect(await page.textContent('#tnAiMsg') === '🤖 Two <b>words</b>', 'the message is not shown as plain text'); expect(/connected/.test(await page.textContent('#tnAiState')), 'it still waits for an AI that already sent words');
  await sayTone(page, 2, [2, 1, 4]); const r = await tool('get_results', { code: s.link, wait_seconds: 5 }); expect(r.results.length === 1 && r.results[0].text === 'two' && r.results[0].correct === true && r.results[0].said_line.length === 5, JSON.stringify(r));
  expect((await tool('send_to_page', { code: 'nope', message: 'x' })).error && (await tool('start_practice', { language: 'th', words: [{ text: 'a', tone: 't1' }] })).error, 'wrong input is accepted');
  expect((await call('/s/' + s.code, { method: 'POST', headers: { Origin: 'https://evil.test' }, body: '{}' })).status === 403, 'another site may send results');
  await page.click('#tnAiOff'); await page.waitForFunction(() => /deleted/.test(document.getElementById('tnAiErr').textContent)); expect((await tool('get_results', { code: s.code })).error, 'the results are still there');
}, { setup: withPractice });

// ---------- runner ----------
const words = process.argv.slice(2).map(w => w.toLowerCase());
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number);
const chosen = TESTS.filter(t => !words.length || words.every(w => t.name.toLowerCase().includes(w))).filter((t, i) => i % parts === part - 1);
if (!chosen.length) { console.error('No test matches: ' + words.join(' ')); process.exit(2); }

const srv = await serve();
const base = 'http://127.0.0.1:' + srv.address().port;
const { chromium } = await loadPlaywright();
const exe = process.env.CHROMIUM || (fs.existsSync('/opt/pw-browsers/chromium-1194/chrome-linux/chrome') ? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.env.IGNORE_CERTS ? ['--ignore-certificate-errors'] : []), ...(process.env.BROWSER_PROXY ? ['--proxy-server=' + process.env.BROWSER_PROXY] : [])] });

const failed = [];
for (const t of chosen) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  // Keep tests from counting as visits or calling real AI.
  await ctx.route(/migabuilder-visits|migabuilder-feedback|googletagmanager/, r => r.fulfill({ status: 204, body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const t0 = Date.now();
  try {
    if (t.setup) await t.setup(ctx);
    await page.goto(base + '/' + t.file, { waitUntil: 'load' });
    await Promise.race([
      t.run(page, ctx, base),
      new Promise((_, no) => setTimeout(() => no(new Error('timed out')), t.timeout || 120000))
    ]);
    const real = errors.filter(m => !(t.expectErrors && t.expectErrors.test(m)));
    if (real.length) throw new Error('JavaScript error: ' + real[0]);
    console.log('✓ ' + t.name + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  } catch (e) {
    failed.push(t.name);
    console.log('✗ ' + t.name + '\n    ' + String(e.message || e).split('\n')[0]);
    // What the tool itself was saying helps tell a network problem from a broken tool.
    const said = await page.evaluate(() => Array.from(document.querySelectorAll('.mp-panel,.status.show,[role=alert]')).map(n => n.innerText.trim()).filter(Boolean).join(' | ')).catch(() => '');
    if (said) console.log('    page said: ' + said.slice(0, 300));
    await tellConnections();
  }
  for (const c of browser.contexts()) await c.close(); // also the phones a failed test left open
}
await browser.close();
srv.close();
console.log('\n' + (chosen.length - failed.length) + '/' + chosen.length + ' result tests passed.');
process.exit(failed.length ? 1 : 0);
