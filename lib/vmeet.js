/* 맞은편에서 달려와 응원하고 지나가는 캐릭터 (12/29). 가상 코스 풍경(lib/vcourse.js) 위, 캐릭터 몸은 lib/vfun.js 것(FunKit.Man)을 씀.
   · 화면에 그림을 붙이지 않고 길 위에 세움 → 크기·안개·햇빛·나무 그늘·가림은 풍경과 똑같이 저절로 정해짐
   · 멀리서 손을 흔들며 달려옴 → 가까이 오면 속도를 줄여 제자리에서 뛰며 만세 → 뛰어올라 손뼉 → 옆으로 지나감
   · 자리는 거리로, 동작은 '스쳐 지날 때까지 남은 시간'으로 잼 → 걷기든 자전거든 응원하는 시간이 비슷함
   · 말 = data/vr/common/meet.json (화면 말 7개). 가까이서 하는 말은 운동(walk·run·bike·hike·stair)과 구간(start·up·end)에 맞춰 고르고, 앱이 준 그 지역 말투(o.line)도 섞음
   쓰는 법  const M = await Meet.load(course, 얼굴 그림, { bub: 말풍선 칸, lang, calm, line: x => 앱 말 | null, on: 켜짐 => {}, hit: () => {} });
            매 장면 M.tick(dt, s, v, { act, busy, hub, fun: 볼거리(Fun), me: 지난번의 나 })  — course.draw() 바로 앞. 언제 나올지도 스스로 정함(auto) */
