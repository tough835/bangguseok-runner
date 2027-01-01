/* 맞은편에서 달려와 응원하고 지나가는 캐릭터 (12/29). 가상 코스 풍경(lib/vcourse.js) 위, 캐릭터 몸은 lib/vfun.js 것(FunKit.Man)을 씀.
   · 화면에 그림을 붙이지 않고 길 위에 세움 → 크기·안개·햇빛·나무 그늘·가림은 풍경과 똑같이 저절로 정해짐
   · 멀리서 손을 흔들며 달려옴 → 가까이 오면 속도를 줄여 제자리에서 뛰며 만세 → 뛰어올라 손뼉 → 옆으로 지나감
   · 자리는 거리로, 동작은 '스쳐 지날 때까지 남은 시간'으로 잼 → 걷기든 자전거든 응원하는 시간이 비슷함
   · 말 = data/vr/common/meet.json (화면 말 7개). 가까이서 하는 말은 운동(walk·run·bike·hike·stair)과 구간(start·up·end)에 맞춰 고르고, 앱이 준 그 지역 말투(o.line)도 섞음
   쓰는 법  const M = await Meet.load(course, 얼굴 그림, { bub: 말풍선 칸, lang, calm, line: x => 앱 말 | null, on: 켜짐 => {}, hit: () => {} });
   · 두 차로 찻길(코스 자료의 hy, 2027-01-01): 자전거를 타고 건너편 차로로 마주 오며 응원함. 처음부터 끝까지 중앙선을 안 넘음. 내가 자전거면 뒤에서 와 나란히 달리는 것도 내 차로 안에서만
            매 장면 M.tick(dt, s, v, { act, busy, hub, fun: 볼거리(Fun), me: 지난번의 나 })  — course.draw() 바로 앞. 언제 나올지도 스스로 정함(auto) */
