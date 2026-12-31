/* 빌딩 계단에서 마주 내려오며 응원하는 캐릭터 (12/29 보스 "캐릭터는 산 계단 조깅 자전거 상황과 환경에 맞게 모두반영해줘").
   몸과 동작은 길 위의 것(lib/vmeet.js · lib/vfun.js) 그대로. 여기서는 계단(lib/vtower.js)을 길처럼 보이게 이어 주고, 발을 디딤판에 맞춤
   · 거리 s = 계단을 따라 앞으로 간 m(디딤판 하나 .28m) · 캐릭터는 안쪽(빌딩 쪽)으로 한 칸에 한 발씩 내려옴
   · 오는 동안 고개를 앞으로 돌려 봄(Tower.eye) → 지나가면 다시 도시 쪽
   쓰는 법  const M = await Steps.load(tower, 얼굴 그림, { bub, lang, calm, line, on, hit });  매 장면 Steps.tick(M, dt, 오른 높이 m, 1초에 오르는 m, 앱 상태) — tower.draw() 바로 앞 */
(function (g) {
  const RISE = .17, TREAD = .28, T = g.THREE, { cl, mix, ss } = g.FunKit;
  const way = {
    FAR: 3.0, U0: .95, U1: .42, HIT: 1.55, LANE: -.54, OUT: .95, ARM: 1.95, slow: .08, act: 'stair', tri: 117500, big: 1.15,
    /* 스칠 때까지 내내 빌딩 모서리에 안 가리는 곳에서만 (마지막 5m) */
    clear(M, s, v) {
      const C = M.C, W = C.W, D1 = M.near0(v), d0 = D1 + (v + way.U0) * way.FAR; if (s + d0 > C.D.len - 3 || s < 1.2) return false;
      for (const [t, d] of [[way.FAR * .55, D1 + (v + way.U0) * way.FAR * .45], [way.FAR, D1], [way.FAR + 1.6, D1 * .6]]) { const a = M.spot(s + v * t, .2), p = M.spot(s + v * t + d, way.LANE); for (let k = .15; k < 1; k += .17) { const x = a.x + (p.x - a.x) * k - W.D.c[0], z = a.z + (p.z - a.z) * k + W.D.c[1], y = a.y + (p.y - a.y) * k + 1.2; if (Math.hypot(x, z) < W.rad(y, Math.atan2(-z, x)) + .12) return false; } } return true;
    },
    /* 한 칸에 한 발: 디딘 발은 디딤판에 붙어 있고, 다른 발이 두 칸 아래로 내려감. 무릎은 자리에서 거꾸로 셈 */
    feet(M, s, E) {
      const R = M.R, o = R.o, K = 1.06 * (R.big || 1), c = s / TREAD - .45, hop = cl(M.M.y * 9, 0, 1), y0 = -.45 * RISE - .050 + .010 * Math.cos(c * Math.PI * 2); M.fy = y0; o[0].y = 0; o[0].x *= .4; E[0].set(-.03, E[0].y * .5, 0);
      for (let f = 0; f < 2; f++) {
        let n = Math.ceil(c - .35); if (((n % 2) + 2) % 2 !== f) n++; const ph = n - (c - .35); let cf = n, yf = n * RISE, tip = 0; if (ph > .9) { const t = (ph - .9) / 1.1; cf = n - 2 * ss(0, 1, t); yf = (n - 2 * ss(.25, 1, t)) * RISE + .065 * Math.sin(Math.PI * t); tip = -.45 * Math.sin(Math.PI * t); }
        const fz = (c - cf) * TREAD / K, fy = (yf - s / TREAD * RISE - y0) / K + .085 - .355, L1 = .14, L2 = .13; let D = Math.hypot(fz, fy); const ex = Math.max(0, D - .266); D = Math.min(D, .266); const th = Math.atan2(fz, -fy), a = Math.acos(cl((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), b = Math.PI - Math.acos(cl((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1)), j = f ? 12 : 9;
        o[j].y = -ex * Math.cos(th) * (1 - hop); o[j].z = 0; E[j].set(mix(th + a, E[j].x, hop), 0, f ? .04 : -.04); E[j + 1].set(mix(-b, E[j + 1].x, hop), 0, 0); E[j + 2].set(mix(b - a - th + tip, E[j + 2].x, hop), 0, 0);
      }
    },
    flat(M, s) { const c = Math.round(s / TREAD - .45), p = M.spot((c + .45) * TREAD, M.x); return [p.x, c * RISE + .012, p.z]; }
  };
  const Steps = {
    async load(W, face, o) {
      const D = W.D, P = W.P, i0 = W.i0, L = D.gain / RISE * TREAD, G = (s, k) => { const f = cl(s / TREAD + i0, 0, P.length - 1.001), i = f | 0; return P[i][k] + (P[i + 1][k] - P[i][k]) * (f - i); }, V3 = (...a) => new T.Vector3(...a), dap = new T.DataTexture(new Uint8Array([190, 190, 190, 255]), 1, 1); dap.needsUpdate = true;
      const U = { uCam: W.U.uCam, uHaze: { value: V3(.79, .86, .92) }, uSunH: { value: V3(1, .94, .82) }, uSun: { value: V3(-.50, .71, .50).normalize() }, uTime: { value: 0 }, uFg: { value: 9000 }, tDap: { value: dap }, uD: { value: 0 } };
      const C = { W, D: { len: L, open: 1 }, R: W.R, S: W.S, cam: W.cam, cv: W.R.domElement, U, gz: [], tr: [], pp: [], EX: 0, at: s => [G(s, 'x'), G(s, 'z')], dir: s => [G(s, 'tx'), G(s, 'tz')], alt: s => s / TREAD * RISE, io: o.io, mk: (m, u) => new T.ShaderMaterial(Object.assign(m, { uniforms: Object.assign({}, U, u), extensions: { derivatives: true } })) };
      const M = await g.Meet.load(C, face, Object.assign({ way, first: 34 }, o)); return M;
    },
    tick(M, dt, m, v, q) {
      const W = M.C.W, s = m / RISE * TREAD, u = v / RISE * TREAD; M.C.U.uTime.value += dt; M.tick(dt, s, u, { act: 'stair', busy: q && q.busy || W.fly > 0 || m < .5 });
      const on = M.on && M.d > .5, e = 1 - Math.exp(-dt * (M.o.calm ? 1.3 : on ? 2.2 : 1.6)); M.look1 = (M.look1 || 0) + ((on ? 1 : 0) - (M.look1 || 0)) * e; if (M.p && M.on) { const p = M.spot(s + Math.max(M.d, 1.6), M.x); M.at1 = [p.x, p.y + .95, p.z]; } W.eye = M.look1 > .003 && M.at1 ? [...M.at1, M.look1 * .82] : null;   /* 12/31: 폰의 '동작 줄이기'가 켜져 있어도 고개는 돌림(느리게). 안 돌리면 캐릭터가 화면 왼쪽 밖에서 응원해 말풍선만 보임 */
      const b = M.o.bub; if (b) { let off = 0; if (M.on && M.p) { const q = M.v4 || (M.v4 = new T.Vector3()); q.set(M.p[0], M.p[1] + .35, M.p[2]).project(W.cam); off = q.z > 1 || Math.abs(q.x) > 1.02 || Math.abs(q.y) > 1.1; } b.style.visibility = off ? 'hidden' : ''; }   // 손으로 둘러보느라 캐릭터가 화면 밖이면 말풍선도 쉼
    }
  };
  g.Steps = Steps;
})(typeof window !== 'undefined' ? window : globalThis);
