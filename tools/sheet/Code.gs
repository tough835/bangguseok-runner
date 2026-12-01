/* 방구석러너 → 구글 시트 받기 (보스 전용)
   붙이는 곳: 기록을 받을 구글 시트 → 확장 프로그램 → Apps Script → 이 코드 전체를 붙여 넣기
   배포: 배포 → 새 배포 → 유형 '웹 앱' → 실행: 나 · 액세스: 모든 사용자 → 배포 → 나온 '웹 앱 URL'(…/exec)을 앱 실험실 칸에 붙여 넣기
   · 웹 앱 주소 자체가 열쇠입니다. 다른 사람에게 보여 주지 마세요. 새어 나가면 '배포 관리'에서 보관(삭제) 후 새로 배포하면 됩니다.
   · 같은 날짜·같은 운동은 덮어써서 중복이 생기지 않습니다. */
const DAY_SHEET = '일별';
const RUN_SHEET = '앱 운동';
const DAY_HEAD = ['날짜', '걸음 수', '걸은 거리(km)', '칼로리(kcal)', '앱 운동 횟수', '앱 운동 시간(분)', '앱 운동 거리(km)', '마지막 반영'];
const RUN_HEAD = ['기록 번호', '날짜', '시작 시각', '종류', '거리(km)', '오른 높이(m)', '시간(분)', '칼로리(kcal)', '코스', '마지막 반영'];
const ACT_KO = { tread: '걷기·조깅', walk: '걷기', jog: '조깅', bike: '자전거', stair: '계단', hike: '등산' };

function doGet(){ return out_({ ok: true, msg: '방구석러너 시트 연결 주소입니다. 이 주소를 앱 실험실 칸에 붙여 넣으세요.' }); }

function doPost(e){
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d || d.app !== 'bgr' || !Array.isArray(d.days)) return out_({ ok: false, err: '방구석러너 자료가 아님' });
    const ss = SpreadsheetApp.getActiveSpreadsheet(), now = new Date();
    upsert_(sheet_(ss, DAY_SHEET, DAY_HEAD), d.days.map(x => [x.date, x.steps, x.km, x.kcal, x.runs, x.runMin, x.runKm, now]));
    upsert_(sheet_(ss, RUN_SHEET, RUN_HEAD), (d.runs || []).map(r => [String(r.id), r.date, r.time, ACT_KO[r.act] || r.act, r.km, r.upM, r.min, r.kcal, r.where, now]));
    return out_({ ok: true, days: d.days.length, runs: (d.runs || []).length });
  } catch (err) { return out_({ ok: false, err: String(err) }); }
  finally { lock.releaseLock(); }
}

function sheet_(ss, name, head){
  let sh = ss.getSheetByName(name);
  if (!sh){ sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); sh.setFrozenRows(1); sh.getRange(name === RUN_SHEET ? 'A:C' : 'A:A').setNumberFormat('@'); }   // 날짜·시각을 글자 그대로 (구글이 날짜로 바꿔 버리지 않게)
  return sh;
}

/* 첫 칸(날짜 또는 기록 번호)이 같은 줄은 고쳐 쓰고, 없으면 아래에 붙임 → 날짜순 정렬 */
function upsert_(sh, rows){
  if (!rows.length) return;
  const last = sh.getLastRow(), w = rows[0].length;
  const keys = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(r => r[0]) : [];
  const add = [];
  rows.forEach(r => { const i = keys.indexOf(String(r[0])); if (i >= 0) sh.getRange(i + 2, 1, 1, w).setValues([r]); else add.push(r); });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, w).setValues(add);
  const n = sh.getLastRow() - 1; if (n > 1) sh.getRange(2, 1, n, w).sort(sh.getName() === RUN_SHEET ? [{ column: 2, ascending: true }, { column: 3, ascending: true }] : { column: 1, ascending: true });
}

function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
