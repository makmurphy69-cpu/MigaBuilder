/* receipt-read.js — finds the total, the tax, the date and the shop in the text of a receipt. Nothing is guessed: what is not found stays empty.
 *   ReceiptRead.parse(text, { today: 'YYYY-MM-DD', monthFirst: false })   { total, tax, date, shop }
 * The text comes from menu-photo.js, which reads the photo in the browser. */
(function () {
  'use strict';
  const TOTAL = /\b(?:grand total|total|totalt|totaal|totale|totalbelopp|summa|att betala|betalt|gesamt(?:betrag|summe)?|summe|zu zahlen|betrag|montant|(?:à|a) payer|importe|(?:a|à) pagar|valor total|amount due|balance due|jumla|kiasi)\b|الإجمالي|المجموع|الاجمالي|合\s*计|总\s*计|总\s*额|实\s*付|應付|应\s*付/i;
  const SUB = /sub-?\s?total|delsumma|zwischensumme|sous-?\s?total|netto|\bnet\b|\bht\b|excl|exkl|items|artiklar|antal|savings|discount|rabatt|小计/i;
  const TAX = /\b(?:moms|vat|mwst|mehrwertsteuer|ust|tva|iva|i\.v\.a|sales tax|tax|gst|kodi|iss|icms)\b|ضريبة|الضريبة|税/i;
  const PAID = /\b(?:cash|change|kontant|växel|tillbaka|bar|gegeben|rückgeld|esp[eè]ces|rendu|efectivo|cambio|dinheiro|troco|tendered|kort|card|visa|mastercard)\b/i;
  const MONEY = /(?<![\d.,])\d{1,3}(?:[ .,'’\u00a0]\d{3})+(?:[.,]\d{2})?(?![\d%])|(?<![\d.,])\d+[.,]\d{2}(?![\d%])/g;
  const MON = { jan: 1, ene: 1, janv: 1, feb: 2, fev: 2, fév: 2, mar: 3, mär: 3, mrz: 3, apr: 4, abr: 4, avr: 4, may: 5, maj: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, ago: 8, aoû: 8, sep: 9, set: 9, oct: 10, okt: 10, out: 10, nov: 11, dec: 12, dez: 12, dic: 12, déc: 12 };
  const value = t => { t = t.replace(/[ '’\u00a0]/g, ''); const m = /[.,](\d{2})$/.exec(t); return m ? +(t.slice(0, -3).replace(/[.,]/g, '') + '.' + m[1]) : +t.replace(/[.,]/g, ''); };
  const p2 = n => String(n).padStart(2, '0');
  const noDates = l => l.replace(/\b\d{2,4}[-./]\d{1,2}[-./]\d{2,4}\b/g, ' ').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ').replace(/\d+(?:[.,]\d+)?\s*%/g, ' ');
  const amounts = l => (noDates(l).match(MONEY) || []).map(value).filter(v => v > 0);

  function dateIn(text, today, monthFirst) {
    const list = [], low = String(+today.slice(0, 4) - 10) + today.slice(4), add = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += 2000; const iso = y + '-' + p2(m) + '-' + p2(d), t = new Date(iso + 'T12:00:00Z'); if (m >= 1 && m <= 12 && !isNaN(t) && t.getUTCDate() === d && iso <= today && iso >= low) list.push(iso); };
    let m; const each = (re, fn) => { while ((m = re.exec(text))) fn(m); };
    each(/\b(20\d\d)[-./](\d{1,2})[-./](\d{1,2})\b/g, x => add(x[1], x[2], x[3])); each(/(20\d\d)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, x => add(x[1], x[2], x[3]));
    each(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/g, x => { if (monthFirst ? +x[1] <= 12 : +x[2] > 12) add(x[3], x[1], x[2]); else add(x[3], x[2], x[1]); });
    each(/\b(\d{1,2})\.?\s*(?:de\s+)?(\p{L}{3,4})\p{L}*\.?,?\s*(?:de\s+)?(20\d\d)\b/gu, x => { const k = x[2].toLowerCase(), n = MON[k] || MON[k.slice(0, 3)]; if (n) add(x[3], n, x[1]); });
    each(/(\p{L}{3,4})\p{L}*\.?\s+(\d{1,2}),?\s+(20\d\d)\b/gu, x => { const k = x[1].toLowerCase(), n = MON[k] || MON[k.slice(0, 3)]; if (n) add(x[3], n, x[2]); });
    if (!list.length) each(/\b(\d{2})([-./])(\d{2})\2(\d{2})\b/g, x => { if (monthFirst) add(x[4], x[1], x[3]); else if (x[2] === '-' && +x[1] > 12) add(x[1], x[3], x[4]); else add(x[4], x[3], x[1]); });
    return list[0] || '';
  }

  function parse(text, o) {
    o = o || {}; const today = o.today || new Date().toISOString().slice(0, 10), lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean), sums = [];
    lines.forEach((l, i) => {
      if (!TOTAL.test(l) || SUB.test(l) || TAX.test(l) && !/inkl|incl|ttc|brutto/i.test(l)) return;
      let a = amounts(l); if (!a.length) { const w = /(?:^|\D)(\d{1,6})(?:\s?(?:kr|sek|:-|€|\$|£|usd|eur))?\s*$/i.exec(noDates(l)); if (w) a = [+w[1]]; } if (!a.length && lines[i + 1] && !TOTAL.test(lines[i + 1])) a = amounts(lines[i + 1]).slice(0, 1);
      if (a.length) sums.push(Math.max(...a));
    });
    let total = sums.length ? Math.max(...sums) : 0; if (!total) total = Math.max(0, ...lines.filter(l => !PAID.test(l) && !SUB.test(l)).flatMap(amounts));
    const taxes = [];
    lines.forEach((l, i) => {
      const a = amounts(l).filter(v => v < total), three = amounts(l).length >= 3 && (() => { const v = amounts(l); for (let k = 0; k + 2 < v.length; k++) { const [x, y, z] = v.slice(k, k + 3), hi = Math.max(x, y, z), rest = x + y + z - hi; if (Math.abs(rest - hi) < .03) return Math.min(x, y, z); } return 0; })();
      if (three) taxes.push(three); else if (TAX.test(l) && !/reg|nr\b|no\.|id\b|number|invoice/i.test(l)) { const b = a.length ? a : lines[i + 1] && !TOTAL.test(lines[i + 1]) && amounts(lines[i + 1]).length === 1 ? amounts(lines[i + 1]) : []; if (b.length) taxes.push(Math.min(...b)); }
    });
    const each = [...new Set(taxes)].filter(v => v > 0 && v < total * .3), most = Math.max(0, ...each), others = each.reduce((s, v) => s + v, 0) - most;
    let tax = each.length > 1 && Math.abs(others - most) < .03 ? most : others + most; if (tax > total * .3) tax = most;
    const shop = lines.slice(0, 6).find(l => (l.match(/\p{L}/gu) || []).length >= 3 && (l.match(/\d/g) || []).length < 3 && l.length < 44 && !/receipt|kvitto|quittung|re[cç]u|recibo|ticket|factura|välkommen|welcome|www\.|@|收据|إيصال/i.test(l)) || '';
    return { total: Math.round(total * 100) / 100, tax: Math.round(tax * 100) / 100, date: dateIn(text, today, o.monthFirst), shop: shop.replace(/^[^\p{L}\d]+|[^\p{L}\d.)!]+$/gu, '') };
  }
  window.ReceiptRead = { parse };
})();
