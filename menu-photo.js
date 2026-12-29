/* menu-photo.js — reads a photo of a paper menu or price list into lines the Website Builder's price list understands.
 * The text reader (Tesseract) runs in the browser: the photo is not sent anywhere.
 *   MenuPhoto.read(file, lang, say)   the text, one thing and its price on each line; say(text, percent) tells how it goes
 *   MenuPhoto.join(lines)             puts a price that stands alone in a far column back on the line it belongs to
 *                                     lines: [{ text, x0, y0, x1, y1 }] */
(function () {
  'use strict';
  const URL_ = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const LANG = { en: 'eng', sv: 'swe+eng', de: 'deu+eng', fr: 'fra+eng', es: 'spa+eng', pt: 'por+eng', ar: 'ara+eng', zh: 'chi_sim+eng', sw: 'swa+eng' };
  const PRICE = /^\s*(?:from\s|från\s|ab\s|desde\s|dès\s)?(?:[$€£¥₹]|[A-Za-z]{2,4}\.?)?\s?\d[\d .,]*(?:\s?(?:[$€£¥₹元円]|[A-Za-zł]{1,4}\.?|:-|,-))?\s*$/i;
  let worker = null, workerLang = '';
  const load = () => window.Tesseract ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = URL_; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });

  // Grey, with the shadow of a phone held over the paper taken out: every place is compared with how light the paper is around it.
  async function clean(file) {
    const b = await createImageBitmap(file), k = Math.min(2.2, 2300 / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = h; g.drawImage(b, 0, 0, w, h); const im = g.getImageData(0, 0, w, h), d = im.data, n = 32, gw = Math.ceil(w / n), gh = Math.ceil(h / n), paper = new Float32Array(gw * gh); let sum = 0;
    for (let i = 0; i < d.length; i += 4) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; d[i] = v; sum += v; }
    const dark = sum / (w * h) < 110; if (dark) for (let i = 0; i < d.length; i += 4) d[i] = 255 - d[i]; // white letters on a black board
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = []; for (let j = y * n; j < Math.min(h, y * n + n); j += 3) for (let i = x * n; i < Math.min(w, x * n + n); i += 3) v.push(d[(j * w + i) * 4]); v.sort((a, z) => a - z); paper[y * gw + x] = v[v.length * .85 | 0] || 255; }
    const soft = paper.map((v, i) => { let s = 0, m = 0; const x = i % gw, y = i / gw | 0; for (let b2 = -1; b2 < 2; b2++) for (let a = -1; a < 2; a++) if (x + a >= 0 && x + a < gw && y + b2 >= 0 && y + b2 < gh) { s += paper[(y + b2) * gw + x + a]; m++; } return s / m; });
    for (let y = 0; y < h; y++) { const fy = Math.max(0, Math.min(gh - 1, y / n - .5)), y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0; for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(gw - 1, x / n - .5)), x0 = fx | 0, x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0, p = (soft[y0 * gw + x0] * (1 - tx) + soft[y0 * gw + x1] * tx) * (1 - ty) + (soft[y1 * gw + x0] * (1 - tx) + soft[y1 * gw + x1] * tx) * ty, i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (d[i] / Math.max(60, p) - .35) * 255 / .6)); d[i + 3] = 255; } }
    g.putImageData(im, 0, 0); return c;
  }

  function join(lines) {
    const rows = lines.map(l => Object.assign({}, l, { text: l.text.replace(/\s+/g, ' ').trim() })).filter(l => l.text), out = [], alone = [];
    rows.forEach(l => (PRICE.test(l.text) ? alone : out).push(l));
    alone.forEach(p => {
      const mid = (p.y0 + p.y1) / 2, h = p.y1 - p.y0; let best = null;
      out.forEach(l => { const off = Math.abs((l.y0 + l.y1) / 2 - mid); if (l.x0 < p.x0 && !l.price && off < Math.max(h, l.y1 - l.y0) * .75 && (!best || l.x1 > best.l.x1)) best = { l, off }; }); // the nearest name to the left on the same height
      if (best) best.l.price = p.text; else out.push(p);
    });
    // Keeps the order in which the page was read (column by column) and an empty line where there is space on the paper.
    let last = null; return out.map(l => { const gap = last && l.y0 > last.y1 && l.y0 - last.y1 > (last.y1 - last.y0) * 1.3, col = last && l.y1 < last.y0; last = l; return (gap || col ? '\n' : '') + l.text.replace(/\s*(?:[.·…_]\s?){3,}\s*/g, ' ..... ').replace(/ \.{5} $/, '') + (l.price ? ' ..... ' + l.price : ''); }).join('\n');
  }

  async function read(file, lang, say) {
    const L = LANG[lang] || 'eng'; say('Getting the text reader ready (downloads once)…');
    await load(); if (worker && workerLang !== L) { await worker.terminate(); worker = null; }
    const canvas = await clean(file);
    if (!worker) { worker = await Tesseract.createWorker(L, 1, { logger: m => { if (m.status === 'recognizing text') say('Reading the menu…', Math.round(m.progress * 100)); } }); workerLang = L; }
    const r = await worker.recognize(canvas, {}, { text: true, blocks: true }), lines = [];
    (r.data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => { if (l.confidence > 35) lines.push({ text: l.text, x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 }); })));
    return lines.length ? join(lines) : String(r.data.text || '').trim();
  }
  window.MenuPhoto = { read, join, clean };
})();
