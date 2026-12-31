/* price-list.js — turns a pasted price list (from a menu, a message or a spreadsheet) into a neat section for the Website Builder.
 * Only what was pasted is used: a line that is not understood is kept as text, never guessed.
 *   MigaPriceList.parse(text)            [{ title, note, items: [{ name, note, price, was, offer, line }] }]   "★ Haircut 45 → 35" is an offer: was 45, now 35
 *   MigaPriceList.mark(text, line, on)   puts the ★ of an offer on a line, or takes it away
 *   MigaPriceList.section(groups, title, contact, opts)   the <section>; opts = { offer: words over the offers, until: 'YYYY-MM-DD', book: { to, label }, order: { to, desk, words } };  desk: the address of the kitchen screen (order-desk.js) contact = { href, label } or null on a page of its own, left out inside another page · addToMenu(html, slug, label)   a link in the site's menus */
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

  /* Guests put an order together: ＋ at each dish, a bar with the number, and a list with the table to show the staff or to send.
   * The sum is only shown when every price is one plain number in the same currency. The table comes from the QR code (?table=5). */
  const ORDER = "(function(){var S=document.currentScript.parentNode,W=JSON.parse(S.getAttribute('data-order')),bar=S.querySelector('.mb-bar'),box=S.querySelector('dialog'),K='mb-order:'+location.pathname,N={},q=[].slice.call(S.querySelectorAll('.mb-qty'));function $(s){return box.querySelector(s)}try{N=JSON.parse(sessionStorage.getItem(K))||{}}catch(e){}var table=(/[?&]table=([^&#]{1,12})/.exec(location.search)||[])[1]||'';try{table=decodeURIComponent(table)}catch(e){}if(table)$('.mb-table').value=table;var gone=[];function name(e){return e.closest('li').querySelector('.mb-price-row span').textContent}function price(e){return e.closest('li').querySelector('.mb-price-row b').textContent}function rows(){return q.map(function(e,i){return{e:e,i:i,n:N[i]||0}}).filter(function(r){return r.n>0})}"+
    "function sum(l){var key=null,t=0,dec='',ok=l.every(function(r){var p=price(r.e),m=p.match(/\\d[\\d .,\\u00a0\\u202f']*/g);if(!m||m.length!==1||r.e.hasAttribute('data-from')||/\\//.test(p))return false;var n=m[0].replace(/[ .,\\u00a0\\u202f']+$/,''),d=/([.,])(\\d{1,2})$/.exec(n),k=p.replace(n,'#').replace(/:-|,-/,'');if(key===null)key=k;if(d)dec=d[1];t+=r.n*(d?+(n.slice(0,-d[0].length).replace(/\\D/g,'')+'.'+d[2]):+n.replace(/\\D/g,''));return k===key});return ok&&l.length?key.replace('#',dec?t.toFixed(2).replace('.',dec):String(Math.round(t))):''}"+
    "function text(){var l=rows(),s=sum(l),t=$('.mb-table').value.trim(),w=$('.mb-wish').value.trim();return(t?W.table+' '+t+'\\n':'')+l.map(function(r){return r.n+' \u00d7 '+name(r.e)}).join('\\n')+(s?'\\n'+W.total+': '+s:'')+(w?'\\n'+W.wish+': '+w:'')}"+
    "function link(){var a=$('.mb-send'),t=W.to||'';if(!t||W.desk)return;var m=encodeURIComponent(text());a.href=/@/.test(t)?'mailto:'+t+'?subject='+encodeURIComponent(W.title+($('.mb-table').value.trim()?' \u2013 '+W.table+' '+$('.mb-table').value.trim():''))+'&body='+m:'https://wa.me/'+t+'?text='+m}"+
    "function draw(){W.desk&&q.forEach(function(e,i){var g=gone.indexOf(name(e))>=0,li=e.closest('li');li.classList.toggle('mb-gone',g);if(g)N[i]=0});var l=rows(),c=l.reduce(function(a,r){return a+r.n},0);q.forEach(function(e,i){var n=N[i]||0;e.children[0].hidden=e.children[1].hidden=!n;e.children[1].textContent=n});bar.hidden=!c;bar.querySelector('b').textContent=c;var s=sum(l);$('ul').innerHTML='';l.forEach(function(r){var li=document.createElement('li'),b=document.createElement('b');b.textContent=r.n+' \u00d7 ';li.append(b,name(r.e));$('ul').append(li)});$('.mb-sum').textContent=s?W.total+': '+s:'';link();try{sessionStorage.setItem(K,JSON.stringify(N))}catch(e){}if(!c&&box.open&&!sent)box.close()}"+
    "var no='',sent=0;function tell(t,ok){var p=$('.mb-say');p.textContent=t;p.className='mb-say'+(ok?' ok':'')}function ask(){fetch(W.desk).then(function(r){return r.json()}).then(function(d){if(d&&d.sold&&d.sold.pop){gone=d.sold;draw()}}).catch(function(){})}if(W.desk){ask();document.addEventListener('visibilitychange',function(){if(!document.hidden)ask()})}var KW='mb-wait:'+location.pathname,wait=[],snd=null,note=S.querySelector('.mb-ready');function save(){try{localStorage.setItem(KW,JSON.stringify(wait))}catch(e){}}function ring(){try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}if(snd)try{[0,.25,.5].forEach(function(t){var o=snd.createOscillator(),g=snd.createGain(),a=snd.currentTime+t;o.frequency.value=988;g.gain.setValueAtTime(.0001,a);g.gain.exponentialRampToValueAtTime(.4,a+.02);g.gain.exponentialRampToValueAtTime(.0001,a+.24);o.connect(g);g.connect(snd.destination);o.start(a);o.stop(a+.25)})}catch(e){}}"+
    "function look(){wait=wait.filter(function(o){return Date.now()-o[1]<108e5});if(!wait.length)return;fetch(W.desk+'?order='+wait.map(function(o){return o[0]}).join()).then(function(r){return r.json()}).then(function(d){var r=d&&d.ready||[],n=wait.length;wait=wait.filter(function(o){return r.indexOf(o[0])<0});if(wait.length===n)return;save();note.hidden=false;note.querySelector('b').textContent=W.ready;if(box.open)tell(W.ready,1);ring()}).catch(function(){})}if(W.desk){try{wait=JSON.parse(localStorage.getItem(KW))||[]}catch(e){}look();setInterval(look,10000);document.addEventListener('visibilitychange',function(){if(!document.hidden)look()})}"+
    "function kitchen(b){var l=rows(),t=$('.mb-table').value.trim();if(!l.length)return;if(!t){tell(W.need);$('.mb-table').focus();return}try{snd=snd||new (window.AudioContext||window.webkitAudioContext)();snd.resume()}catch(e){}no=no||Date.now().toString(36)+Math.random().toString(36).slice(2,8);b.disabled=true;tell(W.wait);var c=window.AbortController?new AbortController():null,k=setTimeout(function(){if(c)c.abort()},14000);fetch(W.desk,{method:'POST',signal:c?c.signal:undefined,headers:{'Content-Type':'application/json'},body:JSON.stringify({no:no,table:t,items:l.map(function(r){return{n:r.n,name:name(r.e)}}),total:sum(l),wish:$('.mb-wish').value.trim(),wait:1})}).then(function(r){return r.ok?r:r.json().then(function(d){throw d})}).then(function(){var x=text();wait.push([no,Date.now()]);wait=wait.slice(-6);save();N={};no='';sent=1;$('.mb-wish').value='';draw();b.hidden=true;tell(W.ok+'\\n'+W.stay+'\\n\\n'+x,1)}).catch(function(d){if(d&&d.error==='sold'){gone=gone.concat(d.sold);no='';sent=1;draw();sent=0;b.hidden=!rows().length;tell(W.out.replace('{x}',d.sold.join(', ')));return}tell(W.fail)}).then(function(){clearTimeout(k);b.disabled=false})}if(W.desk)box.addEventListener('close',function(){tell('');sent=0;$('.mb-send').hidden=false});" +
    "S.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.className==='mb-heard'){note.hidden=true;return}if(b.className==='mb-send'){kitchen(b);return}var w=b.closest('.mb-qty');if(w){var i=q.indexOf(w);N[i]=Math.max(0,Math.min(99,(N[i]||0)+(b===w.children[0]?-1:1)));no='';draw();if(b.hidden)w.children[2].focus()}else if(b===bar){box.showModal();if(W.desk)ask()}else if(b.className==='mb-empty'){N={};draw()}else if(b.className==='mb-shut')box.close()});box.addEventListener('input',link);draw()})()";
  const ORDER_CSS = '.mb-qty{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;align-self:center}.mb-qty button{width:40px;height:40px;border-radius:50%;border:1.5px solid currentColor;background:none;color:inherit;font:700 20px/1 system-ui,sans-serif;cursor:pointer;padding:0}.mb-qty output{min-width:1.4em;text-align:center;font-weight:700}.mb-prices [hidden]{display:none!important}.mb-prices .mb-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;background:#16202b;color:#fff;border:2px solid #fff;border-radius:99px;padding:14px 26px;font:600 17px/1.2 system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:92vw}.mb-prices dialog{border:0;border-radius:14px;padding:22px;width:min(460px,92vw);background:#fff;color:#16202b;font:18px/1.45 system-ui,sans-serif}.mb-prices dialog::backdrop{background:rgba(0,0,0,.55)}.mb-prices dialog h2{margin:0 0 10px;font-size:1.4rem;color:inherit;text-align:start}.mb-prices dialog li{font-size:1.15em;padding:5px 0}.mb-prices dialog label{display:block;font-size:.85em;margin:10px 0}.mb-prices dialog input{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:18px;padding:9px;border:1.5px solid #6b7684;border-radius:8px;background:#fff;color:#16202b}.mb-prices .mb-say{white-space:pre-line;font-weight:700;color:#9c2a18;margin:10px 0}.mb-prices .mb-say:empty{display:none}.mb-prices .mb-say.ok{color:#14603a}.mb-prices .mb-sum{font-weight:700;font-size:1.2em;margin:10px 0}.mb-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.mb-acts button,.mb-acts a{font:600 16px/1.2 system-ui,sans-serif;padding:13px 18px;border-radius:99px;border:1.5px solid #16202b;background:#fff;color:#16202b;text-decoration:none;cursor:pointer}'+
    '.mb-gone .mb-price-row>span:first-child,.mb-gone b{text-decoration:line-through;opacity:.55}.mb-gone .mb-qty button,.mb-gone .mb-qty output{display:none}.mb-gone .mb-qty::after{content:attr(data-out);font-size:.85em;font-weight:700}'+
    '.mb-ready{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:70;width:min(440px,92vw);box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:12px;background:#14603a;color:#fff;border:2px solid #fff;border-radius:14px;padding:16px 18px;font:20px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4)}.mb-ready button{font:700 17px system-ui,sans-serif;min-height:44px;padding:0 20px;border:0;border-radius:99px;background:#fff;color:#14603a;cursor:pointer}'+
    '.mb-acts .mb-send{background:#16202b;color:#fff}';
  // An order goes to an e-mail address or a WhatsApp number; empty means the guest shows it to the staff.
  function orderTo(to) { to = String(to || '').trim(); if (!to) return ''; const l = bookLink(to, 'x'); return /^mailto:/.test(l) ? to : /^https:\/\/wa\.me\/\d+/.test(l) ? /\d+/.exec(l.slice(14))[0] : null; }
  const STARTS_FROM = /^(?:from|från|fr\.?|ab|desde|dès|à partir de|a partir de|kuanzia|من|起)\s/iu;
  function orderEnd(o, title) {
    const w = Object.assign({ bar: 'Your order', table: 'Table', total: 'Total', wish: 'Wishes or allergies', show: 'Show this to the staff.', send: 'Send the order', back: 'Back to the menu', empty: 'Empty it', kitchen: 'Send to the kitchen' }, o.words);
    return (o.desk ? '<div class="mb-ready" role="alert" hidden><b></b><button type="button" class="mb-heard">OK</button></div>' : '') + '<button type="button" class="mb-bar" hidden>' + esc(w.bar) + ' · <b>0</b></button><dialog aria-label="' + esc(w.bar) + '"><h2 tabindex="-1" autofocus style="outline:0">' + esc(w.bar) + '</h2><ul></ul><p class="mb-sum"></p><label>' + esc(w.table) + '<input class="mb-table" maxlength="12"></label><label>' + esc(w.wish) + '<input class="mb-wish" maxlength="200"></label>' + (o.desk ? '<p class="mb-say" role="status"></p>' : o.to ? '' : '<p><b>' + esc(w.show) + '</b></p>') + '<div class="mb-acts">' + (o.desk ? '<button type="button" class="mb-send">' + esc(w.kitchen) + '</button>' : o.to ? '<a class="mb-send" href="#" target="_blank" rel="noopener">' + esc(w.send) + '</a>' : '') + '<button type="button" class="mb-shut">' + esc(w.back) + '</button><button type="button" class="mb-empty">' + esc(w.empty) + '</button></div></dialog><script>' + ORDER + '</' + 'script>';
  }

  const CSS = '.mb-prices{padding:clamp(48px,7vw,80px) 20px}.mb-prices .mb-in{max-width:1000px;margin:0 auto}.mb-prices h1,.mb-prices h2.mb-top{text-align:center;margin:0 0 32px}.mb-price-grid{columns:2 380px;column-gap:48px}.mb-price-group{break-inside:avoid;margin:0 0 34px}.mb-price-grid.mb-one{columns:auto;max-width:640px;margin:0 auto}.mb-price-group>h2,.mb-price-group>h3{margin:0 0 10px;font-size:1.35rem}.mb-prices ul{list-style:none;margin:0;padding:0}.mb-prices li{padding:9px 0;margin:0;break-inside:avoid}.mb-price-row{display:flex;align-items:baseline;gap:8px}.mb-price-row i{flex:1;min-width:16px;border-bottom:1px dotted currentColor;opacity:.4}.mb-price-row b{white-space:nowrap}.mb-prices small,.mb-price-group>p{display:block;opacity:.75;font-size:.92em;margin:2px 0 0;max-width:90%}.mb-prices .mb-ask{text-align:center;margin:10px 0 0}';
  function section(groups, title, contact, opts) {
    opts = opts || {}; const until = /^\d{4}-\d\d-\d\d$/.test(opts.until || '') ? opts.until : '', offers = groups.some(g => g.items.some(i => i.offer)), book = opts.book && bookLink(opts.book.to, 'x') ? opts.book : null, order = opts.order && orderTo(opts.order.to) !== null ? { to: orderTo(opts.order.to), desk: /^https?:\/\/[\w.:-]+\/[0-9a-f]{20}$/.test(opts.order.desk || '') ? opts.order.desk : '', words: opts.order.words } : null;
    const oneLine = (order && order.words) || {}, data = order ? JSON.stringify({ to: order.to, title, table: oneLine.table || 'Table', total: oneLine.total || 'Total', wish: oneLine.wish || 'Wishes or allergies', desk: order.desk || undefined, need: order.desk && (oneLine.need || 'Write your table number first.'), wait: order.desk && (oneLine.wait || 'Sending…'), out: order.desk && (oneLine.out || 'Sold out just now: {x}. It is off your list. Send again for the rest.'), stay: order.desk && (oneLine.stay || 'Keep this page open. It tells you here when the food is ready.'), ready: order.desk && (oneLine.ready || '🔔 Your food is ready. You can pick it up.'), ok: order.desk && (oneLine.ok || '✓ The kitchen has your order.'), fail: order.desk && (oneLine.fail || 'The order did not reach the kitchen. Show this list to the staff.') }) : '';
    const page = contact !== undefined, H = page ? 'h1' : 'h2', h = page ? 'h2' : 'h3', named = groups.filter(g => g.title);
    const list = groups.filter(g => g.items.length || g.note);
    return '<section class="mb-prices" id="prices"' + (offers && until ? ' data-until="' + until + '"' : '') + (order ? ' data-order="' + esc(data) + '"' : '') + '>\n<style>' + CSS + (offers || book ? EXTRA : '') + (order ? ORDER_CSS : '') + '</style>\n<div class="mb-in"><' + H + (page ? '' : ' class="mb-top"') + '>' + esc(title) + '</' + H + '>\n<div class="mb-price-grid' + (list.length < 2 ? ' mb-one' : '') + '">\n' +
      (named.length && !groups[0].items.length && !groups[0].note && groups[0].title.toLowerCase() !== title.toLowerCase() ? '<div class="mb-price-group"><p>' + esc(groups[0].title) + '</p></div>\n' : '') +
      list.map(g => '<div class="mb-price-group">' + (g.title ? '<' + h + '>' + esc(g.title) + '</' + h + '>' : '') + (g.note ? '<p>' + esc(g.note) + '</p>' : '') + (g.items.length ? '<ul>' +
        g.items.map(i => '<li' + (i.offer ? ' class="mb-offer"' : '') + '>' + (i.offer ? '<span class="mb-tag">' + esc(opts.offer || 'Today’s offer') + '</span>' : '') + '<div class="mb-price-row"><span>' + esc(i.name) + '</span>' + (i.price ? '<i></i>' + (i.was ? '<s>' + esc(i.was) + '</s>' : '') + '<b>' + esc(i.price) + '</b>' : '') + (book && i.price ? '<a class="mb-book" href="' + esc(bookLink(book.to, i.name)) + '" aria-label="' + esc(book.label + ': ' + i.name) + '">' + esc(book.label) + '</a>' : '') + (order && i.price ? '<span class="mb-qty"' + (STARTS_FROM.test(i.price) ? ' data-from' : '') + (order.desk ? ' data-out="' + esc(oneLine.gone || 'Sold out') + '"' : '') + '><button type="button" aria-label="−1 ' + esc(i.name) + '" hidden>−</button><output hidden>0</output><button type="button" aria-label="+1 ' + esc(i.name) + '">+</button></span>' : '') + '</div>' + (i.note ? '<small>' + esc(i.note) + '</small>' : '') + '</li>').join('\n') + '</ul>' : '') + '</div>').join('\n') +
      '\n</div>' + (contact ? '\n<p class="mb-ask"><a class="btn btn-primary" href="' + esc(contact.href) + '">' + esc(contact.label) + '</a></p>' : '') + '</div>' + (offers && until ? '<script>' + EXPIRE + '</' + 'script>' : '') + (order ? orderEnd(order, title) : '') + '</section>';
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
  window.MigaPriceList = { parse, section, addToMenu, mark, bookLink, orderTo };
})();
