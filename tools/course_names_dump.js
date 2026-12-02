// 12/2 지역 보고(stats.html)용 코스 이름표 → 화면 이름 파일 data/course_names.json 만들기
// 쓰는 법: 저장소 폴더에서 python3 -m http.server 8765 를 켜 두고  node tools/course_names_dump.js
// 코스를 많이 새로 넣은 뒤 한 번씩 다시 돌리면 됨 (없는 코스는 보고 화면에 번호로 나옴)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://localhost:8765/index.html?notel'); await p.waitForTimeout(4000);
  const out = await p.evaluate(() => {
    const ko = x => (x && (x.ko || (typeof x === 'string' ? x : ''))) || '';
    const cities = {}, courses = {};
    for (const r of WORLD.regions) for (const pv of r.children) for (const ct of pv.children) cities[ct.id] = ko(ct.name);
    for (const cid in WORLD.cities) for (const id in (WORLD.cities[cid].courses || {})) { const c = WORLD.cities[cid].courses[id]; if (c.mode === 'distance') courses[cid + '/' + id] = ko(c.name) || ko(c.short) || id; }
    TARGETS.forEach(t => { if (t.cityId) courses[t.cityId + '/' + t.id] = ko(t.name) || t.id; });
    return { made: new Date().toISOString().slice(0, 10), cities, courses };
  });
  fs.writeFileSync('data/course_names.json', JSON.stringify(out));
  console.log('cities', Object.keys(out.cities).length, 'courses', Object.keys(out.courses).length);
  await b.close();
})();
