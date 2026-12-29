/* table-qr.js — QR codes for the tables of a restaurant or the counter of a shop: a sheet of cards to print and cut.
 *   TableQr.address(text)                              the full web address, or '' when it is none
 *   TableQr.cards({ url, title, line, table, count })  a promise of the HTML of the sheet (count 0: eight cards without a number) */
(function () {
  'use strict';
  const LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lib = () => window.QRCode ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });
  function address(t) { t = String(t || '').trim(); if (!t) return ''; try { const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && /\.[a-z\d-]{2,}$/i.test(u.hostname) ? u.href : ''; } catch (e) { return ''; } }
  async function code(url) {
    await lib(); const box = document.createElement('div'); new QRCode(box, { text: url, width: 600, height: 600, correctLevel: QRCode.CorrectLevel.M }); const c = box.querySelector('canvas'), out = document.createElement('canvas'); out.width = out.height = 680; const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 680, 680); g.drawImage(c, 40, 40); return out.toDataURL('image/png');
  }
  async function cards(o) {
    const pic = await code(o.url), n = Math.max(0, Math.min(200, o.count | 0)), show = o.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    const card = i => '<div class="card"><h2>' + esc(o.title) + '</h2><img src="' + pic + '" alt=""><p>' + esc(o.line) + '</p>' + (n ? '<b>' + esc(o.table + ' ' + i) + '</b>' : '') + '<small>' + esc(show) + '</small></div>';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(o.title) + ' QR</title><style>@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#16202b;background:#fff}.sheet{display:grid;grid-template-columns:1fr 1fr}.card{height:69mm;border:1px dashed #9aa3ad;padding:4mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;break-inside:avoid;overflow:hidden}.card h2{font-size:15px;margin:0;max-width:100%;overflow-wrap:anywhere}.card img{width:39mm;height:39mm}.card p{margin:0;font-size:13px}.card b{font-size:18px}.card small{font-size:9px;color:#5a6672;max-width:100%;overflow-wrap:anywhere}</style></head><body><div class="sheet">' + Array.from({ length: n || 8 }, (_, i) => card(i + 1)).join('') + '</div></body></html>';
  }
  window.TableQr = { address, code, cards };
})();
