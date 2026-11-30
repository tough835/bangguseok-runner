"""근처 행사 자료 → data/events.json (11/30 보스 승인)
앱은 이 파일만 읽음 (키가 앱에 드러나지 않게). GitHub 작업 'events.yml'이 하루 한 번 돌림.
  1순위 TOURAPI_KEY(공공데이터포털 디코딩 키, GitHub 비밀값 → 환경변수 TOUR_KEY)가 있으면:
     · 한국관광공사 국문 관광정보 searchFestival2 (축제·행사)
     · 전국문화축제표준데이터 표준 API (tn_pubr_public_cltur_fstvl_api) — 같은 공공데이터포털 키
  2순위 키가 없으면: 전국문화축제표준데이터(data.go.kr 15013104) 파일을 공개 내려받기로 시도
  둘 다 안 되면 기존 파일을 그대로 둠 (쉼)
  + 늘: 저장소의 표준데이터 파일(tools/src/festival_std.json, 보스가 data.go.kr에서 받은 JSON/CSV)을 합침
    분기 갱신 때는 그 파일만 새것으로 바꾸면 됨 · 다른 파일: python tools/events_fetch.py --std-file 경로
남기는 것: 이름·장소·시작일·종료일·위도·경도·주최·홈페이지·자료 출처. 사진은 안 받음(저작권).
끝난 행사(종료일 < 오늘)와 좌표 없는 행사는 뺌. 앱이 코스 3km 안 + 오늘 진행 중인 것만 보여 줌."""
import csv, io, json, os, re, sys, datetime, urllib.parse, urllib.request

OUT = 'data/events.json'
KEY = urllib.parse.quote(os.environ.get('TOUR_KEY', '').strip(), safe='')   # 디코딩 키 → 주소용으로 인코딩 (값은 출력하지 않음)
TODAY = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()
UA = {'User-Agent': 'bangguseok-runner-events/1.0'}

def get(url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def ymd(s):
    s = re.sub(r'[^0-9]', '', str(s or ''))[:8]
    try: return datetime.date(int(s[:4]), int(s[4:6]), int(s[6:8])).isoformat()
    except Exception: return ''

def num(v):
    try:
        f = float(v); return f if f != 0 else None
    except Exception: return None

def keep(e):
    if not e['n'] or not e['s'] or not e['e'] or e['lat'] is None or e['lon'] is None: return False
    if not (32 < e['lat'] < 39.5 and 124 < e['lon'] < 132): return False
    return e['e'] >= TODAY.isoformat()

def tour():
    out, page = [], 1
    start = (TODAY - datetime.timedelta(days=90)).strftime('%Y%m%d')   # 시작이 지났어도 진행 중인 행사
    while page <= 10:
        q = urllib.parse.urlencode({'MobileOS': 'ETC', 'MobileApp': 'bangguseok', '_type': 'json', 'eventStartDate': start, 'numOfRows': 500, 'pageNo': page, 'arrange': 'A'})
        j = json.loads(get('https://apis.data.go.kr/B551011/KorService2/searchFestival2?serviceKey=' + KEY + '&' + q))
        body = j['response']['body']; items = body.get('items') or {}
        items = items.get('item', []) if isinstance(items, dict) else []
        if isinstance(items, dict): items = [items]
        for it in items:
            out.append({'n': it.get('title', '').strip(), 's': ymd(it.get('eventstartdate')), 'e': ymd(it.get('eventenddate')),
                        'lat': num(it.get('mapy')), 'lon': num(it.get('mapx')), 'place': (it.get('addr1') or '').strip(), 'by': '', 'url': '', 'src': 'tour'})
        if page * 500 >= int(body.get('totalCount') or 0): break
        page += 1
    return out

def std_rows_to_events(rows):
    out = []
    for r in rows:
        g = lambda *ks: next((str(r[k]).strip() for k in ks if k in r and r[k] not in (None, '')), '')
        out.append({'n': g('fstvlNm', '축제명'), 's': ymd(g('fstvlStartDate', '축제시작일자')), 'e': ymd(g('fstvlEndDate', '축제종료일자')),
                    'lat': num(g('latitude', '위도')), 'lon': num(g('longitude', '경도')), 'place': g('opar', '개최장소'),
                    'by': g('auspcInstt', '주최기관명') or g('mnnst', '주관기관명'), 'url': g('homepageUrl', '홈페이지주소'), 'src': 'std'})
    return out

def std_api():
    out, page = [], 1
    while page <= 10:
        q = urllib.parse.urlencode({'pageNo': page, 'numOfRows': 1000, 'type': 'json'})
        j = json.loads(get('https://api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api?serviceKey=' + KEY + '&' + q))
        body = j['response']['body']; items = body.get('items') or []
        out += std_rows_to_events(items)
        if page * 1000 >= int(body.get('totalCount') or 0): break
        page += 1
    return out

def std_file():   # 키 없이: 표준데이터 화면의 '전체 파일 내려받기' 주소를 찾아 CSV를 받음
    html = get('https://www.data.go.kr/data/15013104/standard.do').decode('utf-8', 'ignore')
    ids = re.findall(r"(FILE_\d{10,})", html)
    for fid in dict.fromkeys(ids):
        for sn in ('1', '0'):
            for base in ('https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=%s&fileDetailSn=%s', 'https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=%s&fileDetailSn=%s&insertDataPrcus=N'):
                try: raw = get(base % (fid, sn))
                except Exception as ex: print('file try fail', fid, sn, ex); continue
                for enc in ('utf-8-sig', 'cp949'):
                    try: txt = raw.decode(enc); break
                    except Exception: txt = None
                if not txt or '축제명' not in txt[:2000]: continue
                return std_rows_to_events(list(csv.DictReader(io.StringIO(txt))))
    raise RuntimeError('표준데이터 파일 주소를 못 찾음 (ids=%d)' % len(ids))

STD_FILE = 'tools/src/festival_std.json'

def std_local(path):   # 표준데이터 파일(JSON {fields,records} · 또는 CSV)
    raw = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'cp949'):
        try: txt = raw.decode(enc); break
        except Exception: txt = None
    if txt is None: raise RuntimeError('파일 글자 형식을 못 읽음')
    if txt.lstrip()[:1] in '{[':
        j = json.loads(txt); rows = j.get('records', j.get('data', [])) if isinstance(j, dict) else j
    else: rows = list(csv.DictReader(io.StringIO(txt)))
    return std_rows_to_events(rows)

