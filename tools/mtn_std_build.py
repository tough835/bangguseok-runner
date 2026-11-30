#!/usr/bin/env python3
"""11/30 보스 "산림청 등산로로 산 코스 추가 — 경남부터 전국": 산림청 등산로 구간으로 새 산 코스 자동 만들기
입력: data/trail_std/mtn/<산코드>.json (tools/trail_std_fetch.py, KEEP_PREFIX=시도코드) · 시도코드 인자(예: 48=경남)
산 하나당 코스 하나:
  ① 정상 = 산림청 지점 '정상'(없으면 건너뜀 — 지어내지 않음)
  ② 출발 = 산림청 '시종점'(이름 있는 곳 우선) 또는 길 끝점 → 정상까지 산림청 구간만으로 가장 짧은 길, 1.2~9km
  ③ 되돌림 점검(route_audit '통과'만) · 출발이 정상보다 150m 이상 낮을 것
  ④ 이미 앱에 있는 산(정상 400m 안)은 건너뜀
  ⑤ 높이 Copernicus GLO-30
출력: data/mtn/std-<산코드>.json · data/trail_std/build_<시도>.json (지도 대조 전 후보 목록)
지도 대조(오픈스트리트맵 길 밖 ≤5%)는 Actions에서 route_osm_local.py (OSM_LIST=data/trail_std/osm_list_<시도>.json)"""
import json, math, glob, os, sys, heapq
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trail_std_route as T
from mtn_height import load_tile, sample

P = sys.argv[1] if len(sys.argv) > 1 else '48'
PS = ['11','26','27','28','29','30','31','36','50'] if P == 'metro' else [P]   # 11/30 광역시·제주는 한 묶음(metro)
SGG = {'48121': '창원', '48123': '창원', '48125': '창원', '48127': '창원', '48129': '창원', '48120': '창원', '48170': '진주', '48220': '통영', '48240': '사천', '48250': '김해',
       '48270': '밀양', '48310': '거제', '48330': '양산', '48720': '의령', '48730': '함안', '48740': '창녕', '48820': '고성', '48840': '남해', '48850': '하동',
       '48860': '산청', '48870': '함양', '48880': '거창', '48890': '합천'}
src_aud = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'route_audit.py'), encoding='utf-8').read()
ns = {}; exec(src_aud.split('D = json.load')[0] + src_aud.split('D = json.load')[1].split('\n', 1)[1].split('rows = []')[0], ns)
audit, grade = ns['audit'], ns['grade']

# 이미 앱에 있는 산 정상들
have = []
for f in glob.glob('data/mtn/*.json'):
    if os.path.basename(f).startswith('std-'): continue
    try: p = json.load(open(f, encoding='utf-8'))['p']; have.append(p[-1][:2])
    except Exception: pass

TILES = {}
def ele(pts):
    out = []
    for la, lo in pts:
        k = (math.floor(la), math.floor(lo))
        if k not in TILES: TILES[k] = load_tile(*k)
        t = TILES[k]; out.append(round(float(sample(t[0], t[1], la, lo))) if t else 0)
    return out

