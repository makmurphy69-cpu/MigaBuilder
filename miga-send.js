/* MigaSend: hand work from one MigaBuilder tool to another on the same device.
   MigaSend.to('slide-forge', 'slides', data) saves the data for a few minutes and opens the tool;
   the tool calls MigaSend.take('slides') once, when it starts, to get it.
   Nothing leaves the device: it is kept in this browser's localStorage. */
(function () {
  'use strict';
  const KEY = 'miga-handoff';
  window.MigaSend = {
    to(tool, kind, data, from) {
      try { localStorage.setItem(KEY, JSON.stringify({ tool, kind, data, from: from || location.pathname.replace(/^.*\//, '').replace(/\.html$/, ''), t: Date.now() })); }
      catch (e) { alert('There is not enough room in this browser to send it. Download it instead.'); return; }
      location.href = tool + '.html';
    },
    take(kind) {
      let h = null;
      try { h = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* bad data */ }
      if (!h || h.kind !== kind || Date.now() - h.t > 10 * 60 * 1000) return null;
      const here = location.pathname.replace(/^.*\//, '').replace(/\.html$/, '') || 'index';
      if (h.tool !== here) return null;
      localStorage.removeItem(KEY);
      return h;
    },
    /* A small "Sent from …" note at the top of the page. */
    note(text) {
      const d = document.createElement('div');
      d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;background:#0f6b5a;color:#fff;padding:10px 16px;border-radius:10px;font:600 15px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:92vw';
      d.textContent = text;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 5000);
    }
  };
})();
