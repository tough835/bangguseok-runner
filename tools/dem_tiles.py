#!/usr/bin/env python3
"""11/30 보스 "산·빌딩 3D를 국토 공공자료로" — 정밀 높이 지도(국토지리정보원) → 앱 3D용 높이 조각.

앱 3D는 지금 AWS terrarium 높이 조각(실제 해상도 30~90m)을 쓴다. 이 도구는 국토지리정보원
  ① 공개DEM(수치표고모델, IMG/GeoTIFF 등 래스터) 또는
  ② 수치지도 1:5,000 등고선·표고점(SHP)
을 받아, 앱이 그대로 읽는 'terrarium 형식 PNG 조각'으로 만든다 (data/dem/<이름>/{z}/{x}/{y}.png + meta.json).
앱(index.html DEM_LOCAL)은 실험실에서만, 이 범위 안 조각은 우리 것을, 밖은 기존 terrarium을 쓴다.

쓰는 법
  pip install rasterio pyproj scipy pyshp pillow numpy
  python3 tools/dem_tiles.py build --name sangnim --bbox 35.505,127.700,35.540,127.745 --src 받은파일들...
      (zip도 그대로 넣어도 됨. 래스터·SHP 섞어도 됨. 래스터가 있으면 래스터 우선, 빈 곳은 등고선으로 채움)
      좌표계 파일(.prj)이 없는 SHP는 --epsg 5186(중부원점, 함양 포함)으로 간주
  python3 tools/dem_tiles.py compare --name sangnim --route data/route/sangnim-gps2.json --out 비교폴더
      → 지금 30m 지도 vs 새 지도: 같은 범위 음영 그림 2장 + 높이 그래프 + 3D 점검 기준(솟음·꺼짐·경사) 비교
"""
import argparse, io, json, math, os, re, sys, zipfile, tempfile, glob
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = 6378137.0
ELEV_KEYS = ('CONT', 'HEIGHT', 'ELEV', 'Z', 'NUMERIC', '등고수치', '수치', '표고', '높이', 'CONT_VAL', 'ALT', 'HGT')


# ---------- 좌표 ----------
def merc(lat, lon):
    x = math.radians(lon) * R
    y = math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R
    return x, y


def tile_bounds(z, x, y):   # 조각의 웹메르카토르 범위
    n = 2 ** z; w = 2 * math.pi * R / n; o = math.pi * R
    return x * w - o, o - (y + 1) * w, (x + 1) * w - o, o - y * w


def tiles_in(bbox, z):
    la1, lo1, la2, lo2 = bbox
    n = 2 ** z
    def t(lat, lon):
        fx = (lon + 180) / 360 * n
        s = math.sin(math.radians(lat))
        fy = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
        return int(fx), int(fy)
    x1, y1 = t(max(la1, la2), min(lo1, lo2)); x2, y2 = t(min(la1, la2), max(lo1, lo2))
    return [(x, y) for x in range(x1, x2 + 1) for y in range(y1, y2 + 1)]


# ---------- terrarium 인코딩 ----------
def enc(h):
    v = np.clip(np.nan_to_num(h, nan=0.0) + 32768.0, 0, 65535.99)
    r = np.floor(v / 256); g = np.floor(v - r * 256); b = np.floor((v - np.floor(v)) * 256)
    return np.dstack([r, g, b]).astype(np.uint8)