def km(a, b):
    import math
    return math.hypot((a['lat'] - b['lat']) * 111, (a['lon'] - b['lon']) * 111 * math.cos(math.radians(a['lat'])))

def main():
    got, srcs = [], []
    std_path = sys.argv[sys.argv.index('--std-file') + 1] if '--std-file' in sys.argv else STD_FILE
    if os.path.exists(std_path):
        try:
            ev = [e for e in std_local(std_path) if keep(e)]; print('stdlocal', len(ev)); got += ev; srcs.append('std')
        except Exception as ex: print('::warning:: std file failed:', ex)
    jobs = [('tour', tour), ('std', std_api)] if KEY else ([] if got else [('stdfile', std_file)])
    for name, fn in jobs:
        try:
            ev = [e for e in fn() if keep(e)]; print(name, len(ev)); got += ev; srcs.append(name)
        except Exception as ex: print('::warning::', name, 'failed:', ex)
    if not got:
        print('새 자료 없음 → 기존 events.json 그대로 (쉼)'); return 0
    seen, items, kept = set(), [], []
    for e in sorted(got, key=lambda e: (e['src'] != 'std', e['s'])):   # 표준데이터(주최·홈페이지 있음) 먼저, 같은 행사는 하나만
        k = (re.sub(r'\s|제\d+회|\d{4}', '', e['n'])[:20], e['s'][:7], round(e['lat'], 2), round(e['lon'], 2))
        if k in seen: continue
        if e['src'] != 'std' and any(o['s'] == e['s'] and o['e'] == e['e'] and km(o, e) < 1.5 for o in kept): continue   # 이름이 조금 달라도 같은 날·1.5km 안이면 같은 행사
        seen.add(k); kept.append(e); e['lat'] = round(e['lat'], 5); e['lon'] = round(e['lon'], 5)
        items.append({k2: v for k2, v in e.items() if v not in ('', None)})
    doc = {'updated': TODAY.isoformat(), 'srcs': srcs,
           'credit': {'std': '문화체육관광부 전국문화축제표준데이터 (공공데이터포털)', 'tour': '한국관광공사 국문 관광정보 (공공데이터포털)'},
           'items': items}
    os.makedirs('data', exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f: json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    print('saved', len(items))
    return 0

if __name__ == '__main__': sys.exit(main())
