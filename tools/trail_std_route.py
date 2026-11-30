"""11/30 산림청 등산로 구간(data/trail_std/mtn/*.json)을 이어 앱 산 코스로 만들기
출발점·(거쳐 갈 곳)·정상 좌표 → 산림청 등산로 구간만으로 가장 짧은 길(구간 끝 12m 안은 같은 갈림길로 봄)
출발·정상이 산림청 길에서 150m 넘게 떨어지면 실패(지어내지 않음). 높이는 Open-Meteo(안 되면 0 → Actions에서 채움)
사용: python3 tools/trail_std_route.py            (아래 JOBS 전부)  · 결과 data/mtn/<id>-std.json + data/trail_std/route_log.json"""
import json, math, glob, heapq, sys, os, urllib.request

def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)

IDX = json.load(open('data/trail_std/index.json', encoding='utf-8'))['m']

def load_segs(center, km=12):
    segs = []
    for m in IDX:
        if not m.get('kept') or 'c' not in m: continue
        if hav(center, m['c']) > km * 1000: continue
        d = json.load(open('data/trail_std/mtn/%s.json' % m['code'], encoding='utf-8'))
        for s in d['segs']:
            if len(s['p']) >= 2: segs.append((m['code'], m['name'], s['a'], s['p']))
    return segs

def build(segs, snap=12):
    nodes = []; grid = {}
    def node(p):
        k = (round(p[0] / 0.0002), round(p[1] / 0.0002))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for i in grid.get((k[0] + dx, k[1] + dy), []):
                    if hav(nodes[i], p) <= snap: return i
        nodes.append(p); grid.setdefault(k, []).append(len(nodes) - 1); return len(nodes) - 1
    adj = {}; edges = []
    for code, nm, a, p in segs:
        u, v = node(p[0]), node(p[-1])
        L = sum(hav(p[i], p[i + 1]) for i in range(len(p) - 1))
        if u == v and L < 30: continue
        e = len(edges); edges.append((u, v, L, p, a, nm))
        adj.setdefault(u, []).append((v, e)); adj.setdefault(v, []).append((u, e))
    return nodes, adj, edges

def nearest_node(nodes, adj, p):
    best = min((i for i in adj), key=lambda i: hav(nodes[i], p))
    return best, hav(nodes[best], p)

def dijkstra(adj, edges, s, t, ban=frozenset()):
    dist = {s: 0}; prev = {}; pq = [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == t: break
        if d > dist[u]: continue
        for v, e in adj.get(u, []):
            if e in ban: continue
            nd = d + edges[e][2]
            if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = (u, e); heapq.heappush(pq, (nd, v))
    if t not in dist: return None
    path = []; u = t
    while u != s: u0, e = prev[u]; path.append((u0, u, e)); u = u0
    return path[::-1], dist[t]

def stitch(nodes, edges, path):
    out = []; used = []
    for u, v, e in path:
        p = edges[e][3]
        if hav(p[0], nodes[u]) > hav(p[-1], nodes[u]): p = p[::-1]
        out += p if not out else p[1:]
        used.append(e)
    return out, used

def elev(pts):
    try:
        es = []
        for i in range(0, len(pts), 90):
            ch = pts[i:i + 90]
            u = 'https://api.open-meteo.com/v1/elevation?latitude=%s&longitude=%s' % (','.join('%.5f' % q[0] for q in ch), ','.join('%.5f' % q[1] for q in ch))
            es += json.load(urllib.request.urlopen(u, timeout=30))['elevation']
        return [round(e) for e in es]
    except Exception:
        return None

def simplify_step(pts, step=15):
    out = [pts[0]]; acc = 0
    for a, b in zip(pts, pts[1:]):
        acc += hav(a, b)
        if acc >= step: out.append(b); acc = 0
    if out[-1] != pts[-1]: out.append(pts[-1])
    return out

def run(job, old=None):
    pts_old = json.load(open(old, encoding='utf-8'))['p'] if old else None
    start = job.get('start') or pts_old[0][:2]; end = job.get('end') or pts_old[-1][:2]
    segs = load_segs(end)
    nodes, adj, edges = build(segs)
    stops = [start] + job.get('via', []) + [end]
    ids = []; gaps = []
    for q in stops:
        i, g = nearest_node(nodes, adj, q); ids.append(i); gaps.append(round(g))
    res = {'id': job['id'], 'gaps_m': gaps}
    if max(gaps) > 150:
        res['fail'] = '출발·정상·거쳐 갈 곳이 산림청 길에서 %dm 떨어짐' % max(gaps); return res
    route = []; used = []
    for a, b in zip(ids, ids[1:]):
        r = dijkstra(adj, edges, a, b)
        if not r: res['fail'] = '산림청 길이 끊겨 이어지지 않음'; return res
        pts, us = stitch(nodes, edges, r[0]); route += pts if not route else pts[1:]; used += us
    L = sum(hav(route[i], route[i + 1]) for i in range(len(route) - 1))
    names = []
    for e in used:
        n = edges[e][4].get('PMNTN_NM') or ''
        if n and (not names or names[-1] != n): names.append(n)
    off = sum(edges[e][4].get('PMNTN_LT') or 0 for e in used)
    res.update(km=round(L / 1000, 2), official_km=round(off, 2), segs=len(used), names=names, mtns=sorted(set(edges[e][5] for e in used)),
               diff=sorted(set(edges[e][4].get('PMNTN_DFFL') or '' for e in used) - {''}),
               up_min=sum(edges[e][4].get('PMNTN_UPPL') or 0 for e in used), old_km=round(sum(hav(pts_old[i], pts_old[i + 1]) for i in range(len(pts_old) - 1)) / 1000, 2) if pts_old else None)
    pts = simplify_step(route)
    es = elev(pts)
    if es is None and pts_old:   # 높이: 예전 노선(같은 산, Open-Meteo) 가까운 점에서 빌림 — 표시는 'ele 빌림'
        es = [min(pts_old, key=lambda o: hav(o, q))[2] for q in pts]; res['ele'] = '예전 노선 높이 빌림(Actions에서 다시 채움)'
    out = {'src': '산림청 등산로(전국등산로표준데이터 15029184 · 산림청 PBD0000041, 2016-12-31 기준) · 구간 %d개 이음 · 높이 Open-Meteo' % len(used),
           'p': [[round(q[0], 5), round(q[1], 5), (es[i] if es else 0)] for i, q in enumerate(pts)]}
    json.dump(out, open('data/mtn/%s-std.json' % job['id'], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    res['file'] = 'data/mtn/%s-std.json' % job['id']
    return res

JOBS = [
    {'id': 'gamtu'}, {'id': 'sambong'}, {'id': 'daebong'}, {'id': 'baegun'},
]
if __name__ == '__main__':
    want = sys.argv[1:]
    log = []
    for j in JOBS:
        if want and j['id'] not in want: continue
        r = run(j, 'data/mtn/%s.json' % j['id']); print(json.dumps(r, ensure_ascii=False)); log.append(r)
    json.dump(log, open('data/trail_std/route_log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
