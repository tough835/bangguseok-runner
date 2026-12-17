"""근처 가볼 곳 자료 → data/spots/칸.json (12/17 보스 승인 '코스 밖 지역 홍보는 끝 화면에')
한국관광공사 국문 관광정보(KorService2) areaBasedList2 로 관광지(12)·문화시설(14) 전국 목록을 받아
위도·경도 0.5도 칸마다 파일 하나로 나눔. 앱은 코스가 지나는 칸 파일만 읽음 (키가 앱에 드러나지 않게).
한 줄 = [번호, 이름, 위도, 경도, 사진주소]  · 사진은 저작권 구분 cpyrhtDivCd 가 'Type1'(공공누리 1유형, 출처 표시)인 것만, 아니면 ''
키(TOURAPI_KEY 비밀값 → 환경변수 TOUR_KEY)가 없거나 실패하면 기존 파일을 그대로 둠."""
import json, os, sys, glob, math, urllib.parse, urllib.request

KEY = urllib.parse.quote(os.environ.get('TOUR_KEY', '').strip(), safe='')
OUT = 'data/spots'
UA = {'User-Agent': 'bangguseok-runner-spots/1.0'}
ROWS = 300

def get(url):
    import time
    for n in range(5):   # 관광공사 서버가 가끔 연결을 끊음 → 쉬었다가 다시
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return json.loads(r.read())
        except Exception as e:
            print('다시 시도', n + 1, type(e).__name__); time.sleep(5 * (n + 1))
    raise RuntimeError('5번 실패')

def fetch(ct):
    out, page = [], 1
    while page <= 200:
        q = urllib.parse.urlencode({'MobileOS': 'ETC', 'MobileApp': 'bangguseok', '_type': 'json', 'contentTypeId': ct, 'numOfRows': ROWS, 'pageNo': page, 'arrange': 'A'})
        j = get('https://apis.data.go.kr/B551011/KorService2/areaBasedList2?serviceKey=' + KEY + '&' + q)
        body = j['response']['body']; items = body.get('items') or {}
        items = items.get('item', []) if isinstance(items, dict) else []
        if isinstance(items, dict): items = [items]
        out += items
        if page * ROWS >= int(body.get('totalCount') or 0): break
        page += 1
    return out

def main():
    if not KEY: print('키 없음 → 쉼'); return
    rows, seen, typ1 = {}, set(), 0
    try:
        items = fetch(12) + fetch(14)
    except Exception as e:
        print('받기 실패 → 기존 파일 유지:', type(e).__name__); return
    for it in items:
        try: la, lo = float(it.get('mapy') or 0), float(it.get('mapx') or 0)
        except Exception: continue
        cid, nm = str(it.get('contentid') or ''), (it.get('title') or '').strip()
        if not cid or not nm or cid in seen or not (32 < la < 39.5 and 124 < lo < 132): continue
        seen.add(cid)
        ph = (it.get('firstimage') or '').strip().replace('http://', 'https://')
        ok = str(it.get('cpyrhtDivCd') or '').strip() == 'Type1'
        if ok and ph: typ1 += 1
        k = '%d_%d' % (math.floor(la * 2), math.floor(lo * 2))
        rows.setdefault(k, []).append([cid, nm, round(la, 6), round(lo, 6), ph if ok else ''])
    if len(seen) < 1000:
        print('너무 적음(%d) → 기존 파일 유지' % len(seen)); return
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(OUT + '/*.json'): os.remove(f)
    for k, v in rows.items():
        v.sort(key=lambda r: (r[4] == '', r[1]))
        with open('%s/%s.json' % (OUT, k), 'w', encoding='utf-8') as f: json.dump(v, f, ensure_ascii=False, separators=(',', ':'))
    print('곳 %d · 칸 %d · 1유형 사진 %d' % (len(seen), len(rows), typ1))

if __name__ == '__main__':
    main()
