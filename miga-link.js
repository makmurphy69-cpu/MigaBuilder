/* miga-link.js — connect two devices directly (WebRTC data channel) with a short link.
 *
 *   const link = MigaLink.host({ onStatus, onOpen, onMessage, onClose });   // link.code is ready at once
 *   const link = MigaLink.join(code, { onStatus, onOpen, onMessage, onClose });
 *   link.send({ any: 'json' }); link.close();
 *   MigaLink.invite(container, url, code)   // link box with Copy, Share and a QR code to scan
 *
 * The two browsers swap one "offer" and one "answer" through MigaBuilder's small signaling Worker
 * (cloudflare-worker/link-signal.js, also used by Screen Share Forge). After that,
 * every message goes straight from one device to the other; the Worker never sees it.
 * A link works for 10 minutes. window.__SIGNAL_URL_OVERRIDE is only used by tests.
 */
(function () {
  'use strict';
  const SIGNAL_URL = () => (window.__SIGNAL_URL_OVERRIDE || 'https://migabuilder-link.makmurphy69.workers.dev').replace(/\/$/, '');
  const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

  function newCode(len) {
    len = len || 10;
    let s = '';
    const limit = Math.floor(0x100000000 / ALPHABET.length) * ALPHABET.length;
    while (s.length < len) {
      const v = new Uint32Array(32); crypto.getRandomValues(v);
      for (const x of v) { if (x >= limit) continue; s += ALPHABET[x % ALPHABET.length]; if (s.length === len) break; }
    }
    return s;
  }
  const cleanCode = c => String(c || '').toUpperCase().replace(/[^2-9A-HJ-KMNP-Z]/g, '');

  async function put(code, kind, desc) {
    const r = await fetch(SIGNAL_URL() + '/' + code + '/' + kind, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sdp: desc.sdp, type: desc.type }) });
    if (!r.ok) throw new Error('The connection service answered ' + r.status + '. Try again in a minute.');
  }
  async function get(code, kind, wait) {
    const r = await fetch(SIGNAL_URL() + '/' + code + '/' + kind + (wait ? '?wait=' + wait : ''));
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('The connection service answered ' + r.status + '. Try again in a minute.');
    return r.json();
  }
  const MARK = 'v=0\ntaken by ', free = o => o && !o.sdp.startsWith(MARK) ? o : null; // an offer that a device took
  function del(code, kind) { fetch(SIGNAL_URL() + '/' + code + '/' + kind, { method: 'DELETE' }).catch(() => {}); }
  // A class keeps eight seats open, each with a request that waits for an answer. Some school and work networks let a
  // browser hold only six requests at a time; the other seats were then not heard for up to 20 seconds, and a pupil who
  // took one of them was left waiting. So with many seats the first waits are short, and when one of them had to stand
  // in line (it took much longer than asked) the seats take turns: at most FEW held at a time, and not for long.
  const FEW = 5, TRY_MS = 6000;
  let held = 0, narrow = false; const line = [];
  async function hold(code, kind, t0, many) {
    const turn = many && narrow, wait = turn ? 4 : many && Date.now() - t0 < TRY_MS ? 2 : 20;
    if (turn) { if (held >= FEW) await new Promise(r => line.push(r)); else held++; } // whoever leaves hands over the place
    const start = Date.now();
    try { return await get(code, kind, wait); } finally {
      if (many && !turn && wait === 2 && Date.now() - start > 3700) narrow = true;
      if (turn) { if (line.length) line.shift()(); else held--; }
    }
  }
  async function poll(code, kind, guard, timeoutMs, many) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (guard.closed) throw new Error('Cancelled');
      const v = await hold(code, kind, t0, many); // the Worker holds the request until the other device answers
      if (v) return v;
      await new Promise(r => setTimeout(r, 300));
    }
    throw new Error('Nobody opened the link in time. Make a new link and try again.');
  }
  function iceDone(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(res => {
      const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } };
      pc.addEventListener('icegatheringstatechange', f);
      setTimeout(res, 4000);
    });
  }

  function make(code, role, h) {
    h = h || {};
    const status = (txt, kind) => { if (h.onStatus) h.onStatus(txt, kind || ''); };
    const ctl = { code, role, closed: false, open: false, dc: null, pc: null };
    // The very first message on a new line sometimes gets lost in the browser (a pupil's name never reached the teacher,
    // while both screens said "Connected"). So both sides greet until they know the other one hears them, and what the
    // page sends waits until then: a few thousandths of a second. An older copy of this file on the other device
    // ignores the greeting; then everything is sent after a second and a half. g: 1 = hello, do you hear me? 2 = yes.
    let waiting = null;
    const raw = o => { try { if (ctl.dc.readyState === 'open') ctl.dc.send(JSON.stringify(o)); } catch (e) { /* closing */ } };
    function flush() { const l = waiting; waiting = null; if (l) l.forEach(raw); }
    function greet() {
      let n = 0; const t = setInterval(() => { if (!waiting || ctl.closed || ++n > 5) { clearInterval(t); flush(); } else raw({ __ping: 1, g: 1 }); }, 300);
      raw({ __ping: 1, g: 1 });
    }
    function wire(dc) {
      let opened = false; ctl.dc = dc; waiting = [];
      dc.addEventListener('message', e => { // beside onmessage, because Screen Share Forge puts its own there
        if (typeof e.data !== 'string' || e.data.length > 60 || !/"g":[12]/.test(e.data)) return;
        let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (!m || !m.__ping) return;
        if (m.g === 1) raw({ __ping: 1, g: 2 }); else flush();
      });
      // Chrome sometimes says twice that a line is open, when it arrives just as it opens: then a pupil was on the list twice.
      dc.onopen = () => { if (opened) return; opened = true; ctl.open = true; greet(); status('Connected', 'ok'); del(code, 'offer'); if (!h.many && !h.take) del(code, 'answer'); if (h.onOpen) h.onOpen(); };
      dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m && m.__ping) return; if (h.onMessage) h.onMessage(m); };
      dc.onclose = () => lost();
    }
    let lostOnce = false;
    function lost() {
      if (lostOnce || ctl.closed) return;
      lostOnce = true; ctl.open = false;
      status('The connection was lost.', 'bad');
      if (h.onClose) h.onClose();
    }
    ctl.send = obj => { if (ctl.dc && ctl.dc.readyState === 'open') { if (waiting) waiting.push(obj); else ctl.dc.send(JSON.stringify(obj)); return true; } return false; };
    ctl.close = () => { flush(); ctl.closed = true; try { if (ctl.dc) ctl.dc.close(); } catch (e) { /* closed */ } try { if (ctl.pc) ctl.pc.close(); } catch (e) { /* closed */ } };
    (async () => {
      if (!('RTCPeerConnection' in window)) throw new Error('This browser cannot connect to another device. Try Chrome, Edge, Firefox or Safari.');
      const pc = ctl.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') lost(); };
      if (role === 'host') {
        wire(pc.createDataChannel('miga', { ordered: true }));
        status('Getting the link ready…');
        await pc.setLocalDescription(await pc.createOffer());
        await iceDone(pc);
        await put(code, 'offer', pc.localDescription);
        status('Waiting for the other device to open the link…', 'wait');
        const ans = await poll(code, 'answer', ctl, 600000, h.many);
        status('Connecting…'); if (h.onAnswer) h.onAnswer();
        // Write down who got this seat, a few times: a pupil who answered just too late reads it and takes another seat.
        if (h.many) [0, 1500, 4000].forEach(ms => setTimeout(() => put(code, 'answer', ans).catch(() => {}), ms));
        await pc.setRemoteDescription(ans);
      } else {
        pc.ondatachannel = e => wire(e.channel);
        status('Connecting…');
        // take: many devices choose among the same links (a class). Each one first writes its own mark over the offer and looks
        // a moment later whose mark is there; only that device connects. Two that connect to one seat can block each other.
        const gone = () => { throw new Error('Another device took this place.'); };
        const off = h.take ? free(await get(code, 'offer')) || gone() : await poll(code, 'offer', ctl, 30000).catch(() => { throw new Error('This link has expired or is wrong. Ask for a new link.'); });
        if (h.take) {
          const mine = MARK + newCode(12); await put(code, 'offer', { type: 'offer', sdp: mine });
          await new Promise(r => setTimeout(r, 300)); const now = await get(code, 'offer');
          if (!now || now.sdp !== mine || await get(code, 'answer')) gone();
        }
        await pc.setRemoteDescription(off);
        await pc.setLocalDescription(await pc.createAnswer());
        await iceDone(pc);
        if (h.take && await get(code, 'answer')) gone();
        await put(code, 'answer', pc.localDescription);
        // Two devices can still answer in the same instant. The host puts the answer it took back in the box, so when
        // ours is not there and we are not connected, the other device got the place.
        for (let i = 0, missing = 0; h.take && i < 8 && !ctl.open && !ctl.closed; i++) {
          await new Promise(r => setTimeout(r, 1000));
          const a = ctl.open || ctl.closed ? null : await get(code, 'answer');
          missing = a && a.sdp === pc.localDescription.sdp ? 0 : missing + 1;
          if (missing > 1 && !ctl.open && !ctl.closed) gone();
        }
      }
      setTimeout(() => { if (!ctl.open && !ctl.closed && (role === 'guest' || ctl.pc.remoteDescription)) status('Still connecting… Some school or work networks block direct connections; try mobile data or another Wi-Fi.', 'wait'); }, 15000);
    })().catch(err => { if (!ctl.closed) { status(err.message || String(err), 'bad'); if (h.onError) h.onError(err); } });
    // keep NAT mappings alive on quiet games
    const ka = setInterval(() => { if (ctl.closed) clearInterval(ka); else ctl.send({ __ping: 1 }); }, 20000);
    return ctl;
  }

  /* A box with the link, Copy / Share buttons and a QR code. Returns {status(text, kind)}. */
  function invite(container, url, code, text) {
    if (!document.getElementById('mlink-css')) {
      const st = document.createElement('style'); st.id = 'mlink-css';
      st.textContent = '.mlink{border:1px dashed var(--line,rgba(111,209,224,.4));border-radius:10px;padding:12px;margin:10px 0;display:grid;gap:8px}.mlink p{margin:0}.mlink-row{display:flex;gap:6px;flex-wrap:wrap}.mlink-row input{flex:1 1 200px;min-width:0;padding:8px;font:13px "IBM Plex Mono",ui-monospace,monospace}.mlink-row button{padding:8px 12px;cursor:pointer}.mlink-qr{display:flex;justify-content:center}.mlink-qr canvas,.mlink-qr img{background:#fff;padding:8px;border-radius:6px;width:176px;height:176px}.mlink-code{font:600 15px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.08em;text-align:center}.mlink-status{font-weight:600}.mlink-status.ok{color:#4E9E73}.mlink-status.bad{color:#D8604A}.mlink-note{font-size:12px;opacity:.75}';
      document.head.appendChild(st);
    }
    container.innerHTML = '<div class="mlink"><p>' + (text || 'Send this link to the other device, or scan the code with its camera:') + '</p>' +
      '<div class="mlink-row"><input readonly aria-label="Link"><button type="button" class="secondary" data-copy>📋 Copy</button>' + (navigator.share ? '<button type="button" class="secondary" data-share>📤 Share</button>' : '') + '</div>' +
      '<div class="mlink-qr" aria-hidden="true"></div><p class="mlink-code"></p><p class="mlink-status" aria-live="polite"></p>' +
      '<p class="mlink-note">The link works for 10 minutes. MigaBuilder’s connection service only passes the first handshake; after that everything goes directly between the two devices.</p></div>';
    const box = container.firstChild;
    box.querySelector('input').value = url;
    box.querySelector('.mlink-code').innerHTML = '<span>Code:</span> <span>' + code.replace(/(.{5})/, '$1 ') + '</span>';
    box.querySelector('[data-copy]').onclick = async e => { try { await navigator.clipboard.writeText(url); e.target.textContent = '✓ Copied'; } catch (err) { box.querySelector('input').select(); } };
    const sh = box.querySelector('[data-share]'); if (sh) sh.onclick = () => navigator.share({ url }).catch(() => {});
    const qr = box.querySelector('.mlink-qr');
    const draw = () => { try { new window.QRCode(qr, { text: url, width: 176, height: 176, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qr.remove(); } };
    if (window.QRCode) draw();
    else { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; s.onload = draw; s.onerror = () => qr.remove(); document.head.appendChild(s); }
    return { status(t, kind) { const p = box.querySelector('.mlink-status'); p.textContent = t; p.className = 'mlink-status ' + (kind || ''); }, box };
  }

  window.MigaLink = {
    newCode,
    cleanCode,
    host: (h, code) => make(code || newCode(), 'host', h),
    join: (code, h) => make(cleanCode(code), 'guest', h),
    // Is someone waiting at this code (an offer is there)? Used by miga-class.js to find a free seat.
    peek: async code => { try { return !!free(await get(cleanCode(code), 'offer', 0)); } catch (e) { return false; } },
    invite,
  };
})();
