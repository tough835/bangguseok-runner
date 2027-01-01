"""11/30 산림청 등산로 구간(data/trail_std/mtn/*.json)을 이어 앱 산 코스로 만들기
출발점·(거쳐 갈 곳)·정상 좌표 → 산림청 등산로 구간만으로 가장 짧은 길(구간 끝 12m 안은 같은 갈림길로 봄)
출발·정상이 산림청 길에서 150m 넘게 떨어지면 실패(지어내지 않음). 높이는 Open-Meteo(안 되면 0 → Actions에서 채움)
사용: python3 tools/trail_std_route.py            (아래 JOBS 전부)  · 결과 data/mtn/<id>-std.json + data/trail_std/route_log.json"""
import json, math, glob, heapq, sys, os, urllib.request
import trail_std_store; trail_std_store.unpack()   # 1/1 눌러 담은 mtn_<시도>.tar.xz 를 mtn/ 에 풂 (mtn_std_build·lab_std9 도 이 줄을 거침)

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
    """모든 점을 갈림길 후보로(구간 가운데 정상도 잡히게), 12m 안 점은 하나로 합침(다른 파일 길 잇기)"""
    nodes = []; grid = {}
    def node(p, r):
        k = (round(p[0] / 0.0002), round(p[1] / 0.0002))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for i in grid.get((k[0] + dx, k[1] + dy), []):
                    if hav(nodes[i], p) <= r: return i
        nodes.append(p); grid.setdefault(k, []).append(len(nodes) - 1); return len(nodes) - 1
    adj = {}; edges = []
    for code, nm, a, p in segs:   # 구간 끝 = 12m 안 합침(갈림길) · 가운데 점 = 2m 안만(겹친 같은 점)
        ids = [node(q, snap if j in (0, len(p) - 1) else 2) for j, q in enumerate(p)]
        for j in range(len(p) - 1):
            u, v = ids[j], ids[j + 1]
            if u == v: continue
            L = hav(p[j], p[j + 1])
            e = len(edges); edges.append((u, v, L, [p[j], p[j + 1]], a, nm))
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
    # 정상 쪽 갈림길과 이어진 길(같은 덩어리)만 후보로 — 옆 산 끊긴 길에 붙지 않게
    e0, _ = nearest_node(nodes, adj, end); comp = {e0}; st = [e0]
    while st:
        u = st.pop()
        for v, _e in adj.get(u, []):
            if v not in comp: comp.add(v); st.append(v)
    sub = {i: adj[i] for i in comp}
    ids = []; gaps = []
    for q in stops:
        i, g = nearest_node(nodes, sub, q); ids.append(i); gaps.append(round(g))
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
    off = sum((a.get('PMNTN_LT') or 0) for a in {id(edges[e][4]): edges[e][4] for e in used}.values())   # 지나간 구간들의 산림청 표기 거리 합(일부만 지나면 더 큼)
    res.update(km=round(L / 1000, 2), official_km=round(off, 2), segs=len(set(id(edges[e][4]) for e in used)), names=names, mtns=sorted(set(edges[e][5] for e in used)),
               diff=sorted(set(edges[e][4].get('PMNTN_DFFL') or '' for e in used) - {''}),
               up_min=sum((a.get('PMNTN_UPPL') or 0) for a in {id(edges[e][4]): edges[e][4] for e in used}.values()), old_km=round(sum(hav(pts_old[i], pts_old[i + 1]) for i in range(len(pts_old) - 1)) / 1000, 2) if pts_old else None)
    if pts_old and L / 1000 > 1.5 * res['old_km'] + 0.5:
        res['fail'] = '산림청 길로는 %.1fkm로 돌아감(예전 %.1fkm) — 바로 오르는 길이 자료에 없음' % (L / 1000, res['old_km']); return res
    pts = simplify_step(route)
    es = elev(pts)
    if es is None and pts_old:   # 높이: 예전 노선(같은 산, Open-Meteo) 가까운 점에서 빌림 — 표시는 'ele 빌림'
        es = [min(pts_old, key=lambda o: hav(o, q))[2] for q in pts]; res['ele'] = '예전 노선 높이 빌림(Actions에서 다시 채움)'
    out = {'src': '산림청 등산로(전국등산로표준데이터 · 2016년 기준) · 높이 Open-Meteo',
           'p': [[round(q[0], 5), round(q[1], 5), (es[i] if es else 0)] for i, q in enumerate(pts)]}
    json.dump(out, open('data/mtn/%s-std.json' % job['id'], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    res['file'] = 'data/mtn/%s-std.json' % job['id']
    return res

JOBS = [   # 11/30 함양: 시작=예전 노선 출발(빼빼재·오도재 등), 끝=산림청 지점 '정상' 또는 예전 정상
    {'id': 'gamtu'}, {'id': 'wolbong'},
    {'id': 'daebong', 'end': [35.605371, 127.698897]},                                     # 산림청 '괘관산정상부'(대봉산 옛 이름, 삼각점 함양22) = 계관봉
    {'id': 'sambong', 'start': [35.443848, 127.700408], 'end': [35.447369, 127.669401]},   # 산림청 시종점(오도재 쪽) → 삼봉산 정상 갈림길
    {'id': 'baegun', 'start': [35.596525, 127.662956], 'end': [35.618494, 127.635388]},    # 산림청 '원통재'(빼빼재 옆) → '백운산정상,삼각점'
    {'id': 'geomang', 'end': [35.683139, 127.737012]}, {'id': 'samjeong'}, {'id': 'wabul'},  # 되돌림·지도 불일치·길 없음 → 실험실 유지
]
if __name__ == '__main__':
    want = sys.argv[1:]
    log = []
    for j in JOBS:
        if want and j['id'] not in want: continue
        r = run(j, 'data/mtn/%s.json' % j['id']); print(json.dumps(r, ensure_ascii=False)); log.append(r)
    json.dump(log, open('data/trail_std/route_log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
