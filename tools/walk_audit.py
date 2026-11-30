"""11/30 두루누비 걷기길(data/walk_list.json) 품질 점검 — route_audit.py 와 같은 잣대 + 기존 앱 코스와 겹침
   출력: data/walk_audit.json {idx: {km, rev, same, cross, uturn, gap_m, grade, over:[[앱코스id, 겹침%], ...]}}
         data/walk_osm_list.json (route_osm_local.py 입력 — OSM_LIST 로 넘김)"""
import json, math, sys
src = open('tools/route_audit.py', encoding='utf-8').read().split('\nrows = []')[0]
sys.argv = ['x', 'data/course_dump.json']
exec(src)   # hav, load, resample, audit, grade 를 그대로 씀 (잣대를 한 곳에서만 관리)

W = json.load(open('data/walk_list.json', encoding='utf-8'))
D = json.load(open('data/course_dump.json', encoding='utf-8'))
G = 0.0004   # 격자 ≈ 40m
app = {}
for c in D['roads']:
    pts = None
    if c.get('official'): pts, _ = load(c['official'])
    if not pts and c.get('path') and len(c['path']) > 5: pts = c['path']
    if not pts: continue
    s, _ = resample(pts, 20); lat0, lon0 = pts[0]
    kx = 111320 * math.cos(lat0 * math.pi / 180)
    ll = [(lat0 + y / 110540, lon0 + x / kx) for x, y in s]
    cells = set((int(a / G), int(b / G)) for a, b in ll)
    app[c['id']] = (cells, c.get('lab'))
inv = {}
for cid, (cells, _) in app.items():
    for k in cells: inv.setdefault(k, set()).add(cid)

out, osm = {}, []
for w in W:
    pts, _ = load('data/walk/%s.json' % w['idx'])
    if not pts or len(pts) < 2: continue
    loop = w.get('gap', 9999) < 150
    q = pts + [pts[0]] if loop and hav(pts[0], pts[-1]) > 30 else pts
    r = audit(q, loop); r['grade'] = grade(r); r['loop'] = loop
    s, _ = resample(pts, 20); lat0, lon0 = pts[0]; kx = 111320 * math.cos(lat0 * math.pi / 180)
    ll = [(lat0 + y / 110540, lon0 + x / kx) for x, y in s]
    hit = {}
    for a, b in ll:
        ks = set()
        gx, gy = int(a / G), int(b / G)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): ks |= inv.get((gx + dx, gy + dy), set())
        for cid in ks: hit[cid] = hit.get(cid, 0) + 1
    r['over'] = sorted([[cid, round(100 * n / len(ll))] for cid, n in hit.items() if n / len(ll) >= 0.2], key=lambda x: -x[1])[:4]
    out[w['idx']] = r
    osm.append({'id': w['idx'], 'name': w['name'], 'kind': '도보', 'lab': False, 'file': 'data/walk/%s.json' % w['idx']})
    print(w['idx'], r['grade'], r['km'], 'km', w['name'], r['over'][:2])
json.dump(out, open('data/walk_audit.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(osm, open('data/walk_osm_list.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
from collections import Counter
print('끝', len(out), Counter(r['grade'] for r in out.values()))
