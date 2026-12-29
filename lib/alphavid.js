/* 응원 영상 재생기 (12/26) — 위쪽 절반 = 색, 아래쪽 절반 = 투명도와 옷 자리인 mp4 하나를 WebGL로 합쳐 투명하게 그리고 옷 색을 입힘.
   방구석 운동을 시작할 때만 받음. 쓰는 법은 맨 아래 AlphaVid */
function avGL(cv){   // 위 = 색, 아래 = 투명도 → 투명한 그림
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, pg = gl.createProgram();
  gl.attachShader(pg, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 u;void main(){u=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
  /* 옷은 영상에 색 없이 들어 있음 (12/29 보스 "옷도 츄리닝 위주로 다양하게 · 매번 랜덤으로") → 여기서 색을 입힘. 옷이 늘어도 영상은 한 벌.
     위 절반: 살·머리는 제 색, 옷은 밝기의 반(Y)과 자리(U + 어깨·바지 옆 / - 소매·종아리, V + 줄·지퍼·끝단 / - 가슴 띠)
     아래 절반: 투명도의 반(Y)과 옷 종류(U 겉옷, V 바지). S = 옷 색 아홉(AV_SUITS 순서) */
  gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 u;uniform sampler2D t,U,V;uniform float h,m;uniform vec3 S[9];' +
    'vec3 Q(float y,float a,float b){if(m<.5){vec3 c=texture2D(t,vec2(u.x,y)).rgb;float z=dot(c,vec3(.2126,.7152,.0722));return vec3(z,(c.b-z)/1.8556,(c.r-z)/1.5748);}' +   // m: 0 = RGB 그림, 1 = I420, 2 = NV12 (모두 BT.709)
    'vec2 k=vec2(u.x,clamp(y,a,b));vec4 q=texture2D(U,k);vec2 d=(m<1.5?vec2(q.r,texture2D(V,k).r):q.ra)-.502;return vec3((texture2D(t,vec2(u.x,y)).r-.0627)*1.1644,d*1.1384);}' +
    'float s(float x){return smoothstep(.25,.75,x);}' +
    'void main(){float y=clamp(u.y*.5,h,.5-h);vec4 w=texture2D(t,vec2(u.x,y+.5));if((m<.5?dot(w.rgb,vec3(.2126,.7152,.0722)):(w.r-.0627)*1.1644)<.015){gl_FragColor=vec4(0.);return;}vec3 c=Q(y,0.,.5-h*2.),b=Q(y+.5,.5+h*2.,1.);float a=clamp((min(b.x*2.,1.)-.03)/.94,0.,1.),gj=clamp(b.y*4.,0.,1.),gp=clamp(b.z*4.,0.,1.),g=clamp((gj+gp-.3)/.4,0.,1.),e=c.y*4.,f=c.z*4.;' +
    'vec3 p=mix(mix(mix(mix(S[0],S[1],s(e)),S[2],s(-e)),S[4],s(-f)),S[3],s(f)),q=mix(mix(mix(S[5],S[6],s(e)),S[8],s(-e)),S[7],s(f));' +
    'vec3 o=vec3(c.x+1.5748*c.z,c.x-.1873*c.y-.4681*c.z,c.x+1.8556*c.y);gl_FragColor=vec4(clamp(mix(o,2.*c.x*mix(q,p,gj/max(gj+gp,.01)),g),0.,a),a);}'));
  gl.linkProgram(pg); if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return null; gl.useProgram(pg);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pg, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pg, 'p'), 2, gl.FLOAT, false, 0, 0);
  const tx = [0, 1, 2].map(() => gl.createTexture()); ['t', 'U', 'V'].forEach((n, i) => { gl.uniform1i(gl.getUniformLocation(pg, n), i); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx[i]); });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); for (const i of [2, 1, 0]){ gl.activeTexture(gl.TEXTURE0 + i); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  const uh = gl.getUniformLocation(pg, 'h'); gl.clearColor(0, 0, 0, 0); gl.avSize = () => { gl.viewport(0, 0, cv.width, cv.height); gl.uniform1f(uh, .5 / cv.height); };
  const um = gl.getUniformLocation(pg, 'm'), us = gl.getUniformLocation(pg, 'S'); gl.avSuit = c => gl.uniform3fv(us, new Float32Array(c));
  gl.avYuv = (p, w, hh) => { const nv = p.nv, L = gl.LUMINANCE, put = (i, f, W, H, d) => { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, f, W, H, 0, f, gl.UNSIGNED_BYTE, d); };
    gl.uniform1f(um, nv ? 2 : 1); put(0, L, w, hh, p.d[0]); nv ? put(1, gl.LUMINANCE_ALPHA, w / 2, hh / 2, p.d[1]) : (put(1, L, w / 2, hh / 2, p.d[1]), put(2, L, w / 2, hh / 2, p.d[2])); gl.activeTexture(gl.TEXTURE0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  return gl;
}

/* 옷 12벌: 겉옷 바탕·어깨·소매·줄(지퍼·깃·끝단)·가슴 띠, 바지 바탕·옆·끝단·종아리. 한 벌 더하려면 한 줄 */
const AV_SUITS = [
  '2b4a9b 2b4a9b 2b4a9b f4f4f6 2b4a9b 2b4a9b f4f4f6 2b4a9b 2b4a9b' /* 1 남색 */,
  '3a3d45 3a3d45 3a3d45 c8f03c c8f03c 3a3d45 c8f03c 3a3d45 3a3d45' /* 2 검정 형광 */,
  'b9bcc2 b9bcc2 b9bcc2 6d727c b9bcc2 b9bcc2 b9bcc2 6d727c b9bcc2' /* 3 회색 */,
  'd8352f f5f1ea d8352f f5f1ea d8352f 3b4152 d8352f 3b4152 3b4152' /* 4 빨강 하양 */,
  '2f8a57 2f8a57 f2e6c6 f2e6c6 2f8a57 2f8a57 f2e6c6 2f8a57 2f8a57' /* 5 초록 크림 */,
  '7cc4ee 2f4a86 7cc4ee ffffff 7cc4ee 2f4a86 7cc4ee 2f4a86 2f4a86' /* 6 하늘 남색 */,
  '7a52b3 7a52b3 7a52b3 ff9ec4 ff9ec4 7a52b3 ff9ec4 7a52b3 7a52b3' /* 7 보라 분홍 */,
  'ffc62e ffc62e 3a3d45 3a3d45 ffc62e 3a3d45 ffc62e 3a3d45 3a3d45' /* 8 노랑 검정 */,
  'd9b98c 7a5236 d9b98c 7a5236 d9b98c 7a5236 d9b98c 7a5236 7a5236' /* 9 밤색 베이지 */,
  '1f9c9c 1f9c9c 1f9c9c ff8a3c ff8a3c 1f9c9c ff8a3c 1f9c9c 1f9c9c' /* 10 청록 주황 */,
  'ff8fb3 ff8fb3 ff8fb3 ffffff ff8fb3 ff8fb3 ffffff ffffff ff8fb3' /* 11 분홍 */,
  'f6f7fa f6f7fa 2f74d0 2f74d0 f6f7fa f6f7fa 2f74d0 f6f7fa f6f7fa' /* 12 하양 파랑 */ ].map(x => x.split(' ').flatMap(c => [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255)));
let avLast = +(() => { try { return localStorage.bgsj_suit || -1; } catch (e){ return -1; } })();
const avPick = () => { let k = Math.floor(Math.random() * (AV_SUITS.length - 1)); if (avLast < 0) k = Math.floor(Math.random() * AV_SUITS.length); else if (k >= avLast) k++; avLast = k; try { localStorage.bgsj_suit = k; } catch (e){} return k; };   // 나올 때마다 아무 옷이나, 바로 앞에 입은 것만 빼고

/* 1순위: 따로 도는 일꾼(Worker) — 풀기(WebCodecs)·그리기(OffscreenCanvas)를 모두 앱 본체 밖에서 → 본체가 바빠도 안 밀림 */
function avWorker(){
  let gl, h, chunks = [], cfg, dec, q = [], t0 = 0, next = 0, id = 0, n = 0, rt = 0, rn = 0, shown = 0, first = false, busy = 0, tail = Promise.resolve(), pool = [];
  const u32 = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
  function box(b, s, e, path){   // mp4 상자 찾기
    for (let o = s; o + 8 <= e;){ const z = u32(b, o) || e - o, t = String.fromCharCode(...b.subarray(o + 4, o + 8)); if (z < 8) return null; if (t === path[0]) return path.length === 1 ? [o + 8, o + z] : box(b, o + 8, o + z, path.slice(1)); o += z; } return null; }
  function demux(b){
    const st = box(b, 0, b.length, ['moov', 'trak', 'mdia', 'minf', 'stbl']), md = box(b, 0, b.length, ['moov', 'trak', 'mdia', 'mdhd']), g = k => (box(b, ...st, [k]) || [0])[0];
    const scale = u32(b, md[0] + (b[md[0]] ? 20 : 12)), sd = g('stsd') + 8, w = b[sd + 32] << 8 | b[sd + 33], hh = b[sd + 34] << 8 | b[sd + 35], av = box(b, sd + 86, sd + u32(b, sd), ['avcC']), desc = b.slice(av[0], av[1]);
    const runs = (k, f) => { const o = g(k); if (!o) return []; const r = []; for (let i = 0; i < u32(b, o + 4); i++) r.push(f(o + 8, i)); return r; }, flat = a => a.flatMap(([c, v]) => Array(c).fill(v));
    const zo = g('stsz'), one = u32(b, zo + 4), N = u32(b, zo + 8), size = Array.from({ length: N }, (_, i) => one || u32(b, zo + 12 + i * 4));
    const dur = flat(runs('stts', (o, i) => [u32(b, o + i * 8), u32(b, o + i * 8 + 4)])), off = flat(runs('ctts', (o, i) => [u32(b, o + i * 8), u32(b, o + i * 8 + 4) | 0])), key = new Set(runs('stss', (o, i) => u32(b, o + i * 4)));
    const co = runs('stco', (o, i) => u32(b, o + i * 4)), sc = runs('stsc', (o, i) => [u32(b, o + i * 12), u32(b, o + i * 12 + 4)]); if (!co.length) throw new Error('mp4 모양');
    let s = 0, d = 0, min = Infinity; const out = [];
    co.forEach((c, i) => { let per = 0; for (const [f, p] of sc) if (i + 1 >= f) per = p; for (let j = 0; j < per && s < N; j++, s++){ const ts = d + (off[s] || 0); min = Math.min(min, ts); out.push({ type: !key.size || key.has(s + 1) ? 'key' : 'delta', ts, data: b.subarray(c, c + size[s]) }); c += size[s]; d += dur[s]; } });
    out.forEach(x => { x.ts = Math.round((x.ts - min) / scale * 1e6); });
    return { chunks: out, cfg: { codec: 'avc1.' + [1, 2, 3].map(i => desc[i].toString(16).padStart(2, '0')).join(''), codedWidth: w, codedHeight: hh, description: desc, optimizeForLatency: false } };
  }
  async function plane(f){   // 풀린 칸을 보통 메모리로 → 그릴 때 본체를 기다리지 않음(크롬은 칸을 바로 그리면 본체를 거침)
    const nv = f.format === 'NV12', w = cfg.codedWidth, hh = cfg.codedHeight; if (!nv && f.format !== 'I420') return f;
    try { const a = w * hh, c = a / 4, b = pool.pop() || new Uint8Array(a * 1.5), layout = nv ? [{ offset: 0, stride: w }, { offset: a, stride: w }] : [{ offset: 0, stride: w }, { offset: a, stride: w / 2 }, { offset: a + c, stride: w / 2 }];
      await f.copyTo(b, { rect: { x: 0, y: 0, width: w, height: hh }, layout }); const ts = f.timestamp; f.close();
      return { timestamp: ts, nv, d: nv ? [b.subarray(0, a), b.subarray(a)] : [b.subarray(0, a), b.subarray(a, a + c), b.subarray(a + c)], close(){ pool.push(b); } }; } catch (e){ return f; } }
  const drop = () => { q.forEach(f => f.close()); q = []; };
  function feed(){ while (next < chunks.length && dec.decodeQueueSize + busy + q.length < 8){ const c = chunks[next++]; dec.decode(new EncodedVideoChunk({ type: c.type, timestamp: c.ts, data: c.data })); if (next === chunks.length) dec.flush().catch(() => {}); } }
  function tick(my){
    if (my !== id) return; const now = performance.now(); let f = null;
    while (q.length && q[0].timestamp / 1000 <= now - t0 + 4){ f && f.close(); f = q.shift(); shown++; }
    if (f){ if (f.d) gl.avYuv(f, cfg.codedWidth, cfg.codedHeight); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } f.close(); n++; if (!first){ first = true; postMessage({ ok: 'play', my }); } }
    if (first && now - rt > 300){ if (rt) postMessage({ ok: 'rate', my, r: (n - rn) * 1000 / (now - rt) }); rt = now; rn = n; }   // 0.3초마다: 1초에 몇 칸 그렸나 → 앱이 뒤 풍경을 가볍게
    if (shown >= chunks.length){ postMessage({ ok: 'end', my, n }); return; }
    feed(); requestAnimationFrame(() => tick(my));
  }
  onmessage = async e => { const m = e.data; try {
    if (m.cv){ gl = avGL(m.cv); if (!gl) throw new Error('그래픽 없음'); m.cv.addEventListener('webglcontextlost', () => postMessage({ err: '그래픽 빼앗김' })); return; }
    if (m.buf){ const r = demux(new Uint8Array(m.buf)); chunks = r.chunks; cfg = r.cfg; const soft = { ...cfg, hardwareAcceleration: 'prefer-software' }; if ((await VideoDecoder.isConfigSupported(soft).catch(() => ({}))).supported) cfg = soft; else if (!(await VideoDecoder.isConfigSupported(cfg)).supported) throw new Error('못 푸는 영상'); pool = []; gl.canvas.width = cfg.codedWidth; gl.canvas.height = cfg.codedHeight / 2; gl.avSize(); postMessage({ ok: 'load' }); return; }
    if (m.play){ id = m.play; gl.avSuit(m.suit); drop(); if (dec && dec.state !== 'closed') dec.close(); gl.clear(gl.COLOR_BUFFER_BIT); t0 = performance.now() + m.at; next = 0; shown = 0; n = 0; rt = 0; first = false; const my = id;
      dec = new VideoDecoder({ output: f => { if (my !== id) return f.close(); busy++; tail = tail.then(() => plane(f)).then(x => { busy--; my === id ? q.push(x) : x.close(); }); }, error: x => { my === id && postMessage({ err: String(x.message || x), my }); } }); dec.configure(cfg); feed(); tick(my); return; }
    if (m.stop){ id = -1; drop(); if (dec && dec.state !== 'closed') dec.close(); gl && gl.clear(gl.COLOR_BUFFER_BIT); }
  } catch (x){ postMessage({ err: String(x.message || x) }); } };
}
/* 2순위: 화면 본체에서 <video> + WebGL */
function avMain(cv){
  const vd = document.createElement('video'); if (!vd.canPlayType('video/mp4; codecs="avc1.4D401F"')) return null; const gl = avGL(cv); if (!gl) return null;
  vd.muted = vd.defaultMuted = vd.playsInline = true; vd.setAttribute('playsinline', ''); vd.setAttribute('muted', ''); vd.disableRemotePlayback = true; vd.preload = 'auto';
  vd.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';   // 아이폰은 화면에 붙어 있어야 칸이 나옴
  let url = '', live = 0, t = 0; const clear = () => gl.clear(gl.COLOR_BUFFER_BIT), next = f => vd.requestVideoFrameCallback ? vd.requestVideoFrameCallback(f) : requestAnimationFrame(f);
  const me = {
    load(buf){ live++; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob([buf], { type: 'video/mp4' })); if (!vd.parentNode) document.body.appendChild(vd);
      return new Promise((ok, no) => { const w = setTimeout(() => no(new Error('영상 늦음')), 5000); vd.onloadeddata = () => { clearTimeout(w); cv.width = vd.videoWidth; cv.height = vd.videoHeight / 2; gl.avSize(); ok(); }; vd.onerror = () => { clearTimeout(w); no(new Error('영상 오류')); }; vd.src = url; vd.load(); }); },
    play(at, fail, suit){ gl.avSuit(suit); const id = ++live, t0 = performance.now() + at; let n = 0; clear(); vd.currentTime = Math.max(0, -at / 1000); vd.playbackRate = 1; vd.onerror = () => id === live && fail();
      cv.addEventListener('webglcontextlost', () => id === live && fail(), { once: true });
      let rt = 0, rn = 0; const step = () => { if (id !== live) return; const nw = performance.now(); if (n && nw - rt > 300){ if (rt) avRate((n - rn) * 1000 / (nw - rt)); rt = nw; rn = n; } try { if (vd.readyState > 1){ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, vd); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); n++; } } catch (e){ return fail(); }
        const late = (performance.now() - t0) / 1000 - vd.currentTime; vd.playbackRate = late > 1 ? 1.35 : late > .1 ? 1.15 : 1; if (!vd.ended) next(step); };   // 말풍선보다 늦으면 조금 빨리 돌려 따라잡음
      t = setTimeout(() => { if (id !== live) return; next(step); vd.play().catch(() => id === live && fail()); setTimeout(() => id === live && !n && fail(), 1500); }, Math.max(0, at)); },
    stop(){ live++; clearTimeout(t); vd.pause(); clear(); },
    free(){ me.stop(); vd.onerror = null; vd.removeAttribute('src'); vd.load(); vd.remove(); if (url) URL.revokeObjectURL(url); url = ''; }
  };
  return me;
}

