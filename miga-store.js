/* miga-store.js — keeps bigger things (photos, frames) in this browser between visits.
 *   MigaStore.set('stopmotion', value)   value may hold Blobs
 *   MigaStore.get('stopmotion')          → the value, or undefined
 *   MigaStore.del('stopmotion')
 * Every call resolves even in private windows, where nothing is kept. */
(function () {
  'use strict';
  function run(mode, fn) {
    return new Promise(function (ok) {
      var req; try { req = indexedDB.open('miga-store', 1); } catch (e) { return ok(undefined); }
      req.onupgradeneeded = function () { req.result.createObjectStore('kv'); };
      req.onerror = function () { ok(undefined); };
      req.onsuccess = function () {
        var db = req.result, tx = db.transaction('kv', mode), r = fn(tx.objectStore('kv'));
        tx.oncomplete = function () { db.close(); ok(mode === 'readonly' ? r.result : true); };
        tx.onerror = tx.onabort = function () { db.close(); ok(undefined); };
      };
    });
  }
  window.MigaStore = {
    get: function (k) { return run('readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return run('readwrite', function (s) { return s.put(v, k); }); },
    del: function (k) { return run('readwrite', function (s) { return s.delete(k); }); }
  };
})();