(function (g) {
  const { T, PI, cl, mix, ss, S, K, Man, Puff, VP, VS_SH, FS_SH } = g.FunKit;
  const near = v => 3.3 + cl((v - 3) * .4, 0, 1), ROAD = { FAR: 4.6, U0: 2.3, U1: .45, HIT: 1.95, LANE: -.72, OUT: 1.5, slow: .5 };   // 가까이서 응원하는 초 · 달려오는 초 · 달려오는 빠르기 · 가까이 와서의 빠르기(m/s) · 손뼉 치는 자리(m) · 길 왼쪽
  /* 비탈에서도 그림자가 길에 붙게: 땅을 길 방향으로 기운 판으로 봄(uSl = 가운데 x z · 1m 갈 때 오르는 높이 x z) */
  const VSH = VS_SH.replace('uniform float uGy;', 'uniform float uGy; uniform vec4 uSl;').replace('float hh=max(0.,w.y-uGy); w.xz-=uSun.xz/uSun.y*hh; w.y=uGy+.014;', 'float hh=max(0.,w.y-uGy-dot(uSl.zw,w.xz-uSl.xy)), tt=hh/max(.15,uSun.y-dot(uSl.zw,uSun.xz)); w-=uSun*tt; w.y+=.014;');
  /* 산 차림: 챙 모자, 배낭과 어깨끈, 등산화, 오른손 스틱. 얼굴은 그대로(모자는 이마 위에 얹음) */
  const HIKE = { boot: [.40, .25, .15], add(G) {
    const hat = [.93, .80, .55], band = [.36, .22, .14], bag = [.86, .36, .16], dk = [.20, .17, .17], met = [.70, .72, .75], up = [0, 0, 1], H = { b: [2, 2, 0] }, C = { b: [1, 1, 0] };
    const ring = (R, col, cap) => G.loft(R.map(([y, x, z, o]) => ({ c: [0, y, o], rx: x, ry: z, b: H.b })), up, { n: 20, col, cap });
    ring([[1.196, .262, .268, .040], [1.176, .246, .252, .036], [1.180, .190, .194, .026]], hat, 0); ring([[1.176, .194, .198, .026], [1.214, .188, .191, .026]], band, 0); ring([[1.212, .187, .190, .026], [1.290, .174, .177, .026], [1.350, .142, .145, .028], [1.375, .085, .087, .028]], hat, .10);   // 챙(살짝 말림) · 띠 · 꼭대기. 앞머리 위에 얹어 얼굴을 안 가림
    G.ball([0, .520, .165], [.128, .135, .082], { b: 1, col: bag, nu: 12, nv: 8, sq: 3 }).ball([0, .480, .235], [.082, .066, .030], { b: 1, col: [.70, .27, .12], nu: 8, nv: 5, sq: 3 });   // 배낭과 앞주머니
    G.loft([[-.135, 0], [.135, 0]].map(([x]) => ({ c: [x, .668, .165], rx: .040, ry: .040, b: C.b })), [0, 1, 0], { n: 8, col: [.24, .46, .40], cap: .3 });   // 깔개
    for (const s of [-1, 1]) G.loft([[.092, .640, .082], [.094, .660, .020], [.094, .640, -.058], [.096, .585, -.100], [.108, .500, -.106], [.132, .430, -.066]].map(([x, y, z]) => ({ c: [s * x, y, z], rx: .017, ry: .010, b: C.b })), [s, 0, .01], { n: 6, col: dk });   // 어깨끈
    G.loft([[.405, .013], [.385, .019], [.300, .018], [.285, .012]].map(([y, r]) => ({ c: [.203, y, -.004], rx: r, ry: r, b: [8, 8, 0] })), up, { n: 7, col: [.13, .13, .14] });   // 스틱 손잡이
    G.loft([[.29, .0095], [-.105, .0080], [-.145, .004]].map(([y, r]) => ({ c: [.203, y, -.004], rx: r, ry: r, b: [8, 8, 0] })), up, { n: 6, col: met }); G.loft([[-.092, .030], [-.102, .030]].map(([y, r]) => ({ c: [.203, y, -.004], rx: r, ry: r, b: [8, 8, 0] })), up, { n: 8, col: [.13, .13, .14] });
  } };
  /* 자전거: 같은 길을 자전거로 가는 이에게는 뒤에서 따라와 앞에서 나란히 달리며 돌아보고 응원한 뒤 앞서 감.
     관절 15 몸체 · 16 앞바퀴 · 17 뒷바퀴 · 18 크랭크. 앞 = -z, 크기는 캐릭터 몸에 맞춘 작은 자전거 */
  const BK = { bb: [.185, .02], fw: [.170, -.300], rw: [.170, .275], r: .170, cr: .065, sad: [.425, .105], bar: [.560, -.175] };
  const RIDE = { boot: null, J: [[-1, [0, 0, 0]], [-1, [0, BK.fw[0], BK.fw[1]]], [-1, [0, BK.rw[0], BK.rw[1]]], [-1, [0, BK.bb[0], BK.bb[1]]]], add(G) {
    const body = [.93, .30, .20], dk = [.13, .13, .15], met = [.74, .76, .80], F = [15, 15, 0], up = [1, 0, 0], bar = (a, b, r, col, j = F, n = 6) => G.loft([{ c: a, rx: r, ry: r, b: j }, { c: b, rx: r, ry: r, b: j }], Math.abs(b[0] - a[0]) > .1 ? [0, 1, 0] : up, { n, col, cap: .4 });
    const bb = [0, BK.bb[0], BK.bb[1]], hd = [0, .465, -.205], h2 = [0, .400, -.225], st = [0, .385, .092];
    bar(bb, h2, .017, body); bar(bb, st, .015, body); bar([0, .372, .088], [0, .440, -.212], .015, body); bar(hd, [0, .372, -.234], .019, body); bar(st, [0, .418, .102], .011, met); bar(hd, [0, BK.bar[0], -.185], .012, dk); bar([-.185, BK.bar[0], BK.bar[1]], [.185, BK.bar[0], BK.bar[1]], .011, dk);
    for (const x of [-1, 1]) { bar([x * .020, BK.bb[0], .03], [x * .032, BK.rw[0], BK.rw[1]], .009, body); bar([x * .016, .372, .096], [x * .032, BK.rw[0], BK.rw[1]], .008, body); bar([x * .026, .375, -.234], [x * .032, BK.fw[0], BK.fw[1]], .011, dk); bar([x * .150, BK.bar[0], BK.bar[1]], [x * .215, BK.bar[0], BK.bar[1]], .016, [.93, .72, .20]); }
    G.ball([0, .430, .110], [.052, .018, .080], { b: 15, col: dk, nu: 8, nv: 5 }).ball([0, .365, .150], [.020, .020, .010], { b: 15, col: [1, .12, .08], nu: 6, nv: 4 });   // 안장 · 뒤 빨간 등
    for (const [j, [y, z]] of [[16, BK.fw], [17, BK.rw]]) { const N = 18, R = []; for (let i = 0; i <= N; i++) { const a = i / N * PI * 2; R.push({ c: [0, y + S(a) * (BK.r - .016), z + K(a) * (BK.r - .016)], rx: .016, ry: .016, b: [j, j, 0], col: dk }); } G.loft(R, up, { n: 5, cap: 0 }); for (let i = 0; i < 4; i++) { const a = i / 4 * PI; G.loft([{ c: [0, y + S(a) * .15, z + K(a) * .15], rx: .004, ry: .004, b: [j, j, 0] }, { c: [0, y - S(a) * .15, z - K(a) * .15], rx: .004, ry: .004, b: [j, j, 0] }], up, { n: 3, col: met, cap: 0 }); } G.ball([0, y, z], [.036, .020, .020], { b: j, col: met, nu: 6, nv: 4 }); }
    const c = [18, 18, 0]; G.ball(bb, [.034, .042, .042], { b: 18, col: met, nu: 8, nv: 4 }); for (const x of [-1, 1]) { bar([x * .040, BK.bb[0], BK.bb[1]], [x * .046, BK.bb[0] - x * BK.cr, BK.bb[1]], .009, met, c, 5); bar([x * .046, BK.bb[0] - x * BK.cr, BK.bb[1]], [x * .125, BK.bb[0] - x * BK.cr, BK.bb[1]], .013, dk, c, 5); }
  } };
  const cast = (C, R, us) => { const k = C.mk({ side: T.FrontSide, transparent: true, depthWrite: false, vertexShader: VSH, fragmentShader: FS_SH }, us); k.stencilWrite = true; k.stencilRef = 1; k.stencilFunc = T.NotEqualStencilFunc; k.stencilZPass = T.ReplaceStencilOp; const h = new T.Mesh(R.m.geometry, k); h.frustumCulled = false; h.renderOrder = 0; h.visible = false; C.S.add(h); return h; };
  /* 두 마디 팔다리: 어깨·엉덩이에서 (앞 f, 위 y) 자리로. 첫 마디 각과 굽힘 */
  const ik2 = (f, y, a, b) => { const D = cl(Math.hypot(f, y), Math.abs(a - b) + .004, a + b - .002); return [Math.atan2(f, -y), Math.acos(cl((a * a + D * D - b * b) / (2 * a * D), -1, 1)), PI - Math.acos(cl((a * a + b * b - D * D) / (2 * a * b), -1, 1))]; };
  class Rider {
    constructor(mt, face) { this.mt = mt; this.C = mt.C; this.M = new Man(this, face, 1, RIDE); this.on = false; this.rs = this.C.D.bk && !this.C.D.hy ? 1 : 0;   /* 가운데 줄이 있는 자전거길: 같은 쪽으로 가는 이는 오른쪽 */ this.R = this.M.r; this.R.big = 1.25; this.us = { uB: this.R.u.uB, uA: { value: 0 }, uGy: { value: 0 }, uSl: { value: new T.Vector4() } }; this.h = cast(this.C, this.R, this.us); this.tri = this.R.m.geometry.index.count / 3; this.R.m.visible = this.h.visible = true; this.warm = 2; }
    spot(s, x) { return this.mt.spot(s, x); }
    clear(s, v) { const C = this.C, L = C.D.len; if (C.D.open && s + v * 13 + 40 > L) return false; for (const q of C.pp || []) for (let t = 1; t < 9; t += .5) { const go = C.U.uTime.value + t; let e = q.s + go * q.v - s - v * t - 5.5; e -= Math.round(e / L) * L; if (Math.abs(e) < 2.5 && Math.abs(q.x - (this.rs ? .9 : -.55)) < 1) return false; } return true; }
    /* 두 차로 길: 건너편 차로로 마주 옴(op). 오는 동안 내내 화면 안에 있는 자리에서만 시작 */
    opStart(s, v, x) {
      if (this.on) return false; const C = this.C, L = C.D.len, U = 5, near = (v + 1.7) * 2 + 3.2, D = near + (v + U) * 3, yc = C.D.hy, H = x.hike; if (!H || !H.free || H.hit(1) || s + D + 8 > L || !H.free(s + v * 2 - 20, s + D + 14)) return false;
      const lim = Math.atan(Math.tan(C.cam.fov * PI / 360) * C.cam.aspect) * .95, X = yc - 1.14; for (let t = 0; t < 5; t += .45) { const d = t < 3 ? D - (v + U) * t : near - (v + 1.7) * (t - 3), c = s + v * t, a = this.mt.spot(c, 0), p = this.mt.spot(c + d, X), w = Math.atan2(-(p.x - a.x), -(p.z - a.z)) - a.a; if (d > 9 && Math.abs(Math.atan2(S(w), K(w))) > lim) return false; }
      this.start(s, v, 1); this.op = 1; this.R.big = 1.35; this.d = D; this.nr = near; this.u = U; this.x = X; this.sayF = 0; return true;
    }
    start(s, v, sure) { if (this.on || !sure && !this.clear(s, v)) return false; const M = this.M; M.dress(this.mt.o.suit); this.op = 0; this.R.big = 1.25; this.on = true; this.hv = this.ct = 0; this.cf = undefined; this.t = 0; this.d = -3.4; this.u = v; this.x = -1.25; this.fa = 0; this.wv = 0; this.ch = 0; this.hy = 0; this.cr = this.cr || 0; this.wh = 0; this.sk = 1; this.ln = 0; M.face = M.fc = 1; M.a = 0; return true; }
    stop() { this.on = false; this.R.show(0); this.h.visible = false; }
    tick(dt, s, v, Tm, say) {
      if (this.warm && !--this.warm) { this.R.show(0); this.h.visible = false; } if (!this.on) return; const M = this.M, R = this.R, E = R.e, o = R.o, C = this.C, t = this.t += dt, k = q => 1 - Math.exp(-dt * q), ez = (a, b, q) => a + (b - a) * k(q);
      // 자리: 뒤에서 따라붙어 2.6초쯤 앞 5m, 그대로 나란히, 7초부터 앞서 감
      const op = this.op, yl = C.D.hy; let D, go; if (op) { const to = this.d < this.nr + 3 && this.d > 1.5 ? 1.7 : 5; this.u += cl(to - this.u, -4.2 * dt, 2.6 * dt); D = this.d -= (v + this.u) * dt; go = this.u; } else { D = this.d = t < 7 ? mix(-3.4, 5.2, ss(0, 2.8, t)) + .25 * S(t * 1.3) * ss(3, 4, t) : 5.2 + 1.6 * (t - 7) ** 2 * (1 + .12 * v); this.x = yl ? Math.max(yl + 1.02, mix(-1.25, -.62, ss(1.4, 3.2, t))) : mix(-1.25, -.62, ss(1.4, 3.2, t)); if (this.rs) this.x = mix(1.2, .88, ss(1.4, 3.2, t)); go = v + (t < 7 ? 1.2 : 3); }   /* hy: 내 차로 안에서만 */ M.a = op ? ss(0, .7, t) : ss(0, .3, t) * (1 - (this.hv ? ss(9, 16, D) : ss(42, 60, D))); if (this.ct) M.a *= (this.cf = Math.max(0, (this.cf === undefined ? 1 : this.cf) - dt * 4)); if (op ? D < -4 || this.cf === 0 : D > (this.hv ? 16 : 60) || this.cf === 0) { this.stop(); return 1; }
      const nr = op && D < this.nr, back = op ? 0 : t > 1.9 && t < 6.7 ? 1 : 0, wave = op ? t > .5 && !nr ? 1 : 0 : t > 1.9 && t < 3.9 ? 1 : 0, cheer = op ? nr && D > .5 ? 1 : 0 : t > 4.2 && t < 6.3 ? 1 : 0; this.wv = ez(this.wv, wave, 6); this.ch = ez(this.ch, cheer, 6); this.hy = ez(this.hy, back, 4.5); M.face = op ? nr ? 2 : 1 : t > 3.9 ? 2 : 1; M.fc = ez(M.fc, M.face, 7); { const f0 = Math.min(1, Math.floor(M.fc)); M.u.uE.value.set(f0, cl(M.fc - f0, 0, 1)); }
      if (this.ln < 1 && t > (op ? .7 : 2.3)) { this.ln = 1; say(0, 1.9); } if (this.ln < 2 && (op ? nr : t > 4.2)) { this.ln = 2; say(1, 2.2); }
      // 바퀴와 페달: 간 거리만큼 구르고, 발은 페달에 붙어 있음
      const K1 = 1.06 * R.big; this.wh -= go * dt / (BK.r * K1); this.cr -= dt * cl(go * .95, 3, 9.5); E[16].set(this.wh, 0, 0); E[17].set(this.wh, 0, 0); E[18].set(this.cr, 0, 0); const sw = .035 * S(this.cr), up = .02 * this.ch; for (let i = 0; i < 15; i++) { o[i].set(0, 0, 0); E[i].set(0, 0, 0); }
      const lean = .34 - .14 * this.ch, hy = BK.sad[0] + .035 + up, hz = BK.sad[1] - .02; o[0].set(sw * .25, hy - .38, hz); E[0].set(-.10, 0, sw); const mr = this.rs ? -1 : 1; E[1].set(-lean + .10, -.34 * this.hy * mr, -sw * .6);
      for (const [j, x] of [[9, -1], [12, 1]]) { const a = this.cr + (x < 0 ? 0 : PI), py = BK.bb[0] + BK.cr * K(a) + .062, pz = BK.bb[1] + BK.cr * S(a), f = hz - pz, y = py + .0 - (hy - .025), [th, al, be] = ik2(f, y, .14, .13); E[j].set(th + al + .10, 0, x * -.03); E[j + 1].set(-be, 0, 0); E[j + 2].set(be - al - th - .12 + .18 * S(a), 0, 0); }
      // 팔: 손잡이를 잡음. 왼손은 흔들고, 응원할 때는 주먹을 쥐어 올림
      const ty = -.34 * this.hy * mr, ca = K(lean), sa = S(lean); for (const [j, x] of [[3, -1], [6, 1]]) { const sx = x * .165, r = .13; let sy = hy + .09 + r * ca + .0, sz = hz - r * sa - (.0); const px = sx * K(ty), dz = sx * -S(ty); sz += dz; const f = sz - BK.bar[1] - .01, y = BK.bar[0] + .035 - sy, [th, al, be] = ik2(f, y, .132, .150); E[j].set(th - al + lean, -ty, x * .10); E[j + 1].set(be, 0, x * -.05); E[j + 2].set(-.35, 0, 0); }
      const m3 = (i, x, y, z, w) => E[i].set(mix(E[i].x, x, w), mix(E[i].y, y, w), mix(E[i].z, z, w)), wv = S(t * 11); m3(3, .25, 0, (yl ? -2.5 : -2.25) + .10 * wv, this.wv); m3(4, .1, 0, -.45 + .50 * wv, this.wv); m3(5, 0, 1.45, 0, this.wv); m3(3, .3, 0, -2.55 + .22 * S(t * 9), this.ch); m3(4, .25 + .35 * S(t * 9), 0, -.1, this.ch); m3(5, 0, 0, 0, this.ch);
      E[2].set(lean * .75 - .05, this.hy * -2.05 * mr, .05 * S(t * 3)); if (this.hy > .02) E[2].x = mix(E[2].x, .02, this.hy); if (op) { const a = cl(Math.atan2(-this.x, Math.max(.4, D)), 0, 1.15); E[2].y = a * .8; E[1].y += a * .2; E[2].x = mix(E[2].x, .0, .5); }   // 마주 오며 우리 쪽(왼쪽)을 봄
      const p = R.put(s + D, this.x, 0, op ? PI : 0, 1.06, Math.atan(this.mt.up(s + D)) * (op ? -1 : 1), sw * .5); R.pose(); R.show(M.a); this.us.uGy.value = p.y; { const gr = this.mt.up(s + D), h = C.dir(s + D, 1.5); this.us.uSl.value.set(p.x, p.z, h[0] * gr, h[1] * gr); const f = C.R.info.render.triangles - (this.h.visible ? this.tri : 0); if (f > 113500 && !this.hv && !op) { this.hv = 1; this.t = Math.max(t, 7); } if (f - this.tri > (op ? 117000 : 113500)) this.ct = 1;   /* 풍경이 무거워지면 일찍 앞서 감 */ this.sk = cl(this.sk + (f < 112500 ? dt * 3 : f > 113500 ? -dt * 12 : 0), 0, 1); this.h.visible = M.a > .01 && this.sk > 0; this.us.uA.value = Math.min(R.u.uA.value, this.sk); } this.p = [p.x, p.y, p.z];
    }
  }
  class Meet {
    constructor(C, face, o = {}) {
      this.C = C; this.o = o; this.V = Object.assign({}, ROAD, C.D.bk && !C.D.hy ? { LANE: -.95 } : null, o.way);   /* o.way: 길이 아닌 곳(빌딩 계단, lib/vsteps.js)의 빠르기와 자리 */  this.on = false; this.hk = !!C.D.tl && !C.D.hy; this.M = new Man(this, face, 1, this.hk ? HIKE : null); const R = this.M.r; this.R = R;
      const k = C.mk({ side: T.FrontSide, transparent: true, depthWrite: false, vertexShader: VSH, fragmentShader: FS_SH }, this.us = { uB: R.u.uB, uA: this.ushA = { value: 0 }, uGy: { value: 0 }, uSl: { value: new T.Vector4() } }); k.stencilWrite = true; k.stencilRef = 1; k.stencilFunc = T.NotEqualStencilFunc; k.stencilZPass = T.ReplaceStencilOp;
      this.h = new T.Mesh(R.m.geometry, k); this.h.frustumCulled = false; this.h.renderOrder = 0; this.h.visible = false; C.S.add(this.h);   // 해 반대쪽으로 눕는 그림자
      const q = new T.PlaneGeometry(2, 2); q.rotateX(-PI / 2); this.b = new T.Mesh(q, C.mk({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `uniform vec4 uP; varying vec2 u; varying vec3 w; void main(){ u=position.xz; w=vec3(uP.x+position.x*uP.w,uP.y+.02,uP.z+position.z*uP.w); ${VP} }`, fragmentShader: 'uniform float uK; varying vec2 u; varying vec3 w; void main(){ float a=smoothstep(1.,.1,length(u))*uK; if(a<.01) discard; gl_FragColor=vec4(.05,.045,.05,a); }' }, this.ub = { uP: { value: new T.Vector4() }, uK: { value: 0 } })); this.b.frustumCulled = false; this.b.renderOrder = 0; this.b.visible = false; C.S.add(this.b);   // 발밑
      this.puff = new Puff(this, 40); this.g = [0, 0, 0, 0, { w: [1e8, 1e9, 2e9, 3e9], q: 1e-6, p: 0, z: 0 }]; this.hub = C.gz.filter(m => !(m[4] && m[4].w && m[4].w[0] < -1e8)).map(m => [m, m[4]]); this.hk = 0; C.gz.push(this.g); this.w = 0; this.c = 0; this.next = o.first || 38; this.wait = 0; this.last = {}; this.warm = 2; R.m.visible = this.h.visible = this.b.visible = this.puff.m.visible = true;   // 첫 장면에 겉면을 미리 엮어 둠
    }
    spot(s, x) { const q = this.C.at(s), h = this.C.dir(s, 1.5); return { x: q[0] - h[1] * x, z: q[1] + h[0] * x, y: this.C.alt(s), a: Math.atan2(-h[0], -h[1]) }; }
    back(v) { return this.o.u1 !== undefined ? this.o.u1 : cl(this.V.U1 - .92 * Math.max(0, v - 2.4), -3.4, this.V.U1); }   // 가까이 와서의 빠르기: 내가 빠를수록 뒷걸음으로 뛰며 물러남 → 자전거로도 응원이 순식간에 안 끝남
    near0(v) { return (v + this.back(v)) * near(v) + this.V.HIT; }
    /* 오는 동안 내내 보이는가: 길이 굽어 화면 밖으로 나가거나 나무·난간 뒤로 숨는 자리는 피함 */
    clear(s, v) {
      if (this.V.clear) return this.V.clear(this, s, v); const C = this.C, D1 = this.near0(v), d0 = D1 + (v + this.V.U0) * this.V.FAR; if (C.D.open && s + d0 > C.D.len - 4) return false; const lim = Math.atan(Math.tan(C.cam.fov * PI / 360) * C.cam.aspect) * .8;
      for (let t = .5; t < this.V.FAR + 2; t += .5) { const c = s + v * t, d = t < this.V.FAR ? D1 + (v + this.V.U0) * (this.V.FAR - t) : D1 - (v + this.back(v)) * (t - this.V.FAR), a = this.spot(c, 0), p = this.spot(c + d, this.V.LANE), dx = p.x - a.x, dz = p.z - a.z, L = Math.hypot(dx, dz); let w = Math.atan2(-dx, -dz) - a.a; w = Math.atan2(S(w), K(w)); if (Math.abs(w) > lim) return false; for (const q of C.pp || []) { const go = C.U.uTime.value + t; let e = q.s + go * q.v - c - d; e -= Math.round(e / C.D.len) * C.D.len; if (Math.abs(e) < 2.2 && Math.abs(q.x - this.V.LANE) < 1.1) return false; }   // 걷는 사람과 나란히 겹치는 때도 피함
        for (const q of C.tr) { const k = ((q.x - a.x) * dx + (q.z - a.z) * dz) / L; if (k > 1 && k < L && Math.abs((q.x - a.x) * dz - (q.z - a.z) * dx) / L < .55) return false; } } return true;
    }
    start(s, v, force) {
      if (this.on || !force && !this.clear(s, v)) return false; const M = this.M, C1 = this.C; M.dress(this.o.suit); this.on = true; this.sk = C1.R.info.render.triangles < 110000 ? 1 : 0; this.R.big = this.V.big || (C1.bikeOn ? 1.25 : 1); this.t = 0; this.st = 0; this.hop = 0; this.hq = null; this.d = this.near0(v) + (v + this.V.U0) * this.V.FAR; this.u = this.V.U0; this.uv = 0; this.x = this.V.LANE; this.five = 0; this.fv = 0; this.fg = 0; this.jog = this.V.U0; M.w = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; this.G = { wave: 0, cheer: 0, five: 0 }; M.go = { run: 1, point: 0, wave: 0, jump: 0, cheer: 0, duck: 0, back: 0 }; M.wv = {}; M.look = ''; M.face = M.fc = 0; M.y = M.vy = 0; M.by = M.hy = M.hp = 0; M.a = 0; this.hx = 0; return true;
    }
    /* 언제: 운동한 시간으로 셈(멈춰 있으면 안 셈). 첫 번은 38초쯤, 그 뒤 앞 것이 나온 때부터 100~140초.
       문 응원·알림(busy)·깜짝 볼거리(fun)·거점(hub) 앞뒤에는 안 나오고, 풍경이 무거운 곳(삼각형 11만 2천 넘게 그리는 중 · 다가오는 동안 더 무거워질 몫을 남김)에서도 기다림 */
    auto(dt, s, v, x) {
      if (v > this.V.slow * .8) this.c += dt; if (this.on || this.rd && this.rd.on || this.c < this.next || v < this.V.slow) return; const F = x.fun, tri = C => C.R.info.render.triangles;
      const no = x.busy || F && (F.cur || F.man.on || F.next - F.t < 13) || x.hub !== undefined && x.hub > -v * 5 && x.hub < v * 12 || tri(this.C) > (this.V.tri || 112000); if (no) { this.wait = 0; return; }
      if ((this.wait -= dt) > 0) return; this.wait = .7; const up = this.up(s); this.act = this.V.act || (x.act === 'bike' ? 'bike' : this.C.D.tl && !this.C.D.hy ? 'hike' : x.act); const L = this.words(up, x.me);
      if (this.C.D.hy) {   // 두 차로 길: 걷거나 뛰는 이에게는 늘 마주 오고, 자전거 탄 이에게는 마주 오기와 나란히 달리기를 번갈아
        const rd = this.rd, H = x.hike; if (!rd || !H) return; this.tn = this.tn || 0; const side = x.act === 'bike' && this.tn % 2 === 1 && (this.rt = (this.rt || 0) + 1) < 16; if (side ? H.hit(0) || !rd.start(s, v) : !rd.opStart(s, v, x)) return;
        this.rt = 0; this.tn++; this.say0 = L; this.next = this.c + 75 + 35 * Math.random(); if (this.o.on) this.o.on(1); return;
      }
      if (x.hike && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].some(t => { const D1 = this.near0(v), d = t < this.V.FAR ? D1 + (v + this.V.U0) * (this.V.FAR - t) : D1 - (v + this.back(v)) * (t - this.V.FAR); return x.hike.hit(t, s + v * t, d, this.V.LANE); })) return; if (this.act === 'bike' && this.rd && (this.tn = this.tn || 1) % 3 !== 0 && tri(this.C) < 107000 && (this.rt = (this.rt || 0) + 1) < 13) { if (!this.rd.start(s, v)) return; this.rt = 0; this.tn++; this.say0 = L; this.next = this.c + 100 + 40 * Math.random(); if (this.o.on) this.o.on(1); return; }
      if (this.start(s, v)) { this.say0 = L; this.rt = 0; this.tn = (this.tn || 0) + 1; this.next = this.c + 100 + 40 * Math.random(); if (this.o.on) this.o.on(1); }
    }
    up(s) { const C = this.C, L = C.D.len, z = u => C.alt(C.D.open ? cl(u, 0, L) : (u % L + L) % L); return (z(s + 9) - z(s - 1)) / 10; }
    pick(k) { const a = (this.o.D || {})[k]; if (!a) return ''; let i = Math.random() * a.length | 0; if (a.length > 1 && i === this.last[k]) i = (i + 1) % a.length; this.last[k] = i; return a[i][this.li] || a[i][1]; }
    words(up, me) {
      const a = this.o.line ? this.o.line({ act: this.act }) || {} : {}, r = Math.random(), sec = up > .05 && this.act !== 'stair' ? 'up' : a.p >= .85 ? 'end' : a.p <= .15 ? 'start' : ''; let near;
      if (me && Math.abs(me.d) > 4 && me.d < 160 && r < .25) near = this.pick(me.d > 0 ? 'ahead' : 'behind'); else if (sec && r < .62) near = this.pick(sec); else if (a.near && r > .72) near = a.near; else near = this.pick(this.act || 'run');
      return { far: this.pick('far'), near, hit: this.pick('hit') };
    }
    stop() { if (this.on && this.o.on) this.o.on(0); this.on = false; if (this.rd) this.rd.stop(); this.R.show(0); this.h.visible = this.b.visible = false; this.say(''); }
    say(tx, sec = 1.8) { const b = this.o.bub; this.bt = tx ? sec : 0; if (b) { if (tx) { const [m, sub] = Array.isArray(tx) ? tx : [tx]; b.textContent = m; if (sub) { const e = document.createElement('small'); e.textContent = sub; b.appendChild(e); } } b.hidden = !tx; } }
    tick(dt, s, v, x) {
      dt = Math.min(dt, .1); if (this.warm && !--this.warm) { this.R.show(0); this.h.visible = this.b.visible = this.puff.m.visible = false; } this.v = this.v === undefined ? v : this.v + (v - this.v) * (1 - Math.exp(-dt * 2)); v = this.v; if (x) this.auto(dt, s, v, x);
      if (this.on && this.s0 !== undefined) { const L = this.C.D.len; let j = s - this.s0; j -= Math.round(j / L) * L; if (Math.abs(j) > 20) this.stop(); } this.s0 = s;   // 자리가 껑충 바뀌면 치움
      const M = this.M, R1 = this.R, TR = this.h.geometry.index.count / 3, G = this.G || (this.G = {}), C = this.C, Tm = C.U.uTime.value + dt, T0 = this.say0 || this.o.say || {}; this.puff.tick(Tm);
      if (x && (x.act === 'bike' || this.C.D.hy) && !this.rd && !this.V.act) this.rd = new Rider(this, M.u.tF.value); if (this.rd && this.rd.tick(dt, s, v, Tm, (i, sec) => this.say(i ? T0.near : T0.far, sec)) && this.o.on) this.o.on(0);
      if (this.on) {
        this.t += dt; const left = (this.d - this.V.HIT) / Math.max(.3, v + this.u);   // 손뼉까지 남은 초
        if (!this.st && this.d < this.near0(v)) { this.st = 1; G.wave = 0; G.cheer = 1; M.face = 2; this.say(T0.near, 1.9); }
        if (this.st === 1 && left < 1.25) { this.st = 2; G.cheer = 0; G.five = 1; }
        if (this.st === 2 && left < .48 && !this.hop) { this.hop = .001; M.go.duck = .35; }   // 살짝 앉았다가
        if (this.hop) { this.hop += dt; if (this.hop > .16) M.go.duck = 0; if (this.hop > .16 && this.hop < .26) { M.y = Math.max(M.y, .001); M.vy += 25 * dt; } }   // 발을 밀며 뛰어오름
        if (this.st === 2 && this.d < this.V.HIT) { this.st = 3; const p = this.hp = new T.Vector3(-.203, .24, 0).applyMatrix4(this.R.B[5]); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, q = this.spot(s, 0), c = K(q.a), n = S(q.a), r = .75 + .45 * Math.random(), k = i % 3; this.puff.add(Tm, [p.x, p.y, p.z], [K(a) * r * c - v * n * .8, S(a) * r + .25, -K(a) * r * n - v * c * .8], .5 + .25 * Math.random(), k ? [1, .86, .35] : [1, 1, 1], 1); } this.say(T0.hit, .9); if (this.o.hit) this.o.hit(); }
        if (this.st === 3 && this.d < this.V.HIT - .8) G.five = 0;
        if (!this.st) { if (this.t > .7 && !this.hi) { this.hi = 1; G.wave = 1; this.say(T0.far, 2.2); } if (this.t > 3.6) G.wave = 0; if (this.t > 3.0) M.face = 1; }
        { const st = dt * 4.5, to = (x, t) => x + cl(t - x, -st, st); M.go.wave = to(M.go.wave, G.wave); M.go.cheer = to(M.go.cheer, G.cheer); this.fg = to(this.fg, G.five); }   // 팔은 0.2초에 걸쳐 바뀌기 시작 → 툭 튀지 않음
        // 속도: 달려오다가 가까이에서 천천히 줄임
        const to = this.st === 1 || this.st === 2 ? this.back(v) : this.st === 3 ? this.V.OUT : this.V.U0; this.uv += (6 * 6 * (to - this.u) - 12 * this.uv) * Math.min(dt, .034); this.u += this.uv * Math.min(dt, .034); this.d -= (v + this.u) * dt; this.hx += ((this.st ? 1 : 0) - this.hx) * (1 - Math.exp(-dt * 3)); M.go.run = this.st ? .5 : 1;
        this.x = this.V.LANE + .08 * this.hx; M.a = ss(0, 1.0, this.t); M.x = this.x; M.rel = this.d; M.rv = 0; M.turn = 0;
        // 고개와 몸은 우리 쪽을 봄: 마주 선 각도에서 우리 눈까지의 각
        const p = this.spot(s + this.d, this.x), e = this.spot(s, 0), yaw = p.a + PI; let a = Math.atan2(-(e.x - p.x), -(e.z - p.z)) - yaw; a = Math.atan2(S(a), K(a)); const L = Math.hypot(e.x - p.x, e.z - p.z), pit = Math.atan2(e.y + 1.62 - p.y - .98 * (this.R.big || 1) - M.y, L); M.look = 'aim'; M.aim = [cl(a, -.9, .9), cl(pit, -.2, .5)]; M.turn = cl(a, -.6, .6) * .55 * this.hx;
        M.tick(dt, s, this.V.feet ? this.u : mix(this.u, Math.max(this.u, 1.95), this.hx), Tm);
        // 손뼉: 왼손(우리 쪽)을 앞으로 높이. 손을 흔들거나 만세일 때는 손바닥이 앞을 봄
        this.fv += (9 * 9 * (this.fg - this.five) - 18 * this.fv) * Math.min(dt, .034); this.five += this.fv * Math.min(dt, .034); const f = cl(this.five, 0, 1), E = this.R.e, W = M.w; const m3 = (i, x, y, z, w) => E[i].set(mix(E[i].x, x, w), mix(E[i].y, y, w), mix(E[i].z, z, w));
        m3(3, this.V.ARM || 2.55, 0, -.16, f); m3(4, .12, 0, 0, f); E[5].set(0, mix(0, 1.45, Math.max(f, W.wave, W.cheer)), 0); E[8].set(0, mix(0, -1.45, W.cheer), 0);
        if (this.hk) { const u = W.cheer; m3(7, Math.max(E[7].x, 1.35), 0, 0, 1 - u); E[8].set(-(E[6].x + E[7].x + E[1].x + E[0].x) * (1 - u) + .12, 0, 0); }   // 산: 오른손 스틱은 늘 곧게 짚고, 만세 때는 높이 듦
        if (this.V.feet) this.V.feet(this, s + this.d, E);
        this.R.put(s + this.d, this.x, M.y + (this.fy || 0), PI + M.by, 1.06); this.R.pose(); this.R.show(M.a); this.us.uGy.value = p.y; { const gr = this.up(s + this.d), h = C.dir(s + this.d, 1.5); this.us.uSl.value.set(p.x, p.z, h[0] * gr, h[1] * gr); } this.b.visible = M.a > .01; if (this.V.flat) { this.h.visible = false; this.ub.uP.value.set(...this.V.flat(this, s + this.d), .20); this.ub.uK.value = .5 * M.a * (1 - cl(M.y * 1.8, 0, .7)); } else { const f = C.R.info.render.triangles - (this.h.visible ? TR : 0); this.sk = cl(this.sk + (f < 113000 ? dt * 3 : f > 114000 ? -dt * 12 : 0), 0, 1); this.h.visible = this.b.visible && this.sk > 0; this.ushA.value = Math.min(R1.u.uA.value, this.sk); this.ub.uP.value.set(p.x, p.y, p.z, .27); this.ub.uK.value = .5 * M.a * (1 - cl(M.y * 1.8, 0, .7)); }   /* 풍경이 12만에 가까운 곳에서는 그림자부터 뺌 */
        if (this.d < -2.5) { this.stop(); this.hi = 0; if (this.o.end) this.o.end(); }
        this.p = [p.x, p.y + .85, p.z];
      }
      { // 눈길: 멀 때 조금 당겨 보고, 스칠 때는 살짝 따라 봄
        const G1 = this.g, o = G1[4], cp = C.cam.position, k = 1 - Math.exp(-dt * 1.8), D1 = this.near0(v), ro = this.rd && this.rd.on && this.rd.op && this.rd, go = this.on && this.t > .6 && this.d > .6 || ro && ro.t > .6 && ro.d > 4.5; if (ro && ro.p) this.p = [ro.p[0], ro.p[1] + .85, ro.p[2]]; this.w += ((go ? 1 : 0) - this.w) * k; this.z = (this.z || 0) + ((ro ? ro.t > .6 && ro.d > 7 : this.on && this.t > .6 && this.d > D1 * .55) ? 1 : 0) * (1 - Math.exp(-dt * 1.3)) - (this.z || 0) * (1 - Math.exp(-dt * 1.3)); const on = this.w > .004 && this.p && !this.o.calm; if (!on) o.w = [1e8, 1e9, 2e9, 3e9]; else { const g1 = Math.max(.02, ss(0, 1, this.w)); G1[0] = this.p[0]; G1[1] = -this.p[2]; o.w = [-this.w, 1 - this.w, 1e8, 1e9]; o.q = .15; o.z = Math.min(.26, .26 * ss(0, 1, this.z) / g1); o.p = 0; } G1[3] = s;
        /* 거점·호수 쪽으로 고개 돌리던 것은 오는 동안 잠깐 쉼 → 화면 밖으로 지나가지 않게 */
        this.hk += ((this.on && this.d > 0 || this.rd && this.rd.on ? 1 : 0) - this.hk) * (1 - Math.exp(-dt * 1.6)); if (this.hk < .01) { if (this.hz) { for (const [m, q] of this.hub) m[4] = q; this.hz = 0; } } else { this.hz = 1; const a = C.cam.aspect < 1 ? .33 * (C.gq || 1) : .29 / .75, e = 1 - this.hk; for (const [m, q] of this.hub) m[4] = Object.assign({}, q, { q: Math.max(1e-6, (q && q.q || a * (C.bikeOn ? .55 / .7 : 1)) * e), z: (q && q.z || 0) * e, p: (q && q.p || 0) * e }); } }
      if (this.bt > 0) { this.bt -= dt; const rd = this.rd && this.rd.on && this.rd; if (this.bt <= 0) this.say(''); else if (this.o.bub) { const p = this.p3 || (this.p3 = new T.Vector3()), q = rd ? this.spot(s + Math.max(rd.d, .9), rd.x) : this.spot(s + Math.max(this.d, .9), this.x), cv = C.cv, w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height; if (!rd && this.st === 3 && this.hq) p.copy(this.hq); else (!rd && this.st === 3 ? p.copy(this.hp).setY(this.hp.y + .12) : p.set(q.x, q.y + (rd ? 1.72 : M.y + 1.50 * (this.R.big || 1)), q.z)).project(C.cam); if (!rd && this.st === 3) this.hq = this.hq || p.clone(); const b = this.o.bub, z = rd ? .92 : cl(1.12 - this.d * .016, .72, 1), bw = b.offsetWidth || 90, X = cl((p.x * .5 + .5) * w, bw / 2 + 8, w - bw / 2 - 8), Y = Math.max(70, C.top ? C.top + (b.offsetHeight || 34) + 10 : 0, (.5 - p.y * .5) * h - 6); b.style.transformOrigin = '50% 100%'; b.style.transform = `translate(${(X - bw / 2).toFixed(1)}px,${(Y - (b.offsetHeight || 34) - 4).toFixed(1)}px) scale(${z.toFixed(3)})`; } }
    }
  }
  Meet.load = (C, face, o) => C.io.json('meet.json').catch(() => null).then(J => { const M = new Meet(C, face, Object.assign({ D: J && J.say }, o)); M.li = J ? Math.max(0, J.lang.indexOf(o.lang)) : 0; if (J && !J.lang.includes(o.lang)) M.li = 1; return M; });
  g.Meet = Meet;
})(typeof window !== 'undefined' ? window : globalThis);
