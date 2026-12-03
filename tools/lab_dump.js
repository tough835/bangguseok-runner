// 12/2 실험실 정리: 앱을 띄워 지금 실험실에 숨은 길·산·빌딩 코스를 이유와 함께 뽑음 → node tools/lab_dump.js data/lab_now.json (서버 8765)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ locale: 'ko-KR' });
  await p.goto('http://localhost:8765/index.html?notel'); await p.waitForTimeout(3000);
  const out = await p.evaluate(() => {
    const roads = Object.values(ALL_ROADS).filter(c => roadLab(c)).map(c => ({ t: 'road', id: c.id, city: c.cityId, country: (regionOf(c.cityId)||{}).country, name: tr(c.name), kind: c.kind,
      why: [c.lab && (ROUTE_LAB.has(c.id) ? 'ROUTE_LAB' : 'lab'), c.vlab && 'VERIFY_LAB', c.cityId === 'longworld' && 'longworld', !mapOK0(c) && 'noRoute'].filter(Boolean), official: c.official || null, L: c.lengthM }));
    const mt = TARGETS.filter(t => mtnLab(t)).map(t => ({ t: t.kind, id: t.id, city: t.cityId, country: (regionOf(t.cityId)||{}).country, name: tr(t.name),
      why: [t.lab && 'lab', t.vlab && 'VERIFY', t.kind === 'mountain' && !(t.geo || t.geoP) && 'noGeo', !['kr','long','m100','mine'].includes((regionOf(t.cityId)||{}).country) && 'overseas'].filter(Boolean), geo: t.geo || null }));
    return { roads, mt, nRoads: Object.keys(ALL_ROADS).length, nT: TARGETS.length };
  });
  require('fs').writeFileSync(process.argv[2], JSON.stringify(out));
  console.log(out.nRoads, out.roads.length, out.nT, out.mt.length);
  await b.close();
})();
