/* order-desk.js — the kitchen screen's address and key. cloudflare-worker/order-desk.js passes the orders on.
 *   OrderDesk.key()        this browser's secret key (made the first time; opening kitchen.html#KEY takes that key over)
 *   OrderDesk.id(key)      a promise of the public id that belongs to it
 *   OrderDesk.at(id)       the address a price page sends its orders to
 *   OrderDesk.screen(key)  the link that opens the kitchen screen
 *   OrderDesk.board(key)   a promise of the link to the "ready now" board; it cannot read orders */
(function () {
  'use strict';
  const STORE = 'miga-kitchen-key', AZ = 'abcdefghjkmnpqrstuvwxyz23456789', here = document.currentScript.src, good = k => /^[a-hj-km-np-z2-9]{24}$/.test(k || '');
  let mine = '';
  function key(take) {
    if (good(take)) mine = take; else if (!mine) { try { mine = localStorage.getItem(STORE) || ''; } catch (e) { /* private window */ } if (!good(mine)) mine = [...crypto.getRandomValues(new Uint8Array(24))].map(b => AZ[b % AZ.length]).join(''); }
    try { localStorage.setItem(STORE, mine); } catch (e) { /* private window */ } return mine;
  }
  const has = () => { try { return good(localStorage.getItem(STORE)); } catch (e) { return !!mine; } };
  const id = async k => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
  const at = i => (window.__ORDER_DESK || 'https://migabuilder-orders.makmurphy69.workers.dev') + '/' + i;
  window.OrderDesk = { key, has, good, id, at, screen: k => new URL('kitchen.html', here).href + '#' + k, board: async k => new URL('kitchen.html', here).href + '#board-' + await id(k) + '-' + await id('board:' + k) };
})();
