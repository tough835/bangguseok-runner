"""11/30 보스 "공공자료로 걷기·조깅 코스 찾아 반영" — 두루누비(한국관광공사) 걷기길 목록 + GPX 받기 (GitHub Actions에서 실행)
   1순위: 공공데이터포털 '한국관광공사_두루누비 정보 서비스_GW' (B551011/Durunubi) courseList·routeList, 키 = 비밀값 TOURAPI_KEY(환경변수 TOUR_KEY)
          · 키 값은 어디에도 출력·저장하지 않음 (오류 문구에서도 지움)
   2순위(키가 이 서비스에 활용 신청이 안 돼 있으면): 두루누비 누리집 GPX 주소를 코스 번호 차례로 확인 (키 불필요, 이름만 얻음)
   코리아둘레길(해파랑·남파랑·서해랑·DMZ)은 앱에 이미 있어 뺌. 자전거길(DNBW)은 자전거 스레드 몫이라 목록만 남김
   출력: data/walk/<코스번호>.json {p:[[lat,lon],...], src} · data/walk_list.json · data/walk_fetch_log.json"""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'tools')
from gpx_fetch_lib import simplify, dist

RAW = os.environ.get('TOUR_KEY', '').strip()
KEY = urllib.parse.quote(RAW, safe='')
UA = {'User-Agent': 'Mozilla/5.0 bangguseok-runner'}
LOG = {'at': time.strftime('%Y-%m-%d %H:%M'), 'api': None, 'err': [], 'skip': []}
KT_WORDS = ('해파랑길', '남파랑길', '서해랑길', 'DMZ', '디엠지', '평화의길')


def clean(s):   # 오류 문구에 키가 섞이지 않게
    s = str(s)
    for k in (RAW, KEY):
        if k: s = s.replace(k, '***')
    return s[:300]


def get(url, timeout=60):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'ignore')


def api(op, extra=''):
    items, page = [], 1
    while True:
        q = 'numOfRows=200&pageNo=%d&MobileOS=ETC&MobileApp=bangguseok&_type=json%s' % (page, extra)
        t = get('https://apis.data.go.kr/B551011/Durunubi/%s?serviceKey=%s&%s' % (op, KEY, q))
        try: j = json.loads(t)
        except Exception: raise RuntimeError('JSON 아님: ' + clean(t[:200]))
        body = j.get('response', {}).get('body', {})
        hd = j.get('response', {}).get('header', {})
        if hd.get('resultCode') not in ('0000', '00', None): raise RuntimeError('결과코드 ' + clean(json.dumps(hd, ensure_ascii=False)))
        it = (body.get('items') or {})
        it = it.get('item', []) if isinstance(it, dict) else []
        if isinstance(it, dict): it = [it]
        items += it
        tot = int(body.get('totalCount') or 0)
        if not it or len(items) >= tot or page > 30: break
        page += 1; time.sleep(0.2)
    return items


def gpx_pts(x):
    pts = [[float(a), float(b)] for a, b in re.findall(r'<(?:trkpt|rtept)[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"', x)]
    if not pts: pts = [[float(b), float(a)] for a, b in re.findall(r'<(?:trkpt|rtept)[^>]*lon="([-\d.]+)"[^>]*lat="([-\d.]+)"', x)]
    return pts


def fetch_gpx(c):
    try:
        x = get(c['gpx'], 60)
    except Exception as e:
        return c, None, 'GPX 못 받음 ' + clean(e)[:60]
    pts = gpx_pts(x)
    if len(pts) < 2: return c, None, '점 없음'
    if not c.get('name'):
        nm = re.findall(r'<name>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</name>', x)
        c['name'] = nm[0].strip() if nm else ''
    return c, pts, None


os.makedirs('data/walk', exist_ok=True)
courses, routes, bikes = [], {}, 0
if KEY:
    try:
        for r in api('routeList'):
            routes[r.get('routeIdx')] = {'name': r.get('themeNm', ''), 'brd': r.get('brdDiv', ''), 'line': r.get('linemsg', '') or r.get('lineMsg', '')}
        for c in api('courseList'):
            brd = c.get('brdDiv', '')
            if brd == 'DNBW': bikes += 1; continue
            rn = routes.get(c.get('routeIdx'), {}).get('name', '')
            if any(w in (rn + c.get('crsKorNm', '')) for w in KT_WORDS): continue
            if not c.get('gpxpath'): LOG['skip'].append((c.get('crsKorNm'), 'GPX 주소 없음')); continue
            courses.append({'idx': c.get('crsIdx'), 'route': rn, 'routeIdx': c.get('routeIdx'), 'name': c.get('crsKorNm', ''),
                            'sigun': c.get('sigun', ''), 'km': c.get('crsDstnc'), 'min': c.get('crsTotlRqrmHour'), 'level': c.get('crsLevel'),
                            'cycle': c.get('crsCycle', ''), 'gpx': c.get('gpxpath'), 'mod': c.get('modifiedtime', ''),
                            'summary': re.sub(r'<[^>]+>', ' ', c.get('crsSummary', '') or '')[:200]})
        LOG['api'] = 'ok'; LOG['routes'] = len(routes); LOG['bike_courses'] = bikes
    except Exception as e:
        LOG['api'] = 'fail'; LOG['err'].append('API: ' + clean(e))
else:
    LOG['api'] = 'no key'
print('API', LOG['api'], '걷기 코스', len(courses), LOG['err'][:1], flush=True)

LOG['api_walk'] = len(courses)
if LOG['api'] != 'ok' or len(courses) < 20:   # 2순위 (API 서비스가 코리아둘레길 284코스만 주는 경우도): 코스 번호 차례로 (코리아둘레길 번호대 4170~4420·5110~5420은 뺌)
    known = {c['idx'] for c in json.load(open('data/koreatrail_urls.json'))}
    ids = ['T_CRS_MNG%010d' % n for n in list(range(1, 4170)) + list(range(4420, 5110)) + list(range(5420, 7000))]
    ids = [i for i in ids if i not in known]
    have = {c['idx'] for c in courses}
    courses += [{'idx': i, 'route': '', 'name': '', 'gpx': 'https://www.durunubi.kr/editImgUp.do?filePath=/data/koreamobility/course/summap/' + i + '.gpx'} for i in ids if i not in have]

out, bad = [], []
with ThreadPoolExecutor(8) as ex:
    for c, pts, err in ex.map(fetch_gpx, courses):
        if err:
            if c.get('name'): bad.append((c['name'], err))
            continue
        if any(w in c.get('name', '') for w in KT_WORDS): continue
        L = sum(dist(pts[i - 1], pts[i]) for i in range(1, len(pts)))
        s = [[round(p[0], 5), round(p[1], 5)] for p in simplify(pts, 8)]
        json.dump({'p': s, 'src': '두루누비(한국관광공사) 걷기길 GPX'}, open('data/walk/%s.json' % c['idx'], 'w'), separators=(',', ':'))
        c.update({'len': round(L), 'n': len(s), 'start': s[0], 'end': s[-1], 'gap': round(dist(pts[0], pts[-1]))})
        out.append(c)
        print(c['idx'], c['route'], c['name'], round(L / 1000, 1), 'km', flush=True)
LOG['bad'] = bad[:80]; LOG['got'] = len(out)
out.sort(key=lambda c: (c.get('route', ''), c['idx']))
json.dump(out, open('data/walk_list.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(LOG, open('data/walk_fetch_log.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('끝 받음', len(out), '실패', len(bad))
