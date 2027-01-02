/* 깜짝 볼거리와 함께 뛰는 캐릭터 (12/29). 가상 코스 풍경(lib/vcourse.js) 위에 얹는 따로 떨어진 파일.
   · 코스마다 data/vr/<코스 자료 폴더>/fun.json 만 바꾸면 됨. 파일이 없으면 아무 일도 안 함
   · 쓰는 법  const f = await Fun.load(course, 얼굴 그림 주소, { bub: 말풍선 칸, show: 볼거리 => {} (나타남), meet: 볼거리 => {} (지나감), seen: () => ({ 번호: 본 횟수 }) });
             매 장면 f.tick(흐른 초, 풍경 거리 m, 빠르기 m/s, { busy, hub })  — course.draw() 바로 앞
   · 나오는 때는 거리가 아니라 운동한 시간으로 잼 → 걷는 사람도 뛰는 사람도 2~3분마다 하나
   · 움직임은 모두 관절을 매 장면 셈함(그림을 갈아 끼우지 않음) */
(function (g) {
  const T = g.THREE, PI = Math.PI, cl = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, S = Math.sin, K = Math.cos, rnd = i => { const v = S(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  const hex = h => [(h >> 16) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const NB = 24;   // 한 물건의 관절 수 끝

  /* ---------- 모양 짓기: 둥근 마디(ball)와 단면을 이은 통(loft) ---------- */
  class Geo {
    constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
    v(p, n, c, a, b, w, part) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.k.push(a, b, w, part); return this.p.length / 3 - 1; }
    /* 둥근 마디. o: { b 관절, col 색 또는 (자리)=>색, part, r 돌림[x,y,z], nu, nv, sq 각진 정도 } */
    ball(c, r, o = {}) {
      const nu = o.nu || 10, nv = o.nv || 7, b = o.b || 0, q = o.sq || 2, R = new T.Euler(...(o.r || [0, 0, 0])), P = new T.Vector3(), base = this.p.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const a = j / nv * PI, u = i / nu * PI * 2; let x = S(a) * K(u), y = K(a), z = S(a) * S(u); if (q !== 2) { const f = Math.pow(Math.abs(x) ** q + Math.abs(y) ** q + Math.abs(z) ** q, -1 / q); x *= f; y *= f; z *= f; }
        P.set(x * r[0], y * r[1], z * r[2]).applyEuler(R); const p = [P.x + c[0], P.y + c[1], P.z + c[2]], e = q - 1; P.set(Math.sign(x) * Math.abs(x) ** e / r[0], Math.sign(y) * Math.abs(y) ** e / r[1], Math.sign(z) * Math.abs(z) ** e / r[2]).normalize().applyEuler(R);
        this.v(p, [P.x, P.y, P.z], typeof o.col === 'function' ? o.col(p, [x, y, z]) : o.col || [.8, .8, .8], b, b, 0, o.part || 0); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * nu + i, b2 = base + j * nu + (i + 1) % nu; if (j) this.i.push(a, b2, a + nu); if (j < nv - 1) this.i.push(b2, b2 + nu, a + nu); }
      return this;
    }
    /* 단면을 이은 통. R: [{ c 가운데, rx, ry, b:[관절, 관절, 섞기], col }], up: 단면 위쪽, o: { n 모서리 수, part, cap } */
    loft(R, up = [0, 0, 1], o = {}) {
      const n = o.n || 8, base = this.p.length / 3, U = new T.Vector3(...up), t = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), N = new T.Vector3(); let L = 0;
      R.forEach((r, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)]; t.set(b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]); const len = t.length() || 1; t.divideScalar(len); x.crossVectors(U, t).normalize(); y.crossVectors(t, x); const sl = cl(((a.rx + a.ry) - (b.rx + b.ry)) / 2 / len, -2, 2), bb = r.b || [0, 0, 0];
        for (let k = 0; k < n; k++) { const w = k / n * PI * 2 + (o.ph || 0), cx = K(w), sy = S(w), p = [0, 1, 2].map(j => r.c[j] + x.getComponent(j) * cx * r.rx + y.getComponent(j) * sy * r.ry); N.set(0, 0, 0).addScaledVector(x, cx / Math.max(r.rx, 1e-4)).addScaledVector(y, sy / Math.max(r.ry, 1e-4)).normalize().addScaledVector(t, sl).normalize(); const c = r.col || o.col || [.8, .8, .8]; this.v(p, [N.x, N.y, N.z], typeof c === 'function' ? c(p, sy, cx, i) : c, bb[0], bb[1], bb[2], o.part || 0); }
        if (i) for (let k = 0; k < n; k++) { const a1 = base + i * n + k, b1 = base + i * n + (k + 1) % n; this.i.push(a1 - n, b1 - n, b1, a1 - n, b1, a1); } });
      if (o.cap !== 0) for (const e of [0, R.length - 1]) { const r = R[e], q = R[e ? e - 1 : 1]; t.set(r.c[0] - q.c[0], r.c[1] - q.c[1], r.c[2] - q.c[2]).normalize(); const f = (o.cap || .5) * Math.min(r.rx, r.ry), bb = r.b || [0, 0, 0], c = r.col || o.col || [.8, .8, .8], p = [r.c[0] + t.x * f, r.c[1] + t.y * f, r.c[2] + t.z * f], m = this.v(p, [t.x, t.y, t.z], typeof c === 'function' ? c(p, 0, 0, e) : c, bb[0], bb[1], bb[2], o.part || 0); for (let k = 0; k < n; k++) { const a = base + e * n + k, b = base + e * n + (k + 1) % n; e ? this.i.push(a, b, m) : this.i.push(b, a, m); } }
      return this;
    }
    /* 얇은 판(지느러미, 깃, 꽃잎): 점들을 부채꼴로 */
    fan(P, o = {}) { const a = new T.Vector3(...P[0]), b = new T.Vector3(...P[1]).sub(a), c = new T.Vector3(...P[2]).sub(a), n = b.cross(c).normalize(), base = this.p.length / 3; const u = new T.Vector3(); P.forEach((p, i) => this.v(p, o.dome ? (u.set(p[0] - P[0][0], p[1] - P[0][1], 0).normalize().multiplyScalar(i ? 1.1 : 0), u.z = o.dome, u.normalize(), [u.x, u.y, u.z]) : [n.x, n.y, n.z], typeof o.col === 'function' ? o.col(p, i) : o.col || [.8, .8, .8], o.b || 0, o.b || 0, 0, o.part || 0)); for (let i = 1; i < P.length - 1; i++) this.i.push(base, base + i, base + i + 1); return this; }
    make() { const e = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n); e.setAttribute('position', f(this.p, 3)); e.setAttribute('normal', f(this.n, 3)); e.setAttribute('c', new T.BufferAttribute(Uint8Array.from(this.c, v => cl(Math.round(v * 255), 0, 255)), 3, true)); e.setAttribute('k', f(this.k, 4)); e.setIndex(this.i); return e; }
  }

  /* ---------- 겉면: 코스 풍경과 같은 안개·햇빛·나무 그늘 ---------- */
  const HEAD = `uniform vec3 uCam,uHaze,uSunH,uSun; uniform float uTime,uFg,uD,uA; uniform sampler2D tDap;
  vec3 fog(vec3 c, vec3 w){ vec3 d=w-uCam; float r=length(d); float s=pow(max(0.,dot(d/r,uSun)),4.); float f=1.-exp(-pow(r/uFg,1.15)); return mix(c, mix(mix(vec3(.60,.72,.86),uHaze,smoothstep(300.,2500.,r)),uSunH,s*.6), min(f,.93)); }
  float dap(vec2 w){ if(uD<.5) return .72; float a=texture2D(tDap,w/32.).r, b=texture2D(tDap,vec2(w.y,-w.x)/47.+.37).r; return min(a,.25+.75*b); }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
  void cutA(float r){ if(min(uA,smoothstep(.7,1.5,r))*1.02<ign(gl_FragCoord.xy)+.004) discard; }
  vec3 lit(vec3 c, vec3 N, vec3 w, float gl, float ink){ vec3 V=normalize(uCam-w); if(dot(N,V)<0.) N=-N; float nv=max(0.,dot(N,V)), l=smoothstep(.12,.95,.5+.5*dot(N,uSun)), s=.35+.65*dap(w.xz-uSun.xz/uSun.y*w.y);
    vec3 a=mix(vec3(.60,.63,.72),vec3(1.24,1.16,1.03),l*s)*(.86+.14*N.y); c*=a; c+=gl*vec3(1.,.93,.78)*pow(max(0.,dot(N,normalize(V+uSun))),24.)*s; c*=mix(1.,mix(.34,1.,smoothstep(.06,.34,nv)),ink); return c; }
  `;
  const VP = 'gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);';
  const VS = `attribute vec3 c; attribute vec4 k; uniform mat4 uB[${NB}]; varying vec3 w,n,r,q,rn; varying float pt; void main(){ mat4 m=uB[int(k.x+.5)]*(1.-k.z)+uB[int(k.y+.5)]*k.z; w=(m*vec4(position,1.)).xyz; n=mat3(m)*normal; r=position; rn=normal; q=c; pt=k.w; ${VP} }`;
  const VARY = 'varying vec3 w,n,r,q,rn; varying float pt;\n';
  /* 옷: 몸의 자리(r)를 보고 칠함 → 색 몇 개만 바꾸면 다른 옷. pt 1 몸통 2 팔 3 다리 4 신발 5 머리 6 양말
     uK: 0 윗옷 1 어깨 2 소매 3 줄·지퍼·깃·소매 끝·밑단 4 가슴 띠 5 바지 6 바지 옆 7 바지 끝 8 종아리 */
  const FS_MAN = HEAD + VARY + `uniform vec3 uK[9]; uniform sampler2D tF; uniform vec2 uE;
  void main(){ cutA(length(w-uCam)*1.6+.3); vec3 c=q, sk=vec3(.945,.695,.515); float ax=abs(r.x), g=0., f=max(fwidth(r.y),.0015);
    if(pt>.5&&pt<1.5){ float yk=.572; c=mix(uK[0],uK[4],smoothstep(.0-f,f,.024-abs(r.y-.512))); c=mix(c,uK[1],smoothstep(yk-f,yk+f,r.y)); c=mix(c,uK[3],(1.-smoothstep(.0028,.0028+f,abs(r.y-yk)))*.85);
      c=mix(c,uK[3],smoothstep(.648-f,.648+f,r.y)); if(rn.z<-.2) c=mix(c,uK[3],1.-smoothstep(.0045,.0045+f,ax)); c=mix(c,uK[3],1.-smoothstep(.402-f,.402+f,r.y)); if(r.y<.374) c=uK[5]; }
    else if(pt<2.5&&pt>1.5){ float y=r.y; c=mix(uK[2],uK[1],smoothstep(.560-f,.560+f,y)); c=mix(c,uK[3],(1.-smoothstep(.007,.007+f,abs(r.z)))*step(.35,sign(r.x)*rn.x)); c=mix(c,uK[3],1.-smoothstep(.365,.365+f,y)); c=mix(sk,c,smoothstep(.345-f,.345+f,y)); }
    else if(pt<3.5&&pt>2.5){ float y=r.y; c=mix(uK[8],uK[5],smoothstep(.165-f,.165+f,y)); c=mix(c,uK[6],(1.-smoothstep(.019,.019+f,abs(r.z)))*step(.35,sign(r.x)*rn.x)); c=mix(uK[7],c,smoothstep(.098-f,.098+f,y)); c=mix(vec3(.96),c,smoothstep(.084-f,.084+f,y)); }
    else if(pt<4.5&&pt>3.5){ c=mix(vec3(.88),vec3(.95),smoothstep(.026-f,.026+f,r.y)); c=mix(c,c*.72+.04,smoothstep(-.080,-.084,r.z)*step(.026,r.y)); c=mix(c,vec3(.97),step(.054,r.y)*step(abs(r.z+.045),.022)*step(.5,fract(r.z*90.))*.8); }
    else if(pt>4.5&&pt<5.5){ float h=r.y-.70; float ed=.345+.05*smoothstep(-.10,.10,r.z)*-2.4; float hr=smoothstep(ed-.01,ed+.01,h+.018*vn(r.xz*90.+r.y*40.)); hr=max(hr,smoothstep(.035,.055,r.z)*smoothstep(.12,.15,h)); vec3 hc=vec3(.115,.105,.11)*(.75+.7*vn(vec2(r.x*150.,r.y*110.+r.z*150.))); c=mix(sk,hc,hr); vec2 u=vec2(-r.x/.460+.5,(r.y-.690)/.600); if(u.x>.01&&u.x<.99&&u.y>.0&&u.y<1.){ vec3 a=texture2D(tF,vec2((u.x+uE.x)/3.,u.y)).rgb,b=texture2D(tF,vec2((u.x+uE.x+1.)/3.,u.y)).rgb; if(uE.y>0.) a=mix(a,b,uE.y); c=mix(c,a,smoothstep(.10,.42,-rn.z)); } }
    gl_FragColor=vec4(fog(lit(c,normalize(n),w,.04,pt>4.5&&pt<5.5?.55:.9),w),1.); }`;
  /* 볼거리 겉면: 털·깃·껍질 결을 넣고 번들거림과 만화 테두리는 거의 없앰 → 풍경과 같은 빛. pt: 0 보통 · 1 눈 · 2 금 · 3 나무껍질 · 5 털과 깃 · 6 다람쥐 등 줄무늬 */
  const FS = HEAD + VARY + `void main(){ float R=length(w-uCam); cutA(R); vec3 c=q, N=normalize(n), V=normalize(uCam-w); if(dot(N,V)<0.) N=-N; float gl=.0, ink=.12, nr=exp(-R/9.), fz=0.;
    if(pt>.5&&pt<1.5){ gl=.8; ink=0.; } else if(pt>1.5&&pt<2.5){ vec3 Q=reflect(-V,N); float m=smoothstep(-.2,.9,Q.y); c=mix(vec3(.50,.32,.07),vec3(1.05,.80,.32),m)*(.82+.3*vn(r.xy*90.)); gl=.35; ink=.25; }
    else if(pt>2.5&&pt<3.5){ float a=atan(r.z,r.x), b=vn(vec2(a*7.,r.y*1.3)), d=vn(vec2(a*22.,r.y*4.)); c*=mix(1.,(.62+.5*b)*(.75+.5*d),.35+.65*nr); c=mix(c,vec3(.30,.36,.20),.28*smoothstep(1.2,.1,r.y)*vn(vec2(a*9.,r.y*6.))); }
    else if(pt>4.5){ fz=1.; float x=abs(rn.x); if(pt>5.5&&rn.y>-.15){ float s=smoothstep(.09,.05,x)+smoothstep(.07,.03,abs(x-.36))+smoothstep(.07,.03,abs(x-.72)), l=smoothstep(.10,.05,abs(x-.54)); c=mix(mix(c,vec3(.86,.77,.60),l*.9),vec3(.17,.11,.08),min(1.,s)*.9); } }
    if(fz>.5){ float h=vn(vec2(r.x*150.+r.y*90.,r.z*34.)), g=vn(vec2(r.x*48.-r.y*60.,r.z*15.)); c*=mix(1.,(.70+.52*h)*(.84+.32*g),.30+.70*nr); }
    c=lit(c*(.80+.20*smoothstep(-.8,.3,N.y)),N,w,gl,ink); c+=fz*.10*q*pow(1.-max(0.,dot(N,V)),3.); gl_FragColor=vec4(fog(c,w),1.); }`;
  /* 땅 그림자: 같은 모양을 햇빛 방향으로 길바닥에 눕힘. 겹친 곳이 두 번 어두워지지 않게 한 점에 한 번만(스텐실) */
  const VS_SH = VS.replace(VP, 'float hh=max(0.,w.y-uGy); w.xz-=uSun.xz/uSun.y*hh; w.y=uGy+.014; pt=hh; ' + VP).replace('attribute vec3 c;', 'uniform vec3 uSun; uniform float uGy; attribute vec3 c;');
  const FS_SH = HEAD + VARY + 'void main(){ float a=(.18+.42*dap(w.xz))*min(1.,uA)*mix(1.,.45,smoothstep(.3,3.,pt)); if(a<.01) discard; gl_FragColor=vec4(.07,.065,.09,a); }';

  /* ---------- 관절 ---------- */
  class Rig {   // J: [[어미 번호, 자리[x,y,z]], …] — 쉬는 자세는 돌림이 없음
    constructor(F, geo, J, man) {
      this.J = J; this.M = J.map(() => new T.Matrix4()); this.B = Array.from({ length: NB }, () => new T.Matrix4()); this.e = J.map(() => new T.Euler(0, 0, 0, 'YXZ')); this.o = J.map(() => new T.Vector3()); this.s = J.map(() => new T.Vector3(1, 1, 1)); this.root = new T.Matrix4(); this.a = 0;
      this.u = { uB: { value: this.B }, uA: { value: 0 } }; if (man) Object.assign(this.u, man); this.m = new T.Mesh(geo, F.C.mk({ side: T.DoubleSide, vertexShader: VS, fragmentShader: man ? FS_MAN : FS }, this.u)); this.m.frustumCulled = false; this.m.renderOrder = 1; this.m.visible = false; F.C.S.add(this.m); this.F = F; this.gy = null;
      if (!man) { this.u2 = { uB: this.u.uB, uA: this.u.uA, uGy: { value: 0 } }; const k = F.C.mk({ side: T.FrontSide, transparent: true, depthWrite: false, vertexShader: VS_SH, fragmentShader: FS_SH }, this.u2); k.stencilWrite = true; k.stencilRef = 1; k.stencilFunc = T.NotEqualStencilFunc; k.stencilZPass = T.ReplaceStencilOp; this.h = new T.Mesh(geo, k); this.h.frustumCulled = false; this.h.renderOrder = 0; this.h.visible = false; F.C.S.add(this.h); }
    }
    pose() { if (this.u2) this.u2.uGy.value = this.gy === null ? this.root.elements[13] : this.gy; const t = this.t || (this.t = new T.Matrix4()), q = this.q || (this.q = new T.Quaternion()), v = this.v || (this.v = new T.Vector3()); this.J.forEach(([p, c], i) => { const P = p < 0 ? [0, 0, 0] : this.J[p][1]; v.set(c[0] - P[0], c[1] - P[1], c[2] - P[2]).add(this.o[i]); q.setFromEuler(this.e[i]); t.compose(v, q, this.s[i]); this.M[i].multiplyMatrices(p < 0 ? this.root : this.M[p], t); this.B[i].copy(this.M[i]).multiply(t.makeTranslation(-c[0], -c[1], -c[2])); }); for (let i = this.J.length; i < NB; i++) this.B[i].copy(this.B[0]); }
    /* 길 위 자리: s 거리, x 길 가운데에서 오른쪽으로, y 높이, yaw 앞(0)에서 왼쪽으로 돌림, k 크기 */
    put(s, x = 0, y = 0, yaw = 0, k = 1, pitch = 0, roll = 0) { k *= this.big || 1; const p = this.F.spot(s, x), r = this.r0 || (this.r0 = new T.Euler(0, 0, 0, 'YXZ')); r.set(pitch, p.a + yaw, roll); this.root.compose(new T.Vector3(p.x, p.y + y, p.z), new T.Quaternion().setFromEuler(r), new T.Vector3(k, k, k)); return p; }
    show(a) { this.a = cl(a, 0, 1); this.u.uA.value = this.a >= 1 ? 1.1 : this.a; this.m.visible = this.a > .01; if (this.h) this.h.visible = this.m.visible; }
    free() { this.F.C.S.remove(this.m); if (this.h) { this.F.C.S.remove(this.h); this.h.material.dispose(); } this.m.geometry.dispose(); this.m.material.dispose(); }
  }

  /* ---------- 함께 뛰는 캐릭터 ---------- */
  /* 옷 목록 = 문에서 응원하는 캐릭터와 같은 색표(옷12벌.json). 이름(고르는 데만 씀), 색 아홉: 윗옷 바탕, 어깨, 소매, 줄·지퍼·깃·소매 끝·밑단, 가슴 띠, 바지 바탕, 바지 옆, 바지 끝, 종아리. 줄을 더하거나 빼면 옷이 늘거나 줄어듦 */
  const WEAR = [
    ['남색', [0x2b4a9b, 0x2b4a9b, 0x2b4a9b, 0xf4f4f6, 0x2b4a9b, 0x2b4a9b, 0xf4f4f6, 0x2b4a9b, 0x2b4a9b]],
    ['검정 형광', [0x3a3d45, 0x3a3d45, 0x3a3d45, 0xc8f03c, 0xc8f03c, 0x3a3d45, 0xc8f03c, 0x3a3d45, 0x3a3d45]],
    ['회색', [0xb9bcc2, 0xb9bcc2, 0xb9bcc2, 0x6d727c, 0xb9bcc2, 0xb9bcc2, 0xb9bcc2, 0x6d727c, 0xb9bcc2]],
    ['빨강 하양', [0xd8352f, 0xf5f1ea, 0xd8352f, 0xf5f1ea, 0xd8352f, 0x3b4152, 0xd8352f, 0x3b4152, 0x3b4152]],
    ['초록 크림', [0x2f8a57, 0x2f8a57, 0xf2e6c6, 0xf2e6c6, 0x2f8a57, 0x2f8a57, 0xf2e6c6, 0x2f8a57, 0x2f8a57]],
    ['하늘 남색', [0x7cc4ee, 0x2f4a86, 0x7cc4ee, 0xffffff, 0x7cc4ee, 0x2f4a86, 0x7cc4ee, 0x2f4a86, 0x2f4a86]],
    ['보라 분홍', [0x7a52b3, 0x7a52b3, 0x7a52b3, 0xff9ec4, 0xff9ec4, 0x7a52b3, 0x7a52b3, 0x7a52b3, 0x5b3a8e]],
    ['노랑 검정', [0xffc62e, 0xffc62e, 0x3a3d45, 0x3a3d45, 0xffc62e, 0x3a3d45, 0xffc62e, 0x3a3d45, 0x3a3d45]],
    ['밤색 베이지', [0xd9b98c, 0x7a5236, 0xd9b98c, 0x7a5236, 0xd9b98c, 0x7a5236, 0xd9b98c, 0x7a5236, 0x7a5236]],
    ['청록 주황', [0x1f9c9c, 0x1f9c9c, 0x1f9c9c, 0xff8a3c, 0xff8a3c, 0x1f9c9c, 0xff8a3c, 0x1f9c9c, 0x1f9c9c]],
    ['분홍', [0xff8fb3, 0xff8fb3, 0xff8fb3, 0xffffff, 0xff8fb3, 0xff8fb3, 0xffffff, 0xffffff, 0xff8fb3]],
    ['하양 파랑', [0xf6f7fa, 0xf6f7fa, 0x2f74d0, 0x2f74d0, 0xf6f7fa, 0xf6f7fa, 0x2f74d0, 0xf6f7fa, 0xf6f7fa]]];
  const J = { hip: 0, chest: 1, head: 2, la: 3, lf: 4, lh: 5, ra: 6, rf: 7, rh: 8, lt: 9, ls: 10, lo: 11, rt: 12, rs: 13, ro: 14 };
  const MANJ = [[-1, [0, .38, 0]], [0, [0, .47, 0]], [1, [0, .69, 0]], [1, [-.165, .60, 0]], [3, [-.19, .47, 0]], [4, [-.20, .345, 0]], [1, [.165, .60, 0]], [6, [.19, .47, 0]], [7, [.20, .345, 0]], [0, [-.08, .355, 0]], [9, [-.085, .215, 0]], [10, [-.085, .085, 0]], [0, [.08, .355, 0]], [12, [.085, .215, 0]], [13, [.085, .085, 0]]];
  function manGeo(open, more) {   // open: 손을 편 모양(마주 와서 손뼉 치는 캐릭터, lib/vmeet.js) · more: { boot 신발 색, add(G) 더 얹을 것 }
    const G = new Geo(), sk = [.945, .695, .515];
    G.loft([[.345, .118, .092, 0, 0, 0], [.375, .132, .10, 0, 0, 0], [.42, .130, .10, 0, 1, .4], [.47, .132, .100, 0, 1, .9], [.53, .146, .104, 1, 1, 0], [.585, .150, .100, 1, 1, 0], [.625, .128, .090, 1, 1, 0], [.652, .088, .074, 1, 1, 0], [.672, .082, .072, 1, 2, .3]].map(([y, x, z, a, b, w]) => ({ c: [0, y, 0], rx: x, ry: z, b: [a, b, w] })), [0, 0, 1], { n: 14, part: 1 });
    G.loft([[.66, .064, .06, 1, 2, .3], [.74, .064, .06, 2, 2, 0]].map(([y, x, z, a, b, w]) => ({ c: [0, y, 0], rx: x, ry: z, b: [a, b, w] })), [0, 0, 1], { n: 8, col: sk });
    for (const s of [-1, 1]) { const A = s < 0 ? 3 : 6, L = s < 0 ? 9 : 12;
      G.loft([[.135, .615, .050, 1, A, .5], [.160, .600, .056, 1, A, .9], [.178, .555, .053, A, A, 0], [.187, .505, .048, A, A + 1, .15], [.190, .470, .046, A, A + 1, .5], [.194, .435, .044, A, A + 1, .85], [.198, .385, .040, A + 1, A + 1, 0], [.200, .350, .036, A + 1, A + 2, .4]].map(([x, y, r, a, b, w]) => ({ c: [s * x, y, 0], rx: r, ry: r, b: [a, b, w] })), [0, 0, 1], { n: 8, part: 2 });
      if (open) { G.ball([s * .203, .302, 0], [.024, .046, .044], { b: A + 2, col: sk, nu: 8, nv: 6, sq: 2.6 }); for (let f = 0; f < 4; f++) G.loft([[.268, .0125], [.232, .0125], [.205 + .008 * Math.abs(f - 1.4), .010]].map(([y, r]) => ({ c: [s * (.203 - (.268 - y) * .10), y, (f - 1.5) * .0235 * (1 + (.268 - y) * 5)], rx: r, ry: r, b: [A + 2, A + 2, 0] })), [0, 0, 1], { n: 6, col: sk, cap: .9 }); G.loft([[.318, -.034, .015], [.292, -.062, .014], [.268, -.076, .011]].map(([y, z, r]) => ({ c: [s * .199, y, z], rx: r, ry: r, b: [A + 2, A + 2, 0] })), [1, 0, 0], { n: 6, col: sk, cap: .9 }); }   // 손바닥 · 네 손가락 · 엄지
      else G.ball([s * .203, .310, -.004], [.043, .050, .046], { b: A + 2, col: sk, nu: 8, nv: 6 }).ball([s * .180, .318, -.034], [.016, .026, .018], { b: A + 2, col: sk, nu: 6, nv: 4 });   // 주먹과 엄지
      G.loft([[.075, .385, .072, 0, L, .5], [.080, .345, .072, 0, L, .85], [.083, .290, .064, L, L, 0], [.085, .245, .056, L, L + 1, .2], [.085, .215, .054, L, L + 1, .5], [.085, .185, .051, L, L + 1, .8], [.085, .130, .047, L + 1, L + 1, 0], [.085, .092, .043, L + 1, L + 2, .3], [.085, .070, .038, L + 2, L + 2, 0]].map(([x, y, r, a, b, w]) => ({ c: [s * x, y, 0], rx: r, ry: r, b: [a, b, w] })), [0, 0, 1], { n: 8, part: 3 });
      G.loft([[.055, .030, .034, .030], [.030, .034, .043, .034], [-.03, .036, .046, .036], [-.08, .030, .047, .030], [-.112, .024, .036, .022]].map(([z, y, x, h]) => ({ c: [s * .087, y, z], rx: x, ry: h, b: [L + 2, L + 2, 0] })), [0, 1, 0], { n: 10, part: more ? 0 : 4, col: more && more.boot, cap: .6 }); }
    // 머리: 높이마다 폭과 앞뒤. 앞면에 얼굴 그림을 비춤
    G.loft([[.690, .075, .075, -.030], [.700, .125, .120, -.022], [.735, .163, .165, -.010], [.80, .186, .190, 0], [.88, .200, .206, .006], [.96, .212, .216, .010], [1.04, .218, .220, .012], [1.11, .212, .214, .012], [1.18, .188, .190, .012], [1.235, .145, .146, .012], [1.268, .085, .086, .012]].map(([y, x, z, o]) => ({ c: [0, y, o], rx: x, ry: z, b: [2, 2, 0] })), [0, 0, 1], { n: 18, part: 5, cap: .22 });
    for (const s of [-1, 1]) G.ball([s * .222, .905, .02], [.034, .066, .046], { b: 2, col: sk, nu: 8, nv: 6, r: [0, s * .5, s * -.12] }).ball([s * .240, .902, .008], [.016, .038, .024], { b: 2, col: [.80, .50, .36], nu: 6, nv: 4, r: [0, s * .5, 0] });
    if (more) more.add(G); return G.make();
  }
  class Man {
    constructor(F, face, open, more) {
      this.F = F; this.u = { uK: { value: Array.from({ length: 9 }, () => new T.Vector3()) }, tF: { value: face }, uE: { value: new T.Vector2() } }; this.r = new Rig(F, manGeo(open, more), more && more.J ? MANJ.concat(more.J) : MANJ, this.u); this.ph = 0; this.w = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; this.go = Object.assign({}, this.w); this.rel = 0; this.x = -.6; this.y = 0; this.vy = 0; this.hy = 0; this.hp = 0; this.face = 0; this.fc = 0; this.last = -1; this.aim = null; this.on = false; this.a = 0; this.by = 0;
    }
    dress(i) { if (i === undefined) do i = Math.random() * WEAR.length | 0; while (i === this.last); this.last = i; const [, c] = WEAR[i]; c.forEach((h, k) => this.u.uK.value[k].set(...hex(h))); }   // 나타날 때마다 무작위, 바로 앞 옷은 빼고
    tick(dt, s, v, t) {
      const R = this.r, e = R.e, o = R.o, W = this.w, G = this.go, k7 = 1 - Math.exp(-dt * 7), U = this.wv || (this.wv = {}), ease = (x, to, k, id) => { const u = U[id] = (U[id] || 0) + (k * k * (to - x) - 2 * k * (U[id] || 0)) * Math.min(dt, .034); return x + u * Math.min(dt, .034); };   // 천천히 시작해 천천히 멈춤 → 동작이 바뀔 때 툭 튀지 않음
      for (const k in W) W[k] = ease(W[k], G[k], k === 'wave' || k === 'point' ? 11 : 8, k);
      const gv = Math.max(0, v + (this.rv || 0)), run = ss(1.5, 2.3, gv), cad = gv < .15 ? 0 : cl(mix(1.0 + gv * .55, 1.15 + gv * .16, run), .8, 2.4);   // 1초에 두 걸음 몇 번
      this.ph = (this.ph + dt * cad * PI * 2) % (PI * 2); const p = this.ph, mv = ss(.1, .8, gv), A = mv * mix(.42, .86, run) * W.run, air = 1 - .75 * cl(Math.abs(this.y) * 4, 0, 1);
      /* 2027-01-02 무릎은 다리가 앞으로 나갈 때 굽힘(q + 2.05). 전에는 q - 1.05 라 뒤로 밀 때 굽혀 거꾸로 걷는 듯 보였음 */
      const leg = q => { const h = S(q), sw = Math.max(0, S(q + 2.05)); return [h * A * (h > 0 ? 1.05 : .8) + .10 * run * mv, (.12 + .10 * run) * mv + sw * sw * mix(.75, 1.55, run) * mv, -.25 * Math.max(0, S(q + .5)) * mv + .45 * Math.max(0, -S(q + .2)) * run * mv]; };
      const L = leg(p), Rg = leg(p + PI), J1 = W.jump, sit = W.duck;
      // 몸: 두 걸음에 두 번 오르내림
      const bob = mv * mix(.012, .034, run) * K(2 * p + .6) * air; o[0].y = bob - .02 * run * mv - sit * .09; o[0].x = .012 * S(p) * mv;
      e[0].set(-(.05 + .11 * run) * mv - sit * .15, .16 * S(p) * mv * W.run, .035 * K(p) * mv); e[1].set(-.05 * run * mv - J1 * .05 + W.cheer * .12, -.30 * S(p) * mv * W.run, -.05 * K(p) * mv);
      e[9].set(L[0] * air + J1 * .9 + sit * .9, 0, -.04); e[10].set(-L[1] * air - J1 * 1.5 - sit * 1.6, 0, 0); e[11].set(-L[2] * air + sit * .6, 0, 0); e[12].set(Rg[0] * air + J1 * .35 + sit * .9, 0, .04); e[13].set(-Rg[1] * air - J1 * .9 - sit * 1.6, 0, 0); e[14].set(-Rg[2] * air + sit * .6, 0, 0);
      // 팔: 다리와 엇갈림. 뛰면 팔꿈치를 굽힘
      const am = mix(.50, .95, run) * mv, el = mix(.25, 1.75, run) * mv + .12, ar = (q, s2) => [-S(q) * am, 0, s2 * (.14 + .10 * run)], up = Math.max(W.cheer, 0);
      const la = ar(p, -1), ra = ar(p + PI, 1), fl = .10 * S(t * 9), wv = S(t * 11);
      const mixE = (i, a, b, w) => e[i].set(mix(a[0], b[0], w), mix(a[1], b[1], w), mix(a[2], b[2], w));
      // 오른팔 = 가리키기(가리킬 곳으로), 왼팔 = 손 흔들기, 둘 다 = 만세
      const h = this.aim || [0, 0]; this.sd = (this.sd || 0) + ((h[0] > .12 ? 1 : 0) - (this.sd || 0)) * k7; const pR = W.point * (1 - this.sd), pL = W.point * this.sd, pa = [1.5 + h[1], h[0], 0];
      mixE(6, ra, [pa[0] + .05 * S(t * 7), pa[1] - .42, .10], pR); e[7].set(mix(el + .18 * S(p + PI) * run, .06, pR), 0, 0); mixE(3, la, [pa[0] + .05 * S(t * 7), pa[1] + .30, -.10], pL); la[0] = e[3].x; la[1] = e[3].y; la[2] = e[3].z; mixE(3, la, [.25, 0, -2.25 + .10 * wv], W.wave); e[4].set(mix(mix(el + .18 * S(p) * run, .06, pL), .1, W.wave), 0, mix(0, -.45 + .50 * wv, W.wave));
      if (up > .01) { for (const [i, z] of [[3, -1], [6, 1]]) e[i].set(mix(e[i].x, .15, up), mix(e[i].y, 0, up), mix(e[i].z, z * (2.45 + fl), up)); for (const [i, z] of [[4, -1], [7, 1]]) e[i].set(mix(e[i].x, .1, up), 0, mix(e[i].z, z * (.25 + .25 * S(t * 9)), up)); }
      if (sit > .01) for (const [i, z] of [[3, 1], [6, -1]]) { e[i].set(mix(e[i].x, 2.5, sit), mix(e[i].y, 0, sit), mix(e[i].z, z * .35, sit)); e[i + 1].set(mix(e[i + 1].x, 1.7, sit), 0, mix(e[i + 1].z, 0, sit)); }
      // 고개: 볼거리 → 우리 → 앞. 천천히 따라감
      const ty = this.look === 'us' ? 2.35 : this.look === 'aim' && this.aim ? cl(this.aim[0], -1.5, 1.5) : 0, tp = this.look === 'us' ? .10 : this.look === 'aim' && this.aim ? cl(this.aim[1], -.3, .75) : 0; this.by = ease(this.by, (this.look === 'us' ? .85 : 0) + (this.turn || 0), 7, 'by'); this.hy = ease(this.hy, ty, 7, 'hy'); this.hp = ease(this.hp, tp, 7, 'hp');
      e[2].set(.10 * run * mv + this.hp - .03 * S(2 * p + 1) * mv, this.hy - this.by, .04 * S(p) * mv + .10 * W.wave * S(t * 5.5)); o[2].y = -.006 * K(2 * p) * mv;
      if (this.vy || this.y > 0) { this.y += this.vy * dt; this.vy -= 7.4 * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; this.go.jump = 0; } }   // 뜀뛰기
      this.fc += (this.face - this.fc) * k7; const f0 = Math.min(1, Math.floor(this.fc)); this.u.uE.value.set(f0, cl(this.fc - f0, 0, 1));
      R.put(s + this.rel, this.x, this.y, this.by, 1.06); R.pose(); R.show(this.a);
    }
    hop(h = 1.7) { if (this.y <= 0) { this.vy = h; this.y = .001; this.go.jump = 1; } }
  }

  /* ---------- 반짝이·물방울·하트 ---------- */
  class Puff {
    constructor(F, N = 60) {
      const e = this.e = new T.InstancedBufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); e.setIndex([0, 1, 2, 0, 2, 3]); this.N = N; this.at = {}; for (const [k, n] of [['a', 4], ['b', 4], ['d', 4]]) { const x = new T.InstancedBufferAttribute(new Float32Array(N * n).fill(k === 'a' ? -1e3 : 0), n); x.setUsage(T.DynamicDrawUsage); e.setAttribute(k, x); this.at[k] = x; } e.instanceCount = N; this.i = 0; this.end = 0;
      this.m = new T.Mesh(e, F.C.mk({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,b,d; uniform vec3 uCam; uniform float uTime; varying vec2 u; varying vec3 w; varying vec4 k; void main(){ float t=uTime-a.w, L=b.w, f=t/L; vec3 p=a.xyz+b.xyz*t; float sh=d.w; p.y-=(sh<.5?4.2:sh<1.5?.25:0.)*t*t*.5; if(sh>1.5) p.xz+=vec2(sin(t*2.6+a.x*9.),cos(t*2.1+a.z*7.))*.16; vec3 o=normalize(p-uCam), r=normalize(vec3(-o.z,0.,o.x)), y=cross(r,o); float z=(sh<.5?.016:sh<1.5?.050:.055)*(sh<.5?1.:sin(min(1.,f)*3.14)); if(f<0.||f>1.) z=0.; w=p+(r*position.x+y*position.y)*z; u=position.xy; if(sh>1.5){ float g=t*2.2+a.x*5.; u=mat2(cos(g),-sin(g),sin(g),cos(g))*u; u.y*=1.6+.9*sin(t*3.+a.z); } k=vec4(d.rgb,sh+.01+.0*f); ${VP} if(z<=0.) gl_Position=vec4(0.,0.,-9.,1.); }`,
        fragmentShader: `varying vec2 u; varying vec3 w; varying vec4 k; void main(){ float a; vec3 c=k.rgb; if(k.w<.5){ a=smoothstep(1.,.55,length(u)); c+=.35*smoothstep(.5,.0,length(u-vec2(-.25,.3))); } else if(k.w<1.5){ vec2 q=abs(u); a=smoothstep(.16,.0,q.x*q.y*2.+.10*length(q)); c=mix(c,vec3(1.),smoothstep(.45,.0,length(u))); } else { a=smoothstep(.95,.80,length(u)); c*=.80; } if(a<.02) discard; gl_FragColor=vec4(c,a); }` })); this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; F.C.S.add(this.m);
    }
    add(t, p, v, life, col, kind) { const i = this.i++ % this.N, A = this.at; A.a.array.set([p[0], p[1], p[2], t], i * 4); A.b.array.set([v[0], v[1], v[2], life], i * 4); A.d.array.set([...col, kind], i * 4); for (const k in A) A[k].needsUpdate = true; this.end = Math.max(this.end, t + life); this.m.visible = true; }
    tick(t) { if (this.m.visible && t > this.end) this.m.visible = false; }
  }

  /* ---------- 진행: 언제, 무엇을, 어디에 ---------- */
  class Fun {
    /* C: 코스 화면(Course) · D: fun.json · o: { face: 얼굴 그림, bub: 말풍선 칸, meet(볼거리), on(켜짐), seen(): {번호: 본 횟수}, calm: 화면 움직임 줄이기, first } */
    constructor(C, D, o) {
      this.C = C; this.D = D; this.o = o; this.t = 0; this.cur = null; this.old = []; this.next = o.first !== undefined ? o.first : D.first || 70; this.wait = 0; this.v = 0; this.s0 = null; this.at = { w: 0, p: null };
      this.g = [0, 0, 0, 0, { w: [-1e9, -1e8, 1e8, 1e9], q: 1e-6, p: 0, z: 0 }]; this.hub = C.gz.map(m => [m, m[4]]); C.gz.push(this.g); this.hk = 0; this.puff = new Puff(this); this.man = new Man(this, o.face);
      const e = new T.InstancedBufferGeometry(), N = 4; e.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); e.setIndex([0, 2, 1, 0, 3, 2]); this.sa = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.sb = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const x of [this.sa, this.sb]) x.setUsage(T.DynamicDrawUsage); e.setAttribute('a', this.sa); e.setAttribute('b', this.sb); e.instanceCount = N;
      this.sh = new T.Mesh(e, C.mk({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,b; varying vec2 u; varying float k; varying vec3 w; void main(){ u=position.xz; k=a.w; vec2 q=vec2(position.x*b.x,position.z*b.y); w=vec3(a.x+q.x*cos(b.z)+q.y*sin(b.z),a.y+.022,a.z-q.x*sin(b.z)+q.y*cos(b.z)); ${VP} }`, fragmentShader: 'varying vec2 u; varying float k; varying vec3 w; void main(){ float a=smoothstep(1.,.15,length(u))*k*.55; if(a<.01) discard; gl_FragColor=vec4(.05,.045,.05,a); }' })); this.sh.frustumCulled = false; this.sh.renderOrder = 0; this.sh.visible = false; C.S.add(this.sh);
      // 첫 장면에 겉면을 미리 엮어 둠 → 달리다가 처음 나올 때 멈칫하지 않게
      this.warm = [g.FunKit.KINDS.otter.make(this)]; this.warm[0].r.m.visible = this.warm[0].r.h.visible = this.man.r.m.visible = this.puff.m.visible = this.sh.visible = true;
    }
    spot(s, x) { const L = this.C.D.len, q = this.C.at(s), h = this.C.dir(s, 1.5); return { x: q[0] - h[1] * x, z: q[1] + h[0] * x, y: this.C.alt(s), a: Math.atan2(-h[0], -h[1]) }; }
    blob(i, s, x, rx, rz, a) { const p = this.spot(s, x), A = this.sa.array, B = this.sb.array, j = i * 4; A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = cl(a, 0, 1); B[j] = rx; B[j + 1] = rz; B[j + 2] = p.a; }
    /* 길가 자리 고르기: fun.json 의 free(빈 길가) 안에서, 나무와 가장 멀고 길이 곧은 곳 */
    free(w, sd, r = 0) { return (this.D.free || []).some(f => w - r >= f[0] && w + r <= f[1] && (!f[2] || f[2] === sd)); }
    place(kd, s, v) {
      const C = this.C, D = C.D, L = D.len, a = Math.max(24, v * 17), b = Math.max(62, v * 30); let best = null, bv = kd.over || kd.wide ? .55 : 1.5; for (let u = a; u < b; u += 2) { const w = (s + u) % L; if (D.open && s + u > L - 6) break; const h = C.dir(w, 4), h2 = C.dir(w - 14, 4); if (h[0] * h2[0] + h[1] * h2[1] < .90) continue;
        for (const [f0, f1, sd, x] of this.D.free || []) if (w >= f0 && w <= f1) for (const e of sd ? [sd] : [-1, 1]) { if (kd.wide && !this.free(w, e, 7)) continue; const X = x || 2.9 + C.EX, p = this.spot(w, e * (kd.over ? 3.6 : X)); let m = 9; for (const o of C.tr) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < m) m = d; } if (kd.over) { const q = this.spot(w, 0); for (const o of C.tr) { const d = Math.hypot(o.x - q.x, o.z - q.z); if (d < 2.4) m = Math.min(m, d - 1.6); } } m -= u * .004; if (kd.right && e > 0) m += 4; if (kd.wide) m += this.free(w, -e, 7) ? 6 : e > 0 ? 1 : 0; if (m > bv) { bv = m; best = { s: s + u, side: e, x: X, free: (q, e1, r) => this.free(q % L, e1, r) }; } } }
      return best;
    }
    pick(s, v) {   // heavy(풍경만으로 이미 무거운 구간)에서는 가벼운 볼거리만, 자전거는 쉼(핸들과 지난번의 나까지 12만을 넘어서). heavyBike 는 자전거일 때만 무거운 구간. 아직 못 본 것부터. 바로 앞에 나온 것과 같은 꼴은 되도록 피함
      const S0 = this.o.seen ? this.o.seen() || {} : {}, K1 = g.FunKit.KINDS, Q = this.C.D.len, e = s + v * 26 + 6, BK = this.C.bikeOn, on = r => (r || []).some(([a, b]) => [0, Q].some(o => s < b + o && e > a + o)), hv = on(this.D.heavy), hb = BK && on(this.D.heavyBike), L = this.D.list.filter(d => K1[d.k] && !this.old.slice(-3).includes(d.id) && !((hv || hb) && K1[d.k].tri > 2760 || hv && BK)), w = this.old.length ? K1[(this.D.list.find(d => d.id === this.old[this.old.length - 1]) || {}).k] : null;
      const R = L.map(d => [(S0[d.id] || 0) * 10 + this.old.filter(x => x === d.id).length * 10 + (w && K1[d.k].way === w.way ? 1.5 : 0) + Math.random() * 2, d]).sort((a, b) => a[0] - b[0]); for (const [, d] of R) { const kd = K1[d.k]; if (kd.way !== 'place') return { d, kd }; const at = this.place(kd, s, v); if (at) return { d, kd, at }; } return null;
    }
    start(d, kd, at) { this.old.push(d.id); this.cur = { d, kd, at, t: 0, o: null, u: 0, st: 0, n: 0 }; const M = this.man; M.dress(); M.on = true; M.mt = 0; M.out = 0; M.go = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; M.look = ''; M.face = 0; if (kd.way === 'place') this.cur.o = kd.make(this, at); if (this.o.on) this.o.on(1); }
    force(id, s) { this.stop(); const d = this.D.list.find(x => x.id === id), kd = g.FunKit.KINDS[d.k], at = kd.way === 'place' ? this.place(kd, s, this.v) || { s: s + 30, side: 1, x: 2.9 + this.C.EX } : null; this.start(d, kd, at); }   // 시험용
    stop() { const c = this.cur; if (c && c.o) c.o.free(); this.cur = null; this.man.on = false; this.man.a = 0; this.man.r.show(0); this.say(''); if (this.o.on) this.o.on(0); }
    tr(o) { return !o || typeof o !== 'object' || Array.isArray(o) ? o || '' : o[this.o.lang] || o.en || o.ko || ''; }   // 화면 말 → 없으면 영어 → 한국어
    say(tx, sec = 2.4) { const b = this.o.bub; this.bt = tx ? sec : 0; if (b) { if (tx) b.textContent = tx; b.hidden = !tx; } }
    tick(dt, s, v, x = {}) {
      if (this.warm && this.wn) { this.warm[0].free(); this.warm = null; this.man.r.show(0); this.puff.m.visible = false; } this.wn = 1; dt = Math.min(dt, .1); const L = this.C.D.len;
      if (this.s0 !== null) { let j = s - this.s0; j -= Math.round(j / L) * L; if (Math.abs(j) > 20) this.stop(); } this.s0 = s; this.v += (v - this.v) * (1 - Math.exp(-dt * 2)); v = this.v; if (x.go !== 0 && v > .3) this.t += dt; const Tm = this.C.U.uTime.value + dt; this.puff.tick(Tm); this.sa.array.fill(0);
      if (!this.cur) { if (this.t >= this.next && v > .3) { const hub = x.hub !== undefined && x.hub > -v * 7 && x.hub < v * 14; if ((x.busy || hub) && this.wait < 25) this.wait += dt; else if (!x.busy || this.wait > 40) { const p = this.pick(s, v); if (p) { this.wait = 0; const G = this.D.gap || [135, 160]; this.next = this.t + mix(G[0], G[1], Math.random()); this.start(p.d, p.kd, p.at); } else this.next = this.t + 5; } else this.wait += dt; } }
      const c = this.cur, M = this.man; let aim = null, W = 0; if (!c && !M.on || this.far === undefined) { const w = this.C.cam.aspect > 1, b = this.C.bikeOn && w; this.far = b ? 3.6 : w ? 2.8 : this.C.bikeOn ? .8 : 0; this.big = M.r.big = b ? 1.55 : w ? 1.15 : 1; }   // 가로 화면: 아래 숫자판과 핸들에 가리지 않게 더 앞에서, 대신 크게
      if (c) { c.t += dt; const kd = c.kd; let near = 0;
        if (c.end) ; else if (kd.way === 'place') { let d = c.at.s - s; d -= Math.round(d / L) * L; const at = c.at; if (at.s > s + L / 2 || at.s < s - L / 2) at.s = s + d; c.u += dt; c.o.tick(dt, c.t, s, v, Tm); near = d < Math.max(11, v * 7.5); if (near && !c.st) { c.st = 1; c.u = 0; this.show(c); } if (c.st === 1 && d < Math.max(4.2, v * 1.6)) { c.st = 2; c.u = 0; this.met(c); } if (d < -5) c.end = 1; W = c.st && d > (kd.over ? 2.2 : kd.wide ? -4 : kd.keep !== undefined ? kd.keep : Math.max(2.6, v * 1.1)) ? 1 : 0; }
        else { if (!c.o && c.t > (this.D.lead || 8)) { c.o = kd.make(this, null); if (c.o.r) c.o.r.big = this.big; c.u = 0; } if (c.o) { c.u += dt; c.o.tick(dt, c.u, s + this.far, v, Tm); if (!c.st && c.u > (kd.way === 'fly' ? 1.4 : 1.8)) { c.st = 1; this.show(c); } if (c.st === 1 && c.u > 6.5) { c.st = 2; this.met(c); } W = c.st && c.u < kd.dur - 2.2 ? 1 : 0; if (c.u > kd.dur) c.end = 1; } }
        if (c.o && c.o.c) aim = c.o.c; if (c.end && c.o) { c.o.free(); c.o = null; } if (c.end && !M.on) { this.cur = null; if (this.o.on) this.o.on(0); } }
      if (M.on) this.walk(dt, s + this.far, v, Tm, aim); this.sh.visible = !!(c || M.on); this.sa.needsUpdate = this.sb.needsUpdate = true;
      this.hk += ((c ? 1 : 0) - this.hk) * (1 - Math.exp(-dt * 1.2)); { const k = this.hk < .01 ? 0 : this.hk, C = this.C; for (const [m, o] of this.hub) if (!k) { if (m[4] !== o) m[4] = o; } else { const q = o && o.q || (C.cam.aspect < 1 ? .33 * (C.gq || 1) : .29 / .75) * (C.bikeOn ? .55 / .7 : 1); m[4] = Object.assign({}, o, { q: Math.max(1e-6, q * (1 - k)), z: (o && o.z || 0) * (1 - k), p: (o && o.p || 0) * (1 - k) }); } }   // 거점 쪽으로 고개 돌리던 것은 볼거리가 나와 있는 동안 잠깐 쉼
      // 눈길: 볼거리 쪽을 조금 보고 조금 당겨 봄
      { const A = this.at, G = this.g, k = 1 - Math.exp(-dt * 1.7), cp = this.C.cam.position; A.w += ((W && aim ? 1 : 0) - A.w) * k; if (aim) { if (!A.p || A.w < .02) A.p = aim.slice(); else for (let i = 0; i < 3; i++) A.p[i] += (aim[i] - A.p[i]) * (1 - Math.exp(-dt * (c && c.kd.way === 'fly' ? 2.4 : 5))); } const on = A.w > .004 && A.p && !this.o.calm, o = G[4]; if (!on) { o.q = 1e-6; o.p = o.z = 0; G[0] = this.C.at(s)[0]; G[1] = -this.C.at(s)[1]; } else { const e = ss(0, 1, A.w), d = Math.hypot(A.p[0] - cp.x, A.p[2] - cp.z); G[0] = A.p[0]; G[1] = -A.p[2]; o.q = (c && (c.kd.way !== 'place' || c.kd.wide && !(c.o && c.o.one)) ? .13 : c && c.kd.turn || .30) * e; o.p = e * cl(Math.atan2(A.p[1] - cp.y, Math.max(2, d)) * .55, -.10, .17); o.z = e * (c && c.kd.zoom || .30) * (this.C.cam.aspect < 1 ? 1 : .55);   /* 작은 것은 조금 더 당겨 봄 */ } G[3] = s; }
      if (this.bt > 0) { this.bt -= dt; if (this.bt <= 0) this.say(''); else if (this.o.bub) { const p = this.p3 || (this.p3 = new T.Vector3()), q = this.spot(s + this.far + M.rel, M.x), cv = this.C.cv, w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; p.set(q.x, q.y + M.y + 1.52 * this.big, q.z).project(this.C.cam); const b = this.o.bub, bw = b.offsetWidth || 90, X = cl((p.x * .5 + .5) * w, bw / 2 + 8, w - bw / 2 - 8); b.style.transform = `translate(${(X - bw / 2).toFixed(1)}px,${Math.max(this.C.top ? this.C.top + 6 : -99, (.5 - p.y * .5) * h - (b.offsetHeight || 34) - 4).toFixed(1)}px)`; } }
    }
    show(c) { const M = this.man; M.go.wave = 0; M.go.point = 1; M.look = 'aim'; M.face = 1; M.pt = 3.4; this.say(this.tr(c.d.cue), 2.6); if (this.o.show) this.o.show(c.d); }
    met(c) { const M = this.man; if (c.kd.way === 'place' && c.o && c.o.hop) M.hopAt = 1; else M.ch = 2.2; M.face = 2; if (this.o.meet) this.o.meet(c.d); }
    walk(dt, s, v, Tm, aim) {   // 캐릭터: 왼쪽 길가에서 들어와 같이 뛰다가, 볼거리가 끝나면 손을 흔들고 나감
      const M = this.man, c = this.cur; M.mt += dt; const cam = this.C.cam, edge = r => -((r + this.far) * Math.tan(cam.fov * PI / 360) * cam.aspect + .55), r0 = M.rel, x0 = M.x, i = ss(0, 2.6, M.mt); if ((!c || c.end) && !M.out) { M.out = 1; M.go.point = 0; M.go.cheer = 0; M.go.wave = 1; M.look = 'us'; M.face = 1; }
      if (M.out) M.out += dt; const z = ss(2.2, 4.4, M.out); M.rel = mix(mix(3.1, 4.7, i) + .16 * S(M.mt * .7), 5.4, z); if (!M.out && M.mt > 2.6) { const q = this.spot(s + M.rel, M.x), p = (this.p4 || (this.p4 = new T.Vector3())).set(q.x, q.y + .8, q.z).project(cam), fx = M.fx || 0, e = p.x < -.68 ? -.68 - p.x : p.x > .60 ? .60 - p.x : fx > 0 && p.x > -.5 ? Math.max(-.5 - p.x, -fx * .5) : fx < 0 && p.x < .4 ? Math.min(.4 - p.x, -fx * .5) : 0; M.fx = cl(fx + e * dt * 14, -1.4, 3); } else if (M.mt < 1) M.fx = 0;   // 화면 왼쪽 밖으로 밀려나지 않게
      M.sx = (M.sx || 0) + ((c && c.at && c.at.side < 0 && !c.kd.over && !(c.o && c.o.one === false) && !M.out && c.t > 3 ? 1.5 : 0) - (M.sx || 0)) * (1 - Math.exp(-dt * 1.4)); const X = -.72 + M.sx + (M.fx || 0) + .05 * S(M.mt * .9); M.x = mix(mix(Math.min(-1.7, edge(3.1)), X, i), Math.min(-2.6, edge(5.4) - .2), z); M.a = ss(0, .3, M.mt); M.rv = dt ? (M.rel - r0) / dt : 0; M.turn = dt ? cl(-(M.x - x0) / dt / Math.max(1.2, v) * .8, -.7, .7) : 0;
      if (!M.out) { if (M.mt > 2.8 && M.mt < 5.4 && !(c && c.st)) { M.go.wave = 1; M.look = 'us'; M.face = 1; if (!M.hi) { M.hi = 1; const h = this.tr(this.D.hi) || []; this.say(h[Math.random() * h.length | 0] || ''); } } else if (M.mt >= 5.4 && !(c && c.st)) { M.go.wave = 0; M.look = ''; M.face = 0; M.hi = 0; } if (M.pt > 0) { M.pt -= dt; if (M.pt <= 0) { M.go.point = 0; M.look = 'us'; M.lk = 1.6; } } if (M.lk > 0) { M.lk -= dt; if (M.lk <= 0) M.look = 'aim'; } if (M.dk > 0) { M.dk -= dt; if (M.dk <= 0) { M.go.duck = 0; M.go.point = 1; M.pt = 3; } }
        if (M.ch > 0) { M.go.cheer = 1; M.go.point = 0; M.look = 'us'; M.ch -= dt; if (M.ch <= 0) { M.go.cheer = 0; M.look = 'aim'; M.face = 1; } }
        if (M.hopAt && c && c.at) { let d = c.at.s - s - M.rel; if (d < .5 + v * .24) { M.hopAt = 0; M.hop(2.9); M.go.point = 1; M.pt = .7; M.aim = [0, 1.2]; c.kick = .24; } } if (c && c.kick > 0) { c.kick -= dt; if (c.kick <= 0 && c.o) { c.o.kick = 1; M.ch = 1.8; } } }
      if (aim) { const p = this.spot(s + M.rel, M.x), dx = aim[0] - p.x, dz = aim[2] - p.z, d = Math.hypot(dx, dz); let a = Math.atan2(-dx, -dz) - p.a - (M.by || 0); a = Math.atan2(S(a), K(a)); const w = [cl(a, -1.9, 1.9), cl(Math.atan2(aim[1] - p.y - .8, Math.max(.6, d)), -.5, 1.3)]; M.aim = M.aim ? [mix(M.aim[0], w[0], 1 - Math.exp(-dt * 6)), mix(M.aim[1], w[1], 1 - Math.exp(-dt * 6))] : w; }
      M.tick(dt, s, v, Tm); this.blob(3, s + M.rel, M.x, .25 - cl(M.y * .15, 0, .1), .25 - cl(M.y * .15, 0, .1), M.a * (1 - cl(M.y, 0, .6))); if (M.out > 4.6) { M.on = false; M.hi = M.bk = M.pt = M.lk = M.dk = M.ch = 0; M.hopAt = 0; M.r.show(0); this.say(''); }
    }
  }
  Fun.load = (C, u, o) => Promise.all([C.io.json('fun.json'), new Promise((ok, no) => new T.TextureLoader().load(u, ok, undefined, no))]).then(([D, X]) => { X.colorSpace = T.NoColorSpace; X.anisotropy = 2; return new Fun(C, D, Object.assign({ face: X }, o)); });

  g.Fun = Fun;
  g.FunKit = { VS_SH, FS_SH, T, PI, cl, mix, ss, S, K, rnd, hex, NB, Geo, Rig, Man, Puff, HEAD, VP, WEAR };
})(typeof window !== 'undefined' ? window : globalThis);
