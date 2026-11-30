"""11/30 걷기길 2번째 자료: 오픈스트리트맵(그림 지도)에 '이름 있는 걷기·등산 길'로 묶여 있는 길(관계 route=hiking|foot|walking)
   두루누비 API가 코리아둘레길 284코스만 주고, 공공 표준데이터(전국길관광정보)는 좌표 선이 없어서 씀.
   라이선스: ODbL — 상업 이용 가능, 앱 안에 '© OpenStreetMap 기여자' 출처 표시 필요 (앱은 이미 지도 출처 표시)
   입력: 한국 지도 파일(south-korea-latest.osm.pbf) · 출력: data/walk/osm-<번호>.json + data/walk_list.json 뒤에 덧붙임
   잇기: 구성 길을 순서대로 이어 붙이되 끝점이 60m 넘게 떨어지면 끊김 → 가장 긴 덩어리가 전체의 90% 이상일 때만 씀"""
import json, math, sys, os
import osmium
sys.path.insert(0, 'tools')
from gpx_fetch_lib import simplify, dist

PBF = sys.argv[1] if len(sys.argv) > 1 else 'south-korea-latest.osm.pbf'
KT_WORDS = ('해파랑', '남파랑', '서해랑', 'DMZ', '코리아둘레길', 'Haeparang', 'Namparang', 'Seohaerang')


class R(osmium.SimpleHandler):
    def __init__(self):
        super().__init__(); self.rel = {}; self.need = set()
    def relation(self, r):
        t = r.tags
        if t.get('type') != 'route' or t.get('route') not in ('hiking', 'foot', 'walking'): return
        nm = t.get('name:ko') or t.get('name')
        if not nm: return
        ws = [m.ref for m in r.members if m.type == 'w' and m.role not in ('platform', 'stop', 'guidepost')]
        if len(ws) < 1 or any(m.type == 'r' for m in r.members): return   # 큰 묶음(여러 관계를 담은 것) 제외
        self.rel[r.id] = {'name': nm, 'tags': {k: t.get(k) for k in ('ref', 'network', 'operator', 'distance', 'roundtrip', 'name:en', 'from', 'to', 'website') if t.get(k)}, 'ways': ws}
        self.need.update(ws)


class W(osmium.SimpleHandler):
    def __init__(self, need):
        super().__init__(); self.need = need; self.g = {}
    def way(self, w):
        if w.id not in self.need: return
        try: self.g[w.id] = [(round(n.lat, 6), round(n.lon, 6)) for n in w.nodes]
        except osmium.InvalidLocationError: pass


r = R(); r.apply_file(PBF); print('관계', len(r.rel), '길 조각', len(r.need), flush=True)
w = W(r.need); w.apply_file(PBF, locations=True, idx='flex_mem'); print('좌표 받음', len(w.g), flush=True)

