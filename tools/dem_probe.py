#!/usr/bin/env python3
"""11/30 보스 "산 높이 자료, 내 손 없이 받을 수 있는 곳" — 정밀 높이 자료 받을 길 점검 (GitHub 작업 서버에서 실행).
작업 서버(클라우드)는 국내 사이트가 막혀 있어 여기서 시험한다.

① 브이월드 3D 지형(XDServer, 앱이 이미 쓰는 브이월드 키): 단계(Level)별로 한 조각씩 받아 크기·높이 범위 확인
   조각 = 65×65 높이(float32), 0단계 조각 크기 36도, 단계마다 절반
② 공공데이터포털·국토정보플랫폼 접속 여부
대봉산 범위를 받으면 data/dem_src/daebong_vw/L{단계}_{x}_{y}.bin 으로 저장 (나중에 tools/dem_tiles.py가 GeoTIFF로)
결과 요약 → data/dem_src/probe.json
"""
import json, os, struct, sys, time, urllib.request, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'dem_src'); os.makedirs(OUT, exist_ok=True)
KEY = '77F0E859-7013-4326-8DA4-F326BCAB8C0E'   # index.html VW_KEY (앱에 공개된 키)
REF = 'https://tough835.github.io/bangguseok-runner/'
BBOX = (35.585, 127.655, 35.612, 127.705)   # 대봉산·감투산
C = (35.5985, 127.6810)
UA = {'User-Agent': 'Mozilla/5.0', 'Referer': REF}
res = {'at': time.strftime('%Y-%m-%d %H:%M:%S'), 'vworld': [], 'sites': {}}


def get(url, n=60):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=n) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:500], {}
    except Exception as e:
        return -1, str(e).encode()[:300], {}


def idx(lat, lon, L):
    s = 36.0 / 2 ** L
    return int((lon + 180) / s), int((lat + 90) / s)


VW = ['https://xdworld.vworld.kr/XDServer/requestLayerNode?APIKey={k}&Layer=dem&Level={L}&IDX={x}&IDY={y}',
      'http://xdworld.vworld.kr:8080/XDServer/requestLayerNode?APIKey={k}&Layer=dem&Level={L}&IDX={x}&IDY={y}']
best = None
for tpl in VW:
    for L in range(8, 17):
        x, y = idx(C[0], C[1], L)
        st, b, h = get(tpl.format(k=KEY, L=L, x=x, y=y))
        row = dict(url=tpl.split('?')[0], L=L, x=x, y=y, status=st, bytes=len(b), ctype=h.get('Content-Type', ''))
        if st == 200 and len(b) == 65 * 65 * 4:
            v = struct.unpack('<%df' % (65 * 65), b)
            row.update(min=round(min(v), 1), max=round(max(v), 1), spacing_m=round(36.0 / 2 ** L / 64 * 111000 * math.cos(math.radians(C[0])), 1))
            best = (tpl, L)
        else:
            row['head'] = b[:120].decode('utf-8', 'replace')
        res['vworld'].append(row); print(row, flush=True)
    if best: break

for name, url in [('data.go.kr', 'https://www.data.go.kr/data/15059920/fileData.do'), ('ngii', 'https://map.ngii.go.kr/'),
                  ('vworld_api', 'https://api.vworld.kr/req/wmts/1.0.0/%s/WMTSCapabilities.xml' % KEY)]:
    st, b, h = get(url, 30); res['sites'][name] = st; print(name, st, flush=True)

if best:   # 대봉산 범위 전부 받기 (가장 촘촘한 단계)
    tpl, L = best
    x1, y1 = idx(BBOX[0], BBOX[1], L); x2, y2 = idx(BBOX[2], BBOX[3], L)
    d = os.path.join(OUT, 'daebong_vw'); os.makedirs(d, exist_ok=True)
    n = 0
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            st, b, _ = get(tpl.format(k=KEY, L=L, x=x, y=y))
            if st == 200 and len(b) == 16900:
                open(os.path.join(d, f'L{L}_{x}_{y}.bin'), 'wb').write(b); n += 1
            time.sleep(0.05)
    res['daebong'] = dict(L=L, tiles=n, want=(x2 - x1 + 1) * (y2 - y1 + 1), range=[x1, y1, x2, y2])
    print(res['daebong'], flush=True)

json.dump(res, open(os.path.join(OUT, 'probe.json'), 'w'), ensure_ascii=False, indent=1)
