/* 코스 지형 모형 (12/26 보스 '앱에 반영' — 3D 견본 '거망산 지형 모형'과 같은 규격)
   · 큰 3D 라이브러리 없이 브라우저 기본 WebGL만 씀. 전체 경로 창에서 '지형 모형'을 누를 때만 이 파일과 높이 조각을 받음
   · 받침 100×70mm(긴 쪽이 100), 바닥 5mm, 높이 1.5배, 코스 선 너비 1.7mm·땅 위 1mm. 땅 = 아이보리, 선 = 파랑
   · 땅 높이 = AWS Terrain Tiles(terrarium) — 앱의 고도 표시와 같은 자료. 원자료 간격이 약 30m라 작은 바위·골은 안 나옴
   · 코스 선은 늘 이 땅에 붙여 그림. 자료가 거친 산은 tools/model3d_audit.js 가 골라 실험실로 (index.html MODEL_LAB) */
(function(){
'use strict';
const LONG = 100, SHORT = 70, BASE = 5, EXAG = 1.5, NL = 140, NS = 98, LINE = 1.7, LIFT = 1;
const IVORY = [0.93, 0.89, 0.79], SIDE = [0.84, 0.79, 0.68], BLUE = [0.16, 0.42, 0.78], RED = [0.91, 0.34, 0.29], LIME = [0.72, 0.86, 0.2];
const tileC = new Map();
const mx = (lo, z) => (lo + 180) / 360 * 256 * 2 ** z, my = (la, z) => { const r = la * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 256 * 2 ** z; };

function tile(z, x, y){
  const k = z + '/' + x + '/' + y; if (tileC.has(k)) return tileC.get(k);
  const p = new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; res(h); } catch(e){ rej(e); } };
    im.onerror = () => rej(new Error('tile ' + k)); im.src = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + k + '.png'; });
  tileC.set(k, p); p.catch(() => tileC.delete(k)); if (tileC.size > 40) tileC.delete(tileC.keys().next().value);
  return p;
}

/* 코스 점 [[위도, 경도]…] → 모형이 담을 네모 (여백 30%, 최소 1.5km) */
function frame(pts){
  const la = pts.map(p => p[0]), lo = pts.map(p => p[1]), a = Math.min(...la), b = Math.max(...la), c = Math.min(...lo), d = Math.max(...lo);
  const cy = (a + b) / 2, cx = (c + d) / 2, ky = 110574, kx = 111320 * Math.cos(cy * Math.PI / 180), sx = (d - c) * kx * 1.3, sy = (b - a) * ky * 1.3, wide = sx >= sy;
  const long = Math.max(wide ? sx : sy, (wide ? sy : sx) * LONG / SHORT, 1500);
  return { cy, cx, kx, ky, mPer: long / LONG, W: wide ? LONG : SHORT, H: wide ? SHORT : LONG, nx: wide ? NL : NS, ny: wide ? NS : NL };
}

