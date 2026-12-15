/* Shared browser-side Unicode font support for pdf-lib.
   Only generic font assets are fetched; user documents are never uploaded. */
(function (global) {
  'use strict';

  const FONTKIT_URL = 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js';
  const FONT_URL = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/notosans/NotoSans%5Bwdth,wght%5D.ttf';
  let fontkitPromise = null;
  let fontBytesPromise = null;

  function loadFontkit() {
    if (global.fontkit) return Promise.resolve(global.fontkit);
    if (!fontkitPromise) {
      fontkitPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = FONTKIT_URL;
        script.async = true;
        script.onload = () => global.fontkit
          ? resolve(global.fontkit)
          : reject(new Error('The Unicode font engine did not load.'));
        script.onerror = () => {
          fontkitPromise = null;
          reject(new Error('Could not load the Unicode font engine. Check your internet connection and try again.'));
        };
        document.head.appendChild(script);
      });
    }
    return fontkitPromise;
  }

  function loadFontBytes() {
    if (!fontBytesPromise) {
      fontBytesPromise = fetch(FONT_URL).then(response => {
        if (!response.ok) throw new Error('Could not download the Unicode font.');
        return response.arrayBuffer();
      }).catch(error => {
        fontBytesPromise = null;
        throw new Error(error.message || 'Could not load the Unicode font.');
      });
    }
    return fontBytesPromise;
  }

  async function embed(doc, text) {
    const value = String(text || '');
    if (![...value].some(char => char.codePointAt(0) > 0xFF)) {
      return doc.embedFont(PDFLib.StandardFonts.Helvetica);
    }

    // pdf-lib does not perform complex-script shaping. Reject those scripts explicitly,
    // even if the selected font happens to contain their individual glyphs.
    const complexScript = [...value].some(char => /[\u0600-\u08FF\u0900-\u0DFF\u0E00-\u0E7F\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u{1F000}-\u{1FAFF}]/u.test(char));
    if (complexScript) {
      throw new Error('This PDF currently supports extended Latin, Greek and Cyrillic. Arabic, Indic scripts, Thai, Chinese, Japanese, Korean and emoji need additional font and text-shaping support.');
    }

    const [fontkit, bytes] = await Promise.all([loadFontkit(), loadFontBytes()]);
    const fontData = new Uint8Array(bytes);
    const parsed = fontkit.create(fontData);
    const missing = [...new Set([...value]
      .map(char => char.codePointAt(0))
      .filter(codePoint => codePoint > 0xFF && parsed.glyphForCodePoint(codePoint).id === 0))];

    if (missing.length) {
      const sample = missing.slice(0, 4).map(cp => 'U+' + cp.toString(16).toUpperCase()).join(', ');
      throw new Error('This PDF currently cannot render some characters (' + sample + '). Extended Latin, Greek and Cyrillic are supported; Arabic, Indic scripts, Thai, Chinese, Japanese, Korean and emoji need additional font/shaping support.');
    }

    doc.registerFontkit(fontkit);
    return doc.embedFont(fontData, { subset: true });
  }

  global.MigaPdfUnicode = { embed };
})(window);
