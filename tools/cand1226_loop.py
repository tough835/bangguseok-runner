#!/usr/bin/env python3
"""12/26 추가 코스 후보: 물가·성벽을 따라 도는 한 바퀴 노선을 오픈스트리트맵 길만으로 만들고 되돌림·찻길 비율 점검 (앱에서는 안 씀)
쓰는 법: python3 tools/cand1226_loop.py  → data/cand1226/routes/<이름>.json"""
import gzip, json, math, heapq, os, sys
from shapely.geometry import LineString, Point, Polygon, MultiLineString
from shapely.ops import polygonize, unary_union, linemerge
D = json.load(gzip.open('data/cand1226/osm.json.gz', 'rt', encoding='utf-8')); S = json.load(open('data/cand1226/seeds.json', encoding='utf-8'))
def cut(f, a, b, g): s = open(f, encoding='utf-8').read(); exec(s[s.index(a):s.index(b)], g); return g
A = cut('tools/route_audit.py', 'def hav', 'rows = []', {'math': math}); audit, grade, hav = A['audit'], A['grade'], A['hav']
G = cut('tools/route_despur.py', 'def dense', 'D = {c', {'math': math, 'json': json, 'sys': sys, 'hav': hav}); despur, simplify = G['despur'], G['simplify']
BAD = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed', 'raceway', 'corridor', 'elevator', 'platform'}
CAR = {'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'}
def ring_of(k, kind, name, buf=0):
    la0, lo0, _ = S[k]; kx = 111320 * math.cos(math.radians(la0)); X = lambda q: ((q[1] - lo0) * kx, (q[0] - la0) * 110540)
    W = D[k]['ways']; byid = {w['id']: w for w in W}
    if kind == 'circle':   # name=(위도, 경도, 남북 반지름m, 동서 반지름m, 기울기)
        la, lo, rn, re = name; c = X((la, lo)); return Polygon([(c[0] + re * math.cos(t / 18 * math.pi), c[1] + rn * math.sin(t / 18 * math.pi)) for t in range(36)]), X
    if kind == 'water':
        polys = []
        for w in W:
            if w['t'].get('natural') == 'water' and len(w['p']) > 3 and w['p'][0][2] == w['p'][-1][2]: polys.append((w['t'].get('name', ''), Polygon([X(q) for q in w['p']])))
        for r in D[k]['rels'].values():
            if r['tags'].get('natural') == 'water':
                ls = [LineString([X(q) for q in byid[i]['p']]) for i, ro in r['m'] if ro != 'inner' and i in byid]
                for p in polygonize(unary_union(ls)) if ls else []: polys.append((r['tags'].get('name', ''), p))
        c = [p.buffer(0) for n, p in polys if (name and n == name) or (not name and p.buffer(0).distance(Point(0, 0)) < 400)]
        if not c: return None
        b = max(c, key=lambda p: p.area)
        near = unary_union([p.buffer(buf) for p in c if p.distance(b) < 2 * buf + 1]).buffer(-buf) if buf else b
        if near.geom_type != 'Polygon': near = max(near.geoms, key=lambda g: g.area)
        return Polygon(near.exterior), X
    ls = [LineString([X(q) for q in w['p']]) for w in W if (w['t'].get('barrier') == 'city_wall' or 'wall' in w['t'].get('historic', '') or w['t'].get('historic') in ('castle', 'fort') or (name and w['t'].get('name') == name))]
    ls = [l for l in ls if l.length > 60]
    if not ls: return None
    u = unary_union(ls).buffer(60).buffer(-55)
    if u.geom_type != 'Polygon': u = max(u.geoms, key=lambda g: Polygon(g.exterior).area)
    return Polygon(u.exterior), X