async function build(pts, o){
  o = o || {};
  const F = frame(pts), { W, H, nx, ny, mPer } = F, cell = W / nx * mPer;
  if (o.grid) return fromGrid(pts, F, o.grid);
  let z = 13; while (z > 8 && 156543 * Math.cos(F.cy * Math.PI / 180) / 2 ** (z - 1) <= cell) z--;
  const toLL = (x, y) => [F.cy + y * mPer / F.ky, F.cx + x * mPer / F.kx];
  const ps = [toLL(-W / 2, H / 2), toLL(W / 2, -H / 2)], X0 = Math.floor(mx(ps[0][1], z) - 1.5), X1 = Math.floor(mx(ps[1][1], z) + 1.5), Y0 = Math.floor(my(ps[0][0], z) - 1.5), Y1 = Math.floor(my(ps[1][0], z) + 1.5);
  const T = new Map(), jobs = [];
  for (let tx = X0 >> 8; tx <= X1 >> 8; tx++) for (let ty = Y0 >> 8; ty <= Y1 >> 8; ty++) jobs.push(tile(z, tx, ty).then(h => T.set(tx + '/' + ty, h)));
  await Promise.all(jobs);
  const at = (gx, gy) => T.get((gx >> 8) + '/' + (gy >> 8))[(gy & 255) * 256 + (gx & 255)];
  const elev = (la, lo) => { const X = mx(lo, z) - 0.5, Y = my(la, z) - 0.5, x = Math.floor(X), y = Math.floor(Y), u = X - x, v = Y - y;
    return (at(x, y) * (1 - u) + at(x + 1, y) * u) * (1 - v) + (at(x, y + 1) * (1 - u) + at(x + 1, y + 1) * u) * v; };
  const g = new Float32Array((nx + 1) * (ny + 1)); let lo = 1e9, hi = -1e9;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++){ const q = toLL(-W / 2 + W * i / nx, -H / 2 + H * j / ny), e = elev(q[0], q[1]); g[j * (nx + 1) + i] = e; if (e < lo) lo = e; if (e > hi) hi = e; }
  return finish(pts, F, g, lo, hi, elev, { z, tiles: jobs.length });
}
/* 미리 만들어 둔 높이 칸(data/m3, tools/model3d_glo.py): 0.1m 단위, 줄마다 앞 칸과의 차이 */
function fromGrid(pts, F, q){
  const { W, H, nx, ny, mPer } = F; if (q.nx !== nx || q.ny !== ny || Math.abs(q.c[0] - F.cy) > 1e-4 || Math.abs(q.c[1] - F.cx) > 1e-4 || Math.abs(q.c[2] / mPer - 1) > 0.002) throw new Error('grid');   // 노선이 바뀌었는데 높이 칸이 옛것이면 안 그림
  const g = new Float32Array((nx + 1) * (ny + 1)); let lo = 1e9, hi = -1e9;
  q.d.forEach((row, j) => { let v = 0; row.forEach((d, i) => { v += d; const e = v / 10; g[j * (nx + 1) + i] = e; if (e < lo) lo = e; if (e > hi) hi = e; }); });
  const elev = (la, ln) => { const u = Math.max(0, Math.min(nx - 1e-4, ((ln - F.cx) * F.kx / mPer + W / 2) / W * nx)), v = Math.max(0, Math.min(ny - 1e-4, ((la - F.cy) * F.ky / mPer + H / 2) / H * ny)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (nx + 1) + i;
    return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + nx + 1] * (1 - a) + g[k + nx + 2] * a) * b; };
  return finish(pts, F, g, lo, hi, elev, { z: 0, tiles: 0 });
}
function finish(pts, F, g, lo, hi, elev, x){
  const { W, H, nx, ny, mPer } = F;
  const zOf = e => BASE + (e - lo) / mPer * EXAG;
  const ground = (x, y) => { const u = Math.max(0, Math.min(nx - 1e-4, (x + W / 2) / W * nx)), v = Math.max(0, Math.min(ny - 1e-4, (y + H / 2) / H * ny)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (nx + 1) + i;
    return zOf((g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + nx + 1] * (1 - a) + g[k + nx + 2] * a) * b); };
  const xy = pts.map(p => [(p[1] - F.cx) * F.kx / mPer, (p[0] - F.cy) * F.ky / mPer]);
  return { F, W, H, nx, ny, g, lo, hi, zOf, ground, xy, elev, z: x.z, tiles: x.tiles, scale: Math.round(mPer * 1000), exag: EXAG, top: zOf(hi), label: '' };
}

