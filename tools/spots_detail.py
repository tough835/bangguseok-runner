"""12/17 대표 코스 거점 한 줄 근거 받기 (보스 A안: 대표 코스만 거점마다 사진·볼거리 한 줄)
data/spots_detail_ids.json 의 관광공사 콘텐츠 번호마다 detailCommon2 로 제목·주소·개요·사진·저작권 구분을 받아
data/spots_detail.json 에 저장. 앱은 이 파일을 읽지 않음 — 아미가 개요를 읽고 한 줄로 줄여 index.html 에 넣는 근거 자료.
키(TOURAPI_KEY → TOUR_KEY)가 없거나 실패하면 그대로 둠. 개요는 관광공사 글(출처 표시)."""
import json, os, urllib.parse, urllib.request, time
KEY = urllib.parse.quote(os.environ.get('TOUR_KEY', '').strip(), safe='')
UA = {'User-Agent': 'bangguseok-runner-spots/1.0'}
def get(url):
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return json.loads(r.read())
        except Exception as e: print('다시', n + 1, type(e).__name__); time.sleep(4 * (n + 1))
    return None
def main():
    if not KEY: print('키 없음'); return
    ids = json.load(open('data/spots_detail_ids.json'))
    out = {}
    try: out = json.load(open('data/spots_detail.json'))
    except Exception: pass
    for cid in ids:
        if cid in out and out[cid].get('ov'): continue
        q = urllib.parse.urlencode({'MobileOS': 'ETC', 'MobileApp': 'bangguseok', '_type': 'json', 'contentId': cid})
        j = get('https://apis.data.go.kr/B551011/KorService2/detailCommon2?serviceKey=' + KEY + '&' + q)
        try:
            it = j['response']['body']['items']['item']; it = it[0] if isinstance(it, list) else it
            out[cid] = {'t': it.get('title', ''), 'addr': it.get('addr1', ''), 'ov': it.get('overview', ''), 'img': (it.get('firstimage') or '').replace('http://', 'https://'), 'cp': it.get('cpyrhtDivCd', ''), 'la': it.get('mapy'), 'lo': it.get('mapx')}
            print(cid, out[cid]['t'], len(out[cid]['ov']))
        except Exception as e: print(cid, '실패', type(e).__name__, str(j)[:200])
        time.sleep(0.3)
    with open('data/spots_detail.json', 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False, indent=0)
main()
