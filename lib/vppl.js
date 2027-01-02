/* 길에서 만나는 사람 (2027-01-02 보스 "섞어서"): 코스를 오가는 배경 사람의 자리를, 그 코스를 달린 이용자의 캐릭터(J와 R)로 한 자리씩 바꿈. 가상 코스 풍경(lib/vcourse.js)과 lib/vcrew.js 위에서 돎
   · 서버와 주고받지 않음. 실험실 = 시험용으로 지어낸 기록(data/vr/common/people-test.json)
   · 모두에게(o.app) = 앱이 넣은 캐릭터(people-app.json, 별명과 달이 없음): 이름표는 가까운 둘에만 '앱 캐릭터', '만난 사람'으로 세지 않음
   · 오가는 사람 수는 늘지 않음: 배경 사람 한 명이 빠지고 그 자리에 이용자 한 명. 마주 오는 자리부터, 그다음 같은 쪽으로 달리는 자리
   · 빠르기 = 그 사람의 100m마다 걸린 시간. 자리와 방향은 앱이 정함. 이름은 가까운 다섯 명만
   · 멈춤 막기: 자리를 찾느라 되풀이하는 곳이 없음(while 없음). 한 장면에 도는 수는 사람 수(많아야 54)로 정해짐. 오류가 나면 배경 사람으로 되돌리고 코스는 그대로
   쓰는 법  People.load(course, 머리·얼굴 그림을 든 CR(lib/vcrew.js Mates), { v, lang, cfg: () => ({ n, hide }), met: d => … })  매 장면 tick(dt, 내 자리 m, 빠르기, { hide }) — course.draw() 앞 */
