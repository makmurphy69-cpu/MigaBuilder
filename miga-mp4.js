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
 * It runs FFmpeg compiled to WebAssembly on the visitor's device (the same
 * engine as Media Convert, about 31 MB, downloaded once on first use).
 * Nothing is uploaded.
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

  /**
   * convert(blob, onProgress) → Promise<Blob> (video/mp4).
   * onProgress(stage, fraction): stage is 'download' (the converter, first
   * time only), 'start', or 'convert'; fraction is 0–1 or null.
   */
  async function convert(blob, onProgress) {
    var report = function (stage, f) { try { if (onProgress) onProgress(stage, f); } catch (e) { /* ignore */ } };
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
  function cancel() {
    if (ffmpeg) { try { ffmpeg.terminate(); } catch (e) { /* ignore */ } ffmpeg = null; }
  }

  window.MigaMp4 = { convert: convert, cancel: cancel };
})(window);
