// 12/17 열린 길 코스 목록(id·노선 파일·길이·종류·elev) 뽑기 → tools/course_stat.py 입력. 쓰는 법: python3 -m http.server 8765 & node tools/course_ids_dump.js (결과 /tmp/aud/ids.json)
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://localhost:8765/index.html?notel'); await p.waitForTimeout(2500);
  const o = await p.evaluate(() => Object.values(ALL_ROADS).filter(c => !roadLab(c) && c.cityId !== 'mine' && !c.long).map(c => ({ id: c.id, of: c.official, L: c.lengthM, kind: c.kind, bike: bikeOK(c), elev: c.elev || null, noElev: !!c.noElev, elevReal: !!c.elevReal })));
  require('fs').writeFileSync('/tmp/aud/ids.json', JSON.stringify(o)); await b.close(); })();
