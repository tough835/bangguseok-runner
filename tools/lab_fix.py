#!/usr/bin/env python3
"""12/2 보스 "실험실 코스를 손봐서 정식으로, 안 되는 건 빼고": 실험실 코스 노선 정비 (GitHub Actions lab-fix 에서만 — 클라우드 작업창은 길 찾기 서버가 막힘)

정비 = ① 노선 점을 오픈스트리트맵 길 위에 다시 맞춤(OSRM map matching, 걷기는 routed-foot·자전거는 routed-bike)
       → 공식 GPX가 듬성듬성 찍혀 모퉁이·밭·건물을 질러가던 곳이 실제 길을 따라가게 됨
       ② 곁가지(같은 길로 들어갔다 나오는 짧은 왕복·끝의 갈고리) 자르기 (tools/route_despur.py 와 같은 방법)
   안전장치: 맞춘 노선이 원래 노선에서 80m 넘게 벗어나거나 길이가 12% 넘게 늘면 맞춤을 버리고 ②만 함 (엉뚱한 길로 돌아가는 것 막기)
   높이: 산은 원래 점의 높이를 가장 가까운 점에서 옮김 · 길은 원래 e(거리 비례 높이 목록)를 그대로 씀
입력 data/lab_fix_req.json [{id, kind:'road'|'mtn', bike, loop, file}]
출력 data/fix/<id>.json (노선) · data/fix/list.json (osm 대조 목록) · data/fix/log.json (코스별 무엇을 했는지·되돌림 점검)"""
import json, math, os, sys, time, urllib.request, urllib.parse
sys.path.insert(0, 'tools')

def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)

src = open('tools/route_despur.py', encoding='utf-8').read()
G = {'math': math, 'json': json, 'sys': sys, 'hav': hav}; exec(src[src.index('def dense'):src.index('D = {c')], G)
despur, simplify = G['despur'], G['simplify']
a_src = open('tools/route_audit.py', encoding='utf-8').read()
A = {'math': math}; exec(a_src[a_src.index('def hav'):a_src.index('rows = []')], A)
audit, grade = A['audit'], A['grade']

def length(p): return sum(hav(p[i], p[i + 1]) for i in range(len(p) - 1))
def segd(q, a, b):
    k = math.cos(q[0] * math.pi / 180) * 111320; ax, ay = (a[1] - q[1]) * k, (a[0] - q[0]) * 110540; bx, by = (b[1] - q[1]) * k, (b[0] - q[0]) * 110540
    dx, dy = bx - ax, by - ay; dd = dx * dx + dy * dy; t = 0 if dd == 0 else max(0, min(1, -(ax * dx + ay * dy) / dd))
    return math.hypot(ax + dx * t, ay + dy * t)
