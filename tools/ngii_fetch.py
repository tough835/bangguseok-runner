#!/usr/bin/env python3
"""11/30 보스가 국토정보맵에서 받은 수치지도(연속수치지형도 등, 수백 MB)를 구글 드라이브 링크에서 받아
대봉산·감투산 둘레만 등고선·표고점·산 정상을 잘라 data/dem_src/<이름>/ 에 작은 SHP로 둠 (작업 서버 전용).
드라이브 파일 id는 실행 때 입력으로만 받음(저장소에 안 남김). 그다음 tools/dem_tiles.py build --src data/dem_src/<이름>
"""
import glob, json, os, re, subprocess, sys, zipfile, urllib.request
import shapefile
from pyproj import Transformer, CRS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FID = os.environ.get('FILE_ID', '').strip()
NAME = os.environ.get('NAME', 'daebong_ngii')
BBOX = [float(v) for v in os.environ.get('BBOX', '35.578,127.648,35.618,127.712').split(',')]   # 위도1,경도1,위도2,경도2
KEEP = ('F0010000', 'F0020000', 'H0059153')   # 등고선·표고점·산 정상
OUT = os.path.join(ROOT, 'data', 'dem_src', NAME); os.makedirs(OUT, exist_ok=True)
rep = {'name': NAME, 'bbox': BBOX}

z = '/tmp/src.zip'
url = f'https://drive.usercontent.google.com/download?id={FID}&export=download&confirm=t'
subprocess.run(['curl', '-sSL', '-o', z, url], check=True)
rep['zip_mb'] = round(os.path.getsize(z) / 1e6, 1)
d = '/tmp/src'; os.makedirs(d, exist_ok=True)
with zipfile.ZipFile(z) as zf:
    names = []
    for i in zf.infolist():
        try: i.filename = i.filename.encode('cp437').decode('cp949')
        except Exception: pass
        names.append(i.filename); zf.extract(i, d)
rep['files'] = len(names)
for inner in glob.glob(d + '/**/*.zip', recursive=True):   # 압축 안 압축
    with zipfile.ZipFile(inner) as zf: zf.extractall(os.path.splitext(inner)[0])
shps = glob.glob(d + '/**/*.shp', recursive=True)
rep['layers'] = sorted({re.sub(r'.*?(N\dL?[ALP]?_?[A-Z]\d{7}).*', r'\1', os.path.basename(s)) for s in shps})[:80]
la1, lo1, la2, lo2 = BBOX
rep['out'] = []
for s in shps:
    bn = os.path.basename(s).upper()
    if not any(k in bn for k in KEEP): continue
    prj = os.path.splitext(s)[0] + '.prj'
    crs = CRS.from_wkt(open(prj, errors='ignore').read()) if os.path.exists(prj) else CRS.from_epsg(5186)
    tf = Transformer.from_crs(4326, crs, always_xy=True)
    xs, ys = zip(*[tf.transform(lo, la) for la in (la1, la2) for lo in (lo1, lo2)])
    bx = (min(xs), min(ys), max(xs), max(ys))
    enc = 'cp949'
    cpg = os.path.splitext(s)[0] + '.cpg'
    if os.path.exists(cpg): enc = open(cpg).read().strip() or enc
    r = shapefile.Reader(s, encoding=enc)
    w = shapefile.Writer(os.path.join(OUT, os.path.splitext(os.path.basename(s))[0] + '_' + str(len(rep['out']))), shapeType=r.shapeType, encoding='cp949')
    w.fields = r.fields[1:]
    n = 0
    for sr in r.iterShapeRecords():
        b = sr.shape.bbox if hasattr(sr.shape, 'bbox') and len(sr.shape.points) > 1 else (sr.shape.points[0] * 2 if sr.shape.points else None)
        if not b: continue
        if b[2] < bx[0] or b[0] > bx[2] or b[3] < bx[1] or b[1] > bx[3]: continue
        w.shape(sr.shape); w.record(*sr.record); n += 1
    w.close()
    if os.path.exists(prj):
        open(os.path.join(OUT, os.path.splitext(os.path.basename(s))[0] + '_' + str(len(rep['out'])) + '.prj'), 'w').write(open(prj, errors='ignore').read())
    rep['out'].append(dict(file=os.path.basename(s), kept=n))
    print(rep['out'][-1], flush=True)
json.dump(rep, open(os.path.join(OUT, 'report.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(rep, ensure_ascii=False)[:2000])
