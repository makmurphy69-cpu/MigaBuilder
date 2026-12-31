/* poster-print.js — print a picture large: spread over several sheets of paper to glue together.
 *   PosterPrint.open(canvas, { name, paper: 'a4' | 'letter' })   a small window: choose the size, get the PDF
 *   PosterPrint.plan(w, h, n, paper)   { cols, rows, pw, ph, W, H, tiles: [{ x, y, w, h, name }] } in millimetres; n sheets by n sheets
 *   PosterPrint.pdf(canvas, n, paper)  a promise of the PDF as a blob
 * Every sheet repeats a strip of its neighbour (LAP), so the sheets can be glued without a white gap. */
(function () {
  'use strict';
  const T = (s, m) => { s = window.I18N ? I18N.tr(s) : s; Object.keys(m || {}).forEach(k => { s = s.split('{' + k + '}').join(m[k]); }); return s; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const EDGE = 10, LAP = 12, LIB = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js';
  const lib = () => window.jspdf ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); });
  function plan(w, h, n, paper) {
    const P = paper === 'letter' ? [215.9, 279.4] : [210, 297], wide = w > h, pw = wide ? P[1] : P[0], ph = wide ? P[0] : P[1], iw = pw - 2 * EDGE, ih = ph - 2 * EDGE;
    const maxW = n * iw - (n - 1) * LAP, maxH = n * ih - (n - 1) * LAP, k = Math.min(maxW / w, maxH / h), W = w * k, H = h * k;
    const need = (len, one) => Math.max(1, Math.ceil((len - LAP) / (one - LAP) - 1e-6)), cols = need(W, iw), rows = need(H, ih), tiles = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = c * (iw - LAP), y = r * (ih - LAP); tiles.push({ x, y, w: Math.min(iw, W - x), h: Math.min(ih, H - y), name: String.fromCharCode(65 + r) + (c + 1), lapR: c < cols - 1, lapB: r < rows - 1 }); }
    return { cols, rows, pw, ph, W, H, tiles };
  }
  async function pdf(cv, n, paper) {
    await lib(); const p = plan(cv.width, cv.height, n, paper), k = cv.width / p.W, doc = new window.jspdf.jsPDF({ unit: 'mm', format: [p.pw, p.ph], orientation: p.pw > p.ph ? 'landscape' : 'portrait', compress: true });
    for (let i = 0; i < p.tiles.length; i++) {
      const t = p.tiles[i], d = Math.min(150 / 25.4, Math.max(k, 100 / 25.4)), c = document.createElement('canvas'); c.width = Math.round(t.w * d); c.height = Math.round(t.h * d);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(cv, t.x * k, t.y * k, t.w * k, t.h * k, 0, 0, c.width, c.height);
      if (i) doc.addPage([p.pw, p.ph], p.pw > p.ph ? 'landscape' : 'portrait');
      doc.addImage(new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92))).arrayBuffer()), 'JPEG', EDGE, EDGE, t.w, t.h, undefined, 'FAST'); c.width = c.height = 0;
      // where to cut: small marks outside the picture; the strip after them is for the glue
      doc.setDrawColor(130); doc.setLineWidth(.2); const x1 = EDGE + t.w - (t.lapR ? LAP : 0), y1 = EDGE + t.h - (t.lapB ? LAP : 0);
      [EDGE, x1].forEach(x => { doc.line(x, 3, x, 8); doc.line(x, p.ph - 8, x, p.ph - 3); }); [EDGE, y1].forEach(y => { doc.line(3, y, 8, y); doc.line(p.pw - 8, y, p.pw - 3, y); });
      doc.setFontSize(9); doc.setTextColor(110); doc.text(t.name + '  ·  ' + (i + 1) + '/' + p.tiles.length, p.pw / 2, 6.5, { align: 'center' });
    }
    return doc.output('blob');
  }
  const CSS = '.pp{border:0;border-radius:12px;padding:20px;width:min(440px,94vw);background:#fff;color:#16202b;font:16px/1.45 "IBM Plex Sans",system-ui,sans-serif}.pp::backdrop{background:rgba(10,20,32,.6)}.pp h2{margin:0 0 8px;font-size:22px;color:inherit}.pp p{margin:8px 0}.pp select,.pp button{font:inherit;min-height:44px;padding:8px 14px;border-radius:8px;border:1.5px solid #16202b;background:#fff;color:#16202b;max-width:100%}.pp select{width:100%}.pp button{cursor:pointer}.pp .go{background:#E2A63B;font-weight:700}.pp-row{display:flex;gap:8px;flex-wrap:wrap}.pp-map{display:grid;gap:3px;margin:12px auto;background-size:100% 100%;border:1px solid #9aa3ad}.pp-map i{outline:1px dashed rgba(22,32,43,.55);display:grid;place-items:center;font:600 13px system-ui;color:#16202b;text-shadow:0 0 4px #fff,0 0 4px #fff}';
  function open(cv, o) {
    o = o || {}; const big = cv.big || cv, d = document.createElement('dialog'); d.className = 'pp'; d.setAttribute('aria-label', T('Print it large'));
    if (!document.getElementById('ppCss')) { const s = document.createElement('style'); s.id = 'ppCss'; s.textContent = CSS; document.head.appendChild(s); }
    const size = n => { const p = plan(big.width, big.height, n, o.paper); return T('{n} sheets: about {w} × {h} cm', { n: p.tiles.length, w: Math.round(p.W / 10), h: Math.round(p.H / 10) }); };
    d.innerHTML = '<h2>🧱 ' + esc(T('Print it large')) + '</h2><p>' + esc(T('The picture is spread over several sheets of paper that you glue together.')) + '</p><label>' + esc(T('How large?')) + ' <select>' + [2, 3, 4, 5].map(n => '<option value="' + n + '">' + esc(size(n)) + '</option>').join('') + '</select></label><div class="pp-map" aria-hidden="true"></div><p><small>' + esc(T('Print at 100% (actual size). Cut each sheet at the small marks on the left and at the top. The strip on the right and at the bottom is for the glue.')) + '</small></p><p role="status"></p><div class="pp-row"><button type="button" class="go">' + esc(T('⬇ Download the PDF')) + '</button><button type="button" data-x>' + esc(T('Close')) + '</button></div>';
    document.body.appendChild(d); d.addEventListener('close', () => d.remove()); const sel = d.querySelector('select'), map = d.querySelector('.pp-map'), say = d.querySelector('[role=status]'), go = d.querySelector('.go');
    const thumb = document.createElement('canvas'); thumb.width = 220; thumb.height = Math.round(220 * big.height / big.width); thumb.getContext('2d').drawImage(big, 0, 0, thumb.width, thumb.height); map.style.backgroundImage = 'url(' + thumb.toDataURL('image/jpeg', .8) + ')';
    const show = () => { const p = plan(big.width, big.height, +sel.value, o.paper), w = Math.min(200, 230 * p.W / p.H); map.style.width = w + 'px'; map.style.height = w * p.H / p.W + 'px'; map.style.gridTemplate = 'repeat(' + p.rows + ',1fr)/repeat(' + p.cols + ',1fr)'; map.innerHTML = p.tiles.map(t => '<i>' + t.name + '</i>').join(''); }; sel.onchange = show; show();
    d.querySelector('[data-x]').onclick = () => d.close();
    go.onclick = async () => { go.disabled = true; say.textContent = T('Making the PDF…'); try { const b = await pdf(big, +sel.value, o.paper), a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = (o.name || 'picture') + '-large.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); say.textContent = T('The PDF is in your downloads. Lay the sheets out as A1, A2, A3 … and glue from the top left.'); } catch (e) { say.textContent = T('The PDF could not be made. Check your internet connection and try again.'); } go.disabled = false; };
    d.showModal(); return d;
  }
  window.PosterPrint = { open, plan, pdf };
})();