def maxdev(m, p):   # 맞춘 노선 점이 원래 노선에서 가장 멀리 벗어난 거리(m)
    worst = 0
    for i in range(0, len(m), max(1, len(m) // 400)):
        q = m[i]; worst = max(worst, min(segd(q, p[j], p[j + 1]) for j in range(len(p) - 1)))
    return worst

# ---- 12/3 길 맞춤: 공개 길 찾기 서버의 match 가 막혀(HTTP 400) → 한국 전체 지도 파일(오픈스트리트맵)로 직접 맞춤 ----
#   ① 25m마다 노선 점을 가장 가까운 길(35m 안)에 붙임 ② 붙은 점과 점 사이는 길 그물에서 가장 짧은 길로 이음(직선보다 1.6배+50m 넘게 돌면 잇지 않고 원래 선)
#   ③ 길이 없는 곳(35m 안에 길 없음)은 원래 선 그대로 → 그림 지도 대조에서 '길 밖'으로 남아 걸러짐
import heapq
PBF = 'south-korea-latest.osm.pbf'; URL = 'https://download.geofabrik.de/asia/south-korea-latest.osm.pbf'
GX, GY = 0.0005, 0.0006
cell = lambda la, lo: (int(la // GX), int(lo // GY))
NOFOOT = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed', 'raceway', 'bus_guideway'}
CARW = {'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'}
TRAILW = {'path', 'track', 'bridleway', 'steps'}

def resample(p, step):
    out = [p[0]]; carry = 0
    for i in range(len(p) - 1):
        d = hav(p[i], p[i + 1]); t = step - carry
        while t <= d:
            f = t / d; out.append([p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f]); t += step
        carry = d - (t - step) if d else carry
    if hav(out[-1], p[-1]) > 1: out.append(p[-1])
    return out

def build_graph(courses):
    import osmium, urllib.request
    need = set()
    for p in courses:
        for q in resample(p, 30):
            gx, gy = cell(*q)
            for dx in (-2, -1, 0, 1, 2):
                for dy in (-2, -1, 0, 1, 2): need.add((gx + dx, gy + dy))
    if not os.path.exists(PBF): urllib.request.urlretrieve(URL, PBF)
    N, ADJ, EG = {}, {}, {}
    class H(osmium.SimpleHandler):
        def way(self, w):
            hw = w.tags.get('highway')
            if not hw or hw in NOFOOT: return
            try: nd = [(n.ref, n.lat, n.lon) for n in w.nodes]
            except osmium.InvalidLocationError: return
            if not any(cell(la, lo) in need for _, la, lo in nd): return
            kind = 'car' if hw in CARW else ('trail' if hw in TRAILW else ('cycle' if hw == 'cycleway' or w.tags.get('bicycle') == 'designated' else 'other'))
            for (r1, a1, o1), (r2, a2, o2) in zip(nd, nd[1:]):
                N[r1] = (a1, o1); N[r2] = (a2, o2); d = hav((a1, o1), (a2, o2))
                ADJ.setdefault(r1, []).append((r2, d, kind)); ADJ.setdefault(r2, []).append((r1, d, kind))
                n = max(1, int(d // 40))
                for k in range(n + 1):
                    EG.setdefault(cell(a1 + (a2 - a1) * k / n, o1 + (o2 - o1) * k / n), set()).add((r1, r2))
    H().apply_file(PBF, locations=True, idx='flex_mem')
    return N, ADJ, EG

def proj(q, a, b):
    k = math.cos(q[0] * math.pi / 180) * 111320; ax, ay = (a[1] - q[1]) * k, (a[0] - q[0]) * 110540; bx, by = (b[1] - q[1]) * k, (b[0] - q[0]) * 110540
    dx, dy = bx - ax, by - ay; dd = dx * dx + dy * dy; t = 0 if dd == 0 else max(0, min(1, -(ax * dx + ay * dy) / dd))
    return math.hypot(ax + dx * t, ay + dy * t), t

def snap(q, N, EG):
    gx, gy = cell(*q); best = None
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for u, v in EG.get((gx + dx, gy + dy), ()):
                d, t = proj(q, N[u], N[v])
                if best is None or d < best[0]: best = (d, u, v, t)
    return best if best and best[0] <= 35 else None

def spath(src, dst, N, ADJ, limit, bike):
    # src/dst = {node: 시작 비용} → 가장 짧은 길(노드 목록)
    pq = [(c, n) for n, c in src.items()]; heapq.heapify(pq); dist = dict(src); prev = {}
    while pq:
        c, n = heapq.heappop(pq)
        if c > dist.get(n, 1e18) or c > limit: continue
        if n in dst:
            path = [n]
            while path[-1] in prev: path.append(prev[path[-1]])
            return c + dst[n], path[::-1], n
        for m, d, kind in ADJ.get(n, ()):
            w = d * (1.3 if (kind == 'car' and not bike) else (1.5 if (kind == 'trail' and bike) else 1.0))
            if c + w < dist.get(m, 1e18): dist[m] = c + w; prev[m] = n; heapq.heappush(pq, (c + w, m))
    return None

def match(p, bike, G):
    N, ADJ, EG = G
    s = resample(p, 25); out = [s[0]]; last = None; raw = []   # raw = 길에 못 붙은 원래 점(끊긴 곳)
    for i, q in enumerate(s):
        m = snap(q, N, EG)
        if m is None:
            if last is not None or raw: raw.append(q)
            else: out.append(q)
            continue
        d, u, v, t = m; a, b = N[u], N[v]; pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; L = hav(a, b)
        if last is not None:
            lu, lv, lt, lpt, lL = last
            if {u, v} == {lu, lv} and not raw: out.append(pt)
            else:
                src = {lu: lt * lL, lv: (1 - lt) * lL}; dst = {u: t * L, v: (1 - t) * L}
                straight = hav(lpt, pt)
                lim = (3 * straight + 300) if raw else (1.6 * straight + 50)   # 12/3 끊긴 곳(길 없는 땅 가로지름)은 앞뒤 붙은 점 사이를 실제 길로 이음(조금 돌아가도 됨)
                r = spath(src, dst, N, ADJ, lim, bike)
                if r and r[0] <= lim: out += [list(N[n]) for n in r[1]] + [pt]
                else: out += raw + [pt]
        else: out += raw + [pt]
        raw = []
        last = (u, v, t, pt, L)
    out += raw
    # 이웃한 같은 점 정리
    q2 = [out[0]]
    for x in out[1:]:
        if hav(x, q2[-1]) > 0.5: q2.append(x)
    return q2, 'ok'

DIR = os.environ.get('LF_DIR', 'data/fix')   # 12/3: 한 코스만 다시 할 때 LF_REQ·LF_DIR 로 따로
R = json.load(open(os.environ.get('LF_REQ', 'data/lab_fix_req.json'), encoding='utf-8'))
os.makedirs(DIR, exist_ok=True)
_pts = {}
for c in R:
    try: _pts[c['id']] = [q[:2] for q in json.load(open(c['file'], encoding='utf-8'))['p']]
    except Exception: pass
t0 = time.time(); GRAPH = build_graph([v for k, v in _pts.items() if not next((c for c in R if c['id'] == k), {}).get('nomatch')])
print('길 그물', len(GRAPH[0]), '점', round(time.time() - t0), '초', flush=True)
try: LOG = json.load(open(DIR + '/log.json', encoding='utf-8'))
except Exception: LOG = {}
lst = []
for n, c in enumerate(R):
    try:
        d = json.load(open(c['file'], encoding='utf-8')); P = d['p']; p = [q[:2] for q in P]
        if c.get('loop') and hav(p[0], p[-1]) > 30: p = p + [p[0]]
        how = []
        m, st = (None, '건너뜀')
        if not c.get('nomatch'):
            try: m, st = match(p, c.get('bike'), GRAPH)
            except Exception as e: m, st = None, 'match 오류 %s' % str(e)[:80]
        if m:
            dev, L0, L1 = maxdev(m, p), length(p), length(m)
            if dev > 80 or L1 > L0 * 1.12: how.append('길 맞춤 버림(벗어남 %dm, 길이 %.0f%%)' % (dev, 100 * L1 / L0)); m = None
            else: how.append('길 맞춤(벗어남 최대 %dm, 길이 %.0f%%)' % (dev, 100 * L1 / L0))
        else: how.append('길 맞춤 못 함: ' + st)
        q = m or p
        q2, cut = despur(q, c.get('loop', False)); q2 = simplify(q2, 1.5)
        if cut: how.append('곁가지 자름 %s' % [x[:2] for x in cut])
        if c['kind'] == 'mtn':   # 높이 옮김
            q2 = [[a, b, min(P, key=lambda r: (r[0] - a) ** 2 + (r[1] - b) ** 2)[2] if len(P[0]) > 2 else 0] for a, b in q2]
        out = {k: v for k, v in d.items() if k not in ('p', 'km', 'marks')}
        out['p'] = q2; out['km'] = round(length(q2) / 1000, 2)
        out['src'] = (d.get('src') or '') + ' · 12/2 오픈스트리트맵 길 위로 다시 맞춤·곁가지 정리'
        out['fix'] = ' / '.join(how)
        f = DIR + '/%s.json' % c['id']; json.dump(out, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        r = audit([x[:2] for x in q2] + ([q2[0][:2]] if c.get('loop') and hav(q2[0], q2[-1]) > 30 else []), c.get('loop', False))
        LOG[c['id']] = {'how': how, 'km0': round(length(p) / 1000, 2), 'km': out['km'], 'audit': {k: r[k] for k in ('rev', 'same', 'cross', 'uturn')}, 'grade': grade(r)}
        lst.append({'id': c['id'], 'name': c.get('name', c['id']), 'kind': '자전거' if c.get('bike') else ('산' if c['kind'] == 'mtn' else '걷기'), 'lab': True, 'file': f})
        print(n, c['id'], how, LOG[c['id']]['grade'], flush=True)
        if n % 20 == 0: json.dump(LOG, open(DIR + '/log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    except Exception as e:
        LOG[c['id']] = {'how': ['오류 ' + str(e)[:120]]}; print(n, c['id'], '오류', e, flush=True)
json.dump(LOG, open(DIR + '/log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(lst, open(DIR + '/list.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