# 시도·시군구 이름 붙이기 (행정 경계) — 실패해도 진행
admin = []
try:
    fp = osmium.FileProcessor(PBF).with_locations().with_areas(osmium.filter.TagFilter(('boundary', 'administrative')))
    for o in fp:
        if o.is_area() and o.tags.get('admin_level') in ('4', '6', '7') and o.tags.get('name'):
            for ring in o.outer_rings():
                pts = [(n.lat, n.lon) for n in ring]
                if len(pts) > 3:
                    la = [p[0] for p in pts]; lo = [p[1] for p in pts]
                    admin.append((o.tags.get('admin_level'), o.tags.get('name'), (min(la), max(la), min(lo), max(lo)), pts[::max(1, len(pts) // 400)]))
    print('행정 경계', len(admin), flush=True)
except Exception as e:
    print('행정 경계 실패', str(e)[:100], flush=True)


def inside(p, poly):
    x, y, c = p[1], p[0], False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[0] > y) != (b[0] > y) and x < (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0] + 1e-12) + a[1]: c = not c
    return c


def where(p):
    got = {}
    for lv, nm, bb, poly in admin:
        if lv in got or not (bb[0] <= p[0] <= bb[1] and bb[2] <= p[1] <= bb[3]): continue
        if inside(p, poly): got[lv] = nm
    return got.get('4', ''), got.get('6', '') or got.get('7', '')


def chain(ways):
    parts = []; cur = []
    for g in ways:
        if not g or len(g) < 2: continue
        if not cur: cur = list(g); continue
        best = min(((dist(cur[-1], g[0]), 0), (dist(cur[-1], g[-1]), 1), (dist(cur[0], g[0]), 2), (dist(cur[0], g[-1]), 3)))
        d, k = best
        if d > 60: parts.append(cur); cur = list(g); continue
        if k == 0: cur += g[1:]
        elif k == 1: cur += g[::-1][1:]
        elif k == 2: cur = g[::-1] + cur[1:]
        else: cur = g + cur[1:]
    if cur: parts.append(cur)
    return parts


def chain2(ways, snap=25, join=250):
    """11/30 끊긴 묶음 고치기: 구성 길 순서를 무시하고 끝점끼리 이음 (①25m 안 끝점은 바로 붙임 ②남은 덩어리는 250m 안 가까운 끝점끼리 이음, 이은 틈 길이 합을 셈)"""
    rest = [list(g) for g in ways if g and len(g) >= 2]
    if not rest: return [], 0
    rest.sort(key=lambda g: -L_(g))
    chains = []
    while rest:
        cur = rest.pop(0); grown = True
        while grown:
            grown = False; best = None
            for i, g in enumerate(rest):
                for k, d in enumerate((dist(cur[-1], g[0]), dist(cur[-1], g[-1]), dist(cur[0], g[-1]), dist(cur[0], g[0]))):
                    if d <= snap and (best is None or d < best[0]): best = (d, i, k)
            if best:
                d, i, k = best; g = rest.pop(i)
                cur = cur + g[1:] if k == 0 else cur + g[::-1][1:] if k == 1 else g + cur[1:] if k == 2 else g[::-1] + cur[1:]
                grown = True
        chains.append(cur)
    chains.sort(key=lambda g: -L_(g)); cur = chains.pop(0); gap = 0
    while chains:
        best = None
        for i, g in enumerate(chains):
            for k, d in enumerate((dist(cur[-1], g[0]), dist(cur[-1], g[-1]), dist(cur[0], g[-1]), dist(cur[0], g[0]))):
                if d <= join and (best is None or d < best[0]): best = (d, i, k)
        if not best: break
        d, i, k = best; g = chains.pop(i); gap += d
        cur = cur + g if k == 0 else cur + g[::-1] if k == 1 else g + cur if k == 2 else g[::-1] + cur
    return [cur] + chains, gap


L_ = lambda p: sum(dist(p[i - 1], p[i]) for i in range(1, len(p)))
os.makedirs('data/walk', exist_ok=True)
try: W_ = json.load(open('data/walk_list.json', encoding='utf-8'))
except Exception: W_ = []
W_ = [c for c in W_ if not str(c.get('idx', '')).startswith('osm-')]
log = {'rel': len(r.rel), 'skip': {}}
add = 0
for rid, c in r.rel.items():
    if any(k in c['name'] for k in KT_WORDS): log['skip']['코리아둘레길'] = log['skip'].get('코리아둘레길', 0) + 1; continue
    parts = chain([w.g.get(i) for i in c['ways']])
    if not parts: log['skip']['좌표 없음'] = log['skip'].get('좌표 없음', 0) + 1; continue
    ls = [L_(p) for p in parts]; tot = sum(ls); i = ls.index(max(ls)); gapm = 0; fixed = False
    if ls[i] < 0.9 * tot:   # 순서대로 이으면 끊김 → 끝점끼리 다시 이어 봄 (곁가지·대체길 조각은 버림)
        parts, gapm = chain2([w.g.get(j) for j in c['ways']])
        ls = [L_(p) for p in parts]; i = 0; fixed = True
        if ls[0] < 0.85 * tot: log['skip']['끊김'] = log['skip'].get('끊김', 0) + 1; continue
        log['fixed'] = log.get('fixed', 0) + 1
    if not (1000 <= ls[i] <= 45000): log['skip']['길이'] = log['skip'].get('길이', 0) + 1; continue
    p = parts[i]
    s = [[round(q[0], 5), round(q[1], 5)] for q in simplify([list(q) for q in p], 8)]
    idx = 'osm-%d' % rid
    json.dump({'p': s, 'src': '오픈스트리트맵 길 관계 #%d (ODbL)' % rid}, open('data/walk/%s.json' % idx, 'w'), separators=(',', ':'))
    sido, sgg = where(p[0]) if admin else ('', '')
    W_.append({'idx': idx, 'route': c['tags'].get('network', ''), 'name': c['name'], 'sigun': (sido + ' ' + sgg).strip(), 'kt': '', 'osm': c['tags'],
               'len': round(ls[i]), 'n': len(s), 'start': s[0], 'end': s[-1], 'gap': round(dist(p[0], p[-1])), 'fixed': fixed, 'gapm': round(gapm), 'cover': round(100 * ls[i] / tot)})
    add += 1
log['add'] = add
print('덧붙임', add, log['skip'], flush=True)
json.dump(W_, open('data/walk_list.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
try: lg = json.load(open('data/walk_fetch_log.json', encoding='utf-8'))
except Exception: lg = {}
lg['osm_rel'] = log
json.dump(lg, open('data/walk_fetch_log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
