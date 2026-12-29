/* site-facts.js — honest facts and dependable pictures for the Website Builder.
 *   MigaFacts.RULES              what the AI is told about facts it does not know
 *   MigaFacts.clean(main, known) takes invented reviews, ratings, prices and contact details out of a <main>
 *   MigaFacts.list(pages) / fill(html, values) / drop(html, names)   the yellow "Add: …" notes
 *   MigaPhotos.find(words)       a public-domain photo from Wikimedia Commons, or null
 *   MigaPhotos.another(url, words, seen) / all(url, words)   the next photo of the same subject, or all of them
 *   MigaPhotos.drawing(words, colours)   a simple picture in the site's colours, when no photo fits */
(function () {
  'use strict';
  const RULES = [
    'FACTS — this is a real business and its owner is legally responsible for every claim, so NEVER invent facts:',
    '- No reviews, quotes, star ratings, review counts, customer counts, awards, certificates, years in business or statistics unless the brief gives them.',
    '- No names of owners or staff, no street address, phone number, email, prices or opening hours unless the brief gives them.',
    '- Where the page needs such a fact, write a short note in exactly this form and nothing else: <mark class="todo">Phone number</mark>, <mark class="todo">Street address</mark>, <mark class="todo">Opening hours</mark>, <mark class="todo">Price of (name of that item)</mark>. Never put a note inside an attribute such as href or action: write href="tel:" or action="mailto:" and nothing after it. Use the same words for the same fact on every page, in English even when the page is in another language.',
    '- No distances, travel times, bus stops or parking, no delivery, walk-in, booking or refund rules, and nothing about allergens, gluten-free, vegan, halal or medical effects unless the brief says so. Do not write FAQ answers about them; write "Ask us" with a link to the contact page instead.',
    '- You may describe the offer, the atmosphere and how things work in warm general words that follow from the brief.'
  ].join('\n');

  const flat = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const digits = s => String(s || '').replace(/\D/g, '');
  const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]*\w/g;
  const PHONE = /(?:\+|\b0|\()\d[\d ()\/.-]{6,}\d/g;
  const PRICE = /(?:[$€£¥₹]\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:kr|sek|nok|dkk|eur|usd|gbp|ksh|kes|chf|zł|€|£)(?![\p{L}]))(?:\s?[:,]-)?/giu;
  const HOURS = /\b\d{1,2}(?:[:.]\d{2})?\s?(?:am|pm)?\s?(?:–|—|-|to)\s?\d{1,2}(?:[:.]\d{2}\s?(?:am|pm)?|\s?(?:am|pm))/gi;
  const WALK = /\b\d+[\s-]?(?:min(?:ute)?s?|km|kilomet\w+|miles?|met(?:er|re)s?)[\s-](?:walk|drive|ride|away|from)\b/i;
  const SINCE = /\b(?:since|founded in|established in|est\.?|opened in)\s+(?:19|20)\d{2}\b/gi;
  const RATING = /★|⭐|\b[0-5][.,]\d\s*(?:\/\s*5|stars?\b|from\b|out of\b)|\b\d[\d.,]*\s?[+k]*\+?\s+(?:[\p{L}-]+\s+){0,2}(?:reviews?|ratings?|customers?|clients?|guests?|foodies|families|projects?|members?)\b/iu;

  function note(doc, name) { const m = doc.createElement('mark'); m.className = 'todo'; m.dataset.fact = name; m.textContent = 'Add: ' + name.charAt(0).toLowerCase() + name.slice(1); return m; }
  function nameOf(el) { const t = (el.dataset.fact || el.textContent).replace(/[[\]]/g, '').replace(/^\s*(?:please\s+)?add(?:\s+your)?\s*:?\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Missing fact'; return t.charAt(0).toUpperCase() + t.slice(1); }
  const near = (el, sel) => { const box = el && el.closest('.card,li,tr,.stat,.step,details'); const h = box && box.querySelector(sel); return h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 50) : ''; };

  // The AI sometimes puts a note inside a link or a form address, where it would break the page.
  const notesInAttributes = html => html.replace(/(=\s*")([^"<>]*)<mark class=(?:"todo"|'todo'|todo)>([^<]*)<\/mark>([^"<>]*")/gi, (all, a, before, name, after) => /^\s*(mailto|tel):/i.test(before) ? a + before.trim() + '"' : a + before + name + after);
  function clean(main, knownText) {
    main = notesInAttributes(main);
    const box = document.createElement('template'); box.innerHTML = main; const root = box.content, doc = root.ownerDocument;
    const known = flat(knownText), nums = digits(knownText), lower = String(knownText || '').toLowerCase();
    const isKnown = s => { const f = flat(s); return !!f && (' ' + known + ' ').includes(' ' + f + ' '); };
    // Notes the AI wrote itself get one shape, so the same fact has the same name everywhere.
    // Prices and opening hours are named after the line they stand on, or one answer would fill them all.
    const own = m => {
      const n = nameOf(m), item = near(m, 'h3,h4,strong,summary').replace(/[:\s]+$/, '');
      if (/^(price|cost)\b/i.test(n) && item && !/price|cost|menu/i.test(item)) return 'Price of ' + item;
      if (/^opening hours$/i.test(n) && item && item.length < 30 && !/hour|open|time/i.test(item)) return n + ': ' + item;
      return n;
    };
    root.querySelectorAll('mark.todo').forEach(m => m.replaceWith(note(doc, own(m))));
    root.querySelectorAll('li,p').forEach(e => { if (!e.querySelector('mark,a,strong') && WALK.test(e.textContent) && !isKnown((WALK.exec(e.textContent) || [''])[0])) e.remove(); });
    // Reviews: only the ones the owner typed.
    const reviewed = new Set();
    root.querySelectorAll('.testimonial, blockquote').forEach(b => {
      const q = b.matches('blockquote') ? b : b.querySelector('blockquote') || b;
      if (known.includes(flat(q.textContent).slice(0, 60)) && flat(q.textContent)) return;
      const sec = b.closest('section'); if (sec) reviewed.add(sec); (b.closest('.testimonial,.card,figure') || b).remove();
    });
    reviewed.forEach(s => { if (!s.querySelector('.testimonial,blockquote')) s.remove(); });
    // Ratings, counts of customers and made-up statistics.
    root.querySelectorAll('.stat').forEach(s => { const n = digits((s.querySelector('strong') || s).textContent); if (n && !nums.includes(n)) s.remove(); });
    root.querySelectorAll('.stats').forEach(s => { if (s.querySelector('.stat')) return; const sec = s.closest('section'); s.remove(); if (sec && !sec.querySelector('p:not(.lead),li,img,.card,.btn,form,h1')) sec.remove(); });
    root.querySelectorAll('span,li,p,small,strong,div,.pill').forEach(e => { if (e.children.length || e.closest('.testimonial') || !e.isConnected && !root.contains(e)) return; if (RATING.test(e.textContent) && !isKnown(e.textContent.replace(/[★⭐✓]/g, ''))) e.remove(); });
    // Links that call or write to somebody else.
    root.querySelectorAll('a[href^="tel:" i],a[href^="mailto:" i]').forEach(a => {
      const tel = /^tel:/i.test(a.getAttribute('href')), v = a.getAttribute('href').replace(/^\w+:/, '').split('?')[0];
      if (tel ? digits(v).length > 5 && nums.includes(digits(v).slice(-7)) : v && lower.includes(v.toLowerCase())) return;
      const n = note(doc, tel ? 'Phone number' : 'Email address'); if (a.classList.contains('btn')) { a.removeAttribute('href'); a.dataset.todoHref = tel ? 'Phone number' : 'Email address'; } else a.replaceWith(n);
    });
    root.querySelectorAll('form[action^="mailto:" i]').forEach(f => { const v = f.getAttribute('action').slice(7).split('?')[0]; if (!v || !lower.includes(v.toLowerCase())) { f.dataset.todoAction = 'Email address'; f.setAttribute('action', 'mailto:'); } });
    // The same in plain text, with prices and opening hours.
    const walk = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts = []; while (walk.nextNode()) if (!walk.currentNode.parentElement || !walk.currentNode.parentElement.closest('style,script,mark.todo,textarea,option')) texts.push(walk.currentNode);
    texts.forEach(t => {
      const p = t.parentElement, found = [], s = t.data;
      const look = (re, ok, name) => { for (const m of s.matchAll(re)) if (!ok(m[0]) && !found.some(f => m.index < f.end && m.index + m[0].length > f.at)) found.push({ at: m.index, end: m.index + m[0].length, name: name() }); };
      const item = near(p, 'h3,h4,strong,summary');
      look(EMAIL, v => lower.includes(v.toLowerCase()), () => 'Email address');
      look(HOURS, v => nums.includes(digits(v)) || isKnown(v), () => 'Opening hours' + (item && !/\d/.test(item) && item.length < 30 ? ': ' + item : ''));
      look(PHONE, v => nums.includes(digits(v).slice(-7)), () => 'Phone number');
      look(PRICE, v => isKnown(v), () => item && item !== s.trim() ? 'Price of ' + item : 'Price');
      look(SINCE, v => nums.includes(digits(v)), () => 'Year you started');
      if (!found.length) return; found.sort((a, b) => a.at - b.at); const bits = doc.createDocumentFragment(); let at = 0;
      found.forEach(f => { bits.append(s.slice(at, f.at), note(doc, f.name)); at = f.end; }); bits.append(s.slice(at)); t.replaceWith(bits);
    });
    return box.innerHTML;
  }

  function list(pages) {
    const names = new Map(), add = n => names.set(n, (names.get(n) || 0) + 1);
    pages.forEach(p => { for (const m of p.html.matchAll(/data-fact="([^"]*)"|data-todo-(?:href|action)="([^"]*)"/g)) { const t = document.createElement('textarea'); t.innerHTML = m[1] || m[2]; add(t.value); } });
    return [...names.keys()];
  }
  // Works on the page's <main> only, so the rest of the document stays exactly as it was.
  function change(html, fn) { return html.replace(/<main\b[\s\S]*<\/main>/i, m => { const box = document.createElement('template'); box.innerHTML = m; fn(box.content); return box.innerHTML; }); }
  function fill(html, values) {
    return change(html, root => {
      root.querySelectorAll('[data-fact]').forEach(m => { const v = values[m.dataset.fact]; if (!v) return; const n = m.dataset.fact; let el = document.createTextNode(v); if (/^(email address|phone number)$/i.test(n) && !m.closest('a,button')) { el = document.createElement('a'); el.href = /^e/i.test(n) ? 'mailto:' + v : 'tel:' + v.replace(/[^\d+]/g, ''); el.textContent = v; } m.replaceWith(el); });
      root.querySelectorAll('[data-todo-href]').forEach(a => { const v = values[a.dataset.todoHref]; if (!v) return; a.href = /^e/i.test(a.dataset.todoHref) ? 'mailto:' + v : 'tel:' + v.replace(/[^\d+]/g, ''); a.removeAttribute('data-todo-href'); });
      root.querySelectorAll('[data-todo-action]').forEach(f => { const v = values[f.dataset.todoAction]; if (!v) return; f.setAttribute('action', 'mailto:' + v); f.removeAttribute('data-todo-action'); });
    });
  }
  // Leaves a fact out: the note goes, with its line when nothing else is on it.
  function drop(html, names) {
    return change(html, root => {
      root.querySelectorAll('[data-fact]').forEach(m => { if (!names.includes(m.dataset.fact)) return; let el = m; const line = m.closest('li,.price,.trust span,p,td'); if (line) { const rest = line.cloneNode(true); rest.querySelectorAll('[data-fact],strong,small,b').forEach(x => x.remove()); if (flat(rest.textContent).length < 4) el = line; } el.remove(); });
      root.querySelectorAll('[data-todo-href]').forEach(a => { if (names.includes(a.dataset.todoHref)) a.remove(); });
      root.querySelectorAll('[data-todo-action]').forEach(f => { if (names.includes(f.dataset.todoAction)) f.removeAttribute('data-todo-action'); });
    });
  }
  window.MigaFacts = { RULES, clean, list, fill, drop };

  // ---------- pictures ----------
  // First from site-photos.js: public-domain photos picked and looked at one by one, by subject. Only a subject
  // that is not in there is searched on Wikimedia Commons, which needs no key ("haslicense:unrestricted" gives
  // photos that are free to use without naming anyone) but is often too busy to answer.
  const API = 'https://commons.wikimedia.org/w/api.php?', cache = new Map(); let line = Promise.resolve(), off = 0;
  const NOT = /paint|museum|drawing|engraving|poster|map of|logo|diagram|\b1[5-9]\d\d\b|gogh|portrait of|statue|interieur|advert|book|stamp/i;
  function search(q) {
    if (!cache.has(q)) cache.set(q, line = line.then(async () => {
      for (let i = 0; i < 2 && off < 3; i++) {
        const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
        try {
          const r = await fetch(API + new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: 6, gsrlimit: 24, gsrsearch: q + ' unsplash haslicense:unrestricted filetype:bitmap', prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: 1280 }), { signal: stop.signal });
          const d = r.ok ? await r.json() : { error: 1 };
          if (!d.error) { off = 0; return Object.values((d.query && d.query.pages) || {}).sort((a, b) => a.index - b.index).map(p => Object.assign({ title: p.title }, (p.imageinfo || [])[0]))
            .filter(i => i.mime === 'image/jpeg' && i.width >= 1000 && i.width / i.height >= 1.15 && i.width / i.height <= 2.1 && !NOT.test(i.title)).map(i => (i.thumburl || i.url).split('?')[0]); }
        } catch (e) { /* counted below */ } finally { clearTimeout(t); }
        off++; await new Promise(r => setTimeout(r, 1500));
      }
      return [];
    }));
    return cache.get(q);
  }
  const used = new Set();
  const take = list => { const hit = list.find(u => !used.has(u)); if (hit) used.add(hit); return hit || null; };
  const stem = w => w.replace(/ies$/, 'y').replace(/(ss|sh|ch)es$/, '$1').replace(/([^s])s$/, '$1');
  function own(w) {
    const lib = window.MigaPhotoList; if (!lib) return null;
    const url = p => lib.base + p + '/1280px-' + p.split('/').pop();
    const keys = [...new Set(w.map(x => Object.keys(lib.words).find(k => lib.words[k].split(' ').includes(stem(x)))).filter(Boolean))];
    for (const k of keys.concat(keys.flatMap(x => (lib.more[x] || '').split(' ').filter(Boolean)))) { const hit = take(lib.photos[k].map(url)); if (hit) return hit; }
    // Everything on this subject is used: the same photo on another page is better than none.
    return keys.length ? url(lib.photos[keys[0]][again++ % lib.photos[keys[0]].length]) : null;
  }
  let again = 0;
  // Another photo of the same subject for a picture that is already on the site; seen = pictures the site shows now.
  // Goes round: the subject's own photos first, then its neighbours, and back to the start.
  const rounds = [];
  async function round_(url, words) {
    const lib = window.MigaPhotoList, full = p => lib.base + p + '/1280px-' + p.split('/').pop();
    let round = rounds.find(r => r.includes(url));
    if (!round) {
      const w = String(words || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2);
      let keys = lib ? Object.keys(lib.photos).filter(k => lib.photos[k].some(p => full(p) === url)) : [];
      if (lib && !keys.length) keys = [...new Set(w.map(x => Object.keys(lib.words).find(k => lib.words[k].split(' ').includes(stem(x)))).filter(Boolean))].slice(0, 2);
      if (keys.length) round = [...new Set(keys.concat(keys.flatMap(k => (lib.more[k] || '').split(' ').filter(Boolean))).flatMap(k => lib.photos[k].map(full)))];
      else if (w.length) round = await search(w[0]);
      if (!round || !round.length) return [];
      if (!round.includes(url)) round = [url].concat(round);
      rounds.push(round);
    }
    return round;
  }
  // Everything there is on the subject, to choose from.
  const all = async (url, words) => (await round_(url, words)).slice(0, 30);
  async function another(url, words, seen) {
    const round = await round_(url, words); if (!round.length) return null;
    const at = round.indexOf(url), order = round.slice(at + 1).concat(round.slice(0, at));
    return order.find(u => !(seen || []).includes(u)) || order[0] || null;
  }
  async function find(words) {
    const w = String(words || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 2).slice(0, 4); if (!w.length) return null;
    return own(w) || take(await search(w[0])) || (w[1] ? take(await search(w[0] + ' ' + w[1])) : null);
  }
  const ICONS = [[/pizza/, '🍕'], [/coffee|cafe|espresso/, '☕'], [/bread|bak|cake|pastr/, '🥐'], [/wine|bar|drink/, '🍷'], [/salad|vegan|vegetable/, '🥗'], [/restaurant|table|dining|chef|kitchen|food|dish/, '🍽️'], [/plumb|pipe|repair|tool|build|carpent/, '🔧'], [/house|home|roof|interior/, '🏡'], [/garden|lawn|plant|flower/, '🌿'], [/hair|salon|barber|beauty/, '💇'], [/yoga|gym|fitness|train/, '🧘'], [/law|legal|office|consult|meeting|business/, '💼'], [/dog|cat|pet/, '🐾'], [/car|garage/, '🚗'], [/shop|store|product|cloth/, '🛍️'], [/child|kid|famil|school/, '🎈'], [/music|guitar/, '🎵'], [/photo|camera/, '📷']];
  function drawing(words, colours) {
    let seed = 7; for (const c of String(words)) seed = seed * 31 + c.charCodeAt(0) >>> 0; const n = k => (seed >>> k) % 100 / 100, hit = ICONS.find(i => i[0].test(String(words).toLowerCase())), a = colours[0], b = colours[1];
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="#fff">' +
      '<circle cx="' + (150 + n(3) * 900 | 0) + '" cy="' + (80 + n(5) * 300 | 0) + '" r="' + (180 + n(7) * 160 | 0) + '" opacity=".1"/><circle cx="' + (150 + n(9) * 900 | 0) + '" cy="' + (450 + n(11) * 300 | 0) + '" r="' + (120 + n(13) * 200 | 0) + '" opacity=".12"/><circle cx="600" cy="400" r="190" opacity=".9"/></g>' +
      '<text x="600" y="400" font-size="190" text-anchor="middle" dominant-baseline="central">' + (hit ? hit[1] : '✨') + '</text></svg>';
    return 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...new TextEncoder().encode(svg)));
  }
  window.MigaPhotos = { find, another, all, drawing, reset: () => { used.clear(); cache.clear(); off = 0; } };
})();
