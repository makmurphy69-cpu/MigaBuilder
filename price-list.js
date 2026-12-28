/* price-list.js — turns a pasted price list (from a menu, a message or a spreadsheet) into a neat section for the Website Builder.
 * Only what was pasted is used: a line that is not understood is kept as text, never guessed.
 *   MigaPriceList.parse(text)            [{ title, note, items: [{ name, note, price }] }]
 *   MigaPriceList.section(groups, title, contact)   the <section>; contact = { href, label } or null on a page of its own, left out inside another page · addToMenu(html, slug, label)   a link in the site's menus */
(function () {
  'use strict';
  const CUR = '(?:[$€£¥₹₦₱]|US\\$|(?:kr|sek|nok|dkk|eur|euros?|usd|dollars?|gbp|ksh|kshs|kes|tzs|tsh|ugx|ngn|chf|zar|aud|cad|pln|zł|r\\$|brl|cny|rmb|元|円|درهم|ريال|aed|sar)(?![\\p{L}])\\.?|:-)';
  const NUM = '\\d{1,3}(?:[ .,\\u00a0\\u202f\']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
  const ONE = '(?:' + CUR + '\\s?(?:' + NUM + ')(?:\\s?[:,]-)?|(?:' + NUM + ')\\s?(?:[:,]-|' + CUR + ')?)';
  const FROM = '(?:(?:from|från|fr\\.?|ab|desde|dès|à partir de|a partir de|kuanzia|من|起)\\s+)?';
  const UNIT = '(?:\\s?(?:\\/|per\\s|each\\b|an?\\s(?=hour|day|night|week|month|person|piece))\\s?(?:[\\p{L}²³]+(?:\\s?[\\p{L}]+)?)?)?';
  const WORDS = '(?:free|gratis|kostenlos|gratuit|bure|免费|مجانا|on request|price on request|ask us|offert på begäran|auf anfrage|sur demande|a consultar)';
  const PRICE = '(?:' + FROM + ONE + '(?:\\s?(?:[-–—/]|to|till|bis)\\s?' + ONE + ')*' + UNIT + '|' + WORDS + ')';
  const AT_END = new RegExp('^(.*?)(\\s*(?:\\.{2,}|…+|_{2,}|[-–—:|=\\t]|\\s{2,})\\s*|\\s+)(' + PRICE + ')\\s*$', 'iu');
  const AT_START = new RegExp('^(' + PRICE + ')\\s*(?:[-–—:|\\t]\\s*|\\s+)(\\p{L}.*)$', 'iu');
  const ALONE = new RegExp('^' + PRICE + '$', 'iu'), HAS_CUR = new RegExp(CUR, 'iu'), WORD = new RegExp('^' + WORDS + '$', 'iu');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tidy = s => s.replace(/[\s.…_|:=–—-]+$/u, '').replace(/^[\s•·*–—-]+/u, '').replace(/\s+/g, ' ').trim();

  function parse(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/^\s*[•·▪*–—-]\s+/u, '').replace(/\s+$/, ''));
    // When most prices show a currency, a bare number at the end of a line ("Room 12") is not a price.
    const priced = lines.map(l => AT_END.exec(l.trim())).filter(Boolean), withCur = priced.filter(m => HAS_CUR.test(m[3])).length, strict = withCur >= priced.length / 2;
    const read = line => {
      let m = AT_END.exec(line);
      if (m && m[1].trim() && (HAS_CUR.test(m[3]) || WORD.test(m[3]) || (!strict || /[^\s]|\s{2,}/.test(m[2]) || /[.,]\d{2}$/.test(m[3])) && m[3].replace(/\D/g, '').length < 7)) return { name: tidy(m[1]), price: m[3].trim(), note: '' };
      m = AT_START.exec(line);
      return m && HAS_CUR.test(m[1]) ? { name: tidy(m[2]), price: m[1].trim(), note: '' } : null;
    };
    const groups = []; let group = null, last = null, gap = true;
    const open = title => { group = { title, note: '', items: [] }; groups.push(group); last = null; };
    lines.forEach((raw, i) => {
      // From a spreadsheet: name, description and price in cells of one row.
      const cells = raw.split('\t').map(c => c.trim()).filter(Boolean), line = raw.trim();
      if (!line) { gap = true; return; }
      if (cells.length > 1 && !group && !/\d/.test(line) && /\t/.test(lines.slice(i + 1).find(l => l.trim()) || '')) return; // the heading row of a spreadsheet
      let item = null;
      if (cells.length > 2 && ALONE.test(cells[cells.length - 1])) item = { name: tidy(cells[0]), price: cells[cells.length - 1], note: cells.slice(1, -1).join(', ') };
      else if (!/^#/.test(line)) item = read(line);
      if (item && item.name) { if (!group) open(''); group.items.push(item); last = item; gap = false; return; }
      if (ALONE.test(line) && last && !last.price) { last.price = line; gap = false; return; }
      const next = lines.slice(i + 1).find(l => l.trim()) || '', nextAlone = ALONE.test(next.trim());
      if (nextAlone && !/^#/.test(line) && !/:$/.test(line)) { if (!group) open(''); last = { name: tidy(line), price: '', note: '' }; group.items.push(last); gap = false; return; }
      const looksHeading = /^#/.test(line) || /:$/.test(line) || (line.split(/\s+/).length <= 5 && !/[.,;!]/.test(line) && !/^\p{Ll}/u.test(line) && !!read(next.trim())) || (gap && line.length < 50 && !/[.!]$/.test(line) && !!next);
      if (looksHeading) open(tidy(line.replace(/^#+\s*/, '')));
      else if (last && !gap) last.note = (last.note ? last.note + ' ' : '') + line;
      else { if (!group || group.items.length) open(''); group.note = (group.note ? group.note + ' ' : '') + line; }
      gap = false;
    });
    // A first line with nothing under it is the name of the whole list.
    const out = groups.filter((g, i) => g.items.length || g.note || (g.title && i === 0 && groups.length > 1));
    out.count = out.reduce((n, g) => n + g.items.length, 0);
    return out;
  }

  const CSS = '.mb-prices{padding:clamp(48px,7vw,80px) 20px}.mb-prices .mb-in{max-width:1000px;margin:0 auto}.mb-prices h1,.mb-prices h2.mb-top{text-align:center;margin:0 0 32px}.mb-price-grid{columns:2 380px;column-gap:48px}.mb-price-group{break-inside:avoid;margin:0 0 34px}.mb-price-grid.mb-one{columns:auto;max-width:640px;margin:0 auto}.mb-price-group>h2,.mb-price-group>h3{margin:0 0 10px;font-size:1.35rem}.mb-prices ul{list-style:none;margin:0;padding:0}.mb-prices li{padding:9px 0;margin:0;break-inside:avoid}.mb-price-row{display:flex;align-items:baseline;gap:8px}.mb-price-row i{flex:1;min-width:16px;border-bottom:1px dotted currentColor;opacity:.4}.mb-price-row b{white-space:nowrap}.mb-prices small,.mb-price-group>p{display:block;opacity:.75;font-size:.92em;margin:2px 0 0;max-width:90%}.mb-prices .mb-ask{text-align:center;margin:10px 0 0}';
  function section(groups, title, contact) {
    const page = contact !== undefined, H = page ? 'h1' : 'h2', h = page ? 'h2' : 'h3', named = groups.filter(g => g.title);
    const list = groups.filter(g => g.items.length || g.note);
    return '<section class="mb-prices" id="prices">\n<style>' + CSS + '</style>\n<div class="mb-in"><' + H + (page ? '' : ' class="mb-top"') + '>' + esc(title) + '</' + H + '>\n<div class="mb-price-grid' + (list.length < 2 ? ' mb-one' : '') + '">\n' +
      (named.length && !groups[0].items.length && !groups[0].note && groups[0].title.toLowerCase() !== title.toLowerCase() ? '<div class="mb-price-group"><p>' + esc(groups[0].title) + '</p></div>\n' : '') +
      list.map(g => '<div class="mb-price-group">' + (g.title ? '<' + h + '>' + esc(g.title) + '</' + h + '>' : '') + (g.note ? '<p>' + esc(g.note) + '</p>' : '') + (g.items.length ? '<ul>' +
        g.items.map(i => '<li><div class="mb-price-row"><span>' + esc(i.name) + '</span>' + (i.price ? '<i></i><b>' + esc(i.price) + '</b>' : '') + '</div>' + (i.note ? '<small>' + esc(i.note) + '</small>' : '') + '</li>').join('\n') + '</ul>' : '') + '</div>').join('\n') +
      '\n</div>' + (contact ? '\n<p class="mb-ask"><a class="btn btn-primary" href="' + esc(contact.href) + '">' + esc(contact.label) + '</a></p>' : '') + '</div></section>';
  }

  // Copies an ordinary link of each menu (the last one that is no button), so the new one looks the same.
  function addToMenu(html, slug, label) {
    const href = slug + '.html', done = chunk => new RegExp('href="' + href + '"').test(chunk);
    const add = (chunk, re) => {
      if (done(chunk)) return chunk;
      const all = [...chunk.matchAll(re)].filter(m => /href="(?:[\w-]+\.html)?(?:#[\w-]*)?"/.test(m[0]) && !/class="[^"]*\b(?:btn|button|cta|brand|logo)\b/.test(m[0]) && !/<img|<svg/.test(m[0]));
      const m = all[all.length - 1]; if (!m) return chunk;
      const copy = m[0].replace(/href="[^"]*"/, 'href="' + href + '"').replace(/\s(?:aria-current|data-mb-block|id)="[^"]*"/g, '').replace(/\b(?:active|current)\b(?=[^<>]*>)/g, '').replace(/(<a\b[^>]*>)[\s\S]*?(<\/a>)/i, (x, a, b) => a + esc(label) + b);
      return chunk.slice(0, m.index + m[0].length) + copy + chunk.slice(m.index + m[0].length);
    };
    const links = chunk => /<li\b/i.test(chunk) ? add(chunk, /<li\b[^>]*>\s*<a\b[^>]*>[\s\S]*?<\/a>\s*<\/li>/gi) : add(chunk, /<a\b[^>]*>[\s\S]*?<\/a>/gi);
    return html.replace(/<nav\b[\s\S]*?<\/nav>/i, links).replace(/<ul class="footer-links">[\s\S]*?<\/ul>/i, u => /href="(?:[\w-]+\.html|#)/.test(u) ? links(u) : u);
  }
  window.MigaPriceList = { parse, section, addToMenu };
})();