/* ---- 면 만들기 ---- */
function mesh(M){
  const { W, H, nx, ny, g, zOf } = M, V = [], N = [], C = [], I = [];
  const add = (p, n, c) => { V.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(c[0], c[1], c[2]); return V.length / 3 - 1; };
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const at = (i, j) => g[Math.max(0, Math.min(ny, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))], X = i => -W / 2 + W * i / nx, Y = j => -H / 2 + H * j / ny, kx = W / nx, ky = H / ny;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++){
    const n = nrm([-(zOf(at(i + 1, j)) - zOf(at(i - 1, j))) / (2 * kx), -(zOf(at(i, j + 1)) - zOf(at(i, j - 1))) / (2 * ky), 1]);
    const h = zOf(at(i, j)), av = (zOf(at(i - 5, j)) + zOf(at(i + 5, j)) + zOf(at(i, j - 5)) + zOf(at(i, j + 5))) / 4, ao = Math.max(0.72, Math.min(1.1, 1 + (h - av) * 0.09));   // 골짜기는 조금 어둡게, 능선은 밝게
    add([X(i), Y(j), h], n, IVORY.map(c => c * ao));
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++){ const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  const wall = (cnt, f, n) => { let p = null; for (let k = 0; k <= cnt; k++){ const q = f(k), t = add(q, n, SIDE), b = add([q[0], q[1], 0], n, SIDE); if (p) I.push(p[0], p[1], b, p[0], b, t); p = [t, b]; } };
  wall(nx, i => [X(i), Y(0), zOf(at(i, 0))], [0, -1, 0]); wall(nx, i => [X(i), Y(ny), zOf(at(i, ny))], [0, 1, 0]);
  wall(ny, j => [X(0), Y(j), zOf(at(0, j))], [-1, 0, 0]); wall(ny, j => [X(nx), Y(j), zOf(at(nx, j))], [1, 0, 0]);
  { const b = [[-W / 2, -H / 2, 0], [W / 2, -H / 2, 0], [W / 2, H / 2, 0], [-W / 2, H / 2, 0]].map(p => add(p, [0, 0, -1], SIDE)); I.push(b[0], b[2], b[1], b[0], b[3], b[2]); }
  /* 코스 선: 0.6mm마다 다시 찍어 땅 위에 덮음 */
  const P = []; let left = 0;
  M.xy.forEach((q, i) => { if (!i){ P.push(q); return; } const a = M.xy[i - 1], d = Math.hypot(q[0] - a[0], q[1] - a[1]); let t = 0.6 - left; while (t <= d){ P.push([a[0] + (q[0] - a[0]) * t / d, a[1] + (q[1] - a[1]) * t / d]); t += 0.6; } left = d - (t - 0.6); });
  P.push(M.xy[M.xy.length - 1]);
  let prev = null; const hw = LINE / 2;
  P.forEach((q, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const L = [q[0] + s[0] * hw, q[1] + s[1] * hw], R = [q[0] - s[0] * hw, q[1] - s[1] * hw], gl = M.ground(L[0], L[1]), gr = M.ground(R[0], R[1]), top = Math.max(gl, gr, M.ground(q[0], q[1])) + LIFT;
    const r = [add([L[0], L[1], Math.min(gl, top) - 0.4], nrm([s[0], s[1], 0.1]), BLUE), add([q[0] + s[0] * hw * 0.7, q[1] + s[1] * hw * 0.7, top], nrm([s[0] * 0.6, s[1] * 0.6, 1]), BLUE),
      add([q[0] - s[0] * hw * 0.7, q[1] - s[1] * hw * 0.7, top], nrm([-s[0] * 0.6, -s[1] * 0.6, 1]), BLUE), add([R[0], R[1], Math.min(gr, top) - 0.4], nrm([-s[0], -s[1], 0.1]), BLUE)];
    if (prev) for (let k = 0; k < 3; k++) I.push(prev[k], r[k + 1], r[k], prev[k], prev[k + 1], r[k + 1]); prev = r; });
  const disc = (c, r, h, col) => { const z = M.ground(c[0], c[1]) + h, m = add([c[0], c[1], z], [0, 0, 1], col); let p = null;
    for (let k = 0; k <= 28; k++){ const a = k / 28 * 2 * Math.PI, n = [Math.cos(a), Math.sin(a), 0], x = c[0] + n[0] * r, y = c[1] + n[1] * r, t = add([x, y, z], [0, 0, 1], col), s = add([x, y, z], n, col), b = add([x, y, M.ground(x, y) - 0.5], n, col); if (p) I.push(m, p[0], t, p[1], p[2], b, p[1], b, s); p = [t, s, b]; } };
  const ball = (c, r, col) => { const z0 = M.ground(c[0], c[1]) + LIFT + r * 0.5, id = []; for (let a = 0; a <= 12; a++) for (let b = 0; b <= 20; b++){ const t = a / 12 * Math.PI, f = b / 20 * 2 * Math.PI, n = [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]; id.push(add([c[0] + n[0] * r, c[1] + n[1] * r, z0 + n[2] * r], n, col)); }
    for (let a = 0; a < 12; a++) for (let b = 0; b < 20; b++){ const k = a * 21 + b; I.push(id[k], id[k + 21], id[k + 22], id[k], id[k + 22], id[k + 1]); } };
  disc(M.xy[0], 2.4, 1.4, LIME); ball(M.xy[M.xy.length - 1], 2, RED);
  return { V: new Float32Array(V), N: new Float32Array(N), C: new Float32Array(C), I: new Uint16Array(I), n: V.length / 3 };
}

