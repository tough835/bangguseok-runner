#!/usr/bin/env python3
"""12/1 길·자전거 코스 높이 채우기 — Copernicus GLO-30 (30m, 무료·상업 가능, 출처 표시).

왜: 보스 자전거 주행(12/1) "위성 지도로는 분명 산인데 평지로 나온다".
    행안부 자전거길·코리아둘레길·걷기길 코스는 높이 자료 없이 '해발 10m 평지'(noElev)로 들어가 있었음
    → 이화령 같은 고개도 앱에선 평지, 오르막·내리막 알림도 안 나옴.
어떻게: 코스 노선 파일(p = [[위도, 경도]...])을 따라 30m마다 GLO-30 높이를 읽고
    ① 가운데값(11점 = 330m) 걸러 짧게 튀는 점 제거(다리·건물·나무 한두 칸) — 300m 넘는 진짜 오르막은 모양 그대로 남음
    ② 터널(산 위 높이가 잡힘)·다리(물 높이가 잡힘) 보정: 가파른 곳(자전거 15%·걷기 25% 넘음 — 실제 고개(이화령 등 10% 안팎)는 건드리지 않게)이 1.5km 안에 오르내림 짝으로 있으면
       그 구간을 양 끝 직선으로 이음 (직선 경사도 기준을 넘으면 진짜 비탈로 보고 그대로 둠)
    ③ 50m 간격 정수로 노선 파일에 "e"(높이 목록)·"es"(간격 m)·"esrc"(출처) 추가. 좌표는 안 바꿈.
    앱은 noElev 코스에서 노선 파일의 e 를 코스 길이에 비례해 펼쳐 씀.
쓰는 법:
  python3 tools/road_height.py list.json        (list.json = [{"id":..,"official":..,"kind":..}], noElev 코스)
  → 노선 파일에 e 추가 + data/road_height_report.json (코스별 최저·최고·오른 높이·가장 가파른 경사·보정 구간 수)
타일: https://copernicus-dem-30m.s3.amazonaws.com (AWS 공개, 키 없음). 한 장(1도×1도)씩 받아 쓰고 지움
출처: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA
주의: GLO-30은 '겉면' 높이(나무·건물 포함, 30m 간격) → 숲길은 몇 m 오차, 짧은 깔딱고개는 뭉개짐. 정밀 자료(국토지리정보원 5m)가 오면 같은 도구로 다시 채움
"""
import json, math, os, sys
from collections import defaultdict
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mtn_height import load_tile, sample   # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STEP, OUT = 30.0, 50
ESRC = 'Copernicus GLO-30 (© DLR·Airbus, EU·ESA)'


