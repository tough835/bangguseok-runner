"""11/30 보스 승인: 산림청 등산로(전국등산로표준데이터 15029184 = 산림청 PBD0000041 · 산림공간정보 등산로 API 15158970)
→ 함양 산 등산로 구간을 받아 data/trail_std/ 에 남김. GitHub Actions에서 실행(작업 서버는 공공 사이트 접속이 막힘).
 · 산림청 화면 '등산로정보'에서 산 이름으로 산코드를 찾음 → 산별 zip(SHP: PMNTN_산명_산코드.shp = 등산로 선)을 받음
 · 좌표계: 산림청 안내 'GRS80 TM 중부(20,60)' = EPSG:5186 (prj 있으면 prj 우선) → 경위도
 · 산림공간정보 등산로 API(getforestspatialdataservice): 키(TOUR_KEY)가 있으면 산 이름으로 불러 파일 주소 확인
남김: data/trail_std/<산코드>.json {mntn, code, segs:[{a:속성, p:[[lat,lon]..]}], spots:[...]} · probe.json(기록)"""
import io, json, os, re, sys, zipfile, urllib.request, urllib.parse, html as H

OUT = 'data/trail_std'; os.makedirs(OUT, exist_ok=True)
NAMES = ['감투산', '삼봉산', '대봉산', '백운산', '계관봉', '기백산', '황석산', '월봉산', '거망산', '영취산', '도숭산', '금원산', '와불산', '삼정산']
BOX = (35.35, 127.45, 35.80, 127.95)   # 함양 상자 (같은 이름 다른 산 거르기)
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
BASE = 'https://www.forest.go.kr'
log = {'search': {}, 'js': [], 'tried': [], 'api': {}, 'shp': []}

def get(u, timeout=90, ref=None):
    h = dict(UA)
    if ref: h['Referer'] = ref
    with urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=timeout) as r:
        return r.read(), r.headers.get('Content-Type', ''), r.geturl()

