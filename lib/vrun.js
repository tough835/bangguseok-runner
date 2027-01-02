/* 가상 코스 화면 (12/26): 앱이 잰 거리와 속도대로 풍경을 흘림. 그리는 일은 lib/vcourse.js
   · 코스를 더하려면 data/vr/<코스번호>/ 폴더를 넣고 index.html 의 L3D_ON 에 한 줄
   · run=1: 위치·속도는 앱(parent.l3Now)이 정함 · 없으면 둘러보기(여기서 속도를 고름) */
{
  const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), RUN = Q.get('run') === '1', ID = (Q.get('c') || '').replace(/[^\w-]/g, ''), V = '?v=' + (Q.get('v') || '');
  const X = ({ ko: ['가상 코스를 여는 중', '이 폰에서는 가상 코스를 못 열어요', '걷기', '달리기', '빠르게', '멈춤', '좌우로 밀면 옆 풍경이 보여요'], en: ['Opening the virtual course', "This phone can't open the virtual course", 'Walk', 'Run', 'Fast', 'Pause', 'Swipe left or right to look around'],
    zh: ['正在打开虚拟路线', '此手机无法打开虚拟路线', '步行', '跑步', '快速', '暂停', '左右滑动可看两侧风景'], ja: ['バーチャルコースを開いています', 'この端末ではバーチャルコースを開けません', '歩く', '走る', '速く', '停止', '左右にスワイプすると横の景色が見えます'],
    vi: ['Đang mở đường chạy ảo', 'Điện thoại này không mở được đường chạy ảo', 'Đi bộ', 'Chạy', 'Nhanh', 'Dừng', 'Vuốt trái hoặc phải để ngắm hai bên'], fr: ['Ouverture du parcours virtuel', "Ce téléphone ne peut pas ouvrir le parcours virtuel", 'Marche', 'Course', 'Rapide', 'Pause', 'Glissez à gauche ou à droite pour regarder autour'],
    es: ['Abriendo el recorrido virtual', 'Este teléfono no puede abrir el recorrido virtual', 'Caminar', 'Correr', 'Rápido', 'Pausa', 'Desliza a los lados para mirar alrededor'] })[Q.get('lang')] || null, T = X || ['Opening the virtual course', "This phone can't open the virtual course", 'Walk', 'Run', 'Fast', 'Pause', 'Swipe left or right to look around'];
  document.documentElement.lang = Q.get('lang') || 'ko'; document.body.className = (RUN ? 'run ' : '') + (Q.get('skin') === 'light' ? '' : 'dark'); $('msg').textContent = T[0];
  let info = null; try { info = parent.l3Info(ID, RUN); } catch (e) {} info = info || {};   // { len: 앱 코스 길이, fit: [[앱 m, 풍경 m]…] (출발점이 다르면 풍경 m 는 한 바퀴를 넘겨 이어 적음), spots: [[앱 m, 이름]…], opt: 코스 자료 종류 }
  let C = null, dead = false, m = 0, v = 0, last = 0, drawn = 0, still = 0, dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, fr = 0, ft = 0, kmh = 8, moved = true, len = 0, gap = null;
  const LATE = { ko: '3D가 자꾸 멈춰서 지도로 이어 가요', en: '3D kept freezing, so the map takes over', zh: '3D画面卡顿，已切换到地图', ja: '3Dが止まりがちなので地図に切り替えます', vi: '3D bị đứng nên chuyển sang bản đồ', fr: 'La 3D se figeait, la carte prend le relais', es: 'El 3D se congelaba; seguimos con el mapa' };
  const fail = late => { if (dead) return; if (late === 1) T[1] = LATE[Q.get('lang')] || LATE.en; dead = true; clearTimeout(limit); $('load').hidden = false; $('msg').textContent = T[1]; $('pb').parentNode.hidden = true; if (RUN) try { parent.l3Bad(T[1], ID); } catch (e) {} };   // 운동 중엔 앱이 지도로 되돌림
  const limit = setTimeout(fail, 40000);   // 너무 느린 통신: 지도를 오래 가리지 않게
  const fit = x => { const F = info.fit; if (info.part) x = Math.max(info.part[0], Math.min(info.part[1], x)); if (!F) return x / len * C.D.len; let i = 1; while (i < F.length - 1 && x > F[i][0]) i++; const a = F[i - 1], b = F[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };   // 거점이 앱 안내와 같은 때 나타나게
  /* 운동 중엔 폰 화면을 꽉 채움(숫자·단추는 앱이 그 위에 얹음). 세로로 길어진 만큼 넓게 보고, 지평선을 위로 올려 숫자 뒤로 길이 깔리게.
     hb = 앱 아래 칸 높이(px) → 핸들과 출처 글을 그 위에 둠. 점이 너무 많으면 처음부터 조금 덜 선명하게(예전 화면만큼의 부담) */
  /* 응원 캐릭터가 문에서 나온 8초 동안 풍경을 가볍게 그림(단계는 앱이 q.lite 로 알림) → 캐릭터 영상이 칸을 빼먹지 않음. [선명함, 한 장면 사이 ms] */
  let lite = 0; const LITE = [[1, 0], [.72, 30], [.6, 46], [.5, 62]];
  let hb = 0; const LIFT = .1, tall = () => RUN && innerHeight > innerWidth;
  const size = () => { if (!C || !innerWidth || !innerHeight) return; const w = innerWidth, h = innerHeight; C.size(w, h, Math.min(dpr, Math.sqrt(11e5 / (w * h))) * LITE[lite][0]);
    if (tall()) { C.cam.fov = C.fv = 88; C.gq = 1.35; C.cam.setViewOffset(w, h, 0, h * LIFT, w, h); } else { C.fv = 0; C.cam.clearViewOffset(); C.gq = 1; } if (CR && CR.pick) { const t = h > w; C.cam.setViewOffset(w, h, t ? 0 : Math.min(160, w * .2), t ? h * .2 : 0, w, h); } /* 고르는 칸에 캐릭터가 안 가리게 */ mode(); if (drawn) C.draw(drawn); };   // 크기를 바꾸면 화면이 지워지므로 바로 다시 그림(안 그러면 한순간 풍경이 빔)
  const mode = () => { const h = innerHeight, t = tall(); $('cr').style.bottom = hb ? hb + (t ? 16 : -8) + 'px' : ''; C.setMode(C.sport === 'bike' ? 'bike' : 'walk', RUN ? (hb - 30) / h - (t ? LIFT + .12 : .11) : 0); moved = true; };
  const near = d => { d %= len; return d > len / 2 ? d - len : d < -len / 2 ? d + len : d; };   // 한 바퀴를 넘겨도 짧은 쪽 차이
  /* 지난번의 나: 앱이 준 '몇 m 앞'(q.me.d)을 부드럽게 따라감. 한 방향 코스에서 끝을 넘은 자리는 안 그림 */
  const past = dt => { const q = parent.l3Now && parent.l3Now(ID), g = q && q.me; if (!g) { if (gap !== null) { gap = null; C.setMe(null); moved = true; } ask(null); return; }
    const was = gap; gap = gap === null || Math.abs(g.d - gap) > 25 ? g.d : gap + (g.d - gap) * Math.min(1, dt * 3); if (Math.abs(gap) > 1 && gap > -165 && Math.abs(gap - (was || 0)) > .003) moved = true;   // 나는 서 있어도 그 사람은 감
    const x = m + gap, on = Math.abs(gap) > 1 && !(C.D.open && (x > len || x < 0)) && !(info.part && (x < info.part[0] || x > info.part[1])); C.setMe(on ? { s: fit((x % len + len) % len), d: gap, go: g.go, kmh: g.kmh, bike: q.act === 'bike' } : null); ask(on && q.mir && gap < (mq ? -1 : -1.6) && gap > (mq ? -160 : -150) ? q.mir : null); };
  /* 앞에 있는 지난번의 나 표시 (12/29 보스 "멀어질수록 작아져서 안보임. 멀어져도 표식은 보일수 있게"): 늘 같은 크기로 화면에 얹음.
     나무·언덕에 가려도 보이고, 160m 넘게 멀어 사람은 안 그려도 그 방향에 몇 m 인지 남음. 옆으로 벗어나면 화면 가장자리에. 위 카드·작은 지도·오른쪽 단추 뒤로는 안 숨음 */
  let gt = ''; const ghost = () => { const e = $('gho'), p = gap !== null && gap > 1.3 && C.me && C.meAt && C.meAt(gap); if (!p) { if (!e.hidden) e.hidden = true; return; }
    const w = innerWidth, up = w < innerHeight, y = Math.max(up ? 204 : 96, (.5 - p[1] * .5) * innerHeight - 4), side = y < (up ? 345 : 205), x = Math.max(!up && side ? 120 : 34, Math.min(w - (side ? up ? 92 : 150 : 34), (p[0] * .5 + .5) * w)), t = gap < 7 ? '' : gap < 1000 ? Math.round(gap) + ' m' : (gap / 1000).toFixed(1) + ' km'; e.hidden = false; if (t !== gt) { $('ghoD').textContent = gt = t; $('ghoD').hidden = !t; } e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };
  /* 백미러: 지난번의 나가 뒤에 있을 때만(150m 안). 자리는 앱이 다른 칸을 피해 정해 줌(q.mir = [왼쪽, 위]). 풍경은 vcourse.js 가, 테두리와 거리 글자는 #mir 가 */
  /* 사람과 말풍선이 있는 자리: 마주 오는 응원·자전거 응원·볼거리와 함께 뛰는 캐릭터(3D 안), 말풍선 둘. 백미러가 닿으면 지나갈 때까지 감춤 */
  const P3 = new THREE.Vector3(), body = r => { if (!r || !(r.a > .02)) return null; const e = r.root.elements, k = r.big || 1; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const h of [0, 1.65 * k]) for (const w of [-.6 * k, .6 * k]) { P3.set(e[12], e[13] + h, e[14]).applyMatrix4(C.cam.matrixWorldInverse); if (P3.z > .1) return null; P3.z = Math.min(P3.z, -.35); P3.x += w; P3.applyMatrix4(C.cam.projectionMatrix); const x = (P3.x * .5 + .5) * innerWidth, y = (.5 - P3.y * .5) * innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { left: x0, right: x1, top: y0, bottom: y1 }; };
  const crowd = () => [body(MT && MT.on && MT.R), body(MT && MT.rd && MT.rd.on && MT.rd.R), body(F && F.man.on && F.man.r), ...['bub', 'bub2'].map(i => $(i).hidden ? null : $(i).getBoundingClientRect())];
  let mq = null; const ask = p => { if (!p !== !mq || p && (p[0] !== mq[0] || p[1] !== mq[1])) moved = true; mq = p; };   // 앱이 준 자리. 그리기 바로 앞에서(캐릭터가 이번 장면 자리로 옮긴 뒤) 겹치는지 보고 띄움
  let mw = 0; const met = (p, dt) => { if (!p) return null; if (crowd().some(r => r && r.left < p[0] + 114 && r.right > p[0] - 10 && r.top < p[1] + 122 && r.bottom > p[1] - 10)) mw = .7; else if (mw > 0) mw -= dt; return mw > 0 ? null : p; };
  let mr = null, mt = ''; const mir = p => { const e = $('mir'); if (!p) { if (mr) { mr = null; C.setMir(null); e.hidden = true; } return; }
    if (!mr || mr.x !== p[0] || mr.y !== p[1]) { mr = { x: p[0], y: p[1], w: 104, h: 112 }; C.setMir(mr); e.style.left = p[0] + 'px'; e.style.top = p[1] + 'px'; e.hidden = false; } const s = Math.round(-gap) + ' m'; if (s !== mt) $('mirD').textContent = mt = s; };
  /* 1/2 보스 "주행중 멈추는데? · 키가 안먹힘": 그리다 오류가 30장면 이어지거나, 장면 사이가 0.4초 넘게 벌어진 시간이 5초 쌓이면 3D를 접고 지도로 이어 감(기록·거리는 앱이 세므로 그대로).
     여는 중(처음 8초)과 앱을 떠났다 온 사이는 안 셈. 한 장면 안에서 끝없이 도는 것은 여기서 못 끊음 → 앱의 L3K 가 다음번에 지도로 시작 */
  let bad = 0, lag = 0, f0 = 0, t0 = 0, away = false; document.addEventListener('visibilitychange', () => { away = true; });
  function frame(now) {
    if (dead) return; requestAnimationFrame(frame); let on = false; try { on = step(now); } catch (e) { console.warn(e); if (++bad >= 30) return fail(1); return; } if (!on) { if (on === null) f0 = 0; return; } bad = 0;
    const t = performance.now(), g = f0 && !away ? t - f0 : 0; f0 = t; away = false; if (!t0) t0 = t; if (RUN && t - t0 > 8000 && g) { lag = g > 400 ? lag + g : Math.max(0, lag - g); if (lag > 5000) fail(1); }
  }
  /* 한 장면. 그렸으면 true, 쉬는 중(안 보임·서 있음)이면 null, 아직 때가 아니면 false */
  function step(now) {
    if (now - last < Math.max(14, LITE[lite][1])) return false; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (SK && SK.on) { fr = ft = 0; try { SK.fly(dt, innerWidth, innerHeight); } catch (e) { console.warn(e); SK.end(); } return null; }   /* 열기구를 타는 동안은 하늘만 그림 */ let want = kmh, tgt = null;
    if (RUN) { let q = null; try { q = parent.l3Now(ID); } catch (e) {} if (!q || !q.show) { fr = ft = 0; return null; } const lt = Math.min(LITE.length - 1, q.lite || 0); if (lt !== lite) { lite = lt; fr = ft = 0; size(); } rq = q; C.top = q.top || 0; want = q.kmh; tgt = q.m; if (C.sport !== q.act || hb !== q.hb) { C.sport = q.act; hb = q.hb || 0; mode(); } }   // 'walk' · 'run' · 'bike' — 자전거일 때만 앞에 핸들, 속도계(앱이 그림) 바로 위
    if (!grab && look && now - let0 > 3000) { look *= Math.exp(-dt / .45); if (Math.abs(look) < .004) look = 0; }   // 손을 떼고 3초 뒤 천천히 앞으로
    v += (want / 3.6 - v) * (1 - Math.exp(-dt / .3)); if (want <= 0 && v < .02) v = 0;
    let d = v * dt; if (tgt !== null) { const e = near(tgt - m); d = Math.abs(e) > 25 ? e : want > 0 ? Math.max(0, d + (e - d) * Math.min(1, dt * 1.5)) : 0; }   // 앱 거리에 부드럽게 맞춤 · 멀리 다르면 바로 그 자리로
    if (look !== C.look) { C.setLook(look); moved = true; }
    m = ((m + d) % len + len) % len; if (info.hop && !hold && (m < info.hop[0] || m >= info.hop[1])) { try { parent.l3Hop(m, kmh); } catch (e) {} return null; }   // 긴 코스는 여러 조각: 조각 끝을 지나면 앱이 다음 조각을 엶
    if (RUN) past(dt);
    if (d || moved) still = 0; else still += dt; moved = false; if (still > (WX && WX.f ? 20 : .5) /* 눈·비가 오는 중이면 서 있어도 20초는 더 내림 */) { fr = ft = 0; return null; }   // 멈추면 그리지 않음(배터리)
    drawn += dt; C.set(fit(m)); if (WX) { if (rq && rq.wx !== undefined && rq.wx !== wq) { wq = rq.wx; WX.set(wq || { k: 'clear' }); } WX.tick(dt); } if (FE) try { FE.tick(C.s); } catch (e) { console.warn(e); FE.stop(); FE = null; } if (SK) SK.tick(C.s, C.D.len - C.s, dt); if (OL) { if (OL.on || OL.fl) { moved = true; if (OL.on && F && F.cur && OL.t < .2) F.stop(); } try { OL.tick(C.s, dt); } catch (e) { console.warn(e); try { OL.off(); } catch (x) {} OL = null; } }
    if (F) try { F.tick(dt, C.s, v, { busy: rq && rq.busy || oldOn() || MT && (MT.on || MT.rd && MT.rd.on), hub: hubNear() }); } catch (e) { console.warn(e); F.stop(); F = null; }
    if (MT) try { MT.tick(dt, C.s, v, { act: C.sport, busy: rq && rq.busy || oldOn(), hub: hubNear(), fun: F, me: rq && rq.me, hike: HK }); } catch (e) { console.warn(e); MT.stop(); MT = null; }
    if (CR) try { CR.tick(dt, C.s, v, { act: RUN ? C.sport : 'run', hide: oldOn() || MT && MT.rd && MT.rd.on, guest: F && F.man.on || MT && MT.on, fun: F, meet: MT }); if (CR.pick) moved = true; } catch (e) { console.warn(e); try { CR.off(); } catch (x) {} CR = null; }
    if (HK) try { HK.tick(dt, C.s, v, { quiet: rq && rq.busy || MT && (MT.on || MT.rd && MT.rd.on) || F && F.cur }); } catch (e) { console.warn(e); HK.stop(); HK = null; } mir(met(mq, dt)); C.draw(drawn); ghost(); if (!RUN) dock();
    if (lite) return true; fr++; ft += dt; if (ft >= 1) { const f = fr / ft; if (RUN) try { parent.l3Fps = f; } catch (e) {} fr = ft = 0; slow = f < 34 ? slow + 1 : 0; if (slow >= 2) { slow = 0; if (dpr > 1.3) { dpr = Math.max(1.3, dpr - .35); size(); } else if (C.Q < 2) C.setQ(C.Q + 1); else if (dpr > 1) { dpr = 1; size(); } } }   // 느린 폰: 선명함 → 나무 → 그림자 차례로 줄임
    return true;
  }
  /* 화면을 좌우로 밀면 옆 풍경 (12/26 보스). 풍경이 손가락을 따라오게: 왼쪽으로 밀면 오른쪽이 보임. 멈춰 있을 땐 미는 동안만 그림 */
  let look = 0, grab = null, let0 = 0; const cv = $('gl');
  cv.addEventListener('pointerdown', e => { if (grab || !C) return; grab = { id: e.pointerId, x: e.clientX }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener('pointermove', e => { if (!grab || e.pointerId !== grab.id || !C) return; const w = 2 * Math.atan(Math.tan(C.cam.fov * Math.PI / 360) * C.cam.aspect) / innerWidth; look = Math.max(-1.4, Math.min(1.4, look - (e.clientX - grab.x) * w * 1.8)); if (SK && SK.on) { SK.drag((e.clientX - grab.x) * w * 1.4); look = 0; } grab.x = e.clientX; if (Math.abs(look) > .1) tip(false); });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (grab && e.pointerId === grab.id) { grab = null; let0 = performance.now(); } });
  const tip = on => { const t = $('tip'); try { if (on) { if (localStorage.bgsj_vrlook) return; t.textContent = T[6]; t.hidden = false; setTimeout(() => tip(false), 6000); } else if (!t.hidden) { t.hidden = true; localStorage.bgsj_vrlook = 1; } } catch (e) { t.hidden = true; } };   // 처음 한 번만 알려 줌
  /* 깜짝 볼거리와 함께 뛰는 캐릭터 (12/29): 코스 자료에 fun.json 이 있을 때만(info.fun). 못 받아도 코스는 그대로 달림 */
  /* 계절·날씨·배너 (12/31): info.sea 오늘의 계절 판, info.wx 그곳 날씨, info.fest 배너와 축제장. 하나라도 못 받으면 그것만 빼고 그대로 달림 */
  const SE = info.sea || null; let WX = null, FE = null, wq = info.wx, NOW = info.now || 0;
  let F = null, MT = null, HK = null, rq = null, fun = ''; const hubNear = () => { let r; for (const s of info.spots || []) { const e = near(s[0] - m); if (r === undefined || Math.abs(e) < Math.abs(r)) r = e; } return r; };   // 가장 가까운 거점까지 몇 m (지나왔으면 음수)
  const app = (k, d) => { if (RUN) try { return parent.l3Fun && parent.l3Fun(k, d); } catch (e) {} };
  const lib = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/' + f + '.js' + V; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const fest = () => lib('vfest').then(() => dead ? null : Fest.load(C, { lang: Q.get('lang') || 'ko', name: info.name || '', app: info.app, now: NOW, sea: SE ? SE.id : ['w', 'w', 'p', 'p', 'p', 's', 's', 's', 'a', 'a', 'a', 'w'][new Date(NOW || Date.now()).getMonth()] })).then(f => { if (!f || dead) return; if (FE) FE.stop(); window.fest = FE = f; moved = true; }).catch(e => console.warn('fest', e));
  /* 완주 열기구 (12/31): 결승선 위로 내려오고, 앱(완주 창)이나 둘러보기 단추가 skyRide 를 부르면 함양 하늘로. 못 받으면 단추가 안 나옴 */
  let SK = null; const sky = () => lib('vsky').then(() => dead ? null : Sky.load(C, { ...info.sky, lang: Q.get('lang') || 'ko', name: info.name || '', app: info.app, winter: SE && SE.id === 'w' })).then(s => { if (!s || dead) return; window.sky = SK = s; const b = $('skb'); if (b) b.hidden = false; moved = true; }).catch(e => console.warn('sky', e));
  window.skyRide = done => { if (!SK || SK.on || dead) return false; if (WX) SK.o.snow = C.U.uSn.value; SK.ride(() => { size(); C.fill(); moved = true; done && done(); }); return true; }; window.skyOn = () => !!SK;
  /* 천 년 전 상림 (12/31): 한 구간이 숲이 생기던 때로 바뀜. 그동안 볼거리와 마주 오는 응원은 쉼. 못 받으면 그 구간도 오늘 모습 그대로 */
  let OL = null; const oldOn = () => !!OL && OL.near(C.s), old = kit => kit.then(() => lib('vold')).then(() => dead ? null : Old.load(C, { lang: Q.get('lang') || 'ko', say: (k, d) => app(k, d) })).then(o => { if (!o || dead) return; window.old = OL = o; const b = $('olb'); if (b) b.hidden = false; moved = true; }).catch(e => console.warn('old', e));
  /* 머리 모양으로 구별하는 J와 R (2027-01-02, 실험실 폰의 상림만: info.crew). 못 받으면 예전 모습 그대로 달림 */
  let CR = null; const crew = kit => kit.then(() => lib('vhair')).then(() => lib('vcrew')).then(() => dead ? null : Crew.load(C, { v: V })).then(c => { if (!c || dead) return; window.crew = CR = c; moved = true; if (!RUN) mep(); }).catch(e => console.warn('crew', e));
  /* 둘러보기의 '내 캐릭터' 단추: 남녀, 머리, 옷을 고르면 앞에서 달리는 모습이 바로 바뀜 */
  function mep() {
    const N = { ko: ['내 캐릭터', '남자', '여자', '머리', '옷', '다 골랐어요'], en: ['My character', 'Man', 'Woman', 'Hair', 'Outfit', 'Done'], zh: ['我的角色', '男', '女', '发型', '衣服', '选好了'], ja: ['マイキャラクター', '男性', '女性', '髪型', '服', '決定'], vi: ['Nhân vật của tôi', 'Nam', 'Nữ', 'Tóc', 'Áo', 'Xong'], fr: ['Mon personnage', 'Homme', 'Femme', 'Cheveux', 'Tenue', 'Terminé'], es: ['Mi personaje', 'Hombre', 'Mujer', 'Pelo', 'Ropa', 'Listo'] }[Q.get('lang')] || ['My character', 'Man', 'Woman', 'Hair', 'Outfit', 'Done'];
    const st = document.createElement('style'), r = document.createElement('div'), b = document.createElement('div'); st.textContent = '#dock.pick>*:not(#mep){display:none}#mep{display:grid;gap:8px}#mep[hidden]{display:none}#mep .row b{flex:2;display:grid;place-content:center;text-align:center;font-size:15px}#mep .row button.s{flex:1;font-size:20px}'; document.head.appendChild(st);
    b.className = 'row'; b.innerHTML = '<button>' + N[0] + '</button>'; r.id = 'mep'; r.hidden = true; r.innerHTML = '<div class="row"><button data-w="m">' + N[1] + '</button><button data-w="f">' + N[2] + '</button></div>' + [['h', N[3]], ['s', N[4]]].map(([k, t]) => '<div class="row"><button class="s" data-k="' + k + '" data-n="-1" aria-label="' + t + ' -">‹</button><b data-t="' + k + '"></b><button class="s" data-k="' + k + '" data-n="1" aria-label="' + t + ' +">›</button></div>').join('') + '<div class="row"><button data-x="1" aria-pressed="true">' + N[5] + '</button></div>'; $('sp').after(b); $('dock').appendChild(r);
    const show = q => { r.querySelectorAll('[data-w]').forEach(e => e.setAttribute('aria-pressed', e.dataset.w === q.w)); r.querySelector('[data-t=h]').textContent = N[3] + ' ' + q.h + '/' + q.hn; r.querySelector('[data-t=s]').textContent = N[4] + ' ' + q.s + '/' + q.sn; moved = true; };
    b.onclick = () => { if (!CR) return; CR.pick = 1; CR.sp = 0; r.hidden = false; $('dock').classList.add('pick'); show(CR.info()); size(); };
    r.onclick = e => { const k = e.target.closest('button'); if (!k || !CR) return; if (k.dataset.x) { CR.pick = 0; r.hidden = true; $('dock').classList.remove('pick'); size(); moved = true; return; } show(k.dataset.w ? CR.turnTo('w', k.dataset.w) : CR.turnTo(k.dataset.k, +k.dataset.n)); };
  }
  function funLoad() {
    const add = lib; if (info.fest) fest(); if (info.sky) sky();
    const face = 'img/who/face3.webp' + V, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, lang = Q.get('lang') || 'ko', kit = add('vfun'); if (info.old) old(kit); if (info.crew) crew(kit);
    if (info.fun) kit.then(() => add('vfunk')).then(() => dead ? null : Fun.load(C, face, { bub: $('bub'), lang, calm, seen: () => app('seen'), on: x => { app('on', x); if (!x) fun = ''; }, show: d => { fun = F.tr(d.name); app('show', d); }, meet: d => app('meet', d) })).then(f => { if (!dead) window.fun = F = f; }).catch(e => console.warn('fun', e));
    /* 산길의 등산객 (12/29 보스 "등산객은 허수아비같음"): 산 코스에서만. 걷고 쉬고 인사함 */
    /* 두 차로 찻길(hy)에서는 등산객 대신 자전거와 오토바이가 자기 차로로 지나감 (2027-01-01 보스 "중앙을 막 넘나들고 그러지는 않거든") */
    if (C.D.hy || C.D.tl) kit.then(() => add(C.D.hy ? 'vroad' : 'vhike')).then(() => dead ? null : (C.D.hy ? Riders : Hikers).load(C, { bub: $('bub2'), lang, id: ID })).then(h => { if (h && !dead) window.hikers = HK = h; }).catch(e => console.warn('hike', e));
    /* 맞은편에서 와서 응원하고 지나가는 캐릭터 (12/29 보스 "캐릭터가 코스에 오가는거 좋음"): 모든 3D 길. 못 받아도 코스는 그대로 */
    kit.then(() => add('vmeet')).then(() => new Promise((ok, no) => new THREE.TextureLoader().load(face, ok, undefined, no))).then(X => { if (dead) return; X.colorSpace = THREE.NoColorSpace; X.anisotropy = 2; return Meet.load(C, X, { bub: $('bub'), lang, calm, line: x => app('line', x), on: x => app('on', x), hit: () => app('hit') }); }).then(m => { if (m && !dead) window.meet = MT = m; }).catch(e => console.warn('meet', e));
  }
  /* 둘러보기에서만: 오늘 · 눈 오는 날 · 비 오는 날 · 축제 날을 골라 미리 봄 (12/31). 운동 중에는 진짜 날짜와 날씨 */
  const PV = { ko: ['오늘', '눈 오는 날', '비 오는 날', '축제 날'], en: ['Today', 'Snowy', 'Rainy', 'Festival'], zh: ['今天', '下雪天', '下雨天', '节日当天'], ja: ['今日', '雪の日', '雨の日', '祭りの日'], vi: ['Hôm nay', 'Ngày tuyết', 'Ngày mưa', 'Ngày hội'], fr: ["Aujourd'hui", 'Neige', 'Pluie', 'Jour de fête'], es: ['Hoy', 'Nieve', 'Lluvia', 'Día de fiesta'] };
  if (!RUN && info.wx !== undefined) { const r = document.createElement('div'), P = PV[Q.get('lang')] || PV.en; r.className = 'row'; r.id = 'pv'; r.innerHTML = P.map((t, i) => i === 3 && !info.fest || i === 1 && SE && SE.id !== 'w' ? '' : '<button data-i="' + i + '" aria-pressed="' + !i + '">' + t + '</button>').join(''); $('sp').after(r);
    if (info.old) { const k = document.createElement('div'); k.className = 'row'; k.id = 'olb'; k.hidden = true; k.innerHTML = '<button>' + ({ ko: '⏳ 천 년 전 상림으로', en: '⏳ Go back 1,100 years', zh: '⏳ 回到千年前', ja: '⏳ 千年前の上林へ', vi: '⏳ Về nghìn năm trước', fr: '⏳ Remonter 1 100 ans', es: '⏳ Volver 1100 años atrás' }[Q.get('lang')] || '⏳ Go back 1,100 years') + '</button>'; k.onclick = () => { if (!OL || !C) return; let a = 0, b = len; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (fit(c) < OL.D.from - 9) a = c; else b = c; } m = a; moved = true; }; r.after(k); }
    if (info.sky) { const k = document.createElement('div'); k.className = 'row'; k.id = 'skb'; k.hidden = true; k.innerHTML = '<button>' + ({ ko: '🎈 열기구 타고 명산 15곳 보기', en: '🎈 See 15 peaks by balloon', zh: '🎈 乘热气球看15座名山', ja: '🎈 熱気球で名山15座を見る', vi: '🎈 Đi khinh khí cầu ngắm 15 ngọn núi', fr: '🎈 Voir 15 sommets en ballon', es: '🎈 Ver 15 montañas en globo' }[Q.get('lang')] || '🎈 See 15 peaks by balloon') + '</button>'; k.onclick = () => window.skyRide(); r.after(k); }
    r.onclick = e => { const b = e.target.closest('button'); if (!b || !C) return; const i = +b.dataset.i; r.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (WX) WX.set(i === 1 ? { k: 'snow', f: .8 } : i === 2 ? { k: 'rain', f: .7 } : i === 3 ? { k: 'clear' } : info.wx || { k: 'clear' }, true); if (info.fest) { const n = i === 3 && FE ? FE.next() : info.now || 0; if (n !== NOW) { NOW = n; fest(); } } moved = true; };
    if (!info.wx) for (const t of [1500, 4000, 9000]) setTimeout(() => { let n = null; try { n = parent.l3Info(ID, RUN).wx; } catch (e) {} if (!dead && WX && n && !info.wx) { info.wx = n; if (r.querySelector('[data-i="0"]').getAttribute('aria-pressed') === 'true') { WX.set(n); moved = true; } } }, t); }
  let dk = 0; function dock(force) { const n = performance.now(); if (!force && n - dk < 200) return; dk = n; $('km').textContent = (m / 1000).toFixed(2) + ' km'; $('kl').textContent = (len / 1000).toFixed(2) + ' km'; if (document.activeElement !== $('bar') || !hold) $('bar').value = m / len * 1000;
    const s = (info.spots || []).find(s => { const e = near(s[0] - m); return e > -12 && e < 70; }); $('spot').textContent = fun || (s ? s[1] : ''); }
  let hold = false; $('bar').oninput = e => { hold = true; m = e.target.value / 1000 * len % len; moved = true; }; $('bar').onchange = () => { hold = false; };
  $('sp').innerHTML = [[0, T[5]], [5, T[2]], [10, T[3]], [30, T[4]]].map(([k, n]) => '<button data-k="' + k + '">' + n + '</button>').join('');
  const pick = k => { kmh = k; document.querySelectorAll('#sp button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === k)); }; $('sp').onclick = e => { const b = e.target.closest('button'); if (b) pick(+b.dataset.k); }; pick([0, 5, 10, 30].includes(+Q.get('k')) && Q.get('k') !== null ? +Q.get('k') : 5);
  /* 지도·사진 자료 출처 전체 글 (ODbL·MIT 표시 조건): data/vr/<코스>/SOURCES.txt */
  const ST = { ko: ['자료 출처 전체 보기', '닫기'], en: ['View all sources', 'Close'], zh: ['查看全部资料来源', '关闭'], ja: ['資料の出典をすべて見る', '閉じる'], vi: ['Xem toàn bộ nguồn dữ liệu', 'Đóng'], fr: ['Voir toutes les sources', 'Fermer'], es: ['Ver todas las fuentes', 'Cerrar'] }, SL = ST[Q.get('lang')] || ST.en;
  $('sb').textContent = SL[0]; $('fx').textContent = SL[1]; $('fx').onclick = () => { $('full').hidden = true; };
  $('sb').onclick = () => { $('full').hidden = false; if (!$('ft').textContent) fetch(base + 'SOURCES.txt' + V).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => { $('ft').textContent = t; }).catch(() => { $('ft').textContent = $('src').textContent; }); };
  window.vrFree = () => { dead = true; clearTimeout(limit); F = WX = FE = SK = OL = CR = null; if (C) { try { C.R.dispose(); C.R.forceContextLoss(); } catch (e) {} C = null; } };   // 닫을 때 그래픽 메모리를 바로 돌려줌
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); fail(); });
  const base0 = 'data/vr/' + ID + '/', base = info.dir ? 'data/vr/' + info.dir + '/' : base0, opt = info.opt || {},   // info.dir: 실험실에만 보이는 새 판(달라진 파일만 들어 있음)
    at = u => (opt.from && /^(trees|leaves|t_grass|near)\./.test(u) ? 'data/vr/' + opt.from + '/' : /^(folk|meet|hiker?|road)\./.test(u) /* 사람 그림은 어느 코스든 한 벌 */ || opt.common && !(opt.own || []).includes(u.split('.')[0]) && /^(trees|leaves|t_\w+|dapple|sky|near)\./.test(u) ? 'data/vr/common/' : info.dir && !(/-v3$/.test(info.dir) ? /^(course|props|fun|fest|fly|old|near|c\d+)\.json$|^(g1|sg|fl|fly|trees|leaves|t_litter|t_bark)\.webp$/ : /^(course|props|fun|c\d+)\.json$|^(g1|sg)\.webp$/).test(u) ? base0 : base) + u + V,   // 여러 코스가 함께 쓰는 재료는 common/ 한 벌
    io = { json: u => fetch(at(u)).then(r => { if (!r.ok) throw Error(u); return r.json(); }), tex: u => new Promise((ok, no) => new THREE.TextureLoader().load(at(u), ok, undefined, no)) };
  const get = { json: u => fetch('data/vr/' + u + V).then(r => { if (!r.ok) throw Error(u); return r.json(); }), tex: u => new Promise((ok, no) => new THREE.TextureLoader().load('data/vr/' + u + V, ok, undefined, no)) };
  (SE || info.wx !== undefined ? lib('vwx').catch(e => console.warn('wx', e)) : Promise.resolve()).then(() => Course.load($('gl'), base, p => { $('pb').style.width = Math.round(p * 100) + '%'; }, SE && window.Season ? Season.wrap(io, SE, get) : io, opt)).then(c => {
    if (dead) { try { c.R.dispose(); c.R.forceContextLoss(); } catch (e) {} return; }
    clearTimeout(limit); C = c; window.course = c; len = info.len || c.D.len; if (info.q) try { C.setQ(info.q); } catch (e) {}   /* 무거운 코스는 처음부터 한 단계 줄여 그림 */ try { const q = RUN && parent.l3Now(ID); if (q) m = q.m; else if (!RUN && Q.get('at')) m = Math.max(0, Math.min(len, +Q.get('at') || 0)); } catch (e) {} if (window.Weather && info.wx !== undefined) window.wx = WX = new Weather(C).set(info.wx || { k: 'clear' }, true); size(); addEventListener('resize', size); C.set(fit(m)); C.draw(0); if (!RUN) dock(true); $('load').hidden = true; tip(true); requestAnimationFrame(t => { last = t; frame(t); }); funLoad();
  }).catch(e => { console.warn(e); fail(); });
}
