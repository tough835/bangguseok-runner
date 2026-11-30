#!/usr/bin/env python3
"""11/30 보스가 메일로 받은 '행정안전부 국토종주 자전거길 DB(2024-02-29)'로 자전거 코스 만들기.

입력  tools/src/bike_gov/mois_bike_20240229.json  (원본 ZIP의 노선좌표·주변시설 → 한 파일, 좌표 손대지 않음)
출력  data/bike/<id>.json  ({p, km, src, marks})  +  data/bike/_seg.json (index.html BIKE_SEG 줄에 넣을 목록)

방법
  · 국토종주 강 노선(새재·낙동강·금강·영산강·섬진강·동해안 경북·제주 환상) = 인증센터(도장 찍는 곳)마다 끊어 한 코스
    - 12km보다 짧은 칸은 다음 칸과 합침 · 인증센터는 노선 400m 안에 있는 것만
  · 이어진(1km 넘게 끊긴 데 없는) 작은 자전거길 = 노선 하나를 한 코스로
  · 노선이 1km 넘게 끊긴 길(한강·남한강·북한강·오천·동해안 강원·섬 길 다수)은 이번에 안 씀
  · 제주 환상 = 용두암에서 시작하는 한 바퀴 파일도 만듦(jeju-ring-gov.json, 기존 jeju-ring-234k 코스용)
쓰는 법: python3 tools/bike_gov.py
"""
import json, math, os

SRC = 'tools/src/bike_gov/mois_bike_20240229.json'
OUT = 'data/bike'
J = json.load(open(SRC, encoding='utf-8'))
LINES = {int(k): v for k, v in J['lines'].items()}
CERT = [(n, la, lo) for g, n, la, lo in J['poi'] if g == '인증센터']
SRCTXT = '행정안전부 국토종주 자전거길 DB(2024-02-29, 공공데이터포털)'


def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)


def cum(p):
    c = [0.0]
    for i in range(len(p) - 1): c.append(c[-1] + hav(p[i], p[i + 1]))
    return c


def clean(n):
    return n.replace('인증센터', '').replace('인증센타', '').replace(' 인증센터', '').strip()


def thin(p, tol=3.0):   # 직선 위 점 줄이기(3m 안) — 모양 그대로, 파일만 작게
    if len(p) < 3: return p
    keep = [0]; i = 0
    while i < len(p) - 1:
        j = i + 2
        while j < len(p):
            a, b = p[i], p[j]; ok = True
            for k in range(i + 1, j):
                q = p[k]; cl = math.cos(q[0] * math.pi / 180)
                ax, ay = (a[1] - q[1]) * 111320 * cl, (a[0] - q[0]) * 110540
                bx, by = (b[1] - q[1]) * 111320 * cl, (b[0] - q[0]) * 110540
                dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
                t = 0 if L == 0 else max(0, min(1, -(ax * dx + ay * dy) / L))
                if math.hypot(ax + dx * t, ay + dy * t) > tol: ok = False; break
            if not ok: break
            j += 1
        i = j - 1; keep.append(i)
    return [p[k] for k in keep]


def near_pts(p, step=3000):
    c = cum(p); out = [p[0]]; nxt = step
    for i, d in enumerate(c):
        if d >= nxt: out.append(p[i]); nxt += step
    if out[-1] != p[-1]: out.append(p[-1])
    return [[round(a, 4), round(b, 4)] for a, b in out]


# 강 노선: (노선 번호, 코스 id 앞글자, 이름, 장면, 뒤집기)
RIVERS = [(4, 'bk-sj', '새재 자전거길', 'river', True),       # 국토종주 방향 = 충주 탄금대 → 상주 상풍교
          (5, 'bk-nd', '낙동강 자전거길', 'river', False),
          (6, 'bk-gg', '금강 자전거길', 'river', False),
          (7, 'bk-ys', '영산강 자전거길', 'river', False),
          (9, 'bk-sm', '섬진강 자전거길', 'river', False),
          (12, 'bk-eb', '동해안(경북) 자전거길', 'coast', False),
          (13, 'bk-jj', '제주 환상 자전거길', 'coast', False)]
# 이어진 작은 길: (노선 번호, id, 이름, 짧은 이름, 장면)
SMALL = [(18, 'bk-okcheon', '옥천 향수 100리 자전거길', '향수 100리길', 'river'),
         (19, 'bk-jeongeup', '정읍 정읍천 자전거길', '정읍천', 'river'),
         (20, 'bk-jeungdo', '신안 증도 자전거섬', '증도 자전거섬', 'coast'),
         (23, 'bk-jeju-sunrise', '제주 해맞이 해안로 자전거길', '해맞이 해안로', 'coast'),
         (27, 'bk-geumodo', '여수 금오도 해안도로 자전거길', '금오도', 'coast'),
         (31, 'bk-saengil', '완도 생일도 자전거길', '생일도', 'coast'),
         (39, 'bk-heuksan', '신안 흑산도 자전거길', '흑산도', 'coast'),
         (42, 'bk-sinsudo', '사천 신수도 바다 자전거길', '신수도', 'coast'),
         (43, 'bk-namhae', '남해 자전거길 (남해대교 → 남해읍 선소)', '남해대교→선소', 'coast'),
         (44, 'bk-gujwa', '제주 구좌읍 해맞이 해안로 자전거길', '구좌 해안로', 'coast')]

