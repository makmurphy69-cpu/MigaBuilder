/* Shared extras for every MigaBuilder tool page (loaded by tutorials.js):
 *  - 🔒 a badge that says the tool runs in the browser (🌐 on pages whose AI steps send text to an AI provider);
 *  - 🌙 a dark-mode toggle, remembered on this device;
 *  - 💾 auto-save of what you type, with “Restore your work?” when you come back,
 *    plus Save work to a .miga file / Open a .miga file — no account needed;
 *  - 📋 paste a picture or file (Ctrl/⌘+V) into the tool's file picker;
 *  - ⛶ a full-screen button on games, cartoons, 3D models, maps and video previews (miga-fullscreen.js);
 *  - 🔎 Ctrl/⌘+K jumps to any tool (miga-palette.js) and 📲 installs MigaBuilder as an app.
 *  - 📋 Copy buttons keep working when the browser refuses clipboard access: an older copy method is tried,
 *    and if that fails too the text is shown in a box to copy by hand (instead of nothing happening).
 * Tools that already keep their own drafts are skipped for the auto-save part.
 * Everything stays in this browser.
 */
// Copy fallback, installed before any tool code can call it.
(function () {
  'use strict';
  if (window.__migaCopyFallback) return;
  window.__migaCopyFallback = true;
  function oldCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); return ok;
  }
  function manualBox(text) {
    const old = document.getElementById('miga-copy-box'); if (old) old.remove();
    const box = document.createElement('div'); box.id = 'miga-copy-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Copy this text');
    box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:10000;background:#fff;color:#16202B;border:2px solid #E2A63B;border-radius:8px;padding:14px;width:min(520px,92vw);box-shadow:0 18px 50px rgba(0,0,0,.35);font:14px "IBM Plex Sans",system-ui,sans-serif';
    box.innerHTML = '<b style="display:block;margin-bottom:6px">Your browser blocked copying.</b><span style="font-size:13px">The text is selected below — press Ctrl+C (⌘+C on a Mac), or long-press and choose Copy.</span><textarea readonly style="display:block;width:100%;height:150px;margin:8px 0;font:13px/1.4 monospace;padding:8px;border:1px solid #ccc;border-radius:4px"></textarea><button type="button" style="background:#E2A63B;border:0;border-radius:4px;padding:8px 14px;font-weight:700;cursor:pointer">Close</button>';
    const ta = box.querySelector('textarea'); ta.value = text;
    box.querySelector('button').onclick = () => box.remove();
    document.body.appendChild(box); ta.focus(); ta.select();
  }
  const cb = navigator.clipboard;
  const native = cb && cb.writeText ? cb.writeText.bind(cb) : null;
  const safe = function (text) {
    text = String(text == null ? '' : text);
    const fallback = () => { if (!oldCopy(text)) manualBox(text); };
    if (!native) { fallback(); return Promise.resolve(); }
    return native(text).catch(fallback);
  };
  try {
    if (cb) cb.writeText = safe;
    else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: safe } });
  } catch (e) { /* some browsers lock the object; tools keep their own handling */ }
})();

