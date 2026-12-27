/* MigaPdf: turn an element on the page into an A4 PDF (jsPDF), one picture cut into pages.
 *   const pdf = await MigaPdf.fromElement(el, { margin: 12 });  // margin in mm
 *   pdf.save('file.pdf')  or  pdf.output('blob')
 * Uses html2canvas and jsPDF directly: html2pdf.js draws an empty page for elements that are
 * placed off-screen, so callers put the element behind the page (see MigaPdf.host) instead. */
(function () {
  function load(src, ready) {
    return ready() ? Promise.resolve() : new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = function () { no(new Error('Could not load the PDF maker. Check the internet connection.')); };
      document.head.appendChild(s);
    });
  }
  function libs() {
    return load('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', function () { return !!window.html2canvas; })
      .then(function () { return load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js', function () { return !!(window.jspdf && window.jspdf.jsPDF); }); });
  }
  /* A container behind the page (not off-screen) for elements that should only be drawn into the PDF. */
  function host(width) {
    var d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;width:' + (width || 794) + 'px;background:#fff;z-index:-1;pointer-events:none';
    d.setAttribute('aria-hidden', 'true');
    return d;
  }
  async function fromElement(el, opts) {
    opts = opts || {};
    await libs();
    var shot = await window.html2canvas(el, { scale: opts.scale || 2, backgroundColor: '#ffffff', useCORS: true, scrollX: 0, scrollY: -window.scrollY });
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    var M = opts.margin == null ? 12 : opts.margin, W = 210 - 2 * M, H = 297 - 2 * M, pxPerMm = shot.width / W, sliceH = Math.floor(H * pxPerMm);
    for (var y = 0, n = 0; y < shot.height; y += sliceH, n++) {
      var h = Math.min(sliceH, shot.height - y), c = document.createElement('canvas'); c.width = shot.width; c.height = h;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h); g.drawImage(shot, 0, y, shot.width, h, 0, 0, shot.width, h);
      if (n) pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg', opts.quality || 0.95), 'JPEG', M, M, W, h / pxPerMm);
    }
    return pdf;
  }
  window.MigaPdf = { fromElement: fromElement, host: host, libs: libs };
})();
