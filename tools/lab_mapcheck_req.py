#!/usr/bin/env python3
"""12/1 보스 "실험실 코스를 언제 정식으로?": 실험실 코스 중 '숫자로는 아깝게 걸린' 코스만 골라 위성·그림 지도 대조 사진 요청을 만듦
   고르는 법 (data/course_verify.json + index.html 실험실 목록):
     · 되돌림·엉킴 '불량'·찻길 40% 넘음(두루누비 제외)·길 밖 10% 넘음·자전거 산길 10% 넘음 → 사진 없이 실험실 유지 (숫자로 이미 확실)
     · 산림청 새 산 중 이미 사진을 눈으로 보고 뺀 산(mapok 이유 있음) → 유지
     · 나머지(길 밖 5~10%, 되돌림 '경계', 자전거 산길 3~10%, 12/1 경사 15% 자전거 4개) → 사진 요청
   사진마다 '봐야 할 곳'(길 밖 점·되돌림·U턴·교차·급경사)을 골라 확대 칸으로 찍음
   출력: data/lab_mapcheck.json [{id, name, why, p, focus:[[lat,lng,'이유'],…]}] → Actions lab-mapcheck(tools/lab_mapcheck.py)"""
import json, math, re, sys

V = json.load(open('data/course_verify.json', encoding='utf-8'))
D = json.load(open('data/course_dump.json', encoding='utf-8'))
P = json.load(open('data/route_osm_probe.json', encoding='utf-8'))
import glob
for f in glob.glob('data/trail_std/osm_[0-9]*.json') + glob.glob('data/trail_std/osm_metro.json'):
    for k, v in json.load(open(f, encoding='utf-8')).items(): P.setdefault(k, v)
S = open('index.html', encoding='utf-8').read()
def sset(n):
    m = re.search(r'const ' + n + r' = new Set\(\[(.*?)\]\)', S, re.S); return set(re.findall(r'"([^"]+)"', m.group(1))) if m else set()
RL, VL, VM = sset('ROUTE_LAB'), sset('VERIFY_LAB'), sset('VERIFY_LAB_MTN')
STEEP = ['bk-nd-02', 'bk-nd-08', 'bk-eb-04', 'bk-eb-02']
FILE = {r['id']: r['official'] or None for r in D['roads']}; FILE.update({m['id']: m['geo'] for m in D['mtns']})

def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)

# route_audit.py 의 audit() 를 그대로 가져와 '어디서' 걸렸는지도 돌려받음
src = open('tools/route_audit.py', encoding='utf-8').read()
src = src[src.index('def hav'):src.index('def grade')]
src = src.replace("return { 'km'", "return { 'S': s, 'REV': rev, 'SAME': same, 'UT': ut, 'XS': cx, 'km'")
G = {'math': math}; exec(src, G); audit = G['audit']

def xy2ll(pts, q):
    lat0 = pts[0][0]; kx = 111320 * math.cos(lat0 * math.pi / 180); ky = 110540
    return [lat0 + q[1] / ky, pts[0][1] + q[0] / kx]

def clusters(cands, k=3, sep=400):
    out = []
    for c in cands:
        if all(hav(c, o) > sep for o in out): out.append(c)
        if len(out) >= k: break
    return out

def focus_of(cid, pts, loop, v):
    f = []
    why = ' '.join(v['why'])
    if '길 밖' in why or True:
        op = sorted((P.get(cid) or {}).get('offpts') or [], key=lambda q: -q[2])
        f += [[q[0], q[1], '길 밖 %dm' % q[2]] for q in clusters(op, 2)]
    if '되돌림' in why:
        a = audit(pts + ([pts[0]] if loop and hav(pts[0], pts[-1]) > 30 else []), loop)
        s = a['S']; bad = [i for i in range(len(s)) if a['REV'][i] or a['SAME'][i]]
        c = clusters([xy2ll(pts, s[i]) + ['되돌림'] for i in bad], 2)
        c += clusters([xy2ll(pts, s[i]) + ['U턴'] for i in a['UT']], 1)
        c += clusters([xy2ll(pts, q) + ['교차'] for q in a['XS']], 1)
        f += [q[:2] + [q[2]] for q in c]
    if cid in STEEP:
        e = json.load(open(FILE[cid]))['e']; d = [0]
        for i in range(1, len(pts)): d.append(d[-1] + hav(pts[i - 1], pts[i]))
        best = (0, 0)
        for i in range(len(pts)):
            j = i
            while j < len(pts) - 1 and d[j] - d[i] < 300: j += 1
            if d[j] - d[i] >= 250:
                g = abs(e[j] - e[i]) / (d[j] - d[i]) * 100
                if g > best[0]: best = (g, (i + j) // 2)
        f.append([pts[best[1]][0], pts[best[1]][1], '경사 %.0f%%' % best[0]])
    return clusters(f, 4, 250)

req, skip = [], []
for v in V:
    cid = v['id']
    inlab = cid in RL or cid in VL or cid in VM or re.match(r'(dw\d|kt-dmz)', cid)   # 걷기 공공(walk_build.py)은 따로 실험실 표시
    if not inlab or (v['ok'] and cid not in STEEP): continue
    why = v['why']; pr = v['probe'] or {}
    reason = None
    if cid in STEEP: pass
    elif cid in RL: reason = 'ROUTE_LAB 노선 불량(손으로 찍은 점·공식 노선과 다름·왕복 등, 11/24~25 기록)'
    elif any(w.startswith('위성·그림') for w in why): reason = '이미 지도 사진을 눈으로 보고 뺌: ' + [w for w in why if w.startswith('위성·그림')][0].split(':', 1)[-1].strip()
    elif any('공식 노선 아님' in w for w in why): reason = '공식 노선 아닌 산(지도 자동 생성 등산로)'
    elif v['audit'] == '불량': reason = '되돌림·엉킴 불량'
    elif pr.get('off', 0) > 10: reason = '그림 지도 길 밖 %s%% (10%% 넘음)' % pr['off']
    elif v['kind'] == '길' and '자전거' in ' '.join(why) and pr.get('trail', 0) > 10: reason = '자전거 코스 산길 %s%%' % pr['trail']
    elif any(w.startswith('찻길') for w in why) and '두루누비' not in v['basis']: reason = '찻길 %s%% (40%% 넘음)' % pr.get('car')
    if reason: skip.append([cid, v['name'], reason]); continue
    f = FILE.get(cid)
    if not f: skip.append([cid, v['name'], '노선 파일 없음']); continue
    pts = [q[:2] for q in json.load(open(f))['p']]
    loop = next((r['loop'] for r in D['roads'] if r['id'] == cid), False)
    req.append({'id': cid, 'name': v['name'], 'why': why if cid not in STEEP else ['경사 15% 넘음(높이 자료)'], 'p': [[round(a, 5), round(b, 5)] for a, b in pts],
                'focus': focus_of(cid, pts, loop, v)})
json.dump(req, open('data/lab_mapcheck.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(skip, open('data/lab_mapcheck_skip.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('사진 요청', len(req), '사진 없이 유지', len(skip))
for r in req: print(' ', r['id'], r['name'], r['why'], [q[2] for q in r['focus']])