(function (g) {
  const PI = Math.PI, cl = (x, a, b) => Math.max(a, Math.min(b, x)), hs = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  const MAX = 10, SEE = 95, NEAR = 7;   // 한 화면에 많아야 열 명 · 95m 안만 그림 · 7m 안으로 스치면 '만난 사람'
  /* 머리 모양의 바뀌지 않는 번호: 그림이나 이름이 바뀌어도 서버에 남은 번호는 그대로 씀. 새 머리는 뒤에 번호를 더함 */
  const CODE = { m01: '민머리', m02: '짧은 머리', m03: '옆가르마', m04: '내린 앞머리', m05: '곱슬 파마', m06: '긴 머리', m07: '꽁지머리', m08: '모히칸', m09: '바가지 머리', m10: '둥근 아프로', m11: '정수리만 빈 머리', m12: '세운 머리', f01: '앞머리 단발', f02: '옆가르마 단발', f03: '바람머리 단발', f04: '넘긴 단발' };
  const W = { ko: ['시험용', '앱 캐릭터', '‘시험용’ 이름은 지어낸 기록이에요. 실제 이용자가 아니에요', '시험용 이용자', '명', '없음'], en: ['Test', 'App character', '“Test” names are made-up records, not real users', 'Test users', '', 'None'], zh: ['测试', '应用角色', '带“测试”的名字是虚构记录，不是真实用户', '测试用户', '人', '无'], ja: ['テスト', 'アプリのキャラ', '「テスト」の名前は作り物の記録です。実際の利用者ではありません', 'テスト用の利用者', '人', 'なし'],
    vi: ['Thử', 'Nhân vật app', 'Tên có chữ “Thử” là dữ liệu tự tạo, không phải người dùng thật', 'Người dùng thử', '', 'Không'], fr: ['Test', "Perso de l'app", 'Les noms « Test » sont inventés, ce ne sont pas de vrais utilisateurs', 'Utilisateurs test', '', 'Aucun'], es: ['Prueba', 'Personaje de la app', 'Los nombres con «Prueba» son inventados, no son usuarios reales', 'Usuarios de prueba', '', 'Ninguno'] };
  /* 기록 거르기: 서버도 같은 기준으로 거르지만 폰에서 한 번 더. 하나라도 이상하면 그 기록만 버림 */
  const T0 = 9, T1 = 180;   // 100m에 9초보다 빠르거나(시속 40km) 180초보다 느리면(시속 2km) 버림
  function clean(r, H) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[\w-]{1,40}$/.test(r.id)) return null; const m = Math.round(+r.m), t = r.t; if (!(m >= 1000 && m <= 100000) || !Array.isArray(t) || t.length < 10 || t.length > 1000 || Math.abs(t.length - Math.floor(m / 100)) > 1) return null;
    for (const x of t) if (!(typeof x === 'number' && x >= T0 && x <= T1)) return null; const nick = typeof r.nick === 'string' ? r.nick.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').trim() : ''; if (nick.length < 2 || nick.length > 12) return null;
    const hair = H.findIndex(h => h.name === CODE[r.h]); if (hair < 0) return null; const s = Math.round(+r.s); return { id: r.id, nick, hair, suit: s >= 0 && s < 1000 ? s : 0, t, day: /^\d{4}-\d{2}$/.test(r.day) ? r.day : '' };
  }
  const stride = n => [7, 5, 11, 13, 1].find(k => n % k);   // 자리를 고르게 흩뿌리는 걸음
  class People {
    constructor(C, CR, D, o) {
      this.C = C; this.CR = CR; this.o = o; this.w = W[o.lang] || W.en; this.pp0 = C.pp; this.met = new Set(); this.P = []; this.hid = false; this.N = MAX; this.heavy = 0; const H = g.Crew.HAIR, skip = new Set(o.cfg().hide || []);
      this.D = (Array.isArray(D.list) ? D.list.slice(0, 200) : []).map(r => clean(r, H)).filter(r => r && !skip.has(r.id)); this.test = !o.app && D.test !== 0; this.app = !!o.app;
      const st = this.st = document.createElement('style'); st.textContent = '#ppl b{position:fixed;left:0;top:0;padding:1px 8px;border-radius:10px;background:#000b;color:#fff;font-size:13px;line-height:20px;white-space:nowrap;pointer-events:none}#ppl b.me{padding:0 6px;background:#0006;color:#fffc;font-size:11px;line-height:17px;font-weight:600}#ppl b[hidden],#ppl[hidden]{display:none}#pplN{position:fixed;left:50%;transform:translateX(-50%);margin:0;padding:2px 10px;border-radius:9px;background:#0008;color:#fff;font-size:11px;line-height:16px;width:max-content;max-width:calc(100% - 24px);text-align:center;pointer-events:none}#pplN[hidden]{display:none}'; document.head.appendChild(st);
      const box = this.box = document.createElement('div'); box.id = 'ppl'; box.setAttribute('aria-hidden', 'true'); const dk = document.getElementById('dock'), put = e => dk ? document.body.insertBefore(e, dk) : document.body.appendChild(e); put(box);   // 아래 칸 뒤로(단추를 안 가림)
      if (this.test) { const n = this.note = document.createElement('p'); n.id = 'pplN'; n.textContent = this.w[2]; put(n); }
      this.W = new g.Crew(C, CR.face, { hair: CR.hair, lim: 114000, near: [5, 11, 22], rigs: MAX, keep: 1, near3: 1, max: MAX, tag: box });
      const tags = this.W.tags, pk = CR.pk || []; this.W.o.tags = 7; for (const p of pk) { p.nick = this.w[1]; p.me = 1; } if (this.app) this.W.tags = V => tags.call(this.W, this.hid ? [] : V.slice(0, 5).concat(pk.filter(p => p.lod >= 0)).filter(p => p.d > 2 && p.d < 15).sort((a, b) => a.d - b.d).slice(0, 2)); else this.W.tags = V => tags.call(this.W, V.slice(0, 5).concat(this.hid ? [] : pk.filter(p => p.lod >= 0 && p.d > 2 && p.d < 15).sort((a, b) => a.d - b.d).slice(0, 2)));   // 앱이 넣은 네 명은 '앱 캐릭터'라고 밝힘. 이용자 이름과 겹치면 이용자 이름만
      C.folk = t => { const a = C.pp; C.pp = this.bg || a; try { return Object.getPrototypeOf(C).folk.call(C, t); } finally { C.pp = a; } };   // 배경 사람을 그릴 때만 이용자 자리를 뺌. 같이 뛰는 J와 R, 응원 캐릭터는 이용자도 비켜 감
      this.set(o.cfg().n);
    }
    /* n명을 길에 올림. 마주 오는 자리부터 고르게. 첫 사람은 지금 자리에서 가장 가까운 앞자리 */
    set(n) {
      const C = this.C, L = C.D.len, Tm = C.U.uTime.value, S0 = this.pp0, here = C.s || 0, all = new Set(S0), P = [], list = this.D.slice(0, cl(Math.round(n === undefined ? 54 : +n || 0), 0, S0.length)); let k = 0;
      for (const way of [-1, 1]) { const Q = S0.filter(q => Math.sign(q.v) === way), step = stride(Q.length), at = q => (((q.s + Tm * q.v) % L) + L) % L; if (!Q.length) continue; let a = 0, best = 1e9; Q.forEach((q, i) => { const d = (at(q) - here - 40 + 2 * L) % L; if (d < best) { best = d; a = i; } });
        for (let i = 0; i < Q.length && k < list.length; i++, k++) { const r = list[k], q = Q[(a + i * step) % Q.length], e = hs(k + 211), X = way * (1.1 + C.EX) + (e - .5) * .24; all.delete(q); let u = at(q), d = u - here; d -= Math.round(d / L) * L; if (Math.abs(d) < 14) u = (here - 30 - d + 2 * L) % L;   // 막 열었을 때 내 곁이나 함께 뛰는 이와 겹치지 않게, 가까운 자리는 내 뒤에서 시작
         
          P.push({ r, nick: this.app ? this.w[1] : (this.test ? this.w[0] + ' ' : '') + r.nick, me: this.app ? 1 : 0, hair: r.hair, suit: r.suit, way, s: u, g: hs(k + 77) * r.t.length * 100, x0: X, x: X, v: 1.5, yaw: way < 0 ? PI : undefined, k: q.z, q: { s: q.s, v: q.v, x: X, k: q.k, z: q.z, c: q.c, f: q.f, real: 1 }, act: (M, p) => { const near = p.way < 0 && p.d > 2 && p.d < 12; M.face = near ? 2 : p.d < 20 ? 1 : 0; p.hi = near && p.d > 3 && p.d < 9 && e > .45 ? 1 : 0; } }); } }
      this.P = P; this.bg = [...all]; C.pp = this.bg.concat(P.map(p => p.q)); this.W.set(this.hid ? [] : P); this.warm = []; const seen = new Set(); for (const p of P) for (const l of [2, 1, 0]) { const c = p.hair + '|' + l; if (!seen.has(c)) { seen.add(c); this.warm.push([p.hair, l]); } } this.warm.sort((a, b) => b[1] - a[1]); this.n = P.length; if (this.note) this.note.hidden = !P.length;
    }
    tick(dt, s, v, x = {}) {
      const C = this.C, L = C.D.len, Tm = C.U.uTime.value, PN = C.D.pn; dt = Math.min(dt, .1);
      if (this.warm.length) { const [h, l] = this.warm.shift(); g.Crew.geo(h, l, g.Crew.HAIR[h].w); }   // 그물은 미리 하나씩(달리다 처음 보는 머리에서 덜컥하지 않게)
      const near = []; for (const q of this.bg) { let d = q.s + Tm * q.v - s; d -= Math.round(d / L) * L; if (d > -4 && d < 60) near.push([d, q.x, 0, q]); }
      for (const p of this.P) { const t = p.r.t, i = Math.min(t.length - 1, Math.floor(p.g / 100)), u = 100 / t[i] * (p.slow ? .5 : 1); p.v += (u - p.v) * (1 - Math.exp(-dt / .8)); p.g += p.v * dt; if (p.g >= t.length * 100) p.g -= t.length * 100; if (!(p.g >= 0)) p.g = 0; p.s = ((p.s + p.way * p.v * dt) % L + L) % L; let d = p.s - s; if (!C.D.open) d -= Math.round(d / L) * L; p.dd = d; if (d > -4 && d < 60) near.push([d, p.x, 1, p]); }
      // 비켜 가기: 같은 쪽 길에서 겹치려는 둘 가운데 빠른 쪽이 안으로, 느린 쪽이 밖으로. 배경 사람은 안 비키므로 이용자가 안으로
      const pk = (this.CR.pk || []).filter(c => c.lod >= 0);
      for (const a of near) if (a[2]) { const p = a[3]; let tx = p.x0, pair = 0; let n = null, nd = 3.2; p.slow = 0; for (const b of near) if (b[2] && b !== a && b[3].way === p.way && Math.abs(b[1] - a[1]) < .5 && (b[0] - a[0]) * p.way > 0 && (b[0] - a[0]) * p.way < 1.7) p.slow = 1; /* 셋이 한데 몰리면 뒤에 오는 이가 잠깐 늦춤 */ for (const b of near) if (b !== a && Math.abs(a[0] - b[0]) < nd && b[1] * p.way > .2) { nd = Math.abs(a[0] - b[0]); n = b; } if (n) { const o = n[3], sp = Math.abs(o.v); pair = 1; tx = p.way * (C.EX + (n[2] && (p.v < sp || p.v === sp && p.r.id < o.r.id) ? 1.40 : .55)); } if (!pair) for (const c of pk) if (Math.abs(c.dd - a[0]) < 2.6 && Math.abs(c.x - p.x) < .9 && c.x * p.way < p.x * p.way) { tx = p.way * (C.EX + 1.40); break; } p.x += cl(tx - p.x, -.9 * dt, .9 * dt); }
      for (const p of this.P) { const q = p.q, z = PN ? 1 - (1 - PN[2]) * cl(Math.min(p.s - PN[0], PN[1] - p.s) / 4 + 1, 0, 1) : 1; p.xx = p.x; p.x = p.x * z; q.v = p.way * p.v; q.s = p.s - Tm * q.v; q.x = p.x; }
      const hide = !!x.hide; if (hide !== this.hid) { this.hid = hide; this.W.set(hide ? [] : this.P); } this.box.hidden = hide || !!x.mute; if (this.note) { this.note.style.bottom = (x.hb || 0) + (innerHeight > innerWidth ? 34 : 12) + 'px'; this.note.hidden = hide || !!x.mute || !this.n; }
      this.W.N = this.N; this.W.tick(dt, s, v); for (const p of this.P) p.x = p.xx;
      // 무거운 자리에서는 먼 사람부터 쉬게 함(많아야 열 → 적어도 넷)
      const w = this.W.stat, sum = (w.scene || 0) + (w.own || 0); this.heavy += sum > 117000 ? dt : -dt; if (this.heavy > .2) { this.N = Math.max(4, this.N - 1); this.heavy = 0; } else if (this.heavy < -3) { if (this.N < MAX) this.N++; this.heavy = 0; }
      if (!hide && !this.app && this.o.met) for (const p of this.P) if (p.dd > -1 && p.dd < NEAR && v > .3 && !this.met.has(p.r.id)) { this.met.add(p.r.id); this.o.met({ id: p.r.id, nick: p.r.nick, day: p.r.day, test: this.test ? 1 : 0 }); }
    }
    off() { const C = this.C; try { delete C.folk; C.pp = this.pp0; this.W.set([]); this.W.tick(0, 0, 0); } catch (e) {} this.box.remove(); this.st.remove(); if (this.note) this.note.remove(); }
  }
  /* 둘러보기에서 몇 명이 섞였을 때를 미리 봄 (실험실) */
  People.pick = (P, el, n, set) => { const r = document.createElement('div'), t = P.w, V = [0, 1, 12, 54]; r.className = 'row'; r.id = 'pplP'; const cs = document.createElement('style'); cs.textContent = '#dock.see>*:not(#pplP):not(#sp){display:none}#pplP button{flex:1;min-width:0;padding:0 4px}#pplP .m{display:none}#dock.see #pplP .m{display:block;flex:.7}'; document.head.appendChild(cs);   // 고르면 나머지 단추를 접어 길이 보이게, ⋯ 을 누르면 다시 폄
    r.innerHTML = '<span style="flex:1.3;align-self:center;font-size:13px;font-weight:700">' + t[3] + '</span>' + V.map(k => '<button data-n="' + k + '">' + (k ? k + t[4] : t[5]) + '</button>').join('') + '<button class="m" data-m="1" aria-label="menu">⋯</button>'; const on = k => r.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === k)); on(V.includes(n) ? n : 54); r.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { el.parentNode.classList.remove('see'); return; } el.parentNode.classList.add('see'); on(+b.dataset.n); P.set(+b.dataset.n); set(+b.dataset.n); }; el.after(r); return r; };
  People.load = (C, CR, o) => !C.pp || !C.pp.length || C.D.open || !g.Crew ? Promise.resolve(null) : fetch('data/vr/common/people-' + (o.app ? 'app' : 'test') + '.json' + (o.v || '')).then(r => { if (!r.ok) throw Error('people'); return r.json(); }).then(D => { if (o.app) D.list.forEach((r, i) => { r.id = 'app-' + i; r.nick = 'app'; }); return new People(C, CR, D, o); });
  People.clean = clean; People.CODE = CODE; g.People = People;
})(typeof window !== 'undefined' ? window : globalThis);
