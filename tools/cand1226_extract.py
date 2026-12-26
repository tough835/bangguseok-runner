#!/usr/bin/env python3
"""12/26 추가 코스 후보 조사: 후보 자리 둘레의 오픈스트리트맵 길·물·성곽만 오려 냄 (GitHub Actions 에서만 — 클라우드 작업창은 지도 서버가 막힘)
입력 data/cand1226/seeds.json {이름: [위도, 경도, 반지름km]} → 출력 data/cand1226/osm.json.gz (앱에서는 안 씀)"""
import gzip, json, math, os, urllib.request, osmium
PBF = 'south-korea-latest.osm.pbf'
if not os.path.exists(PBF): urllib.request.urlretrieve('https://download.geofabrik.de/asia/south-korea-latest.osm.pbf', PBF)
S = json.load(open('data/cand1226/seeds.json', encoding='utf-8'))
BOX = {k: (la - r / 110.54, la + r / 110.54, lo - r / (111.32 * math.cos(math.radians(la))), lo + r / (111.32 * math.cos(math.radians(la)))) for k, (la, lo, r) in S.items()}
KEEP = ('name', 'highway', 'foot', 'access', 'bicycle', 'surface', 'natural', 'water', 'barrier', 'historic', 'leisure', 'tunnel', 'bridge', 'sidewalk', 'tourism', 'motorroad', 'construction')
rel_w, rels = {}, []
class R(osmium.SimpleHandler):
    def relation(self, r):
        t = r.tags
        if (t.get('type') == 'multipolygon' and (t.get('natural') == 'water' or t.get('historic') or t.get('leisure') == 'park')) or t.get('route') in ('hiking', 'foot', 'walking', 'bicycle'):
            i = len(rels); rels.append({'id': r.id, 'tags': {x.k: x.v for x in t if x.k in KEEP + ('type', 'route', 'ref', 'distance', 'operator', 'website')}, 'm': [[m.ref, m.role] for m in r.members if m.type == 'w']})
            for m in r.members:
                if m.type == 'w': rel_w.setdefault(m.ref, []).append(i)
R().apply_file(PBF)
out = {k: {'ways': [], 'rels': {}} for k in S}
class W(osmium.SimpleHandler):
    def way(self, w):
        t = w.tags; hw = t.get('highway')
        if not (hw or t.get('natural') in ('water', 'beach') or t.get('barrier') in ('city_wall', 'wall') or t.get('historic') or t.get('leisure') == 'park' or w.id in rel_w): return
        try: p = [[round(n.lat, 6), round(n.lon, 6), n.ref] for n in w.nodes]
        except osmium.InvalidLocationError: return
        for k, b in BOX.items():
            if any(b[0] <= q[0] <= b[1] and b[2] <= q[1] <= b[3] for q in p):
                out[k]['ways'].append({'id': w.id, 't': {x.k: x.v for x in t if x.k in KEEP}, 'p': p})
                for i in rel_w.get(w.id, ()): out[k]['rels'][i] = rels[i]
W().apply_file(PBF, locations=True, idx='flex_mem')
json.dump(out, gzip.open('data/cand1226/osm.json.gz', 'wt', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for k, v in out.items(): print(k, len(v['ways']), len(v['rels']))
