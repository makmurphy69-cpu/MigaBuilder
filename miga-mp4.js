/**
 * MigaMp4: turn a recorded WebM video into an MP4 that TikTok, Instagram,
 * YouTube, WhatsApp and iPhones accept (H.264 video, AAC sound, even
 * width and height, steady 30 fps, "fast start" so it plays while it loads).
 *
 * Browsers that can record MP4 themselves don't need this: tools ask for
 * MP4 first (MediaUtils.pickMimeType({ allowMp4: true, preferMp4: true })).
 * Firefox and older browsers only record WebM; for them a tool shows a
 * "Convert to MP4" button that calls MigaMp4.convert(blob, onProgress).
 *
 * It first uses the browser's own video encoder (WebCodecs) through the small
 * Mediabunny library, which is much faster and needs no big download. When the
 * browser can't do that, it runs FFmpeg compiled to WebAssembly (the same
 * engine as Media Convert, about 31 MB, downloaded once on first use).
 * Nothing is uploaded.
 *
 * MigaMp4.fromFrames({ canvas, count, fps, draw, audio, onProgress, signal })
 * makes a video straight from drawn frames, without playing it in real time.
 */
(function (window) {
  "use strict";

  var FF = 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/';
  var CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm/';
  var urls = null, ffmpeg = null;

  function loadScript(src) {
    return new Promise(function (ok, no) {
      if (window.FFmpegWASM) return ok();
      var el = document.createElement('script');
      el.src = src; el.onload = ok;
      el.onerror = function () { no(new Error('Could not download the converter. Check the connection and try again.')); };
      document.head.appendChild(el);
    });
  }

  async function blobUrl(url, type, onFraction) {
    var r = await fetch(url);
    if (!r.ok) throw new Error('Could not download the converter (' + url.split('/').pop() + ').');
    var total = +r.headers.get('content-length') || 0;
    if (!r.body || !total || !onFraction) return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: type }));
    var reader = r.body.getReader(), parts = [], got = 0;
    for (;;) {
      var step = await reader.read();
      if (step.done) break;
      parts.push(step.value); got += step.value.length;
      onFraction(got / total);
    }
    return URL.createObjectURL(new Blob(parts, { type: type }));
  }

  // The library starts its worker as a module from this site, so the worker,
  // core and wasm are fetched from the CDN and started from blob: URLs.
  async function engine(report) {
    if (ffmpeg) return ffmpeg;
    await loadScript(FF + 'umd/ffmpeg.js');
    if (!urls) {
      report('download', 0);
      var dep = function (n) { return blobUrl(FF + 'esm/' + n, 'text/javascript'); };
      var constUrl = await dep('const.js'), errorsUrl = await dep('errors.js');
      var r = await fetch(FF + 'esm/worker.js');
      if (!r.ok) throw new Error('Could not download the converter.');
      var workerJs = (await r.text())
        .replace(/(["'])\.\/const\.js\1/g, JSON.stringify(constUrl))
        .replace(/(["'])\.\/errors\.js\1/g, JSON.stringify(errorsUrl));
      urls = {
        worker: URL.createObjectURL(new Blob([workerJs], { type: 'text/javascript' })),
        core: await blobUrl(CORE + 'ffmpeg-core.js', 'text/javascript'),
        wasm: await blobUrl(CORE + 'ffmpeg-core.wasm', 'application/wasm', function (f) { report('download', f); })
      };
    }
    report('start', null);
    var ff = new window.FFmpegWASM.FFmpeg();
    await ff.load({ classWorkerURL: urls.worker, coreURL: urls.core, wasmURL: urls.wasm });
    ffmpeg = ff;
    return ff;
  }

  // ---------- the browser's own encoder (WebCodecs, through Mediabunny) ----------
  var BUNNY = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
  var BUNNY_2 = 'https://unpkg.com/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
  // AAC sound for browsers that can't encode it themselves (Firefox, Linux). The .js build uses the global Mediabunny.
  var BUNNY_AAC = 'https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.66.8/dist/bundles/mediabunny-aac-encoder.min.js';
  var bunny = null, aacReady = null, running = null;

  function loadBunny() {
    // One lost connection should not cost someone their film: try again, then from another place.
    if (!bunny) bunny = import(BUNNY)
      .catch(function () { return new Promise(function (ok) { setTimeout(ok, 800); }).then(function () { return import(BUNNY + '?again'); }); })
      .catch(function () { return import(BUNNY_2); })
      .catch(function (e) { bunny = null; throw e; });
    return bunny;
  }
  function readyAac(M) {
    if (!aacReady) aacReady = M.canEncodeAudio('aac').then(function (ok) {
      if (ok) return;
      window.Mediabunny = M;
      return new Promise(function (yes, no) {
        var el = document.createElement('script');
        el.src = BUNNY_AAC; el.onload = yes; el.onerror = function () { no(new Error('Could not download the sound encoder.')); };
        document.head.appendChild(el);
      }).then(function () { window.MediabunnyAacEncoder.registerAacEncoder(); });
    }).catch(function (e) { aacReady = null; throw e; });
    return aacReady;
  }
  // The downloaded sound encoder locks up for good on some sounds that start right after perfect silence.
  // Noise at -96 dB, far below hearing, keeps silence from being perfect.
  function neverSilent(d) { for (var i = 0; i < d.length; i++) d[i] += (Math.random() - .5) * 3e-5; }
  // And if it still gets stuck, say so instead of waiting forever.
  function orStuck(job, seconds) {
    var t; return Promise.race([job, new Promise(function (ok, no) { t = setTimeout(function () { no(new Error('The sound could not be added to the video. Please try once more.')); }, seconds * 1000); })]).finally(function () { clearTimeout(t); });
  }
  var even = function (n) { return Math.max(2, Math.floor(n / 2) * 2); };

  // Returns an MP4 blob, or null when this browser can't do the job itself.
  async function convertNative(blob, report) {
    if (!window.VideoEncoder || !window.VideoDecoder) return null;
    var M = await loadBunny();
    var input = new M.Input({ source: new M.BlobSource(blob), formats: M.ALL_FORMATS });
    var track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    var w = even(await track.getDisplayWidth()), h = even(await track.getDisplayHeight());
    if (!(await M.canEncodeVideo('avc', { width: w, height: h }))) return null;
    if (await input.getPrimaryAudioTrack()) await readyAac(M);
    var output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
    var job = await M.Conversion.init({
      input: input, output: output,
      video: { width: w, height: h, fit: 'fill', frameRate: 30, codec: 'avc', quality: new M.Quality('high'), forceTranscode: true },
      audio: { codec: 'aac', sampleRate: 48000, quality: new M.Quality('high'), process: function (s) {
        var d = new Float32Array(s.allocationSize({ format: 'f32', planeIndex: 0 }) / 4); s.copyTo(d, { format: 'f32', planeIndex: 0 }); neverSilent(d);
        return new M.AudioSample({ data: d, format: 'f32', numberOfChannels: s.numberOfChannels, sampleRate: s.sampleRate, timestamp: s.timestamp });
      } }
    });
    // Losing the sound or the picture silently would be worse than being slow.
    if (!job.isValid || job.discardedTracks.length) return null;
    job.onProgress = function (f) { report('convert', f); };
    running = job;
    try { await job.execute(); } finally { running = null; }
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  }

  /**
   * fromFrames(opts) → Promise<Blob>: MP4 (H.264 + AAC), or WebM where the browser has no H.264 encoder.
   *   canvas, count, fps   the canvas to film, how many frames, frames per second
   *   draw(i)              draws frame i on the canvas (may be async)
   *   audio                optional AudioBuffer; cut to the length of the video
   *   onProgress(0–1), signal (AbortSignal)
   */
  async function fromFrames(o) {
    if (!window.VideoEncoder) throw new Error('This browser can’t make videos. Please update it, or try Chrome, Edge, Firefox or Safari on a newer device.');
    var M = await loadBunny(), w = o.canvas.width, h = o.canvas.height;
    var size = { width: w, height: h };
    var mp4 = await M.canEncodeVideo('avc', size);
    var video = mp4 ? 'avc' : (await M.canEncodeVideo('vp9', size)) ? 'vp9' : 'vp8';
    if (mp4 && o.audio) await readyAac(M);
    var output = new M.Output({ format: mp4 ? new M.Mp4OutputFormat({ fastStart: 'in-memory' }) : new M.WebMOutputFormat(), target: new M.BufferTarget() });
    var frames = new M.CanvasSource(o.canvas, { codec: video, quality: new M.Quality('high'), keyFrameInterval: 2 });
    output.addVideoTrack(frames, { frameRate: o.fps });
    var sound = null;
    if (o.audio) { sound = new M.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', quality: new M.Quality('high') }); output.addAudioTrack(sound); }
    await output.start();
    try {
      if (sound) {
        var len = Math.min(o.audio.length, Math.ceil(o.count / o.fps * o.audio.sampleRate));
        var cut = new AudioBuffer({ length: Math.max(1, len), numberOfChannels: Math.min(2, o.audio.numberOfChannels), sampleRate: o.audio.sampleRate });
        for (var c = 0; c < cut.numberOfChannels; c++) { var part = o.audio.getChannelData(c).slice(0, len); neverSilent(part); cut.copyToChannel(part, c); }
        // Not awaited here: the file interleaves sound and pictures, so both are fed together.
        var soundDone = sound.add(cut).then(function () { sound.close(); });
        soundDone.catch(function () {});
      }
      for (var i = 0; i < o.count; i++) {
        if (o.signal && o.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        await o.draw(i);
        await frames.add(i / o.fps, 1 / o.fps);
        if (o.onProgress) o.onProgress((i + 1) / o.count);
      }
      frames.close();
      if (sound) await orStuck(soundDone, 60);
      await orStuck(output.finalize(), 120);
    } catch (e) { try { await output.cancel(); } catch (x) { /* already stopped */ } throw e; }
    return new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
  }

  /**
   * convert(blob, onProgress) → Promise<Blob> (video/mp4).
   * onProgress(stage, fraction): stage is 'download' (the converter, first
   * time only), 'start', or 'convert'; fraction is 0–1 or null.
   */
  async function convert(blob, onProgress) {
    var report = function (stage, f) { try { if (onProgress) onProgress(stage, f); } catch (e) { /* ignore */ } };
    cancelled = false;
    report('start', null);
    try {
      var quick = await convertNative(blob, report);
      if (quick) return quick;
    } catch (e) {
      if (cancelled) throw e;
      console.warn('The browser could not convert this video itself; using FFmpeg.', e);
    }
    var ff = await engine(report);
    var input = 'in.' + (/mp4/.test(blob.type || '') ? 'mp4' : 'webm'), out = 'out.mp4';
    await ff.writeFile(input, new Uint8Array(await blob.arrayBuffer()));
    var onP = function (e) { if (e.progress >= 0 && e.progress <= 1) report('convert', e.progress); };
    ff.on('progress', onP);
    report('convert', 0);
    var code;
    try {
      code = await ff.exec(['-i', input,
        '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:out_range=tv,format=yuv420p,fps=30', '-color_range', 'tv',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
        '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
        '-movflags', '+faststart', out]);
    } finally {
      ff.off('progress', onP);
    }
    if (code !== 0) throw new Error('The video could not be converted.');
    var data = await ff.readFile(out);
    try { await ff.deleteFile(input); await ff.deleteFile(out); } catch (e) { /* ignore */ }
    return new Blob([data.buffer], { type: 'video/mp4' });
  }

  // Stops a conversion that is running (the engine is started again next time).
  var cancelled = false;
  function cancel() {
    cancelled = true;
    if (running) { try { running.cancel(); } catch (e) { /* ignore */ } }
    if (ffmpeg) { try { ffmpeg.terminate(); } catch (e) { /* ignore */ } ffmpeg = null; }
  }

  // ---------- a ready-made "Save as MP4" box for any tool ----------
  // MigaMp4.offer(host, blob, name, onDone): shows under a finished video
  // whether it is already MP4 (ready for phones and social apps) or WebM,
  // with a button that converts the WebM and saves name + '.mp4'.
  // onDone(mp4Blob) lets the tool use the MP4 for its own Download button.
  // MigaMp4.ext(blob) gives '.mp4' or '.webm' for a file name.
  var OFFER_PHRASES = {
    "MP4 video: ready for TikTok, Instagram, YouTube, WhatsApp and iPhone.": { es: "Vídeo MP4: listo para TikTok, Instagram, YouTube, WhatsApp e iPhone.", ar: "فيديو MP4: جاهز لتيك توك وإنستغرام ويوتيوب وواتساب والآيفون.", zh: "MP4 视频：可直接用于 TikTok、Instagram、YouTube、WhatsApp 和 iPhone。", sw: "Video ya MP4: iko tayari kwa TikTok, Instagram, YouTube, WhatsApp na iPhone.", sv: "MP4-video: klar för TikTok, Instagram, YouTube, WhatsApp och iPhone.", de: "MP4-Video: bereit für TikTok, Instagram, YouTube, WhatsApp und iPhone.", pt: "Vídeo MP4: pronto para TikTok, Instagram, YouTube, WhatsApp e iPhone.", fr: "Vidéo MP4 : prête pour TikTok, Instagram, YouTube, WhatsApp et iPhone." },
    "This browser saved a WebM video. YouTube takes it, but TikTok, Instagram, WhatsApp and iPhones want MP4.": { es: "Este navegador guardó un vídeo WebM. YouTube lo acepta, pero TikTok, Instagram, WhatsApp y el iPhone piden MP4.", ar: "حفظ هذا المتصفح فيديو بصيغة WebM. يقبله يوتيوب، لكن تيك توك وإنستغرام وواتساب والآيفون تطلب MP4.", zh: "此浏览器保存的是 WebM 视频。YouTube 可以使用，但 TikTok、Instagram、WhatsApp 和 iPhone 需要 MP4。", sw: "Kivinjari hiki kimehifadhi video ya WebM. YouTube inaikubali, lakini TikTok, Instagram, WhatsApp na iPhone zinataka MP4.", sv: "Den här webbläsaren sparade en WebM-video. YouTube tar den, men TikTok, Instagram, WhatsApp och iPhone vill ha MP4.", de: "Dieser Browser hat ein WebM-Video gespeichert. YouTube nimmt es, aber TikTok, Instagram, WhatsApp und iPhones wollen MP4.", pt: "Este navegador salvou um vídeo WebM. O YouTube aceita, mas TikTok, Instagram, WhatsApp e iPhone pedem MP4.", fr: "Ce navigateur a enregistré une vidéo WebM. YouTube l’accepte, mais TikTok, Instagram, WhatsApp et l’iPhone veulent du MP4." },
    "📱 Save as MP4 (for phones and social apps)": { es: "📱 Guardar como MP4 (para móviles y redes sociales)", ar: "📱 حفظ بصيغة MP4 (للهواتف وتطبيقات التواصل)", zh: "📱 保存为 MP4（适用于手机和社交应用）", sw: "📱 Hifadhi kama MP4 (kwa simu na mitandao ya kijamii)", sv: "📱 Spara som MP4 (för telefoner och sociala appar)", de: "📱 Als MP4 speichern (für Handys und soziale Apps)", pt: "📱 Salvar como MP4 (para celulares e redes sociais)", fr: "📱 Enregistrer en MP4 (pour téléphones et réseaux sociaux)" },
    "Downloading the converter (first time only)… 0%": { es: "Descargando el conversor (solo la primera vez)… 0%", ar: "جارٍ تنزيل المحوّل (أول مرة فقط)… 0%", zh: "正在下载转换器（仅首次）… 0%", sw: "Inapakua kigeuzi (mara ya kwanza tu)… 0%", sv: "Laddar ner omvandlaren (bara första gången)… 0%", de: "Konverter wird geladen (nur beim ersten Mal)… 0%", pt: "Baixando o conversor (só na primeira vez)… 0%", fr: "Téléchargement du convertisseur (la première fois seulement)… 0%" },
    "Making the MP4… 0%": { es: "Creando el MP4… 0%", ar: "جارٍ إنشاء MP4… 0%", zh: "正在生成 MP4… 0%", sw: "Inatengeneza MP4… 0%", sv: "Gör MP4-filen… 0%", de: "MP4 wird erstellt… 0%", pt: "Criando o MP4… 0%", fr: "Création du MP4… 0%" },
    "Starting the converter…": { es: "Iniciando el conversor…", ar: "جارٍ تشغيل المحوّل…", zh: "正在启动转换器…", sw: "Inaanzisha kigeuzi…", sv: "Startar omvandlaren…", de: "Konverter wird gestartet…", pt: "Iniciando o conversor…", fr: "Démarrage du convertisseur…" },
    "✓ MP4 saved to your downloads.": { es: "✓ MP4 guardado en tus descargas.", ar: "✓ تم حفظ MP4 في التنزيلات.", zh: "✓ MP4 已保存到下载文件夹。", sw: "✓ MP4 imehifadhiwa kwenye vipakuliwa vyako.", sv: "✓ MP4-filen är sparad i dina hämtade filer.", de: "✓ MP4 in deinen Downloads gespeichert.", pt: "✓ MP4 salvo nos seus downloads.", fr: "✓ MP4 enregistré dans vos téléchargements." },
    "The MP4 could not be made. The WebM still works on YouTube; or try Chrome or Edge.": { es: "No se pudo crear el MP4. El WebM sigue sirviendo para YouTube; o prueba Chrome o Edge.", ar: "تعذّر إنشاء MP4. ما زال WebM يعمل على يوتيوب؛ أو جرّب كروم أو إيدج.", zh: "无法生成 MP4。WebM 仍可用于 YouTube；或试试 Chrome 或 Edge。", sw: "MP4 haikuweza kutengenezwa. WebM bado inafanya kazi kwenye YouTube; au jaribu Chrome au Edge.", sv: "MP4-filen kunde inte göras. WebM fungerar fortfarande på YouTube; eller prova Chrome eller Edge.", de: "Das MP4 konnte nicht erstellt werden. Das WebM funktioniert weiter auf YouTube; oder probiere Chrome oder Edge.", pt: "Não foi possível criar o MP4. O WebM ainda funciona no YouTube; ou tente o Chrome ou o Edge.", fr: "Le MP4 n’a pas pu être créé. Le WebM fonctionne toujours sur YouTube ; ou essayez Chrome ou Edge." }
  };
  var phrasesAdded = false;
  function ext(blob) { return /mp4/.test((blob && blob.type) || '') ? '.mp4' : '.webm'; }
  function saveBlob(blob, filename) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function offer(host, blob, name, onDone) {
    if (!host) return;
    if (!phrasesAdded && window.I18N && I18N.phrases) { I18N.phrases(OFFER_PHRASES); phrasesAdded = true; }
    host.innerHTML = '';
    host.hidden = !blob;
    if (!blob) return;
    host.classList.add('miga-mp4-box');
    var note = document.createElement('p');
    note.className = 'hint miga-mp4-note';
    note.style.cssText = 'margin:.5rem 0;font-size:.9rem';
    host.appendChild(note);
    if (/mp4/.test(blob.type || '')) { note.textContent = 'MP4 video: ready for TikTok, Instagram, YouTube, WhatsApp and iPhone.'; return; }
    note.textContent = 'This browser saved a WebM video. YouTube takes it, but TikTok, Instagram, WhatsApp and iPhones want MP4.';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'secondary miga-mp4-btn';
    btn.textContent = '📱 Save as MP4 (for phones and social apps)';
    var st = document.createElement('p');
    st.className = 'hint miga-mp4-status'; st.setAttribute('role', 'status');
    st.style.cssText = 'margin:.4rem 0;font-size:.9rem';
    host.appendChild(btn); host.appendChild(st);
    btn.onclick = async function () {
      btn.disabled = true;
      try {
        var mp4 = await convert(blob, function (stage, f) {
          var pct = Math.round((f || 0) * 100);
          st.textContent = stage === 'download' ? 'Downloading the converter (first time only)… ' + pct + '%'
            : stage === 'convert' ? 'Making the MP4… ' + pct + '%' : 'Starting the converter…';
        });
        saveBlob(mp4, (name || 'video') + '.mp4');
        st.textContent = '✓ MP4 saved to your downloads.';
        btn.hidden = true;
        try { if (window.MigaUsage) MigaUsage.step('converted'); } catch (e) { /* ignore */ }
        if (onDone) onDone(mp4);
      } catch (err) {
        console.warn(err);
        st.textContent = 'The MP4 could not be made. The WebM still works on YouTube; or try Chrome or Edge.';
        btn.disabled = false;
      }
    };
  }

  window.MigaMp4 = { convert: convert, fromFrames: fromFrames, cancel: cancel, offer: offer, ext: ext, save: saveBlob };
})(window);
