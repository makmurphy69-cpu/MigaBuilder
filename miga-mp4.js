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

  window.MigaMp4 = { convert: convert, fromFrames: fromFrames, cancel: cancel };
})(window);
