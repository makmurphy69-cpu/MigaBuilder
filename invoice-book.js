/* Invoice Forge: the book of saved invoices. Every document you download or print is kept in this browser, so you can
 * repeat last month's invoice, see what is unpaid, write a reminder and get the total of the year.
 * It also keeps your costs (with a photo of the receipt), draws the income of the year, makes all monthly invoices in one go
 * and can swap the lists with your other device over a direct link (miga-link.js).
 * The page gives it window.InvoiceForge: { get(), set(record), pdf(), keep(), money(n, currency), showDate, todayIso, addDays }. */
(function () {
  'use strict';
  const COSTS = 'invoice-forge-costs_v1', GONE = 'invoice-forge-gone_v1', KEY = 'invoice-forge-book_v1', F = window.InvoiceForge, $ = id => document.getElementById(id), box = $('book');
  if (!F || !box) return;
  const T = (s, map) => { let t = I18N.tr(s); for (const k in map || {}) t = t.split('{' + k + '}').join(map[k]); return t; };
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const lang = () => (I18N.getLang && I18N.getLang()) || 'en';
  const read = () => { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const load = (k, empty) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && Array.isArray(v) === Array.isArray(empty) ? v : empty; } catch (e) { return empty; } };
  const HERE = document.currentScript.src;
  let costs = load(COSTS, []), gone = load(GONE, {}), link = null, costPhoto = null; // gone: what was removed here, so the other device removes it too
  let list = read(), pending = null, year = '', show = 'all', reminding = null, tone = '';
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(list)); localStorage.setItem(COSTS, JSON.stringify(costs)); localStorage.setItem(GONE, JSON.stringify(gone)); return true; }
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
      const a = name(from, l), b = name(to, l); if (!a || !b || a === b && from.slice(0, 4) === to.slice(0, 4)) continue;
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
      const row = Object.assign({ id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), paid: '', every: false }, i >= 0 ? list[i] : {}, rec, { t: Date.now() });
      if (pending) {
        const from = list.find(r => r.id === pending.id);
        if (from && pending.kind === 'repeat' && rec.type === 'Invoice') { if (from.every) { row.every = true; from.every = false; from.t = Date.now(); } }
        if (from && pending.kind === 'receipt' && rec.type === 'Receipt') row.of = from.number;
        pending = null;
      }
      if (rec.type === 'Receipt') row.paid = rec.date;
      if (i >= 0) list[i] = row; else list.unshift(row);
      year = ''; if (write()) say(T('{n} is saved in your list below.', { n: rec.number })); render();
    },
    list: () => list.slice(), costs: () => costs.slice(), pack, merge, addMonths, moveMonth
  };

  function nextOf(r) {
    const today = F.todayIso(), next = addMonths(r.date, 1), date = next > today ? next : today;
    return Object.assign({}, r, { type: 'Invoice', number: '', date, dueDate: r.dueSel === 'custom' && r.dueDate ? F.addDays(date, Math.max(0, days(r.date, r.dueDate))) : '',
      items: r.items.map(i => Object.assign({}, i, { desc: moveMonth(i.desc, r.date, date) })), notes: moveMonth(r.notes, r.date, date) });
  }
  function repeat(r) {
    const next = nextOf(r), date = next.date; pending = { id: r.id, kind: 'repeat' }; F.set(next);
    say(T('The new invoice is filled in with the date {date}. Check it, then download the PDF.', { date: F.showDate(date) }));
  }
  const dueNow = () => list.filter(r => r.every && F.todayIso() >= F.addDays(addMonths(r.date, 1), -3));
  /* All monthly invoices that are due, made one after the other from their last one and saved in one ZIP. */
  let making = false;
  async function makeAll(btn) {
    const todo = dueNow().reverse(); if (making || !todo.length) return; making = true; btn.disabled = true;
    const before = F.get(), files = [], made = []; let failed = '';
    try {
      const Zip = await zipLib();
      for (const r of todo) {
        say(T('Making invoice {i} of {n}: {client}', { i: made.length + 1, n: todo.length, client: r.client || r.number }));
        pending = { id: r.id, kind: 'repeat' }; F.set(nextOf(r)); const d = await F.pdf(); F.keep(); files.push(d); made.push(r);
      }
      const z = new Zip(); files.forEach(d => z.file(d.base + '.pdf', d.blob));
      saveFile(await z.generateAsync({ type: 'blob' }), 'invoices-' + F.todayIso() + '.zip', 'application/zip');
    } catch (e) { failed = e.message || String(e); if (files.length) files.forEach(d => saveFile(d.blob, d.base + '.pdf', 'application/pdf')); }
    pending = null; making = false; F.set(Object.assign(before, { number: '' })); render(); box.scrollIntoView({ block: 'start' });
    say((made.length ? T('{n} invoices are ready and in your list. Look through them before you send them.', { n: made.length }) : '') + (failed ? ' ' + failed : ''));
  }
  function zipLib() { return window.JSZip ? Promise.resolve(window.JSZip) : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.2/jszip.min.js'; sc.onload = () => ok(window.JSZip); sc.onerror = () => no(new Error(T('Could not load the ZIP helper. Check the internet and try again.'))); document.head.appendChild(sc); }); }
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

  function rowsOf() { return list.filter(r => inYear(r) && (show === 'all' || show === 'open' && open(r) || show === 'late' && late(r))); }
  function totals(rows) {
    const by = {};
    rows.forEach(r => {
      if (r.type === 'Quote' || r.type === 'Receipt' && r.of) return; // a quote is no sale, and a receipt for an invoice is the same money
      const c = by[r.currency] = by[r.currency] || { n: 0, sum: 0, paid: 0, open: 0, late: 0, tax: 0 };
      c.n++; c.sum += r.total; c.tax += r.taxAmt || 0; if (open(r)) { c.open += r.total; if (late(r)) c.late += r.total; } else c.paid += r.total;
    });
    return by;
  }
  const inYear = r => year === 'all' || r.date.slice(0, 4) === year;
  // What is left: the sales without tax minus the costs without tax.
  function costSums(rows) { const by = {}; rows.forEach(c => { const o = by[c.currency] = by[c.currency] || { sum: 0, tax: 0 }; o.sum += c.amount; o.tax += c.tax || 0; }); return by; }

  /* Income per month (or per year with "All years"): one column, what is paid at the bottom and what is not on top. */
  function chart(cur) {
    const all = year === 'all', rows = list.filter(r => r.currency === cur && inYear(r)), cs = costs.filter(c => c.currency === cur && inYear(c)), lg = lang();
    let keys;
    if (all) { const ys = rows.concat(cs).map(r => +r.date.slice(0, 4)), a = Math.min(...ys), b = Math.max(...ys); keys = []; for (let y = Math.max(a, b - 14); y <= b; y++) keys.push(String(y)); }
    else keys = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0'));
    const name = (k, long) => { if (all) return k; try { return new Date(k + '-15T12:00:00').toLocaleDateString(lg, { month: long ? 'long' : 'short' }); } catch (e) { return k.slice(5); } };
    const data = keys.map(k => { const t = totals(rows.filter(r => r.date.startsWith(k)))[cur] || { sum: 0, paid: 0, open: 0, tax: 0 }, c = costSums(cs.filter(x => x.date.startsWith(k)))[cur] || { sum: 0, tax: 0 }; return { k, sum: t.sum, paid: t.paid, open: t.open, cost: c.sum, left: t.sum - t.tax - (c.sum - c.tax) }; });
    const max = Math.max(...data.map(d => d.sum)); if (!(max > 0)) return '';
    const p = Math.pow(10, Math.floor(Math.log10(max))), top = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= max), best = data.findIndex(d => d.sum === max), m = v => F.money(v, cur);
    const axis = v => { try { return new Intl.NumberFormat(lg, { notation: v >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(v); } catch (e) { return String(v); } };
    const tip = d => name(d.k, true) + ' · ' + T('Paid') + ' ' + m(d.paid) + ' · ' + T('Not paid yet') + ' ' + m(d.open);
    return '<figure class="bk-chart"><figcaption><b>' + esc(T(all ? 'Income per year' : 'Income per month') + ' (' + cur + ')') + '</b><span class="bk-key"><i class="p"></i>' + esc(T('Paid')) + '</span><span class="bk-key"><i class="o"></i>' + esc(T('Not paid yet')) + '</span></figcaption>' +
      '<div class="bk-plot" dir="ltr"><div class="bk-axis">' + [top, top / 2, 0].map(v => '<span>' + esc(axis(v)) + '</span>').join('') + '</div><div class="bk-cols">' +
      data.map((d, i) => '<button type="button" class="bk-col" data-tip="' + esc(tip(d)) + '" aria-label="' + esc(tip(d)) + '"><span class="bk-stack">' + (i === best ? '<em>' + esc(axis(d.sum)) + '</em>' : '') + (d.open ? '<i class="o" style="height:' + d.open / top * 100 + '%"></i>' : '') + (d.paid ? '<i class="p" style="height:' + d.paid / top * 100 + '%"></i>' : '') + '</span><small>' + esc(name(d.k)) + '</small></button>').join('') +
      '</div></div><p class="bk-tip" aria-live="polite">' + esc(T('Point at a column or tap it to see the amounts.')) + '</p>' +
      '<details><summary>' + esc(T('Show as a table')) + '</summary><div class="bk-scroll"><table><tr><th></th>' + ['Invoiced', 'Paid', 'Not paid yet', 'Costs', 'Left without tax'].map(h => '<th>' + esc(T(h)) + '</th>').join('') + '</tr>' + data.filter(d => d.sum || d.cost).map(d => '<tr><th>' + esc(name(d.k, true)) + '</th>' + [d.sum, d.paid, d.open, d.cost, d.left].map(v => '<td>' + esc(m(v)) + '</td>').join('') + '</tr>').join('') + '</table></div></details></figure>';
  }

  /* Tax per quarter: what your invoices took in, minus what you paid in your costs. By the date of the invoice, or by the day it was paid. */
  let byPaid = false; try { byPaid = localStorage.getItem('invoice-forge-tax-paid') === '1'; } catch (e) { /* private window */ }
  function quarters(cur) {
    const day = r => byPaid ? (r.paid || (r.type === 'Receipt' ? r.date : '')) : r.date, sales = list.filter(r => r.currency === cur && r.type !== 'Quote' && !(r.type === 'Receipt' && r.of) && day(r)), q = d => d.slice(0, 4) === year ? Math.floor((+d.slice(5, 7) - 1) / 3) : -1;
    const rows = [0, 1, 2, 3].map(i => { const s = sales.filter(r => q(day(r)) === i), c = costs.filter(x => x.currency === cur && q(x.date) === i), sum = (l, f) => Math.round(l.reduce((t, x) => t + f(x), 0) * 100) / 100, a = { net: sum(s, r => r.total - (r.taxAmt || 0)), tax: sum(s, r => r.taxAmt || 0), cnet: sum(c, x => x.amount - (x.tax || 0)), ctax: sum(c, x => x.tax || 0) }; a.pay = Math.round((a.tax - a.ctax) * 100) / 100; return a; });
    if (!rows.some(r => r.tax || r.ctax)) return '';
    const all = rows.reduce((t, r) => { for (const k in r) t[k] = Math.round(((t[k] || 0) + r[k]) * 100) / 100; return t; }, {}), m = v => esc(F.money(v, cur)), mon = n => { try { return new Date(year + '-' + String(n).padStart(2, '0') + '-15T12:00:00').toLocaleDateString(lang(), { month: 'short' }); } catch (e) { return n; } };
    const tr = (h, r, b) => '<tr' + (b ? ' class="bk-all"' : '') + '><th>' + h + '</th>' + '<td><b>' + m(Math.abs(r.pay)) + '</b> <small>' + esc(r.pay ? T(r.pay > 0 ? 'to pay' : 'to get back') : '') + '</small></td>' + [r.net, r.tax, r.cnet, r.ctax].map(v => '<td>' + m(v) + '</td>').join('') + '</tr>';
    return '<details class="bk-tax" data-cur="' + esc(cur) + '"' + (taxOpen.has(cur) ? ' open' : '') + '><summary>' + esc(T('Tax per quarter') + ' (' + cur + ')') + '</summary><label><span>' + esc(T('Count an invoice')) + '</span> <select data-tax><option value="">' + esc(T('by its date')) + '</option><option value="1"' + (byPaid ? ' selected' : '') + '>' + esc(T('when it is paid')) + '</option></select></label><div class="bk-scroll"><table><tr><th></th>' + ['Difference', 'Sales without tax', 'Tax on sales', 'Costs without tax', 'Tax on costs'].map(h => '<th>' + esc(T(h)) + '</th>').join('') + '</tr>' +
      rows.map((r, i) => tr(esc(T('Quarter {n}', { n: i + 1 })) + '<small>' + esc(mon(i * 3 + 1) + '–' + mon(i * 3 + 3)) + '</small>', r)).join('') + tr(esc(T('Whole year')), all, 1) + '</table></div><p class="hint">' + esc(T('From the invoices and costs in this browser. Leave out costs whose tax you may not take off, and check the sums before you send the tax form.')) + '</p></details>';
  }
  const taxOpen = new Set();
  $('bookTotals').addEventListener('change', e => { if (!e.target.matches('[data-tax]')) return; byPaid = !!e.target.value; try { localStorage.setItem('invoice-forge-tax-paid', byPaid ? '1' : ''); } catch (x) { /* private window */ } render(); const s = $('bookTotals').querySelector('details[open] [data-tax]'); if (s) s.focus(); });

  /* Costs: what you bought for the work, with a photo of the receipt kept in this browser. */
  const CATS = ['Material', 'Tools', 'Travel', 'Rent', 'Phone and internet', 'Advertising', 'Food', 'Other'];
  function renderCosts() {
    const rows = costs.filter(inYear).sort((a, b) => a.date < b.date ? 1 : -1);
    $('costCat').innerHTML = CATS.map(c => '<option value="' + c + '">' + esc(T(c)) + '</option>').join('');
    if (!$('costDate').value) $('costDate').value = F.todayIso();
    $('costRows').innerHTML = rows.map(c => '<div class="bk-row"><div class="bk-main"><b>' + esc(c.what || T(c.cat)) + '</b> <span>' + esc(T(c.cat)) + '</span><small>' + esc(F.showDate(c.date) + (c.trip ? ' · 🚗 ' + dist(c.trip.km) + ' ' + c.trip.unit + (c.trip.car ? ' · ' + c.trip.car : '') : '')) + '</small></div><div class="bk-sum"><b>' + esc(F.money(c.amount, c.currency)) + '</b>' + (c.tax ? '<span class="bk-state">' + esc(T('of which tax {sum}', { sum: F.money(c.tax, c.currency) })) + '</span>' : '') + '</div><div class="bk-acts">' + (c.trip ? '<button type="button" data-c="again" data-id="' + esc(c.id) + '">' + esc(T('🔁 Same trip again')) + '</button>' : '') + (c.photo ? '<button type="button" data-c="photo" data-id="' + esc(c.id) + '">' + esc(T('📷 Receipt photo')) + '</button>' : '') + '<button type="button" data-c="del" data-id="' + esc(c.id) + '" aria-label="' + esc(T('Remove')) + '">✕</button></div></div>').join('');
  }
  /* Trips with your own car: where, why and how far. Each becomes a cost, and the year comes out as a driving log. */
  const dist = v => String(Math.round(v * 10) / 10), CAR = 'invoice-forge-car';
  function tripOf() { const a = $('tripA').value.trim(), b = $('tripB').value.trim(), one = number($('tripKm').value), back = $('tripBack').checked, rate = Math.max(0, number($('tripRate').value)), km = Math.round(one * (back ? 2 : 1) * 10) / 10; return { car: $('tripCar').value.trim(), from: $('tripFrom').value.trim(), to: $('tripTo').value.trim(), why: $('tripWhy').value.trim(), km, unit: $('tripUnit').value, rate, a, b, back }; }
  function tripSum() { const t = tripOf(); $('tripSay').textContent = t.km > 0 ? dist(t.km) + ' ' + t.unit + (t.rate ? ' × ' + t.rate + ' = ' + F.money(Math.round(t.km * t.rate * 100) / 100, F.get().currency) : '') : ''; }
  function trips() { return costs.filter(c => c.trip && inYear(c)).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.t || 0) - (y.t || 0)); }
  /* The usual trips, learnt from the trips that are written down: the most used first, each way on its own. Two places that were driven between before also give the distance. */
  const same = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
  function usual() {
    const by = new Map(); costs.filter(c => c.trip && c.trip.from && c.trip.to).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.t || 0) - (y.t || 0)).forEach(c => { const t = c.trip, k = same(t.from) + '|' + same(t.to), o = by.get(k); by.set(k, { t, n: (o ? o.n : 0) + 1, last: c.date }); });
    return [...by.values()].sort((x, y) => y.n - x.n || (x.last < y.last ? 1 : x.last > y.last ? -1 : 0));
  }
  const oneWay = t => t.back ? t.km / 2 : t.km;
  /* The cars, by the name that is written with the trip: the one that was used last comes first. Each has its own meter, its own rate and its own log. */
  const byDay = (x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : (x.t || 0) - (y.t || 0);
  function cars(l) { const by = new Map(); l.slice().sort(byDay).forEach(c => { const k = same(c.trip.car || ''), o = by.get(k); by.delete(k); by.set(k, { key: k, name: c.trip.car || '', last: c.trip, l: (o ? o.l : []).concat(c) }); }); return [...by.values()].reverse(); }
  function useCar() { // the meter goes on where this car stopped
    const k = same($('tripCar').value), c = k && cars(costs.filter(x => x.trip)).find(x => x.key === k); if (!$('tripB').value) $('tripA').value = c ? c.last.b : ''; if (!c) return; $('tripUnit').value = c.last.unit; $('tripRate').value = c.last.rate || ''; tripSum();
  }
  $('tripCar').addEventListener('change', useCar);
  function renderUsual() {
    const l = usual(), places = new Map(); l.forEach(u => [u.t.from, u.t.to].forEach(p => { if (!places.has(same(p))) places.set(same(p), p); }));
    $('tripPlaces').replaceChildren(...[...places.values()].slice(0, 200).map(p => { const o = document.createElement('option'); o.value = p; return o; }));
    $('tripUsual').hidden = !l.length; $('tripPicks').replaceChildren(...l.slice(0, 6).map(u => { const k = document.createElement('button'), s = document.createElement('small'); k.type = 'button'; k.textContent = u.t.from + (u.t.back ? ' ⇄ ' : ' → ') + u.t.to + ' '; s.textContent = dist(u.t.km) + ' ' + u.t.unit; k.append(s); k.onclick = () => fillTrip(u.t); return k; }));
  }
  let guessed = '';
  function guess() { // both places known: the distance comes by itself, unless something else is written there
    const a = same($('tripFrom').value), z = same($('tripTo').value), km = $('tripKm'); if (km.value && km.value !== guessed) return;
    const u = a && z && a !== z && usual().find(x => { const f = same(x.t.from), t = same(x.t.to); return f === a && t === z || f === z && t === a; });
    if (u) { km.value = guessed = dist(oneWay(u.t)); $('tripUnit').value = u.t.unit; } else if (guessed) km.value = guessed = '';
  }
  function fillTrip(t) {
    $('tripBox').open = true; $('tripDate').value = F.todayIso(); $('tripFrom').value = t.from; $('tripTo').value = t.to; $('tripCar').value = t.car || ''; $('tripWhy').value = t.why; $('tripKm').value = dist(oneWay(t)); guessed = ''; $('tripBack').checked = t.back; $('tripUnit').value = t.unit; $('tripRate').value = t.rate || ''; $('tripA').value = $('tripB').value = ''; if (t.car) { const rate = $('tripRate').value; useCar(); $('tripUnit').value = t.unit; $('tripRate').value = rate; } tripSum(); $('tripMsg').textContent = T('Filled in for today. Check it, then add it.'); $('tripAdd').focus({ preventScroll: true }); $('tripAdd').scrollIntoView({ block: 'nearest' });
  }
  function tripCsv(only) {
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+@\t]|^-(?!\d)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, l = only || trips(), named = l.some(c => c.trip.car), sum = {}; l.forEach(c => { const k = c.trip.unit + ' ' + c.currency, s = sum[k] = sum[k] || [0, 0, c.trip.unit, c.currency]; s[0] += c.trip.km; s[1] += c.amount; });
    return '\ufeff' + [['Date', 'From', 'To', 'Why the trip?', 'Meter at the start', 'Meter at the end', 'Distance', 'Unit', 'Money per km or mile', 'Amount', 'Currency'].concat(named ? ['Car'] : []).map(h => T(h))].concat(l.map(c => [c.date, c.trip.from, c.trip.to, c.trip.why, c.trip.a, c.trip.b, dist(c.trip.km), c.trip.unit, c.trip.rate || '', c.amount.toFixed(2), c.currency].concat(named ? [c.trip.car || ''] : [])), Object.values(sum).map(s => [T('Total'), '', '', '', '', '', dist(s[0]), s[2], '', s[1].toFixed(2), s[3]])).map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function renderTrips() {
    renderUsual(); signMonths();
    if (!$('tripDate').value) $('tripDate').value = F.todayIso(); const l = trips(), by = {}; l.forEach(c => { by[c.trip.unit] = (by[c.trip.unit] || 0) + c.trip.km; });
    $('tripYear').hidden = !l.length; $('tripTotal').textContent = (year === 'all' ? T('All years') : year) + ': ' + Object.keys(by).map(u => dist(by[u]) + ' ' + u).join(' + ') + ' · ' + T('Trips: {n}', { n: l.length });
    const all = cars(costs.filter(c => c.trip && c.trip.car)), mine = cars(l).sort((x, y) => x.key < y.key ? -1 : 1), many = mine.length > 1; $('tripCars').replaceChildren(...all.slice(0, 30).map(c => { const o = document.createElement('option'); o.value = c.name; return o; }));
    $('tripCsv').hidden = many; $('tripLogs').hidden = !many; $('tripLogs').replaceChildren(...(many ? mine : []).map(c => { const r = document.createElement('p'), s = document.createElement('span'), n = document.createElement('b'), k = document.createElement('button'), km = {}; r.className = 'bk-read'; c.l.forEach(x => { km[x.trip.unit] = (km[x.trip.unit] || 0) + x.trip.km; }); n.textContent = '🚗 ' + carName(c); s.textContent = ': ' + Object.keys(km).map(u => dist(km[u]) + ' ' + u).join(' + ') + ' · ' + T('Trips: {n}', { n: c.l.length }) + ' '; k.type = 'button'; k.textContent = T('⬇ Driving log (CSV)'); k.setAttribute('aria-label', k.textContent + ': ' + carName(c)); k.onclick = () => saveFile(tripCsv(c.l), logName(c), 'text/csv;charset=utf-8'); r.append(n, s, k); return r; }));
  }
  /* One month on paper, for an employer or for the book-keeping: every trip, the sums, and lines to sign on. */
  const monthName = m => new Date(m + '-01T12:00').toLocaleDateString(lang() || undefined, { month: 'long', year: 'numeric' });
  let signChosen = false; const pads = ['signDriver', 'signBoss'].map(id => pad($(id))); let signedFor = '';
  // A box to sign in. ink() gives the signature without the empty space round it.
  function pad(c) {
    const g = c.getContext('2d'); let box = null, last = null; const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }, clear = () => { g.clearRect(0, 0, c.width, c.height); box = last = null; };
    const line = p => { const q = last || p; g.strokeStyle = '#12306b'; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0] + .01, p[1]); g.stroke(); [q, p].forEach(z => { box = box ? [Math.min(box[0], z[0]), Math.min(box[1], z[1]), Math.max(box[2], z[0]), Math.max(box[3], z[1])] : [z[0], z[1], z[0], z[1]]; }); last = p; };
    c.addEventListener('pointerdown', e => { e.preventDefault(); c.setPointerCapture(e.pointerId); last = null; line(at(e)); }); c.addEventListener('pointermove', e => { if (last && c.hasPointerCapture(e.pointerId)) (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(x => line(at(x))); }); ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { last = null; }));
    return { clear, ink() { if (!box) return ''; const x = Math.max(0, box[0] - 8), y = Math.max(0, box[1] - 8), w = Math.min(c.width, box[2] + 8) - x, h = Math.min(c.height, box[3] + 8) - y, o = document.createElement('canvas'); o.width = Math.ceil(w); o.height = Math.ceil(h); o.getContext('2d').drawImage(c, -x, -y); return o.toDataURL('image/png'); } };
  }
  /* The customer signs a quote or a finished job on this screen: first what it says, then the name and the signature. */
  const custPad = pad($('custPad')); let custDoc = null; $('custPad').setAttribute('aria-label', T('Signature of the customer'));
  $('custSign').onclick = () => {
    const d = custDoc = F.doc(), cur = F.get().currency, p = (t, c) => { const e = document.createElement('p'); e.textContent = t; if (c) e.className = c; return e; }, ul = document.createElement('ul'); if (!d.hasItems) { $('custState').textContent = I18N.t('errorNoItems'); return; }
    ul.append(...d.items.map(i => { const r = document.createElement('li'), s = document.createElement('span'), n = document.createElement('b'); s.textContent = (i.qty !== 1 ? i.qty + ' × ' : '') + i.desc; n.textContent = F.money(i.lineTotal, cur); r.append(s, n); return r; }));
    $('custDoc').replaceChildren(p(d.word + ' ' + d.number + ' · ' + d.biz), p(d.client), ul, p(T('Total') + ': ' + F.money(d.total, cur), 'cust-sum')); if (d.notes) $('custDoc').append(p(d.notes));
    custPad.clear(); $('custName').value = F.get().client; $('custSay').textContent = ''; $('custBox').showModal();
  };
  $('custClear').onclick = () => custPad.clear(); $('custShut').onclick = () => $('custBox').close(); $('custDel').onclick = () => F.sign(null);
  $('custOk').onclick = () => { const img = custPad.ink(), name = $('custName').value.trim(); if (!name || !img) { $('custSay').textContent = T(name ? 'Sign in the box first.' : 'Write the name first.'); return; } $('custBox').close(); F.sign({ img, name, date: F.todayIso(), key: custDoc.key }); };
  ['signDriver', 'signBoss'].forEach((id, i) => { $(id).setAttribute('aria-label', T(i ? 'Signature of the one who approves' : 'Signature of the driver')); document.querySelector('[data-clear=' + id + ']').onclick = () => pads[i].clear(); });
  $('signMonth').onchange = () => { signChosen = true; signedMonth(); };
  const signedMonth = () => { if ($('signMonth').value !== signedFor) { pads.forEach(p => p.clear()); signedFor = $('signMonth').value; } }; // a signature is for one month only
  function signMonths() {
    const l = [...new Set(costs.filter(c => c.trip).map(c => c.date.slice(0, 7)))].sort().reverse(), was = $('signMonth').value; $('tripSign').hidden = !l.length;
    $('signMonth').replaceChildren(...l.map(m => { const o = document.createElement('option'); o.value = m; o.textContent = monthName(m); return o; })); if (signChosen && l.includes(was)) $('signMonth').value = was; // else the newest
    signedMonth();
  }
  function signPage(m, who) {
    const mark = i => { const d = pads[i].ink(); return d ? '<span><img src="' + d + '" alt=""><b>' + esc(F.showDate(F.todayIso())) + '</b></span>' : ''; };
    const l = costs.filter(c => c.trip && c.date.slice(0, 7) === m).sort(byDay), meter = l.some(c => c.trip.a || c.trip.b), groups = cars(l).sort((x, y) => x.key < y.key ? -1 : 1), named = l.some(c => c.trip.car), P = F.get(), add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
    const sums = g => { const km = {}, sum = {}; g.forEach(c => { add(km, c.trip.unit, c.trip.km); if (c.amount) add(sum, c.currency, c.amount); }); return [Object.keys(km).map(u => dist(km[u]) + ' ' + u).join(' + '), Object.keys(sum).map(c => F.money(sum[c], c)).join(' + ')]; };
    const th = h => '<th' + (h === 'Distance' || h === 'Amount' ? ' class="n"' : '') + '>' + esc(T(h)) + '</th>', table = g => '<div class="t" tabindex="0"><table><thead><tr>' + ['Date', 'From', 'To', 'Why the trip?'].concat(meter ? ['Meter at the start', 'Meter at the end'] : [], ['Distance', 'Amount']).map(th).join('') + '</tr></thead><tbody>' + g.map(c => '<tr>' + [new Date(c.date + 'T12:00').toLocaleDateString(lang() || undefined, { day: 'numeric', month: 'short' }).replace(/ /g, '\u00a0'), c.trip.from, c.trip.to + (c.trip.back ? ' ⇄' : ''), c.trip.why].concat(meter ? [c.trip.a, c.trip.b] : []).map(x => '<td>' + esc(x) + '</td>').join('') + '<td class="n">' + esc(dist(c.trip.km) + ' ' + c.trip.unit) + '</td><td class="n">' + (c.amount ? esc(F.money(c.amount, c.currency)) : '') + '</td></tr>').join('') + '</tbody><tfoot><tr><th colspan="' + (meter ? 6 : 4) + '">' + esc(T('Total') + ' · ' + T('Trips: {n}', { n: g.length })) + '</th><th class="n">' + esc(sums(g)[0]) + '</th><th class="n">' + esc(sums(g)[1]) + '</th></tr></tfoot></table></div>';
    const title = T('Driving log') + ' – ' + monthName(m), all = sums(l), biz = P.biz;
    return '<!DOCTYPE html><html lang="' + esc(lang() || 'en') + '"' + (lang() === 'ar' ? ' dir="rtl"' : '') + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>body{font:14px/1.45 system-ui,sans-serif;color:#16202b;margin:28px auto;max-width:900px;padding:0 16px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:22px 0 6px}p{margin:2px 0}table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border-bottom:1px solid #c9ced4;padding:6px;text-align:start;vertical-align:top;overflow-wrap:break-word}thead th{border-bottom:2px solid #16202b;font-size:12px}.n{text-align:end;white-space:nowrap}tr,.sign{break-inside:avoid}thead{display:table-header-group}tfoot{display:table-row-group}.all{margin-top:16px;font-weight:700}.sign{display:grid;grid-template-columns:1fr 1fr;gap:34px;margin-top:64px}.sign div{border-top:1px solid #16202b;padding-top:5px;position:relative}.sign span{position:absolute;bottom:100%;left:0;right:0;display:flex;justify-content:space-between;align-items:flex-end;gap:8px;padding-bottom:4px}.sign img{max-height:54px;max-width:62%;min-width:0;flex-shrink:1;object-fit:contain}.sign b{font-weight:400;min-width:0;text-align:end}@media(max-width:600px){body{font-size:12px;padding:0 8px;margin-top:12px}th,td{padding:5px 4px}.t{overflow-x:auto}}@media print{body{margin:0;max-width:none}}@page{margin:16mm}</style></head><body><h1>' + esc(title) + '</h1>' + (biz ? '<p>' + esc(biz) + '</p>' : '') + (who ? '<p>' + esc(T('Name of the driver')) + ': <b>' + esc(who) + '</b></p>' : '') +
      groups.map(g => (named ? '<h2>🚗 ' + esc(carName(g)) + '</h2>' : '') + table(g.l)).join('') + (groups.length > 1 ? '<p class="all">' + esc(T('All cars together') + ': ' + all.filter(Boolean).join(' · ')) + '</p>' : '') + '<div class="sign"><div>' + mark(0) + esc(T('Date and signature of the driver')) + '</div><div>' + mark(1) + esc(T('Date and signature, approved by')) + '</div></div></body></html>';
  }
  try { $('signName').value = localStorage.getItem('invoice-forge-driver') || ''; } catch (e) { /* private window */ }
  $('signBtn').onclick = () => {
    const who = $('signName').value.trim(), w = window.open('', '_blank'); if (!w) { $('tripMsg').textContent = I18N.t('errorPopupBlocked'); return; } try { localStorage.setItem('invoice-forge-driver', who); } catch (e) { /* private window */ }
    w.document.open(); w.document.write(signPage($('signMonth').value, who)); w.document.close(); w.focus(); setTimeout(() => { try { w.print(); } catch (e) { /* closed again */ } }, 400);
  };
  const carName = c => c.name || T('Without the name of a car'), logName = c => 'trips-' + year + '-' + (c.key.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'no-car') + '.csv';
  const tripLogs = () => { const l = cars(trips()); return l.length > 1 ? l.map(c => [logName(c), tripCsv(c.l)]) : l.length ? [['trips-' + year + '.csv', tripCsv()]] : []; }; // for the ZIP with everything
  { let car = {}; try { car = JSON.parse(localStorage.getItem(CAR)) || {}; } catch (e) { /* nothing kept */ } $('tripUnit').value = car.unit || (/USD|GBP/.test(F.get().currency) && lang() === 'en' ? 'mi' : 'km'); $('tripRate').value = car.rate || ''; $('tripCar').value = typeof car.car === 'string' ? car.car : ''; }
  $('tripForm').addEventListener('input', e => {
    if (e.target.id === 'tripA' || e.target.id === 'tripB') { const a = number($('tripA').value), b = number($('tripB').value); if ($('tripA').value && b > a) { $('tripKm').value = dist(b - a); $('tripBack').checked = false; guessed = ''; } }
    if (e.target.id === 'tripFrom' || e.target.id === 'tripTo') guess(); tripSum();
  });
  $('tripForm').addEventListener('submit', e => {
    e.preventDefault(); const t = tripOf(), say = (m, id) => { $('tripMsg').textContent = T(m); if (id) $(id).focus(); }; if (!t.from || !t.to) return say('Write where the trip started and where it went.', t.from ? 'tripTo' : 'tripFrom'); if (!(t.km > 0)) return say('Write how far it was.', 'tripKm');
    const c = newCost($('tripDate').value, t.from + ' – ' + t.to + (t.why ? ': ' + t.why : ''), 'Travel', Math.round(t.km * t.rate * 100) / 100, ''); c.trip = t; costs.push(c); year = c.date.slice(0, 4);
    try { localStorage.setItem(CAR, JSON.stringify({ unit: t.unit, rate: $('tripRate').value.trim(), car: t.car })); } catch (x) { /* private window */ } const ok = write(); render();
    ['tripTo', 'tripWhy', 'tripKm', 'tripA', 'tripB'].forEach(i => { $(i).value = ''; }); if (t.b) $('tripA').value = t.b; $('tripBack').checked = false; guessed = ''; tripSum(); if (ok) say(t.rate ? 'Added.' : 'Added without money, because the amount per km or mile is empty.', 'tripFrom');
  });
  if ($('tripCar').value) useCar();
  $('tripCsv').onclick = () => saveFile(tripCsv(), 'trips-' + year + '.csv', 'text/csv;charset=utf-8');
  const number = v => { let t = String(v).replace(/[^\d.,-]/g, ''); const c = t.lastIndexOf(','), d = t.lastIndexOf('.'); if (c > d && (d > 0 || t.length - c !== 4)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, ''); return parseFloat(t) || 0; };
  async function small(file) { // a readable copy of the receipt, not the 5 MB original
    const b = await createImageBitmap(file), k = Math.min(1, 1500 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/jpeg', .8));
  }
  $('costPhoto').onchange = async function () { if (this.files.length > 1) { const all = [...this.files]; this.value = ''; costPhoto = null; $('costPhotoName').textContent = ''; $('costReadRow').hidden = true; return addPile(all); } const f = this.files[0]; costPhoto = null; $('costReadRow').hidden = !f; $('costReadSay').textContent = T('The photo is read on your device.'); $('costPhotoName').textContent = ''; if (!f) return; try { costPhoto = await small(f); $('costPhotoName').textContent = '✓ ' + f.name; } catch (e) { $('costPhotoName').textContent = T('This picture could not be opened.'); } };
  /* The amount, tax, date and shop from the photo. Only empty boxes are filled, and the person checks them. */
  $('costRead').onclick = async function () {
    const f = $('costPhoto').files[0], out = $('costReadSay'); if (!f) return; this.disabled = true;
    try {
      await reader();
      const cur = F.get().currency, text = await MenuPhoto.read(f, lang().slice(0, 2), (t, p) => { out.textContent = p === undefined ? T('Getting the text reader ready (downloads once)…') : T('Reading the receipt…') + ' ' + p + '%'; });
      if ($('costPhoto').files[0] !== f) return;
      const r = ReceiptRead.parse(text, { today: F.todayIso(), monthFirst: cur === 'USD' }), num = v => v.toFixed(2);
      if (!r.total) { out.textContent = T('No amount was found. Try a sharper photo, straight from above, or type it.'); $('costAmount').focus(); return; }
      if (!$('costAmount').value) $('costAmount').value = num(r.total); if (!$('costTax').value && r.tax) $('costTax').value = num(r.tax); if (!$('costWhat').value) $('costWhat').value = r.shop; if (r.date) $('costDate').value = r.date;
      out.textContent = T('Filled in from the photo. Check it against the receipt before you add it.') + (r.date ? '' : ' ' + T('The date was not found.')); $('costAmount').focus();
    } catch (e) { out.textContent = T('The photo could not be read. Check your internet connection and try again.'); } finally { this.disabled = false; }
  };
  function reader() { return window.MenuPhoto ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('menu-photo.js', HERE).href; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  /* A whole pile of receipts: every photo becomes a row that is filled in by the text reader. The person checks the rows and adds them together. */
  let pile = [], piling = false;
  const field = (x, k) => x.el.querySelector('[data-p=' + k + ']');
  const newCost = (date, what, cat, amount, tax) => ({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), date: date || F.todayIso(), what: what.trim(), cat, amount, tax: Math.min(amount, Math.max(0, number(tax))), currency: F.get().currency });
  function pileState(now) {
    $('pile').hidden = !pile.length; const left = pile.filter(x => !x.read).length, miss = pile.filter(x => x.read && !(number(field(x, 'amount').value) > 0)).length;
    $('pileAdd').disabled = !!left || !pile.length; $('pileSay').textContent = now || (left ? T('Reading the receipts…') : T('Receipts read: {n}. Check the amounts, then add them.', { n: pile.length }) + (miss ? ' ' + T('Without an amount: {n}. Type it, or remove the row.', { n: miss }) : ''));
  }
  function checkRow(x) { // an amount is missing, or the same cost is already in the list
    const a = number(field(x, 'amount').value), d = field(x, 'date').value; field(x, 'amount').classList.toggle('miss', x.read && !(a > 0));
    x.el.querySelector('.hint').textContent = !x.read ? T('Waiting…') : x.bad ? T('The photo could not be read. Type the amount.') : a > 0 && costs.some(c => c.date === d && Math.abs(c.amount - a) < .005) ? T('The same date and amount is already in your costs.') : !x.dated ? T('The date was not found.') : '';
  }
  async function addPile(files) {
    for (const f of files) {
      const x = { f, el: document.createElement('div'), read: false, dated: false, url: URL.createObjectURL(f) }; x.el.className = 'pile-row';
      x.el.innerHTML = '<a target="_blank" rel="noopener"><img alt="' + esc(T('Receipt photo')) + '"></a><div class="pile-in"><label>' + esc(T('Amount with tax')) + '<input data-p="amount" inputmode="decimal"></label><label>' + esc(T('Tax')) + '<input data-p="tax" inputmode="decimal"></label><label>' + esc(T('Date')) + '<input type="date" data-p="date"></label><label>' + esc(T('What was it?')) + '<input data-p="what" maxlength="200"></label><label>' + esc(T('Kind')) + '<select data-p="cat">' + $('costCat').innerHTML + '</select></label><p class="hint"></p></div><button type="button" aria-label="' + esc(T('Remove')) + '">✕</button>';
      x.el.querySelector('img').src = x.el.querySelector('a').href = x.url; field(x, 'date').value = F.todayIso(); x.el.oninput = () => { checkRow(x); if (!piling) pileState(); }; x.el.querySelector('button').onclick = () => drop(x); pile.push(x); $('pileRows').appendChild(x.el); checkRow(x);
    }
    pileState(); if (piling) return; piling = true; let x;
    while ((x = pile.find(y => !y.read))) {
      const here = x, nr = () => T('Receipt {i} of {n}:', { i: pile.indexOf(here) + 1, n: pile.length });
      try {
        await reader(); const cur = F.get().currency, text = await MenuPhoto.read(x.f, lang().slice(0, 2), t => { if (pile.includes(here)) pileState(nr() + ' ' + (/downloads once/.test(t) && !window.Tesseract ? T('Getting the text reader ready (downloads once)…') : T('Reading the receipt…'))); }), r = ReceiptRead.parse(text, { today: F.todayIso(), monthFirst: cur === 'USD' }), put = (k, v) => { if (v && !field(here, k).value) field(here, k).value = v; };
        put('amount', r.total ? r.total.toFixed(2) : ''); put('tax', r.tax ? r.tax.toFixed(2) : ''); put('what', r.shop); if (r.date) { field(x, 'date').value = r.date; x.dated = true; }
      } catch (e) { x.bad = true; }
      x.read = true; checkRow(x); pileState();
    }
    piling = false; pileState();
  }
  function drop(x) { URL.revokeObjectURL(x.url); x.el.remove(); pile = pile.filter(y => y !== x); x.read = true; if (!piling || !pile.length) pileState(); }
  $('pileStop').onclick = () => { if (confirm(T('Remove these receipts from the list? Nothing is added.'))) pile.slice().forEach(drop); };
  $('pileAdd').onclick = async function () {
    this.disabled = true; let n = 0;
    for (const x of pile.slice()) {
      const a = number(field(x, 'amount').value); if (!(a > 0)) continue; const c = newCost(field(x, 'date').value, field(x, 'what').value, field(x, 'cat').value, a, field(x, 'tax').value);
      if (window.MigaStore) try { c.photo = !!await MigaStore.set('receipt-' + c.id, await small(x.f)); } catch (e) { /* a file that is no picture */ }
      costs.push(c); year = c.date.slice(0, 4); drop(x); n++;
    }
    if (n && write()) $('costMsg').textContent = T('Costs added: {n}', { n }); render(); pileState(); const m = pile[0]; if (m) field(m, 'amount').focus();
  };
  $('costForm').addEventListener('submit', async e => {
    e.preventDefault(); const amount = number($('costAmount').value); if (!(amount > 0)) { $('costMsg').textContent = T('Type how much it cost.'); $('costAmount').focus(); return; }
    const c = newCost($('costDate').value, $('costWhat').value, $('costCat').value, amount, $('costTax').value);
    if (costPhoto && window.MigaStore) c.photo = !!await MigaStore.set('receipt-' + c.id, costPhoto);
    costs.push(c); year = c.date.slice(0, 4); const cat = c.cat; if (write()) $('costMsg').textContent = T('Added.');
    ['costWhat', 'costAmount', 'costTax', 'costPhoto'].forEach(id => { $(id).value = ''; }); costPhoto = null; $('costPhotoName').textContent = ''; $('costReadRow').hidden = true; render(); $('costCat').value = cat; $('costWhat').focus();
  });
  $('costRows').addEventListener('click', async e => {
    const b = e.target.closest('[data-c]'), c = b && costs.find(x => x.id === b.dataset.id); if (!c) return;
    if (b.dataset.c === 'again') return fillTrip(c.trip);
    if (b.dataset.c === 'photo') { const old = b.closest('.bk-row').querySelector('img'); if (old) { old.remove(); return; } const blob = await MigaStore.get('receipt-' + c.id); if (!blob) { $('costMsg').textContent = T('The photo is only on the device where you added it.'); return; } const i = new Image(); i.className = 'bk-photo'; i.alt = T('Receipt photo'); i.src = URL.createObjectURL(blob); i.onload = () => URL.revokeObjectURL(i.src); b.closest('.bk-row').appendChild(i); }
    else if (confirm(T('Remove this cost?'))) { costs = costs.filter(x => x !== c); gone[c.id] = Date.now(); if (window.MigaStore) MigaStore.del('receipt-' + c.id); write(); render(); }
  });
  function render() {
    const years = [...new Set(list.concat(costs).map(r => r.date.slice(0, 4)))].sort().reverse();
    if (!year || year !== 'all' && !years.includes(year)) year = years[0] || 'all';
    $('bookEmpty').hidden = !!(list.length || costs.length); $('bookFull').hidden = !(list.length || costs.length);
    $('bookYear').innerHTML = years.map(y => '<option value="' + y + '">' + y + '</option>').join('') + '<option value="all">' + esc(T('All years')) + '</option>'; $('bookYear').value = year;
    $('bookShow').value = show;
    const dueSoon = dueNow(), lateRows = list.filter(late);
    $('bookNews').innerHTML = (dueSoon.length > 1 ? '<div class="bk-news"><span>🔁 ' + esc(T('{n} monthly invoices are due now.', { n: dueSoon.length })) + '</span><button type="button" data-a="all">' + esc(T('Make all of them (ZIP)')) + '</button></div>' : '') + dueSoon.map(r => '<div class="bk-news"><span>🔁 ' + esc(T('Time for the monthly invoice to {client}', { client: r.client || r.number })) + '</span><button type="button" data-a="repeat" data-id="' + esc(r.id) + '">' + esc(T('Make it now')) + '</button></div>').join('') +
      (lateRows.length ? '<div class="bk-news late"><span>⏰ ' + esc(T('Unpaid after the due date: {n}', { n: lateRows.length })) + '</span><button type="button" data-a="late">' + esc(T('Show them')) + '</button></div>' : '');
    const by = totals(list.filter(inYear)), cs = costSums(costs.filter(inYear)); Object.keys(cs).forEach(c => { by[c] = by[c] || { sum: 0, paid: 0, open: 0, late: 0, tax: 0 }; });
    $('bookTotals').querySelectorAll('.bk-tax').forEach(d => taxOpen[d.open ? 'add' : 'delete'](d.dataset.cur)); // stays as it was
    $('bookTotals').innerHTML = Object.keys(by).map(c => { const t = by[c], tile = (label, v, cls) => '<div class="bk-tile ' + (cls || '') + '"><span>' + esc(T(label)) + '</span><b>' + esc(F.money(v, c)) + '</b></div>';
      return '<div class="bk-tiles">' + tile('Invoiced', t.sum) + tile('Paid', t.paid, 'ok') + tile('Not paid yet', t.open) + (t.late ? tile('Of this, late', t.late, 'late') : '') + (t.tax ? tile('Tax in the total', t.tax) : '') + (cs[c] ? tile('Costs', cs[c].sum) + tile('Left without tax', t.sum - t.tax - cs[c].sum + cs[c].tax, 'ok') : '') + '</div>' + chart(c) + (year === 'all' ? '' : quarters(c)); }).join('');
    renderCosts(); renderTrips(); const rows = rowsOf();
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
    const rows = list.filter(inYear).sort((a, b) => a.date < b.date ? -1 : 1), n = v => (Math.round(v * 100) / 100).toFixed(2);
    // a cell that starts with = + - or @ could run as a formula in a spreadsheet
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+@\t]|^-(?!\d)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const head = ['Number', 'Type', 'Client', 'Date', 'Due', 'Paid', 'Currency', 'Before tax', 'Tax', 'Total', 'Not paid yet'].map(h => T(h));
    const lines = rows.map(r => [r.number, T(r.type), r.client, r.date, r.due, r.paid, r.currency, n(r.total - (r.taxAmt || 0)), n(r.taxAmt || 0), n(r.total), n(open(r) ? r.total : 0)]);
    const cr = costs.filter(inYear).sort((a, b) => a.date < b.date ? -1 : 1); cr.forEach(c => lines.push(['', T('Cost'), c.what || T(c.cat), c.date, '', c.date, c.currency, n(-(c.amount - c.tax)), n(-c.tax), n(-c.amount), '']));
    const by = totals(rows); Object.keys(by).forEach(c => lines.push([T('Total'), '', '', '', '', '', c, n(by[c].sum - by[c].tax), n(by[c].tax), n(by[c].sum), n(by[c].open)]));
    const cs = costSums(cr); Object.keys(cs).forEach(c => { const s = by[c] || { sum: 0, tax: 0 }; lines.push([T('Left after costs'), '', '', '', '', '', c, n(s.sum - s.tax - cs[c].sum + cs[c].tax), n(s.tax - cs[c].tax), n(s.sum - cs[c].sum), '']); });
    return '\ufeff' + [head].concat(lines).map(l => l.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, r = list.find(x => x.id === b.dataset.id);
    if (a === 'late') { show = 'late'; year = 'all'; render(); $('bookRows').scrollIntoView({ block: 'nearest' }); return; }
    if (a === 'all') return makeAll(b);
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
      else if (a === 'del') { if (!confirm(T('Remove {n} from the list? The file you downloaded stays where it is.', { n: r.number }))) return; list = list.filter(x => x !== r); gone[r.id] = Date.now(); }
      r.t = Date.now();
      write(); render();
      if (a === 'remind' && reminding && $('remindText')) $('remindText').closest('.bk-row').scrollIntoView({ block: 'nearest' });
    }
  });
  box.addEventListener('change', e => { if (e.target.matches('[data-tone]')) { tone = e.target.value; render(); } });
  box.addEventListener('input', e => { if (e.target.id === 'remindText') { const m = $('remindMail'); m.href = m.href.replace(/&body=.*/, '&body=' + encodeURIComponent(e.target.value)); } });
  $('bookYear').onchange = () => { year = $('bookYear').value; render(); };
  $('bookShow').onchange = () => { show = $('bookShow').value; render(); };
  $('bookCsv').onclick = () => saveFile(csv(), 'invoices-' + year + '.csv', 'text/csv;charset=utf-8');
  /* Everything a bookkeeper asks for: the list, each invoice as a PDF, and the receipts with a list that says which photo belongs to which cost. */
  let zipping = null; // { stop } while it runs
  $('bookZip').onclick = async function () {
    if (zipping) { zipping.stop = true; return; } if (making) return; const run = zipping = { stop: false }, out = $('zipSay'), btn = this, label = btn.textContent, before = F.get(), mine = pending;
    const inv = list.filter(inYear).sort((a, b) => a.date < b.date ? -1 : 1), cs = costs.filter(inYear).sort((a, b) => a.date < b.date ? -1 : 1), used = {}, missing = [];
    const safe = s => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40), unique = n => { const k = n.toLowerCase(); used[k] = (used[k] || 0) + 1; return used[k] > 1 ? n + '-' + used[k] : n; };
    making = true; btn.textContent = T('Cancel');
    try {
      const z = new (await zipLib())(), cell = v => { let s = String(v == null ? '' : v); if (/^[=+@\t]|^-(?!\d)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, rows = [['Date', 'What was it?', 'Kind', 'Amount with tax', 'Tax', 'Currency', 'Photo'].map(h => T(h))];
      z.file('invoices-' + year + '.csv', csv());
      for (const c of cs) {
        const blob = c.photo && window.MigaStore ? await MigaStore.get('receipt-' + c.id) : null; let file = '';
        if (blob) { file = 'receipts/' + unique([c.date, safe(c.what || T(c.cat)), c.amount.toFixed(2)].filter(Boolean).join('_')) + (/png/.test(blob.type) ? '.png' : /webp/.test(blob.type) ? '.webp' : '.jpg'); z.file(file, blob); } else if (c.photo) { file = T('on the other device'); missing.push(c); }
        rows.push([c.date, c.what, T(c.cat), c.amount.toFixed(2), (c.tax || 0).toFixed(2), c.currency, file]);
      }
      tripLogs().forEach(x => z.file(x[0], x[1]));
      if (cs.length) z.file('receipts-' + year + '.csv', '\ufeff' + rows.map(l => l.map(cell).join(',')).join('\r\n') + '\r\n');
      for (let i = 0; i < inv.length && !run.stop; i++) { out.textContent = T('Making PDF {i} of {n}…', { i: i + 1, n: inv.length }); F.set(inv[i]); const d = await F.pdf(); z.file('invoices/' + unique(inv[i].date + '_' + safe(inv[i].number || inv[i].type)) + '.pdf', d.blob); }
      if (run.stop) out.textContent = T('Cancelled.');
      else { saveFile(await z.generateAsync({ type: 'blob' }), 'year-' + year + '.zip', 'application/zip'); out.textContent = T('Ready: {n} invoices and {r} receipt photos are in the ZIP.', { n: inv.length, r: cs.filter(c => c.photo).length - missing.length }) + (missing.length ? ' ' + T('{n} photos are only on the device where you added them.', { n: missing.length }) : ''); }
    } catch (e) { out.textContent = e.message || String(e); }
    F.set(before); pending = mine; making = false; zipping = null; btn.textContent = label;
  };
  /* Backup and the other device use the same package; everything that comes in is checked field by field. */
  function pack() { return { app: 'invoice-forge', invoices: list, costs, gone }; }
  function merge(d) {
    if (!d || d.app !== 'invoice-forge' || !Array.isArray(d.invoices)) throw new Error('not a list');
    const str = (v, n) => String(v == null ? '' : v).slice(0, n), num = v => Number.isFinite(+v) ? +v : 0, date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '', cur = v => /^[A-Z]{3}$/.test(v) ? v : 'USD', id = v => str(v, 40).replace(/[^\w]/g, ''); let n = 0;
    const invoice = r => ({ id: id(r.id), t: num(r.t), type: ['Quote', 'Invoice', 'Receipt'].includes(r.type) ? r.type : 'Invoice', number: str(r.number, 60), client: str(r.client, 200), address: str(r.address, 500), email: str(r.email, 200), date: r.date, due: date(r.due), dueSel: str(r.dueSel, 10), dueDate: date(r.dueDate), currency: cur(r.currency),
      items: (Array.isArray(r.items) ? r.items : []).slice(0, 200).map(i => ({ desc: str(i && i.desc, 500), qty: num(i && i.qty), rate: num(i && i.rate) })), discount: str(r.discount, 20), tax: str(r.tax, 20), shipping: str(r.shipping, 20), notes: str(r.notes, 3000), pay: str(r.pay, 1000), biz: str(r.biz, 200), total: num(r.total), taxAmt: num(r.taxAmt), paid: date(r.paid), every: !!r.every, of: str(r.of, 60) });
    const cost = c => ({ id: id(c.id), t: num(c.t), date: c.date, what: str(c.what, 200), cat: CATS.includes(c.cat) ? c.cat : 'Other', amount: num(c.amount), tax: num(c.tax), currency: cur(c.currency), photo: !!c.photo, trip: c.trip && typeof c.trip === 'object' ? { car: str(c.trip.car, 40), from: str(c.trip.from, 80), to: str(c.trip.to, 80), why: str(c.trip.why, 120), km: Math.max(0, num(c.trip.km)), unit: c.trip.unit === 'mi' ? 'mi' : 'km', rate: Math.max(0, num(c.trip.rate)), a: str(c.trip.a, 12), b: str(c.trip.b, 12), back: !!c.trip.back } : undefined });
    const take = (into, from, clean) => (Array.isArray(from) ? from : []).slice(0, 20000).forEach(x => { if (!x || !date(x.date) || !id(x.id)) return; const y = clean(x), i = into.findIndex(z => z.id === y.id); if (i >= 0) { if (y.t > (into[i].t || 0)) { into[i] = y; n++; } } else if (!(gone[y.id] >= y.t) || d.file) { delete gone[y.id]; into.push(y); n++; } });
    if (!d.file && d.gone && typeof d.gone === 'object') Object.keys(d.gone).slice(0, 20000).forEach(k => { const t = num(d.gone[k]), x = list.concat(costs).find(r => r.id === k); if (!x || (x.t || 0) > t) return; gone[k] = t; list = list.filter(r => r.id !== k); costs = costs.filter(r => r.id !== k); n++; });
    take(list, d.invoices, invoice); take(costs, d.costs, cost);
    list.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)); year = ''; write(); render(); if (F.numbers) F.numbers(list); return n;
  }
  $('bookBackup').onclick = () => saveFile(JSON.stringify(pack(), null, 1), 'invoice-list-backup.json', 'application/json');
  $('bookRestoreFile').onchange = async function () {
    const f = this.files[0]; this.value = ''; if (!f) return;
    try { const n = merge(Object.assign(JSON.parse(await f.text()), { file: true })); say(T('Added from the backup: {n}', { n })); }
    catch (x) { say(T('That file is not a backup of your invoice list.')); }
  };

  /* The same list on the phone and the computer: both send theirs over a direct link, and the newest version of each row wins. */
  function handlers(status) {
    let got = '';
    return { onStatus: status, onClose: () => { link = null; },
      onOpen: () => { const t = JSON.stringify(pack()); for (let i = 0; i < t.length; i += 12000) link.send({ part: t.slice(i, i + 12000), end: i + 12000 >= t.length }); },
      onMessage: m => { if (!m || typeof m.part !== 'string' || got.length > 4e7) return; got += m.part; if (!m.end) return; try { const n = merge(JSON.parse(got)); status(T('Done. Both devices now have the same list. New or changed here: {n}', { n }), 'ok'); } catch (e) { status(T('The other device sent something that is not an invoice list.'), 'bad'); } got = ''; } };
  }
  $('bookSync').onclick = () => { if (link) link.close(); let ui; link = MigaLink.host(handlers((t, k) => ui && ui.status(T(t), k))); ui = MigaLink.invite($('syncBox'), location.origin + location.pathname + '?book=' + link.code, link.code, T('Scan this with your other device, or open the link there. Both lists are put together.')); };
  const code = new URLSearchParams(location.search).get('book');
  if (code) { // never by itself: whoever sent the link would get the whole list
    history.replaceState(null, '', location.pathname); $('syncBox').innerHTML = '<div class="bk-news"><span></span><button type="button" id="syncJoin"></button></div>'; const q = $('syncBox').querySelector('span'); q.textContent = T('Put the invoice lists of your two devices together? Only do this if you opened the link yourself on your own other device: it gets your whole list.'); $('syncJoin').textContent = T('Yes, these are my devices');
    $('syncJoin').onclick = () => { $('syncJoin').remove(); link = MigaLink.join(code, handlers(t => { q.textContent = T(t); })); }; setTimeout(() => $('syncBox').scrollIntoView({ block: 'center' }), 600);
  }
  const showTip = e => { const b = e.target.closest('.bk-col'); if (b) b.closest('.bk-chart').querySelector('.bk-tip').textContent = b.dataset.tip; };
  ['pointerover', 'focusin', 'click'].forEach(t => $('bookTotals').addEventListener(t, showTip));
  I18N.onChange(render); render();
})();
