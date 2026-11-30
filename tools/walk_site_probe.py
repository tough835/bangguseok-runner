"""11/30 두루누비 누리집 구조 살피기 (키 불필요): 화면 주소(.do)·스크립트 속 서버 주소·코스번호 형태·GPX 주소 응답 코드를 모아
   data/walk_site_probe.json 에 저장 → 걷기길 목록·이름·GPX를 받을 주소를 찾는 용도 (앱 변경 없음)"""
import json, re, urllib.request, urllib.parse
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36'}
B = 'https://www.durunubi.kr/'
def get(u, data=None):
    try:
        req = urllib.request.Request(u, headers=UA, data=data)
        with urllib.request.urlopen(req, timeout=40) as r: return r.status, r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e: return e.code, ''
    except Exception as e: return str(e)[:80], ''
out = {'pages': {}, 'js': {}, 'gpx': {}}
def absu(d): return d if d.startswith('http') else urllib.parse.urljoin(B, d)
def page(u):
    if u in out['pages'] or len(out['pages']) > 45: return
    st, t = get(u)
    out['pages'][u] = {'st': st, 'len': len(t), 'title': (re.findall(r'<title>(.*?)</title>', t, re.S) or [''])[0].strip()[:80],
        'do': sorted(set(re.findall(r'["\'(=]\s*((?:https?://[\w.]*durunubi\.kr)?/?[\w\-/]+\.do(?:\?[^"\'\s<>)]*)?)', t)))[:100],
        'js': sorted(set(re.findall(r'src="([^"]+\.js[^"]*)"', t)))[:40],
        'crs': sorted(set(re.findall(r'T_CRS_MNG\d{10}', t)))[:40],
        'gpx': sorted(set(re.findall(r'[^"\'\s]*\.gpx', t)))[:20],
        'onclick': sorted(set(re.findall(r'onclick="([^"]{0,120})"', t)))[:40]}
    return t
page(B)
for d in list(out['pages'][B]['do']):
    if any(w in d.lower() for w in ('walk', 'course', 'crs', 'list', 'trail', 'road', 'gil', '4-')): page(absu(d))
for u in list(out['pages']):
    for d in out['pages'][u]['do']:
        if any(w in d.lower() for w in ('walk', 'view', 'list')): page(absu(d))
js = set()
for v in out['pages'].values(): js |= {absu(s) for s in v['js'] if 'jquery' not in s.lower()}
for s in sorted(js)[:25]:
    st, t = get(s)
    out['js'][s] = {'st': st, 'len': len(t), 'urls': sorted(set(re.findall(r'["\']((?:/|https?://)[\w\-/.]+\.(?:do|json|gpx)[^"\']*)["\']', t)))[:60]}
for n in [5116, 4199, 1, 10, 100, 500, 1000, 2000, 3000, 4000, 4500, 5000, 6000]:
    i = 'T_CRS_MNG%010d' % n
    st, t = get(B + 'editImgUp.do?filePath=/data/koreamobility/course/summap/' + i + '.gpx')
    out['gpx'][i] = [st, len(t), t[:120]]
json.dump(out, open('data/walk_site_probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print({u: (v['st'], v['len'], v['title']) for u, v in out['pages'].items()}); print(out['gpx'])