idx = json.load(open('data/trail_std/index.json', encoding='utf-8'))['m']
rows = []
for m in idx:
    if not any(str(m.get('code', '')).startswith(x) for x in PS) or not os.path.exists('data/trail_std/mtn/%s.json' % m['code']): continue
    d = json.load(open('data/trail_std/mtn/%s.json' % m['code'], encoding='utf-8'))
    r = {'code': m['code'], 'name': d['name'], 'area': SGG.get(m['code'][:5], '')}
    pk = [s for s in d['spots'] if s['a'].get('MANAGE_SP2') == '정상']
    if not pk: r['skip'] = '정상 표시 없음'; rows.append(r); continue
    peak = pk[0]['p'][0]; r['peak'] = peak; r['peakName'] = pk[0]['a'].get('DETAIL_SPO') or ''
    if any(T.hav(peak, h) < 400 for h in have): r['skip'] = '이미 앱에 있음'; rows.append(r); continue
    segs = T.load_segs(peak, 6)
    if not segs: r['skip'] = '구간 없음'; rows.append(r); continue
    nodes, adj, edges = T.build(segs)
    e0, g = T.nearest_node(nodes, adj, peak)
    if g > 60: r['skip'] = '정상이 길에서 %dm' % g; rows.append(r); continue
    # 정상에서 모든 곳까지 거리
    dist = {e0: 0}; prev = {}; pq = [(0, e0)]
    while pq:
        dd, u = heapq.heappop(pq)
        if dd > dist[u]: continue
        for v, e in adj.get(u, []):
            nd = dd + edges[e][2]
            if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = (u, e); heapq.heappush(pq, (nd, v))
    cands = []
    for s in d['spots']:
        if s['a'].get('MANAGE_SP2') != '시종점': continue
        if not all(math.isfinite(v) for v in s['p'][0][:2]): continue   # 11/30 경북: 좌표 깨진 점(inf) 건너뜀
        nm = (s['a'].get('DETAIL_SPO') or '').replace('시종점', '').strip(', ') or ''
        i, gg = T.nearest_node(nodes, {k: adj[k] for k in dist}, s['p'][0])
        if gg < 40: cands.append((0 if nm else 1, i, nm))
    for i in dist:
        if len(adj.get(i, [])) == 1: cands.append((2, i, ''))
    best = None
    for pr, i, nm in cands:
        L = dist.get(i, 1e18)
        if not (1200 <= L <= 9000): continue
        key = (pr, abs(L - 4000))
        if best is None or key < best[0]: best = (key, i, nm, L)
    if not best: r['skip'] = '1.2~9km 오르는 길 없음'; rows.append(r); continue
    _, i, nm, L = best
    path = []; u = i; used = []
    while u != e0:
        u0, e = prev[u]; p = edges[e][3]
        if T.hav(p[0], nodes[u]) > T.hav(p[-1], nodes[u]): p = p[::-1]
        path += p if not path else p[1:]; used.append(e); u = u0
    pts = T.simplify_step(path)
    a = audit(pts, False); gr = grade(a)
    names = []
    for e in used:
        n = (edges[e][4].get('PMNTN_NM') or '').strip()
        if n and n not in names: names.append(n)
    es = ele(pts)
    r.update(km=round(L / 1000, 2), base=es[0], summit=es[-1], baseName=nm or (names[0].replace('구간', '').strip() if names else ''),
             names=names, diff=sorted(set(edges[e][4].get('PMNTN_DFFL') or '' for e in used) - {''}),
             audit=a, grade=gr)
    if gr != '통과': r['skip'] = '되돌림 점검 ' + gr; rows.append(r); continue
    if es[-1] - es[0] < 150: r['skip'] = '오르는 높이 %dm' % (es[-1] - es[0]); rows.append(r); continue
    f = 'data/mtn/std-%s.json' % m['code']
    json.dump({'src': '산림청 등산로(전국등산로표준데이터 · 2016년 기준) · 높이 Copernicus GLO-30 (© DLR·Airbus, EU·ESA)', 'p': [[round(q[0], 5), round(q[1], 5), es[k]] for k, q in enumerate(pts)]},
              open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    r['file'] = f; rows.append(r)
    print(m['code'], d['name'], r['km'], 'km', r['baseName'], flush=True)

json.dump(rows, open('data/trail_std/build_%s.json' % P, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
ok = [r for r in rows if r.get('file')]
json.dump([{'id': 'std-' + r['code'], 'name': r['name'], 'kind': '산', 'lab': False, 'file': r['file']} for r in ok], open('data/trail_std/osm_list_%s.json' % P, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
import collections
print('산', len(rows), '코스 후보', len(ok), collections.Counter(r.get('skip', '').split(' ')[0] for r in rows if r.get('skip')).most_common())
