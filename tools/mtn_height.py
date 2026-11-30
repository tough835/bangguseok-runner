#!/usr/bin/env python3
"""11/30 산 코스 파일 높이 다시 채우기 — Copernicus GLO-30 (30m, 무료·상업 가능, 출처 표시).

왜: 산 코스 파일 높이 중 일부(Open-Meteo 90m, 또는 GPX 기록 높이)가 실제보다 낮거나 들쭉날쭉 →
    높이 그래프·오른 높이가 틀리고, 3D 점검 '높이 차 40m' 에서 떨어짐(땅 모양 문제가 아닌데도).
대상: 높이가 Open-Meteo(90m)인 파일만. 100대명산 GPX 높이는 공식 정상 높이와 평균 1.6m 차이로 오히려 정확해 그대로 둠
      (11/30 점검: GPX 105개 정상 오차 1.6m vs GLO-30 27.5m / Open-Meteo 11개 21.8m vs GLO-30 11.3m)
어떻게: 코스 점마다 GLO-30 높이를 이중선형으로 읽어 세 번째 값(높이)을 바꿈. 좌표·점 수는 그대로.
         원래 높이는 점검 표(data/mtn_height_report.json)에만 남김.
쓰는 법:
  python3 tools/mtn_height.py check           → 바꾸기 전 비교(정상 높이 ↔ 파일·GLO-30), 파일은 안 바꿈
  python3 tools/mtn_height.py apply           → data/mtn/*.json 높이 바꿈 + src 문구에 출처
타일: https://copernicus-dem-30m.s3.amazonaws.com (AWS 공개 자료, 키 없음). 한 장(1도×1도)씩 받아 읽고 지움
출처 문구: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA
"""
import glob, json, math, os, sys, urllib.request, re
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.environ.get('COP_CACHE', '/tmp/cop30')
SRC_TAG = '높이 Copernicus GLO-30 (© DLR·Airbus, EU·ESA)'


def tile_name(la, lo):
    ns = 'N' if la >= 0 else 'S'; ew = 'E' if lo >= 0 else 'W'
    return f'Copernicus_DSM_COG_10_{ns}{abs(la):02d}_00_{ew}{abs(lo):03d}_00_DEM'


def load_tile(la, lo):
    import rasterio
    os.makedirs(CACHE, exist_ok=True)
    n = tile_name(la, lo); p = os.path.join(CACHE, n + '.tif')
    if not os.path.exists(p):
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif'
        try:
            b = urllib.request.urlopen(url, timeout=300).read()
        except Exception as e:
            print('  타일 없음', n, e); return None
        open(p, 'wb').write(b)
    with rasterio.open(p) as ds:
        a = ds.read(1).astype(np.float64); tr = ds.transform
    return a, tr, p


def sample(a, tr, lat, lon):   # 화소 중심 기준 이중선형
    c = (lon - tr.c) / tr.a - 0.5; r = (lat - tr.f) / tr.e - 0.5
    c0, r0 = int(math.floor(c)), int(math.floor(r)); tx, ty = c - c0, r - r0
    H, W = a.shape
    c0 = min(max(c0, 0), W - 2); r0 = min(max(r0, 0), H - 2)
    return (a[r0, c0] * (1 - tx) * (1 - ty) + a[r0, c0 + 1] * tx * (1 - ty) + a[r0 + 1, c0] * (1 - tx) * ty + a[r0 + 1, c0 + 1] * tx * ty)


def summits():
    try:
        d = json.load(open(os.path.join(ROOT, 'data/course_dump.json')))
        return {m['geo']: m for m in d['mtns'] if m.get('geo')}
    except Exception:
        return {}


def main(mode):
    files = sorted(glob.glob(os.path.join(ROOT, 'data/mtn/*.json')))
    J = {f: json.load(open(f)) for f in files}
    need = {}
    for f, d in J.items():
        for i, q in enumerate(d['p']):
            need.setdefault((math.floor(q[0]), math.floor(q[1])), []).append((f, i))
    new = {f: [None] * len(d['p']) for f, d in J.items()}
    for (la, lo), lst in sorted(need.items()):
        t = load_tile(la, lo)
        if t is None: continue
        a, tr, p = t
        for f, i in lst:
            q = J[f]['p'][i]; v = sample(a, tr, q[0], q[1])
            new[f][i] = None if v < -100 else round(float(v), 1)
        if not os.environ.get('COP_KEEP'): os.remove(p)
        print(f'  타일 {la},{lo}: 점 {len(lst)}', flush=True)
    S = summits(); rows = []
    for f, d in J.items():
        rel = os.path.relpath(f, ROOT); m = S.get(rel, {})
        old = [q[2] if len(q) > 2 else None for q in d['p']]; nz = new[f]
        if any(v is None for v in nz):
            rows.append(dict(file=rel, skip='타일 없음')); continue
        gain = lambda e: round(sum(max(0, e[i + 1] - e[i]) for i in range(len(e) - 1)))
        o = [v for v in old if v is not None]
        r = dict(file=rel, name=(m.get('name') or {}).get('ko') if isinstance(m.get('name'), dict) else m.get('name'), summit=m.get('summit'),
                 old_max=round(max(o)) if o else None, new_max=round(max(nz)), old_gain=gain(o) if o else None, new_gain=gain(nz),
                 dz=round(max(abs(a - b) for a, b in zip(old, nz) if a is not None), 1) if o else None, src=d.get('src', ''))
        rows.append(r)
        r['changed'] = 'Open-Meteo' in d.get('src', '')   # GPX 기록 높이(100대명산)는 정상 높이와 잘 맞아 그대로 둠 (30m 지도는 뾰족한 봉우리를 낮게 잡음)
        if mode == 'apply' and r['changed']:
            for q, v in zip(d['p'], nz):
                if len(q) > 2: q[2] = v
                else: q.append(v)
            s = d.get('src', '')
            s = re.sub(r'\s*·\s*높이 Open-Meteo', '', s)
            if SRC_TAG not in s: s = (s + ' · ' if s else '') + SRC_TAG
            d['src'] = s
            txt = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
            open(f, 'w').write(txt)
    ok = [r for r in rows if r.get('summit') and r.get('old_max') is not None]
    eo = [abs(r['old_max'] - r['summit']) for r in ok]; en = [abs(r['new_max'] - r['summit']) for r in ok]
    summ = dict(files=len(rows), with_summit=len(ok), old_summit_err_mean=round(sum(eo) / max(1, len(eo)), 1),
                new_summit_err_mean=round(sum(en) / max(1, len(en)), 1), new_better=sum(1 for a, b in zip(eo, en) if b < a))
    print(json.dumps(summ, ensure_ascii=False))
    json.dump(dict(summary=summ, rows=rows), open(os.path.join(ROOT, 'data/mtn_height_report.json'), 'w'), ensure_ascii=False, indent=0)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'check')
