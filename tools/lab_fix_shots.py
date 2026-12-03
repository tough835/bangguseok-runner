#!/usr/bin/env python3
"""12/2 실험실 정비 2단계: 정비한 노선(data/fix)을 숫자 기준으로 거르고, 통과한 것만 위성·그림 지도 확대 사진 요청을 만듦
   숫자 기준(verify_courses.py 와 같음): 되돌림·엉킴 '통과' · 그림 지도 길 밖 ≤5% · 자전거 산길 ≤3% · 찻길 ≤40%(두루누비 공식·제주 환상 자전거·행안부 자전거 전용길 80%↑는 예외)
   입력 data/lab_fix_req.json · data/fix/log.json · data/fix/probe.json → 출력 data/fix/judge_auto.json {id: '사진' | 떨어진 이유} · data/fix/mapcheck.json"""
import json, math

R = {r['id']: r for r in json.load(open('data/lab_fix_req.json', encoding='utf-8'))}
LOG = json.load(open('data/fix/log.json', encoding='utf-8'))
P = json.load(open('data/fix/probe.json', encoding='utf-8'))

def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)
def clusters(c, k, sep):
    out = []
    for q in c:
        if all(hav(q, o) > sep for o in out): out.append(q)
        if len(out) >= k: break
    return out

judge, mc = {}, []
for i, r in R.items():
    lg, p = LOG.get(i, {}), P.get(i)
    why = []
    if 'grade' not in lg: judge[i] = '정비 중 오류: ' + ' / '.join(lg.get('how', ['기록 없음'])); continue
    if lg['grade'] != '통과': why.append('되돌림·엉킴 %s(되돌림 %s%% 겹침 %s%% 교차 %s U턴 %s)' % (lg['grade'], lg['audit']['rev'], lg['audit']['same'], lg['audit']['cross'], lg['audit']['uturn']))
    d = json.load(open('data/fix/%s.json' % i, encoding='utf-8')); src = d.get('src', '')
    if not p: why.append('그림 지도 대조 결과 없음')
    else:
        if p['off'] > 5: why.append('그림 지도 길 밖 %s%%' % p['off'])
        if r.get('bike') and p['trail'] > 3: why.append('자전거 코스에 산길 %s%%' % p['trail'])
        lane = ('행정안전부' in src and p.get('cycle', 0) >= 80) or i.startswith('bk-jj-')
        if r['kind'] == 'road' and p['car'] > 40 and '두루누비' not in src and not lane and i != 'tapjeong-road' and not r.get('bike_only'):   # 12/3 보스: 자전거 코스는 찻길 기준 뺌 why.append('찻길 %s%%' % p['car'])
    if why: judge[i] = ' / '.join(why); continue
    judge[i] = '사진'
    f = [[q[0], q[1], '길 밖 %dm' % q[2]] for q in clusters(sorted(p.get('offpts') or [], key=lambda q: -q[2]), 2, 400)]
    mc.append({'id': i, 'name': r['name'], 'why': ['정비 후: ' + ' / '.join(lg['how'])[:120]], 'p': [x[:2] for x in d['p']], 'focus': f})
json.dump(judge, open('data/fix/judge_auto.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(mc, open('data/fix/mapcheck.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('사진', len(mc), '숫자로 떨어짐', sum(v != '사진' for v in judge.values()))
