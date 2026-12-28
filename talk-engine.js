/* talk-engine.js — the moving face, the voices and the sound tools of Talk Forge.
 *
 *   TalkFace.create()                      → painter; painter.paint(scene, view, poses) returns a canvas
 *   TalkFace.fromLandmarks(points)         → face shape from the 68 points of face-api.js
 *   TalkFace.fromTaps(eyeA, eyeB, mouth)   → face shape from three taps
 *   TalkVoice.speak(id, text, onStatus)    → { pcm, rate } made on this device with an open-source Piper voice
 *   TalkVoice.change(pcm, rate, speed, pitch), .even(pcm), .trim(pcm, rate), .mouth(pcm, rate)
 *
 * The photo is bent in a WebGL shader: the lower lip and jaw move down, the skin follows softly, and
 * the inside of the mouth shows in the gap. Nothing is pasted on top, so there are no edges to see.
 * All sizes are in pixels of the photo. */
(function (window) {
  'use strict';
  const MAX = 8;
  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAG = `precision highp float;
uniform sampler2D T;uniform vec2 S,O;uniform float K,HD;
uniform vec4 A[${MAX}],B[${MAX}],C[${MAX}],L[${MAX}],R[${MAX}],H[${MAX}];uniform vec3 G[${MAX}],M[${MAX}];
float lash=0.;
// The upper lid slides down over the eye: the skin above it is stretched.
vec2 lid(vec2 p,vec4 e,vec2 ax,vec2 ay,float b){
  vec2 q=vec2(dot(p-e.xy,ax),dot(p-e.xy,ay));float u=q.x/e.z;if(abs(u)>=1.||b<.01)return p;
  float c=sqrt(1.-u*u),top=-e.w*c,y0=-e.w*1.6,y1=mix(top,e.w*.85*c,b);
  if(q.y>y0&&q.y<y1){float k=(q.y-y0)/(y1-y0);q.y=y0+k*(top*1.12-y0);p=e.xy+q.x*ax+q.y*ay;}
  lash=max(lash,b*c*(1.-smoothstep(0.,e.w*.22,abs(q.y<y1&&q.y>y0?1e3:q.y-y1))));
  return p;}
void main(){
  vec2 p=O+K*vec2(gl_FragCoord.x,HD-gl_FragCoord.y);vec4 inner=vec4(0.);
  for(int i=0;i<${MAX};i++){
    if(C[i].w<.5)continue;
    vec2 ax=A[i].zw,ay=vec2(-ax.y,ax.x);
    vec2 d=p-G[i].xy;float far=length(vec2(dot(d,ax),dot(d,ay)*.78))/G[i].z;if(far>1.75)continue;
    float w=1.-smoothstep(.8,1.75,far);
    p-=w*(H[i].xy+H[i].z*vec2(-d.y,d.x));
    p=lid(p,L[i],ax,ay,C[i].z);p=lid(p,R[i],ax,ay,C[i].z);
    float hw=B[i].x,chin=B[i].z,jaw=B[i].w,open=C[i].x;
    vec2 q=vec2(dot(p-A[i].xy,ax),dot(p-A[i].xy,ay));
    if(abs(q.x)<jaw*1.4&&q.y>-hw*1.6&&q.y<chin*2.+hw){
      q.x*=1.+C[i].y*exp(-dot(q,q)/(hw*hw*1.3));
      float u=q.x/hw,c=max(0.,1.-u*u),s=B[i].y*c,y=q.y-s,was=y,g=pow(c,.6);
      float up=open*.16*g,lo=open*.84*g,jp=open*.84*(1.-smoothstep(.5,1.35,abs(q.x)/jaw));
      float mask=smoothstep(-K,K,y+up)*smoothstep(-K,K,lo-y)*smoothstep(0.,K*1.5,lo+up);
      if(y>0.){float ys=max(0.,y-lo);
        for(int j=0;j<5;j++)ys=max(0.,y-mix(lo,jp,smoothstep(0.,chin*.75,ys))*(1.-smoothstep(chin*.85,chin*1.9,ys)));
        y=ys;}
      else y=min(0.,y+up*(1.-smoothstep(0.,hw*.8,-y-up)));
      q.y=y+s;p=A[i].xy+q.x*ax+q.y*ay;
      if(mask>0.){
        float full=lo+up,yy=was+up,t=clamp(yy/max(full,.001),0.,1.);
        vec3 col=mix(vec3(.20,.05,.06),vec3(.10,.02,.03),smoothstep(0.,.5,t));
        float tongue=smoothstep(.55,.95,t+.25*c-.2)*smoothstep(hw*.1,hw*.4,full);
        col=mix(col,vec3(.60,.25,.26),tongue*.85);
        float th=min(hw*.26,full*.5)*(.55+.45*c);
        float teeth=M[i].z*(1.-smoothstep(th-K*1.5,th+K*.5,yy))*smoothstep(hw*.10,hw*.26,full)*smoothstep(.06,.4,c);
        vec3 tc=vec3(.90,.86,.80)*(.62+.38*c)*(.8+.2*smoothstep(0.,hw*.1,yy));
        col=mix(col,tc,teeth);
        col*=M[i].x;col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,M[i].y);
        inner=vec4(col,mask);}
    }
  }
  vec3 c=texture2D(T,clamp(p/S,vec2(.0005),vec2(.9995))).rgb*(1.-.5*min(lash,1.));
  gl_FragColor=vec4(mix(c,inner.rgb,inner.a),1.);}`;

  function create() {
    const cv = document.createElement('canvas');
    let gl = null, at = null, tex = new WeakMap(), drawn = '', last = null;
    function start() {
      gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
      if (!gl) return false;
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      at = {}; ['T', 'S', 'O', 'K', 'HD', 'A', 'B', 'C', 'L', 'R', 'H', 'G', 'M'].forEach(n => { at[n] = gl.getUniformLocation(pr, n); });
      tex = new WeakMap(); drawn = ''; return true;
    }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
    function bind(photo) {
      let t = tex.get(photo);
      if (t) return gl.bindTexture(gl.TEXTURE_2D, t);
      t = gl.createTexture(); tex.set(photo, t); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
    }
    return {
      get ok() { return !!gl || start(); },
      forget(photo) { const t = tex.get(photo); if (t && gl) gl.deleteTexture(t); tex.delete(photo); drawn = ''; },
      /* photo: canvas; view: { sx, sy (photo pixel at the top left), k (photo pixels per output pixel), w, h };
         faces: [{ face, open 0–1, round −1–1, blink 0–1, dx, dy, turn }] */
      paint(photo, view, faces) {
        if (!gl && !start()) return null;
        // No more pixels than the photo has: the page enlarges the result. This keeps slow computers fast.
        const q = Math.min(1, view.k * 1.25), W = Math.max(2, Math.round(view.w * q)), HH = Math.max(2, Math.round(view.h * q)), K = view.k * view.w / W;
        if (cv.width !== W || cv.height !== HH) { cv.width = W; cv.height = HH; drawn = ''; }
        gl.viewport(0, 0, W, HH); bind(photo);
        const f4 = () => new Float32Array(MAX * 4), A = f4(), B = f4(), C = f4(), L = f4(), R = f4(), H = f4(), G = new Float32Array(MAX * 3), M = new Float32Array(MAX * 3);
        faces.slice(0, MAX).forEach((s, i) => {
          const f = s.face, m = f.mouth, c = Math.cos(f.rot), n = Math.sin(f.rot), hd = head(f);
          A.set([m.x, m.y, c, n], i * 4); B.set([m.hw, m.curve, m.chin, m.jaw], i * 4);
          C.set([s.open * Math.min(m.hw * .85, m.chin * .75), s.round * .16, s.blink, 1], i * 4);
          L.set([f.eyes[0].x, f.eyes[0].y, f.eyes[0].hw, f.eyes[0].hh], i * 4); R.set([f.eyes[1].x, f.eyes[1].y, f.eyes[1].hw, f.eyes[1].hh], i * 4);
          H.set([s.dx * hd.r, s.dy * hd.r, s.turn, 0], i * 4); G.set([hd.x, hd.y, hd.r], i * 3);
          M.set([f.tone ? f.tone[0] : 1, f.tone ? f.tone[1] : 1, m.teeth === false ? 0 : 1], i * 3);
        });
        gl.uniform2f(at.S, photo.width, photo.height); gl.uniform2f(at.O, view.sx, view.sy); gl.uniform1f(at.K, K); gl.uniform1f(at.HD, HH);
        gl.uniform4fv(at.A, A); gl.uniform4fv(at.B, B); gl.uniform4fv(at.C, C); gl.uniform4fv(at.L, L); gl.uniform4fv(at.R, R); gl.uniform4fv(at.H, H); gl.uniform3fv(at.G, G); gl.uniform3fv(at.M, M);
        // The rest of the photo stands still, so after the first picture only the heads are drawn again.
        const key = [view.sx, view.sy, view.k, W, HH, ...faces.map(s => { const h = head(s.face); return [h.x, h.y, h.r, s.face.rot]; })].join(), again = key === drawn && last === photo;
        drawn = key; last = photo;
        if (!again) gl.drawArrays(gl.TRIANGLES, 0, 3);
        else {
          gl.enable(gl.SCISSOR_TEST);
          faces.slice(0, MAX).forEach(s => {
            const h = head(s.face), c = Math.abs(Math.cos(s.face.rot)), n = Math.abs(Math.sin(s.face.rot)), a = h.r * 1.76, b = a / .78, rx = (a * c + b * n) / K, ry = (a * n + b * c) / K, x = (h.x - view.sx) / K, y = HH - (h.y - view.sy) / K;
            const x0 = Math.max(0, Math.floor(x - rx)), y0 = Math.max(0, Math.floor(y - ry)), x1 = Math.min(W, Math.ceil(x + rx)), y1 = Math.min(HH, Math.ceil(y + ry));
            if (x1 > x0 && y1 > y0) { gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
          });
          gl.disable(gl.SCISSOR_TEST);
        }
        return cv;
      }
    };
  }

  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // The middle and half width of the head, from the eyes, mouth and jaw.
  function head(f) { const e = mid(f.eyes[0], f.eyes[1]), k = .35; return { x: e.x + (f.mouth.x - e.x) * k, y: e.y + (f.mouth.y - e.y) * k, r: f.mouth.jaw * 1.3 }; }

  function fromLandmarks(P) {
    const eye = i => { const p = P.slice(i, i + 6), x = p.reduce((n, q) => n + q.x, 0) / 6, y = p.reduce((n, q) => n + q.y, 0) / 6; return { x, y, hw: far(p[0], p[3]) / 2 * 1.12, hh: Math.max((far(p[1], p[5]) + far(p[2], p[4])) / 4 * 1.25, far(p[0], p[3]) * .12) }; };
    const eyes = [eye(36), eye(42)], rot = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x), c = Math.cos(rot), s = Math.sin(rot);
    const m = mid(P[60], P[64]), down = p => -(p.x - m.x) * s + (p.y - m.y) * c, hw = Math.max(far(P[48], P[54]) / 2 * .9, far(P[60], P[64]) / 2);
    // The gap opens above the lower lip, so teeth that already show stay where they are.
    return { rot, eyes, mouth: { x: m.x, y: m.y, hw, curve: down(P[66]), chin: Math.max(hw * .7, down(P[8]) - down(P[66])), jaw: Math.max(hw * 1.5, far(P[4], P[12]) / 2), teeth: down(P[66]) - down(P[62]) < hw * .14 } };
  }
  // Folds and shadows are sometimes taken for a face; their parts are not where a face has them.
  function likely(f) { const e = far(f.eyes[0], f.eyes[1]), d = far(mid(f.eyes[0], f.eyes[1]), f.mouth), m = f.mouth; return Math.abs(m.curve) < m.hw * .8 && d > e * .45 && d < e * 2.2 && m.hw > e * .16 && m.hw < e * .95 && m.jaw > e * .55; }
  function fromTaps(a, b, m) {
    if (a.x > b.x) { const t = a; a = b; b = t; }
    const e = Math.max(8, far(a, b)), rot = Math.atan2(b.y - a.y, b.x - a.x), eye = p => ({ x: p.x, y: p.y, hw: e * .24, hh: e * .11 });
    return { rot, eyes: [eye(a), eye(b)], mouth: { x: m.x, y: m.y, hw: e * .38, curve: 0, chin: Math.max(e * .4, far(mid(a, b), m) * .68), jaw: e * .92, teeth: true } };
  }
  // How bright and how colourful the photo is round the mouth, so the inside of the mouth fits old and black-and-white photos.
  function tone(photo, f) {
    const r = Math.max(4, Math.round(f.mouth.jaw)), c = document.createElement('canvas'); c.width = c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(photo, f.mouth.x - r, f.mouth.y - r, r * 2, r * 2, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data; let lum = 0, sat = 0;
    for (let i = 0; i < d.length; i += 4) { const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]); lum += a; sat += a ? (a - b) / a : 0; }
    const n = d.length / 4; return [Math.min(1.08, Math.max(.35, lum / n / 190)), Math.min(1, sat / n / .18)];
  }
  window.TalkFace = { create, likely, fromLandmarks, fromTaps, tone, head, MAX };

  // ================= voices =================
  const PIPER = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-tts-web.js';
  // A short list per language, so the page works before anything is downloaded. d: a deep voice, l: a light one.
  const LIST = {
    en: [['en_US-hfc_female-medium', 'Hazel', 'l'], ['en_US-hfc_male-medium', 'Henry', 'd'], ['en_US-amy-medium', 'Amy', 'l'], ['en_US-joe-medium', 'Joe', 'd'], ['en_GB-alba-medium', 'Alba (UK)', 'l'], ['en_GB-alan-medium', 'Alan (UK)', 'd']],
    es: [['es_ES-davefx-medium', 'Dave', 'd'], ['es_MX-ald-medium', 'Ald (México)', 'l'], ['es_ES-sharvard-medium', 'Sharvard', 'd']],
    ar: [['ar_JO-kareem-medium', 'Kareem', 'd']],
    zh: [['zh_CN-huayan-medium', 'Huayan', 'l']],
    sw: [['sw_CD-lanfrica-medium', 'Lanfrica', 'd']],
    sv: [['sv_SE-nst-medium', 'Nils', 'd']],
    de: [['de_DE-thorsten-medium', 'Thorsten', 'd'], ['de_DE-kerstin-low', 'Kerstin', 'l'], ['de_DE-ramona-low', 'Ramona', 'l']],
    pt: [['pt_BR-faber-medium', 'Faber (Brasil)', 'd'], ['pt_PT-tugão-medium', 'Tugão (Portugal)', 'l']],
    fr: [['fr_FR-siwis-medium', 'Siwis', 'l'], ['fr_FR-tom-medium', 'Tom', 'd'], ['fr_FR-upmc-medium', 'Jessica', 'l']]
  };
  let lib = null; const sessions = new Map();
  function load() { if (!lib) lib = import(PIPER).catch(e => { lib = null; throw e; }); return lib; }
  async function session(id, onStatus) {
    if (sessions.has(id)) { const s = sessions.get(id); sessions.delete(id); sessions.set(id, s); return s; }
    onStatus('load');
    const p = await load();
    if (!p.PATH_MAP[id]) throw new Error('This voice is not available any more. Pick another one.');
    // The library keeps one session and hands it back for every voice; clearing it gives each voice its own.
    p.TtsSession._instance = null;
    let s;
    try { s = await p.TtsSession.create({ voiceId: id, progress: x => { if (/\.onnx$/.test(x.url) && x.total) onStatus('download', x.loaded, x.total); } }); }
    finally { p.TtsSession._instance = null; }
    sessions.set(id, s);
    while (sessions.size > 3) sessions.delete(sessions.keys().next().value); // voices are big: keep the last three in memory
    return s;
  }
  // Piper returns 16-bit mono WAV; read its samples.
  async function pcmOf(blob) {
    const b = await blob.arrayBuffer(), v = new DataView(b); let o = 12, rate = 22050;
    while (o < v.byteLength - 8) {
      const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), len = v.getUint32(o + 4, true);
      if (id === 'fmt ') rate = v.getUint32(o + 12, true);
      if (id === 'data') { const n = Math.min(len, v.byteLength - o - 8) >> 1, pcm = new Float32Array(n); for (let i = 0; i < n; i++) pcm[i] = v.getInt16(o + 8 + i * 2, true) / 32768; return { pcm, rate }; }
      o += 8 + len + (len & 1);
    }
    throw new Error('The voice returned no sound.');
  }
  const speak = async (id, text, onStatus) => { const s = await session(id, onStatus || (() => {})); return pcmOf(await s.predict(text)); };
  // Every voice there is, for "More languages".
  async function all() { const p = await load(); return (await p.voices()).filter(v => p.PATH_MAP[v.key]); }

  // Makes speech longer or shorter without changing how high it is: short pieces are laid over each other where they match best.
  function stretch(x, k, rate) {
    if (Math.abs(k - 1) < .01) return x;
    const n = Math.round(rate * .04) & ~1, h = n / 2, seek = Math.round(rate * .009), out = new Float32Array(Math.ceil(x.length * k) + n), win = new Float32Array(n);
    for (let i = 0; i < n; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n);
    let prev = 0;
    for (let o = 0; o + n <= out.length; o += h) {
      const want = Math.round(o / k); let best = want;
      if (o) { let top = -Infinity; const follow = prev + h;
        for (let d = -seek; d <= seek; d += 3) { const a = want + d; if (a < 0 || a + h >= x.length) continue; let c = 0, e = 1e-6; for (let i = 0; i < h; i += 4) { const v = x[a + i]; c += v * (x[follow + i] || 0); e += v * v; } c /= Math.sqrt(e); if (c > top) { top = c; best = a; } } }
      if (best >= x.length) break;
      for (let i = 0; i < n; i++) out[o + i] += (x[best + i] || 0) * (o === 0 && i < h ? 1 : win[i]);
      prev = best;
    }
    return out.subarray(0, Math.round(x.length * k));
  }
  function change(pcm, rate, speed, pitch) {
    const y = stretch(pcm, pitch / speed, rate); if (Math.abs(pitch - 1) < .01) return y;
    const out = new Float32Array(Math.floor(y.length / pitch));
    for (let i = 0; i < out.length; i++) { const a = i * pitch, j = a | 0, f = a - j; out[i] = y[j] * (1 - f) + (y[j + 1] || 0) * f; }
    return out;
  }
  // The same loudness for every voice and recording.
  function even(pcm) {
    let peak = 0, sum = 0, n = 0; for (const v of pcm) { const a = Math.abs(v); if (a > peak) peak = a; if (a > .02) { sum += v * v; n++; } }
    if (peak < .002) return pcm; const g = Math.min(.95 / peak, n ? .16 / Math.sqrt(sum / n) : 1, 12);
    return pcm.map(v => v * g);
  }
  // Cuts the silence before and after a recording.
  function trim(pcm, rate) {
    const w = Math.round(rate * .02), lv = []; let top = 0;
    for (let i = 0; i + w <= pcm.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += pcm[i + j] * pcm[i + j]; s = Math.sqrt(s / w); lv.push(s); if (s > top) top = s; }
    if (top < .004) return pcm; const a = lv.findIndex(v => v > top * .06); let b = lv.length - 1; while (b > a && lv[b] <= top * .06) b--;
    return pcm.slice(Math.max(0, (a - 5) * w), Math.min(pcm.length, (b + 9) * w));
  }
  /* What the mouth does, 100 times a second: open (0–1) from the loudness; round (−1 wide … 1 round) from how
     hissing or dark the sound is, so "s" shows a nearly closed wide mouth and "oo" a small round one. */
  function mouth(pcm, rate) {
    const hop = rate / 100, n = Math.max(1, Math.ceil(pcm.length / hop)), win = Math.round(rate * .024), lv = new Float32Array(n), hiss = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, Math.round(i * hop - win / 2)), b = Math.min(pcm.length, a + win); let e = 0, d = 0; for (let j = a + 1; j < b; j++) { e += pcm[j] * pcm[j]; const q = pcm[j] - pcm[j - 1]; d += q * q; } lv[i] = Math.sqrt(e / Math.max(1, b - a)); hiss[i] = e > 1e-7 ? Math.sqrt(d / e) * rate / 22050 : 0; }
    const loud = Array.from(lv).sort((a, b) => a - b)[Math.floor(n * .93)] || 1, open = new Float32Array(n), round = new Float32Array(n), sum = new Float32Array(n + 1);
    let o = 0, r = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.min(1.1, lv[i] / Math.max(loud, .01)), s = Math.min(1, Math.max(0, (hiss[i] - .55) / .5)), want = Math.max(0, Math.pow(v, .8) - .1) * (1 - .75 * s);
      o += (want - o) * (want > o ? .42 : .26); const wr = v < .12 ? 0 : s > .3 ? -s * .8 : Math.max(-.5, Math.min(1, (.24 - hiss[i]) * 6)); r += (wr - r) * .18;
      open[i] = Math.min(1, o); round[i] = r; sum[i + 1] = sum[i] + (v > .12 ? 1 : .15);
    }
    return { open, round, sum };
  }
  window.TalkVoice = { LIST, load, all, speak, change, even, trim, mouth, stretch };
})(window);
