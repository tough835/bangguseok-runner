"""11/30 (산림청 새 산도 같이 씀: MC_IN·MC_OUT) 걷기길 위성·그림 지도 대조 사진 (GitHub Actions walk-mapcheck 에서만): 코스 선을 위성(Esri)·그림 지도(오픈스트리트맵) 위에 그려 찍음
   입력: data/walk_mapcheck.json [{id, name, file, tag}] · 출력: shots/walk/<번호>_<id>.png (한 장 = 위성 | 그림 지도)"""
import json, os
from playwright.sync_api import sync_playwright
IN = os.environ.get('MC_IN', 'data/walk_mapcheck.json'); OUT = os.environ.get('MC_OUT', 'shots/walk')
L = json.load(open(IN, encoding='utf-8'))
os.makedirs(OUT, exist_ok=True)
HTML = '''<!doctype html><html><head><meta charset=utf-8>
<link rel=stylesheet href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>body{margin:0;font:14px sans-serif}#t{padding:4px 8px;font-weight:700;height:22px;white-space:nowrap;overflow:hidden}.m{width:460px;height:460px;display:inline-block}</style></head>
<body><div id=t></div><div id=a class=m></div><div id=b class=m></div><script>
function show(name, p){ document.getElementById('t').textContent = name;
  const A = L.map('a', {zoomControl:false, attributionControl:false}), B = L.map('b', {zoomControl:false, attributionControl:false});
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom:18}).addTo(A);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:18}).addTo(B);
  [A, B].forEach(m => { L.polyline(p, {color:'#ff2d55', weight:3, opacity:.9}).addTo(m); L.circleMarker(p[0], {radius:6, color:'#00c853', fillOpacity:1}).addTo(m);
    L.circleMarker(p[p.length-1], {radius:6, color:'#2962ff', fillOpacity:1}).addTo(m); m.fitBounds(L.latLngBounds(p), {padding:[12,12]}); }); }
</script></body></html>'''
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 924, 'height': 490}, user_agent='bangguseok-runner map check')
    for i, c in enumerate(L):
        pg = ctx.new_page(); pg.set_content(HTML); pg.wait_for_timeout(800)
        p = json.load(open(c['file']))['p']
        pg.evaluate('([n,p]) => show(n,p)', [('[%s] ' % c.get('tag', '')) + c['name'], p]); pg.wait_for_timeout(3500)
        pg.screenshot(path=OUT + '/%03d_%s.png' % (i, c['id'])); pg.close(); print(i, c['id'], flush=True)
    b.close()
