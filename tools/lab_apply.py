#!/usr/bin/env python3
"""12/2 실험실 정리 마지막 단계: 판정을 앱에 반영
   입력 data/lab_plan.json(처음 분류) · data/fix/{log,probe,judge_auto}.json(Actions lab-fix) · data/lab_fix_final.json(사진 눈 확인 {id: '맞음'|이유})
   하는 일
     · 오픈 = 정비 + 숫자 통과 + 사진 '맞음' → 정비한 노선 data/fix/<id>.json 을 쓰게(index.html ROUTE_FIX) · 점검 표(route_audit·route_osm_probe·mapok·walk_*)에 새 결과
     · 삭제 = 정비로 못 고침 → index.html COURSE_DROP (앱에서 아예 안 보임, 노선 파일·기록은 저장소에 남음)
     · 자료 = 보스 자료가 있으면 살림 → 실험실에 그대로 · 범위밖 = 그대로
     · 장거리 길(내 여행 목표로 쓰는 60km 넘는 길)·함양 코스는 정비가 안 돼도 지우지 않고 '자료'
   출력 data/lab_result.json {id: [결과, 이유, 이름]} · index.html 두 칸(COURSE_DROP·ROUTE_FIX) 갈아 끼움"""
import json, re, os

PLAN = json.load(open('data/lab_plan.json', encoding='utf-8'))
LOG = json.load(open('data/fix/log.json', encoding='utf-8'))
PRB = json.load(open('data/fix/probe.json', encoding='utf-8'))
AUTO = json.load(open('data/fix/judge_auto.json', encoding='utf-8'))
FIN = json.load(open('data/lab_fix_final.json', encoding='utf-8'))
NOW = json.load(open('data/lab_now.json', encoding='utf-8'))
NAME = {r['id']: r['name'] for r in NOW['roads'] + NOW['mt']}
CITY = {r['id']: r['city'] for r in NOW['roads'] + NOW['mt']}
KEEP = lambda i: CITY.get(i) in ('hamyang', 'longwalk', 'longkr', 'longbike') or LOG.get(i, {}).get('km0', 0) > 60 or i in ('cheonwang-hwaeom',)   # 지리산 천왕봉: 함양 바로 옆 대표 산 → 현장 GPS로 살림

res = {}
for i, (k, why) in PLAN.items():
    if k != '정비': res[i] = [k, why]; continue
    a = AUTO.get(i, '정비 결과 없음')
    if a == '사진':
        f = FIN.get(i)
        if f == '맞음': res[i] = ['오픈', '정비 후 숫자 통과 · 위성·그림 지도 사진 맞음 (' + ' / '.join(LOG[i]['how']) + ')']; continue
        bad = '정비 후에도 지도 사진 안 맞음: ' + (f or '사진 확인 안 함')
    else: bad = '정비 후에도 기준 못 넘음: ' + a
    res[i] = ['자료', bad + ' — 장거리 여정·함양 코스라 지우지 않음(공식 GPX·현장 GPS로 다시)'] if KEEP(i) else ['삭제', bad]
