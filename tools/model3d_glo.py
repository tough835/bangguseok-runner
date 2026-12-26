#!/usr/bin/env python3
"""12/26 보스 '산도 가능한 곳은 그렇게' — 지형 모형 점검(tools/model3d_audit.js)에서 떨어진 산을 더 정확한 높이 자료로 다시 점검.

자료: Copernicus GLO-30 (30m, 2010~2015 위성 레이더, 상업 이용 가능·출처 표시). 원래 쓰던 AWS Terrain Tiles(국내는 2000년 자료)와 칸 크기는 비슷하지만 더 정확함
합격(그 산만 data/m3/<id>.json 높이 칸을 만들어 앱이 씀):
  공통  정상 높이 차 40m 이하(공식 정상 높이와) · 60m 안 솟음·꺼짐이 모형에서 1mm 이하  ← 처음 점검과 같은 기준
  A     코스 파일 높이와 차이가 어디서나 40m 이하  ← 처음 점검과 같은 기준
  B     A는 아니지만 셋 다 맞음: ① 코스 파일(GPS 높이)이 통째로 높거나 낮게 치우친 만큼(가운데값)을 빼면 어디서나 40m 이하
        ② 서로 다른 두 높이 자료(GLO-30·AWS)가 코스 전체에서 40m 안으로 같음 ③ 공통 기준
        (B 17곳은 모두 GPS가 14~37m 높게 치우침 — 국내에서 GPS 높이와 해발의 차이가 20~30m인 것과 비슷)
산림청 등산로 산은 코스 파일 높이 자체가 GLO-30이라 A의 비교가 저절로 맞음 → 두 자료가 40m 안으로 같은지도 봄
쓰는 법: python3 -m http.server 8765 & node tools/model3d_audit.js; python3 tools/model3d_glo.py  (rasterio·Pillow 필요)
"""
import collections, concurrent.futures as cf, glob, json, math, os, urllib.request
import numpy as np, rasterio
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.environ.get('COP_CACHE', '/tmp/cop30'); os.makedirs(CACHE, exist_ok=True)
LONG, SHORT, NL, NS, EXAG = 100, 70, 140, 98, 1.5   # lib/model3d.js 와 같은 값


def get(url, p):
    if not os.path.exists(p):
        b = urllib.request.urlopen(url, timeout=120).read()
        with open(p, 'wb') as f: f.write(b)
    return p


GT, AT = {}, {}
def glo_tile(la, lo):
    if (la, lo) not in GT:
        n = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'
        with rasterio.open(get(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', f'{CACHE}/{n}.tif')) as d: GT[la, lo] = (d.read(1), d.transform)
    return GT[la, lo]


def bil(h, x, y):
    i, j = math.floor(x), math.floor(y); u, v = x - i, y - j
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v


def glo(la, lo):
    a, t = glo_tile(math.floor(la), math.floor(lo)); H, W = a.shape
    x = min(max((lo - t.c) / t.a - .5, 0), W - 1.001); y = min(max((la - t.f) / t.e - .5, 0), H - 1.001)
    return bil(lambda i, j: float(a[j, i]), x, y)


def merc(la, lo, z=13):
    n = 2 ** z * 256; r = math.radians(la)
    return (lo + 180) / 360 * n - .5, (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n - .5


def aws_tile(k):
    if k not in AT:
        a = np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/{k[0]}/{k[1]}.png', f'{CACHE}/t{k[0]}_{k[1]}.png')).convert('RGB')).astype(float)
        AT[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return AT[k]


def aws(la, lo):
    x, y = merc(la, lo)
    return bil(lambda i, j: aws_tile((i >> 8, j >> 8))[j & 255, i & 255], x, y)


def dist(a, b): return math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0])))


def dense(P):
    s = [P[0]]
    for a, b in zip(P, P[1:]):
        n = max(1, round(dist(a, b) / 10)); s += [[a[j] + (b[j] - a[j]) * k / n for j in range(3)] for k in range(1, n + 1)]
    return s


def frame(P):   # lib/model3d.js frame() 그대로
    la = [p[0] for p in P]; lo = [p[1] for p in P]; cy = (min(la) + max(la)) / 2; cx = (min(lo) + max(lo)) / 2
    ky = 110574; kx = 111320 * math.cos(cy * math.pi / 180); sx = (max(lo) - min(lo)) * kx * 1.3; sy = (max(la) - min(la)) * ky * 1.3; wide = sx >= sy
    m = max(sx if wide else sy, (sy if wide else sx) * LONG / SHORT, 1500) / LONG
    return cy, cx, kx, ky, m, (LONG if wide else SHORT), (SHORT if wide else LONG), (NL if wide else NS), (NS if wide else NL)


