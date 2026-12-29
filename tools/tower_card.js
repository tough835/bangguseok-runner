/* 빌딩 시작 카드 그림 만들기: 빌딩 3D(vtower.html)를 바깥에서 한 장 찍어 data/vt/<id>/card.webp 로 (계단·층 표지는 빼고 찍음)
   쓰는 법: 저장소에서 python3 -m http.server 8765 를 켜 두고  node tools/tower_card.js <id> [<id> ...]   (playwright 필요, NODE_PATH=$(npm root -g))
   CFG: a = 보는 방향(도, 0 = 남쪽에서) · fill = 세로를 채우는 정도 · k = 몸체 높이 비율(높이가 끝까지 안 차는 탑) · sx = 가로 자리. 새 빌딩은 a 를 45씩 바꿔 보며 고름 */
const { chromium } = require('playwright'), fs = require('fs');
const CFG = {"lotte": {"a": 0}, "b63": {"a": 225, "fill": 0.95}, "nseoul": {"a": 315, "k": 0.84, "fill": 0.95}, "lct": {"a": 45}, "busantower": {"a": 330, "fill": 0.95}, "t83": {"a": 315, "k": 0.79, "fill": 0.95}, "gjtower": {"a": 315, "fill": 0.8, "sx": 0.02}, "solar": {"a": 185, "fill": 0.92, "sx": 0.02}, "wando": {"a": 315, "fill": 0.95}, "chilsan": {"a": 225, "fill": 0.95}, "esb": {"a": 270}, "tokyotower": {"a": 315}, "burj": {"a": 315, "fill": 1.1}, "eiffel": {"a": 270, "fill": 0.95}, "pisatower": {"a": 175, "fill": 0.9}, "bigben": {"a": 285, "fill": 0.95}, "arc": {"a": 290, "fill": 0.72, "sx": 0.03}, "duomo": {"a": 225, "fill": 0.95}, "ulsantower": {"a": 55, "fill": 0.86}, "koln": {"a": 265, "fill": 0.93, "sx": -0.10}, "homigot": {"a": 225, "fill": 0.9}, "hanbit": {"a": 338, "fill": 0.95}, "liberty": {"a": 45, "fill": 0.95}};
(async () => { const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--ignore-gpu-blocklist'] });
  for (const id of process.argv.slice(2)) { const W = 1296, H = 784, p = await b.newPage({ viewport: { width: W, height: H }, reducedMotion: 'reduce' });
    await p.goto('http://localhost:8765/vtower.html?c=' + id); await p.waitForFunction(() => window.tower, null, { timeout: 40000 });
    const u = await p.evaluate(async ([o, W, H]) => { const C = tower, D = C.D; for (const m of [...C.stM, ...C.gzM, ...C.sg.map(x => x.x)]) C.S.remove(m);
      const f = 30, top = D.top * (o.k || 1), vh = top / (o.fill || 1), d = vh / 2 / Math.tan(f * Math.PI / 360), r = o.a * Math.PI / 180, cx = D.c[0], cz = -D.c[1], dx = Math.sin(r), dz = Math.cos(r), sh = (o.sx == null ? -.06 : o.sx) * vh * W / H;
      C.free = { p: [cx + dx * d + dz * sh, .6 * top + 8, cz + dz * d - dx * sh], t: [cx + dz * sh, top - vh * .41, cz - dx * sh], f }; C.fly = 0; C.size(W, H, 1); C.cam.clearViewOffset(); C.set(0); C.draw(1); C.draw(1.01);
      const c = document.createElement('canvas'); c.width = 810; c.height = 490; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(document.getElementById('gl'), 0, 0, 810, 490); return c.toDataURL('image/webp', .68); }, [CFG[id] || { a: 315 }, W, H]);
    fs.writeFileSync('data/vt/' + id + '/card.webp', Buffer.from(u.split(',')[1], 'base64')); console.log(id, Math.round(fs.statSync('data/vt/' + id + '/card.webp').size / 1024) + 'KB'); await p.close(); }
  await b.close(); })();
