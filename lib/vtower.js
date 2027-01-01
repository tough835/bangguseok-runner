/* 빌딩 오르기 3D (12/28 새로 만듦): 외벽을 감아 오르는 계단을 1인칭으로 오름. 화면은 오른 만큼만 돌고 스스로 돌지 않음
   · 쓰는 법: const T = await Tower.load(canvas, 'data/vt/lotte/', 진행); T.size(w,h,dpr); T.set(오른 높이 m); T.draw(초)
   · 자료: tower.json(몸통·계단 길) city.json·city.bin(둘레 도시) g1·g2·g3.webp(땅 1.6km·5km·20km) · ../walls.webp ../step.webp ../fc_*.webp
   · 좌표: x 동쪽, y 위, z 남쪽(m). 가운데 = 빌딩 자리, 땅 = 0 */
(() => {
const T = window.THREE, RISE = .17, TREAD = .28, EYE = 1.62;
const SUN = [-.50, .71, .50];   // 남서쪽 45도
const GL = `
uniform vec3 uCam; uniform float uHaze;
const vec3 SUN = vec3(-.50,.71,.50);
vec3 skyc(vec3 d){ float y=max(d.y,0.); vec3 c=mix(vec3(.80,.87,.93),vec3(.47,.66,.88),smoothstep(0.,.28,y)); c=mix(c,vec3(.26,.46,.76),smoothstep(.22,.95,y)); float s=max(dot(d,SUN),0.); return c+vec3(1.,.9,.7)*(pow(s,6.)*.10+pow(s,60.)*.22); }
vec3 fogc(vec3 c, vec3 p){ vec3 v=p-uCam; float d=length(v), hh=max(0.,min(p.y,uCam.y)), f=1.-exp(-pow(d*uHaze,1.12)*exp(-hh/2600.)); vec3 q=normalize(v); vec3 k=mix(vec3(.62,.73,.85),vec3(.79,.86,.92),smoothstep(.15,.9,f)); k+=vec3(.10,.07,.02)*pow(max(dot(q,normalize(vec3(SUN.x,0.,SUN.z))),0.),4.); return mix(c,k,min(f,.96)); }
vec3 refl(vec3 r){ vec3 s=skyc(normalize(vec3(r.x,max(r.y,.0),r.z))); vec3 g=mix(vec3(.44,.48,.48),vec3(.70,.77,.82),smoothstep(-.5,.02,r.y)); return mix(g,s,smoothstep(-.03,.05,r.y)); }
`;
const mat = (v, f, U, o) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: v, fragmentShader: 'precision highp float; precision highp sampler2DArray; out vec4 oC;\n' + GL + f, uniforms: U, ...o });
const V0 = `out vec3 vP; `;
const load = (u, prog) => fetch(u).then(r => { if (!r.ok) throw Error(u); return r; });
const img = u => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(Error(u)); i.src = u; });
const tex = (i, o = {}) => { const t = new T.Texture(i); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.colorSpace = T.NoColorSpace; Object.assign(t, o); t.needsUpdate = true; return t; };
/* 세로로 이어 붙인 그림 → 겹친 그림(칸마다 되풀이해도 이웃 칸이 안 섞임) */
const stack = (i, n) => { const s = i.width, c = document.createElement('canvas'); c.width = s; c.height = s * n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const src = g.getImageData(0, 0, s, s * n).data, d = new Uint8Array(src.length), row = s * 4;
  for (let k = 0; k < n; k++) for (let y = 0; y < s; y++) d.set(src.subarray((k * s + s - 1 - y) * row, (k * s + s - y) * row), (k * s + y) * row);
  const t = new T.DataArrayTexture(d, s, s, n); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
const G = (o, ix) => { const g = new T.BufferGeometry(); for (const k in o) { const [a, n, norm] = o[k]; g.setAttribute(k, new T.BufferAttribute(a, n, !!norm)); } if (ix) g.setIndex(new T.BufferAttribute(ix, 1)); return g; };

class Tower {
  static async load(cv, base, prog = () => {}, opt = {}) {
    const up = base + '../', q = opt.q || ''; let n = 0; const N = 9, tick = x => { prog(++n / N); return x; }, j = u => load(u + q).then(r => r.json()).then(tick);
    const [D, C, bin, g1, g2, g3, wm, walls, step] = await Promise.all([j(base + 'tower.json'), j(base + 'city.json'), load(base + 'city.bin' + q).then(r => r.arrayBuffer()).then(tick), ...['g1', 'g2', 'g3', 'wm'].map(k => img(base + k + '.webp' + q).then(tick)), img(up + 'walls.webp' + q).then(tick), img(up + 'step.webp' + q).then(tick)]);
    const fc = {}; await Promise.all([...new Set(D.body.map(b => b.tex))].map(async k => { fc[k] = await img(up + 'fc_' + k + '.webp' + q); }));
    return new Tower(cv, D, C, bin, { g1, g2, g3, wm, walls, step, fc }, opt);
  }
  constructor(cv, D, C, bin, I, opt) {
    this.D = D; this.sd = D.path && D.path.dir || 1; this.C = C; this.Q = 0; this.fly = 0; this.opt = opt; if (opt.names === false) D.sights = []; const R = this.R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep }); R.outputColorSpace = T.LinearSRGBColorSpace; R.autoClear = true;
    if (!R.capabilities.isWebGL2) throw Error('webgl2');
    this.S = new T.Scene(); this.cam = new T.PerspectiveCamera(70, 1, .2, 60000); this.U = { uCam: { value: new T.Vector3() }, uHaze: { value: 1 / 11000 }, uT: { value: 0 } };
    this.an = Math.min(8, R.capabilities.getMaxAnisotropy()); this.h = 0; this.look = 0; this.tilt = 0; this.fv = 0; this.kill = []; this.out = 0; this.intro = null;
    this.route(); this.sky(); this.land(I); this.city(bin, I); this.trees(); this.tower(I); this.stairs(I); this.signs(); this.names(); this.small(); this.set(0);
  }
  add(g, m, o = {}) { const x = new T.Mesh(g, m); x.frustumCulled = !!o.cull; x.renderOrder = o.ro || 0; x.matrixAutoUpdate = false; this.S.add(x); this.kill.push(g, m); return x; }
  sky() {
    const g = new T.SphereGeometry(50000, 24, 16);
    this.skyM = this.add(g, mat(V0 + 'void main(){ vP=position; vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=q.xyww; }', `in vec3 vP; uniform float uT;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(vP); vec3 c=skyc(d); if(d.y>.015){ vec2 p=d.xz/(d.y+.12)*1.5+vec2(uT*.0012,0.); float n=ns(p*1.1)*.5+ns(p*2.3+7.)*.27+ns(p*5.1+3.)*.15+ns(p*11.)*.08; float a=smoothstep(.52,.80,n)*smoothstep(.015,.16,d.y)*.75; c=mix(c,vec3(.97,.98,1.)-.10*smoothstep(.62,.9,n),a); } else { c=mix(c,vec3(.79,.86,.92),1.); } oC=vec4(c,1.); }`, this.U, { side: T.BackSide, depthWrite: false }), { ro: -10 });
  }
  land(I) {
    const C = this.C, rr = C.rr, n = C.na, P = [], X = [];
    { const R0 = Math.max(...this.P.slice(0, 160).map(p => Math.hypot(p.x, p.z))) + 8; rr.forEach((r, i) => { const t = Math.max(0, Math.min(1, (r - R0) / 70)), k = t * t * (3 - 2 * t); C.H[i] = C.H[i].map(h => h > 0 ? h * k : h); }); }   // 계단 발치는 평평하게(비탈에 묻히지 않게)
 this.gr = (x, z) => { const r = Math.hypot(x, z); let i = 1; while (i < rr.length - 1 && r > rr[i]) i++; const a = ((Math.atan2(x, -z) / 6.283185 + 1) % 1) * n, k = Math.floor(a) % n, f = a - Math.floor(a), t = Math.min(1, (r - rr[i - 1]) / (rr[i] - rr[i - 1])), v = q => C.H[q][k] * (1 - f) + C.H[q][(k + 1) % n] * f; return v(i - 1) * (1 - t) + v(i) * t; };
    rr.forEach((r, i) => { for (let a = 0; a < n; a++) { const t = a / n * 6.283185; P.push(Math.sin(t) * r, C.H[i][a] - r * r / 14e6, -Math.cos(t) * r); } });
    for (let i = 0; i < rr.length - 1; i++) for (let a = 0; a < n; a++) { const b = (a + 1) % n, p = i * n + a, q = i * n + b, u = p + n, v = q + n; X.push(p, q, u, q, v, u); }
    const w = { wrapS: T.ClampToEdgeWrapping, wrapT: T.ClampToEdgeWrapping, anisotropy: this.an }, U = { ...this.U, g1: { value: tex(I.g1, w) }, g2: { value: tex(I.g2, w) }, g3: { value: tex(I.g3, w) }, wm: { value: tex(I.wm) }, rR: { value: new T.Vector3(...C.R) } };
    const g = G({ position: [new Float32Array(P), 3] }, new Uint32Array(X)); g.computeVertexNormals(); this.kill.push(U.g1.value, U.g2.value, U.g3.value, U.wm.value);
    this.add(g, mat(V0 + 'out vec3 vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', `in vec3 vP; in vec3 vN; uniform sampler2D g1,g2,g3,wm; uniform vec3 rR; float gq(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float gh(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gq(i),gq(i+vec2(1,0)),f.x),mix(gq(i+vec2(0,1)),gq(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vec2(vP.x,-vP.z); float r=max(abs(p.x),abs(p.y)); vec2 u1=p/rR.x*.5+.5,u2=p/rR.y*.5+.5; vec3 c=texture(g3,p/rR.z*.5+.5).rgb; float k2=1.-smoothstep(rR.y*.82,rR.y*.97,r), k1=1.-smoothstep(rR.x*.86,rR.x*.98,r); c=mix(c,texture(g2,u2).rgb,k2); c=mix(c,texture(g1,u1).rgb,k1);
        float w=mix(max(texture(wm,u2).g*k2,texture(wm,p/rR.z*.5+.5).b*(1.-k2)),texture(wm,u1).r,k1); vec3 n=normalize(vN); float l=.80+.36*dot(n,SUN)/.71*.72; c*=mix(l,1.,k1*.6); float nd=length(vP-uCam); if(nd<140.&&w<.5){ vec2 q=p/.9, a=abs(fract(q)-.5); float e=fwidth(q.x)+fwidth(q.y), ln=(1.-smoothstep(.0,.03+e,.5-max(a.x,a.y))), hs=fract(sin(dot(floor(q),vec2(12.9,78.2)))*43758.5), gn=smoothstep(.01,.05,c.g-max(c.r,c.b)); c*=1.+((hs-.5)*.10-ln*.12)*(1.-gn)*(1.-smoothstep(30.,140.,nd))*(1.-smoothstep(.3,1.2,e)); } if(nd<420.){ float gn=smoothstep(.01,.05,c.g-max(c.r,c.b)); float a=gh(p*.35)*.5+gh(p*1.1)*.3+gh(p*3.7)*.2*(1.-smoothstep(30.,90.,nd))-.45; c*=1.+a*gn*.75*(1.-smoothstep(160.,420.,nd)); } vec3 v=normalize(vP-uCam);
        if(w>.02){ vec3 rv=reflect(v,vec3(0,1,0)); float fr=.05+.75*pow(1.-max(-v.y,0.),4.); c=mix(c,mix(c*1.05,skyc(rv),fr),smoothstep(.3,.8,w)); }
        oC=vec4(fogc(c,vP),1.); }`, U));
  }
  /* 계단 길을 막는 옆 건물은 세우지 않음 */
  hits(q, y0, y1) { const ins = (x, y) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [a, b] = q[i], [d, e] = q[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
    for (let i = 0; i < this.P.length; i += 3) { const p = this.P[i]; if (p.y > y1 + .5) break; if (p.y + 2.2 < y0) continue; for (const s of [-1.1 * this.sd, 0, 1.6 * this.sd]) if (ins(p.x - p.tz * s, -(p.z + p.tx * s))) return true; } return false; }
  city(bin, I) {
    const V = new DataView(bin), n = V.getUint32(0, true), NS = 16, sec = Array.from({ length: NS * 3 }, () => ({ p: [], n: [], u: [], c: [], l: [], x: [] })); let o = 4;
    const TW = [[24, 11.4, 4], [12, 9, 4], [12, 14.8, 8], [12, 14.8, 8], [12, 10, 4], [9.6, 13.2, 4], [12, 14, 4], [9.6, 14, 4], [6, 6, 1]], FL = [4, 3, 4, 4, 3, 4, 4, 4, 1];
    for (let b = 0; b < n; b++) {
      const m = V.getUint8(o), ty = V.getUint8(o + 1), t = ty & 15, h = V.getUint16(o + 2, true) / 10, y0 = V.getInt16(o + 4, true) / 10, rc = [V.getUint8(o + 6), V.getUint8(o + 7), V.getUint8(o + 8)], wc = [V.getUint8(o + 9), V.getUint8(o + 10), V.getUint8(o + 11)]; o += 12; const q = []; let cx = 0, cy = 0;
      for (let i = 0; i < m; i++, o += 4) { const x = V.getInt16(o, true) / 4, y = V.getInt16(o + 2, true) / 4; q.push([x, y]); cx += x / m; cy += y / m; }
      if (Math.hypot(cx, cy) < 260 && this.hits(q, y0, this.gr(cx, -cy) + h)) continue;
      const s = sec[Math.floor(((Math.atan2(cy, cx) / 6.283185 + 1) % 1) * NS) % NS + (Math.hypot(cx, cy) < 480 ? 0 : Math.hypot(cx, cy) < 1250 ? NS : NS * 2)], y1 = y0 + (y0 > 3 && h < y0 ? h : h) - 0, top = h + (y0 < 0 || y0 < 200 ? 0 : 0);
      const yt = this.gr(cx, -cy) + h, H = yt - y0, [tw, th, bay] = TW[t], vf = Math.max(1, Math.round(H / th * FL[t])) / FL[t];
      const vert = (x, y, z, nx, ny, nz, u, v, c, l) => { s.p.push(x, y, z); s.n.push(nx * 127, ny * 127, nz * 127, 0); s.u.push(u, v); s.c.push(...c, 255); s.l.push(l); return s.p.length / 3 - 1; };
      const wall = (Q, a, b2, V2, l, c) => { for (let i = 0; i < Q.length; i++) { const [xa, ya] = Q[i], [xb, yb] = Q[(i + 1) % Q.length], L = Math.hypot(xb - xa, yb - ya); if (L < .3) continue; const nx = (yb - ya) / L, nz = (xb - xa) / L, uu = Math.max(1, Math.round(L / tw * bay)) / bay, k = L < tw / bay * .55 ? 0 : uu; const e = vert(xa, a, -ya, nx, 0, nz, 0, 0, c, l); vert(xb, a, -yb, nx, 0, nz, k, 0, c, l); vert(xb, b2, -yb, nx, 0, nz, k, V2, c, l); vert(xa, b2, -ya, nx, 0, nz, 0, V2, c, l); s.x.push(e, e + 1, e + 2, e, e + 2, e + 3); } };
      const roof = (Q, y, c) => { const v2 = Q.map(a => new T.Vector2(a[0], a[1])), f = T.ShapeUtils.triangulateShape(v2, []), e = s.p.length / 3; Q.forEach(a => vert(a[0], y, -a[1], 0, 1, 0, a[0] * .1, a[1] * .1, c, 9)); f.forEach(a => s.x.push(e + a[0], e + a[1], e + a[2])); };
      wall(q, y0, yt, vf, t === 8 ? 10 : t, wc); roof(q, yt, rc);
      if (ty & 16) { let bi = 0, bl = 0; q.forEach((a, i) => { const b2 = q[(i + 1) % m], L = Math.hypot(b2[0] - a[0], b2[1] - a[1]); if (L > bl) { bl = L; bi = i; } }); const a = q[bi], b2 = q[(bi + 1) % m], ux = (b2[0] - a[0]) / bl, uy = (b2[1] - a[1]) / bl, r1 = Math.min(9, bl * .16), r2 = r1 * .6, Q = [[-r1, -r2], [r1, -r2], [r1, r2], [-r1, r2]].map(([i, k]) => [cx + ux * i - uy * k, cy + uy * i + ux * k]); wall(Q, yt, yt + 4.5, .1, 8, wc); roof(Q, yt + 4.5, rc.map(v => v * .92)); }
    }
    const wt = stack(I.walls, 8); wt.anisotropy = Math.min(4, this.an); const M = mat(V0 + 'in vec4 color; in float lay; in vec4 nor; out vec3 vC; out vec2 vU; flat out float vL; out vec3 vN; out float vH; void main(){ vP=position; vC=color.rgb; vU=uv; vL=lay; vN=nor.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', `in vec3 vP; in vec3 vC; in vec2 vU; flat in float vL; in vec3 vN; uniform sampler2DArray wt;
      void main(){ vec3 n=normalize(vN), c=vC; float d=max(dot(n,SUN),0.); vec3 v=normalize(vP-uCam); vec3 lit=vec3(.60,.65,.74)+vec3(.72,.65,.52)*d;
        if(vL<7.5){ vec3 t=texture(wt,vec3(vU,vL)).rgb; float g=1.-smoothstep(.45,.85,min(t.r,min(t.g,t.b))); c*=t; c*=lit; vec3 r=reflect(v,n); float fr=(vL>2.5&&vL<3.5)?.55:g*.32; c=mix(c,refl(r)*.92,fr*(.35+.65*pow(1.-abs(dot(v,n)),2.))); }
        else if(vL<8.5) c*=lit;
        else if(vL>9.5){ // 흰 대리석 벽: 회색 가로줄, 층마다 막힌 아치, 가운데 좁은 창 (피사 대성당 광장)
          vec2 q=vec2(fract(vU.x*2.)-.5,fract(vU.y)), a=vec2(abs(q.x),q.y), e=fwidth(vU)*vec2(2.,1.)+.004; float r=length(vec2(a.x,max(0.,(a.y-.58)*2.)));
          float ar=(1.-smoothstep(.34-e.x,.34+e.x,r))*smoothstep(.10-e.y,.10+e.y,a.y), rim=(1.-smoothstep(.02,.02+e.x,abs(r-.38)))*step(.10,a.y), wn=(1.-smoothstep(.075-e.x,.075+e.x,length(vec2(a.x,max(0.,(a.y-.50)*2.)))))*smoothstep(.24-e.y,.24+e.y,a.y)*step(.5,fract(floor(vU.x*2.)*.5+floor(vU.y)*.5)+.01);
          float st=smoothstep(.74-e.y*6.,.74+e.y*6.,abs(fract(vU.y*6.)-.5)*2.), co=smoothstep(.955-e.y,.955+e.y,a.y), k=1.-smoothstep(.25,.9,max(e.x,e.y));
          c*=1.-k*(.22*st*(1.-ar)+.24*ar+.10*rim+.24*co*step(a.y,.985)); c=mix(c,vec3(.20,.21,.23),wn*k*.85); c*=lit; }
        else { c*=.86+.10*d; float q=fract(sin(dot(floor(vU*2.5),vec2(12.9,78.2)))*437.5), q2=fract(sin(dot(floor(vU*vec2(.55,.8)),vec2(39.9,17.2)))*437.5); vec2 e=abs(fract(vU*1.25)-.5); c*=.90+.12*q+.10*q2-.10*step(.47,max(e.x,e.y)); }
        oC=vec4(fogc(c,vP),1.); }`, { ...this.U, wt: { value: wt } }, { side: T.FrontSide }); this.kill.push(wt);
    this.secs = sec.map((s, i) => { if (!s.x.length) return null;  const g = G({ position: [new Float32Array(s.p), 3], nor: [new Int8Array(s.n), 4, 1], uv: [new Float32Array(s.u), 2], color: [new Uint8Array(s.c), 4, 1], lay: [new Uint8Array(s.l), 1] }, new Uint32Array(s.x)); g.computeBoundingSphere(); const x = this.add(g, M, { cull: 1 }); x.far = i >= NS * 2; return x; }).filter(Boolean);
  }
  setQ(q) { this.Q = q; if (q > 0 && this.treeM) this.treeM.forEach((t, i) => { if (i || q > 1) t.visible = false; }); }
  trees() {
    const C0 = this.D.c, all = this.C.tr.filter(t => Math.hypot(t[0] - C0[0], t[1] - C0[1]) > (this.D.path.lv ? this.rad(0, Math.atan2(t[1] - C0[1], t[0] - C0[0])) + this.D.path.off : 30) + 11), near = t => Math.hypot(t[0], t[1]) < 120; const mk = (L, det) => { const b = new T.IcosahedronGeometry(1, det), g = new T.InstancedBufferGeometry(), q = b.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = det ? 1 + .13 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 5) : 1; q.setXYZ(i, x * k, y * k, z * k); } if (det) { /* 줄기: y=-3 땅, y=-2 잎 속 */ const Z = [...q.array]; const m = L.length > 250 ? 3 : 5; for (let i = 0; i < m; i++) { const a = i / m * 6.2832, b = (i + 1) / m * 6.2832, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; Z.push(A[0], -3, A[1], A[0], -2, A[1], B[0], -2, B[1], A[0], -3, A[1], B[0], -2, B[1], B[0], -3, B[1]); } g.setAttribute('position', new T.Float32BufferAttribute(Z, 3)); } else g.setAttribute('position', q); const a = new Float32Array(L.length * 4); L.forEach((t, i) => a.set([t[0], Math.hypot(t[0], t[1]) < 260 ? this.gr(t[0], -t[1]) : t[2], -t[1], (i * 37 % 100) / 100], i * 4)); g.setAttribute('at', new T.InstancedBufferAttribute(a, 4)); g.instanceCount = L.length; return g; };
    const cl = { kr: [.33, .44, .22], fr: [.34, .45, .22], ny: [.35, .45, .23], jp: [.31, .42, .22], ae: [.36, .46, .26], it: [.36, .44, .24], lk: [.21, .35, .15] }[this.C.style] || [.33, .44, .22];
    const M = [.8, 2.1].map(up => mat(V0 + 'in vec4 at; out vec3 vN; out float vR; out vec3 vL; void main(){ vL=position*3.+at.w*20.; float r=2.3+at.w*2.2; vec3 q=position*vec3(r,r*1.15,r); q.x+=sin(position.y*9.+at.w*40.)*.35; vP=q+at.xyz+vec3(0.,r*.95+' + up.toFixed(1) + ',0.); vN=position; vR=at.w; if(position.y<-1.5){ vP=at.xyz+vec3(position.x*(.10+.045*r),position.y<-2.5?-.2:r*.6+' + up.toFixed(1) + ',position.z*(.10+.045*r)); vN=vec3(position.x,0.,position.z); vR=-1.; } gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', `in vec3 vP; in vec3 vN; in float vR; in vec3 vL; uniform vec3 cl; float hq(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); } float h3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 o=vec2(1.,0.); return mix(mix(mix(hq(i),hq(i+o.xyy),f.x),mix(hq(i+o.yxy),hq(i+o.xxy),f.x),f.y),mix(mix(hq(i+o.yyx),hq(i+o.xyx),f.x),mix(hq(i+o.yxx),hq(i+o.xxx),f.x),f.y),f.z); } void main(){ float k=1.-smoothstep(60.,260.,length(vP-uCam)); float q=h3(vL*3.1)*.3+h3(vL*7.3)*.35+h3(vL*15.1)*.35-.5; vec3 n=normalize(normalize(vN)+q*k*1.2); if(vR<-.5){ oC=vec4(fogc(vec3(.36,.28,.21)*(.8+.5*h3(vP*vec3(5.,1.2,5.)))*(vec3(.55,.60,.66)+vec3(.80,.70,.48)*max(dot(normalize(vN),SUN),0.)),vP),1.); return; } vec3 c=cl*(.72+.35*vR)*(1.+q*k*1.5)*mix(.62,1.,smoothstep(-1.,.5,vN.y))*(vec3(.62,.68,.72)+vec3(.85,.78,.5)*max(dot(n,SUN),0.)); oC=vec4(fogc(c,vP),1.); }`, { ...this.U, cl: { value: new T.Vector3(...cl) } })); this.treeM = [[all.filter(near), 1], [all.filter(t => !near(t)).sort((a, b) => Math.hypot(a[0] - C0[0], a[1] - C0[1]) - Math.hypot(b[0] - C0[0], b[1] - C0[1])), 0]].filter(q => q[0].length).map(([L, d]) => this.add(mk(L, d), M[d]));
  }
  /* 몸통: 높이마다 잰 바깥 거리(각도 na 칸)를 이어 붙임 */
  rad(h, a, lv = this.D.path.lv || this.D.body[0].lv) { const D = this.D, n = D.na; let i = 1; while (i < lv.length - 1 && h > lv[i][0]) i++; const A = lv[i - 1], B = lv[i], t = Math.max(0, Math.min(1, (h - A[0]) / (B[0] - A[0] || 1))), k = ((a / 6.283185 % 1) + 1) % 1 * n, u = Math.floor(k) % n, f = k - Math.floor(k), g = L => (L[1][u] * (1 - f) + L[1][(u + 1) % n] * f) / 100; return g(A) * (1 - t) + g(B) * t; }
  tower(I) {
    const D = this.D, [cx, cy] = D.c, n = D.na, fh = D.gain / D.floors; this.bodyM = []; this.mg = [];
    const ln = D.lean || [0, 0], txs = {}, TX = k => txs[k] || (txs[k] = tex(I.fc[k], { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: this.an }));
    for (const b of D.body) {
      const P = [], Uv = [], N = [], X = [], Tc = [], tw = b.tile ? b.tile[0] : 1, vh = b.tile ? (b.m || b.pr ? b.tile[1] : fh * b.tile[1]) : 1, lx = b.lean ? ln[0] : 0, ly = b.lean ? ln[1] : 0; let g;
      if (b.lv) {
        const sm = b.seam, A = []; for (let i = 0; i < n; i++) A.push([i / n * 6.283185, 0]);
        if (sm) for (const s of sm[0]) { const a = s * Math.PI / 180, r0 = b.lv[0][1][Math.round(s / 360 * n) % n] / 100, w = sm[1] / r0; A.splice(0, A.length, ...A.filter(q => { const d = Math.abs(((q[0] - a + 9.42478) % 6.283185) - 3.14159); return d > w * 1.25; })); A.push([a - w, 0], [a - w * .8, 1], [a, 1.15], [a + w * .8, 1], [a + w, 0]); }
        A.sort((p, q) => p[0] - q[0]); const m = A.length, lv = b.lv, L0 = lv[0]; const rAt = (L, a) => { const k = (a / 6.283185 * n + n) % n, u = Math.floor(k) % n, f = k - Math.floor(k); return (L[1][u] * (1 - f) + L[1][(u + 1) % n] * f) / 100; };
        let u = 0; const us = [0]; for (let i = 1; i <= m; i++) { const p = A[i - 1], q = A[i % m], ra = rAt(L0, p[0]), rb = rAt(L0, q[0]); u += Math.hypot(ra * Math.cos(p[0]) - rb * Math.cos(q[0]), ra * Math.sin(p[0]) - rb * Math.sin(q[0])); us.push(u); } const ks = Math.max(1, Math.round(u / tw)) / u, h0 = b.m ? lv[0][0] : 0;
        for (const L of lv) for (let i = 0; i <= m; i++) { const [a, k] = A[i % m]; let r = rAt(L, a); if (k) r -= sm[2] * k * (.55 + .45 * Math.min(1, r / 25)); P.push(cx + Math.cos(a) * r + lx * L[0], L[0], -(cy + Math.sin(a) * r + ly * L[0])); Uv.push(us[i] * ks, (L[0] - h0) / vh, k ? 1 : 0); }
        for (let l = 0; l < lv.length - 1; l++) for (let i = 0; i < m; i++) { const p = l * (m + 1) + i, q = p + m + 1; X.push(p, p + 1, q, p + 1, q + 1, q); }
        if (b.cap) { const c = P.length / 3, L = lv[lv.length - 1], y = L[0], l = (lv.length - 1) * (m + 1); for (let i = 0; i <= m; i++) { P.push(P[(l + i) * 3], y, P[(l + i) * 3 + 2]); Uv.push(0, 0, 2); } P.push(cx + lx * y, y - .3, -(cy + ly * y)); Uv.push(0, 0, 2); for (let i = 0; i < m; i++) X.push(c + i, c + i + 1, c + m + 1); }
        g = G({ position: [new Float32Array(P), 3], tuv: [new Float32Array(Uv), 3] }, new Uint32Array(X)); g.computeVertexNormals();
        const a = g.attributes.normal, st = m + 1; for (let l = 0; l < lv.length; l++) { const p = l * st, q = p + m, v = [0, 1, 2].map(k => a.array[p * 3 + k] + a.array[q * 3 + k]), s = Math.hypot(...v) || 1; for (const e of [p, q]) for (let k = 0; k < 3; k++) a.array[e * 3 + k] = v[k] / s; }
      } else {
        const V = (x, y, z, nx, ny, nz, u, v, w, t) => { P.push(x, y, z); N.push(nx, ny, nz); Uv.push(u, v, w); if (t) Tc.push(...t); return P.length / 3 - 1; };
        if (b.pr) for (const [h0, h1, c] of b.pr) {   // 층층이 물러나는 덩어리
          const m = c.length / 2, q = Array.from({ length: m }, (_, i) => [c[i * 2] / 100, c[i * 2 + 1] / 100]), ny = []; let L = 0; q.forEach((p, i) => { const o = q[(i + 1) % m], l = Math.hypot(o[0] - p[0], o[1] - p[1]) || 1; ny.push([(o[1] - p[1]) / l, -(o[0] - p[0]) / l, l]); L += l; }); const ks = Math.max(1, Math.round(L / tw)) / L; let u = 0;
          q.forEach((p, i) => { const o = q[(i + 1) % m], e = ny[i], A = ny[(i + m - 1) % m], B = ny[(i + 1) % m], mx = k => { const d = k[0] * e[0] + k[1] * e[1]; if (d < .82) return e; const x = k[0] + e[0], y = k[1] + e[1], l = Math.hypot(x, y); return [x / l, y / l]; }, n0 = mx(A), n1 = mx(B), one = !b.crv, u0 = one ? 0 : u * ks, u1 = one ? Math.max(e[2] > tw * .3 ? 1 : 0, Math.round(e[2] / tw)) : (u + e[2]) * ks; u += e[2];
            const k = V(p[0], h0, -p[1], n0[0], 0, -n0[1], u0, h0 / vh, 0); V(o[0], h0, -o[1], n1[0], 0, -n1[1], u1, h0 / vh, 0); V(o[0], h1, -o[1], n1[0], 0, -n1[1], u1, h1 / vh, 0); V(p[0], h1, -p[1], n0[0], 0, -n0[1], u0, h1 / vh, 0); X.push(k, k + 1, k + 2, k, k + 2, k + 3); });
          const f = T.ShapeUtils.triangulateShape(q.map(a => new T.Vector2(a[0], a[1])), []), e = P.length / 3; q.forEach(a => V(a[0], h1, -a[1], 0, 1, 0, 0, 0, 2)); f.forEach(a => X.push(e + a[0], e + a[1], e + a[2]));
        }
        if (b.q) { const { p, u, t } = b.q; for (let i = 0; i < p.length / 12; i++) { const q = [0, 1, 2, 3].map(k => [p[i * 12 + k * 3] / 100, p[i * 12 + k * 3 + 2] / 100, -p[i * 12 + k * 3 + 1] / 100]), a = q[1].map((v, k) => v - q[0][k]), d = q[2].map((v, k) => v - q[0][k]); let nn = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]]; const l = Math.hypot(...nn) || 1, c = [t[i * 3] / 255, t[i * 3 + 1] / 255, t[i * 3 + 2] / 255], e = P.length / 3; q.forEach((v, k) => V(...v, nn[0] / l, nn[1] / l, nn[2] / l, u[i * 8 + k * 2], u[i * 8 + k * 2 + 1], 0, c)); X.push(e, e + 1, e + 2, e, e + 2, e + 3); } }
        if (b.s) { const f = (k, A) => new A(Uint8Array.from(atob(b.s[k]), c => c.charCodeAt(0)).buffer), p = f('p', Int16Array), m = f('n', Int8Array), c = f('c', Uint8Array), e = P.length / 3, [u, w] = b.s.t; for (let i = 0; i < p.length; i += 3) V(p[i] / 100, p[i + 2] / 100, -p[i + 1] / 100, m[i] / 127, m[i + 2] / 127, -m[i + 1] / 127, (p[i] + p[i + 1] * .7) / 100 / u, p[i + 2] / 100 / w, 0, [c[i] / 160, c[i + 1] / 160, c[i + 2] / 160]); for (const i of f('x', Uint16Array)) X.push(e + i); }   // 매끈한 조각(여신상)
        g = G({ position: [new Float32Array(P), 3], normal: [new Float32Array(N), 3], tuv: [new Float32Array(Uv), 3], ...(Tc.length ? { tc: [new Float32Array(Tc), 3] } : {}) }, new Uint32Array(X));
      }
      const bd = (D.bands || []).slice(0, 8), BV = Array.from({ length: 8 }, (_, i) => new T.Vector2(...(bd[i] || [-9, -9])));
      const key = JSON.stringify([b.tex, b.tint, b.cut, !!(b.q || b.s), b.crown]), prev = b.seam ? null : this.mg.find(q => q.key === key); if (prev) { prev.g.push(g); continue; }
      const M = mat(V0 + (b.q || b.s ? 'in vec3 tc;\n' : '\n#define tc vec3(1.)\n') + 'in vec3 tuv; out vec3 vU; out vec3 vN; out vec3 vT; void main(){ vP=position; vU=tuv; vN=normal; vT=tc; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', `in vec3 vP; in vec3 vU; in vec3 vN; in vec3 vT; uniform sampler2D fc; uniform vec2 bd[8]; uniform vec3 tint; uniform float gold; uniform float crown; uniform float cut;
        float h1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
        void main(){ vec3 n=normalize(vN); vec3 v=normalize(vP-uCam); if(dot(n,v)>0.) n=-n; vec4 t=texture(fc,vU.xy); float dist=length(vP-uCam), d=max(dot(n,SUN),0.), gl=smoothstep(.3,.8,t.a); vec3 c=t.rgb*tint*vT; vec3 lit=vec3(.58,.63,.72)+vec3(.80,.72,.56)*d;
          if(cut>.5){ if(t.a<.42) discard; oC=vec4(fogc(c*lit,vP),1.); return; }
          vec2 pane=floor(vec2(vU.x*4.,vU.y*2.)); float j=h1(pane)-.5; vec3 nn=normalize(n+vec3(j*.022,(h1(pane+7.)-.5)*.022,-j*.018)*gl);
          c*=lit; vec3 r=reflect(v,nn); float fr=.30+gold*.28+.70*pow(1.-max(dot(-v,nn),0.),3.); vec3 rc=refl(r); rc=mix(rc,rc*vec3(1.08,.86,.56),gold); c=mix(c,rc*mix(.96,1.02,j+.5),clamp(gl*fr*.82,0.,.92)); float sp=pow(max(dot(r,SUN),0.),90.); c+=vec3(1.,.92,.74)*sp*gl*.7;
          for(int i=0;i<8;i++){ if(vP.y>bd[i].x&&vP.y<bd[i].y&&bd[i].x>0.){ float q=abs(fract(vU.x/7.)-.5); float z=mod(vP.y-bd[i].x,4.6); if(q<.19&&z<2.3) c=mix(c,vec3(.15,.17,.19)+.10*step(.5,fract(vP.y*1.6)),.80); } }
          if(vU.z>1.5) c=vec3(.52,.52,.50)*tint*lit; else if(vU.z>.5) c*=mix(1.,.34,smoothstep(.5,1.,vU.z)); if(crown>0.&&vP.y>crown){ float s=fract((vP.y-crown)/2.6); c=mix(c,c*(s<.45?.55:1.08),.75*(1.-smoothstep(900.,4000.,dist))); }
          c*=mix(.70,1.,smoothstep(0.,14.,vP.y)); oC=vec4(fogc(c,vP),1.); }`, { ...this.U, fc: { value: TX(b.tex) }, bd: { value: BV }, tint: { value: new T.Vector3(...(b.tint || [1, 1, 1])) }, gold: { value: D.gold || 0 }, crown: { value: b.crown || (D.id === 'lotte' ? 500 : 0) }, cut: { value: b.cut || 0 } }, { side: T.DoubleSide }); this.mg.push({ key, g: [g], M });
    }
    for (const { g, M } of this.mg) { let G0 = g[0]; if (g.length > 1) { const o = {}, X = []; let nv = 0; for (const k in g[0].attributes) o[k] = [new Float32Array(g.reduce((a, q) => a + q.attributes[k].array.length, 0)), g[0].attributes[k].itemSize]; const at = {}; for (const q of g) { for (const k in o) { o[k][0].set(q.attributes[k].array, at[k] || 0); at[k] = (at[k] || 0) + q.attributes[k].array.length; } for (const x of q.index.array) X.push(x + nv); nv += q.attributes.position.count; } G0 = G(o, new Uint32Array(X)); } this.bodyM.push(this.add(G0, M)); }
    this.kill.push(...Object.values(txs));
  }
  /* 계단 길: 디딤판 하나마다 자리·방향 */
  route() {
    const D = this.D, [cx, cy] = D.c, p = D.path, n = Math.ceil(D.gain / RISE) + 24, W = p.w || 1.7, a0 = p.a0 * Math.PI / 180, q = [], ln = D.lean || [0, 0], sd = this.sd; let a = a0; const off = (p.off || 1.5) + W / 2;
    const at = (a, h) => { const r = this.rad(h, a) + off; return [cx + Math.cos(a) * r + ln[0] * h, cy + Math.sin(a) * r + ln[1] * h]; };
    for (let i = -14; i < n; i++) { const h = Math.min(i * RISE, D.gain); if (i === -14) { a = a0; } const P = at(a, Math.max(0, h)); q.push([P[0], P[1], h, a]); const r = Math.hypot(P[0] - cx, P[1] - cy), e = .004, A2 = at(a + e * sd, Math.max(0, h)), L = Math.hypot(A2[0] - P[0], A2[1] - P[1]); a += sd * TREAD / (L / e || r); }
    /* 모서리를 둥글게: 앞뒤 평균 */
    const sm = p.smooth || 5, o = q.map((v, i) => { let x = 0, y = 0, c = 0; for (let k = -sm; k <= sm; k++) { const u = q[Math.max(0, Math.min(q.length - 1, i + k))]; x += u[0]; y += u[1]; c++; } return [x / c, y / c, v[2], v[3]]; });
    this.P = o.map((v, i) => { const A = o[Math.max(0, i - 2)], B = o[Math.min(o.length - 1, i + 2)], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return { x: v[0], z: -v[1], y: v[2], tx: (B[0] - A[0]) / L, tz: -(B[1] - A[1]) / L, a: v[3] }; }); this.i0 = 14; this.W = W;
  }
  stairs(I) {
    const P = this.P, hw = this.W / 2, o = { p: [], u: [], c: [], n: [], x: [] }, gz = { p: [], u: [], x: [] }; const top = this.D.gain;
    const quad = (a, b, c, d, n, col, uv) => { const e = o.p.length / 3; for (const q of [a, b, c, d]) { o.p.push(...q); o.n.push(...n.map(v => v * 127), 0); o.c.push(...col, uv ? 255 : 0); } o.u.push(...(uv || [0, 0, 0, 0, 0, 0, 0, 0])); o.x.push(e, e + 1, e + 2, e, e + 2, e + 3); };
    const S = (p, s, y) => [p.x + -p.tz * s, y, p.z + p.tx * s];   // s>0 = 바깥(오른쪽)
    const steel = [150, 156, 162], dark = [84, 90, 96], rail = [206, 210, 214]; const LAND = Math.round((this.D.gain + .01) / RISE) + this.i0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], y = Math.max(-.02, Math.min(top, a.y)), y2 = Math.max(-.02, Math.min(top, b.y)), up = y2 - y > .01;
      quad(S(a, -hw, y), S(a, hw, y), S(b, hw, y), S(b, -hw, y), [0, 1, 0], [255, 255, 255], [0, 1, 1.7, 1, 1.7, up ? .15 : .75, 0, up ? .15 : .75]);
      if (up) quad(S(b, -hw, y), S(b, hw, y), S(b, hw, y2), S(b, -hw, y2), [-b.tx, 0, -b.tz], [116, 122, 128]);
      if (i % 2 === 0 && i < P.length - 2) { const c = P[i + 2], yc = Math.max(-.02, Math.min(top, c.y)), nx = -a.tz, nz = a.tx;
        for (const s of [-1, 1]) { const f = s * (hw + .03), nn = [nx * s, 0, nz * s]; const q = [S(a, f, y - .30), S(c, f, yc - .30), S(c, f, yc + .10), S(a, f, y + .10)]; quad(...q, nn, steel);
          const r = s * (hw - .02), h = 1.02, w = .021; quad(S(a, r - w, y + h), S(a, r + w, y + h), S(c, r + w, yc + h), S(c, r - w, yc + h), [0, 1, 0], rail); quad(S(a, r - s * w, y + h - .05), S(c, r - s * w, yc + h - .05), S(c, r - s * w, yc + h), S(a, r - s * w, y + h), [-nn[0], 0, -nn[2]], rail); }   // 12/31: 같은 자리에 두 겹이던 옆판을 한 겹으로(앞뒤가 다투어 번쩍이던 것). 빛은 보는 쪽 면으로 셈함
        quad(S(a, hw, y - .3), S(a, -hw, y - .3), S(c, -hw, yc - .3), S(c, hw, yc - .3), [0, -1, 0], dark);
        const e = gz.p.length / 3, r = (hw - .02) * this.sd; gz.p.push(...S(a, r, y + .12), ...S(c, r, yc + .12), ...S(c, r, yc + .95), ...S(a, r, y + .95)); gz.u.push(0, 0, 1, 0, 1, 1, 0, 1); gz.x.push(e, e + 1, e + 2, e, e + 2, e + 3); }
      if (i % 8 === 0) for (const s of [-1, 1]) { const r = s * (hw - .02), t = .017, q = (u, k, yy) => [a.x + -a.tz * (r + u) + a.tx * k, yy, a.z + a.tx * (r + u) + a.tz * k]; const B = [[-t, -t], [t, -t], [t, t], [-t, t]], Nn = [[-a.tx, 0, -a.tz], [-a.tz, 0, a.tx], [a.tx, 0, a.tz], [a.tz, 0, -a.tx]]; B.forEach((k, j) => { const m = B[(j + 1) % 4]; quad(q(...k, y), q(...m, y), q(...m, y + 1), q(...k, y + 1), Nn[j], rail); }); }
      if (i % 18 === 9 && y > 2) { const l = this.D.path.off + .15 + Math.max(0, this.D.path.wall ? this.rad(y, a.a) - this.rad(y, a.a, this.D.path.wall) : 0), t = .09, q = (s0, k, yy) => { const s = s0 * this.sd; return [a.x + -a.tz * s + a.tx * k, yy, a.z + a.tx * s + a.tz * k]; }; for (const [k, nn] of [[-t, [-a.tx, 0, -a.tz]], [t, [a.tx, 0, a.tz]]]) quad(q(-hw - l, k, y - .55), q(-hw, k, y - .28), q(-hw, k, y - .10), q(-hw - l, k, y - .12), nn, steel); }
    }
    const st = tex(I.step, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: this.an }), M = mat(V0 + 'in vec4 color; in vec4 nor; out vec4 vC; out vec2 vU; out vec3 vN; void main(){ vP=position; vC=color; vU=uv; vN=nor.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', `in vec3 vP; in vec4 vC; in vec2 vU; in vec3 vN; uniform sampler2D st; void main(){ vec3 n=normalize(vN), c=vC.rgb; if(vC.a<.5&&abs(n.y)<.5&&dot(n,vP-uCam)>0.) n=-n; if(vC.a>.5){ vec3 t=texture(st,vU,.6).rgb; vec3 m=vec3(.545,.565,.59); float g=smoothstep(.10,.25,t.r-t.b); c*=mix(mix(m,t,.55),t,g); } float d=max(dot(n,SUN),0.); c*=vec3(.62,.67,.75)+vec3(.62,.56,.44)*d; vec3 v=normalize(vP-uCam); if(vC.a<.5){ c=mix(c,refl(reflect(v,n)),.22); } oC=vec4(fogc(c,vP),1.); }`, { ...this.U, st: { value: st } }, { side: T.DoubleSide }); this.kill.push(st);
    /* 높이 40m 씩 나눠 안 보이는 곳은 안 그림 */
    const cut = (O, keys, h) => { const m = new Map(); for (let i = 0; i < O.x.length; i += 6) { const k = Math.floor(O.p[O.x[i] * 3 + 1] / h); if (!m.has(k)) m.set(k, []); m.get(k).push(i); } return [...m.values()].map(L => { const r = {}; for (const k in keys) r[k] = []; const X = []; for (const i of L) { const e = r[Object.keys(keys)[0]].length / keys[Object.keys(keys)[0]][0], b = O.x[i]; for (const k in keys) { const [n] = keys[k]; for (let j = b * n; j < (b + 4) * n; j++) r[k].push(O[k][j]); } X.push(e, e + 1, e + 2, e, e + 2, e + 3); } return [r, X]; }); };
    this.stM = cut(o, { p: [3], u: [2], c: [4], n: [4] }, 40).map(([r, X]) => { const g = G({ position: [new Float32Array(r.p), 3], uv: [new Float32Array(r.u), 2], color: [new Uint8Array(r.c), 4, 1], nor: [new Int8Array(r.n), 4, 1] }, new Uint32Array(X)); g.computeBoundingSphere(); return this.add(g, M, { cull: 1 }); });
    const GM = mat(V0 + 'out vec2 vU; void main(){ vP=position; vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', `in vec3 vP; in vec2 vU; void main(){ vec3 v=vP-uCam; float d=length(v); vec3 c=vec3(.80,.90,.93); float a=mix(.10,.26,smoothstep(.0,1.,vU.y*vU.y))*(1.-smoothstep(30.,160.,d)); oC=vec4(c,a); }`, this.U, { transparent: true, depthWrite: false, side: T.DoubleSide });
    this.gzM = cut(gz, { p: [3], u: [2] }, 40).map(([r, X]) => { const g = G({ position: [new Float32Array(r.p), 3], uv: [new Float32Array(r.u), 2] }, new Uint32Array(X)); g.computeBoundingSphere(); return this.add(g, GM, { cull: 1, ro: 5 }); });
  }
  /* 층 표지: 앞에 보이는 다섯 장만. 층수 = 앱의 층수와 같은 셈(오른 높이 ÷ 한 층 높이) */
  signs() {
    this.sg = []; for (let i = 0; i < 5; i++) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const t = tex(c, { anisotropy: this.an }), m = new T.MeshBasicMaterial({ map: t, side: T.DoubleSide }), x = new T.Mesh(new T.PlaneGeometry(.50, .25), m); x.visible = false; this.S.add(x); this.kill.push(x.geometry, m, t); this.sg.push({ x, c, t, k: null }); }
  }
  sign(h) {
    const D = this.D, eq = D.eq, u = eq ? 5 : D.gain / D.floors, k0 = Math.floor((h + .6) / u) + 1;
    this.sg.forEach((s, i) => { const k = k0 + ((i - k0) % 5 + 5) % 5, y = k * u; if (y > D.gain + .01) { s.x.visible = false; return; } s.x.visible = true; if (s.k === k) return; s.k = k; const g = s.c.getContext('2d'); g.fillStyle = '#1d5c43'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#f2f4ee'; g.lineWidth = 6; g.strokeRect(9, 9, 238, 110); g.fillStyle = '#fff'; g.font = '800 82px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(eq ? k * 5 + 'm' : k + 'F', 128, 69); s.t.needsUpdate = true;
      const p = this.P[Math.min(this.P.length - 1, Math.round(y / RISE) + this.i0)], w = (this.W / 2 - .045) * this.sd; s.x.position.set(p.x - p.tz * w, y + .60, p.z + p.tx * w); s.x.rotation.set(0, Math.atan2(p.tz * this.sd, -p.tx * this.sd), 0); s.x.updateMatrix(); });
  }
  /* 작은 재미: 진짜 시각을 가리키는 시계 바늘(tower.json clock), 길 따라 오가는 것(mv: 버스·배). 그릴 때만 움직임 */
  small() {
    const D = this.D; this.hd = []; this.mvs = []; if (!D.clock && !D.mv) return;
    const M = mat('in vec3 tc; out vec3 vP; out vec3 vN; out vec3 vT; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; vN=mat3(modelMatrix)*normal; vT=tc; gl_Position=projectionMatrix*viewMatrix*p; }', 'in vec3 vP; in vec3 vN; in vec3 vT; void main(){ vec3 n=normalize(vN); if(dot(n,vP-uCam)>0.) n=-n; oC=vec4(fogc(vT*(vec3(.58,.63,.72)+vec3(.80,.72,.56)*max(dot(n,SUN),0.)),vP),1.); }', this.U, { side: T.DoubleSide }); this.kill.push(M);
    const geo = (p, t) => { const n = t.length / 3, P = new Float32Array(n * 12), N = new Float32Array(n * 12), C = new Float32Array(n * 12), X = []; for (let i = 0; i < n; i++) { const q = k => { const o = i * 12 + k * 3; return [p[o] / 100, p[o + 2] / 100, -p[o + 1] / 100]; }, a = q(0), b = q(1), d = q(2), u = b.map((v, k) => v - a[k]), w = d.map((v, k) => v - a[k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1; for (let k = 0; k < 4; k++) { P.set(q(k), i * 12 + k * 3); N.set(m.map(v => v / l), i * 12 + k * 3); C.set([t[i * 3] / 150, t[i * 3 + 1] / 150, t[i * 3 + 2] / 150], i * 12 + k * 3); } X.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); } return G({ position: [P, 3], normal: [N, 3], tc: [C, 3] }, new Uint32Array(X)); };
    if (D.clock) { const K = D.clock, r = K.r * 100, col = [8, 12, 27], hand = (q, w, b, z) => { const p = [], t = [], f = (...v) => { p.push(...v.flatMap(([x, y]) => [x, -z, y])); t.push(...col); }; f([-w * 1.3, -b], [w * 1.3, -b], [w * .8, 0], [-w * .8, 0]); f([-w * .8, 0], [w * .8, 0], [w, q * .72], [-w, q * .72]); f([-w, q * .72], [w, q * .72], [0, q], [0, q]); return geo(p, t); };
      const gh = hand(r * .62, 15, r * .16, 3), gm = hand(r * .93, 9, r * .24, 7); for (const [x, y, h, a] of K.f) for (const [g, k] of [[gh, 0], [gm, 1]]) { const m = this.add(g, M); m.rotation.order = 'YXZ'; m.position.set(x, h, -y); m.rotation.y = Math.PI / 2 + a * Math.PI / 180; this.hd.push([m, k]); }
      try { const P = new Intl.DateTimeFormat('en-GB', { timeZone: K.tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()), v = k => +P.find(x => x.type === k).value, n = new Date(); this.ck = (v('hour') * 60 + v('minute')) - (n.getUTCHours() * 60 + n.getUTCMinutes()); } catch (e) { this.ck = 0; } this.mn = -1; }
    for (const o of D.mv || []) { const g = geo(o.p, o.t), w = o.w, s = [0]; for (let i = 1; i < w.length; i++) s.push(s[i - 1] + Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1])); for (let k = 0; k < (o.n || 1); k++) { const m = this.add(g, M); m.rotation.order = 'YXZ'; this.mvs.push({ m, w, s, v: o.v, T: s[s.length - 1] + (o.g || 0), d: k * (s[s.length - 1] + (o.g || 0)) / (o.n || 1) + (o.g || 0) * .7 }); } }
  }
  move(sec) {
    if (this.hd.length) { const n = new Date(), q = n.getUTCHours() * 60 + n.getUTCMinutes() + this.ck; if (q !== this.mn) { this.mn = q; for (const [m, k] of this.hd) { m.rotation.z = -(k ? q % 60 / 60 : (q % 720 + 720) % 720 / 720) * 2 * Math.PI; m.updateMatrix(); } } }
    for (const o of this.mvs) { const d = (o.d + sec * o.v) % o.T, L = o.s[o.s.length - 1]; if (!(o.m.visible = d < L)) continue; let i = 1; while (o.s[i] < d) i++; const a = o.w[i - 1], b = o.w[i], f = (d - o.s[i - 1]) / (o.s[i] - o.s[i - 1]), l = (k) => a[k] + (b[k] - a[k]) * f; o.m.position.set(l(0), l(2), -l(1)); o.m.rotation.set(0, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.atan2(b[2] - a[2], o.s[i] - o.s[i - 1])); o.m.updateMatrix(); }
  }
  /* 풍경 이름표: 보이는 곳 가운데 가까운 둘까지만, 작고 흐리게 */
  names() {
    const opt_ = this.opt;
    const D = this.D, C = this.C, S0 = D.site || [0, 0], kx = 111320 * Math.cos(S0[1] * Math.PI / 180); this.nm = !S0[0] ? [] : [...(D.sights || []), ...(opt_.names === false ? [] : D.tags || [])].map(([n, lo, la, z, near]) => { let x = near ? lo : (lo - S0[0]) * kx, y = near ? la : (la - S0[1]) * 110950; const d = near ? 0 : Math.hypot(x, y); let h = near ? z : z > 60 && d > 3000 ? z - (C.z0 || 0) - d * d / 14e6 : (d < 21000 ? this.gr(x, -y) : 0) + Math.min(z, 40); const k = d > 20000 ? 20000 / d : 1;
      const c = document.createElement('canvas'), g = c.getContext('2d'), F = '600 40px sans-serif'; g.font = F; const w = Math.ceil(g.measureText(n).width) + 44; c.width = w; c.height = 92; g.font = F; g.fillStyle = 'rgba(16,28,44,.55)'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, 60, 30) : g.rect(0, 0, w, 60); g.fill(); g.fillRect(w / 2 - 1.5, 60, 3, 32); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, w / 2, 31);
      const t = tex(c), m = new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, sizeAttenuation: false, opacity: 0 }), s = new T.Sprite(m); s.center.set(.5, 0); s.position.set(x * k, h * k, -y * k); s.renderOrder = 9; s.visible = false; this.S.add(s); this.kill.push(m, t); return { s, m, w, d, near, on: 0, o: 0 }; }); this.v3 = new T.Vector3();
  }
  hid(n) {   // 빌딩 몸통 뒤에 가려진 먼 곳은 이름표를 안 띄움
    if (n.near) return false; const D = this.D, c = this.cam.position, x = D.c[0] - c.x, z = -D.c[1] - c.z, dx = n.s.position.x - c.x, dz = n.s.position.z - c.z, l = Math.hypot(dx, dz) || 1, t = (x * dx + z * dz) / l; return t > 0 && c.y < D.top && Math.abs(x * dz - z * dx) / l < Math.max(2, (Math.hypot(x, z) - (D.path.off || 1.5) - 1.7) * .72);
  }
  labels() {
    const c = this.cam, dt = this.tick || 0, ok = this.h > this.D.gain * .15 && !this.free && !this.fly && !this.hush, L = []; for (const n of this.nm) { const v = this.v3.copy(n.s.position).project(c), f = c.matrixWorldInverse.elements, z = f[2] * n.s.position.x + f[6] * n.s.position.y + f[10] * n.s.position.z + f[14]; n.in = ok && z < 0 && !(n.near && n.s.position.distanceTo(c.position) > n.near) && Math.abs(v.x) < (n.on ? .8 : .62) && v.y > -.35 && v.y < (n.near ? .95 : .8) && !this.hid(n); n.x = v.x; if (n.in) L.push(n); }
    L.sort((a, b) => (b.near ? 1 : 0) - (a.near ? 1 : 0) || (b.on - a.on) || a.d - b.d); const keep = []; for (const n of L) if (keep.length < 2 && keep.every(k => Math.abs(k.x - n.x) > .62)) keep.push(n); const k = .00042 * (c.fov ? Math.tan(c.fov * Math.PI / 360) * 2 : 1) * 844 / Math.max(500, this.H || 844) * 1.0;
    let mv = 0; for (const n of this.nm) { n.on = keep.includes(n) ? 1 : 0; const o = n.o; n.o += Math.max(-dt * 1.5, Math.min(dt * 1.5, n.on - n.o)); if (n.o !== o) mv = 1; n.m.opacity = n.o * .92; n.s.visible = n.o > .01; n.s.scale.set(n.w * k, 92 * k, 1); if (n.s.visible) { const hw = .5 * n.w * k * c.projectionMatrix.elements[0], v = Math.abs(n.x) + hw - .97; n.s.center.x = .5 + (v > 0 ? Math.sign(n.x) * Math.min(.42, v / (2 * hw)) : 0); } /* 긴 이름표가 화면 옆에서 잘리지 않게 안쪽으로 밈 */ } this.fade = mv;
  }
  size(w, h, dpr = 1) { this.H = h; this.R.setPixelRatio(dpr); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.tall = h > w; this.cam.updateProjectionMatrix(); }
  setLook(x, y = 0) { this.look = x; this.tilt = y; }
  set(h) { this.h = Math.max(0, Math.min(this.D.gain, h)); this.sign(this.h); }
  /* 카메라: 디딤판 사이를 부드럽게. 걸음마다 덜컹거리지 않게 눈높이는 비탈을 따라감 */
  pose() {
    const f = this.h / RISE + this.i0, i = Math.min(this.P.length - 2, Math.floor(f)), t = f - i, a = this.P[i], b = this.P[i + 1], m = (k) => a[k] + (b[k] - a[k]) * t, L = 14; let tx = 0, tz = 0; for (let k = -L; k <= L * 2; k++) { const q = this.P[Math.max(0, Math.min(this.P.length - 1, i + k))], n = this.P[Math.max(0, Math.min(this.P.length - 1, i + k + 1))], w = Math.sin((k + L + .5 - t) / (L * 3 + 1) * Math.PI); if (w > 0) { tx += q.tx * w; tz += q.tz * w; } }
    const n = Math.hypot(tx, tz) || 1; return { x: m('x'), z: m('z'), y: this.h + EYE, tx: tx / n, tz: tz / n };
  }
  draw(sec = 0) {
    const c = this.cam, p = this.pose(), D = this.D, end = Math.max(0, Math.min(1, (this.h - D.gain + 6) / 6)), e = end * end * (3 - 2 * end), yaw = Math.atan2(-p.tx, -p.tz);
    const outw = (this.yaw0 || (this.tall ? .60 : .66)) + e * (D.turn || .75), pit = (this.tall ? -.07 : -.07) - e * .16 - Math.min(.10, this.h / 5000);
    c.fov = this.fv || (this.tall ? 80 : 58); c.position.set(p.x + -p.tz * .2 * this.sd, p.y, p.z + p.tx * .2 * this.sd); let ry = yaw - outw * this.sd, rx = pit; for (const [h0, h1, x, y, z] of D.see || []) { if (this.h < h0 - 1.6 || this.h > h1 + 1.6) continue; const s = q => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }, k = s((this.h - h0 + 1.6) / 1.6) * s((h1 + 1.6 - this.h) / 1.6) * s(1 - Math.abs(this.look) * 3) * (1 - (this.eye ? this.eye[3] : 0)), dx = x - c.position.x, dz = -y - c.position.z, ty = Math.atan2(-dx, -dz), d = ((ty - ry) % 6.283185 + 9.424778) % 6.283185 - 3.141593; ry += d * k; rx += (Math.atan2(z - c.position.y, Math.hypot(dx, dz)) - rx) * k; }   // 볼거리 앞에서 고개를 돌림
    if (this.eye && !this.fly) { const [x, y, z, k0] = this.eye, k = k0 * Math.max(0, 1 - Math.abs(this.look) * 3), dx = x - c.position.x, dz = z - c.position.z, d = ((Math.atan2(-dx, -dz) - ry) % 6.283185 + 9.424778) % 6.283185 - 3.141593; ry += d * k; rx += (Math.atan2(y - c.position.y, Math.hypot(dx, dz)) - .10 - rx) * k; }   // 마주 내려오는 캐릭터 쪽 (lib/vsteps.js). 만져서 둘러보는 동안은 안 돌림
    c.rotation.set(rx + this.tilt, ry - this.look, 0, 'YXZ');
    if (this.free) { c.position.set(...this.free.p); c.up.set(0, 1, 0); c.lookAt(...this.free.t); c.fov = this.free.f || 50; }
    else if (this.fly > 0 && D.intro) {   /* 들머리 길이 따로 있는 곳(개선문: 문 사이로 날아서 지나감). intro=[[때,자리 x,y,높이,보는 곳 x,y,높이]…], 끝은 계단 */
      const t = this.fly, K = D.intro, n = K.length, q1 = c.quaternion.clone(), E = [1, c.position.x, -c.position.z, c.position.y, ...K[n - 1].slice(4)], g = i => i < 0 ? K[0] : i < n ? K[i] : E; let i = 0; while (i < n - 1 && g(i + 1)[0] < t) i++;
      const A = g(i - 1), a = g(i), b = g(i + 1), B = g(i + 2), h = b[0] - a[0], f = Math.max(0, Math.min(1, (t - a[0]) / h)), f2 = f * f, f3 = f2 * f, v = k => { const m0 = b[0] === A[0] ? 0 : (b[k] - A[k]) / (b[0] - A[0]) * h, m1 = B[0] === a[0] ? 0 : B === b ? 0 : (B[k] - a[k]) / (B[0] - a[0]) * h; return (2 * f3 - 3 * f2 + 1) * a[k] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * b[k] + (f3 - f2) * m1; };
      c.position.set(v(1), v(3), -v(2)); const M = new T.Matrix4().lookAt(c.position, new T.Vector3(v(4), v(6), -v(5)), new T.Vector3(0, 1, 0)), e = Math.max(0, (t - K[n - 1][0]) / (1 - K[n - 1][0])), z = e * e * (3 - 2 * e), fv = c.fov; c.quaternion.setFromRotationMatrix(M).slerp(q1, z); c.fov = 64 + (fv - 64) * z; }
    else if (this.fly > 0) {   /* 들머리: 빌딩 전체 → 계단. 끝 0.55 부터 고개를 도시 쪽으로 돌림 */
      const t = this.fly, s = x => x * x * (3 - 2 * x), e = s(Math.min(1, t / .92)), d = D.top * (this.tall ? 1.15 : .95) + 40, ox = -p.tz * .9 * this.sd + p.tx * -.45, oz = p.tx * .9 * this.sd + p.tz * -.45, ax = p.x + ox * d, az = p.z + oz * d, ay = Math.max(D.top * .52, 35), x = ax + (c.position.x - ax) * e, z = az + (c.position.z - az) * e, k = e * e * e, y = ay + (c.position.y - ay) * k, q1 = c.quaternion.clone(), fv = c.fov;
      c.position.set(x, y, z); const m = this.fm || (this.fm = new T.Object3D()), cx = D.c[0], cz = -D.c[1], ty = D.top * .47 + (this.h + 2 - D.top * .47) * k; m.up.set(0, 1, 0); const M = new T.Matrix4().lookAt(c.position, new T.Vector3(cx, ty, cz), m.up); c.quaternion.setFromRotationMatrix(M).slerp(q1, s(Math.max(0, (t - .55) / .45))); c.fov = 58 + (fv - 58) * e; }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); this.U.uCam.value.copy(c.position); this.tick = this.t0 == null ? 9 : Math.min(.2, Math.max(0, sec - this.t0)); this.t0 = sec; this.U.uT.value = sec; this.labels(); this.move(sec); this.R.render(this.S, c);
  }
  get info() { return this.R.info.render; }
  dispose() { this.kill.forEach(x => x.dispose && x.dispose()); this.R.dispose(); const x = this.R.getContext().getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
}
window.Tower = Tower;
})();