def hav(a, b):
    R = 6371000.0; la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def resample(p, step):
    """노선을 step m 간격 점으로 → (점들, 전체 길이)"""
    cum = [0.0]
    for i in range(1, len(p)): cum.append(cum[-1] + hav(p[i - 1], p[i]))
    tot = cum[-1]; n = max(2, int(tot // step) + 1); out = []; j = 0
    for k in range(n):
        d = min(tot, k * step)
        while j < len(p) - 2 and cum[j + 1] < d: j += 1
        seg = (cum[j + 1] - cum[j]) or 1; t = (d - cum[j]) / seg
        out.append((p[j][0] + (p[j + 1][0] - p[j][0]) * t, p[j][1] + (p[j + 1][1] - p[j][1]) * t))
    return out, tot


def medfilt(v, k=5):   # 양 끝은 있는 점만으로(끝점 하나가 튀면 그대로 남던 것 막음)
    h = k // 2; v = np.asarray(v, float); n = len(v)
    return np.array([np.median(v[max(0, i - h):min(n, i + h + 1)]) for i in range(n)])


def fix_tunnels(e, step, gmax):
    """가파른 오르내림 짝(터널 위 산·다리 밑 물)을 직선으로. 고친 구간 수 반환"""
    e = e.copy(); n = len(e); w = 3   # 90m 경사
    g = np.zeros(n)
    for i in range(n): a, b = max(0, i - w), min(n - 1, i + w); g[i] = (e[b] - e[a]) / ((b - a) * step or 1) * 100
    steep = np.abs(g) > gmax; fixed = 0; i = 0
    while i < n:
        if not steep[i]: i += 1; continue
        a = i; b = i; sign_seen = {np.sign(g[i])}; k = i
        gap = int(1500 / step)
        while k < n:
            if steep[k]: b = k; sign_seen.add(np.sign(g[k])); k += 1; continue
            # 다음 가파른 점이 gap 안에 있으면 이어 붙임
            nxt = next((m for m in range(k, min(n, k + gap)) if steep[m]), None)
            if nxt is None: break
            k = nxt
        a = max(0, a - w); b = min(n - 1, b + w)
        lin = abs(e[b] - e[a]) / ((b - a) * step or 1) * 100
        if len(sign_seen) > 1 and lin <= gmax:   # 오르고 내리는 짝 → 터널·다리
            e[a:b + 1] = np.linspace(e[a], e[b], b - a + 1); fixed += 1
        i = b + 1
    return e, fixed


def stats(e, step):
    up = 0.0; dn = 0.0; gs = []
    for i in range(1, len(e)):
        d = e[i] - e[i - 1]; up += max(0, d); dn += max(0, -d)
    w = max(1, int(300 / step / 2))   # 앱 판정과 같은 300m 창
    for i in range(len(e)):
        a, b = max(0, i - w), min(len(e) - 1, i + w); gs.append((e[b] - e[a]) / ((b - a) * step or 1) * 100)
    return round(up), round(dn), round(max(gs), 1), round(min(gs), 1)


def main():
    lst = json.load(open(sys.argv[1]))
    jobs = []   # (course, 파일, 점들, 길이)
    for c in lst:
        f = os.path.join(ROOT, c['official'])
        if not os.path.exists(f): print('파일 없음', c['id'], f); continue
        j = json.load(open(f))
        if not j.get('p') or len(j['p']) < 2: print('노선 없음', c['id']); continue
        pts, tot = resample(j['p'], STEP); jobs.append((c, f, pts, tot))
    by_tile = defaultdict(list)   # (위도칸, 경도칸) → [(작업 번호, 점 번호)]
    for ji, (_, _, pts, _) in enumerate(jobs):
        for pi, (la, lo) in enumerate(pts): by_tile[(math.floor(la), math.floor(lo))].append((ji, pi))
    vals = [np.full(len(p), np.nan) for (_, _, p, _) in jobs]
    for ti, ((la, lo), lst2) in enumerate(sorted(by_tile.items())):
        print(f'타일 {ti + 1}/{len(by_tile)} N{la} E{lo} 점 {len(lst2)}', flush=True)
        t = load_tile(la, lo)
        if not t: continue
        a, tr, path = t
        for ji, pi in lst2:
            y, x = jobs[ji][2][pi]; vals[ji][pi] = sample(a, tr, y, x)
        del a
        if not os.environ.get('COP_KEEP'):
            try: os.remove(path)
            except OSError: pass
    rep = {}
    for (c, f, pts, tot), v in zip(jobs, vals):
        if np.all(np.isnan(v)): rep[c['id']] = {'err': '높이 없음'}; continue
        idx = np.arange(len(v)); ok = ~np.isnan(v)
        v = np.interp(idx, idx[ok], v[ok]); v = np.maximum(v, 0)   # 바다(음수·빈칸)는 0
        bike = '자전거' in (c.get('kind') or '')
        e = medfilt(v, 11); e, fixed = fix_tunnels(e, STEP, 15 if bike else 25)
        n2 = max(2, int(tot // OUT) + 1); xs = np.linspace(0, len(e) - 1, n2)
        eo = [int(round(x)) for x in np.interp(xs, idx, e)]
        up, dn, gmax, gmin = stats(eo, tot / (n2 - 1))
        j = json.load(open(f)); j['e'] = eo; j['es'] = round(tot / (n2 - 1), 2); j['esrc'] = ESRC
        json.dump(j, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
        rep[c['id']] = {'file': c['official'], 'kind': c.get('kind'), 'km': round(tot / 1000, 2), 'min': min(eo), 'max': max(eo), 'up': up, 'down': dn,
                        'gmax': gmax, 'gmin': gmin, 'tunnel_fix': fixed, 'missing': int((~ok).sum())}
    json.dump(rep, open(os.path.join(ROOT, 'data/road_height_report.json'), 'w'), ensure_ascii=False, indent=0)
    print('끝', len(rep))


if __name__ == '__main__':
    main()
