"""11/30 두루누비 누리집 구조 살피기 (키 불필요): 첫 화면·걷기길 목록 화면의 .do 주소·스크립트·코스번호 형태를 모아
   data/walk_site_probe.json 에 저장 → 걷기길 이름·지역을 붙일 주소를 찾는 용도 (앱 변경 없음)"""
import json, re, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 bangguseok-runner'}
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40) as r: return r.status, r.read().decode('utf-8', 'ignore')
    except Exception as e: return str(e)[:80], ''
out = {}
pages = ['https://www.durunubi.kr/', 'https://www.durunubi.kr/4-2-1-1-walk-mobility-list.do', 'https://www.durunubi.kr/4-2-1-walk-mobility.do',
         'https://www.durunubi.kr/4-2-1-1-walk-mobility-view.do?crsIdx=T_CRS_MNG0000000100', 'https://m.durunubi.kr/', 'https://www.durunubi.kr/robots.txt', 'https://www.durunubi.kr/sitemap.xml']
seen = set()
def look(u):
    if u in seen or len(seen) > 40: return
    seen.add(u); st, t = get(u)
    out[u] = {'st': st, 'len': len(t), 'title': (re.findall(r'<title>(.*?)</title>', t, re.S) or [''])[0].strip()[:80],
              'do': sorted(set(re.findall(r'["\'(]((?:https?://[^"\'\s]*durunubi\.kr)?/?[\w\-/]+\.do[^"\'\s<>)]*)', t)))[:80],
              'js': sorted(set(re.findall(r'src="([^"]+\.js[^"]*)"', t)))[:30],
              'crs': sorted(set(re.findall(r'T_CRS_MNG\d{10}', t)))[:30],
              'ajax': sorted(set(re.findall(r'url\s*:\s*["\']([^"\']+)["\']', t)))[:40],
              'head': t[:1500] if 'view' in u or 'list' in u else ''}
    return out[u]
for p in pages: look(p)
for u in list(out):
    for d in out[u]['do']:
        if any(w in d for w in ('walk', 'course', 'crs', 'list', 'view')):
            look(d if d.startswith('http') else 'https://www.durunubi.kr/' + d.lstrip('/'))
json.dump(out, open('data/walk_site_probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print({u: (v['st'], v['len'], v['title']) for u, v in out.items()})