/* ---- 보기 ---- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++){ let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
function view(cv, M, o){
  o = o || {};
  const gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) throw new Error('webgl');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) || 'shader'); return x; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); return p; };
  const p1 = prog('attribute vec3 p,n,c;uniform mat4 m;varying vec3 vn,vc;void main(){vn=n;vc=c;gl_Position=m*vec4(p,1.);}',
    'precision mediump float;varying vec3 vn,vc;uniform vec3 l;void main(){vec3 n=normalize(vn);float d=max(dot(n,l),0.);float s=.5+.5*n.z;gl_FragColor=vec4(vc*(.40+.18*s+.54*d),1.);}');
  const p2 = prog('attribute vec3 p;attribute vec2 t;uniform mat4 m;varying vec2 vt;void main(){vt=t;gl_Position=m*vec4(p,1.);}', 'precision mediump float;varying vec2 vt;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,vt);}');
  const G = mesh(M), buf = (d, t) => { const b = gl.createBuffer(); gl.bindBuffer(t || gl.ARRAY_BUFFER, b); gl.bufferData(t || gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
  const bV = buf(G.V), bN = buf(G.N), bC = buf(G.C), bI = buf(G.I, gl.ELEMENT_ARRAY_BUFFER);
  /* 앞면 이름표 (견본처럼 바닥 앞쪽) */
  const tc = document.createElement('canvas'); tc.width = 1024; tc.height = 64; const t2 = tc.getContext('2d'); t2.fillStyle = '#2c2519'; t2.textBaseline = 'middle'; t2.textAlign = 'center';
  let fs = 54; do { t2.font = '800 ' + fs + 'px system-ui,sans-serif'; fs -= 2; } while (t2.measureText(M.label).width > 980 && fs > 14); t2.fillText(M.label, 512, 34);
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const lw = Math.min(M.W - 4, 78), lh = lw / 16, y0 = -M.H / 2 - 0.06, z0 = Math.max(0.1, (BASE - lh) / 2);
  const bL = buf(new Float32Array([-lw / 2, y0, z0, 0, 0, lw / 2, y0, z0, 1, 0, -lw / 2, y0, z0 + lh, 0, 1, lw / 2, y0, z0 + lh, 1, 1]));
  const S = { yaw: -0.35, pitch: 0.66, zoom: 1, spin: !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) && o.spin !== false, raf: 0, dead: false, last: 0 };
  function draw(){
    const w = cv.clientWidth || 328, h = cv.clientHeight || 280, dpr = Math.min(window.devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    const asp = w / h, f = 1 / Math.tan(0.26), R = Math.hypot(M.W, M.H) / 2, dist = Math.max(R * f / asp, (R * Math.sin(S.pitch) + M.top * 0.5 * Math.cos(S.pitch)) * f) * 1.06 / S.zoom + R * 0.3, near = Math.max(1, dist - R * 1.6), far = dist + R * 2;
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), tz = M.top * 0.4;
    /* 보는 틀: x 오른쪽, y 위, z 앞 */
    const V = new Float32Array([cy, sy * sp, -sy * cp, 0, -sy, cy * sp, -cy * cp, 0, 0, cp, sp, 0, 0, -tz * cp, -tz * sp - dist, 1]);
    const Pm = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]), m = mul(Pm, V);
    const at = (p, n, b, s, st, of) => { const l = gl.getAttribLocation(p, n); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, st || 0, of || 0); };
    /* 빛은 보는 사람 왼쪽 위에서 (모형을 돌려도 골짜기가 늘 보이게) */
    const lv = [-0.62, 0.62, 0.48], l = [cy * lv[0] + sy * sp * lv[1] - sy * cp * lv[2], -sy * lv[0] + cy * sp * lv[1] - cy * cp * lv[2], cp * lv[1] + sp * lv[2]];
    gl.useProgram(p1); gl.disable(gl.BLEND); gl.uniformMatrix4fv(gl.getUniformLocation(p1, 'm'), false, m); gl.uniform3fv(gl.getUniformLocation(p1, 'l'), l);
    at(p1, 'p', bV, 3); at(p1, 'n', bN, 3); at(p1, 'c', bC, 3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bI); gl.drawElements(gl.TRIANGLES, G.I.length, gl.UNSIGNED_SHORT, 0);
    if (M.label){ [0, 1, 2].forEach(i => gl.disableVertexAttribArray(i)); gl.useProgram(p2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(gl.getUniformLocation(p2, 'm'), false, m); at(p2, 'p', bL, 3, 20, 0); at(p2, 't', bL, 2, 20, 12); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); [0, 1, 2].forEach(i => gl.disableVertexAttribArray(i)); }
  }
  const tick = t => { S.raf = 0; if (S.dead) return; if (!cv.isConnected){ stop(); return; } if (S.spin){ if (t - S.last > 30){ S.yaw += Math.min(60, t - (S.last || t)) * 0.00025; S.last = t; draw(); } ask(); } else draw(); };
  const ask = () => { if (!S.raf && !S.dead) S.raf = requestAnimationFrame(tick); };
  const pt = new Map(); let pd = 0;
  const dn = e => { S.spin = false; pt.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch(x){} pd = 0; ask(); };
  const mv = e => { const a = pt.get(e.pointerId); if (!a) return; const b = [e.clientX, e.clientY];
    if (pt.size === 1){ S.yaw += (b[0] - a[0]) * 0.009; S.pitch = Math.max(0.12, Math.min(1.5, S.pitch + (b[1] - a[1]) * 0.007)); }
    pt.set(e.pointerId, b);
    if (pt.size === 2){ const [p, q] = [...pt.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pd) S.zoom = Math.max(0.8, Math.min(3, S.zoom * d / pd)); pd = d; } ask(); };
  const up = e => { pt.delete(e.pointerId); pd = 0; };
  const wh = e => { e.preventDefault(); S.spin = false; S.zoom = Math.max(0.8, Math.min(3, S.zoom * Math.exp(-e.deltaY * 0.0012))); ask(); };
  const ky = e => { const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!k) return; e.preventDefault(); S.spin = false; S.yaw += k[0]; S.pitch = Math.max(0.12, Math.min(1.5, S.pitch + k[1])); ask(); };
  cv.addEventListener('pointerdown', dn); cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wh, { passive: false }); cv.addEventListener('keydown', ky);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!S.dead){ S.dead = true; if (o.onLost) o.onLost(); } });
  function stop(){ if (S.dead) return; S.dead = true; if (S.raf) cancelAnimationFrame(S.raf); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  draw(); ask();
  return { stop, S, draw, tris: G.I.length / 3, verts: G.n };
}
window.Model3D = { build, view, EXAG };
})();