def dec(a):
    a = a.astype(np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


# ---------- 자료 읽기 ----------
def expand(srcs, tmp):
    out = []
    for s in srcs:
        if os.path.isdir(s):
            out += expand(sorted(glob.glob(os.path.join(s, '**', '*'), recursive=True)), tmp)
        elif s.lower().endswith('.zip') or zipfile.is_zipfile(s):
            d = tempfile.mkdtemp(dir=tmp)
            with zipfile.ZipFile(s) as z:
                for i in z.infolist():   # 한글 이름이 cp437로 깨진 zip 바로잡기
                    try: i.filename = i.filename.encode('cp437').decode('cp949')
                    except Exception: pass
                    z.extract(i, d)
            out += expand([d], tmp)
        else:
            out.append(s)
    return out


RASTER_EXT = ('.img', '.tif', '.tiff', '.asc', '.dem', '.bil', '.hgt', '.vrt', '.xyz')


def grid_for(bbox, z):
    """bbox를 덮는 z단계 조각 전체의 메르카토르 격자 (조각 경계에 딱 맞춤)"""
    ts = tiles_in(bbox, z)
    xs = [t[0] for t in ts]; ys = [t[1] for t in ts]
    x0, y0 = min(xs), min(ys); nx, ny = max(xs) - x0 + 1, max(ys) - y0 + 1
    l, _, _, t = tile_bounds(z, x0, y0); _, b, r, _ = tile_bounds(z, x0 + nx - 1, y0 + ny - 1)
    return dict(z=z, x0=x0, y0=y0, nx=nx, ny=ny, W=nx * 256, H=ny * 256, l=l, b=b, r=r, t=t)


def read_rasters(files, G):
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_bounds
    out = np.full((G['H'], G['W']), np.nan)
    tr = from_bounds(G['l'], G['b'], G['r'], G['t'], G['W'], G['H'])
    used = []
    for f in files:
        try:
            with rasterio.open(f) as ds:
                crs = ds.crs or 'EPSG:5186'
                dst = np.full((G['H'], G['W']), np.nan, dtype=np.float64)
                reproject(rasterio.band(ds, 1), dst, src_crs=crs, src_nodata=ds.nodata, dst_transform=tr,
                          dst_crs='EPSG:3857', dst_nodata=np.nan, resampling=Resampling.bilinear)
                dst[(dst < -500) | (dst > 9000)] = np.nan
                m = np.isnan(out) & ~np.isnan(dst)
                if m.any():
                    out[m] = dst[m]
                    used.append(dict(file=os.path.basename(f), crs=str(crs), res=[abs(ds.res[0]), abs(ds.res[1])]))
        except Exception as e:
            print('  래스터 못 읽음:', os.path.basename(f), e)
    return out, used


def shp_crs(path, epsg):
    from pyproj import CRS
    prj = os.path.splitext(path)[0] + '.prj'
    if os.path.exists(prj):
        try: return CRS.from_wkt(open(prj, encoding='utf-8', errors='ignore').read())
        except Exception: pass
    return CRS.from_epsg(epsg)


def read_vectors(files, G, epsg):
    """등고선(선)·표고점(점)의 꼭짓점 높이를 모아 격자로 보간"""
    import shapefile
    from pyproj import Transformer
    from scipy.interpolate import griddata
    P, V, used = [], [], []
    for f in files:
        if not f.lower().endswith('.shp'):
            continue
        bn = os.path.basename(f).upper()
        if re.match(r'N3[ALP]_', bn) and not any(k in bn for k in ('F0010000', 'F0020000', 'H0059153')):
            continue   # 수치지도 V2.0: 등고선(F0010000)·표고점(F0020000)·산 정상(H0059153)만. 담장·옹벽의 '높이'(구조물 높이)는 땅 높이가 아님
        try:
            sf = None
            for encd in ('cp949', 'utf-8'):
                try: sf = shapefile.Reader(f, encoding=encd); sf.fields; break
                except Exception: sf = None
            if sf is None: continue
            names = [fl[0] for fl in sf.fields[1:]]
            key = next((n for n in names if n.upper() in ELEV_KEYS or n in ELEV_KEYS), None) or next((n for n in names if any(k in n.upper() for k in ('등고', '표고', 'CONT', 'ELEV', 'HEIGHT'))), None)
            if key is None:
                continue
            tf = Transformer.from_crs(shp_crs(f, epsg), 'EPSG:3857', always_xy=True)
            n0 = len(P)
            for sr in sf.iterShapeRecords():
                try: h = float(sr.record[key])
                except Exception: continue
                if not (-100 < h < 3000) or h == 0: continue
                pts = sr.shape.points
                if not pts: continue
                xs, ys = tf.transform([p[0] for p in pts], [p[1] for p in pts])
                for x, y in zip(xs, ys):
                    if G['l'] - 300 < x < G['r'] + 300 and G['b'] - 300 < y < G['t'] + 300:
                        P.append((x, y)); V.append(h)
            if len(P) > n0:
                used.append(dict(file=os.path.basename(f), field=key, points=len(P) - n0))
        except Exception as e:
            print('  SHP 못 읽음:', os.path.basename(f), e)
    if len(P) < 10:
        return None, used
    P = np.array(P); V = np.array(V)
    gx = np.linspace(G['l'], G['r'], G['W'], endpoint=False) + (G['r'] - G['l']) / G['W'] / 2
    gy = np.linspace(G['t'], G['b'], G['H'], endpoint=False) - (G['t'] - G['b']) / G['H'] / 2
    X, Y = np.meshgrid(gx, gy)
    out = griddata(P, V, (X, Y), method='linear')
    # 등고선 범위(도엽) 밖은 비워 둠 → build 에서 기존 지도로 메움 (가장 가까운 값으로 늘이면 도엽 밖이 평평한 벽이 됨)
    return out, used


def terrarium_grid(G):
    """비교·빈 곳 메우기용: 앱이 지금 쓰는 terrarium 높이를 같은 격자로"""
    import urllib.request
    z = min(G['z'], 14); cache = os.environ.get('DEM_CACHE', '/tmp/dem_cache'); os.makedirs(cache, exist_ok=True)
    k = 2 ** (G['z'] - z)
    xa, ya = G['x0'] // k, G['y0'] // k; xb, yb = (G['x0'] + G['nx'] - 1) // k, (G['y0'] + G['ny'] - 1) // k
    big = np.zeros(((yb - ya + 1) * 256, (xb - xa + 1) * 256))
    for x in range(xa, xb + 1):
        for y in range(ya, yb + 1):
            p = os.path.join(cache, f'{z}_{x}_{y}.png')
            if not os.path.exists(p):
                b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=30).read()
                open(p, 'wb').write(b)
            big[(y - ya) * 256:(y - ya + 1) * 256, (x - xa) * 256:(x - xa + 1) * 256] = dec(np.array(Image.open(p).convert('RGB')))
    if k > 1:   # 앱처럼 이중선형으로 확대
        im = Image.fromarray(big.astype(np.float32), mode='F').resize((big.shape[1] * k, big.shape[0] * k), Image.BILINEAR)
        big = np.array(im, dtype=np.float64)
    ox, oy = (G['x0'] - xa * k) * 256, (G['y0'] - ya * k) * 256
    return big[oy:oy + G['H'], ox:ox + G['W']]