(function (g) {
  const { T, PI, cl, mix, ss, S, K, Man, Puff, VP, VS_SH, FS_SH } = g.FunKit;
  const near = v => 3.3 + cl((v - 3) * .4, 0, 1), FAR = 4.6, U0 = 2.3, U1 = .45, HIT = 1.95, LANE = -.72;   // 가까이서 응원하는 초 · 달려오는 초 · 달려오는 빠르기 · 가까이 와서의 빠르기(m/s) · 손뼉 치는 자리(m) · 길 왼쪽
  /* 비탈에서도 그림자가 길에 붙게: 땅을 길 방향으로 기운 판으로 봄(uSl = 가운데 x z · 1m 갈 때 오르는 높이 x z) */
  const VSH = VS_SH.replace('uniform float uGy;', 'uniform float uGy; uniform vec4 uSl;').replace('float hh=max(0.,w.y-uGy); w.xz-=uSun.xz/uSun.y*hh; w.y=uGy+.014;', 'float hh=max(0.,w.y-uGy-dot(uSl.zw,w.xz-uSl.xy)), tt=hh/max(.15,uSun.y-dot(uSl.zw,uSun.xz)); w-=uSun*tt; w.y+=.014;');
  class Meet {
    constructor(C, face, o = {}) {
      this.C = C; this.o = o;  this.on = false; this.M = new Man(this, face, 1); const R = this.M.r; this.R = R;
      const k = C.mk({ side: T.FrontSide, transparent: true, depthWrite: false, vertexShader: VSH, fragmentShader: FS_SH }, this.us = { uB: R.u.uB, uA: this.ushA = { value: 0 }, uGy: { value: 0 }, uSl: { value: new T.Vector4() } }); k.stencilWrite = true; k.stencilRef = 1; k.stencilFunc = T.NotEqualStencilFunc; k.stencilZPass = T.ReplaceStencilOp;
      this.h = new T.Mesh(R.m.geometry, k); this.h.frustumCulled = false; this.h.renderOrder = 0; this.h.visible = false; C.S.add(this.h);   // 해 반대쪽으로 눕는 그림자
      const q = new T.PlaneGeometry(2, 2); q.rotateX(-PI / 2); this.b = new T.Mesh(q, C.mk({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `uniform vec4 uP; varying vec2 u; varying vec3 w; void main(){ u=position.xz; w=vec3(uP.x+position.x*uP.w,uP.y+.02,uP.z+position.z*uP.w); ${VP} }`, fragmentShader: 'uniform float uK; varying vec2 u; varying vec3 w; void main(){ float a=smoothstep(1.,.1,length(u))*uK; if(a<.01) discard; gl_FragColor=vec4(.05,.045,.05,a); }' }, this.ub = { uP: { value: new T.Vector4() }, uK: { value: 0 } })); this.b.frustumCulled = false; this.b.renderOrder = 0; this.b.visible = false; C.S.add(this.b);   // 발밑
      this.puff = new Puff(this, 40); this.g = [0, 0, 0, 0, { w: [1e8, 1e9, 2e9, 3e9], q: 1e-6, p: 0, z: 0 }]; this.hub = C.gz.filter(m => !(m[4] && m[4].w && m[4].w[0] < -1e8)).map(m => [m, m[4]]); this.hk = 0; C.gz.push(this.g); this.w = 0; this.c = 0; this.next = o.first || 38; this.wait = 0; this.last = {}; this.warm = 2; R.m.visible = this.h.visible = this.b.visible = this.puff.m.visible = true;   // 첫 장면에 겉면을 미리 엮어 둠
    }
    spot(s, x) { const q = this.C.at(s), h = this.C.dir(s, 1.5); return { x: q[0] - h[1] * x, z: q[1] + h[0] * x, y: this.C.alt(s), a: Math.atan2(-h[0], -h[1]) }; }
    back(v) { return this.o.u1 !== undefined ? this.o.u1 : cl(U1 - .92 * Math.max(0, v - 2.4), -3.4, U1); }   // 가까이 와서의 빠르기: 내가 빠를수록 뒷걸음으로 뛰며 물러남 → 자전거로도 응원이 순식간에 안 끝남
    near0(v) { return (v + this.back(v)) * near(v) + HIT; }
    /* 오는 동안 내내 보이는가: 길이 굽어 화면 밖으로 나가거나 나무·난간 뒤로 숨는 자리는 피함 */
    clear(s, v) {
      const C = this.C, D1 = this.near0(v), d0 = D1 + (v + U0) * FAR; if (C.D.open && s + d0 > C.D.len - 4) return false; const lim = Math.atan(Math.tan(C.cam.fov * PI / 360) * C.cam.aspect) * .8;
      for (let t = .5; t < FAR + 2; t += .5) { const c = s + v * t, d = t < FAR ? D1 + (v + U0) * (FAR - t) : D1 - (v + this.back(v)) * (t - FAR), a = this.spot(c, 0), p = this.spot(c + d, LANE), dx = p.x - a.x, dz = p.z - a.z, L = Math.hypot(dx, dz); let w = Math.atan2(-dx, -dz) - a.a; w = Math.atan2(S(w), K(w)); if (Math.abs(w) > lim) return false; for (const q of C.pp || []) { const go = C.U.uTime.value + t; let e = q.s + go * q.v - c - d; e -= Math.round(e / C.D.len) * C.D.len; if (Math.abs(e) < 2.2 && Math.abs(q.x - LANE) < 1.1) return false; }   // 걷는 사람과 나란히 겹치는 때도 피함
        for (const q of C.tr) { const k = ((q.x - a.x) * dx + (q.z - a.z) * dz) / L; if (k > 1 && k < L && Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / L < .55) return false; } } return true;
    }
    start(s, v, force) {
      if (this.on || !force && !this.clear(s, v)) return false; const M = this.M, C1 = this.C; M.dress(this.o.suit); this.on = true; this.sk = C1.R.info.render.triangles < 110000 ? 1 : 0; this.R.big = C1.bikeOn ? 1.25 : 1; this.t = 0; this.st = 0; this.hop = 0; this.hq = null; this.d = this.near0(v) + (v + U0) * FAR; this.u = U0; this.uv = 0; this.x = LANE; this.five = 0; this.fv = 0; this.fg = 0; this.jog = U0; M.w = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; this.G = { wave: 0, cheer: 0, five: 0 }; M.go = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; M.wv = {}; M.look = ''; M.face = M.fc = 0; M.y = M.vy = 0; M.by = M.hy = M.hp = 0; M.a = 0; this.hx = 0; return true;
    }
    /* 언제: 운동한 시간으로 셈(멈춰 있으면 안 셈). 첫 번은 38초쯤, 그 뒤 앞 것이 나온 때부터 100~140초.
       문 응원·알림(busy)·깜짝 볼거리(fun)·거점(hub) 앞뒤에는 안 나오고, 풍경이 무거운 곳(삼각형 11만 2천 넘게 그리는 중 · 다가오는 동안 더 무거워질 몫을 남김)에서도 기다림 */
    auto(dt, s, v, x) {
      if (v > .4) this.c += dt; if (this.on || this.c < this.next || v < .5) return; const F = x.fun, tri = C => C.R.info.render.triangles;
      const no = x.busy || F && (F.cur || F.man.on || F.next - F.t < 13) || x.hub !== undefined && x.hub > -v * 5 && x.hub < v * 12 || tri(this.C) > 112000; if (no) { this.wait = 0; return; }
      if ((this.wait -= dt) > 0) return; this.wait = .7; const up = this.up(s); this.act = x.act === 'bike' ? 'bike' : this.C.D.tl ? 'hike' : x.act; const L = this.words(up, x.me);
      if (this.start(s, v)) { this.say0 = L; this.next = this.c + 100 + 40 * Math.random(); if (this.o.on) this.o.on(1); }
    }
    up(s) { const C = this.C, L = C.D.len, z = u => C.alt(C.D.open ? cl(u, 0, L) : (u % L + L) % L); return (z(s + 9) - z(s - 1)) / 10; }
    pick(k) { const a = (this.o.D || {})[k]; if (!a) return ''; let i = Math.random() * a.length | 0; if (a.length > 1 && i === this.last[k]) i = (i + 1) % a.length; this.last[k] = i; return a[i][this.li] || a[i][1]; }
    words(up, me) {
      const a = this.o.line ? this.o.line({ act: this.act }) || {} : {}, r = Math.random(), sec = up > .05 ? 'up' : a.p >= .85 ? 'end' : a.p <= .15 ? 'start' : ''; let near;
      if (me && Math.abs(me.d) > 4 && me.d < 160 && r < .25) near = this.pick(me.d > 0 ? 'ahead' : 'behind'); else if (sec && r < .62) near = this.pick(sec); else if (a.near && r > .72) near = a.near; else near = this.pick(this.act || 'run');
      return { far: this.pick('far'), near, hit: this.pick('hit') };
    }
    stop() { if (this.on && this.o.on) this.o.on(0); this.on = false; this.R.show(0); this.h.visible = this.b.visible = false; this.say(''); }
    say(tx, sec = 1.8) { const b = this.o.bub; this.bt = tx ? sec : 0; if (b) { if (tx) { const [m, sub] = Array.isArray(tx) ? tx : [tx]; b.textContent = m; if (sub) { const e = document.createElement('small'); e.textContent = sub; b.appendChild(e); } } b.hidden = !tx; } }
    tick(dt, s, v, x) {
      dt = Math.min(dt, .1); if (this.warm && !--this.warm) { this.R.show(0); this.h.visible = this.b.visible = this.puff.m.visible = false; } this.v = this.v === undefined ? v : this.v + (v - this.v) * (1 - Math.exp(-dt * 2)); v = this.v; if (x) this.auto(dt, s, v, x);
      if (this.on && this.s0 !== undefined) { const L = this.C.D.len; let j = s - this.s0; j -= Math.round(j / L) * L; if (Math.abs(j) > 20) this.stop(); } this.s0 = s;   // 자리가 껑충 바뀌면 치움
      const M = this.M, R1 = this.R, TR = this.h.geometry.index.count / 3, G = this.G || (this.G = {}), C = this.C, Tm = C.U.uTime.value + dt, T0 = this.say0 || this.o.say || {}; this.puff.tick(Tm);
      if (this.on) {
        this.t += dt; const left = (this.d - HIT) / Math.max(.3, v + this.u);   // 손뼉까지 남은 초
        if (!this.st && this.d < this.near0(v)) { this.st = 1; G.wave = 0; G.cheer = 1; M.face = 2; this.say(T0.near, 1.9); }
        if (this.st === 1 && left < 1.25) { this.st = 2; G.cheer = 0; G.five = 1; }
        if (this.st === 2 && left < .48 && !this.hop) { this.hop = .001; M.go.duck = .35; }   // 살짝 앉았다가
        if (this.hop) { this.hop += dt; if (this.hop > .16) M.go.duck = 0; if (this.hop > .16 && this.hop < .26) { M.y = Math.max(M.y, .001); M.vy += 25 * dt; } }   // 발을 밀며 뛰어오름
        if (this.st === 2 && this.d < HIT) { this.st = 3; const p = this.hp = new T.Vector3(-.203, .24, 0).applyMatrix4(this.R.B[5]); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, q = this.spot(s, 0), c = K(q.a), n = S(q.a), r = .75 + .45 * Math.random(), k = i % 3; this.puff.add(Tm, [p.x, p.y, p.z], [K(a) * r * c - v * n * .8, S(a) * r + .25, -K(a) * r * n - v * c * .8], .5 + .25 * Math.random(), k ? [1, .86, .35] : [1, 1, 1], 1); } this.say(T0.hit, .9); if (this.o.hit) this.o.hit(); }
        if (this.st === 3 && this.d < HIT - .8) G.five = 0;
        if (!this.st) { if (this.t > .7 && !this.hi) { this.hi = 1; G.wave = 1; this.say(T0.far, 2.2); } if (this.t > 3.6) G.wave = 0; if (this.t > 3.0) M.face = 1; }
        { const st = dt * 4.5, to = (x, t) => x + cl(t - x, -st, st); M.go.wave = to(M.go.wave, G.wave); M.go.cheer = to(M.go.cheer, G.cheer); this.fg = to(this.fg, G.five); }   // 팔은 0.2초에 걸쳐 바뀌기 시작 → 툭 튀지 않음
        // 속도: 달려오다가 가까이에서 천천히 줄임
        const to = this.st === 1 || this.st === 2 ? this.back(v) : this.st === 3 ? 1.5 : U0; this.uv += (6 * 6 * (to - this.u) - 12 * this.uv) * Math.min(dt, .034); this.u += this.uv * Math.min(dt, .034); this.d -= (v + this.u) * dt; this.hx += ((this.st ? 1 : 0) - this.hx) * (1 - Math.exp(-dt * 3)); M.go.run = this.st ? .5 : 1;
        this.x = LANE + .08 * this.hx; M.a = ss(0, 1.0, this.t); M.x = this.x; M.rel = this.d; M.rv = 0; M.turn = 0;
        // 고개와 몸은 우리 쪽을 봄: 마주 선 각도에서 우리 눈까지의 각
        const p = this.spot(s + this.d, this.x), e = this.spot(s, 0), yaw = p.a + PI; let a = Math.atan2(-(e.x - p.x), -(e.z - p.z)) - yaw; a = Math.atan2(S(a), K(a)); const L = Math.hypot(e.x - p.x, e.z - p.z), pit = Math.atan2(e.y + 1.62 - p.y - .98 * (this.R.big || 1) - M.y, L); M.look = 'aim'; M.aim = [cl(a, -.9, .9), cl(pit, -.2, .5)]; M.turn = cl(a, -.6, .6) * .55 * this.hx;
        M.tick(dt, s, mix(this.u, Math.max(this.u, 1.95), this.hx), Tm);
        // 손뼉: 왼손(우리 쪽)을 앞으로 높이. 손을 흔들거나 만세일 때는 손바닥이 앞을 봄
        this.fv += (9 * 9 * (this.fg - this.five) - 18 * this.fv) * Math.min(dt, .034); this.five += this.fv * Math.min(dt, .034); const f = cl(this.five, 0, 1), E = this.R.e, W = M.w; const m3 = (i, x, y, z, w) => E[i].set(mix(E[i].x, x, w), mix(E[i].y, y, w), mix(E[i].z, z, w));
        m3(3, 2.55, 0, -.16, f); m3(4, .12, 0, 0, f); E[5].set(0, mix(0, 1.45, Math.max(f, W.wave, W.cheer)), 0); E[8].set(0, mix(0, -1.45, W.cheer), 0);
        this.R.put(s + this.d, this.x, M.y, PI + M.by, 1.06); this.R.pose(); this.R.show(M.a); this.us.uGy.value = p.y; { const gr = this.up(s + this.d), h = C.dir(s + this.d, 1.5); this.us.uSl.value.set(p.x, p.z, h[0] * gr, h[1] * gr); } this.b.visible = M.a > .01; { const f = C.R.info.render.triangles - (this.h.visible ? TR : 0); this.sk = cl(this.sk + (f < 113000 ? dt * 3 : f > 114000 ? -dt * 12 : 0), 0, 1); this.h.visible = this.b.visible && this.sk > 0; this.ushA.value = Math.min(R1.u.uA.value, this.sk); }   /* 풍경이 12만에 가까운 곳에서는 그림자부터 뺌 */ this.ub.uP.value.set(p.x, p.y, p.z, .27); this.ub.uK.value = .5 * M.a * (1 - cl(M.y * 1.8, 0, .7));
        if (this.d < -2.5) { this.stop(); this.hi = 0; if (this.o.end) this.o.end(); }
        this.p = [p.x, p.y + .85, p.z];
      }
      { // 눈길: 멀 때 조금 당겨 보고, 스칠 때는 살짝 따라 봄
        const G1 = this.g, o = G1[4], cp = C.cam.position, k = 1 - Math.exp(-dt * 1.8), D1 = this.near0(v); this.w += ((this.on && this.t > .6 && this.d > .6 ? 1 : 0) - this.w) * k; this.z = (this.z || 0) + ((this.on && this.t > .6 && this.d > D1 * .55 ? 1 : 0) - (this.z || 0)) * (1 - Math.exp(-dt * 1.3)); const on = this.w > .004 && this.p && !this.o.calm; if (!on) o.w = [1e8, 1e9, 2e9, 3e9]; else { const g1 = Math.max(.02, ss(0, 1, this.w)); G1[0] = this.p[0]; G1[1] = -this.p[2]; o.w = [-this.w, 1 - this.w, 1e8, 1e9]; o.q = .15; o.z = Math.min(.26, .26 * ss(0, 1, this.z) / g1); o.p = 0; } G1[3] = s;
        /* 거점·호수 쪽으로 고개 돌리던 것은 오는 동안 잠깐 쉼 → 화면 밖으로 지나가지 않게 */
        this.hk += ((this.on && this.d > 0 ? 1 : 0) - this.hk) * (1 - Math.exp(-dt * 1.6)); if (this.hk < .01) { if (this.hz) { for (const [m, q] of this.hub) m[4] = q; this.hz = 0; } } else { this.hz = 1; const a = C.cam.aspect < 1 ? .33 * (C.gq || 1) : .29 / .75, e = 1 - this.hk; for (const [m, q] of this.hub) m[4] = Object.assign({}, q, { q: Math.max(1e-6, (q && q.q || a * (C.bikeOn ? .55 / .7 : 1)) * e), z: (q && q.z || 0) * e, p: (q && q.p || 0) * e }); } }
      if (this.bt > 0) { this.bt -= dt; if (this.bt <= 0) this.say(''); else if (this.o.bub) { const p = this.p3 || (this.p3 = new T.Vector3()), q = this.spot(s + Math.max(this.d, .9), this.x), cv = C.cv, w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; if (this.st === 3 && this.hq) p.copy(this.hq); else (this.st === 3 ? p.copy(this.hp).setY(this.hp.y + .12) : p.set(q.x, q.y + M.y + 1.50 * (this.R.big || 1), q.z)).project(C.cam); if (this.st === 3) this.hq = this.hq || p.clone(); const b = this.o.bub, z = cl(1.12 - this.d * .016, .72, 1), bw = b.offsetWidth || 90, X = cl((p.x * .5 + .5) * w, bw / 2 + 8, w - bw / 2 - 8), Y = Math.max(70, (.5 - p.y * .5) * h - 6); b.style.transformOrigin = '50% 100%'; b.style.transform = `translate(${(X - bw / 2).toFixed(1)}px,${(Y - (b.offsetHeight || 34) - 4).toFixed(1)}px) scale(${z.toFixed(3)})`; } }
    }
  }
  Meet.load = (C, face, o) => C.io.json('meet.json').catch(() => null).then(J => { const M = new Meet(C, face, Object.assign({ D: J && J.say }, o)); M.li = J ? Math.max(0, J.lang.indexOf(o.lang)) : 0; if (J && !J.lang.includes(o.lang)) M.li = 1; return M; });
  g.Meet = Meet;
})(typeof window !== 'undefined' ? window : globalThis);
