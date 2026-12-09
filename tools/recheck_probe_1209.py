#!/usr/bin/env python3
"""12/9 재점검: 걸린 지점(고속·자동차전용·공사·보행금지·자전거 금지·산길·국도·철길)마다 30m 안 길의 표시(태그)를 모두 적음 → data/recheck/probe_out.json"""
import json, math, os, urllib.request, osmium
PBF = 'south-korea-latest.osm.pbf'
P = json.load(open('data/recheck/probe_pts.json', encoding='utf-8'))
GX, GY = 0.0005, 0.0006; cell = lambda la, lo: (int(la / GX), int(lo / GY))
need = {(cell(*p['q'])[0] + dx, cell(*p['q'])[1] + dy) for p in P for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p; return 6371000 * math.hypot(x, y)
def segd(q, a, b):
    cl = math.cos(q[0] * math.pi / 180); ax, ay = (a[1] - q[1]) * 111320 * cl, (a[0] - q[0]) * 110540; bx, by = (b[1] - q[1]) * 111320 * cl, (b[0] - q[0]) * 110540
    dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy; t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L)); return math.hypot(ax + dx * t, ay + dy * t)
if not os.path.exists(PBF): urllib.request.urlretrieve('https://download.geofabrik.de/asia/south-korea-latest.osm.pbf', PBF)
grid = {}
KEEP = ('highway', 'name', 'ref', 'motorroad', 'access', 'foot', 'bicycle', 'motor_vehicle', 'tracktype', 'surface', 'bridge', 'tunnel', 'sidewalk', 'construction', 'railway', 'trail_visibility', 'sac_scale', 'note')
class H(osmium.SimpleHandler):
    def way(self, w):
        if not (w.tags.get('highway') or w.tags.get('railway')): return
        try: g = [(n.lat, n.lon) for n in w.nodes]
        except osmium.InvalidLocationError: return
        tg = {k: w.tags.get(k) for k in KEEP if w.tags.get(k)}; tg['wid'] = w.id
        for a, b in zip(g, g[1:]):
            n = max(1, int(hav(a, b) // 40))
            for x in {cell(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)}:
                if x in need: grid.setdefault(x, []).append((a, b, tg))
H().apply_file(PBF, locations=True, idx='flex_mem')
for p in P:
    q = p['q']; gx, gy = cell(*q); seen = {}
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for a, b, tg in grid.get((gx + dx, gy + dy), ()):
                d = segd(q, a, b)
                if d <= 30 and (tg['wid'] not in seen or d < seen[tg['wid']][0]): seen[tg['wid']] = (round(d), tg)
    p['ways'] = sorted(seen.values(), key=lambda x: x[0])[:6]
json.dump(P, open('data/recheck/probe_out.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('끝', len(P))
