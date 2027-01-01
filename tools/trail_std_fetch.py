"""11/30 보스 승인: 산림청 등산로 전체 파일(전국등산로표준데이터 15029184 = 산림청 PBD0000041 'mountain.zip')
→ 우리 앱 산 근처 + 함양 산의 등산로만 뽑아 data/trail_std/ 에 남김. GitHub Actions에서 실행(작업 서버는 산림청 접속이 막힘).
 · 받기: 산림청 '데이터받기' 창과 같은 절차(약관 동의 · 활용목적 '앱개발') → /kfsweb/opda/dataMng/insertDownHistory.do
 · 파일 구조(산림청 안내): 산명_산코드.zip 안에 PMNTN_산명_산코드.shp(등산로 선) · PMNTN_SPOT_…(지점) · 최종수정 2016-12-31
 · 좌표계: GRS80 TM 중부(20,60) = EPSG:5186 (prj 있으면 prj 우선) → 경위도
남김: data/trail_std/index.json (전국 산 목록: 코드·이름·중심·구간 수·길이)
      data/trail_std/mtn/<산코드>.json (앱 산 3km 안 + 함양 상자 안 산: 구간 선·지점)"""
import io, json, os, re, sys, zipfile, glob, math, http.cookiejar, urllib.request, urllib.parse

OUT = 'data/trail_std'; os.makedirs(OUT + '/mtn', exist_ok=True)
HY = (35.35, 127.45, 35.80, 127.95)
BASE = 'https://www.forest.go.kr'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
log = {}
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def req(u, data=None, ref=None, timeout=120):
    h = {'User-Agent': UA}
    if ref: h['Referer'] = ref
    return op.open(urllib.request.Request(u, data=data, headers=h), timeout=timeout)

DT = os.environ.get('TRAIL_DT', '/mount/mountain.zip')   # 산 하나만: /mount/<산코드>.zip
GDRIVE = os.environ.get('GDRIVE_ID', '')   # 보스 드라이브 공유 파일(링크 공개) id
ZIP = '/tmp/mountain.zip'
if GDRIVE and not os.path.exists(ZIP):
    try:
        u = 'https://drive.usercontent.google.com/download?id=%s&export=download&confirm=t' % GDRIVE
        r0 = req(u, timeout=1800)
        with open(ZIP, 'wb') as f:
            while True:
                b = r0.read(1 << 20)
                if not b: break
                f.write(b)
        log['gdrive'] = os.path.getsize(ZIP)
        if open(ZIP, 'rb').read(2) != b'PK': log['gdrive_head'] = open(ZIP, 'rb').read(300).decode('utf-8', 'ignore'); os.remove(ZIP)
    except Exception as ex: log['gdrive_err'] = str(ex)[:200]
