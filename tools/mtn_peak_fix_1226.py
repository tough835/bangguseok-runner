#!/usr/bin/env python3
"""12/26 출시 전 점검: 산 코스가 진짜 정상을 지나쳐 다른 봉우리에서 끝나던 것 고침
까닭: 산림청 자료에 '정상' 표시가 여러 개인 산에서 첫 번째 것을 정상으로 썼음 → 이름만 '천주산 정상'이고 실제로는 옆 능선 끝
근거: 오픈스트리트맵 봉우리 이름·좌표(data/recheck/points.json, Actions precheck-1226) + SRTM 높이
 CUT  = 길이 진짜 봉우리 45m 안을 지남 → 거기서 끝냄 (data/fix/<id>-top.json, 원본 그대로 둠)
 LAB  = 진짜 봉우리에 닿지 않거나 다른 산에서 끝남·애매 → 실험실 (PEAK_LAB_MTN)
 LABEL= 공식 100대명산 길인데 끝이 다른 이름의 봉우리 → 길 글자를 실제 끝 봉우리로"""
import json, math, re
CUT = {'std-267101101': '아홉산', 'std-271400301': '대암봉', 'std-287101801': '덕정산', 'std-411170201': '광교산 시루봉', 'std-416501801': '백운산', 'std-418202101': '북배산',
       'std-428100801': '개인산', 'std-421105601': '소주봉', 'std-422308101': '청옥산', 'std-448101401': '수암산', 'std-457403701': '깃대봉', 'std-457202901': '입봉',
       'std-467901901': '백아산', 'std-461502801': '조계산', 'std-477502101': '연점산', 'std-488401601': '대방산', 'std-488602001': '둔철산', 'std-481100901': '천주산',
       'm100-020': '대둔산', 'm100-025': '덕항산', 'm100-029': '두타산'}
P = {x[0]: x for x in json.load(open('data/recheck/points.json', encoding='utf-8'))['pk']}
def hv(a, b): return math.hypot((a[0] - b[0]) * 110540, (a[1] - b[1]) * 111320 * math.cos(a[0] * math.pi / 180))
H = 'index.html'; s = open(H, encoding='utf-8').read()
m = re.search(r'const ROUTE_FIX = (\{.*?\});', s); RF = json.loads(m.group(1)); m2 = re.search(r'const MTN_STD = (\{.*?\});', s); ST = json.loads(m2.group(1))
new = {}
for i, nm in CUT.items():
    pk = next(x for x in P[i][3] if x[1] == nm)
    f = RF[i][0] if i in RF else 'data/mtn/%s.json' % i
    j = json.load(open(f, encoding='utf-8')); p = j['p']; k = min(range(len(p)), key=lambda q: hv(p[q], pk[3:5])); d = hv(p[k], pk[3:5]); assert d <= 45, (i, d)
    q = p[:k + 1]; km = round(sum(hv(a, b) for a, b in zip(q, q[1:])) / 1000, 2); assert km >= 1.2 and q[-1][2] - q[0][2] >= 150, (i, km, q[-1][2] - q[0][2])
    out = dict(j, p=q);
    if j.get('pois'): out['pois'] = [x for x in j['pois'] if x[1] <= k]
    g = 'data/fix/%s-top.json' % i; json.dump(out, open(g, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); RF[i] = [g, km]
    e = round(q[-1][2]); new[i] = (km, e, q[-1]); print(i, nm, pk[2], '→ 길 끝 높이', e, km, 'km · 봉우리까지', round(d), 'm')
    if i.startswith('std-'):
        r = next(r for v in ST.values() for r in v if r[0] == i[4:]); print('   전', r[3], r[4]); r[3], r[4], r[7], r[8] = km, e, round(q[-1][0], 5), round(q[-1][1], 5)
# 거점 번호가 짧아진 길 밖을 가리켜 등산 지도 그리기가 멈추던 3곳: 원래 길의 좌표로 가장 가까운 점에 다시 붙임 (80m 밖이면 뺌)
for i in ('m100-037', 'm100-048', 'm100-051'):
    o = json.load(open('data/mtn/%s.json' % i, encoding='utf-8')); j = json.load(open('data/fix/%s.json' % i, encoding='utf-8')); q = j['p']; ps = []
    for n, x in o.get('pois', []):
        if x >= len(o['p']): continue
        k = min(range(len(q)), key=lambda z: hv(q[z], o['p'][x])); d = hv(q[k], o['p'][x])
        if d <= 80: ps.append([n, k])
    print(i, '거점', len(j['pois']), '→', len(ps)); j['pois'] = ps; g = 'data/fix/%s-poi.json' % i; json.dump(j, open(g, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); RF[i][0] = g
s = s.replace(m2.group(0), 'const MTN_STD = ' + json.dumps(ST, ensure_ascii=False, separators=(',', ':')) + ';').replace(m.group(0), 'const ROUTE_FIX = ' + json.dumps(RF, ensure_ascii=False) + ';')
def seg(i, fn):
    global s
    a = s.index('{"id": "%s"' % i); d = json.JSONDecoder(); o, n = d.raw_decode(s[a:]); fn(o); s = s[:a] + json.dumps(o, ensure_ascii=False) + s[a + n:]
def cut(i):
    km, e, q = new[i]
    def f(o): o['distKm'] = km; o['summit'] = e; o['peak'] = [round(q[0], 5), round(q[1], 5)]; o['trail']['ko'] = re.sub(r'\([\d.]+km\)', '(%skm)' % km, o['trail']['ko']); print(i, o['trail']['ko'], o['summit'], o['waypoints'])
    seg(i, f)
for i in ('m100-020', 'm100-025', 'm100-029'): cut(i)
def lab(i, top):
    def f(o): o['trail']['ko'] = re.sub(r'→.*? \(', '→' + top + ' (', o['trail']['ko'], count=1); o['topName'] = top; print(i, o['trail']['ko'])
    seg(i, f)
for i, t in {'m100-007': '삼불봉', 'm100-046': '관음봉', 'm100-054': '국망봉', 'm100-065': '동봉(삼장봉)', 'm100-071': '천황산(사자봉)', 'm100-092': '두류봉'}.items(): lab(i, t)
open(H, 'w', encoding='utf-8').write(s)
