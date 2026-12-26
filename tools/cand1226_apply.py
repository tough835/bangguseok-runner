#!/usr/bin/env python3
"""12/26 출시 전 추가 코스 넣기 (조사 보고서 '추가코스후보_1226').
입력 폴더의 노선 → 순환은 시계 반대로 뒤집고 data/walk/pub1226-*.json 으로, 산 2개는 높이를 GLO-30으로 다시 채워 data/mtn/ 으로.
쓰는 법: python3 tools/cand1226_apply.py <노선파일 폴더>  → 이어서 road_height.py 로 길 높이 채우기 (목록 data/walk 는 표준 출력)"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mtn_height import load_tile, sample, SRC_TAG
D = sys.argv[1]; T = {}
def dem(la, lo):
    k = (int(la), int(lo))
    if k not in T: T[k] = load_tile(*k)
    return sample(T[k][0], T[k][1], la, lo)
OSM = '오픈스트리트맵 길로 이은 한 바퀴 (© OpenStreetMap 기여자, ODbL)'
GPX = '한국등산트레킹지원센터 전국 주요 봉우리 코스 GPX (공공데이터포털 15108086)'
WALK = {'경포호': 'gyeongpo', '선암호수공원': 'seonam', '청라호수공원': 'cheongna', '경산남매지': 'nammae',
        '송악산둘레길': 'songaksan', '은파호수공원': 'eunpa', '고창읍성': 'gochang', '인왕산': 'inwang'}
ONLY = len(sys.argv) > 2 and sys.argv[2] == 'inwang'   # 다른 파일의 높이를 지우지 않게
lst = []
for ko, k in ({} if ONLY else WALK).items():
    p = [q[:2] for q in json.load(open(f'{D}/{ko}.json'))['p']]
    if k != 'inwang' and sum(p[i][1] * p[i + 1][0] - p[i + 1][1] * p[i][0] for i in range(len(p) - 1)) < 0: p = p[::-1]
    f = f'data/walk/pub1226-{k}.json'
    json.dump({'p': p, 'src': GPX if k == 'inwang' else OSM}, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    lst.append({'id': 'pw-' + k, 'official': f, 'kind': '걷기'})
for ko, f in ({} if ONLY else {'함양_거망산': 'geomang-v2', '함양_상림-백암산': 'baegam-hy'}).items():
    p = [[q[0], q[1], round(float(dem(q[0], q[1])), 1)] for q in json.load(open(f'{D}/{ko}.json'))['p']]
    json.dump({'src': GPX + ' · ' + SRC_TAG, 'p': p}, open(f'data/mtn/{f}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(lst, ensure_ascii=False))
# 인왕산: road_height.py 의 터널 보정이 진짜 정상(338m)을 깎으므로(→234m) 보정 없이 30m 간격·가운데값 3점만 거름. road_height.py 뒤에 `inwang` 을 붙여 한 번 더 실행
if len(sys.argv) > 2 and sys.argv[2] == 'inwang':
    from road_height import resample, medfilt, ESRC
    f = 'data/walk/pub1226-inwang.json'; j = json.load(open(f)); q, tot = resample(j['p'], 50)
    h = medfilt([dem(a, b) for a, b in q], 3)
    j.update(e=[round(float(x)) for x in h], es=round(tot / (len(h) - 1), 2), esrc=ESRC)
    json.dump(j, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
