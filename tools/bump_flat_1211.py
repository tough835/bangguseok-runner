"""12/11 섬진강 영상 시험 4구간: 강변 평지 길의 '가짜 언덕·골' 평지로
- 원인: Copernicus GLO-30은 나무·건물 꼭대기까지 잰 높이(DSM) → 강변 숲·제방·다리 아래 골에서 10m 안팎 혹이 생김
- 규칙: 높이가 바닥선에서 6m 넘게 벗어났다가 1.2km 안에 처음 높이(±3m)로 돌아오면 그 사이를 곧게 이음
  (오르고 그대로 머무는 진짜 오르막은 돌아오지 않으므로 그대로)
- 원래 높이는 tools/src/bump_flat_1211_orig.json, 고친 곳은 파일의 eflat=[[시작m,끝m],..]
사용: python3 tools/bump_flat_1211.py bk-sm-04 bk-sm-05 bk-sm-06 bk-sm-07"""
import json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIG = os.path.join(ROOT, 'tools/src/bump_flat_1211_orig.json')
MAXN, BACK, DEV = 24, 3, 6     # 1.2km(50m×24) 안에 · ±3m로 돌아옴 · 6m 넘게 벗어난 혹

def flatten(e):
    e = list(e); spans = []; i = 0
    while i < len(e) - 2:
        done = False
        for j in range(min(len(e) - 1, i + MAXN), i + 1, -1):
            if abs(e[j] - e[i]) > BACK: continue
            line = lambda k: e[i] + (e[j] - e[i]) * (k - i) / (j - i)
            if max(abs(e[k] - line(k)) for k in range(i + 1, j)) < DEV: continue
            for k in range(i + 1, j): e[k] = round(line(k))
            spans.append([i, j]); i = j; done = True; break
        if not done: i += 1
    return e, spans

orig = json.load(open(ORIG)) if os.path.exists(ORIG) else {}
for cid in sys.argv[1:]:
    f = os.path.join(ROOT, 'data/bike', cid + '.json'); d = json.load(open(f))
    src = orig.setdefault(cid, d['e'])
    e, spans = flatten(src); es = d['es']
    d['e'] = e; d['eflat'] = [[round(a * es), round(b * es)] for a, b in spans]
    if spans: d['eflatWhy'] = '강변 평지 가짜 혹(DSM 나무·제방·다리 밑) 평지로 — tools/bump_flat_1211.py'
    json.dump(d, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(cid, '고친 곳', d['eflat'])
os.makedirs(os.path.dirname(ORIG), exist_ok=True)
json.dump(orig, open(ORIG, 'w'), ensure_ascii=False, separators=(',', ':'))