(function () {
  'use strict';
  if (window.__migaExtras) return; window.__migaExtras = true;
  const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const nav = document.querySelector('.tool-nav');
  const root = document.querySelector('main') || document.body;
  const OWN_DRAFTS = ['alphabet-forge.html', 'flashcard-forge.html', 'exam-checker.html', 'cv-forge.html', 'contract-forge.html', 'form-forge.html', 'repurpose-forge.html', 'post-forge.html',
    'music-forge.html', 'video-forge.html', 'paint-forge.html', 'cad-forge.html', 'invoice-forge.html', 'meet-forge.html', 'project-hub.html', 'visits.html', 'sample-viewer.html', 'templates.html', 'memory-forge.html', 'boat-forge.html', 'motor-forge.html', 'plane-forge.html', 'cube-forge.html', 'theory-forge.html', 'grow-forge.html', 'typing-test.html', 'passport-photo.html', '3d-game-forge.html'];
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  const st = document.createElement('style');
  st.textContent = '.miga-bar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:auto}.miga-bar>*{font:600 12px "IBM Plex Sans",system-ui,sans-serif}' +
    '.miga-badge{color:#9fe0b8;border:1px solid rgba(159,224,184,.35);border-radius:999px;padding:3px 9px;white-space:nowrap}.miga-badge-ai{color:#f3cf8a;border-color:rgba(243,207,138,.4)}' +
    '.miga-bar button{background:transparent;color:#6fd1e0;border:1px solid rgba(111,209,224,.4);border-radius:999px;padding:3px 10px;cursor:pointer}.miga-bar button:hover{background:rgba(111,209,224,.12)}' +
    '.miga-menu{position:absolute;z-index:9998;background:#0E2A47;border:1px solid rgba(111,209,224,.35);border-radius:8px;padding:6px;display:grid;gap:4px;box-shadow:0 12px 30px rgba(0,0,0,.35);min-width:230px}' +
    '.miga-menu button{text-align:left;border-radius:6px!important;padding:8px 10px!important;color:#EDEAE0!important;border-color:transparent!important;font-size:13px!important}.miga-menu small{color:rgba(237,234,224,.6);padding:2px 10px 4px;font-size:11px}' +
    '.miga-toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9999;background:#fff7e6;color:#16202B;border:1px solid #E2A63B;border-radius:8px;padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:calc(100vw - 20px);font:14px "IBM Plex Sans",system-ui,sans-serif}' +
    '.miga-toast button{border:0;border-radius:4px;padding:7px 12px;font-weight:700;cursor:pointer}.miga-toast .yes{background:#E2A63B;color:#3b2a0c}.miga-toast .no{background:#fff;border:1px solid rgba(22,32,43,.25);color:#16202B}' +
    // Dark mode: invert the light panels, then flip media back so photos and videos keep their colours.
    '.tool-nav{flex-wrap:wrap}html.miga-dark .panel{filter:invert(.92) hue-rotate(180deg)}' +
    'html.miga-dark .panel img,html.miga-dark .panel video,html.miga-dark .panel canvas,html.miga-dark .panel iframe,html.miga-dark .panel picture,html.miga-dark .panel svg image,html.miga-dark .panel [style*="background-image"],html.miga-dark .panel input[type=color]{filter:invert(1) hue-rotate(180deg)}' +
    'html.miga-dark .panel .panel{filter:none}' +
    // Pages with their own design get a small floating pill instead of the nav bar.
    '.miga-float{position:fixed;left:10px;bottom:10px;z-index:60;margin:0;background:rgba(8,24,38,.88);padding:4px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.3);opacity:.85}.miga-float:hover{opacity:1}' +
    '.miga-float .miga-badge{border:0;padding:3px 6px}' +
    '.miga-badge{cursor:help;position:relative}.miga-badge .s{display:none}.miga-pop{position:absolute;z-index:9999;top:calc(100% + 6px);right:0;width:min(300px,80vw);white-space:normal;background:#0E2A47;color:#EDEAE0;border:1px solid rgba(111,209,224,.35);border-radius:8px;padding:10px 12px;font:400 12.5px/1.45 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.35)}.miga-float .miga-pop{top:auto;bottom:calc(100% + 6px);left:0;right:auto}' +
    '.miga-local-note,.miga-paste-note{display:block;margin-top:10px;font-size:12px;color:inherit;opacity:.88}.miga-local-note+.miga-paste-note{margin-top:4px}' +
    '.miga-card strong{display:block;color:#6FD1E0;font-size:11px;letter-spacing:.08em;text-transform:uppercase;margin:8px 0 3px}.miga-card strong:first-child{margin-top:0}.miga-card ul{margin:0;padding-left:16px}.miga-card li{margin:2px 0}.miga-card{width:min(340px,86vw);max-height:70vh;overflow:auto;cursor:auto}' +
    '@media(max-width:620px){.miga-badge .l{display:none}.miga-badge .s{display:inline}' +
    // Phones: icon-only buttons that are big enough to tap, and the floating pill stays on one row.
    '.miga-bar{gap:6px}.miga-bar>button,.miga-bar>.miga-badge{min-height:36px;min-width:38px;display:inline-flex;align-items:center;justify-content:center}.miga-bar>button{padding:4px 9px}.miga-bar>button[hidden]{display:none}.miga-bar .miga-l{display:none}' +
    // iPhones zoom the whole page when a text box or drop-down under 16px is tapped.
    'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),select,textarea{font-size:max(16px,1em)}' +
    '.miga-float{flex-wrap:nowrap;max-width:calc(100vw - 20px);left:8px;bottom:8px;opacity:.94}body.miga-float-pad{padding-bottom:64px}}';
  document.head.appendChild(st);

  const bar = document.createElement('div'); bar.className = 'miga-bar' + (nav ? '' : ' miga-float');
  // Toolbar buttons: an icon plus a word; on phones only the icon shows (the word stays for screen readers).
  const setLabel = (btn, icon, text) => { btn.innerHTML = icon + '<span class="miga-l"> ' + text + '</span>'; btn.setAttribute('aria-label', text); };
  const lightPanels = !!document.querySelector('.panel');
  // Pages that can send text to an AI provider say so, instead of claiming everything stays here.
  const AI_RE = /ai-client\.js|migabuilder-gemini|api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis/;
  const usesAI = Array.from(document.scripts).some(s => AI_RE.test(s.src || s.textContent));
  // What else this page does beyond the badge: big downloads, device permissions and outside services.
  // Found from the page's own code, so new tools are covered without a list to keep up to date.
  const pageCode = Array.from(document.scripts).map(s => (s.src || '') + '\n' + (s.src ? '' : s.textContent)).join('\n') +
    Array.from(document.querySelectorAll('link[href]')).map(l => l.href).join('\n');
  const FACTS = [
    ['dl', /tesseract/i, 'A text-recognition model for each language you use (a few MB) downloads once, the first time you read text.'],
    ['dl', /@ffmpeg\//, 'The video engine (about 31 MB) downloads once, the first time you convert a file.'],
    ['dl', /transformers|huggingface|@imgly/i, 'Optional on-device AI models download only when you turn them on — the page says how big each one is (some are hundreds of MB).'],
    ['dl', /onnxruntime|piper/i, 'Each voice downloads once (tens of MB, up to about 110 MB) and is then kept on this device.'],
    ['dl', /three(\.module)?(\.min)?\.js|\/three@/, 'A 3D graphics engine loads with the page.'],
    ['perm', /getUserMedia/, 'Asks for your camera and/or microphone only when you start recording. Recordings stay on this device.'],
    ['perm', /getDisplayMedia/, 'Asks which screen, window or tab to share only when you start. Nothing is shared until you choose.'],
    ['perm', /SpeechRecognition/, 'Speech-to-text uses your browser\'s speech recognition: in Chrome and Edge the audio is sent to Google or Microsoft to be turned into text.'],
    ['perm', /Notification\.requestPermission/, 'Asks to show notifications only if you turn on desktop alerts.'],
    ['net', /RTCPeerConnection/, 'Sharing connects your browser directly to the people you invite; a small MigaBuilder server only introduces you.'],
    ['net', /window\.PartyForge/, 'The phones connect directly to the big screen; a small MigaBuilder server only introduces them. Names, drawings and answers do not go through it.'],
    ['net', /meet\.jit\.si/, 'Meetings run on Jitsi Meet (meet.jit.si): audio, video and chat go through Jitsi\'s servers.'],
    ['net', /bsky|atproto/, 'Posting to Bluesky sends your post and login to Bluesky, only when you press post.'],
    ['net', /api\.inaturalist\.org/, 'Species names, photos and maps are loaded from iNaturalist and OpenStreetMap; only what you search for and open is sent.'],
    ['net', /wikipedia/i, 'Some facts are loaded from Wikipedia.'],
    ['net', /wiktionary\.org/, 'Dictionary meanings are loaded from Wiktionary; only the words you look up are sent.'],
    ['net', /loremflickr/, 'Stock photos, if you choose them, are loaded from LoremFlickr.']
  ];
  const facts = { dl: [], perm: [], net: [] };
  FACTS.forEach(([kind, re, text]) => { if (re.test(pageCode)) facts[kind].push(text); });
  // The homepage labels each tool card the same way; the smoke test compares them with this.
  // "Play as a class game" buttons call this: it loads miga-class.js only when a teacher starts a game.
  window.MigaClassGame = function (questions, opts) {
    if (!questions || !questions.length) return;
    const go = () => { const qs = window.MigaClass.fromQuiz(questions, opts); if (!qs.length) { alert('These questions cannot be played as a class game. Choose other question types.'); return; } window.MigaClass.quiz(qs, opts); };
    if (window.MigaClass) return go();
    const s = document.createElement('script'); s.src = new URL('miga-class.js', document.querySelector('script[src*="miga-extras.js"]') ? document.querySelector('script[src*="miga-extras.js"]').src : location.href).href;
    s.onload = go; s.onerror = () => alert('Could not load the class game. Check the internet connection.'); document.head.appendChild(s);
  };
  window.MigaPrivacy = { label: usesAI ? 'ai' : facts.net.length ? 'online' : 'local' };
  const usesCdn = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com/.test(pageCode);
  function buildCard() {
    const card = document.createElement('span');
    card.className = 'miga-pop miga-card';
    const sec = (title, lines) => {
      if (!lines.length) return;
      const h = document.createElement('strong'); h.textContent = title; card.appendChild(h);
      const ul = document.createElement('ul');
      lines.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
      card.appendChild(ul);
    };
    sec('Your files and text', [usesAI
      ? 'Everything is worked on in your browser, except AI steps: when you use one, the text for that step goes to the AI you pick (free Gemini via MigaBuilder\'s proxy to Google; OpenAI or Anthropic directly with your own key).'
      : 'Worked on in your browser and not uploaded to MigaBuilder.']);
    sec('Downloads', facts.dl);
    sec('Permissions', facts.perm);
    sec('Other services', facts.net);
    sec('Good to know', ['No account needed. Drafts you type are saved only in this browser.',
      'MigaBuilder counts page visits without cookies or identifiers.'].concat(usesCdn ? ['Libraries and fonts come from public CDNs (they see your IP address, never your files).'] : []));
    return card;
  }
  const badge = usesAI
    ? ['miga-badge miga-badge-ai', 'This tool runs in your browser, except its AI steps. When you use an AI step, the text for that step is sent to the AI you pick: the free Gemini option goes through MigaBuilder\'s proxy to Google; OpenAI and Anthropic are called directly with your own key.', nav ? 'Runs in your browser · AI steps send text to the AI you pick' : 'AI steps go online']
    : ['miga-badge', 'This tool works inside your browser. Your text and files are not uploaded unless you use a sharing feature.', nav ? 'Private · runs in your browser' : 'Private'];
  bar.innerHTML = '<span class="' + badge[0] + '" tabindex="0" role="button" aria-expanded="false" title="' + badge[1].replace(/"/g, '&quot;') + '">' + (usesAI ? '🌐 ' : '🔒 ') + '<span class="l">' + badge[2] + '</span><span class="s">' + (usesAI ? 'AI goes online' : 'Private') + '</span></span>' + (lightPanels ? '<button type="button" class="miga-theme" aria-label="Toggle dark mode"></button>' : '');
  (nav || document.body).appendChild(bar);
  // Leave room under the floating pill so it never covers the end of a scrolling page.
  if (!nav && document.documentElement.scrollHeight > innerHeight + 80) document.body.classList.add('miga-float-pad');
  // Tooltips do not work on phones, so tapping the badge shows the explanation.
  const badgeEl = bar.querySelector('.miga-badge');
  const togglePop = () => { const open = badgeEl.querySelector('.miga-pop'); if (open) { open.remove(); badgeEl.setAttribute('aria-expanded', 'false'); return; } const pop = buildCard(); badgeEl.appendChild(pop); if (badgeEl.getBoundingClientRect().left < innerWidth / 2) { pop.style.left = '0'; pop.style.right = 'auto'; } badgeEl.setAttribute('aria-expanded', 'true'); };
  badgeEl.addEventListener('click', e => { if (!e.target.closest('.miga-pop')) togglePop(); });
  badgeEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePop(); } else if (e.key === 'Escape' && badgeEl.querySelector('.miga-pop')) togglePop(); });
  document.addEventListener('click', e => { if (!badgeEl.contains(e.target) && badgeEl.querySelector('.miga-pop')) togglePop(); });

  // A plain note under file pickers on tools that open files only on this device.
  const UPLOADS = ['meet-forge.html', 'party-forge.html', 'screen-forge.html', 'feedback.html', 'post-forge.html', 'clip-forge.html', 'record-forge.html', 'video-forge.html', 'visits.html'];
  if (!usesAI && !UPLOADS.includes(file)) {
    const said = /not uploaded|never (?:leaves?|uploaded)|stays? on (?:your|this) device|on your device|in your browser|locally/i;
    const seen = new Set();
    document.querySelectorAll('input[type=file]').forEach(inp => {
      const box = inp.closest('.panel, section, .card') || inp.parentElement;
      if (!box || seen.has(box) || said.test(box.textContent)) return;
      seen.add(box);
      const note = document.createElement('small'); note.className = 'miga-local-note';
      note.textContent = '🔒 Files you choose are opened on this device and are not uploaded.';
      box.appendChild(note);
    });
  }

  // ---------- paste a picture or file (Ctrl/⌘+V) into the page's file picker ----------
  // The pasted file goes into the same <input type=file> the tool already uses, followed by the
  // change event a pick would give, so each tool handles it exactly like a chosen file.
  const OWN_PASTE = ['picture-forge.html', 'vector-forge.html'];
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const PASTE_HINT = isMac ? '📂 Or drag a file onto this page, or paste it with ⌘V.' : '📂 Or drag a file onto this page, or paste it with Ctrl+V.';
  if (window.I18N && I18N.phrases) I18N.phrases({
    '📋 Or paste a picture or file here with Ctrl+V.': { es: '📋 O pega aquí una imagen o un archivo con Ctrl+V.', ar: '📋 أو الصق صورة أو ملفًا هنا باستخدام Ctrl+V.', zh: '📋 也可以用 Ctrl+V 在这里粘贴图片或文件。', sw: '📋 Au bandika picha au faili hapa kwa Ctrl+V.', sv: '📋 Eller klistra in en bild eller fil här med Ctrl+V.', de: '📋 Oder füge hier mit Strg+V ein Bild oder eine Datei ein.', pt: '📋 Ou cole uma imagem ou arquivo aqui com Ctrl+V.', fr: '📋 Ou collez une image ou un fichier ici avec Ctrl+V.' },
    '📋 Or paste a picture or file here with ⌘V.': { es: '📋 O pega aquí una imagen o un archivo con ⌘V.', ar: '📋 أو الصق صورة أو ملفًا هنا باستخدام ⌘V.', zh: '📋 也可以用 ⌘V 在这里粘贴图片或文件。', sw: '📋 Au bandika picha au faili hapa kwa ⌘V.', sv: '📋 Eller klistra in en bild eller fil här med ⌘V.', de: '📋 Oder füge hier mit ⌘V ein Bild oder eine Datei ein.', pt: '📋 Ou cole uma imagem ou arquivo aqui com ⌘V.', fr: '📋 Ou collez une image ou un fichier ici avec ⌘V.' },
    '📂 Or drag a file onto this page, or paste it with Ctrl+V.': { es: '📂 O arrastra un archivo a esta página, o pégalo con Ctrl+V.', ar: '📂 أو اسحب ملفًا إلى هذه الصفحة، أو الصقه باستخدام Ctrl+V.', zh: '📂 也可以把文件拖到此页面，或用 Ctrl+V 粘贴。', sw: '📂 Au buruta faili kwenye ukurasa huu, au libandike kwa Ctrl+V.', sv: '📂 Eller dra en fil till sidan, eller klistra in den med Ctrl+V.', de: '📂 Oder ziehe eine Datei auf diese Seite oder füge sie mit Strg+V ein.', pt: '📂 Ou arraste um arquivo para esta página, ou cole-o com Ctrl+V.', fr: '📂 Ou faites glisser un fichier sur cette page, ou collez-le avec Ctrl+V.' },
    '📂 Or drag a file onto this page, or paste it with ⌘V.': { es: '📂 O arrastra un archivo a esta página, o pégalo con ⌘V.', ar: '📂 أو اسحب ملفًا إلى هذه الصفحة، أو الصقه باستخدام ⌘V.', zh: '📂 也可以把文件拖到此页面，或用 ⌘V 粘贴。', sw: '📂 Au buruta faili kwenye ukurasa huu, au libandike kwa ⌘V.', sv: '📂 Eller dra en fil till sidan, eller klistra in den med ⌘V.', de: '📂 Oder ziehe eine Datei auf diese Seite oder füge sie mit ⌘V ein.', pt: '📂 Ou arraste um arquivo para esta página, ou cole-o com ⌘V.', fr: '📂 Ou faites glisser un fichier sur cette page, ou collez-le avec ⌘V.' },
    '📂 Drop your file to open it': { es: '📂 Suelta el archivo para abrirlo', ar: '📂 أفلت الملف لفتحه', zh: '📂 松开即可打开文件', sw: '📂 Achia faili lako ili kulifungua', sv: '📂 Släpp filen för att öppna den', de: '📂 Datei loslassen, um sie zu öffnen', pt: '📂 Solte o arquivo para abri-lo', fr: '📂 Déposez le fichier pour l’ouvrir' },
    '📂 File added:': { es: '📂 Archivo añadido:', ar: '📂 أُضيف الملف:', zh: '📂 已添加文件：', sw: '📂 Faili limeongezwa:', sv: '📂 Fil tillagd:', de: '📂 Datei hinzugefügt:', pt: '📂 Arquivo adicionado:', fr: '📂 Fichier ajouté :' },
    '📋 Pasted file added:': { es: '📋 Archivo pegado añadido:', ar: '📋 أُضيف الملف الملصق:', zh: '📋 已添加粘贴的文件：', sw: '📋 Faili lililobandikwa limeongezwa:', sv: '📋 Inklistrad fil tillagd:', de: '📋 Eingefügte Datei hinzugefügt:', pt: '📋 Arquivo colado adicionado:', fr: '📋 Fichier collé ajouté :' },
    '📋 This tool cannot open that kind of file.': { es: '📋 Esta herramienta no puede abrir ese tipo de archivo.', ar: '📋 لا تستطيع هذه الأداة فتح هذا النوع من الملفات.', zh: '📋 此工具无法打开这种类型的文件。', sw: '📋 Zana hii haiwezi kufungua aina hiyo ya faili.', sv: '📋 Det här verktyget kan inte öppna den typen av fil.', de: '📋 Dieses Werkzeug kann diese Art von Datei nicht öffnen.', pt: '📋 Esta ferramenta não abre esse tipo de arquivo.', fr: '📋 Cet outil ne peut pas ouvrir ce type de fichier.' }
  });
  const tr = s => (window.I18N && I18N.t ? I18N.t(s, s) : s);
  // Does this picker take the file? "image/*", "image/png" and ".png" style entries are all understood.
  const accepts = (inp, f) => {
    const list = (inp.getAttribute('accept') || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!list.length) return true;
    const type = (f.type || '').toLowerCase(), name = (f.name || '').toLowerCase();
    return list.some(a => a[0] === '.' ? name.endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : a === type);
  };
  // A hidden input still counts when the button or drop zone that opens it is on screen.
  const shown = el => !!(el && (el.offsetParent || el.getClientRects().length)) && getComputedStyle(el).visibility !== 'hidden';
  const opener = inp => (inp.id && document.querySelector('label[for="' + CSS.escape(inp.id) + '"]')) || inp.closest('label') || inp.parentElement;
  const usable = inp => !inp.disabled && !inp.closest('.miga-menu,.miga-toast,.mkb,[data-no-paste]') && (shown(inp) || shown(opener(inp)));
  function pasteTarget(files) {
    const all = Array.from(document.querySelectorAll('input[type=file]')).filter(usable);
    const fits = all.filter(inp => files.some(f => accepts(inp, f)));
    // Pickers that name the file types are a safer match than "anything" pickers.
    const named = fits.filter(inp => inp.getAttribute('accept'));
    const pool = named.length ? named : fits;
    // Prefer the picker in view, then the first one on the page.
    const inView = pool.find(inp => { const r = (shown(inp) ? inp : opener(inp)).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    return { input: inView || pool[0] || null, any: all.length > 0 };
  }
  function pastedName(f, i) {
    // Screenshots arrive as "image.png"; give them a name that says where they came from.
    if (f.name && !/^image\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name)) return f;
    const ext = ((f.type || 'image/png').split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    return new File([f], 'pasted-' + stamp + (i ? '-' + (i + 1) : '') + '.' + ext, { type: f.type, lastModified: Date.now() });
  }
  let pasteNote = null;
  function sayPaste(text) {
    if (!pasteNote) {
      pasteNote = document.createElement('div'); pasteNote.className = 'miga-paste-toast'; pasteNote.setAttribute('role', 'status');
      pasteNote.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:min(92vw,520px);padding:10px 16px;border-radius:10px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);background:#0e2a47;color:#fff';
      document.body.appendChild(pasteNote);
    }
    pasteNote.textContent = text; pasteNote.hidden = false;
    clearTimeout(sayPaste.timer); sayPaste.timer = setTimeout(() => { pasteNote.hidden = true; }, 4000);
  }
  if (!OWN_PASTE.includes(file) && typeof DataTransfer === 'function') {
    // Runs after the page's own paste handlers, and leaves pastes they already took alone.
    window.addEventListener('paste', e => {
      const cd = e.clipboardData;
      if (e.defaultPrevented || !cd || !cd.files || !cd.files.length) return;
      // Pasting text into a text box stays a text paste, even when the clipboard also holds a picture.
      const t = e.target, editable = t && (t.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t.tagName) && t.type !== 'file');
      if (editable && Array.from(cd.types || []).includes('text/plain')) return;
      const files = Array.from(cd.files);
      const { input, any } = pasteTarget(files);
      if (!input) { if (any) sayPaste(tr('📋 This tool cannot open that kind of file.')); return; }
      e.preventDefault();
      const dt = new DataTransfer();
      files.filter(f => accepts(input, f)).slice(0, input.multiple ? files.length : 1).forEach((f, i) => dt.items.add(pastedName(f, i)));
      try { input.files = dt.files; } catch (err) { return; }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      sayPaste(tr('📋 Pasted file added:') + ' ' + Array.from(dt.files).map(f => f.name).join(', '));
    });
    // Say so once, next to the first picker, on devices with a keyboard.
    if (matchMedia('(pointer:fine)').matches) {
      // Skip pickers that only open the tool's own saved projects (.json, .miga…): nobody pastes those.
      const projectOnly = inp => { const a = (inp.getAttribute('accept') || '').toLowerCase(); return !!a && a.split(',').every(x => /json|\.miga|\.boat/.test(x)); };
      const first = Array.from(document.querySelectorAll('input[type=file]')).find(inp => usable(inp) && !projectOnly(inp));
      const box = first && (first.closest('.panel, section, .card') || first.parentElement);
      if (box) { const hint = document.createElement('small'); hint.className = 'miga-paste-note'; hint.textContent = PASTE_HINT; box.appendChild(hint); }
    }
  }

  // ---------- drag and drop a file anywhere on the page ----------
  // Same route as a paste: the dropped file goes into the tool's own <input type=file>, followed
  // by a change event. Pages with their own drop zones handle those drops first (they call
  // preventDefault), and those drops are left alone here.
  if (typeof DataTransfer === 'function') {
    // Pages that style their own drop zones keep their look; drops elsewhere on them still work.
    const OWN_DROP = ['audio-forge.html', 'bug-scanner.html', 'cv-forge.html', 'document-forge.html', 'exam-checker.html', 'file-forge.html', 'game-forge.html', 'jam-forge.html', 'letter-forge.html',
      'markdown-forge.html', 'music-forge.html', 'palette-forge.html', 'pdf-forge.html', 'picture-forge.html', 'redact-forge.html', 'text-compare.html', 'vector-forge.html'];
    const hasFiles = e => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
    const dropCss = document.createElement('style');
    dropCss.textContent = 'input[type=file].miga-drop-input{box-sizing:border-box;width:100%;max-width:100%;padding:16px;border:2px dashed rgba(45,74,98,.45);border-radius:10px;background:rgba(255,255,255,.55);cursor:pointer}' +
      'input[type=file].miga-drop-input:hover{border-color:#2d4a62}input[type=file].miga-drop-hot{border-color:#E2A63B!important;background:rgba(226,166,59,.14)!important}' +
      '.miga-drop-overlay{position:fixed;inset:8px;z-index:99998;pointer-events:none;border:3px dashed #E2A63B;border-radius:14px;background:rgba(8,24,38,.28);display:flex;align-items:flex-start;justify-content:center}' +
      '.miga-drop-overlay span{margin-top:18px;padding:10px 18px;border-radius:999px;background:#0E2A47;color:#fff;font:600 15px "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)}';
    document.head.appendChild(dropCss);
    if (!OWN_DROP.includes(file)) {
      Array.from(document.querySelectorAll('input[type=file]')).forEach(inp => {
        if (shown(inp) && inp.offsetWidth >= 200 && !inp.closest('.drop-note,[data-no-paste]')) inp.classList.add('miga-drop-input');
      });
    }
    let overlay = null, depth = 0, hot = null;
    const setHot = inp => { if (hot === inp) return; if (hot) hot.classList.remove('miga-drop-hot'); hot = inp; if (hot && shown(hot)) hot.classList.add('miga-drop-hot'); };
    const hide = () => { depth = 0; if (overlay) overlay.hidden = true; setHot(null); };
    // A picker inside the box the file is dropped on wins over the page-wide choice.
    function dropTarget(e, files) {
      for (let el = e.target, i = 0; el && el.nodeType === 1 && i < 5; el = el.parentElement, i++) {
        const near = Array.from(el.querySelectorAll('input[type=file]')).filter(inp => usable(inp) && (!files.length || files.some(f => accepts(inp, f))));
        if (near.length === 1) return near[0];
        if (near.length > 1) break;
      }
      return pasteTarget(files).input;
    }
    window.addEventListener('dragenter', e => {
      if (!hasFiles(e) || !pasteTarget([]).any) return;
      depth++;
      if (!overlay) {
        overlay = document.createElement('div'); overlay.className = 'miga-drop-overlay'; overlay.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span'); label.textContent = tr('📂 Drop your file to open it'); overlay.appendChild(label);
        document.body.appendChild(overlay);
      }
      overlay.hidden = false;
    });
    window.addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) hide(); });
    window.addEventListener('dragover', e => {
      if (!hasFiles(e) || e.defaultPrevented || !pasteTarget([]).any) return;
      // Without this the browser would open the file in the tab and the visitor's work would be lost.
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setHot(dropTarget(e, []));
    });
    window.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      hide();
      if (e.defaultPrevented) return;
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []);
      if (!files.length) return;
      const input = dropTarget(e, files);
      if (!input) { if (pasteTarget([]).any) sayPaste(tr('📋 This tool cannot open that kind of file.')); return; }
      const dt = new DataTransfer();
      files.filter(f => accepts(input, f)).slice(0, input.multiple ? files.length : 1).forEach(f => dt.items.add(f));
      if (!dt.files.length) { sayPaste(tr('📋 This tool cannot open that kind of file.')); return; }
      try { input.files = dt.files; } catch (err) { return; }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      sayPaste(tr('📂 File added:') + ' ' + Array.from(dt.files).map(f => f.name).join(', '));
    });
  }

  // ---------- on-screen keyboard for any text field (loaded on demand) ----------
  let lastField = null;
  const typeable = el => el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' && /^(text|search|email|url|)$/i.test(el.type || '')) && !el.readOnly && !el.closest('.mkb');
  document.addEventListener('focusin', e => { if (typeable(e.target)) lastField = e.target; });
  const kbBtn = document.createElement('button'); kbBtn.type = 'button'; setLabel(kbBtn, '⌨️', 'Keyboard'); kbBtn.title = 'On-screen keyboard for other languages and alphabets (Arabic, Russian, Chinese, Hindi, Korean, accents…)';
  kbBtn.addEventListener('pointerdown', e => e.preventDefault());
  kbBtn.onclick = () => {
    const go = () => {
      if (window.MigaKeyboard.isOpen()) { window.MigaKeyboard.close(); return; }
      const t = typeable(document.activeElement) ? document.activeElement : lastField || Array.from(root.querySelectorAll('textarea, input')).find(typeable);
      if (!t) { alert('Click in a text box first, then open the keyboard.'); return; }
      window.MigaKeyboard.open({ target: t });
    };
    if (window.MigaKeyboard) return go();
    const sc = document.createElement('script'); sc.src = 'script-keyboard.js'; sc.onload = go; document.head.appendChild(sc);
  };
  bar.insertBefore(kbBtn, bar.children[1] || null);

  // ---------- Ctrl+K tool search and "install as an app" ----------
  // ⛶ full screen for the big players and previews (games, cartoons, 3D models, maps, video).
  if (!document.querySelector('script[src*="miga-fullscreen.js"]')) { const fs = document.createElement('script'); fs.src = 'miga-fullscreen.js'; document.head.appendChild(fs); }
  if (!document.querySelector('script[src*="miga-palette.js"]')) { const ps = document.createElement('script'); ps.src = 'miga-palette.js'; document.head.appendChild(ps); }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const findBtn = document.createElement('button'); findBtn.type = 'button'; setLabel(findBtn, '🔎', mac ? '⌘K' : 'Ctrl K'); findBtn.setAttribute('aria-label', 'Find a tool'); findBtn.title = 'Jump to any MigaBuilder tool (' + (mac ? '⌘K' : 'Ctrl+K') + ')';
  findBtn.onclick = () => window.MigaPalette && window.MigaPalette.open();
  bar.insertBefore(findBtn, kbBtn);
  const installBtn = document.createElement('button'); installBtn.type = 'button'; setLabel(installBtn, '📲', 'Install'); installBtn.title = 'Install MigaBuilder as an app — the tools you have used then work offline'; installBtn.hidden = true;
  installBtn.onclick = () => window.MigaInstall && window.MigaInstall.install();
  document.addEventListener('miga-installable', () => { installBtn.hidden = !(window.MigaInstall && window.MigaInstall.available()); });
  bar.appendChild(installBtn);

  // ---------- dark mode ----------
  const themeBtn = bar.querySelector('.miga-theme') || document.createElement('button');
  function applyTheme(dark) { document.documentElement.classList.toggle('miga-dark', dark && lightPanels); setLabel(themeBtn, dark ? '☀️' : '🌙', dark ? 'Light' : 'Dark'); }
  applyTheme(ls.get('migaTheme', '') === 'dark');
  themeBtn.onclick = () => { const dark = !document.documentElement.classList.contains('miga-dark'); ls.set('migaTheme', dark ? 'dark' : 'light'); applyTheme(dark); };

  // ---------- bigger text and read aloud (for older people and children) ----------
  const textCss = document.createElement('style');
  textCss.textContent = 'html.miga-large main,html.miga-large .miga-about,html.miga-large .masthead,html.miga-large .tool-nav{zoom:1.22}html.miga-large main{max-width:min(1120px,100vw)}html.miga-large .panel p,html.miga-large .panel li{line-height:1.6}' +
    '.miga-speaking{outline:3px solid #E2A63B;outline-offset:2px;border-radius:3px}';
  document.head.appendChild(textCss);
  const applyLarge = on => document.documentElement.classList.toggle('miga-large', !!on);
  applyLarge(ls.get('migaLarge', '') === '1');
  const textBtn = document.createElement('button'); textBtn.type = 'button'; setLabel(textBtn, '🔠', 'Text'); textBtn.title = 'Bigger text and read aloud'; textBtn.setAttribute('aria-haspopup', 'true');
  bar.insertBefore(textBtn, themeBtn.parentNode === bar ? themeBtn : null);
  let textMenu = null, speaking = null;
  const lang = () => (window.I18N && I18N.getLang && I18N.getLang()) || document.documentElement.lang || 'en';
  function stopReading() { try { speechSynthesis.cancel(); } catch (e) { /* none */ } if (speaking) speaking.classList.remove('miga-speaking'); speaking = null; }
  // Read what is selected; otherwise the panels of the page one by one, highlighting each.
  function readAloud() {
    if (!('speechSynthesis' in window)) { alert('This browser cannot read aloud.'); return; }
    stopReading();
    const sel = String(window.getSelection ? window.getSelection() : '').trim();
    const parts = sel ? [{ el: null, text: sel }] : Array.from(document.querySelectorAll('main .panel, main section, .miga-about')).filter((el, i, all) => !all.some(o => o !== el && o.contains(el)) && el.offsetParent !== null)
      .map(el => ({ el, text: (el.innerText || '').replace(/\s+/g, ' ').trim() })).filter(p => p.text.length > 2);
    if (!parts.length) return;
    const voices = speechSynthesis.getVoices(); const l = lang();
    const voice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(l)) || null;
    let i = 0;
    const next = () => {
      if (speaking) speaking.classList.remove('miga-speaking');
      if (i >= parts.length) { speaking = null; return; }
      const p = parts[i++]; speaking = p.el; if (p.el) { p.el.classList.add('miga-speaking'); p.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      // Long panels are split into sentences, because some browsers stop long speech after about 15 seconds.
      const chunks = p.text.slice(0, 6000).match(/[^.!?。！？]+[.!?。！？]*\s*/g) || [p.text];
      let k = 0;
      const say = () => { if (k >= chunks.length) return next(); const u = new SpeechSynthesisUtterance(chunks[k++]); u.lang = voice ? voice.lang : l; if (voice) u.voice = voice; u.rate = 0.95; u.onend = say; u.onerror = () => stopReading(); speechSynthesis.speak(u); };
      say();
    };
    next();
  }
  textBtn.onclick = e => {
    e.stopPropagation();
    if (textMenu) { textMenu.remove(); textMenu = null; return; }
    const big = document.documentElement.classList.contains('miga-large');
    textMenu = document.createElement('div'); textMenu.className = 'miga-menu miga-bar';
    textMenu.innerHTML = '<button type="button" data-t="big">' + (big ? '🔡 Normal text size' : '🔠 Bigger text') + '</button>' +
      (speaking || (window.speechSynthesis && speechSynthesis.speaking) ? '<button type="button" data-t="stop">⏹ Stop reading</button>' : '<button type="button" data-t="read">🔊 Read aloud</button><small>Select some text first to hear only that part.</small>');
    document.body.appendChild(textMenu);
    const r = textBtn.getBoundingClientRect();
    textMenu.style.top = (nav ? r.bottom + scrollY + 6 : r.top + scrollY - 110) + 'px'; textMenu.style.left = Math.max(8, Math.min(innerWidth - 250, r.right - 240)) + 'px';
    textMenu.onclick = ev => { const b = ev.target.closest('[data-t]'); if (!b) return; textMenu.remove(); textMenu = null;
      if (b.dataset.t === 'big') { const on = !document.documentElement.classList.contains('miga-large'); ls.set('migaLarge', on ? '1' : ''); applyLarge(on); }
      else if (b.dataset.t === 'read') readAloud(); else stopReading(); };
  };
  document.addEventListener('click', () => { if (textMenu) { textMenu.remove(); textMenu = null; } });
  window.MigaText = { readAloud, stopReading, large: on => { ls.set('migaLarge', on ? '1' : ''); applyLarge(on); } };

  // ---------- work auto-save ----------
  if (OWN_DRAFTS.includes(file) || document.body.hasAttribute('data-no-autosave')) return;
  const KEY = 'migaWork:' + file, MAX = 100000;
  const skip = el => !el.id || el.closest('.mkb,.miga-tutorial,.miga-menu,.miga-toast,.miga-bar,[data-no-autosave]') || /^(file|password|hidden|button|submit|reset|image)$/i.test(el.type || '');
  const fields = () => Array.from(root.querySelectorAll('input, textarea, select')).filter(el => !skip(el));
  const valueOf = el => el.type === 'checkbox' || el.type === 'radio' ? !!el.checked : el.value;
  const isText = el => el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|)$/i.test(el.type || '');
  let defaults = null;
  function snapshot() {
    const v = {};
    fields().forEach(el => { const x = valueOf(el); if (typeof x === 'string' && x.length > MAX) return; v[el.id] = x; });
    return v;
  }
  // Only worth saving if something typed differs from how the page started.
  function meaningful(v) { return fields().some(el => isText(el) && typeof v[el.id] === 'string' && v[el.id].trim() && v[el.id] !== (defaults || {})[el.id]); }
  let timer = null, restoring = false;
  function save() {
    if (restoring || !defaults) return;
    const v = snapshot();
    if (meaningful(v)) ls.set(KEY, { t: Date.now(), v }); else ls.del(KEY);
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(save, 700); };
  document.addEventListener('input', e => { if (root.contains(e.target)) later(); }, true);
  document.addEventListener('change', e => { if (root.contains(e.target)) later(); }, true);
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); save(); } });

  function apply(v) {
    restoring = true;
    Object.keys(v || {}).forEach(id => {
      const el = document.getElementById(id); if (!el || skip(el) || !root.contains(el)) return;
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked === !!v[id]) return; el.checked = !!v[id]; }
      else if (el.tagName === 'SELECT') { if (!Array.from(el.options).some(o => o.value === v[id]) || el.value === v[id]) return; el.value = v[id]; }
      else { if (el.value === v[id]) return; el.value = v[id]; }
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    restoring = false; later();
  }
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' day' + (m >= 2880 ? 's' : '') + ' ago'; };
  function toast(html, yes, no, yesLabel) {
    const t = document.createElement('div'); t.className = 'miga-toast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + html + '</span><button type="button" class="yes">' + (yesLabel || 'Restore') + '</button><button type="button" class="no">Dismiss</button>';
    document.body.appendChild(t);
    t.querySelector('.yes').onclick = () => { t.remove(); yes && yes(); };
    t.querySelector('.no').onclick = () => { t.remove(); no && no(); };
    setTimeout(() => { if (t.isConnected) t.remove(); }, 30000);
  }

  // Menu: save / open a work file.
  const workBtn = document.createElement('button'); workBtn.type = 'button'; setLabel(workBtn, '💾', 'My work'); workBtn.setAttribute('aria-haspopup', 'true');
  bar.appendChild(workBtn);
  let menu = null;
  workBtn.onclick = e => {
    e.stopPropagation();
    if (menu) { menu.remove(); menu = null; return; }
    menu = document.createElement('div'); menu.className = 'miga-menu miga-bar';
    menu.innerHTML = '<small>What you type here is auto-saved in this browser.</small><button type="button" data-a="save">💾 Save my work to a file (.miga)</button><button type="button" data-a="open">📂 Open a saved work file</button><button type="button" data-a="clear">🗑 Clear the auto-saved copy</button>';
    document.body.appendChild(menu);
    const r = workBtn.getBoundingClientRect();
    menu.style.top = (nav ? r.bottom + scrollY + 6 : r.top + scrollY - 150) + 'px'; menu.style.left = Math.max(8, Math.min(innerWidth - 250, r.right - 240)) + 'px';
    menu.onclick = ev => {
      const a = ev.target.closest('[data-a]'); if (!a) return;
      menu.remove(); menu = null;
      if (a.dataset.a === 'save') {
        const data = { app: 'MigaBuilder', tool: file, saved: new Date().toISOString(), fields: snapshot() };
        const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), link = document.createElement('a');
        link.href = u; link.download = file.replace('.html', '') + '-' + new Date().toISOString().slice(0, 10) + '.miga'; link.click(); setTimeout(() => URL.revokeObjectURL(u), 1500);
      } else if (a.dataset.a === 'open') {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.miga,.json';
        inp.onchange = async () => {
          const f = inp.files[0]; if (!f) return;
          try {
            const d = JSON.parse(await f.text());
            if (!d || !d.fields) throw new Error('not a work file');
            if (d.tool && d.tool !== file && !confirm('This file was saved from ' + d.tool + '. Load it here anyway?')) return;
            apply(d.fields);
          } catch (err) { alert('This is not a MigaBuilder work file.'); }
        };
        inp.click();
      } else { ls.del(KEY); }
    };
  };
  document.addEventListener('click', e => { if (menu && !menu.contains(e.target) && e.target !== workBtn) { menu.remove(); menu = null; } });

  // Let the tool finish setting up, then remember its starting values and offer the saved copy.
  setTimeout(() => {
    defaults = snapshot();
    const saved = ls.get(KEY, null);
    if (!saved || !saved.v || !meaningful(saved.v)) return;
    const differs = Object.keys(saved.v).some(id => defaults[id] !== undefined && defaults[id] !== saved.v[id]);
    if (!differs) return;
    toast('📝 You have work from ' + ago(saved.t) + ' saved in this browser. Restore it?', () => apply(saved.v), () => ls.del(KEY));
  }, 900);
})();
