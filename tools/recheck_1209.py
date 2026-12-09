#!/usr/bin/env python3
"""12/9 보스 "코스 자체가 사업의 핵심 — 오차·오류 있으면 존폐, 처음부터 다시 점검".

route_osm_local.py(11/27)는 '비율'만 봤음 → 50km 코스면 5% = 2.5km 가 길 밖이어도 통과할 수 있었음.
이번 점검은 비율에 더해 '이어진 길이'와 '꼭 피해야 할 길'을 따로 셈:
  - 길 밖: 30m 안에 오픈스트리트맵 길(highway)이 없는 점. 가장 길게 이어진 길 밖 구간(m)과 그 위치
  - 없는 길: 가장 가까운 길이 공사 중·계획·폐도(construction·proposed·abandoned·razed)
  - 고속도로·자동차 전용도로: 30m 안에 motorway(·link) 또는 motorroad=yes 길'만' 있는 점(옆 보행로·자전거길이 있으면 안 셈)
  - 보행·자전거 금지: foot=no / access=no / bicycle=no(자전거 코스) 길'만' 있는 점
  - 자전거 코스 산길: 20m 안에 자전거가 다닐 길이 없고 산길(path·track 2~5급·bridleway)·계단만 있는 점
  - 철길: 30m 안 길이 없고 철길(railway)만 있는 점은 따로 표시
입력 data/recheck/list.json [{id,name,kind,cat,open,bike,file}] → 출력 data/recheck/osm.json, data/recheck/mapcheck.json(사진 찍을 곳)
쓰는 법(Actions recheck-1209): python tools/recheck_1209.py [지도파일.pbf]
"""
import json, math, sys, os, urllib.request, time, random
import osmium

PBF = sys.argv[1] if len(sys.argv) > 1 else 'south-korea-latest.osm.pbf'
URL = 'https://download.geofabrik.de/asia/south-korea-latest.osm.pbf'
GX, GY = 0.0005, 0.0006
STEP = 25


def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)


def resample(p, step):
    out = [p[0]]; carry = 0
    for i in range(len(p) - 1):
        a, b = p[i], p[i + 1]; d = hav(a, b); t = step - carry
        while t <= d: out.append([a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d]); t += step
        carry = d - (t - step) if d else carry
    return out


def segd(q, a, b):
    cl = math.cos(q[0] * math.pi / 180)
    ax, ay = (a[1] - q[1]) * 111320 * cl, (a[0] - q[0]) * 110540
    bx, by = (b[1] - q[1]) * 111320 * cl, (b[0] - q[0]) * 110540
    dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L))
    return math.hypot(ax + dx * t, ay + dy * t)


cell = lambda la, lo: (int(la / GX), int(lo / GY))
GONE = {'construction', 'proposed', 'abandoned', 'razed', 'disused'}
MOTOR = {'motorway', 'motorway_link'}
BIKE_OK = {'cycleway', 'residential', 'service', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'living_street',
           'tertiary_link', 'secondary_link', 'primary_link', 'trunk_link', 'road', 'pedestrian', 'footway'}


def bike_ok(t):
    hw = t['hw']
    if t['bicycle'] in ('designated', 'yes', 'permissive'): return True
    if hw == 'track' and (t['tt'] == 'grade1' or t['surf'] in ('asphalt', 'concrete', 'paved')): return True
    if hw in BIKE_OK: return True
    return False


todo = json.load(open(os.environ.get('RC_LIST', 'data/recheck/list.json'), encoding='utf-8'))
C = []; need = set()
for c in todo:
    try: p = [q[:2] for q in json.load(open(c['file'], encoding='utf-8'))['p']]
    except Exception as e: print('읽기 실패', c['id'], e); continue
    s = resample(p, STEP); C.append((c, s))
    for q in s:
        gx, gy = cell(*q)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): need.add((gx + dx, gy + dy))