if not os.path.exists(ZIP):
    LIST = BASE + '/kfsweb/kfi/kfs/trail/trailInformation.do?pblicDataId=PBD0000041&tabs=3&mn=NKFS_06_08_02'
    req(LIST).read()
    back = '/kfsweb/kfi/kfs/trail/trailInformation.do?mn=NKFS_06_08_02&subTitle='
    pop = BASE + '/kfsweb/opda/dataMng/fileDownloadPopup.do?pblicDataId=PBD0000041&tabs=3&searchSrvc=&subTitle=&fileNum=' + DT + '&url=' + urllib.parse.quote(back)
    html = req(pop, ref=LIST).read().decode('utf-8', 'ignore')
    act = re.search(r'<form name="frm" action ="([^"]+)"', html).group(1)
    body = urllib.parse.urlencode({'useAgree01': 'Y', 'dataType': DT, 'url': back, 'pblicDataId': 'PBD0000041', 'tabs': '3',
                                   'searchSrvc': '', 'searchWrd': '', 'searchCnd': '', 'dnldPrps': '1', 'dnldDetlPrps': ''}).encode()
    r = req(BASE + act, body, ref=pop, timeout=900)
    if 'html' in (r.headers.get('Content-Type') or ''):   # 기록 남긴 뒤 창이 다시 열리며 실제 파일 주소로 보냄
        h2 = r.read().decode('utf-8', 'ignore'); fin = r.geturl()
        log['after'] = [h2[max(0, m.start() - 400):m.end() + 400] for m in re.finditer(r'mountain\.zip|location|download|fileDown|submit', h2)][:12]
        cands = re.findall(r'''["']([^"']*(?:fileDown|download|Down)[^"']*)["']''', h2) + re.findall(r'''(?:location\.href|location\.replace\(|window\.open\()\s*=?\s*["']([^"']+)["']''', h2)
        cands = [urllib.parse.urljoin(fin, c) for c in dict.fromkeys(cands)] + [BASE + DT, 'http://www.forest.go.kr/mount/mountain.zip']
        log['cands'] = cands
        for c in cands:
            try:
                r = req(c, ref=BASE + '/kfsweb/kfi/kfs/trail/trailInformation.do?pblicDataId=PBD0000041&tabs=3&mn=NKFS_06_08_02', timeout=900)
                first = r.read(4)
                if first[:2] != b'PK' and 'fileDownload=Y' in c:
                    pg = (first + r.read()).decode('utf-8', 'ignore')
                    log['fd_page'] = [pg[max(0, m.start() - 600):m.end() + 600] for m in re.finditer(r'fileDownload|mountain\.zip|iframe|/mount/', pg)][:10]
                    more = re.findall(r'''(?:src|href|action|location\.href\s*=)\s*=?\s*["']([^"']*(?:mount|[Dd]own)[^"']*)["']''', pg)
                    for mu in dict.fromkeys(more):
                        u2 = urllib.parse.urljoin(c, mu.replace('&amp;', '&'))
                        if u2 not in cands: cands.append(u2)
                log.setdefault('cand_res', []).append({'c': c, 'ct': r.headers.get('Content-Type'), 'disp': r.headers.get('Content-Disposition'), 'len': r.headers.get('Content-Length'), 'head': first.hex(), 'fin': r.geturl()})
                if first[:2] == b'PK':
                    class Pre:   # 앞 4바이트 붙여 읽기
                        def __init__(s, f, r): s.f, s.r = f, r; s.h = r.headers
                        def read(s, n=-1):
                            if s.f: b, s.f = s.f, b''; return b + s.r.read(max(0, n - len(b))) if n > 0 else b + s.r.read()
                            return s.r.read(n)
                        def geturl(s): return s.r.geturl()
                    r = Pre(first, r); break
            except Exception as ex: log.setdefault('cand_err', []).append(c + ' ' + str(ex)[:80])
    log['dl'] = {'url': r.geturl(), 'ct': r.headers.get('Content-Type'), 'disp': r.headers.get('Content-Disposition')} if hasattr(r, 'headers') else {}
    with open(ZIP, 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b)
    log['dl']['size'] = os.path.getsize(ZIP)
    head = open(ZIP, 'rb').read(400)
    print('download', log['dl'], flush=True)
    if head[:2] != b'PK':
        log['dl']['head'] = head.decode('utf-8', 'ignore')
        json.dump(log, open(OUT + '/probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); sys.exit(0)

import shapefile
from pyproj import CRS, Transformer
T5186 = Transformer.from_crs(5186, 4326, always_xy=True)

# 앱 산 위치(노선 파일 점) → 3km 상자
boxes = []
for f in glob.glob('data/mtn/*.json'):
    try:
        p = json.load(open(f, encoding='utf-8'))['p']
        la = [q[0] for q in p]; lo = [q[1] for q in p]; boxes.append((min(la) - .03, min(lo) - .035, max(la) + .03, max(lo) + .035))
    except Exception: pass
boxes.append(HY)
KEEP = [x for x in os.environ.get('KEEP_PREFIX', '').split(',') if x]   # 시도 코드(48=경남 등) → 그 시도 산은 모두 저장
def near(la, lo): return any(b[0] <= la <= b[2] and b[1] <= lo <= b[3] for b in boxes)

def shp_read(z, sp):
    names = z.namelist(); stem = sp[:-4]
    rd = lambda ext: next((z.read(n) for n in names if n.lower() == (stem + ext).lower()), None)
    prj, dbf, shx = rd('.prj'), rd('.dbf'), rd('.shx')
    for enc in ('cp949', 'utf-8'):
        try:
            r = shapefile.Reader(shp=io.BytesIO(z.read(sp)), dbf=io.BytesIO(dbf) if dbf else None, shx=io.BytesIO(shx) if shx else None, encoding=enc)
            recs = r.shapeRecords(); break
        except Exception: r = None
    if r is None: return None, None, None
    tr = T5186
    if prj:
        try: tr = Transformer.from_crs(CRS.from_wkt(prj.decode('utf-8', 'ignore')), 4326, always_xy=True)
        except Exception: pass
    return r, recs, tr

def handle(z, label, index, sample):
    shps = [n for n in z.namelist() if n.lower().endswith('.shp')]
    if not shps: return
    m = re.search(r'(\d{6,12})', label); code = m.group(1) if m else label
    name = re.sub(r'[_\d]+$', '', os.path.basename(label).replace('.zip', '')).strip('_')
    out = {'code': code, 'name': name, 'files': [], 'segs': [], 'spots': []}
    for sp in shps:
        r, recs, tr = shp_read(z, sp)
        if r is None: out['files'].append({'f': sp, 'err': 'read'}); continue
        fields = [f[0] for f in r.fields[1:]]
        out['files'].append({'f': os.path.basename(sp), 'type': r.shapeTypeName, 'n': len(recs), 'fields': fields})
        if len(sample) < 3: sample.append({'f': sp, 'fields': fields, 'rec': [str(x) for x in recs[0].record] if recs else None, 'bbox': r.bbox})
        kind = 'spots' if r.shapeType in (1, 11, 21, 8) else 'segs'
        for s in recs:
            att = {k: (v if isinstance(v, (int, float, str)) or v is None else str(v)) for k, v in zip(fields, s.record)}
            pts = [tr.transform(x, y) for x, y in s.shape.points]
            if not pts: continue
            if kind == 'spots':
                out[kind].append({'a': att, 'p': [[round(la, 6), round(lo, 6)] for lo, la in pts]}); continue
            parts = list(s.shape.parts) + [len(pts)]
            for i in range(len(parts) - 1):
                out[kind].append({'a': att, 'p': [[round(la, 6), round(lo, 6)] for lo, la in pts[parts[i]:parts[i + 1]]]})
    allp = [p for s in out['segs'] for p in s['p']] or [p for s in out['spots'] for p in s['p']]
    if not allp: index.append({'code': code, 'name': name, 'empty': True}); return
    cla = sum(p[0] for p in allp) / len(allp); clo = sum(p[1] for p in allp) / len(allp)
    km = 0
    for s in out['segs']:
        for a, b in zip(s['p'], s['p'][1:]):
            km += math.hypot((b[0] - a[0]) * 111.2, (b[1] - a[1]) * 111.2 * math.cos(math.radians(a[0])))
    nm = next((s['a'].get('MNTN_NM') for s in out['segs'] if s['a'].get('MNTN_NM')), None)
    if nm: out['name'] = nm
    row = {'code': code, 'name': out['name'], 'c': [round(cla, 5), round(clo, 5)], 'seg': len(out['segs']), 'spot': len(out['spots']), 'km': round(km, 2)}
    if near(cla, clo) or any(str(code).startswith(k) for k in KEEP):
        json.dump(out, open('%s/mtn/%s.json' % (OUT, code), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); row['kept'] = 1
    index.append(row)

index, sample = [], []
def walk(z, label, depth=0):
    if any(n.lower().endswith('.shp') for n in z.namelist()):
        # 한 zip에 여러 산이 들어 있으면 폴더별로 나눔
        groups = {}
        for n in z.namelist():
            if n.lower().endswith('.shp'):
                m = re.search(r'(\d{6,12})', os.path.basename(n)); groups.setdefault(m.group(1) if m else os.path.dirname(n), []).append(n)
        if len(groups) <= 1: handle(z, label, index, sample)
        else:
            for g, shps in groups.items():
                class Sub:   # 그 산 파일만 보이게
                    def __init__(s, z, keep): s.z = z; s.keep = set(k[:-4].lower() for k in keep)
                    def namelist(s): return [n for n in s.z.namelist() if n[:-4].lower() in s.keep]
                    def read(s, n): return s.z.read(n)
                handle(Sub(z, shps), shps[0], index, sample)
    for n in z.namelist():
        if n.lower().endswith('.zip'):
            try: walk(zipfile.ZipFile(io.BytesIO(z.read(n))), n, depth + 1)
            except Exception as ex: index.append({'zip': n, 'err': str(ex)[:100]})
        if len(index) % 500 == 0 and index: print('..', len(index), flush=True)

top = zipfile.ZipFile(ZIP)
log['top'] = {'n': len(top.namelist()), 'first': top.namelist()[:30]}
walk(top, 'mountain.zip')
log['sample'] = sample; log['count'] = len(index); log['kept'] = sum(1 for r in index if r.get('kept'))
json.dump({'src': '산림청 등산로(전국등산로표준데이터 15029184 · PBD0000041 mountain.zip, 최종수정 2016-12-31) · EPSG:5186→경위도', 'm': index},
          open(OUT + '/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(log, open(OUT + '/probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('mountains', len(index), 'kept', log['kept'])
import trail_std_store; print('새로 묶은 시도', trail_std_store.pack())   # 1/1 mtn/*.json → mtn_<시도>.tar.xz (저장소에는 묶음만 올라감)
