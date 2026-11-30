"""11/30 보스 승인: 산림청 전국등산로표준데이터(data.go.kr 15029184 = 파일 3034022, 산림청 PBD0000041)
→ 함양 근처 등산로 구간만 뽑아 data/trail_std/hamyang.json (GitHub Actions에서 실행, 작업 서버는 접속이 막힘)
1) 공공데이터포털·산림청 화면에서 내려받기 주소를 찾음 → 2) zip(SHP) 받기 → 3) 좌표계 확인·경위도로 바꿈
4) 함양 상자 안 구간만 남김(속성 전부 + 좌표). 기록은 data/trail_std/probe.json"""
import io, json, os, re, sys, zipfile, urllib.request, urllib.parse, html as H

OUT = 'data/trail_std'
BOX = (35.30, 127.40, 35.85, 128.00)   # 함양 + 주변 (남, 서, 북, 동)
UA = {'User-Agent': 'Mozilla/5.0 (bangguseok-runner trail-std)'}
os.makedirs(OUT, exist_ok=True)
log = {'tried': [], 'pages': {}, 'zips': [], 'shp': [], 'api': {}}

def get(u, timeout=120):
    req = urllib.request.Request(u, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read(), r.headers.get('Content-Type', ''), r.geturl()

PAGES = [
    'https://www.data.go.kr/data/15029184/standard.do',
    'https://www.data.go.kr/data/3034022/fileData.do',
    'https://www.forest.go.kr/kfsweb/kfi/kfs/trail/trailInformation.do?pblicDataId=PBD0000041&tabs=3&mn=NKFS_06_08_02',
    'https://forest.go.kr/kfsweb/opda/dataMng/pblicDataPrusContView.do?pblicDataId=PBD0000041&tabs=3&mn=NKFS_06_08_02',
    'https://www.forest.go.kr/kfsweb/kfi/kfs/trail/trailInformation.do?mn=NKFS_01_01',
]
# 산림공간정보 등산로 API(15158970)·백두대간 등산로(15158969) — 화면에서 기능 이름·항목을 찾고, 키(TOUR_KEY)가 있으면 한 번 불러 봄
KEY = urllib.parse.quote(os.environ.get('TOUR_KEY', '').strip(), safe='')
for did in ('15158970', '15158969'):
    try:
        raw, ct, fin = get('https://www.data.go.kr/data/%s/openapi.do' % did, 60); t = raw.decode('utf-8', 'ignore')
        ops = sorted(set(re.findall(r'apis\.data\.go\.kr/1400000/[A-Za-z]+/[A-Za-z0-9_]+', t)))
        sw = re.findall(r'(?s)swaggerJson\s*=\s*`(.*?)`', t) or re.findall(r"(?s)swaggerJson\s*=\s*'(.*?)';", t)
        log['api'][did] = {'title': (re.findall(r'<title>([^<]*)', t) or [''])[0].strip(), 'ops': ops, 'swagger': (sw[0][:20000] if sw else ''),
                           'snips': [t[max(0, m.start() - 200):m.end() + 400] for m in re.finditer(r'(?i)요청변수|출력결과|항목명|operation|상세기능', t)][:15]}
        if KEY:
            for op in ops[:6]:
                try:
                    r2, c2, _ = get('https://' + op + '?serviceKey=' + KEY + '&pageNo=1&numOfRows=3&mntnNm=%EB%8C%80%EB%B4%89%EC%82%B0', 30)
                    log['api'][did].setdefault('call', {})[op] = r2[:3000].decode('utf-8', 'ignore')
                except Exception as ex: log['api'][did].setdefault('call', {})[op] = 'ERR ' + str(ex)[:150]
    except Exception as ex:
        log['api'][did] = {'err': str(ex)[:200]}

def links(base, txt):
    out = []
    for m in re.finditer(r'''(?:href|src|action)\s*=\s*["']([^"'#]+)["']''', txt, re.I):
        out.append(urllib.parse.urljoin(base, H.unescape(m.group(1))))
    for m in re.finditer(r"(FILE_\d{10,})", txt):
        fid = m.group(1)
        for sn in ('1', '0', '2'):
            out.append('https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=%s&fileDetailSn=%s' % (fid, sn))
    # onclick / script 안 다운로드 함수 인자 기록용
    snip = [txt[max(0, m.start() - 150):m.end() + 250] for m in re.finditer(r'(?i)down|\.zip|\.shp|atchFile|fileSn|fileId', txt)][:40]
    return out, snip

cands = []
for p in PAGES:
    try:
        raw, ct, fin = get(p, 60); txt = raw.decode('utf-8', 'ignore')
        ls, snip = links(fin, txt)
        good = [u for u in ls if re.search(r'(?i)down|\.zip|\.shp|file', u) and not re.search(r'(?i)\.(css|js|png|jpg|gif|ico|svg|woff)(\?|$)', u)]
        log['pages'][p] = {'status': 'ok', 'final': fin, 'len': len(raw), 'title': (re.findall(r'<title>([^<]*)', txt) or [''])[0].strip(), 'links': good[:60], 'snips': snip}
        cands += good
    except Exception as ex:
        log['pages'][p] = {'status': 'fail', 'err': str(ex)[:200]}

def zips_from(raw, name):
    """zip 안 zip까지 풀어서 (이름, ZipFile) 목록"""
    out = []
    try: z = zipfile.ZipFile(io.BytesIO(raw))
    except Exception: return out
    out.append((name, z))
    for n in z.namelist():
        if n.lower().endswith('.zip'): out += zips_from(z.read(n), name + '/' + n)
    return out

found = []
for u in dict.fromkeys(cands):
    if len(log['tried']) > 80: break
    try:
        raw, ct, fin = get(u)
        rec = {'url': u, 'ct': ct, 'len': len(raw), 'head': raw[:8].hex()}
        log['tried'].append(rec)
        if raw[:2] == b'PK':
            zs = zips_from(raw, u)
            for nm, z in zs:
                names = z.namelist(); log['zips'].append({'from': nm, 'n': len(names), 'names': names[:50]})
                if any(n.lower().endswith('.shp') for n in names): found.append((nm, z))
            if found: break
    except Exception as ex:
        log['tried'].append({'url': u, 'err': str(ex)[:160]})

def save():
    json.dump(log, open(OUT + '/probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if not found:
    print('SHP 못 찾음'); save(); sys.exit(0)

import shapefile
from pyproj import CRS, Transformer

CANDS = [5186, 5185, 5187, 5174, 2097, 5179, 5181, 4326]
segs = []
for nm, z in found:
    shps = [n for n in z.namelist() if n.lower().endswith('.shp')]
    for sp in shps:
        stem = sp[:-4]
        def rd(ext):
            for n in z.namelist():
                if n.lower() == (stem + ext).lower(): return z.read(n)
            return None
        prj = rd('.prj'); cpg = rd('.cpg'); dbf = rd('.dbf'); shx = rd('.shx')
        enc = (cpg.decode('ascii', 'ignore').strip() if cpg else '') or 'cp949'
        if enc.upper() in ('UTF8', 'UTF-8'): enc = 'utf-8'
        try:
            r = shapefile.Reader(shp=io.BytesIO(z.read(sp)), dbf=io.BytesIO(dbf) if dbf else None, shx=io.BytesIO(shx) if shx else None, encoding=enc, encodingErrors='replace')
        except Exception as ex:
            log['shp'].append({'file': sp, 'err': str(ex)[:200]}); continue
        fields = [f[0] for f in r.fields[1:]]
        bb = r.bbox
        info = {'file': sp, 'type': r.shapeTypeName, 'n': len(r), 'fields': fields, 'bbox': bb, 'enc': enc, 'prj': (prj or b'')[:400].decode('utf-8', 'ignore')}
        # 좌표계: prj → 없으면 후보 중 한국 안에 들어가는 것
        tr = None
        if prj:
            try: tr = Transformer.from_crs(CRS.from_wkt(prj.decode('utf-8', 'ignore')), 4326, always_xy=True); info['crs'] = 'prj'
            except Exception as ex: info['prj_err'] = str(ex)[:120]
        if tr is None:
            cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
            for c in CANDS:
                t = Transformer.from_crs(c, 4326, always_xy=True); lo, la = t.transform(cx, cy)
                if 124 < lo < 132 and 33 < la < 39: tr = t; info['crs'] = 'EPSG:%d(추정)' % c; break
        if tr is None: info['err'] = '좌표계 모름'; log['shp'].append(info); continue
        keep = 0
        for sr in r.iterShapeRecords():
            pts = sr.shape.points
            if not pts: continue
            ll = [tr.transform(x, y) for x, y in pts]
            if not any(BOX[0] <= la <= BOX[2] and BOX[1] <= lo <= BOX[3] for lo, la in ll[::max(1, len(ll) // 5)] + [ll[-1]]): continue
            parts = list(sr.shape.parts) + [len(ll)]
            att = {k: (v if isinstance(v, (int, float, str)) or v is None else str(v)) for k, v in zip(fields, sr.record)}
            for i in range(len(parts) - 1):
                segs.append({'f': sp.split('/')[-1], 'a': att, 'p': [[round(la, 6), round(lo, 6)] for lo, la in ll[parts[i]:parts[i + 1]]]})
            keep += 1
        info['keep'] = keep; log['shp'].append(info)
        print(sp, info.get('crs'), len(r), 'keep', keep, flush=True)

json.dump({'src': '산림청 전국등산로표준데이터(data.go.kr 15029184, PBD0000041)', 'box': BOX, 'segs': segs}, open(OUT + '/hamyang.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
save(); print('segs', len(segs))