def save():
    json.dump(log, open(OUT + '/probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# 1) cm.fn_popup 정의 찾기 (실제 내려받기 주소 규칙)
LIST = BASE + '/kfsweb/kfi/kfs/trail/trailInformation.do?pblicDataId=PBD0000041&tabs=3&mn=NKFS_06_08_02'
try:
    raw, _, _ = get(LIST); page = raw.decode('utf-8', 'ignore')
    for js in dict.fromkeys(re.findall(r'<script[^>]+src="([^"]+)"', page)):
        u = urllib.parse.urljoin(LIST, js)
        try:
            t = get(u, 30)[0].decode('utf-8', 'ignore')
            for m in re.finditer(r'fn_popup\s*[:=]\s*function|function\s+fn_popup|fn_down\w*\s*[:=]\s*function|fileDown', t):
                log['js'].append({'src': u, 'code': t[max(0, m.start() - 100):m.start() + 2500]})
        except Exception as ex: log['js'].append({'src': u, 'err': str(ex)[:100]})
    log['form_html'] = [page[max(0, m.start() - 200):m.end() + 3000] for m in re.finditer(r'<form[^>]*trailVO|name="trailVO"', page)][:2]
    log['paging'] = [page[max(0, m.start() - 300):m.end() + 600] for m in re.finditer(r'fn_link_page|linkPage|pageIndex', page)][:3]
    for fn in ('/mount/mountain.zip', '/mount/488805801.zip'):
        pu = BASE + '/kfsweb/opda/dataMng/fileDownloadPopup.do?pblicDataId=PBD0000041&tabs=3&searchSrvc=&subTitle=&fileNum=' + fn + '&url=' + urllib.parse.quote('/kfsweb/kfi/kfs/trail/trailInformation.do?mn=NKFS_06_08_02&subTitle=')
        try: log.setdefault('popup', {})[fn] = get(pu, 60, ref=LIST)[0].decode('utf-8', 'ignore')[:30000]
        except Exception as ex: log.setdefault('popup', {})[fn] = 'ERR ' + str(ex)[:150]
    log['popup_html'] = [page[max(0, m.start() - 300):m.end() + 1500] for m in re.finditer(r'id="popup|class="popup|name="popFrm|fn_popupSubmit|purpose', page)][:6]
except Exception as ex:
    log['list_err'] = str(ex)[:200]

# 2) 산 이름으로 검색 → (이름, 코드)
codes = {}
for nm in NAMES:
    for cnd in ('', '0', '1'):
        u = LIST + '&searchWrd=' + urllib.parse.quote(nm) + ('&searchCnd=' + cnd if cnd else '')
        try:
            t = get(u)[0].decode('utf-8', 'ignore')
            rows = re.findall(r"/mount/(\d{6,12})\.zip','3','',''\);\"><img[^>]*alt=\"([^\"]*?) SHP\"", t)
            if rows:
                log['search'][nm] = rows; [codes.setdefault(c, a) for c, a in rows if nm in a]; break
            log['search'][nm] = 'none(cnd=%s)' % cnd
        except Exception as ex: log['search'][nm] = 'ERR ' + str(ex)[:100]
log['codes'] = codes
print('codes', codes, flush=True)

# 3) 산림공간정보 등산로 API (키 있을 때)
KEY = urllib.parse.quote(os.environ.get('TOUR_KEY', '').strip(), safe='')
api_files = {}
if KEY:
    for nm in ['대봉산', '감투산', '삼봉산', '백운산', '지리산']:
        try:
            t = get('https://apis.data.go.kr/1400000/trailInfoService/getforestspatialdataservice?serviceKey=' + KEY + '&pageNo=1&numOfRows=20&mntnNm=' + urllib.parse.quote(nm), 40)[0].decode('utf-8', 'ignore')
            log['api'][nm] = t[:4000]
            for f in re.findall(r'<mntnfile>([^<]+)</mntnfile>', t): api_files.setdefault(nm, []).append(H.unescape(f))
        except Exception as ex: log['api'][nm] = 'ERR ' + str(ex)[:150]
else:
    log['api'] = 'no key'

# 4) 산별 zip 받기 (주소 규칙 여러 개 시도)
def try_zip(code):
    pats = [BASE + '/mount/%s.zip', 'http://www.forest.go.kr/mount/%s.zip', BASE + '/kfsweb/mount/%s.zip',
            'https://map.forest.go.kr/mount/%s.zip', 'http://forest.go.kr/mount/%s.zip', 'https://www.forest.go.kr/images/mount/%s.zip']
    for p in pats:
        u = p % code
        try:
            raw, ct, fin = get(u, 60, ref=LIST)
            log['tried'].append({'url': u, 'ct': ct, 'len': len(raw), 'head': raw[:4].hex()})
            if raw[:2] == b'PK': return raw, u
        except Exception as ex: log['tried'].append({'url': u, 'err': str(ex)[:120]})
    return None, None

import shapefile
from pyproj import CRS, Transformer
T5186 = Transformer.from_crs(5186, 4326, always_xy=True)

def read_zip(raw, code, name):
    z = zipfile.ZipFile(io.BytesIO(raw)); names = z.namelist()
    out = {'mntn': name, 'code': code, 'files': names, 'segs': [], 'spots': []}
    for sp in [n for n in names if n.lower().endswith('.shp')]:
        stem = sp[:-4]
        rd = lambda ext: next((z.read(n) for n in names if n.lower() == (stem + ext).lower()), None)
        prj, dbf, shx = rd('.prj'), rd('.dbf'), rd('.shx')
        r = None
        for enc in ('cp949', 'utf-8'):
            try:
                r = shapefile.Reader(shp=io.BytesIO(z.read(sp)), dbf=io.BytesIO(dbf) if dbf else None, shx=io.BytesIO(shx) if shx else None, encoding=enc)
                [rec for rec in r.records()][:1]; break
            except Exception: r = None
        if r is None: log['shp'].append({'file': sp, 'err': 'read'}); continue
        tr, crs = T5186, 'EPSG:5186(산림청 안내)'
        if prj:
            try: tr = Transformer.from_crs(CRS.from_wkt(prj.decode('utf-8', 'ignore')), 4326, always_xy=True); crs = 'prj'
            except Exception: pass
        fields = [f[0] for f in r.fields[1:]]
        log['shp'].append({'file': sp, 'type': r.shapeTypeName, 'n': len(r), 'fields': fields, 'bbox': r.bbox, 'crs': crs, 'prj': (prj or b'')[:300].decode('utf-8', 'ignore')})
        kind = 'spots' if r.shapeType in (1, 11, 21, 8) else 'segs'
        for s in r.iterShapeRecords():
            att = {k: (v if isinstance(v, (int, float, str)) or v is None else str(v)) for k, v in zip(fields, s.record)}
            pts = [tr.transform(x, y) for x, y in s.shape.points]
            parts = list(s.shape.parts) + [len(pts)]
            for i in range(len(parts) - 1):
                out[kind].append({'f': sp.split('/')[-1], 'a': att, 'p': [[round(la, 6), round(lo, 6)] for lo, la in pts[parts[i]:parts[i + 1]]]})
    return out

for code, name in codes.items():
    raw, u = try_zip(code)
    if not raw: continue
    try:
        o = read_zip(raw, code, name); o['url'] = u
        ins = [p for s in o['segs'] for p in s['p'] if BOX[0] <= p[0] <= BOX[2] and BOX[1] <= p[1] <= BOX[3]]
        o['inHamyang'] = len(ins)
        json.dump(o, open('%s/%s.json' % (OUT, code), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print(name, code, 'segs', len(o['segs']), 'spots', len(o['spots']), 'in box pts', len(ins), flush=True)
    except Exception as ex:
        log['tried'].append({'code': code, 'read_err': str(ex)[:200]})
save()
