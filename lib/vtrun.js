/* 빌딩 오르기 3D 화면 (12/28): 앱이 잰 '오른 높이'만큼 계단을 올라감. 그리는 일은 lib/vtower.js
   · run=1: 높이는 앱(parent.vtNow)이 정함 → { show, hb(아래 칸 높이 px), m(오른 높이 m), v(1초에 오르는 m) } · 없으면 둘러보기 */
{
  const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), RUN = Q.get('run') === '1', ID = (Q.get('c') || '').replace(/[^\w-]/g, ''), V = '?v=' + (Q.get('v') || ''), LG = Q.get('lang') || 'ko';
  const X = { ko: ['빌딩을 세우는 중', '이 폰에서는 3D 빌딩을 못 열어요', '밀면 둘레가 보여요', '그림으로', '멈춤', '천천히', '빠르게', '전체 보기'], en: ['Opening the tower', "This phone can't open the 3D tower", 'Swipe to look around', 'Flat view', 'Pause', 'Slow', 'Fast', 'Whole tower'], zh: ['正在打开大楼', '此手机无法打开3D大楼', '滑动可环顾四周', '平面图', '暂停', '慢速', '快速', '看全楼'], ja: ['ビルを開いています', 'この端末では3Dビルを開けません', 'スワイプで周りを見られます', '平面図へ', '停止', 'ゆっくり', '速く', '全体を見る'],
    vi: ['Đang mở tòa nhà', 'Điện thoại này không mở được tòa nhà 3D', 'Vuốt để ngắm xung quanh', 'Xem hình phẳng', 'Dừng', 'Chậm', 'Nhanh', 'Toàn cảnh'], fr: ['Ouverture de la tour', "Ce téléphone ne peut pas ouvrir la tour 3D", 'Glissez pour regarder autour', 'Vue simple', 'Pause', 'Lent', 'Rapide', 'Vue entière'], es: ['Abriendo la torre', 'Este teléfono no puede abrir la torre 3D', 'Desliza para mirar alrededor', 'Vista plana', 'Pausa', 'Lento', 'Rápido', 'Torre completa'] }, T = X[LG] || X.en;
  document.documentElement.lang = LG; document.body.className = (RUN ? 'run ' : '') + (Q.get('skin') === 'light' ? '' : 'dark'); $('msg').textContent = T[0]; /* '그림으로' 글자는 12/29 앱의 지도 단추(빌딩 그림 ↔ 3D)로 옮김 */
  let C = null, dead = false, m = 0, v = 0, last = 0, drawn = 0, still = 0, dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, fr = 0, ft = 0, moved = true, hb = 0, top0 = 0, spd = .25, intro = 0;
  const fail = () => { if (dead) return; dead = true; clearTimeout(limit); $('load').hidden = false; $('msg').textContent = T[1]; $('pb').parentNode.hidden = true; if (RUN) try { parent.vtBad(T[1]); } catch (e) {} };   // 운동 중엔 앱이 그림 화면으로 되돌림
  const limit = setTimeout(fail, 40000), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lite = 0; const LITE = [[1, 0], [.72, 30], [.6, 46], [.5, 62]];   // 응원 캐릭터가 나온 8초 동안 가볍게 그림(lib/vrun.js 와 같음)
  const size = () => { if (!C || !innerWidth || !innerHeight) return; const w = innerWidth, h = innerHeight; C.size(w, h, Math.min(dpr, Math.sqrt(11e5 / (w * h))) * LITE[lite][0]); if (RUN && h > w) C.cam.setViewOffset(w, h, 0, h * .09, w, h); else C.cam.clearViewOffset(); $('cr').style.bottom = hb ? hb + (h > w ? 14 : -6) + 'px' : ''; moved = true; if (drawn) C.draw(drawn); };
  const open = () => { if (!CALM) { intro = 1e-4; C.fly = intro; } };   // 처음에 빌딩 전체를 한 번 보여 주고 계단으로 다가감(4.5초, 만지면 바로 끝)
  function frame(now) {
    if (dead) return; requestAnimationFrame(frame); if (now - last < Math.max(14, LITE[lite][1])) return; const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; let tgt = null, want = spd;
    if (RUN) { let q = null; try { q = parent.vtNow(); } catch (e) {} if (!q || !q.show) { fr = ft = 0; return; } rq = q; want = q.v; tgt = Math.min(q.m, C.D.gain); const lt = Math.min(LITE.length - 1, q.lite || 0); if (hb !== q.hb || lt !== lite) { if (lt !== lite) fr = ft = 0; lite = lt; hb = q.hb || 0; size(); }
      if (tgt < m - C.D.gain * .5 && m > C.D.gain * .9) { if (!top0) { top0 = now; if (q.snd && C.D.chime) chime(); } if (now - top0 < 20000) { tgt = C.D.gain; want = 0; } else { top0 = 0; m = tgt; open(); } } else top0 = 0; }   // 꼭대기에 닿으면 20초 풍경을 본 뒤 다시 아래부터
    if (intro) { intro += dt / (C.D.introT || 4.5); if (intro >= 1) intro = 0; C.fly = intro; moved = true; }
    if (!grab && (lx || ly) && now - let0 > 3000) { const k = Math.exp(-dt / .5); lx *= k; ly *= k; if (Math.abs(lx) + Math.abs(ly) < .004) lx = ly = 0; }
    v += (want - v) * (1 - Math.exp(-dt / .4)); if (want <= 0 && v < .002) v = 0; let d = v * dt;
    if (tgt !== null) { const e = tgt - m; d = Math.abs(e) > 12 ? e : e > 0 ? Math.min(e, Math.max(0, d + (e - d) * Math.min(1, dt * 1.2))) : 0; }
    if (lx !== C.look || ly !== C.tilt) { C.setLook(lx, ly); moved = true; }
    m = Math.max(0, Math.min(C.D.gain, m + d)); if (d || moved || C.fade) still = 0; else still += dt; moved = false; if (still > .5) { fr = ft = 0; return; }   // 멈추면 그리지 않음(배터리)
    drawn += dt; C.set(m); if (MT) try { Steps.tick(MT, dt, m, v, rq); } catch (e) { console.warn(e); MT.stop(); MT = null; C.eye = null; } C.draw(drawn); if (!RUN) dock();
    if (lite) return; fr++; ft += dt; if (ft >= 1) { const f = fr / ft; if (RUN) try { parent.l3Fps = f; } catch (e) {} fr = ft = 0; slow = f < 34 ? slow + 1 : 0; if (slow >= 2) { slow = 0; if (dpr > 1.3) { dpr = Math.max(1.3, dpr - .35); size(); } else if (C.Q < 2) C.setQ(C.Q + 1); else if (dpr > 1) { dpr = 1; size(); } } }   // 느린 폰: 선명함 → 멀리 있는 나무 → 가까운 나무 차례로 줄임
  }
  /* 마주 내려오며 응원하고 지나가는 캐릭터 (12/29): 운동 중에만. 못 받아도 계단은 그대로 */
  let MT = null, rq = null; const app = (k, d) => { try { return parent.l3Fun && parent.l3Fun(k, d); } catch (e) {} };
  function meetLoad() { const add = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/' + f + '.js' + V; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    add('vfun').then(() => add('vmeet')).then(() => add('vsteps')).then(() => new Promise((ok, no) => new THREE.TextureLoader().load('img/who/face3.webp' + V, ok, undefined, no))).then(X => { if (dead) return; X.colorSpace = THREE.NoColorSpace; X.anisotropy = 2;
      return Steps.load(C, X, { bub: $('bub'), lang: LG, calm: CALM, line: x => app('line', x), on: x => app('on', x), hit: () => app('hit'), io: { json: u => fetch('data/vr/common/' + u + V).then(r => { if (!r.ok) throw Error(u); return r.json(); }) } }); }).then(m => { if (m && !dead) window.meet = MT = m; }).catch(e => console.warn('meet', e)); }
  /* 꼭대기 종소리(빅벤): 웨스트민스터 종 한 소절 + 큰 종 한 번. 소리 파일 없이 만들어 냄, 앱의 소리를 끄면 안 울림 */
  let ac = null; function chime() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t0 = ac.currentTime + .15, out = ac.createGain(); out.gain.value = .22; out.connect(ac.destination);
    const bell = (f, t, len, a) => { for (const [k, g, d] of [[.5, .55, 1], [1, .8, .8], [1.19, .5, .55], [1.5, .22, .5], [2, .6, .42], [2.51, .22, .28], [3.01, .18, .2], [4.1, .10, .13]]) { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.value = f * k; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a * g * .4, t + .006); e.gain.exponentialRampToValueAtTime(1e-4, t + len * d); o.connect(e); e.connect(out); o.start(t); o.stop(t + len * d + .05); } };
    [415.3, 370, 329.6, 246.9].forEach((f, i) => bell(f, t0 + i * .95, 4.5, .8)); bell(164.8, t0 + 5.4, 9, 1.35); window.rang = (window.rang || 0) + 1; } catch (e) {} }
  let lx = 0, ly = 0, grab = null, let0 = 0; const cv = $('gl');
  cv.addEventListener('pointerdown', e => { if (grab || !C) return; if (intro) { intro = 0; C.fly = 0; moved = true; } grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener('pointermove', e => { if (!grab || e.pointerId !== grab.id || !C) return; const w = C.cam.fov * Math.PI / 180 / innerHeight * 1.5; lx = Math.max(-1.9, Math.min(1.9, lx - (e.clientX - grab.x) * w)); ly = Math.max(-.7, Math.min(.8, ly + (e.clientY - grab.y) * w)); grab.x = e.clientX; grab.y = e.clientY; if (Math.abs(lx) + Math.abs(ly) > .1) tip(false); });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (grab && e.pointerId === grab.id) { grab = null; let0 = performance.now(); } });
  const tip = on => { const t = $('tip'); try { if (on) { if (localStorage.bgsj_vtlook) return; t.textContent = T[2]; t.hidden = false; setTimeout(() => tip(false), 6000); } else if (!t.hidden) { t.hidden = true; localStorage.bgsj_vtlook = 1; } } catch (e) { t.hidden = true; } };
  let dk = 0, hold = false; function dock(f) { const n = performance.now(); if (!f && n - dk < 200) return; dk = n; const D = C.D; $('km').textContent = Math.round(m) + ' m' + (D.eq ? '' : ' · ' + Math.max(1, Math.round(m / D.gain * D.floors)) + 'F'); $('kl').textContent = D.gain + ' m'; if (!hold) $('bar').value = m / D.gain * 1000; }
  $('bar').oninput = e => { hold = true; m = e.target.value / 1000 * C.D.gain; moved = true; }; $('bar').onchange = () => { hold = false; };
  $('sp').innerHTML = [[0, T[4]], [.25, T[5]], [2, T[6]], [-1, T[7]]].map(([k, n]) => '<button data-k="' + k + '">' + n + '</button>').join('');
  const pick = k => { spd = k; document.querySelectorAll('#sp button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === k)); }; $('sp').onclick = e => { const b = e.target.closest('button'); if (!b || !C) return; if (+b.dataset.k < 0) open(); else pick(+b.dataset.k); }; pick(.25);
  window.vrFree = () => { dead = true; if (ac) { try { ac.close(); } catch (e) {} ac = null; } clearTimeout(limit); MT = null; if (C) { try { C.dispose(); } catch (e) {} C = null; } };   // 닫을 때 그래픽 메모리를 바로 돌려줌
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) fail(); });
  Promise.resolve().then(() => Tower.load(cv, 'data/vt/' + ID + '/', p => { $('pb').style.width = Math.round(p * 100) + '%'; }, { q: V, names: LG === 'ko' })).then(c => {
    if (dead) { c.dispose(); return; } clearTimeout(limit); C = c; window.tower = c; try { const q = RUN && parent.vtNow(); if (q) m = Math.min(q.m, c.D.gain); } catch (e) {} open(); size(); addEventListener('resize', size); C.set(m); C.draw(0); if (!RUN) dock(true); $('load').hidden = true; setTimeout(() => tip(true), CALM ? 0 : 5000); requestAnimationFrame(t => { last = t; frame(t); }); if (RUN) meetLoad();
  }).catch(e => { console.warn(e); fail(); });
}
