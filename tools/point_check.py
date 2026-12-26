#!/usr/bin/env python3
"""12/26 출시 전 점검: 산 정상·거점 위치를 오픈스트리트맵 이름표와 대조 (Actions precheck-1226)
입력 data/recheck/pts.json {pk:[id,이름,높이,위도,경도], lm:[코스,코스이름,거점,at,위도,경도]} → 출력 data/recheck/points.json
  pk: 끝점 3km 안 봉우리(이름·높이·거리) · lm: 5km 안 같은 이름표 가운데 가장 가까운 것까지 거리"""
import json, math, re, sys
import osmium
D = json.load(open('data/recheck/pts.json', encoding='utf-8'))
def hav(a, b, c, d):
    p = math.pi / 180; return 6371000 * math.hypot((d - b) * p * math.cos((a + c) / 2 * p), (c - a) * p)
norm = lambda s: re.sub(r'[\s·,.()\[\]~→∙-]', '', re.sub(r'\(.*?\)', '', s or ''))
want = {}
for i, l in enumerate(D['lm']):
    for n in {norm(l[2])} | {norm(x) for x in re.split(r'[·/(),→]| 입구| 앞| 옆', l[2])}:
        if len(n) >= 3: want.setdefault(n, []).append(i)
peaks = []; hit = {}
def feed(name, la, lo, tg):
    for i in want.get(norm(name), ()):
        l = D['lm'][i]
        if abs(la - l[4]) > .05 or abs(lo - l[5]) > .06: continue
        d = hav(la, lo, l[4], l[5])
        if i not in hit or d < hit[i][0]: hit[i] = (round(d), name, round(la, 5), round(lo, 5), tg)
class H(osmium.SimpleHandler):
    def node(self, n):
        nm = n.tags.get('name:ko') or n.tags.get('name')
        if not nm: return
        if n.tags.get('natural') in ('peak', 'volcano'): peaks.append((nm, n.tags.get('ele'), n.location.lat, n.location.lon))
        feed(nm, n.location.lat, n.location.lon, 'node')
    def way(self, w):
        nm = w.tags.get('name:ko') or w.tags.get('name')
        if not nm or norm(nm) not in want: return
        try:
            for n in w.nodes: feed(nm, n.lat, n.lon, 'way')
        except osmium.InvalidLocationError: pass
H().apply_file(sys.argv[1], locations=True, idx='flex_mem')
out = {'pk': [], 'lm': []}
for i, nm, h, la, lo in D['pk']:
    near = sorted((round(hav(la, lo, a, o)), n, e, round(a, 5), round(o, 5)) for n, e, a, o in peaks if abs(a - la) < .03 and abs(o - lo) < .035)
    out['pk'].append([i, nm, h, near[:8] + [x for x in near[8:] if norm(x[1]) == norm(nm)]])
for i, l in enumerate(D['lm']): out['lm'].append(l + [hit.get(i)])
json.dump(out, open('data/recheck/points.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('봉우리', len(peaks), '거점 맞춘 것', len(hit), '/', len(D['lm']))
