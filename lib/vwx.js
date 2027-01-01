/* 계절과 날씨 (12/31): 모든 3D 길에 쓰는 한 벌. 누를 때만 받음
   · Season.at(표, 시각)  코스의 계절표에서 오늘 쓸 판을 고름(한국 날짜). 표에 없는 날은 null → 그 코스의 기본 판
   · Season.wrap(io, 판, 받는 법)  달라진 그림과 자료만 그 판 폴더에서 받게 함. 나무 자리·길·구조물은 기본 판 것을 그대로 읽음 → 기본 판을 고치면 계절 판도 따라 고쳐짐
   · new Weather(course).set({ k: 'snow'|'rain'|'cloud'|'fog'|'clear', f: 세기 0~1, cold })  하늘·빛·바닥(lib/vcourse.js 의 uSn uOv uWt)과 떨어지는 눈·비
   · 매 장면 tick(흐른 초). 눈과 비는 점과 선이라 삼각형 수가 늘지 않음 */
(function (g) {
  const T = g.THREE, un = b => { const s = atob(b), o = new Uint8Array(s.length); for (let i = 0; i < o.length; i++) o[i] = s.charCodeAt(i); return new Int16Array(o.buffer); }, en = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const kst = t => { const d = new Date((t || Date.now()) + 9 * 3600e3); return { md: (d.getUTCMonth() + 1) * 100 + d.getUTCDate(), day: Math.floor(d.getTime() / 864e5), h: d.getUTCHours() }; };   // 폰이 어느 나라에 있든 한국 날짜
  const Season = {
    kst, at(L, t) { const m = kst(t).md; return (L || []).find(s => s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to) || null; },
    apply(D, S) {   // 나무 종류를 계절 종류로 바꿈. 키는 그대로 두려고 크기를 종류의 키로 나눔
      const old = D.sz, sw = (b, w, k, M) => { const a = un(b); for (let i = 0; i < a.length; i += w) { const o = a[i + k], q = M && M[o]; if (!q) continue; const n = q[(i / w * 7 + (i / w >> 3)) % q.length]; a[i + k + 1] = Math.max(35, Math.min(175, Math.round(a[i + k + 1] * old[o] / S.sz[n]))); a[i + k] = n; } return en(a); };
      if (S.mp) D.trees = sw(D.trees, 6, 2, S.mp); if (S.mh && D.hill) D.hill = sw(D.hill, 5, 3, S.mh); if (S.sp && D.sp) D.sp.forEach(p => { p[0] = S.sp[p[0]] || p[0]; });
      for (const k in S) if (!['mp', 'mh', 'sp', 'fun'].includes(k)) D[k] = S[k]; return D; },
    /* own: 판 폴더에서 받을 것, base: 코스의 맨 처음 폴더 것을 쓸 것 */
    wrap(io, S, get) { const own = S.own || [], b = S.base || []; const j = io.json, t = io.tex, sj = get.json(S.dir + '/' + (S.js || 'sea.json'));
      return { json: u => b.includes(u) ? get.json(S.src + '/' + u) : u === 'course.json' ? Promise.all([j(u), sj]).then(([D, s]) => Season.apply(D, s)) : u === 'fun.json' ? Promise.all([j(u), sj]).then(([F, s]) => { if (s.fun) F.list = F.list.filter(d => !s.fun.includes(d.id)); return F; }) : j(u), tex: u => own.includes(u) ? get.tex(S.dir + '/' + u) : b.includes(u) ? get.tex(S.src + '/' + u) : t(u) }; }
  };
  class Weather {
    constructor(C) { this.C = C; this.U = C.U; this.k = 'clear'; this.f = 0; this.on = {}; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.fg = this.U.uFg.value; this.hz = this.U.uHaze.value.clone(); this.a = 0; }
    /* first: 처음 여는 때는 바로 그 날씨로, 아니면 몇 초에 걸쳐 바뀜 */
    set(o, first) { const k = this.k = o.k, f = o.f === undefined ? .7 : o.f; this.f = k === 'snow' || k === 'rain' ? f : 0;
      this.w = k === 'snow' ? [.62 + .34 * f, .92, 0] : k === 'rain' ? [0, .95, 1] : k === 'fog' ? [o.lie || 0, .9, .2] : k === 'cloud' ? [o.lie || 0, .72, 0] : [o.lie || 0, 0, 0];   // lie: 지금은 안 오지만 남아 있는 눈
      this.fq = k === 'snow' ? 620 - 380 * f : k === 'rain' ? 800 - 300 * f : k === 'fog' ? 95 : this.fg; if (this.fq > this.fg) this.fq = this.fg; if (this.f) this.make(k); if (first) { this.v = this.w.slice(); this.a = 1; this.fn = this.fq; this.put(); } return this; }
    make(k) { if (this.on[k]) return; const S = k === 'snow', n = S ? 2200 : 1100, p = new Float32Array(n * (S ? 1 : 2) * 3), e = new T.BufferGeometry(), q = []; for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random(), Math.random()]; if (S) { p.set(a.slice(0, 3), i * 3); q.push(a[3], 0); } else { p.set(a.slice(0, 3), i * 6); p.set(a.slice(0, 3), i * 6 + 3); q.push(a[3], 0, a[3], 1); } } e.setAttribute('position', new T.BufferAttribute(p, 3)); e.setAttribute('q', new T.Float32BufferAttribute(q, 2));
      const U = { uCam: this.U.uCam, uT: { value: 0 }, uA: { value: 0 }, uP: { value: 800 }, uV: { value: new T.Vector3() } };
      const m = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: 'attribute vec2 q; uniform vec3 uCam,uV; uniform float uT,uA,uP; varying float a; void main(){ ' + (S ?
        'vec3 B=vec3(17.,11.,17.); float s=.75+.6*q.x; vec3 p=position*B; p.y-=uT*1.05*s; p.x+=sin(uT*(.6+q.x)+q.x*40.)*.35+uT*.35; p.z+=cos(uT*(.5+q.x*.7)+q.x*17.)*.30; p=mod(p-uCam,B)-B*.5+uCam; vec4 v=viewMatrix*vec4(p,1.); float d=-v.z; gl_Position=projectionMatrix*v; float r=uP*(.020+.030*q.x)/max(d,.3); gl_PointSize=clamp(r,1.6,26.); a=uA*(1.-smoothstep(6.8,8.6,length(p.xz-uCam.xz)))*smoothstep(.45,1.3,d)*min(1.,r/1.8)*step(q.x*.999,uA*1.6)*(r>14.?.55:.95); }' :
        'vec3 B=vec3(15.,10.,15.); vec3 p=position*B; float s=9.+3.*q.x; p.y-=uT*s; p.x+=uT*.8; p=mod(p-uCam,B)-B*.5+uCam; float r=length(p.xz-uCam.xz); p+=q.y*vec3(-.8,s,0.)*.034; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); a=uA*(1.-smoothstep(5.8,7.4,r))*smoothstep(.7,1.6,r)*mix(.16,.62,q.y)*step(q.x*.999,uA*1.5); }'),
        fragmentShader: 'varying float a; void main(){ ' + (S ? 'float d=length(gl_PointCoord-.5); float k=1.-smoothstep(.18,.5,d); if(a*k<.01) discard; gl_FragColor=vec4(.97,.98,1.,a*k); }' : 'if(a<.01) discard; gl_FragColor=vec4(.80,.86,.93,a); }') });
      const o = new (S ? T.Points : T.LineSegments)(e, m); o.frustumCulled = false; o.renderOrder = 8; this.C.S.add(o); this.on[k] = { o, U }; }
    put() { const U = this.U, [s, o, w] = this.v; U.uSn.value = s; U.uOv.value = o; U.uWt.value = w; U.uFg.value = this.fn === undefined ? this.fg : this.fn; const h = this.k === 'rain' ? [.70, .74, .79] : [.82, .85, .89]; U.uHaze.value.setRGB(...['r', 'g', 'b'].map((c, i) => this.hz[c] + (h[i] - this.hz[c]) * o)); if (!this.C.D.br && this.C.Q < 2) U.uD.value = o > .6 ? 0 : 1;   // 흐린 날엔 나무 그림자 무늬가 없음
      for (const k in this.on) { const x = this.on[k]; x.U.uA.value = k === this.k ? this.a * (.45 + .55 * this.f) : 0; x.o.visible = k === this.k && this.a > .01; } }
    /* 지금 떨어지는 중이면 true → 서 있을 때도 잠깐 더 그림 */
    tick(dt) { let ch = false; for (let i = 0; i < 3; i++) { const d = this.w[i] - this.v[i]; if (Math.abs(d) > .002) { this.v[i] += d * Math.min(1, dt / (i ? 2.5 : 8)); ch = true; } else this.v[i] = this.w[i]; } if (this.fn === undefined) this.fn = this.fg; if (Math.abs(this.fq - this.fn) > .5) { this.fn += (this.fq - this.fn) * Math.min(1, dt / 3); ch = true; } if (this.f && this.a < 1) { this.a = Math.min(1, this.a + dt / 3); ch = true; } if (!this.f && this.a > 0) this.a = Math.max(0, this.a - dt / 2);
      const x = this.on[this.k]; if (x) { x.U.uT.value += dt; x.U.uP.value = (this.C.ph || 800) / (2 * Math.tan(this.C.cam.fov * Math.PI / 360)); } if (ch || x || this.v[1] > .6 && this.U.uD.value) this.put(); return !!this.f; }
  }
  g.Season = Season; g.Weather = Weather;
})(window);