def build(k, kind, name='', buf=0, n=14, reach=160, carw=2.2):
    r = ring_of(k, kind, name, buf)
    if not r: return None, '기준 테두리 없음'
    poly, X = r; ring = poly.exterior; la0, lo0, _ = S[k]; kx = 111320 * math.cos(math.radians(la0))
    N, adj = {}, {}
    inner = poly.buffer(-45) if kind == 'water' else Polygon()
    zone = ring.buffer(reach * 2.5)
    for w in D[k]['ways']:
        t = w['t']; h = t.get('highway')
        if not h or h in BAD or t.get('motorroad') == 'yes' or t.get('foot') == 'no' or (t.get('access') in ('no', 'private') and t.get('foot') not in ('yes', 'designated', 'permissive')): continue
        P = [(q[2], X(q)) for q in w['p']]
        for (a, pa), (b, pb) in zip(P, P[1:]):
            m = Point((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)
            if not zone.contains(m) or (not inner.is_empty and inner.contains(m)): continue
            L = math.dist(pa, pb); d = ring.distance(m); c = L * (1 + (d / 50) ** 1.5) * (carw if h in CAR else 1.25 if h in ('service', 'residential', 'unclassified', 'living_street') else 1)
            N[a] = pa; N[b] = pb; adj.setdefault(a, []).append((b, c, L, h)); adj.setdefault(b, []).append((a, c, L, h))
    if not N: return None, '길 없음'
    seen, comps = set(), []
    for s in N:
        if s in seen: continue
        st, c = [s], []; seen.add(s)
        while st:
            x = st.pop(); c.append(x)
            for y, *_ in adj[x]:
                if y not in seen: seen.add(y); st.append(y)
        comps.append(c)
    main = max(comps, key=len); anc = []
    for i in range(n):
        q = ring.interpolate(i / n, normalized=True); best = min(main, key=lambda x: math.dist(N[x], (q.x, q.y)))
        if math.dist(N[best], (q.x, q.y)) <= reach and (not anc or anc[-1] != best): anc.append(best)
    if len(anc) < 4: return None, '둘레 길 부족'
    path, kinds, used = [], {}, {}
    for a, b in zip(anc, anc[1:] + anc[:1]):
        pq, dist, prev = [(0, a)], {a: 0}, {}
        while pq:
            c, x = heapq.heappop(pq)
            if x == b: break
            if c > dist[x]: continue
            for y, w, L, h in adj[x]:
                if (x, y) in used: w *= 3
                if (y, x) in used: w *= 4
                if c + w < dist.get(y, 1e18): dist[y] = c + w; prev[y] = (x, L, h); heapq.heappush(pq, (c + w, y))
        if b not in prev and a != b: return None, '이어지지 않음'
        seg, x = [b], b
        while x != a: p, L, h = prev[x]; used[(p, x)] = 1; kinds[h] = kinds.get(h, 0) + L; x = p; seg.append(x)
        path += seg[::-1][:-1]
    path.append(path[0]); ll = [[la0 + N[x][1] / 110540, lo0 + N[x][0] / kx] for x in path]
    # 곁가지: 들어갔다 그대로 돌아온 노드 되접기
    st = []
    for q in ll:
        if len(st) > 1 and st[-2] == q: st.pop()
        else: st.append(q)
    ll, cutl = despur(st, True); ll = simplify(ll, 1.5)
    if hav(ll[0], ll[-1]) > 1: ll.append(ll[0])
    ar = sum(ll[i][1] * ll[i + 1][0] - ll[i + 1][1] * ll[i][0] for i in range(len(ll) - 1))
    if ar > 0: ll = ll[::-1]     # 시계 반대 방향으로
    a = audit(ll, True); L = sum(hav(ll[i], ll[i + 1]) for i in range(len(ll) - 1)); tot = sum(kinds.values())
    ls = LineString([X(q) for q in ll]); far = max(ring.distance(Point(p)) for p in ls.coords)
    return {'p': [[round(x, 6) for x in q[:2]] for q in ll], 'km': round(L / 1000, 2), 'ring_km': round(ring.length / 1000, 2), 'audit': {x: round(a[x], 1) for x in ('rev', 'same', 'cross', 'uturn')}, 'grade': grade(a), 'car': round(100 * sum(v for h, v in kinds.items() if h in CAR) / tot, 1), 'far': round(far), 'kinds': {h: round(100 * v / tot) for h, v in sorted(kinds.items(), key=lambda x: -x[1])[:4]}, 'cut': len(cutl)}, ''
T = [('경포호', 'water', '경포호'), ('영랑호', 'water', '영랑호'), ('속초청초호', 'water', '청초호'), ('의림지', 'water', '의림지'), ('은파호수공원', 'water', '은파호수공원'), ('주남저수지', 'water', '주남저수지'), ('선암호수공원', 'water', '선암저수지', 30),
     ('금호지', 'water', '금호지'), ('설봉공원', 'water', '설봉호수'), ('마장호수', 'water', '마장호'), ('동탄호수공원', 'water', '동탄호수'), ('왕송호수', 'water', '왕송호'), ('물왕호수', 'water', '물왕호수'), ('경산남매지', 'water', '남매지'),
     ('덕진공원', 'water', '덕진호수'), ('세병호', 'water', ''), ('위양지', 'water', ''), ('송도센트럴파크', 'water', ''), ('청라호수공원', 'water', ''), ('인천대공원', 'water', ''), ('연지공원', 'water', ''), ('회동수원지', 'water', '회동저수지'), ('안산호수공원', 'water', '호수공원'), ('울산대공원', 'water', ''),
     ('상당산성', 'wall', ''), ('공산성', 'wall', '공산성'), ('해미읍성', 'wall', '해미읍성'), ('고창읍성', 'wall', ''), ('낙안읍성', 'wall', ''), ('삼년산성', 'wall', ''), ('남한산성', 'wall', ''), ('진주성', 'wall', ''), ('부소산성', 'wall', '')]
T += [('송악산제주', 'circle', (33.1990, 126.2905, 420, 420)), ('대왕암공원', 'circle', (35.4925, 129.4395, 550, 650)), ('오동도', 'circle', (34.7445, 127.7665, 190, 210)), ('새별오름', 'circle', (33.3662, 126.3575, 330, 330)), ('공산성', 'circle', (36.4640, 127.1265, 230, 400)), ('상당산성', 'circle', (36.6610, 127.5400, 720, 480)), ('부소산성', 'circle', (36.2880, 126.9140, 420, 400)), ('위양지', 'circle', (35.5355, 128.7130, 90, 130)), ('세병호', 'circle', (35.8635, 127.1185, 150, 250))]
if __name__ == '__main__':
    os.makedirs('data/cand1226/routes', exist_ok=True); best = {}
    for t in T:
        for n in (6, 9, 12, 16, 24):
            for reach in (60, 110, 180):
                try: r, why = build(t[0], t[1], t[2], t[3] if len(t) > 3 else 0, n, reach)
                except Exception as e: r = None
                if not r: continue
                a = r['audit']; bad = {'통과': 0, '경계': 1, '불량': 3}[r['grade']] + r['car'] / 40 + abs(1 - r['km'] / r['ring_km']) * 2 + r['far'] / 400 + (3 if t[1] == 'circle' and r['km'] < .6 * r['ring_km'] else 0)
                if t[0] not in best or bad < best[t[0]][0]: best[t[0]] = (bad, r, (t[1], n, reach))
    for k, (b, r, how) in best.items():
        json.dump(r, open('data/cand1226/routes/%s.json' % k, 'w', encoding='utf-8'), ensure_ascii=False)
        print(k, how, r['km'], '/', r['ring_km'], r['grade'], list(r['audit'].values()), '찻길', r['car'], '이탈', r['far'], r['kinds'])