def main():
    first = json.load(open(f'{ROOT}/data/model3d_audit.json')); out = []
    for f in glob.glob(f'{ROOT}/data/m3/*.json'): os.remove(f)
    os.makedirs(f'{ROOT}/data/m3', exist_ok=True)
    todo = [r for r in first if r['why'] and not r['lab']]
    paths = {r['id']: json.load(open(f"{ROOT}/{r['geo']}"))['p'] for r in todo}; S = {i: dense(p) for i, p in paths.items()}
    need = {(int(x) >> 8, int(y) >> 8) for s in S.values() for q in s for x, y in [merc(q[0], q[1])]}
    list(cf.ThreadPoolExecutor(12).map(aws_tile, need))
    for r in todo:
        i, P, s = r['id'], paths[r['id']], S[r['id']]; cy, cx, kx, ky, m, W, H, nx, ny = frame(P)
        g = np.array([[glo(cy + (-H / 2 + H * j / ny) * m / ky, cx + (-W / 2 + W * k / nx) * m / kx) for k in range(nx + 1)] for j in range(ny + 1)])
        e = np.array([glo(q[0], q[1]) for q in s]); t = np.array([aws(q[0], q[1]) for q in s]); d = e - np.array([q[2] for q in s]); end = s[-1]
        bump = max(abs(e[k] - (e[k - 6] + e[k + 6]) / 2) for k in range(6, len(e) - 6)) / m * EXAG
        def mod(la, lo):   # 앱이 실제로 그리는 모형 칸에서 읽은 높이 — 원본 자료보다 봉우리가 더 깎이므로 이것도 기준 안이어야 함
            return bil(lambda a, b: g[b, a], min(max(((lo - cx) * kx / m + W / 2) / W * nx, 0), nx - 1e-4), min(max(((la - cy) * ky / m + H / 2) / H * ny, 0), ny - 1e-4))
        near = [(end[0] + a * 25 / 110574, end[1] + c * 25 / 90000) for a in range(-4, 5) for c in range(-4, 5)]
        top = max((max(h(*q) for q in near) - r['summit'] for h in (glo, mod)), key=abs)
        dm = np.array([mod(q[0], q[1]) for q in s]) - np.array([q[2] for q in s])
        o = dict(id=i, name=r['name'], dz=max(abs(d).max(), abs(dm).max()), bias=np.median(d), shape=max(abs(d - np.median(d)).max(), abs(dm - np.median(dm)).max()), two=abs(e - t).max(), top=top, bumpMm=bump, h=(g.max() - g.min()) / m * EXAG)
        o = {k: (v if isinstance(v, str) else round(float(v), 2)) for k, v in o.items()}
        why = []
        if abs(top) > 40: why.append(f'정상 차 {top:.0f}m')
        if bump > 1: why.append(f'솟음·꺼짐 {bump:.2f}mm')
        if o['h'] < 6: why.append('납작')
        if g.min() < -30: why.append('자료 이상')
        if o['two'] > 40: why.append(f"두 높이 자료 차 {o['two']:.0f}m")
        if o['shape'] > 40: why.append(f"코스 높이 모양 차 {o['shape']:.0f}m")
        o['ok'] = '' if why else ('A' if o['dz'] <= 40 else 'B'); o['why'] = why; out.append(o)
        if o['ok']:   # 0.1m 단위, 줄마다 앞 칸과의 차이
            q = np.rint(g * 10).astype(int); dl = np.diff(q, axis=1, prepend=0)
            json.dump(dict(src='Copernicus GLO-30', nx=nx, ny=ny, c=[round(cy, 6), round(cx, 6), round(m, 4)], d=[row.tolist() for row in dl]), open(f'{ROOT}/data/m3/{i}.json', 'w'), separators=(',', ':'))
    with open(f'{ROOT}/data/model3d_glo.json', 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(o, ensure_ascii=False) for o in out) + '\n]\n')
    print(collections.Counter(o['ok'] or '불합격' for o in out))
    print('MODEL_GLO', json.dumps([o['id'] for o in out if o['ok']]))


if __name__ == '__main__': main()
