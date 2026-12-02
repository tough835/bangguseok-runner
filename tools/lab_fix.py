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

def get(u):
    for k in range(4):
        try:
            r = urllib.request.Request(u, headers={'User-Agent': 'bangguseok-runner course check'})
            return json.load(urllib.request.urlopen(r, timeout=60))
        except Exception as e:
            err = e; time.sleep(3 + 5 * k)
    raise err

def resample(p, step):
    out = [p[0]]; carry = 0
    for i in range(len(p) - 1):
        d = hav(p[i], p[i + 1]); t = step - carry
        while t <= d:
            f = t / d; out.append([p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f]); t += step
        carry = d - (t - step)
    if hav(out[-1], p[-1]) > 1: out.append(p[-1])
    return out

def match(p, bike):
    prof = 'routed-bike' if bike else 'routed-foot'
    s = resample(p, 40); out = []
    CH = 80
    i = 0
    while i < len(s) - 1:
        ch = s[i:i + CH]
        u = ('https://routing.openstreetmap.de/%s/match/v1/driving/' % prof) + ';'.join('%.6f,%.6f' % (q[1], q[0]) for q in ch) + \
            '?' + urllib.parse.urlencode({'overview': 'full', 'geometries': 'geojson', 'radiuses': ';'.join(['30'] * len(ch)), 'gaps': 'ignore', 'tidy': 'true'})
        j = get(u); time.sleep(1.1)
        if j.get('code') != 'Ok' or len(j.get('matchings', [])) != 1: return None, 'match 실패(%s, 조각 %d)' % (j.get('code'), len(j.get('matchings', [])))
        g = [[c[1], c[0]] for c in j['matchings'][0]['geometry']['coordinates']]
        if out:   # 앞 조각 끝과 이음: 새 조각에서 앞 조각 끝점과 가장 가까운 점부터
            k = min(range(min(len(g), 40)), key=lambda t: hav(g[t], out[-1])); g = g[k + 1:]
        out += g; i += CH - 1
    return out, 'ok'

R = json.load(open('data/lab_fix_req.json', encoding='utf-8'))
os.makedirs('data/fix', exist_ok=True)
try: LOG = json.load(open('data/fix/log.json', encoding='utf-8'))
except Exception: LOG = {}
lst = []
for n, c in enumerate(R):
    try:
        d = json.load(open(c['file'], encoding='utf-8')); P = d['p']; p = [q[:2] for q in P]
        if c.get('loop') and hav(p[0], p[-1]) > 30: p = p + [p[0]]
        how = []
        m, st = (None, '건너뜀')
        if not c.get('nomatch'):
            try: m, st = match(p, c.get('bike'))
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
        f = 'data/fix/%s.json' % c['id']; json.dump(out, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        r = audit([x[:2] for x in q2] + ([q2[0][:2]] if c.get('loop') and hav(q2[0], q2[-1]) > 30 else []), c.get('loop', False))
        LOG[c['id']] = {'how': how, 'km0': round(length(p) / 1000, 2), 'km': out['km'], 'audit': {k: r[k] for k in ('rev', 'same', 'cross', 'uturn')}, 'grade': grade(r)}
        lst.append({'id': c['id'], 'name': c.get('name', c['id']), 'kind': '자전거' if c.get('bike') else ('산' if c['kind'] == 'mtn' else '걷기'), 'lab': True, 'file': f})
        print(n, c['id'], how, LOG[c['id']]['grade'], flush=True)
    except Exception as e:
        LOG[c['id']] = {'how': ['오류 ' + str(e)[:120]]}; print(n, c['id'], '오류', e, flush=True)
json.dump(LOG, open('data/fix/log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(lst, open('data/fix/list.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