function avWork(cv){
  if (!(self.VideoDecoder && self.OffscreenCanvas && cv.transferControlToOffscreen)) return null;
  const src = URL.createObjectURL(new Blob([avGL.toString() + ';(' + avWorker.toString() + ')()'], { type: 'text/javascript' })), w = new Worker(src), off = cv.transferControlToOffscreen(); w.postMessage({ cv: off }, [off]);
  let wait = null, bad = null, id = 0, t = 0, dead = ''; const err = x => { dead = dead || x; if (wait) wait(x); else if (bad){ const f = bad; bad = null; f(); } };
  w.onerror = () => err('일꾼 오류');
  w.onmessage = e => { const m = e.data; if (m.my && m.my !== id) return; if (m.err) return err(m.err); if (m.ok === 'load') wait && wait(); else if (m.ok === 'play') clearTimeout(t); else if (m.ok === 'rate') avRate(m.r); else if (m.ok === 'end') bad = null; };
  return {
    load: buf => new Promise((ok, no) => { if (dead) return no(new Error(dead)); const k = setTimeout(() => wait('늦음'), 5000); wait = x => { clearTimeout(k); wait = null; x ? no(new Error(x)) : ok(); }; w.postMessage({ buf }); }),
    play(at, fail, suit){ if (dead) return fail(); bad = fail; w.postMessage({ play: ++id, at, suit }); clearTimeout(t); t = setTimeout(() => err('첫 칸 늦음'), Math.max(0, at) + 1500); },
    stop(){ bad = null; id++; clearTimeout(t); w.postMessage({ stop: 1 }); }, free(){ clearTimeout(t); wait = bad = null; w.terminate(); URL.revokeObjectURL(src); } };
}
let avRate = () => {};   // 재생 중 0.3초마다 '1초에 그린 칸 수'를 알려 줌 (v.onrate 로 받음)
/* const v = AlphaVid(칸) → await v.load(영상 통째 ArrayBuffer) → true면 v.play(몇 ms 뒤 첫 칸 · 음수면 그만큼 지난 자리부터, 안 되면 부를 것) · v.stop()
   일꾼 → 보통 영상 순으로 써 보고, 둘 다 안 되는 폰이면 load가 false(v.dead) → 부르는 쪽이 멈춘 그림을 씀. 그림판은 하나만 만들어 계속 씀 */
function AlphaVid(el){
  const kinds = [avWork, avMain]; let p = null, tail = Promise.resolve();
  const drop = () => { kinds.shift(); const x = p; p = null; if (x) try { x.free(); } catch (e){} el.querySelectorAll('canvas').forEach(c => c.remove()); };
  const me = { get dead(){ return !kinds.length; }, get how(){ return p ? kinds[0].name : ''; }, set onrate(f){ avRate = f; },
    load: buf => tail = tail.then(async () => { while (kinds.length){ try { if (!p){ const cv = document.createElement('canvas'); p = kinds[0](cv); if (!p) throw new Error('없음'); el.append(cv); } await p.load(buf); return true; } catch (e){ drop(); } } return false; }),
    play(at, fail){ if (!p) return fail(); const k = me.suit = avPick(); p.play(at, () => { drop(); fail(); }, AV_SUITS[k]); },   // 도중에 안 되면 다음 응원은 다음 방식으로
    stop(){ p && p.stop(); } };
  return me;
}
