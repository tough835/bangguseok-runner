/* 12/26 석촌호수 3D (실험실만) — lab3d.html 안에서만 돎. 보스 '실험실에 넣어 줘'
   · 공개 지도(오픈스트리트맵)로 세운 그림 3D: 호수·섬·건물 자리는 진짜, 높이 모르는 건물은 9m, 나무·가로등·창문은 꾸민 것
   · 길 = data/route/seokchon-3k-v4.json (앱 코스와 같은 선). 자료 data/lab3d/seokchon.json
   · ?run=1 = 운동 화면 큰 지도 자리: 위치·속도는 앱(parent.l3Now)이 정하고 여기서는 부드럽게 따라가기만 함 / 없으면 둘러보기 */
{
const $ = id => document.getElementById(id), T = window.THREE;
const Q = new URLSearchParams(location.search), RUN = Q.get('run') === '1';
const W = {   // 눈높이·뒤에서·위에서 · 멈추기·움직이기 · 불러오는 중·3D 안 됨·못 불러옴·폰이 멈춤 · 장면 수·재는 중·끊김 없음·조금 끊김·끊김 · 밀기 안내 · 어림 안내 · 타워·섬·서호·동호
  ko: ['눈높이', '뒤에서', '위에서', '멈추기', '움직이기', '석촌호수를 세우는 중이에요', '이 폰에서는 3D를 켤 수 없어요', '3D를 불러오지 못했어요. 인터넷을 확인해 주세요', '폰이 3D를 멈췄어요. 닫고 다시 열어 주세요', '초당 장면', '재는 중', '끊김 없음', '조금 끊김', '끊김', '화면을 옆으로 밀면 둘러볼 수 있어요', '나무·가로등·창문은 꾸민 것이고, 높이를 모르는 건물은 9m로 세웠어요', '롯데월드타워 555m', '매직아일랜드', '서호', '동호'],
  en: ['Eye level', 'Behind', 'Above', 'Pause', 'Move', 'Building Seokchon Lake…', 'This phone cannot show 3D', 'Could not load 3D. Check your connection', 'The phone stopped 3D. Close and open again', 'frames/s', 'measuring', 'smooth', 'some stutter', 'stutter', 'Swipe sideways to look around', 'Trees, lamps and windows are decorative. Buildings of unknown height are drawn at 9 m', 'Lotte World Tower 555 m', 'Magic Island', 'West Lake', 'East Lake'],
  zh: ['平视', '身后', '俯视', '暂停', '移动', '正在搭建石村湖…', '此手机无法显示3D', '3D加载失败，请检查网络', '手机停止了3D，请关闭后重新打开', '每秒帧数', '测量中', '流畅', '略有卡顿', '卡顿', '左右滑动可环顾四周', '树木、路灯和窗户为装饰，高度不明的建筑按9米绘制', '乐天世界塔 555米', '魔幻岛', '西湖', '东湖'],
  ja: ['目の高さ', '後ろから', '上から', '止める', '動かす', '石村湖を組み立て中です', 'この端末では3Dを表示できません', '3Dを読み込めませんでした。通信を確認してください', '端末が3Dを止めました。閉じて開き直してください', '毎秒コマ数', '計測中', 'なめらか', '少しカクつき', 'カクつき', '横にスワイプすると見回せます', '木・街灯・窓は飾りで、高さ不明の建物は9mで描いています', 'ロッテワールドタワー 555m', 'マジックアイランド', '西湖', '東湖'],
  vi: ['Tầm mắt', 'Phía sau', 'Từ trên', 'Dừng', 'Di chuyển', 'Đang dựng hồ Seokchon…', 'Điện thoại này không hiển thị được 3D', 'Không tải được 3D. Hãy kiểm tra mạng', 'Điện thoại đã dừng 3D. Hãy đóng rồi mở lại', 'khung/giây', 'đang đo', 'mượt', 'hơi giật', 'giật', 'Vuốt ngang để nhìn quanh', 'Cây, đèn và cửa sổ chỉ là trang trí. Tòa nhà không rõ chiều cao được vẽ 9 m', 'Lotte World Tower 555 m', 'Magic Island', 'Hồ Tây', 'Hồ Đông'],
  fr: ['À hauteur d’yeux', 'De dos', 'D’en haut', 'Pause', 'Avancer', 'Construction du lac Seokchon…', 'Ce téléphone ne peut pas afficher la 3D', 'Échec du chargement 3D. Vérifiez la connexion', 'Le téléphone a arrêté la 3D. Fermez puis rouvrez', 'images/s', 'mesure', 'fluide', 'légères saccades', 'saccades', 'Glissez sur le côté pour regarder autour', 'Arbres, lampadaires et fenêtres sont décoratifs. Les bâtiments de hauteur inconnue font 9 m', 'Lotte World Tower 555 m', 'Magic Island', 'Lac Ouest', 'Lac Est'],
  es: ['A la altura', 'Detrás', 'Desde arriba', 'Pausa', 'Mover', 'Construyendo el lago Seokchon…', 'Este teléfono no puede mostrar 3D', 'No se pudo cargar el 3D. Revisa la conexión', 'El teléfono detuvo el 3D. Ciérralo y ábrelo de nuevo', 'cuadros/s', 'midiendo', 'fluido', 'algo entrecortado', 'entrecortado', 'Desliza a los lados para mirar alrededor', 'Árboles, farolas y ventanas son decorativos. Los edificios de altura desconocida miden 9 m', 'Lotte World Tower 555 m', 'Magic Island', 'Lago Oeste', 'Lago Este'] };
const X = W[Q.get('lang')] || W.ko;
const VIEWS = [['eye', X[0]], ['back', X[1]], ['sky', X[2]]];
const SPEEDS = [[4.5, '4.5'], [8, '8'], [20, '20'], [90, '90 km/h']];
const S = { view: 'eye', kmh: RUN ? 0 : 8, on: true, at: 0 };   // at = 출발점에서 온 거리 m
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
$('msg').hidden = false;
const say = t => { $('msg').hidden = false; $('mt').textContent = t; };
const dead = t => { say(t); if (RUN) try { parent.l3Bad(t); } catch (e) {} };   // 운동 중엔 앱이 원래 지도로 되돌림

/* 벽(창문 무늬)과 지붕을 한 덩어리로 묶어 폰이 한 번에 그리게 함 */
function buildings(list) {
  const pos = [], nor = [], uv = [], col = [], c = new T.Color();
  const tones = ['#f4ead8', '#ead9c3', '#e3e6e4', '#d8c3ae', '#f0dfd0', '#cfd8dc'];
  const put = (x, y, z, nx, ny, nz, u, v, s = 1) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); col.push(c.r * s, c.g * s, c.b * s); };
  for (const [h, b, , f] of list) {
    const p = []; for (let i = 0; i < f.length; i += 2) p.push(new T.Vector2(f[i], f[i + 1]));
    if (T.ShapeUtils.area(p) < 0) p.reverse();
    c.set(h > 70 ? tones[2 + (rnd() * 2 | 0) * 3] : tones[rnd() * 6 | 0]);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], d = p[(i + 1) % p.length], L = a.distanceTo(d); if (L < .3) continue;
      const nx = (d.y - a.y) / L, nz = (d.x - a.x) / L, U = Math.max(1, Math.round(L / 3.4)), V = Math.max(1, Math.round((h - b) / 3.2));
      const q = [[a, b, 0, 0], [d, b, U, 0], [d, h, U, V], [a, b, 0, 0], [d, h, U, V], [a, h, 0, V]];
      for (const [e, y, u, v] of q) put(e.x, y, -e.y, nx, 0, nz, u, v, v ? 1 : .62);
    }
    const r = c.clone(); c.lerp(new T.Color('#8f9a98'), .35);
    for (const t of T.ShapeUtils.triangulateShape(p, [])) for (const i of t) put(p[i].x, h, -p[i].y, 0, 1, 0, 0, 0);
    c.copy(r);
  }
  const g = new T.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s));
  A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); A('color', col, 3);
  return g;
}
function windowTexture() {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const win = x > 7 && x < 25 && y > 9 && y < 25, edge = win && (x === 16 || y === 24), i = (y * n + x) * 4;
    d.set(win && !edge ? [112, 142, 158, 255] : [255, 255, 255, 255], i);
  }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