# 조각난 노선(원본 순서가 뒤섞임): 조각을 끝점끼리 가까운 순서로 이어 붙임 (1.5km 넘게 떨어지면 멈춤 · 반대편 둑 조각은 남음)
# (노선 번호, 코스 id 앞글자, 이름, 장면, 시작 조각 번호)
FRAG = [(1, 'bk-ara', '아라 자전거길', 'river', (0, 3000, 1)),
        (2, 'bk-hg', '한강 자전거길', 'river', (43, 3000, 1)),
        (3, 'bk-nh', '남한강 자전거길', 'river', 0),
        (8, 'bk-bh', '북한강 자전거길', 'river', 0),
        (10, 'bk-oc', '오천 자전거길', 'river', 0),
        (11, 'bk-ea', '동해안(강원) 자전거길', 'coast', (0, 1500, 10))]


def chain(p, start, gap=300, reach=1500, minpts=1):
    if isinstance(start, tuple): start, reach, minpts = start
    pieces = [[p[0]]]
    for a, b in zip(p, p[1:]):
        if hav(a, b) > gap: pieces.append([b])
        else: pieces[-1].append(b)
    used = {start}; out = list(pieces[start])
    while True:
        best = None
        for i, q in enumerate(pieces):
            if i in used or len(q) < minpts: continue
            for rev, e in ((False, q[0]), (True, q[-1])):
                d = hav(out[-1], e)
                if d <= reach and (best is None or d < best[0]): best = (d, i, rev)
        if not best: break
        _, i, rev = best; used.add(i); q = pieces[i][::-1] if rev else pieces[i]
        out += q[1:] if hav(out[-1], q[0]) < 1 else q
    return out


os.makedirs(OUT, exist_ok=True)
SEG = []   # [도시id, 코스id, 이름, 짧은이름, 길이m, 장면, nearPts, [[거점이름, at]...]]


def write(cid, name, p, marks):
    p = [[round(a, 6), round(b, 6)] for a, b in thin(p)]
    L = cum(p)[-1]
    json.dump({'p': p, 'km': round(L / 1000, 2), 'src': SRCTXT, 'marks': marks}, open(f'{OUT}/{cid}.json', 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    return p, L


for no, pre, rname, scene, rev in RIVERS + [(f[0], f[1], f[2], f[3], ('chain', f[4])) for f in FRAG]:
    p = chain(LINES[no], rev[1]) if isinstance(rev, tuple) else LINES[no][::-1] if rev else LINES[no]
    c = cum(p); hits = {}
    for n, la, lo in CERT:
        d, i = min((hav((la, lo), q), i) for i, q in enumerate(p))
        if d < 400 and (clean(n) not in hits or hits[clean(n)] > i): hits[clean(n)] = i
    cuts = sorted((i, n) for n, i in hits.items())
    if no == 13:   # 한 바퀴: 용두암에서 시작 → 용두암 끝
        k = hits['용두암']; ring = p[k:] + p[1:k + 1]
        rc = cum(ring); ms = []
        for n, i in sorted(hits.items(), key=lambda x: (x[1] - k) % len(p)):
            j = (i - k) % (len(p) - 1); ms.append([n, round(rc[j])])
        ms.append(['용두암', round(rc[-1])])
        write('jeju-ring-gov', '제주 환상 자전거길 한 바퀴', ring, ms)
        p = ring; c = rc; cuts = [(j, n) for n, j in [(m[0], min(range(len(ring)), key=lambda t: abs(rc[t] - m[1]))) for m in ms]]
    # 노선 처음·끝이 인증센터에서 멀면 앞뒤 칸은 시작점/끝으로 (예: 낙동강 안동댐 → 상풍교)
    if cuts[0][0] > 0 and c[cuts[0][0]] > 3000: cuts.insert(0, (0, {5: '안동댐', 12: '영덕 남정면', 2: '행주산성 부근', 3: '팔당', 8: '밝은광장', 11: '고성 통일전망대'}.get(no, rname + ' 시작')))
    if c[-1] - c[cuts[-1][0]] > 3000: cuts.append((len(p) - 1, {12: '울진 북면', 4: '상주 상풍교', 11: '강원·경북 경계'}.get(no, rname + ' 끝')))
    if no == 2:   # 한강: 이어 붙이기가 광나루에서 반대편 둑으로 되돌아옴 → 광나루까지만
        k = [j for j, (i, n) in enumerate(cuts) if n == '광나루자전거공원'][0]; cuts = cuts[:k + 1]
    # 12km보다 짧은 칸 합치기
    merged = [cuts[0]]
    for i, n in cuts[1:]:
        if c[i] - c[merged[-1][0]] < 12000 and (i, n) != cuts[-1]: continue
        merged.append((i, n))
    k = 0
    for (a, na), (b, nb) in zip(merged, merged[1:]):
        if b - a < 2: continue
        k += 1; cid = f'{pre}-{k:02d}'; seg = p[a:b + 1]
        mids = [[n, round(c[i] - c[a])] for i, n in cuts if a < i < b]
        q, L = write(cid, rname + ' ' + na + '→' + nb, seg, [[na, 0]] + mids + [[nb, round(c[b] - c[a])]])
        SEG.append([pre, cid, rname + ' (' + na + ' → ' + nb + ')', na + '→' + nb, round(L), scene, near_pts(q),
                    [[n, min(round(L) - 20, round(at * L / (c[b] - c[a])))] for n, at in mids]])

for no, cid, name, short, scene in SMALL:
    p = LINES[no]
    q, L = write(cid, name, p, [])
    SEG.append(['bk-etc', cid, name, short, round(L), scene, near_pts(q), []])

json.dump(SEG, open(f'{OUT}/_seg.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for s in SEG: print(s[1], s[2], round(s[4] / 1000, 1), 'km')
print(len(SEG), '코스')
