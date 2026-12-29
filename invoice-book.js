/* Invoice Forge: the book of saved invoices. Every document you download or print is kept in this browser, so you can
 * repeat last month's invoice, see what is unpaid, write a reminder and get the total of the year.
 * The page gives it window.InvoiceForge: { get(), set(record), money(n, currency), showDate, todayIso, addDays }. */
(function () {
  'use strict';
  const KEY = 'invoice-forge-book_v1', F = window.InvoiceForge, $ = id => document.getElementById(id), box = $('book');
  if (!F || !box) return;
  const T = (s, map) => { let t = I18N.tr(s); for (const k in map || {}) t = t.split('{' + k + '}').join(map[k]); return t; };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lang = () => (I18N.getLang && I18N.getLang()) || 'en';
  const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  let list = read(), pending = null, year = '', show = 'all', reminding = null, tone = '';
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; }
    catch (e) { say(T('This browser has no room to keep more invoices. Download the backup, then remove old ones.')); return false; }
  }
  const say = t => { $('bookMsg').textContent = t; };
  // A signature of everything except the number: the same document downloaded twice is still one invoice.
  const sig = r => JSON.stringify([r.type, r.client, r.date, r.due, r.currency, r.items, r.discount, r.tax, r.shipping, r.notes]);
  const isInv = r => r.type === 'Invoice';
  const open = r => isInv(r) && !r.paid, late = r => open(r) && r.due && r.due < F.todayIso();
  function addMonths(iso, n) { // the 31st becomes the last day of a shorter month
    const p = iso.split('-').map(Number), m = p[1] - 1 + n, y = p[0] + Math.floor(m / 12), mm = ((m % 12) + 12) % 12, last = new Date(y, mm + 1, 0).getDate();
    return y + '-' + String(mm + 1).padStart(2, '0') + '-' + String(Math.min(p[2], last)).padStart(2, '0');
  }
  const days = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

  // "Cleaning, November 2026" becomes "Cleaning, December 2026" when the invoice is repeated.
  function moveMonth(text, from, to) {
    if (!text) return text;
    const name = (iso, l) => { try { return new Date(iso + 'T12:00:00').toLocaleDateString(l, { month: 'long' }); } catch (e) { return ''; } };
    let out = text;
    for (const l of [lang(), 'en', 'es', 'sv', 'de', 'pt', 'fr']) {
      const a = name(from, l), b = name(to, l); if (!a || !b || a === b) continue;
      const re = new RegExp('(^|[^\\p{L}])(' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\p{L}])((?:\\s+de)?[\\s,]*' + from.slice(0, 4) + ')?', 'giu');
      const next = out.replace(re, (m, pre, word, yr) => pre + (word === word.toUpperCase() && word !== word.toLowerCase() ? b.toUpperCase() : word[0] === word[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b) + (yr ? yr.replace(from.slice(0, 4), to.slice(0, 4)) : ''));
      if (next !== out) return next;
    }
    return out;
  }

  window.InvoiceBook = {
    // Called before a document is made: the same document again keeps the number it already has.
    sameNumber(rec) { const s = sig(rec), old = list.find(r => sig(r) === s); return old ? old.number : ''; },
    save(rec) {
      const s = sig(rec), i = list.findIndex(r => r.number === rec.number && r.type === rec.type && (sig(r) === s || !r.paid && r.client === rec.client));
      const row = Object.assign({ id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), paid: '', every: false }, i >= 0 ? list[i] : {}, rec);
      if (pending) {
        const from = list.find(r => r.id === pending.id);
        if (from && pending.kind === 'repeat' && rec.type === 'Invoice') { if (from.every) { row.every = true; from.every = false; } }
        if (from && pending.kind === 'receipt' && rec.type === 'Receipt') row.of = from.number;
        pending = null;
      }
      if (rec.type === 'Receipt') row.paid = rec.date;
      if (i >= 0) list[i] = row; else list.unshift(row);
      year = ''; if (write()) say(T('{n} is saved in your list below.', { n: rec.number })); render();
    },
    list: () => list.slice(), addMonths, moveMonth
  };

  function repeat(r) {
    const today = F.todayIso(), next = addMonths(r.date, 1), date = next > today ? next : today;
    pending = { id: r.id, kind: 'repeat' };
    F.set(Object.assign({}, r, { type: 'Invoice', number: '', date, dueDate: r.dueSel === 'custom' && r.dueDate ? F.addDays(date, Math.max(0, days(r.date, r.dueDate))) : '',
      items: r.items.map(i => Object.assign({}, i, { desc: moveMonth(i.desc, r.date, date) })), notes: moveMonth(r.notes, r.date, date) }));
    say(T('The new invoice is filled in with the date {date}. Check it, then download the PDF.', { date: F.showDate(date) }));
  }
  function reminderText(r) {
    const k = tone || (!late(r) ? 'soon' : days(r.due, F.todayIso()) > 30 ? 'last' : days(r.due, F.todayIso()) > 14 ? 'firm' : 'kind');
    const TXT = {
      soon: 'This is a short reminder that invoice {n} for {total} is due on {due}.',
      kind: 'A friendly reminder that invoice {n} for {total} was due on {due}. If you have already paid, thank you, and please ignore this message.',
      firm: 'Invoice {n} for {total} was due on {due} and I have not received the payment yet. Please pay it within 7 days, or tell me if something is wrong with the invoice.',
      last: 'This is the last reminder for invoice {n} for {total}, which was due on {due}. Please pay it within 7 days, or contact me today so that we can agree on a solution.'
    };
    const map = { client: r.client || '', n: r.number, total: F.money(r.total, r.currency), due: F.showDate(r.due || r.date) };
    return { k, subject: T('Reminder: invoice {n}', { n: r.number }), text: (T('Hello {client},', map) + '\n\n' + T(TXT[k], map) + (r.pay ? '\n\n' + T('How to pay:') + '\n' + r.pay : '') + '\n\n' + T('Kind regards,') + '\n' + (r.biz || '')).trim() };
  }

  function rowsOf() { return list.filter(r => (year === 'all' || r.date.slice(0, 4) === year) && (show === 'all' || show === 'open' && open(r) || show === 'late' && late(r))); }
  function totals(rows) {
    const by = {};
    rows.forEach(r => {
      if (r.type === 'Quote' || r.type === 'Receipt' && r.of) return; // a quote is no sale, and a receipt for an invoice is the same money
      const c = by[r.currency] = by[r.currency] || { n: 0, sum: 0, paid: 0, open: 0, late: 0, tax: 0 };
      c.n++; c.sum += r.total; c.tax += r.taxAmt || 0; if (open(r)) { c.open += r.total; if (late(r)) c.late += r.total; } else c.paid += r.total;
    });
    return by;
  }
  function render() {
    const years = [...new Set(list.map(r => r.date.slice(0, 4)))].sort().reverse();
    if (!year || year !== 'all' && !years.includes(year)) year = years[0] || 'all';
    $('bookEmpty').hidden = !!list.length; $('bookFull').hidden = !list.length;
    $('bookYear').innerHTML = years.map(y => '<option value="' + y + '">' + y + '</option>').join('') + '<option value="all">' + esc(T('All years')) + '</option>'; $('bookYear').value = year;
    $('bookShow').value = show;
    const dueSoon = list.filter(r => r.every && F.todayIso() >= F.addDays(addMonths(r.date, 1), -3)), lateRows = list.filter(late);
    $('bookNews').innerHTML = dueSoon.map(r => '<div class="bk-news"><span>🔁 ' + esc(T('Time for the monthly invoice to {client}', { client: r.client || r.number })) + '</span><button type="button" data-a="repeat" data-id="' + esc(r.id) + '">' + esc(T('Make it now')) + '</button></div>').join('') +
      (lateRows.length ? '<div class="bk-news late"><span>⏰ ' + esc(T('Unpaid after the due date: {n}', { n: lateRows.length })) + '</span><button type="button" data-a="late">' + esc(T('Show them')) + '</button></div>' : '');
    const by = totals(year === 'all' ? list : list.filter(r => r.date.slice(0, 4) === year));
    $('bookTotals').innerHTML = Object.keys(by).map(c => { const t = by[c], tile = (label, v, cls) => '<div class="bk-tile ' + (cls || '') + '"><span>' + esc(T(label)) + '</span><b>' + esc(F.money(v, c)) + '</b></div>';
      return '<div class="bk-tiles">' + tile('Invoiced', t.sum) + tile('Paid', t.paid, 'ok') + tile('Not paid yet', t.open) + (t.late ? tile('Of this, late', t.late, 'late') : '') + (t.tax ? tile('Tax in the total', t.tax) : '') + '</div>'; }).join('');
    const rows = rowsOf();
    $('bookRows').innerHTML = rows.length ? rows.map(r => {
      const state = r.type === 'Quote' ? ['quote', T('Quote')] : r.type === 'Receipt' ? ['ok', T('Receipt')] : r.paid ? ['ok', T('Paid {date}', { date: F.showDate(r.paid) })] : late(r) ? ['late', T('{n} days late', { n: days(r.due, F.todayIso()) })] : ['open', r.due ? T('Due {date}', { date: F.showDate(r.due) }) : T('Not paid yet')];
      const b = (a, t, cls) => '<button type="button" data-a="' + a + '" data-id="' + esc(r.id) + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(T(t)) + '</button>';
      return '<div class="bk-row"><div class="bk-main"><b>' + esc(r.number) + '</b> <span>' + esc(r.client || '—') + '</span><small>' + esc(F.showDate(r.date)) + '</small></div><div class="bk-sum"><b>' + esc(F.money(r.total, r.currency)) + '</b><span class="bk-state ' + state[0] + '">' + esc(state[1]) + '</span></div><div class="bk-acts">' +
        (isInv(r) ? b('repeat', '🔁 Repeat next month') + (r.paid ? b('unpaid', 'Not paid') + b('receipt', '🧾 Receipt') : b('paid', '✓ Paid') + b('remind', '✉ Reminder')) + b('every', r.every ? '★ Every month' : '☆ Every month', r.every ? 'on' : '') : '') + b('open', 'Open') + b('del', '✕') + '</div>' + (reminding === r.id ? reminderBox(r) : '') + '</div>';
    }).join('') : '<p class="hint">' + esc(T('Nothing here.')) + '</p>';
  }
  function reminderBox(r) {
    const m = reminderText(r), mail = 'mailto:' + encodeURIComponent(r.email || '').replace(/%40/g, '@') + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.text);
    return '<div class="bk-remind"><label>' + esc(T('How firm?')) + ' <select data-tone>' + [['soon', 'Before the due date'], ['kind', 'Friendly'], ['firm', 'Firm'], ['last', 'Last reminder']].map(o => '<option value="' + o[0] + '"' + (o[0] === m.k ? ' selected' : '') + '>' + esc(T(o[1])) + '</option>').join('') + '</select></label>' +
      '<textarea id="remindText" rows="9" aria-label="' + esc(T('Reminder')) + '">' + esc(m.text) + '</textarea><div class="bk-acts"><a class="bk-btn" id="remindMail" href="' + esc(mail) + '">' + esc(T('✉ Open in e-mail')) + '</a><button type="button" data-a="copy">' + esc(T('Copy the text')) + '</button>' +
      (navigator.share ? '<button type="button" data-a="share">' + esc(T('Share…')) + '</button>' : '') + '<button type="button" data-a="closeRemind">' + esc(T('Close')) + '</button></div></div>';
  }
  function saveFile(text, name, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  function csv() {
    const rows = list.filter(r => year === 'all' || r.date.slice(0, 4) === year).slice().sort((a, b) => a.date < b.date ? -1 : 1), n = v => (Math.round(v * 100) / 100).toFixed(2);
    // a cell that starts with = + - or @ could run as a formula in a spreadsheet
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+@\t]|^-(?!\d)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const head = ['Number', 'Type', 'Client', 'Date', 'Due', 'Paid', 'Currency', 'Before tax', 'Tax', 'Total', 'Not paid yet'].map(h => T(h));
    const lines = rows.map(r => [r.number, T(r.type), r.client, r.date, r.due, r.paid, r.currency, n(r.total - (r.taxAmt || 0)), n(r.taxAmt || 0), n(r.total), n(open(r) ? r.total : 0)]);
    const by = totals(rows); Object.keys(by).forEach(c => lines.push([T('Total'), '', '', '', '', '', c, n(by[c].sum - by[c].tax), n(by[c].tax), n(by[c].sum), n(by[c].open)]));
    return '\ufeff' + [head].concat(lines).map(l => l.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, r = list.find(x => x.id === b.dataset.id);
    if (a === 'late') { show = 'late'; year = 'all'; render(); $('bookRows').scrollIntoView({ block: 'nearest' }); return; }
    if (a === 'closeRemind') { reminding = null; tone = ''; render(); return; }
    if (a === 'copy') { try { await navigator.clipboard.writeText($('remindText').value); say(T('Copied.')); } catch (x) { $('remindText').select(); } return; }
    if (a === 'share') { try { await navigator.share({ text: $('remindText').value }); } catch (x) {} return; }
    if (!r) return;
    if (a === 'repeat') repeat(r);
    else if (a === 'open') { pending = null; F.set(r); say(T('{n} is open in the form.', { n: r.number })); }
    else if (a === 'receipt') { pending = { id: r.id, kind: 'receipt' }; F.set(Object.assign({}, r, { type: 'Receipt', number: '', date: r.paid || F.todayIso() })); say(T('The receipt is filled in. Check it, then download the PDF.')); }
    else {
      if (a === 'paid') { r.paid = F.todayIso(); if (reminding === r.id) reminding = null; }
      else if (a === 'unpaid') r.paid = '';
      else if (a === 'every') r.every = !r.every;
      else if (a === 'remind') { reminding = reminding === r.id ? null : r.id; tone = ''; }
      else if (a === 'del') { if (!confirm(T('Remove {n} from the list? The file you downloaded stays where it is.', { n: r.number }))) return; list = list.filter(x => x !== r); }
      write(); render();
      if (a === 'remind' && reminding && $('remindText')) $('remindText').closest('.bk-row').scrollIntoView({ block: 'nearest' });
    }
  });
  box.addEventListener('change', e => { if (e.target.matches('[data-tone]')) { tone = e.target.value; render(); } });
  box.addEventListener('input', e => { if (e.target.id === 'remindText') { const m = $('remindMail'); m.href = m.href.replace(/&body=.*/, '&body=' + encodeURIComponent(e.target.value)); } });
  $('bookYear').onchange = () => { year = $('bookYear').value; render(); };
  $('bookShow').onchange = () => { show = $('bookShow').value; render(); };
  $('bookCsv').onclick = () => saveFile(csv(), 'invoices-' + year + '.csv', 'text/csv;charset=utf-8');
  $('bookBackup').onclick = () => saveFile(JSON.stringify({ app: 'invoice-forge', invoices: list }, null, 1), 'invoice-list-backup.json', 'application/json');
  $('bookRestoreFile').onchange = async function () {
    const f = this.files[0]; this.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d.app !== 'invoice-forge' || !Array.isArray(d.invoices)) throw 0;
      const str = (v, n) => String(v == null ? '' : v).slice(0, n), num = v => +v || 0, date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '', have = new Set(list.map(r => r.id)); let n = 0;
      d.invoices.forEach(r => { if (!r || !date(r.date) || !r.id || have.has(r.id)) return; n++;
        list.push({ id: str(r.id, 40).replace(/[^\w]/g, ''), type: ['Quote', 'Invoice', 'Receipt'].includes(r.type) ? r.type : 'Invoice', number: str(r.number, 60), client: str(r.client, 200), address: str(r.address, 500), email: str(r.email, 200), date: r.date, due: date(r.due), dueSel: str(r.dueSel, 10), dueDate: date(r.dueDate), currency: /^[A-Z]{3}$/.test(r.currency) ? r.currency : 'USD',
          items: (Array.isArray(r.items) ? r.items : []).slice(0, 200).map(i => ({ desc: str(i.desc, 500), qty: num(i.qty), rate: num(i.rate) })), discount: str(r.discount, 20), tax: str(r.tax, 20), shipping: str(r.shipping, 20), notes: str(r.notes, 3000), pay: str(r.pay, 1000), biz: str(r.biz, 200), total: num(r.total), taxAmt: num(r.taxAmt), paid: date(r.paid), every: !!r.every, of: str(r.of, 60) }); });
      list.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0); write(); render(); say(T('Added from the backup: {n}', { n }));
    } catch (x) { say(T('That file is not a backup of your invoice list.')); }
  };
  I18N.onChange(render); render();
})();
