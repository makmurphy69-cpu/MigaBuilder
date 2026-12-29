/* price-list.js — turns a pasted price list (from a menu, a message or a spreadsheet) into a neat section for the Website Builder.
 * Only what was pasted is used: a line that is not understood is kept as text, never guessed.
 *   MigaPriceList.parse(text)            [{ title, note, items: [{ name, note, price, was, offer, line }] }]   "★ Haircut 45 → 35" is an offer: was 45, now 35
 *   MigaPriceList.mark(text, line, on)   puts the ★ of an offer on a line, or takes it away
 *   MigaPriceList.section(groups, title, contact, opts)   the <section>; opts = { offer: words over the offers, until: 'YYYY-MM-DD', book: { to, label } }; contact = { href, label } or null on a page of its own, left out inside another page · addToMenu(html, slug, label)   a link in the site's menus */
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
  const CHANGE = new RegExp('^(.*\\S)\\s*(?:→|->|=>|➜)\\s*(' + PRICE + ')\\s*$', 'iu');
  const ALONE = new RegExp('^' + PRICE + '$', 'iu'), HAS_CUR = new RegExp(CUR, 'iu'), WORD = new RegExp('^' + WORDS + '$', 'iu');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tidy = s => s.replace(/[\s.…_|:=–—-]+$/u, '').replace(/^[\s•·*–—-]+/u, '').replace(/\s+/g, ' ').trim();

  function parse(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/^\s*[•·▪*–—-]\s+/u, '').replace(/\s+$/, ''));
    // When most prices show a currency, a bare number at the end of a line ("Room 12") is not a price.
    const priced = lines.map(l => AT_END.exec(l.trim())).filter(Boolean), withCur = priced.filter(m => HAS_CUR.test(m[3])).length, strict = withCur >= priced.length / 2;
    const read = full => {
      const star = /^[★⭐]\s*/u.exec(full), cut = CHANGE.exec(full); let line = star ? full.slice(star[0].length) : full, was = '';
      if (cut) { line = (star ? cut[1].replace(/^[★⭐]\s*/u, '') : cut[1]).trim(); const old = readOne(line); if (!old) return null; was = old.price; return Object.assign(old, { was, price: cut[2].trim(), offer: true }); }
      const got = readOne(line); if (got && star) got.offer = true; return got;
    };
    const readOne = line => {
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
      if (item && item.name) { if (!group) open(''); item.line = i; group.items.push(item); last = item; gap = false; return; }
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

  function mark(text, line, on) {
    const all = String(text).split('\n'); if (all[line] === undefined) return text;
    all[line] = on ? '★ ' + all[line].replace(/^\s*[★⭐]\s*/u, '') : all[line].replace(/^\s*[★⭐]\s*/u, '').replace(new RegExp('\\s*(?:→|->|=>|➜)\\s*' + PRICE + '\\s*$', 'iu'), ''); return all.join('\n');
  }
  // Where a "Book" button goes: an e-mail, WhatsApp, a web address, or a page of the site. The name of the thing is already in the message.
  function bookLink(to, name) {
    to = String(to || '').trim(); const say = encodeURIComponent(name);
    if (/^[^\s@/]+@[^\s@]+\.[^\s@]+$/.test(to)) return 'mailto:' + to + '?subject=' + say;
    if (/^\+?[\d\s().-]{7,20}$/.test(to)) return 'https://wa.me/' + to.replace(/\D/g, '').replace(/^00/, '') + '?text=' + say;
    if (/^[\w-]+\.html(#[\w-]*)?$/.test(to) || /^https?:\/\/[^\s"<>]+$/i.test(to)) return to;
    return /^[\w-]+(\.[\w-]+)+(\/[^\s"<>]*)?$/.test(to) ? 'https://' + to : '';
  }
  // After its last day the offer takes itself away: the old price is shown again.
  const EXPIRE = "(function(){var b=document.currentScript.parentNode,u=b.getAttribute('data-until'),d=new Date(),t=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);if(!u||t<=u)return;b.querySelectorAll('.mb-offer').forEach(function(e){var o=e.querySelector('s'),n=e.querySelector('b');if(o&&n){n.textContent=o.textContent;o.remove()}e.classList.remove('mb-offer')});b.querySelectorAll('.mb-tag').forEach(function(e){e.remove()})})()";
  const EXTRA = '.mb-prices .mb-offer{background:color-mix(in srgb,currentColor 8%,transparent);border-radius:10px;padding:12px;margin:6px 0}.mb-prices .mb-tag{display:inline-block;background:#b3261e;color:#fff;font-size:.8em;font-weight:700;border-radius:99px;padding:2px 10px;margin:0 0 4px}.mb-prices s{opacity:.65;white-space:nowrap}.mb-prices a.mb-book{white-space:nowrap;border:1.5px solid currentColor;border-radius:99px;padding:6px 14px;font-size:.88em;font-weight:600;color:inherit;text-decoration:none}.mb-prices a.mb-book:hover{text-decoration:underline}';

  const CSS = '.mb-prices{padding:clamp(48px,7vw,80px) 20px}.mb-prices .mb-in{max-width:1000px;margin:0 auto}.mb-prices h1,.mb-prices h2.mb-top{text-align:center;margin:0 0 32px}.mb-price-grid{columns:2 380px;column-gap:48px}.mb-price-group{break-inside:avoid;margin:0 0 34px}.mb-price-grid.mb-one{columns:auto;max-width:640px;margin:0 auto}.mb-price-group>h2,.mb-price-group>h3{margin:0 0 10px;font-size:1.35rem}.mb-prices ul{list-style:none;margin:0;padding:0}.mb-prices li{padding:9px 0;margin:0;break-inside:avoid}.mb-price-row{display:flex;align-items:baseline;gap:8px}.mb-price-row i{flex:1;min-width:16px;border-bottom:1px dotted currentColor;opacity:.4}.mb-price-row b{white-space:nowrap}.mb-prices small,.mb-price-group>p{display:block;opacity:.75;font-size:.92em;margin:2px 0 0;max-width:90%}.mb-prices .mb-ask{text-align:center;margin:10px 0 0}';
  function section(groups, title, contact, opts) {
    opts = opts || {}; const until = /^\d{4}-\d\d-\d\d$/.test(opts.until || '') ? opts.until : '', offers = groups.some(g => g.items.some(i => i.offer)), book = opts.book && bookLink(opts.book.to, 'x') ? opts.book : null;
    const page = contact !== undefined, H = page ? 'h1' : 'h2', h = page ? 'h2' : 'h3', named = groups.filter(g => g.title);
    const list = groups.filter(g => g.items.length || g.note);
    return '<section class="mb-prices" id="prices"' + (offers && until ? ' data-until="' + until + '"' : '') + '>\n<style>' + CSS + (offers || book ? EXTRA : '') + '</style>\n<div class="mb-in"><' + H + (page ? '' : ' class="mb-top"') + '>' + esc(title) + '</' + H + '>\n<div class="mb-price-grid' + (list.length < 2 ? ' mb-one' : '') + '">\n' +
      (named.length && !groups[0].items.length && !groups[0].note && groups[0].title.toLowerCase() !== title.toLowerCase() ? '<div class="mb-price-group"><p>' + esc(groups[0].title) + '</p></div>\n' : '') +
      list.map(g => '<div class="mb-price-group">' + (g.title ? '<' + h + '>' + esc(g.title) + '</' + h + '>' : '') + (g.note ? '<p>' + esc(g.note) + '</p>' : '') + (g.items.length ? '<ul>' +
        g.items.map(i => '<li' + (i.offer ? ' class="mb-offer"' : '') + '>' + (i.offer ? '<span class="mb-tag">' + esc(opts.offer || 'Today’s offer') + '</span>' : '') + '<div class="mb-price-row"><span>' + esc(i.name) + '</span>' + (i.price ? '<i></i>' + (i.was ? '<s>' + esc(i.was) + '</s>' : '') + '<b>' + esc(i.price) + '</b>' : '') + (book && i.price ? '<a class="mb-book" href="' + esc(bookLink(book.to, i.name)) + '" aria-label="' + esc(book.label + ': ' + i.name) + '">' + esc(book.label) + '</a>' : '') + '</div>' + (i.note ? '<small>' + esc(i.note) + '</small>' : '') + '</li>').join('\n') + '</ul>' : '') + '</div>').join('\n') +
      '\n</div>' + (contact ? '\n<p class="mb-ask"><a class="btn btn-primary" href="' + esc(contact.href) + '">' + esc(contact.label) + '</a></p>' : '') + '</div>' + (offers && until ? '<script>' + EXPIRE + '</' + 'script>' : '') + '</section>';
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
  window.MigaPriceList = { parse, section, addToMenu, mark, bookLink };
})();
