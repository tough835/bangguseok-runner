#!/usr/bin/env python3
"""12/17 출시 반복 개선: 코스 카드에 '오르막·급경사·난이도'를 보이려고 코스마다 숫자 두 개를 미리 셈.
입력: /tmp 의 ids.json (앱을 띄워 뽑은 열린 길 코스: id·노선 파일·길이·종류·elev)
높이 출처 순서: 노선 파일 e(Copernicus GLO-30, tools/road_height.py) → 노선 파일 elev → 코스 설정 elev
출력: index.html 의 COURSE_STAT = { id: [오른 높이 m, 200m 구간 최대 경사 %] }
"""
import json, sys, re

def prof(r):
    j = json.load(open(r['of']))
    L = r['L']
    if j.get('e') and len(j['e']) > 1:
        e = j['e']; return [[i / (len(e) - 1) * L, h] for i, h in enumerate(e)]
    if j.get('elev'): 
        el = j['elev']; m = el[-1][0] or 1; return [[d / m * L, h] for d, h in el]
    return r['elev'] or [[0, 0], [L, 0]]

def at(P, d):
    for i in range(1, len(P)):
        if P[i][0] >= d:
            a, b = P[i - 1], P[i]; t = (d - a[0]) / ((b[0] - a[0]) or 1); return a[1] + (b[1] - a[1]) * t
    return P[-1][1]

def stat(r):
    P = prof(r); L = r['L']; n = max(2, int(L // 50))
    h = [at(P, L * i / n) for i in range(n + 1)]
    k = 2   # 5점 가운데값으로 튀는 점 거름
    hs = [sorted(h[max(0, i - k):i + k + 1])[len(h[max(0, i - k):i + k + 1]) // 2] for i in range(len(h))]
    gain = 0; base = hs[0]
    for x in hs[1:]:
        if x > base + 3: gain += x - base; base = x      # 3m 넘게 오를 때만 셈 (잔물결 제외)
        elif x < base: base = x
    step = L / n; w = max(1, int(round(200 / step)))
    g = max([abs(hs[i + w] - hs[i]) / (w * step) * 100 for i in range(0, len(hs) - w)] or [0])
    return [int(round(gain)), round(g, 1)]

ids = json.load(open(sys.argv[1]))
S = {r['id']: stat(r) for r in ids}
print(len(S), 'max grade>=10:', sum(1 for v in S.values() if v[1] >= 10), '>=15:', sum(1 for v in S.values() if v[1] >= 15))
json.dump(S, open(sys.argv[2], 'w'), separators=(',', ':'))
