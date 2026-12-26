// 12/26 코스 지형 모형(lib/model3d.js) 정확도 점검: 산마다 앱과 같은 코드로 모형을 만들어 코스 높이와 대조
// 쓰는 법: (저장소 폴더에서) python3 -m http.server 8765 & node tools/model3d_audit.js  → data/model3d_audit.json + 실험실로 뺄 산 목록
// 불합격(하나라도): 모형 땅과 코스 파일 높이 차이 40m 넘음(3D 점검 기준 그대로) · 정상 높이 차이 40m 넘음 ·
//   60m 안에서 솟음·꺼짐이 모형에서 1mm(코스 선 두께) 넘음 · 모형 높이 6mm 미만(납작해서 볼 것이 없음) · 물속·빈 자료
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ locale: 'ko-KR' });
  await p.goto('http://localhost:8765/index.html?notel'); await p.waitForTimeout(3000); await p.addScriptTag({ url: 'lib/model3d.js' });
  const ids = await p.evaluate(() => TARGETS.filter(t => t.kind === 'mountain' && t.geo).map(t => t.id)), out = [];
  for (let i = 0; i < ids.length; i += 6) out.push(...await p.evaluate(ids => Promise.all(ids.map(async id => {
    const m = TGT(id), r = { id, name: tr(m.name), lab: mtnLab(m), summit: m.summit, geo: m.geo };
    try {
      const P = (await (await fetch(m.geo)).json()).p; let M; for (let k = 0; k < 3 && !M; k++) try { M = await Model3D.build(P); } catch(e){ if (k === 2) throw e; }
      const s = []; P.forEach((q, i) => { if (!i){ s.push(q); return; } const a = P[i - 1], n = Math.max(1, Math.round(kmBetween(a, q) * 100)); for (let k = 1; k <= n; k++) s.push([0, 1, 2].map(j => a[j] + (q[j] - a[j]) * k / n)); });
      const e = s.map(q => M.elev(q[0], q[1])); let bump = 0; for (let i = 6; i < e.length - 6; i++) bump = Math.max(bump, Math.abs(e[i] - (e[i - 6] + e[i + 6]) / 2));
      const end = s[s.length - 1]; let top = -1e9; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) top = Math.max(top, M.elev(end[0] + a * 25 / 110574, end[1] + c * 25 / 90000));
      Object.assign(r, { scale: M.scale, dz: +Math.max(...s.map((q, i) => Math.abs(q[2] - e[i]))).toFixed(1), top: +(top - m.summit).toFixed(1), bump: +bump.toFixed(1), bumpMm: +(bump * 1000 / M.scale * 1.5).toFixed(2), h: +(M.top - 5).toFixed(1), lo: Math.round(M.lo), tiles: M.tiles });
      const w = r.why = []; if (r.dz > 40) w.push('높이 차 ' + r.dz + 'm'); if (Math.abs(r.top) > 40) w.push('정상 차 ' + r.top + 'm'); if (r.bumpMm > 1) w.push('솟음·꺼짐 ' + r.bumpMm + 'mm'); if (r.h < 6) w.push('납작 ' + r.h + 'mm'); if (!(r.lo > -30)) w.push('자료 이상 ' + r.lo + 'm');
    } catch(e){ r.why = ['점검 실패 ' + e.message]; }
    return r; })), ids.slice(i, i + 6)));
  await b.close();
  require('fs').writeFileSync('data/model3d_audit.json', '[\n' + out.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  const op = out.filter(r => !r.lab), bad = op.filter(r => r.why.length);
  console.log('산', out.length, '· 열린 산', op.length, '· 합격', op.length - bad.length, '· 불합격', bad.length);
  bad.forEach(r => console.log(r.id, r.name, r.why.join(' / ')));
  console.log('MODEL_LAB =', JSON.stringify(out.filter(r => r.why.length).map(r => r.id)));
})();