# ---------- 만들기 ----------
def build(a):
    bbox = [float(v) for v in a.bbox.split(',')]
    tmp = tempfile.mkdtemp()
    files = expand(a.src, tmp)
    G = grid_for(bbox, a.zmax)
    print(f'격자 z{a.zmax}: {G["W"]}x{G["H"]} 칸 (한 칸 약 {(G["r"] - G["l"]) / G["W"] * math.cos(math.radians(bbox[0])):.1f}m)')
    ras = [f for f in files if f.lower().endswith(RASTER_EXT)]
    h, used_r = read_rasters(ras, G) if ras else (np.full((G['H'], G['W']), np.nan), [])
    used_v = []
    if np.isnan(h).any():
        hv, used_v = read_vectors(files, G, a.epsg)
        if hv is not None:
            m = np.isnan(h); h[m] = hv[m]
    if not used_r and not used_v:
        sys.exit('높이 자료를 못 찾음 (래스터 IMG/TIF 또는 높이 칸이 있는 SHP 필요)')
    fill = np.isnan(h)
    if fill.any():   # 자료 밖 테두리는 기존 지도로
        h[fill] = terrarium_grid(G)[fill]
    out = os.path.join(ROOT, 'data', 'dem', a.name); os.makedirs(out, exist_ok=True)
    n = 0; rng = {}
    for z in range(a.zmax, a.zmin - 1, -1):
        k = 2 ** (a.zmax - z)
        if k > 1:
            Hh = Image.fromarray(h.astype(np.float32), mode='F')
            hz = np.array(Hh.resize((G['W'] // k, G['H'] // k), Image.BOX), dtype=np.float64)
        else:
            hz = h
        for (tx, ty) in tiles_in(bbox, z):
            ox, oy = (tx * k - G['x0']) * 256 // k, (ty * k - G['y0']) * 256 // k
            sub = hz[oy:oy + 256, ox:ox + 256]
            if sub.shape != (256, 256): continue
            d = os.path.join(out, str(z), str(tx)); os.makedirs(d, exist_ok=True)
            Image.fromarray(enc(sub)).save(os.path.join(d, f'{ty}.png'), optimize=True); n += 1
            r0 = rng.get(z, [tx, ty, tx, ty]); rng[z] = [min(r0[0], tx), min(r0[1], ty), max(r0[2], tx), max(r0[3], ty)]
    zs = sorted(rng)   # 조각이 다 찬 단계만 (앱은 이 범위 안 조각만 우리 것으로)
    meta = dict(name=a.name, bbox=bbox, zmin=zs[0], zmax=zs[-1], t={str(z): rng[z] for z in zs}, tiles=n, raster=used_r, vector=used_v,
                filled_pct=round(float(fill.mean()) * 100, 1), src=a.label or '국토지리정보원')
    json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), ensure_ascii=False, indent=1)
    sz = sum(os.path.getsize(p) for p in glob.glob(os.path.join(out, '**', '*.png'), recursive=True))
    print(f'조각 {n}장, {sz / 1e6:.1f}MB → {out}  (자료 밖 기존 지도로 메운 곳 {meta["filled_pct"]}%)')
    print(json.dumps(meta, ensure_ascii=False)[:600])


# ---------- 비교 ----------
def sample(h, G, lat, lon):
    x, y = merc(lat, lon)
    fx = (x - G['l']) / (G['r'] - G['l']) * G['W'] - 0.5; fy = (G['t'] - y) / (G['t'] - G['b']) * G['H'] - 0.5
    x0, y0 = int(math.floor(fx)), int(math.floor(fy)); tx, ty = fx - x0, fy - y0
    if not (0 <= x0 < G['W'] - 1 and 0 <= y0 < G['H'] - 1): return float('nan')
    return (h[y0, x0] * (1 - tx) * (1 - ty) + h[y0, x0 + 1] * tx * (1 - ty) + h[y0 + 1, x0] * (1 - tx) * ty + h[y0 + 1, x0 + 1] * tx * ty)


def load_local(name):
    d = os.path.join(ROOT, 'data', 'dem', name); meta = json.load(open(os.path.join(d, 'meta.json')))
    G = grid_for(meta['bbox'], meta['zmax']); h = np.full((G['H'], G['W']), np.nan)
    for (tx, ty) in tiles_in(meta['bbox'], meta['zmax']):
        p = os.path.join(d, str(meta['zmax']), str(tx), f'{ty}.png')
        if os.path.exists(p):
            ox, oy = (tx - G['x0']) * 256, (ty - G['y0']) * 256
            h[oy:oy + 256, ox:ox + 256] = dec(np.array(Image.open(p).convert('RGB')))
    return meta, G, h


def metrics(e, d, mtn=False):   # route_3d_audit.audit 와 같은 기준 (앞뒤 60m 평균 대비 솟음·꺼짐, 50m 경사)
    k = 6; bump = 0; bat = 0; grade = 0
    for i in range(k, len(e) - k):
        v = abs(e[i] - (e[i - k] + e[i + k]) / 2)
        if v > bump: bump, bat = v, d[i]
    for i in range(5, len(e)):
        dd = d[i] - d[i - 5]
        if dd > 30: grade = max(grade, abs(e[i] - e[i - 5]) / dd)
    gain = sum(max(0, e[i + 1] - e[i]) for i in range(len(e) - 1))
    lim = 15 if mtn else 6
    return dict(bump=round(bump, 1), bumpAt=round(bat), grade=round(grade * 100, 1), gain=round(gain), lo=round(min(e), 1), hi=round(max(e), 1),
                ok=bool(bump <= lim and (mtn or grade <= 0.20)))


def hillshade(h, cell):
    gy, gx = np.gradient(h, cell)
    slope = np.arctan(np.hypot(gx, gy) * 1.5); asp = np.arctan2(-gx, gy)
    az, alt = math.radians(315), math.radians(45)
    s = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - asp)
    return np.clip(s, 0, 1)