for i in res: res[i].append(NAME.get(i, i))
json.dump(res, open('data/lab_result.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)

OPEN = sorted(i for i, v in res.items() if v[0] == '오픈'); DROP = sorted(i for i, v in res.items() if v[0] == '삭제')
fix = {}
for i in OPEN:
    d = json.load(open('data/fix/%s.json' % i, encoding='utf-8')); fix[i] = ['data/fix/%s.json' % i, d['km']]
s = open('index.html', encoding='utf-8').read()
PASS = "Object.values(WORLD.cities).forEach(ct => Object.keys(ct.courses || {}).forEach(k => { const c = ct.courses[k]; if (COURSE_DROP.has(k)) delete ct.courses[k]; else if (c && c.segments) c.segments = c.segments.filter(g => !COURSE_DROP.has(g.id)); }));\n"
blk = ('/* COURSE_DROP_START — tools/lab_apply.py 가 만듦 · 12/2 보스 "실험실에서 정비가 불가능한 건 실험실에서도 빼버려": 아래 코스는 앱에서 아예 뺌\n'
       '   (노선 파일·예전 기록은 저장소에 그대로 · 목록에서 id를 지우면 되살아남 · 이유 data/lab_result.json)\n'
       '   마지막으로 고른 코스(bgsj_course)를 되살리기 전에 길 코스를 먼저 빼고, 산은 산 목록을 다 만든 뒤(COURSE_DROP2) 한 번 더 뺌 */\n'
       'const COURSE_DROP = new Set(' + json.dumps(DROP) + ');\n' + PASS +
       '/* 12/2 실험실 정비로 살린 코스: 노선을 오픈스트리트맵 길 위로 다시 맞추고 곁가지를 자른 새 노선 파일 [파일, km] (길이가 3% 넘게 달라졌으면 코스 길이도 새 노선 길이로)\n'
       '   길 코스는 마지막 코스(COURSE)를 정하고 기억해 둔 길 모양(GEO_NOW)과 맞춰 보기 전에 바꿔야 함(안 그러면 받을 때마다 새로 고침) · 산은 아래 ROUTE_FIX 칸에서 */\n'
       'const ROUTE_FIX = ' + json.dumps(fix, ensure_ascii=False) + ';\n'
       "Object.values(WORLD.cities).forEach(ct => Object.values(ct.courses || {}).forEach(c => { const f = c && c.mode !== 'climb' && ROUTE_FIX[c.id]; if (!f) return; c.official = f[0]; if (c.lengthM && Math.abs(f[1] * 1000 / c.lengthM - 1) > 0.03) c.lengthM = Math.round(f[1] * 1000); }));\n"
       '/* COURSE_DROP_END */\n')
blkB = '/* COURSE_DROP2_START — 산·나중에 만든 코스도 빼기 (위 COURSE_DROP) */\n' + PASS + '/* COURSE_DROP2_END */\n'
def put(s, tag, b, anchor):
    a, e = '/* %s_START' % tag, '/* %s_END */\n' % tag
    if a in s: return s[:s.index(a)] + b + s[s.index(e) + len(e):]
    assert anchor in s, anchor
    return s.replace(anchor, b + anchor, 1)
s = put(s, 'COURSE_DROP', blk, "try {\n  const c = localStorage.getItem('bgsj_course');")
s = put(s, 'COURSE_DROP2', blkB, 'const TARGETS = [], ALL_ROADS = {};')
blk2 = ('/* ROUTE_FIX_START — tools/lab_apply.py 가 만듦 · 12/2 실험실 정비로 살린 산: 새 등산로 파일 (ROUTE_FIX 는 위 COURSE_DROP 칸) */\n'
        'TARGETS.forEach(t => { const f = ROUTE_FIX[t.id]; if (!f) return; t.geo = f[0]; if (t.distKm && Math.abs(f[1] / t.distKm - 1) > 0.03) t.distKm = f[1]; });\n'
        '/* ROUTE_FIX_END */\n')
anchor = '/* 11/19: 공식 노선 파일만 있고 위치 점이 없던 길 코스'
if '/* ROUTE_FIX_START' in s: s = s[:s.index('/* ROUTE_FIX_START')] + blk2 + s[s.index('/* ROUTE_FIX_END */') + len('/* ROUTE_FIX_END */\n'):]
else: s = s.replace(anchor, blk2 + anchor, 1)
m = re.search(r'const ROUTE_LAB = new Set\(\[(.*?)\]\)', s, re.S)
ids = [x for x in re.findall(r'"([^"]+)"', m.group(1)) if x not in OPEN and x not in DROP]
s = s[:m.start()] + 'const ROUTE_LAB = new Set(' + json.dumps(ids, ensure_ascii=False).replace('","', '", "') + ')' + s[m.end():]
open('index.html', 'w', encoding='utf-8').write(s)

# 점검 표에 정비한 노선 결과 넣기 (verify_courses·walk_build 가 같은 판정을 내도록)
A = json.load(open('data/route_audit.json', encoding='utf-8')); A = [a for a in A if a['id'] not in OPEN]
for i in OPEN: A.append(dict(LOG[i]['audit'], id=i, name=NAME.get(i, i), grade=LOG[i]['grade'], km=LOG[i]['km'], src='12/2 정비 노선', type='mtn' if i.startswith(('std-', 'm100')) else 'road'))
json.dump(A, open('data/route_audit.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
P = json.load(open('data/route_osm_probe.json', encoding='utf-8'))
for i in OPEN: P[i] = PRB[i]
json.dump(P, open('data/route_osm_probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
MO = json.load(open('data/trail_std/mapok.json', encoding='utf-8'))
for i in OPEN:
    if i.startswith('std-'): MO[i] = '맞음'
json.dump(MO, open('data/trail_std/mapok.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
# 걷기 공공(walk_build): 앱 id → 원본 idx
W = json.load(open('data/walk_list.json', encoding='utf-8')); WA = json.load(open('data/walk_audit.json', encoding='utf-8')); WO = json.load(open('data/walk_osm.json', encoding='utf-8'))
idx = {}
for c in W:
    if c['idx'].startswith('osm-'): idx['dw' + c['idx'][4:]] = c['idx']
    mm = re.search(r'(\d+)(?:-(\d+))?\s*코스', c.get('name', ''))
    if c.get('kt') == 'DMZ' and mm: idx['kt-dmz-' + mm.group(1) + ('-' + mm.group(2) if mm.group(2) else '')] = c['idx']
for i in OPEN:
    if i in idx: WA[idx[i]] = dict(WA.get(idx[i], {}), **LOG[i]['audit'], grade=LOG[i]['grade']); WO[idx[i]] = dict(PRB[i])
json.dump(WA, open('data/walk_audit.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump(WO, open('data/walk_osm.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
from collections import Counter
print(Counter(v[0] for v in res.values()), '오픈', len(OPEN), '삭제', len(DROP))
