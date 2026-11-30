#!/usr/bin/env python3
"""11/30 보스 "3D는 산·빌딩만" — 빌딩 3D(실험실) 창밖 건물 자료: 오픈스트리트맵 건물 바닥 모양·높이 → data/bld/<빌딩 id>.json
GitHub 작업 서버에서 Overpass로 받음(클라우드 작업 서버는 막힘). 라이선스: ODbL, 출처 '© OpenStreetMap contributors' 표시.
높이: height 태그 → 없으면 building:levels × 3.2m → 없으면 9m. 빌딩 자신(중심 반경 안 조각)은 카메라가 안에 있으니 뺌.
"""
import json, math, os, re, sys, time, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOWERS = {   # id: (위도, 경도, 반경 m, 빌딩 자신으로 뺄 반경 m) — index.html BLD3D_ON 과 같은 자리
    'lotte': (37.51256, 127.10254, 2200, 100), 'b63': (37.51975, 126.94030, 2000, 80), 'nseoul': (37.55140, 126.98800, 2500, 60),
    'lct': (35.16046, 129.16903, 2000, 80), 'busantower': (35.10070, 129.03250, 1500, 50), 't83': (35.85330, 128.56650, 1800, 50),
    'gjtower': (35.83310, 129.29420, 1500, 50), 'esb': (40.74844, -73.98566, 1800, 70), 'tokyotower': (35.65860, 139.74540, 1800, 70),
    'burj': (25.19720, 55.27437, 2200, 120), 'eiffel': (48.85840, 2.29450, 1500, 160), 'pisatower': (43.72300, 10.39660, 1000, 40)}
ONLY = [a for a in sys.argv[1:]] or list(TOWERS)
EP = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']


def num(v):
    m = re.match(r'\s*([0-9]+(?:\.[0-9]+)?)', str(v or ''))
    return float(m.group(1)) if m else None


def run(q):
    for ep in EP:
        try:
            req = urllib.request.Request(ep, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'bangguseok-runner-bld/1.0'})
            return json.load(urllib.request.urlopen(req, timeout=300))
        except Exception as e:
            print('  실패', ep, e, flush=True); time.sleep(5)
    return None


def main():
    os.makedirs(os.path.join(ROOT, 'data', 'bld'), exist_ok=True)
    rep = {}
    try: rep = json.load(open(os.path.join(ROOT, 'data', 'bld', 'report.json')))
    except Exception: pass
    for tid in ONLY:
        la, lo, r, me = TOWERS[tid]
        q = f'[out:json][timeout:240];(way["building"](around:{r},{la},{lo});way["building:part"](around:{r},{la},{lo}););out tags geom;'
        d = run(q)
        if not d: rep[tid] = 'fail'; continue
        feats = []
        for e in d.get('elements', []):
            g = e.get('geometry') or []
            if len(g) < 4: continue
            t = e.get('tags', {})
            h = num(t.get('height')) or ((num(t.get('building:levels')) or 0) * 3.2) or 9.0
            b = num(t.get('min_height')) or ((num(t.get('building:min_level')) or 0) * 3.2)
            cx = sum(q['lon'] for q in g) / len(g); cy = sum(q['lat'] for q in g) / len(g)
            if math.hypot((cx - lo) * 88000, (cy - la) * 111000) < me: continue   # 빌딩 자신(층별 조각·포디엄)은 카메라가 그 안에 있으니 뺌
            ring = [[round(p['lon'], 6), round(p['lat'], 6)] for p in g]
            feats.append({'type': 'Feature', 'properties': {'h': round(h, 1), 'b': round(b, 1)}, 'geometry': {'type': 'Polygon', 'coordinates': [ring]}})
        out = {'type': 'FeatureCollection', 'src': '© OpenStreetMap contributors (ODbL)', 'at': time.strftime('%Y-%m-%d'), 'center': [lo, la], 'r': r, 'features': feats}
        p = os.path.join(ROOT, 'data', 'bld', f'{tid}.json'); json.dump(out, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
        tall = sorted((f['properties']['h'] for f in feats), reverse=True)[:5]
        rep[tid] = dict(n=len(feats), kb=round(os.path.getsize(p) / 1024), tallest=tall, with_height=sum(1 for f in feats if f['properties']['h'] != 9.0))
        print(tid, rep[tid], flush=True); time.sleep(3)
    json.dump(rep, open(os.path.join(ROOT, 'data', 'bld', 'report.json'), 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