def compare(a):
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    from matplotlib import font_manager
    for fp in glob.glob('/usr/share/fonts/**/*', recursive=True):
        if any(k in fp for k in ('NanumGothic', 'Noto Sans CJK', 'NotoSansCJK', 'NotoSansKR', 'wqy-zenhei')):
            try: font_manager.fontManager.addfont(fp); plt.rcParams['font.family'] = font_manager.FontProperties(fname=fp).get_name(); break
            except Exception: pass
    meta, G, hn = load_local(a.name)
    ho = terrarium_grid(G)
    rt = json.load(open(os.path.join(ROOT, a.route)))
    from route_3d_audit import densify
    pts = densify([tuple(p) for p in rt['p']], 10.0)
    d = [q[3] for q in pts]
    eo = [sample(ho, G, q[0], q[1]) for q in pts]; en = [sample(hn, G, q[0], q[1]) for q in pts]
    mtn = a.mtn or '/mtn/' in a.route
    mo, mn = metrics(eo, d, mtn), metrics(en, d, mtn)
    if mtn:   # 산: 노선 파일 높이 ↔ 지도 높이 차이 (3D 점검 기준 40m)
        for m_, e_ in ((mo, eo), (mn, en)):
            dz = [abs(q[2] - v) for q, v in zip(pts, e_) if q[2] is not None and v == v]
            m_['dz'] = round(max(dz), 1) if dz else None
            if m_['dz'] is not None and m_['dz'] > 40: m_['ok'] = False
    os.makedirs(a.out, exist_ok=True)
    cell = (G['r'] - G['l']) / G['W'] * math.cos(math.radians(meta['bbox'][0]))
    # 코스 둘레로 자르기
    xs, ys = zip(*[merc(q[0], q[1]) for q in pts])
    pad = 250
    cx0 = max(0, int((min(xs) - pad - G['l']) / (G['r'] - G['l']) * G['W'])); cx1 = min(G['W'], int((max(xs) + pad - G['l']) / (G['r'] - G['l']) * G['W']))
    cy0 = max(0, int((G['t'] - max(ys) - pad) / (G['t'] - G['b']) * G['H'])); cy1 = min(G['H'], int((G['t'] - min(ys) + pad) / (G['t'] - G['b']) * G['H']))
    px = [((x - G['l']) / (G['r'] - G['l']) * G['W'] - cx0) for x in xs]; py = [((G['t'] - y) / (G['t'] - G['b']) * G['H'] - cy0) for y in ys]
    fig = plt.figure(figsize=(10, 9), dpi=130)
    for i, (h, ttl) in enumerate([(ho, '지금 (AWS 30~90m)'), (hn, f'새 지도 ({meta.get("src", "국토지리정보원")})')]):
        ax = fig.add_subplot(2, 2, i + 1)
        sub = h[cy0:cy1, cx0:cx1]
        ax.imshow(hillshade(sub, cell), cmap='gray', vmin=0, vmax=1)
        ax.imshow(sub, cmap='terrain', alpha=0.35)
        ax.plot(px, py, color='#ff3b30', lw=2)
        ax.set_title(ttl, fontsize=12); ax.axis('off')
    ax = fig.add_subplot(2, 1, 2)
    ax.plot([v / 1000 for v in d], eo, color='#8e8e93', lw=1.6, label=f'지금: 솟음·꺼짐 {mo["bump"]}m, 최대 경사 {mo["grade"]}%, 오른 높이 {mo["gain"]}m' + (f', 기록 높이와 차이 {mo["dz"]}m' if mo.get('dz') is not None else ''))
    ax.plot([v / 1000 for v in d], en, color='#ff3b30', lw=1.8, label=f'새 지도: 솟음·꺼짐 {mn["bump"]}m, 최대 경사 {mn["grade"]}%, 오른 높이 {mn["gain"]}m' + (f', 기록 높이와 차이 {mn["dz"]}m' if mn.get('dz') is not None else ''))
    ax.set_xlabel('거리 (km)'); ax.set_ylabel('높이 (m)'); ax.legend(fontsize=9); ax.grid(alpha=0.3)
    ax.set_title(f'코스 높이 그래프: {os.path.basename(a.route)}', fontsize=11)
    fig.tight_layout(); p = os.path.join(a.out, f'{a.name}_비교.png'); fig.savefig(p); print('그림 →', p)
    res = dict(route=a.route, old=mo, new=mn, cell_m=round(cell, 1), meta=meta)
    json.dump(res, open(os.path.join(a.out, f'{a.name}_비교.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(dict(old=mo, new=mn), ensure_ascii=False))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='cmd', required=True)
    b = sp.add_parser('build'); b.add_argument('--name', required=True); b.add_argument('--bbox', required=True)
    b.add_argument('--src', nargs='+', required=True); b.add_argument('--zmin', type=int, default=12); b.add_argument('--zmax', type=int, default=15)
    b.add_argument('--epsg', type=int, default=5186); b.add_argument('--label', default='')
    c = sp.add_parser('compare'); c.add_argument('--name', required=True); c.add_argument('--route', required=True); c.add_argument('--out', default='/tmp/dem_compare'); c.add_argument('--mtn', action='store_true')
    a = ap.parse_args()
    build(a) if a.cmd == 'build' else compare(a)
