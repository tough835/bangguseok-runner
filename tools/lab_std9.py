#!/usr/bin/env python3
"""12/3 메인 요청: 실험실에 남긴 코스 중 산림청 등산로 표준데이터(data/trail_std/mtn, 15029184, 2016년 기준)에 공식 노선이 있는 것을 그 노선으로 다시 만듦
   (GitHub Actions lab-std9 에서 돌림: 높이 Copernicus GLO-30 타일은 클라우드 작업창에서 못 받음)
   · 오름 4(용눈이·다랑쉬·금오름·아부=산림청 '앞오름'): 들머리 구간 + 분화구 둘레 구간을 정상(산림청 '정상' 지점, 없으면 둘레에서 가장 높은 곳)까지만 → 되돌아 내려오지 않음
   · 사려니숲길: 교래리 5.1km(비자림로 입구→물찻 갈림길) + 수망리 1.43km + 가시리 3.59km(→남조로 붉은오름 쪽) 한 방향
   · 삼정산·거망산: tools/trail_std_route.py 와 같은 방법(예전 출발점 → 정상, 산림청 구간만으로 가장 짧은 길)
   지어내지 않음: 산림청 구간 좌표만 이음. 출력 data/mtn/<id>-std.json · data/route/saryeoni-std.json · data/fix9/{list,mapcheck,log}.json"""
import json, math, os, sys
sys.path.insert(0, 'tools')

def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)
def length(p): return sum(hav(p[i], p[i + 1]) for i in range(len(p) - 1))

A = {'math': math}; s = open('tools/route_audit.py', encoding='utf-8').read(); exec(s[s.index('def hav'):s.index('rows = []')], A)
audit, grade = A['audit'], A['grade']
R = {}; s = open('tools/trail_std_route.py', encoding='utf-8').read(); exec(s.split('JOBS = [')[0], R)
R['elev'] = lambda pts: None

GLO = {}
def ele(q):
    import mtn_height as M
    la, lo = math.floor(q[0]), math.floor(q[1])
    if (la, lo) not in GLO: GLO[(la, lo)] = M.load_tile(la, lo)
    t = GLO[(la, lo)]
    return round(float(M.sample(t[0], t[1], q[0], q[1]))) if t else None

def segs(code): return json.load(open('data/trail_std/mtn/%s.json' % code, encoding='utf-8'))

def oreum(code, summit=None):
    d = segs(code); a, b = d['segs'][0]['p'], d['segs'][1]['p']   # a = 들머리(시종점→분기점), b = 둘레(분기점→분기점)
    if hav(a[-1], b[0]) > 15: a = a[::-1]
    best = None
    for ring in (b, b[::-1]):
        if summit: k = min(range(len(ring)), key=lambda i: hav(ring[i], summit))
        else:
            es = [ele(q) for q in ring]; k = max(range(len(ring)), key=lambda i: es[i])
        cand = ring[:k + 1]
        if best is None or length(cand) < length(best): best = cand
    return [q[:2] for q in a] + [q[:2] for q in best[1:]]

def spot(code, word):
    for x in segs(code)['spots']:
        if word in (x.get('a') or {}).get('DETAIL_SPO', '') or '': return x['p'][0]

def saryeoni():
    d = segs('491101204'); S = {(x['a'].get('PMNTN_NM'), x['a'].get('PMNTN_LT')): x['p'] for x in d['segs']}
    g1, g2, g3 = S[('교래리구간', 5.1)], S[('수망리구간', 1.43)], S[('가시리구간', 3.59)]
    out = [q[:2] for q in g1]
    for g in (g2, g3):
        if hav(out[-1], g[0]) > hav(out[-1], g[-1]): g = g[::-1]
        assert hav(out[-1], g[0]) < 15, '구간이 이어지지 않음'
        out += [q[:2] for q in g[1:]]
    return out

JOBS = {
    'yongnuni': lambda: oreum('491107804'),
    'darangswi': lambda: oreum('491100304', spot('491100304', '정상')),
    'geumoreum': lambda: oreum('491101804', spot('491101804', '정상')),
    'abu': lambda: oreum('491107004'),
    'saryeoni-10k': saryeoni,
}
CODE = {'yongnuni': '491107804', 'darangswi': '491100304', 'geumoreum': '491101804', 'abu': '491107004 (산림청 이름 앞오름)', 'saryeoni-10k': '491101204',
        'samjeong': '488703601', 'geomang': '488700101'}
os.makedirs('data/fix9', exist_ok=True)
log, lst, mc = {}, [], []
for i in list(JOBS) + ['samjeong', 'geomang']:
    try:
        if i in JOBS: p = JOBS[i]()
        else:
            r = R['run']({'id': i} if i == 'samjeong' else {'id': i, 'end': [35.683139, 127.737012]}, 'data/mtn/%s.json' % i)
            if r.get('fail'): log[i] = {'fail': r['fail']}; continue
            p = [q[:2] for q in json.load(open(r['file'], encoding='utf-8'))['p']]
        p = R['simplify_step'](p, 12)
        road = i == 'saryeoni-10k'
        es = [ele(q) for q in p]
        src = '산림청 등산로(전국등산로표준데이터 · %s년 기준 · 코드 %s) · 높이 Copernicus GLO-30 (© DLR·Airbus, EU·ESA)' % ('2019' if road else '2016', CODE[i])
        f = 'data/route/saryeoni-std.json' if road else 'data/mtn/%s-std.json' % i
        km = round(length(p) / 1000, 2)
        if road: out = {'src': src, 'km': km, 'p': [[round(q[0], 6), round(q[1], 6)] for q in p], 'e': [e or 0 for e in es]}
        else: out = {'src': src, 'p': [[round(q[0], 5), round(q[1], 5), e or 0] for q, e in zip(p, es)]}
        json.dump(out, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        a = audit(p, False)
        log[i] = {'file': f, 'km': km, 'up': (max(es) - es[0]) if all(e is not None for e in es) else None, 'top': max(e or 0 for e in es), 'audit': {k: a[k] for k in ('rev', 'same', 'cross', 'uturn')}, 'grade': grade(a)}
        lst.append({'id': i, 'name': i, 'kind': '걷기' if road else '산', 'lab': True, 'file': f})
        mc.append({'id': i, 'name': i, 'why': ['산림청 등산로 공식 노선 %skm · 되돌림 %s' % (km, log[i]['grade'])], 'p': p, 'focus': []})
    except Exception as e:
        log[i] = {'fail': '만들기 오류 %s' % str(e)[:120]}
    print(i, log[i], flush=True)
json.dump(log, open('data/fix9/log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(lst, open('data/fix9/list.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(mc, open('data/fix9/mapcheck.json', 'w', encoding='utf-8'), ensure_ascii=False)
