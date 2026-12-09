#!/usr/bin/env python3
"""12/9 보스 '고쳐' — 노선 파일 높이(e) 두 가지 고침.

1) 자전거 코스: 30m 위성 높이가 강둑 끝·해안 절벽에서 만든 가짜 급경사를 없앰.
   앱 경사 계산(앞뒤 60m, 120m)과 같은 방식으로 재서 12%를 넘는 곳이 있으면
   그 둘레를 양쪽 바깥 높이로 곧게 이음(다리·터널 보정과 같은 방식). 넘는 곳이 없어질 때까지 반복.
   진짜 긴 오르막(12% 아래)은 그대로 둠. 정밀 높이(5m)를 받으면 road_height.py로 다시 채우고 이 도구를 다시 돌리면 됨.
2) 걷기 13개: 12/1 '터널 짐작 보정'이 진짜 언덕을 깎은 코스 → 오픈스트리트맵 다리·터널 표시로만 보정한 높이(eF)로 바꿈.
   입력: 작업 가지 data/recheck/elev_new.json (tools/recheck_elev_1209.py 결과)

원래 높이는 tools/src/elev_fix_1209_orig.json 에 남김(되돌리기용).
쓰는 법: python3 tools/elev_fix_1209.py <elev_new.json> [--dry]
높이를 바꿨으니 index.html EV_VER 를 올릴 것.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = 12.0
WALK = ['kt-hp-11', 'kt-np-02', 'kt-np-18', 'kt-np-23', 'dw9149294', 'dw17496414', 'dw17506050',
        'dw6083186', 'dw11627661', 'dw15635353', 'dw15664838', 'dw15635696', 'dw15663108']


def elev_at(e, es, d):
    x = max(0.0, min(d / es, len(e) - 1)); i = int(x); f = x - i
    return e[i] if i >= len(e) - 1 else e[i] + (e[i + 1] - e[i]) * f


def grades(e, es):
    L = (len(e) - 1) * es
    return [(elev_at(e, es, min(L, i * es + 60)) - elev_at(e, es, max(0, i * es - 60))) / 120 * 100 for i in range(len(e))]


def despike(e, es, cap=CAP):
    e = [float(v) for v in e]; n = len(e); fixed = 0
    for _ in range(400):
        g = grades(e, es); k = max(range(n), key=lambda i: abs(g[i]))
        if abs(g[k]) <= cap: break
        w = 3
        while True:
            a, b = max(0, k - w), min(n - 1, k + w)
            s = abs(e[b] - e[a]) / ((b - a) * es) * 100
            if s <= cap * 0.75 or w >= 40: break
            w += 1
        for i in range(a + 1, b):
            e[i] = e[a] + (e[b] - e[a]) * (i - a) / (b - a)
        fixed += 1
    return [int(round(v)) for v in e], fixed


def gain(h):
    g = 0; ref = h[0]
    for v in h[1:]:
        if v < ref: ref = v
        elif v - ref >= 2: g += v - ref; ref = v
    return g


def main():
    src, dry = sys.argv[1], '--dry' in sys.argv
    lst = {c['id']: c for c in json.load(open(os.path.join(ROOT, 'data/recheck_files.json')))}
    new = json.load(open(src))
    op = os.path.join(ROOT, 'tools/src/elev_fix_1209_orig.json')
    orig = json.load(open(op)) if os.path.exists(op) else {}
    rep = []
    for cid, c in lst.items():
        fp = os.path.join(ROOT, c['file']); j = json.load(open(fp)); e = j.get('e')
        if not e: continue
        es = j.get('es') or 50.0
        if c['bike']:
            g0 = max(abs(x) for x in grades(e, es))
            if g0 <= CAP: continue
            ne, nf = despike(e, es)
            why = 'bike-cap12'
        elif cid in WALK:
            ne = new[cid]['eF']; nf = 0; g0 = max(abs(x) for x in grades(e, es))
            if len(ne) != len(e): print('길이 다름', cid); continue
            why = 'walk-osm-bt'
        else: continue
        orig.setdefault(cid, {'file': c['file'], 'e': e})
        g1 = max(abs(x) for x in grades(ne, es))
        rep.append({'id': cid, 'why': why, 'gain0': gain(e), 'gain1': gain(ne), 'g0': round(g0, 1), 'g1': round(g1, 1), 'fix': nf})
        if not dry:
            j['e'] = ne; j['efix'] = why + ' 1209'
            json.dump(j, open(fp, 'w'), ensure_ascii=False, separators=(',', ':'))
    for r in rep: print(r)
    if not dry:
        json.dump(orig, open(op, 'w'), ensure_ascii=False, separators=(',', ':'))
        json.dump(rep, open(os.path.join(ROOT, 'data/elev_fix_1209_report.json'), 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main()
