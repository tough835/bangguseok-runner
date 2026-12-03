"""12/1 실험실 승격 점검 사진 (GitHub Actions lab-mapcheck 에서만 — 클라우드 작업창은 지도 타일이 막힘)
   입력 data/lab_mapcheck.json (tools/lab_mapcheck_req.py) · 출력 shots/lab/<번호>_<id>.png
   한 장 = 맨 위 전체(위성 | 그림 지도) + 아래 '봐야 할 곳' 확대 칸마다 (위성 | 그림 지도), 노란 동그라미가 그곳"""
import json, os
from playwright.sync_api import sync_playwright
L = json.load(open(os.environ.get('MC_IN', 'data/lab_mapcheck.json'), encoding='utf-8'))
OUT = os.environ.get('MC_OUT', 'shots/lab'); os.makedirs(OUT, exist_ok=True)
HTML = '''<!doctype html><html><head><meta charset=utf-8>
<link rel=stylesheet href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>body{margin:0;font:14px sans-serif;width:924px}.t{padding:3px 8px;font-weight:700;white-space:nowrap;overflow:hidden;background:#222;color:#fff}
.r{display:flex;gap:4px}.m{width:460px;height:400px}.z{width:460px;height:300px}</style></head><body><div id=root></div><script>
const SAT='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', OSM='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
function mk(el, url, p, view, mark){ const m=L.map(el,{zoomControl:false,attributionControl:false,fadeAnimation:false}); L.tileLayer(url,{maxZoom:19,maxNativeZoom:18}).addTo(m);
  L.polyline(p,{color:'#ff2d55',weight:3,opacity:.85}).addTo(m); L.circleMarker(p[0],{radius:6,color:'#00c853',fillOpacity:1}).addTo(m); L.circleMarker(p[p.length-1],{radius:6,color:'#2962ff',fillOpacity:1}).addTo(m);
  if(mark) L.circle(mark,{radius:60,color:'#ffd600',weight:3,fill:false}).addTo(m);
  if(view) m.setView(view[0],view[1]); else m.fitBounds(L.latLngBounds(p),{padding:[12,12]}); }
function show(c){ const R=document.getElementById('root'); let h='<div class=t>'+c.name+' ('+c.id+') — '+c.why.join(' / ')+'</div><div class=r><div id=a0 class=m></div><div id=b0 class=m></div></div>';
  c.focus.forEach((f,i)=>{ h+='<div class=t>'+(i+1)+'. '+f[2]+'</div><div class=r><div id=a'+(i+1)+' class=z></div><div id=b'+(i+1)+' class=z></div></div>'; }); R.innerHTML=h;
  mk('a0',SAT,c.p); mk('b0',OSM,c.p);
  c.focus.forEach((f,i)=>{ const z=/경사/.test(f[2])?15:17; mk('a'+(i+1),SAT,c.p,[[f[0],f[1]],z],[f[0],f[1]]); mk('b'+(i+1),OSM,c.p,[[f[0],f[1]],z],[f[0],f[1]]); }); }
</script></body></html>'''
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 924, 'height': 400}, user_agent='bangguseok-runner map check')
    for i, c in enumerate(L):
        c['focus'] = c['focus'][:3]
        pg = ctx.new_page(); pg.set_content(HTML); pg.wait_for_timeout(600)
        pg.evaluate('c => show(c)', c); pg.wait_for_timeout(4500)
        pg.screenshot(path='%s/%03d_%s.png' % (OUT, i, c['id']), full_page=True); pg.close(); print(i, c['id'], flush=True)
    b.close()