const shape = (r, hole) => { const s = new T.Shape(r.map(([x, y]) => new T.Vector2(x, y))); if (hole) s.holes.push(new T.Path(hole.map(([x, y]) => new T.Vector2(x, y)))); return s; };
function flat(s, y, mat) { const m = new T.Mesh(new T.ShapeGeometry(s), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; }
/* 가운데 선을 따라 폭 w의 띠. y는 숫자 또는 (x,z)→높이 */
function ribbon(pts, w, y, mat, closed) {
  const pos = [], idx = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * w / 2, ny = (b[0] - a[0]) / L * w / 2, h = typeof y === 'function' ? y(p[0], p[1]) : y;
    pos.push(p[0] + nx, h, -(p[1] + ny), p[0] - nx, h, -(p[1] - ny));
    if (i < n - 1 || closed) { const k = i * 2, q = (i + 1) % n * 2; idx.push(k, k + 1, q, q, k + 1, q + 1); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return new T.Mesh(g, mat);
}
const dense = (l, s) => { const o = []; for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / s)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } o.push(l[l.length - 1]); return o; };
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const lam = (c, o) => new T.MeshLambertMaterial(Object.assign({ color: c, side: T.DoubleSide }, o));

function start(D) {
  let R; try { R = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { return dead(X[6]); }
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const sky = new T.Color('#cfe8ee'), scene = new T.Scene(); scene.background = sky; scene.fog = new T.Fog(sky, 260, 1250);
  const cam = new T.PerspectiveCamera(62, 1, .3, 4200);
  scene.add(new T.HemisphereLight('#f4fbff', '#a99f86', 2.1)); const sun = new T.DirectionalLight('#fff0cf', 2.2); sun.position.set(-500, 370, 380); scene.add(sun);

  { const g = new T.SphereGeometry(2200, 24, 14), y = g.attributes.position, c = [], hi = new T.Color('#5fb0d6'), k = new T.Color();
    for (let i = 0; i < y.count; i++) { k.copy(sky).lerp(hi, Math.min(1, Math.max(0, y.getY(i) / 1500))); c.push(k.r, k.g, k.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const dome = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); dome.renderOrder = -1; scene.add(dome);
    const puff = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: .8 }), 60), m = new T.Matrix4();
    for (let i = 0; i < 60; i++) { const a = (i / 5 | 0) * .53, r = 1500; m.makeScale(70 + rnd() * 50, 22 + rnd() * 16, 50).setPosition(Math.cos(a) * r + rnd() * 190, 380 + (i / 5 | 0) * 37 % 260 + rnd() * 26, Math.sin(a) * r + rnd() * 190); puff.setMatrixAt(i, m); } puff.frustumCulled = false; scene.add(puff); }
  const ground = new T.Mesh(new T.PlaneGeometry(5000, 5000), lam('#dcd6c8')); ground.rotation.x = -Math.PI / 2; ground.position.y = -.12; scene.add(ground);
  scene.add(flat(shape(D.park), 0, lam('#8dbb6f')));
  const water = new T.MeshPhongMaterial({ color: '#2f97ab', specular: '#6f6a58', shininess: 70 });
  scene.add(flat(shape(D.lake), .06, water), flat(shape(D.island), .5, lam('#cdbfa5')));

  /* 큰길. 두 호수 사이의 송파대로는 다리로 띄워 길이 밑으로 지나가게 함 */
  const rise = (x, y) => { const d = Math.hypot(x + 50, y - 44); return .02 + 6.2 * Math.max(0, Math.min(1, (150 - d) / 70)); };
  D.roads.forEach(([w, l], i) => { const p = dense(l, 12), y = i ? .03 : rise;
    scene.add(ribbon(p, w, y, lam('#8d9296')), ribbon(p, .5, i ? .07 : (a, b) => rise(a, b) + .06, lam('#fff6d8')));
    if (!i) for (const s of [-1, 1]) { const e = p.map((q, k) => { const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] - (b[1] - a[1]) / L * s * w / 2, q[1] + (b[0] - a[0]) / L * s * w / 2]; }).filter(q => rise(...q) > .3);
      const rail = new T.MeshLambertMaterial({ color: '#c9c4b6', side: T.DoubleSide }), pos = []; for (let k = 0; k < e.length - 1; k++) { const [a, b] = [e[k], e[k + 1]], ya = rise(...a), yb = rise(...b); const lo = v => v > 5.6 ? v - 1.1 : 0; pos.push(a[0], lo(ya), -a[1], b[0], lo(yb), -b[1], b[0], yb + 1, -b[1], a[0], lo(ya), -a[1], b[0], yb + 1, -b[1], a[0], ya + 1, -a[1]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); scene.add(new T.Mesh(g, rail)); }
  });

  const curve = new T.CatmullRomCurve3(D.loop.map(([x, y]) => new T.Vector3(x, 0, -y)), true, 'centripetal'); curve.arcLengthDivisions = 1600; const LEN = curve.getLength();
  const at = m => curve.getPointAt(((m % LEN) + LEN) % LEN / LEN), path = []; for (let i = 0; i < 1200; i++) { const p = curve.getPointAt(i / 1200); path.push([p.x, -p.z]); }
  scene.add(ribbon(path, 4.6, .1, lam('#efe3c8'), true), ribbon(path, 3.2, .14, lam('#c9705a'), true), ribbon(path, .1, .17, lam('#fff3e2'), true));
  const newLine = ribbon(path, 7, 8.6, new T.MeshBasicMaterial({ color: '#0b6fa8', side: T.DoubleSide, depthTest: false }), true);
  newLine.renderOrder = 2; scene.add(newLine);
  const here = new T.Mesh(new T.SphereGeometry(13, 18, 12), new T.MeshBasicMaterial({ color: '#ff6b4a', depthTest: false })); here.renderOrder = 4; scene.add(here);   // 위에서 볼 때 지금 자리

  scene.add(new T.Mesh(buildings(D.b), new T.MeshLambertMaterial({ vertexColors: true, map: windowTexture() })));
  const tw = new T.Mesh(new T.LatheGeometry([[36, 0], [35, 120], [31, 260], [24, 400], [15, 510], [8, 555], [0, 555]].map(([r, h]) => new T.Vector2(r, h)), 28), new T.MeshPhongMaterial({ color: '#b9cfda', specular: '#ffffff', shininess: 60 }));
  tw.position.set(D.tower[0], 0, -D.tower[1]); scene.add(tw);

  /* 그림자: 해 방향으로 미리 구한 모양(data.json의 sh)을 바닥에 깔기만 해서 폰에 부담이 적음 */
  const pair = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push(new T.Vector2(f[i], f[i + 1])); return o; };
  const dark = new T.MeshBasicMaterial({ color: '#17303a', transparent: true, opacity: .34, depthWrite: false });
  const shade = new T.Mesh(new T.ShapeGeometry(D.sh.map(g => { const s = new T.Shape(pair(g[0])); g.slice(1).forEach(h => s.holes.push(new T.Path(pair(h)))); return s; })), dark); shade.rotation.x = -Math.PI / 2; shade.position.y = .22; shade.renderOrder = 1; scene.add(shade);

  /* 나무: 호숫가 띠 안, 길을 피해서 */
  const shore = dense(D.lake.concat([D.lake[0]]), 5), nearLake = (x, y) => shore.some(a => Math.hypot(a[0] - x, a[1] - y) < 5);
  const spots = []; for (let i = 0; i < 1500 && spots.length < 460; i++) { const k = rnd() * 1200 | 0, p = path[k], q = path[(k + 1) % 1200], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, o = (rnd() < .5 ? -1 : 1) * (4.6 + rnd() * 13), x = p[0] - (q[1] - p[1]) / L * o, y = p[1] + (q[0] - p[0]) / L * o;
    if (!inside(x, y, D.park) || inside(x, y, D.lake) || Math.hypot(x + 50, y - 44) < 60 || (rnd() < .72 && (nearLake(x, y))) || path.some(a => Math.hypot(a[0] - x, a[1] - y) < 4.2)) continue; spots.push([x, y, .8 + rnd() * .7]); }
  const trunk = new T.InstancedMesh(new T.CylinderGeometry(.16, .28, 4, 5), lam('#6d5443'), spots.length), crown = new T.InstancedMesh(new T.IcosahedronGeometry(2.7, 1), lam('#ffffff', { flatShading: true }), spots.length), M = new T.Matrix4(), greens = ['#5f9a4e', '#76ad58', '#4f8a50', '#94bf62'].map(c => new T.Color(c));
  spots.forEach(([x, y, s], i) => { trunk.setMatrixAt(i, M.makeScale(s, s, s).setPosition(x, 2 * s, -y)); crown.setMatrixAt(i, M.makeScale(s, s * .92, s).setPosition(x, 5.3 * s, -y)); crown.setColorAt(i, greens[i % 4]); });
  const blot = new T.InstancedMesh(new T.CircleGeometry(2.6, 14).rotateX(-Math.PI / 2), dark, spots.length); spots.forEach(([x, y, s], i) => blot.setMatrixAt(i, M.makeScale(s * 1.25, 1, s).setPosition(x + 3.6 * s, .24, -(y + 2.7 * s)))); blot.renderOrder = 1;
  /* 가로등: 28m마다. 지나가는 속도가 느껴지게 */
  const lamps = []; for (let i = 0; i < 1200; i += 14) { const p = path[i], q = path[(i + 1) % 1200], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = p[0] + (q[1] - p[1]) / L * 2.7, y = p[1] - (q[0] - p[0]) / L * 2.7; if (Math.hypot(x + 50, y - 44) > 60) lamps.push([x, y]); }
  const pole = new T.InstancedMesh(new T.CylinderGeometry(.05, .08, 4.2, 6), lam('#34474d'), lamps.length), bulb = new T.InstancedMesh(new T.SphereGeometry(.2, 8, 6), new T.MeshBasicMaterial({ color: '#fff6d2' }), lamps.length);
  lamps.forEach(([x, y], i) => { pole.setMatrixAt(i, M.makeTranslation(x, 2.1, -y)); bulb.setMatrixAt(i, M.makeTranslation(x, 4.3, -y)); });
  for (const m of [trunk, crown, blot, pole, bulb]) { m.frustumCulled = false; scene.add(m); }

  /* 뒤에서 볼 때 보이는 사람 */
  const man = new T.Group(), bit = (g, c, x, y) => { const m = new T.Mesh(g, lam(c)); m.position.set(x, y, 0); man.add(m); return m; };
  bit(new T.SphereGeometry(.17, 12, 10), '#e8b894', 0, 1.62); bit(new T.CylinderGeometry(.2, .17, .6, 10), '#ffffff', 0, 1.14); bit(new T.CylinderGeometry(.18, .19, .24, 10), '#1f3560', 0, .8);
  const legs = [-.1, .1].map(x => { const g = new T.CylinderGeometry(.075, .06, .76, 7); g.translate(0, -.38, 0); return bit(g, '#e0ac85', x, .76); }), arms = [-.26, .26].map(x => { const g = new T.CylinderGeometry(.05, .045, .55, 6); g.translate(0, -.27, 0); return bit(g, '#e8b894', x, 1.38); });
  scene.add(man);

  const LB = [[X[16], D.tower[0], 330, D.tower[1]], [X[17], -300, 34, -55], [X[18], -250, 6, -170], [X[19], 150, 6, 215]].map(([t, x, h, y]) => { const e = document.createElement('div'); e.className = 'lb'; e.textContent = t; $('labels').append(e); return { e, v: new T.Vector3(x, h, -y) }; });

  let still = 4, VH = 1; function size() { const w = innerWidth, wide = innerHeight <= 520 && innerWidth > innerHeight, h = VH = wide || RUN ? innerHeight : Math.max(200, innerHeight - Math.min($('dock').offsetHeight, 300) + 18); cv.style.height = h + 'px'; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 72 : 58; cam.updateProjectionMatrix(); }
  const cv = $('c'); addEventListener('resize', () => { size(); still = 4; }); size();
  let yaw = 0, drag = null; still = 4;
  cv.addEventListener('pointerdown', e => { drag = e.clientX; }); addEventListener('pointermove', e => { if (drag != null) { yaw = S.view === 'sky' ? yaw - (e.clientX - drag) * .006 : Math.max(-2.6, Math.min(2.6, yaw + (e.clientX - drag) * .006)); drag = e.clientX; } }); addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

  const look = new T.Vector3(), v = new T.Vector3(); let first = true;
  function place(dt) {
    const p = at(S.at), f = at(S.at + 9), dir = Math.atan2(f.x - p.x, f.z - p.z), sky3 = S.view === 'sky';
    man.visible = S.view === 'back'; here.visible = newLine.visible = sky3; here.position.set(p.x, 12, p.z); const nr = sky3 ? 60 : .3; if (cam.near !== nr) { cam.near = nr; cam.updateProjectionMatrix(); } scene.fog.near = sky3 ? 1400 : 260; scene.fog.far = sky3 ? 3200 : 1250;
    if (drag == null && !sky3) yaw *= Math.max(0, 1 - dt * 1.2);
    const a = dir + yaw, bob = calm || S.kmh > 30 ? 0 : Math.sin(S.at * 4.2) * .025;
    if (sky3) { const s = Math.max(1.05, 1.3 / cam.aspect); cam.position.set(10 + Math.sin(yaw) * 560 * s, 430 * s, 10 + Math.cos(yaw) * 560 * s); look.set(10, 0, 10); }
    else if (S.view === 'back') { cam.position.set(p.x - Math.sin(a) * 5.4, 2.9, p.z - Math.cos(a) * 5.4); look.set(p.x + Math.sin(a) * 6, 1.8, p.z + Math.cos(a) * 6); }
    else { cam.position.set(p.x, 1.65 + bob, p.z); v.set(p.x + Math.sin(a) * 20, 3.6, p.z + Math.cos(a) * 20); first ? look.copy(v) : look.lerp(v, Math.min(1, dt * 5)); }
    first = false; cam.lookAt(look); man.position.set(p.x, .16, p.z); man.rotation.y = dir;
    const sw = Math.sin(S.at * 3.6) * .6; legs[0].rotation.x = arms[1].rotation.x = sw; legs[1].rotation.x = arms[0].rotation.x = -sw;
    if (!RUN) { $('km').textContent = Math.floor(S.at % LEN).toLocaleString() + ' m / ' + Math.round(LEN).toLocaleString() + ' m'; $('bar').firstElementChild.style.width = S.at % LEN / LEN * 100 + '%'; }
    cam.updateMatrixWorld(); LB.forEach(({ e, v: q }) => { v.copy(q).project(cam); const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < .98 && (sky3 || cam.position.distanceTo(q) < 900); e.style.visibility = on ? 'visible' : 'hidden'; if (on) e.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * VH).toFixed(1)}px) translate(-50%,-50%)`; });
  }
  function draw() { R.render(scene, cam); }

  /* 초당 장면 수: 1초마다 재고, 10초 넘게 재면 판정 */
  let last = 0, n = 0, t0 = 0; const log = [];
  function meter(t) {
    if (!t0) { t0 = t; return; } n++; if (t - t0 < 1000) return;
    const f = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t; log.push(f); if (log.length > 60) log.shift();
    const a = log.reduce((x, y) => x + y, 0) / log.length, lo = Math.min(...log.slice(1)); $('fps').firstElementChild.textContent = f;
    $('fps').lastElementChild.textContent = X[9] + ' · ' + (log.length < 10 ? X[10] : lo >= 28 ? X[11] : a >= 24 ? X[12] : X[13]);
    if (log.length >= 6 && a < 20 && R.getPixelRatio() > 1) { R.setPixelRatio(1); size(); log.length = 0; }   // 끊기면 선명도를 낮춰 가볍게
  }
  function tick(t) {
    requestAnimationFrame(tick); const dt = Math.min(.1, (t - last) / 1000 || 0);
    if (RUN) {   // 배터리: 초당 30번까지, 서 있으면 4번, 앱이 숨기면 안 그림
      if (t - last < 31) return; let q; try { q = parent.l3Now(); } catch (e) { return; } if (!q || !q.show) { last = t; t0 = 0; n = 0; return; }
      S.kmh = q.kmh; const goal = q.m * LEN / q.len, gap = ((goal - S.at) % LEN + LEN * 1.5) % LEN - LEN / 2;
      if (!q.kmh && Math.abs(gap) < .3 && drag == null && Math.abs(yaw) < .01 && !still) { if (t - last < 250) return; } else still = Math.max(0, still - 1);
      if (Math.abs(gap) > 40) S.at = goal; else S.at += S.kmh / 3.6 * dt + gap * Math.min(1, dt * 1.5);
    } else if (S.on) S.at += S.kmh / 3.6 * dt;
    last = t; place(dt); draw(); if (!RUN || S.kmh) meter(t); else { t0 = 0; n = 0; }
  }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); dead(X[8]); });
  document.addEventListener('visibilitychange', () => { t0 = 0; n = 0; });

  const chips = (box, list, key) => list.forEach(([k, t]) => { const b = document.createElement('button'); b.textContent = t; b.id = key + '-' + k; b.onclick = () => { S[key] = k; first = true; yaw = 0; log.length = 0; ui(); }; $(box).append(b); });
  chips('views', VIEWS, 'view'); chips('speeds', SPEEDS, 'kmh');
  function ui() {
    for (const [l, k] of [[VIEWS, 'view'], [SPEEDS, 'kmh']]) l.forEach(([x]) => $(k + '-' + x).setAttribute('aria-pressed', S[k] === x));
    $('play').textContent = S.on ? X[3] : X[4]; $('note').textContent = X[14];
  }
  $('play').onclick = () => { S.on = !S.on; ui(); };
  if (calm && !RUN) S.on = false;
  if (!RUN) { ui(); size(); } $('msg').hidden = true; place(0); draw(); requestAnimationFrame(tick);
  window.__t = { S, R, LEN };   // 자동 점검용 (이 칸 안에서만)
}
document.documentElement.lang = Q.get('lang') || 'ko'; document.documentElement.className = (RUN ? 'run ' : '') + (Q.get('skin') === 'light' ? '' : 'dark'); $('mt').textContent = X[5]; $('c').setAttribute('aria-label', X[5]); $('est').textContent = X[15];
fetch('data/lab3d/seokchon.json?v=' + (Q.get('v') || '')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(start).catch(e => { console.error(e); dead(X[7]); });
}