print('코스', len(C), '격자', len(need), flush=True)
if not os.path.exists(PBF):
    t = time.time(); urllib.request.urlretrieve(URL, PBF); print('지도 파일', os.path.getsize(PBF) // 2**20, 'MB', round(time.time() - t), '초', flush=True)

grid = {}; rail = {}


class H(osmium.SimpleHandler):
    def way(self, w):
        hw = w.tags.get('highway'); rw = w.tags.get('railway')
        if not hw and rw not in ('rail', 'subway', 'light_rail', 'narrow_gauge', 'preserved'): return
        try: g = [(n.lat, n.lon) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if hw:
            if hw in GONE: hw2 = hw
            elif hw == 'construction' or w.tags.get('construction'): hw2 = 'construction'
            else: hw2 = hw
            tg = {'hw': hw2, 'tt': w.tags.get('tracktype'), 'bicycle': w.tags.get('bicycle'), 'foot': w.tags.get('foot'), 'access': w.tags.get('access'),
                  'motorroad': w.tags.get('motorroad'), 'surf': w.tags.get('surface'), 'name': w.tags.get('name'), 'tunnel': w.tags.get('tunnel'), 'bridge': w.tags.get('bridge'), 'wid': w.id}
            tgt = grid
        else:
            if w.tags.get('tunnel') == 'yes': return
            tg = {'rw': rw, 'name': w.tags.get('name'), 'wid': w.id}; tgt = rail
        for a, b in zip(g, g[1:]):
            n = max(1, int(hav(a, b) // 40))
            cs = {cell(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)}
            for x in cs:
                if x in need: tgt.setdefault(x, []).append((a, b, tg))


t = time.time(); H().apply_file(PBF, locations=True, idx='flex_mem'); print('길 조각 정리', round(time.time() - t), '초', flush=True)


def near(q, G, r):
    gx, gy = cell(*q); out = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for a, b, tg in G.get((gx + dx, gy + dy), ()):
                d = segd(q, a, b)
                if d <= r: out.append((d, tg))
    out.sort(key=lambda x: x[0]); return out


def runs(flags, s, minlen):   # 이어진 True 구간 → [(길이m, 가운데 위치)]
    out = []; i = 0; n = len(flags)
    while i < n:
        if not flags[i]: i += 1; continue
        j = i
        while j + 1 < n and flags[j + 1]: j += 1
        L = (j - i + 1) * STEP
        if L >= minlen: out.append((L, [round(s[(i + j) // 2][0], 5), round(s[(i + j) // 2][1], 5)], i * STEP))
        i = j + 1
    return sorted(out, key=lambda x: -x[0])


res = {}
for c, s in C:
    n = len(s); F = {k: [False] * n for k in ('off', 'gone', 'motor', 'nofoot', 'nobike', 'trail', 'rail', 'trunk')}
    names = {}
    for i, q in enumerate(s):
        nb = near(q, grid, 30)
        if not nb:
            F['off'][i] = True
            if near(q, rail, 20): F['rail'][i] = True
            continue
        live = [x for x in nb if x[1]['hw'] not in GONE]
        if not live: F['gone'][i] = True; continue
        tg = live[0][1]; nm = tg['name'] or '(' + tg['hw'] + ')'; names[nm] = names.get(nm, 0) + 1
        if all(x[1]['hw'] in MOTOR or x[1]['motorroad'] == 'yes' for x in live): F['motor'][i] = True
        if all(x[1]['hw'] in ('trunk', 'trunk_link') or x[1]['hw'] in MOTOR for x in live): F['trunk'][i] = True
        if all(x[1]['foot'] == 'no' or x[1]['access'] in ('no', 'private') for x in live) and not c['bike']: F['nofoot'][i] = True
        if c['bike']:
            l20 = [x for x in live if x[0] <= 20] or live[:1]
            if all(x[1]['bicycle'] == 'no' or x[1]['access'] in ('no', 'private') for x in l20): F['nobike'][i] = True
            if not any(bike_ok(x[1]) for x in l20) and any(x[1]['hw'] in ('path', 'track', 'bridleway', 'steps') for x in l20): F['trail'][i] = True
    r = {'id': c['id'], 'name': c['name'], 'kind': c['kind'], 'cat': c['cat'], 'open': c['open'], 'bike': c['bike'], 'km': round(n * STEP / 1000, 2)}
    for k, fl in F.items():
        tot = sum(fl) * STEP; rr = runs(fl, s, 50 if k != 'off' else 75)
        r[k + '_m'] = tot; r[k + '_pct'] = round(100 * sum(fl) / max(1, n), 1); r[k + '_max'] = rr[0][0] if rr else 0; r[k + '_runs'] = rr[:5]
    r['names'] = sorted(names.items(), key=lambda x: -x[1])[:5]
    res[c['id']] = r
    print(c['id'], 'off', r['off_pct'], r['off_max'], 'motor', r['motor_m'], 'trail', r['trail_m'], flush=True)

json.dump(res, open(os.environ.get('RC_OUT', 'data/recheck/osm.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)

# 사진 찍을 곳: 걸린 것 전부 + 깨끗한 일반 코스 표본(종류마다 고르게, 고정 씨앗)
def flagged(r):
    w = []
    if r['off_max'] >= 150 or r['off_pct'] > 5: w.append('길밖 최장 %dm·%.1f%%' % (r['off_max'], r['off_pct']))
    if r['gone_max'] >= 75: w.append('공사·폐도 %dm' % r['gone_max'])
    if r['motor_m'] >= 50: w.append('고속·자동차전용 %dm' % r['motor_m'])
    if r['nofoot_max'] >= 75: w.append('보행금지 %dm' % r['nofoot_max'])
    if r['nobike_max'] >= 75: w.append('자전거금지 %dm' % r['nobike_max'])
    if r['bike'] and (r['trail_max'] >= 100 or r['trail_pct'] > 3): w.append('자전거 산길 %dm·%.1f%%' % (r['trail_max'], r['trail_pct']))
    if r['rail_max'] >= 75: w.append('철길 %dm' % r['rail_max'])
    return w


pts = {c['id']: s for c, s in C}
mc = []; clean = {}
for cid, r in res.items():
    w = flagged(r)
    if w:
        foc = []
        for k, lab in (('motor', '고속·자동차전용'), ('gone', '공사·폐도'), ('trail', '자전거 산길'), ('nobike', '자전거금지'), ('nofoot', '보행금지'), ('rail', '철길'), ('off', '길 밖')):
            for L, q, at in r[k + '_runs'][:2]: foc.append([q[0], q[1], '%s %dm (%.1fkm 지점)' % (lab, L, at / 1000)])
        mc.append({'id': cid, 'name': r['name'], 'why': w, 'p': [[round(a, 5), round(b, 5)] for a, b in pts[cid][::2]], 'focus': foc[:3], 'flag': True})
    elif os.environ.get('RC_ALL'):
        s = pts[cid]; foc = [[round(s[len(s) // 3][0], 5), round(s[len(s) // 3][1], 5), '1/3 지점'], [round(s[2 * len(s) // 3][0], 5), round(s[2 * len(s) // 3][1], 5), '2/3 지점']]
        mc.append({'id': cid, 'name': r['name'], 'why': ['후보(자동 점검 깨끗)'], 'p': [[round(a, 5), round(b, 5)] for a, b in s[::2]], 'focus': foc, 'flag': False})
    elif r['open']:
        clean.setdefault(r['kind'] if r['cat'] == 'road' else '산', []).append(cid)
random.seed(1209)
for k, ids in sorted(clean.items()):
    for cid in random.sample(ids, min(len(ids), max(3, round(len(ids) * 0.12)))):
        r = res[cid]; s = pts[cid]
        foc = [[round(s[len(s) // 3][0], 5), round(s[len(s) // 3][1], 5), '1/3 지점'], [round(s[2 * len(s) // 3][0], 5), round(s[2 * len(s) // 3][1], 5), '2/3 지점']]
        mc.append({'id': cid, 'name': r['name'], 'why': ['표본(자동 점검 깨끗)'], 'p': [[round(a, 5), round(b, 5)] for a, b in s[::2]], 'focus': foc, 'flag': False})
json.dump(mc, open(os.environ.get('RC_MC', 'data/recheck/mapcheck.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('끝', len(res), '사진', len(mc), '(걸림', sum(1 for m in mc if m['flag']), ')')
