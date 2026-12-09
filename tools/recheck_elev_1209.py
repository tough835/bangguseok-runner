#!/usr/bin/env python3
"""12/9 재점검 2단계 — 길 코스 높이를 '오픈스트리트맵 다리·터널 표시'로 다시 채워 봄 (원본 파일은 안 바꿈).

왜: 12/1 road_height.py 는 다리·터널을 '가파른 오르내림 짝'으로 짐작해 직선으로 폈음.
    → ① 짐작이 틀려 진짜 언덕을 편 곳(걷기길: 남파랑 23·지리산둘레길 가탄→송정 등, 오른 높이 절반으로 줄어듦)
       ② 짝이 없는 한쪽 계단(다리 끝·제방)은 못 펴서 강변 자전거길에 '급오르막 25%'가 남은 곳(낙동강·동해안)
어떻게: 노선 30m마다 Copernicus GLO-30 높이 + 15m 안 가장 가까운 길의 bridge/tunnel 표시 → 다리·터널 구간은 양 끝 높이 직선으로
        → 가운데값 11점(330m) → 50m 간격. 짐작 보정은 안 함(비교용으로 'heur'도 같이 냄)
입력 data/recheck/list.json(길 코스) → 출력 data/recheck/elev_new.json {id: {e, es, bt_m, up_new, up_heur, gmax_new, gmax_heur}}
"""
import json, math, os, sys
import numpy as np
import osmium
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mtn_height import load_tile, sample          # noqa: E402
from road_height import resample, medfilt, fix_tunnels, stats   # noqa: E402

PBF = sys.argv[1] if len(sys.argv) > 1 else 'south-korea-latest.osm.pbf'
GX, GY = 0.0005, 0.0006
cell = lambda la, lo: (int(la / GX), int(lo / GY))


def segd(q, a, b):
    cl = math.cos(q[0] * math.pi / 180)
    ax, ay = (a[1] - q[1]) * 111320 * cl, (a[0] - q[0]) * 110540
    bx, by = (b[1] - q[1]) * 111320 * cl, (b[0] - q[0]) * 110540
    dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L))
    return math.hypot(ax + dx * t, ay + dy * t)


def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)


todo = [c for c in json.load(open('data/recheck/list.json', encoding='utf-8')) if c['cat'] == 'road']
jobs = []; need = set()
for c in todo:
    p = json.load(open(c['file'], encoding='utf-8'))['p']
    pts, tot = resample(p, 30.0); jobs.append((c, pts, tot))
    for q in pts:
        gx, gy = cell(*q)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): need.add((gx + dx, gy + dy))
print('코스', len(jobs), flush=True)
if not os.path.exists(PBF):
    import urllib.request; urllib.request.urlretrieve('https://download.geofabrik.de/asia/south-korea-latest.osm.pbf', PBF); print('지도 파일 받음', flush=True)
grid = {}


class H(osmium.SimpleHandler):
    def way(self, w):
        hw = w.tags.get('highway')
        if not hw: return
        bt = 1 if w.tags.get('bridge') not in (None, 'no') else (2 if w.tags.get('tunnel') not in (None, 'no', 'culvert') else 0)
        try: g = [(n.lat, n.lon) for n in w.nodes]
        except osmium.InvalidLocationError: return
        for a, b in zip(g, g[1:]):
            n = max(1, int(hav(a, b) // 40))
            for x in {cell(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)}:
                if x in need: grid.setdefault(x, []).append((a, b, bt))


H().apply_file(PBF, locations=True, idx='flex_mem'); print('길 정리 끝', flush=True)
from collections import defaultdict
bt_tile = defaultdict(list)
for ji, (_, pts, _) in enumerate(jobs):
    for pi, (la, lo) in enumerate(pts): bt_tile[(math.floor(la), math.floor(lo))].append((ji, pi))
vals = [np.full(len(p), np.nan) for (_, p, _) in jobs]
for (la, lo), l2 in sorted(bt_tile.items()):
    t = load_tile(la, lo)
    if not t: continue
    a, tr, path = t
    for ji, pi in l2: y, x = jobs[ji][1][pi]; vals[ji][pi] = sample(a, tr, y, x)
    del a
out = {}
for (c, pts, tot), v in zip(jobs, vals):
    ok = ~np.isnan(v)
    if not ok.any(): continue
    idx = np.arange(len(v)); v = np.maximum(np.interp(idx, idx[ok], v[ok]), 0)
    flag = np.zeros(len(pts), int)
    for i, q in enumerate(pts):
        gx, gy = cell(*q); best = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for a, b, bt in grid.get((gx + dx, gy + dy), ()):
                    d = segd(q, a, b)
                    if d <= 15 and (best is None or d < best[0]): best = (d, bt)
        if best and best[1]: flag[i] = best[1]
    w = v.copy(); i = 0; n = len(w)
    while i < n:
        if not flag[i]: i += 1; continue
        j = i
        while j + 1 < n and flag[j + 1]: j += 1
        a0, b0 = max(0, i - 2), min(n - 1, j + 2)   # 앞뒤 60m 바깥 높이로 직선
        w[a0:b0 + 1] = np.linspace(w[a0], w[b0], b0 - a0 + 1); i = j + 1
    e1 = medfilt(w, 11)
    bike = c['bike']
    ef = fix_tunnels(e1, 30.0, 15)[0] if bike else e1   # 최종: 걷기 = 다리·터널 표시만, 자전거 = 표시 + 짐작(15%)
    e2, fixed = fix_tunnels(medfilt(v, 11), 30.0, 15 if bike else 25)
    n2 = max(2, int(tot // 50) + 1); xs = np.linspace(0, n - 1, n2)
    eo = [int(round(x)) for x in np.interp(xs, idx, e1)]
    eh = [int(round(x)) for x in np.interp(xs, idx, e2)]
    eF = [int(round(x)) for x in np.interp(xs, idx, ef)]
    es = tot / (n2 - 1)
    s1 = stats(eo, es); s2 = stats(eh, es); s3 = stats(eF, es)
    out[c['id']] = {'e': eo, 'es': round(es, 2), 'bt_m': int((flag > 0).sum() * 30), 'bridge_m': int((flag == 1).sum() * 30), 'tunnel_m': int((flag == 2).sum() * 30),
                    'up_new': s1[0], 'gmax_new': s1[2], 'gmin_new': s1[3], 'up_heur': s2[0], 'gmax_heur': s2[2], 'gmin_heur': s2[3], 'heur_fixed': fixed, 'eF': eF, 'up_F': s3[0], 'gmax_F': s3[2], 'gmin_F': s3[3]}
    print(c['id'], out[c['id']]['bt_m'], s1, s2, flush=True)
json.dump(out, open('data/recheck/elev_new.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('끝', len(out))
