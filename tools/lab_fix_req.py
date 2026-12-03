#!/usr/bin/env python3
"""12/2 보스 "실험실 코스 전부 손봐서 정식으로 · 안 되는 건 실험실에서도 빼고 · 보완이 필요하면 자료 요청": 실험실 코스를 넷으로 나눔
   입력 data/lab_now.json (node tools/lab_dump.js) · data/trail_std/mapok.json · data/course_verify.json
   출력 data/lab_fix_req.json (정비해 볼 코스 → Actions lab-fix) · data/lab_plan.json {id: [분류, 이유]}
   분류: 정비(노선 맞춤·곁가지 자르기 후 다시 점검) / 삭제(정비로 못 고침) / 자료(보스 자료가 있으면 살림) / 범위밖(보스가 따로 정한 실험실: 해외 시험·가상 장거리)"""
import json, re

D = json.load(open('data/lab_now.json', encoding='utf-8'))
MAPOK = json.load(open('data/trail_std/mapok.json', encoding='utf-8'))
V = {v['id']: v for v in json.load(open('data/course_verify.json', encoding='utf-8'))}
DUMP = json.load(open('data/course_dump.json', encoding='utf-8'))
LOOP = {r['id']: r['loop'] for r in DUMP['roads']}
KIND = {r['id']: r['kind'] or '' for r in DUMP['roads']}

DATA = {   # 노선 자체가 없거나 손으로 찍은 점 → 공식 GPX·현장 GPS 가 있어야 살림
    'sangnim-5k': '상림·위천 둑방길 보스 현장 GPS(걷기 기록) 또는 함양군 공식 노선',
    'seonbi-6k': '선비문화탐방로 1구간(거연정→농월정) 함양군 공식 GPX 또는 현장 GPS',
    'seonbi-10k': '선비문화탐방로 전 구간(거연정→광풍루) 함양군 공식 GPX 또는 현장 GPS',
    'chilseon-8k': '칠선계곡(추성→비선담) 국립공원 탐방로 GPX 또는 현장 GPS (왕복 코스라 편도로 바꿔 올릴 예정)',
    'odojae-15k': '지리산 가는 길(상림→오도재→마천) 함양군 공식 노선 또는 현장 GPS',
    'cherry-20k': '백전 오십리 벚꽃길(함양읍→백운마을) 함양군 공식 노선 또는 현장 GPS',
    'yongchu-4k': '용추계곡(심원정→용추폭포→휴양림) 함양군 공식 노선 또는 현장 GPS',
    'dulle-gd-bs-13k': '지리산둘레길 금계→동강 벽송사 경유 구간 공식 GPX(지리산둘레길 누리집)',
    'saryeoni-10k': '사려니숲길 공식 노선(제주 관광공사·산림청) GPX 또는 현장 GPS',
    'kukto-633k': '국토종주 자전거길 전체 공식 GPX(행안부 자료는 한강·남한강 등 1km 넘게 끊김)',
    'jeju-olle-437k': '제주올레 27개 코스 공식 GPX(제주올레 누리집)',
    'yeongchwi': '영취산 등산로 GPX(산림청 100대명산 아님 → 산림청 등산로 자료나 현장 GPS)',
    'dosung': '도숭산 등산로 GPX 또는 현장 GPS (정밀 높이 시험은 했으나 노선 파일 없음)',
    'yongnuni': '용눈이오름 탐방로 GPX 또는 현장 GPS', 'saebyeol': '새별오름 탐방로 GPX 또는 현장 GPS', 'seongsan': '성산일출봉 탐방로 GPX 또는 현장 GPS',
    'wabul': '와불산 등산로 공식 GPX(지금은 오픈스트리트맵 자동 등산로라 공식 근거 없음)', 'geomang': '거망산 등산로 공식 GPX(같은 이유)', 'samjeong': '삼정산 등산로 공식 GPX(같은 이유)',
    'abu': '아부오름 탐방로 공식 GPX(같은 이유)', 'geumoreum': '금오름 탐방로 공식 GPX(같은 이유)', 'darangswi': '다랑쉬오름 탐방로 공식 GPX(같은 이유)',
}
DROP = {   # 정비로 고칠 수 없는 것
    'banpo-6k': '손으로 찍은 점(위치 추정)이라 실제 길이 아님 · 근처 한강 코스(여의도·한강 자전거길)가 이미 있음',
    'gwangalli-3k': '광안리 해변을 같은 길로 다녀오는 왕복이 코스 자체(되돌림 기준과 충돌)',
    'woryeong-gil': '같은 길 왕복이 코스 자체 · 찻길 44%',
    'gwanghallu-gil': '광한루원↔춘향테마파크 같은 길 왕복이 코스 자체',
    'dumulmeori-gil': '양수역↔두물머리 같은 길 왕복이 코스 자체',
    'gongsanseong-gil': '공산성→무령왕릉→한옥마을 다녀오기(같은 길로 돌아옴)',
    'gyeongjuhist-gil': '명소를 이어 돌아오는 길이라 곁가지를 자르면 대릉원을 못 지남 · 엉킴',
}
SCOPE = '보스 결정으로 실험실 전용(해외 시험 코스·가상 장거리 여행) — 노선 품질 문제가 아님'
STD_DROP = ('돌아가는 길', '찻길·마을길', '산 이름 아님', '정상 위치 의심', '광산', '노선 근거 약함')

plan, req = {}, []
def add_fix(r, kind, file, bike=False, loop=False):
    req.append({'id': r['id'], 'name': r['name'], 'kind': kind, 'file': file, 'bike': bike, 'loop': loop})
    plan[r['id']] = ['정비', '노선을 길 위로 맞추고 곁가지를 잘라 다시 점검']

for r in D['roads']:
    i = r['id']
    if r['country'] not in ('kr', 'long') or 'longworld' in r['why']: plan[i] = ['범위밖', SCOPE]; continue
    if i in DATA: plan[i] = ['자료', DATA[i]]; continue
    if i in DROP: plan[i] = ['삭제', DROP[i]]; continue
    if not r['official']: plan[i] = ['자료', '노선 파일 없음 — 공식 GPX 또는 현장 GPS']; continue
    add_fix(r, 'road', r['official'], bike=('자전거' in KIND.get(i, '') or i.startswith('bk-') or i.endswith('-bike') or '-bike-' in i), loop=LOOP.get(i, False))
for t in D['mt']:
    i = t['id']
    if t['t'] != 'mountain' or 'overseas' in t['why']: plan[i] = ['범위밖', SCOPE]; continue
    if i in DATA: plan[i] = ['자료', DATA[i]]; continue
    why = MAPOK.get(i, '')
    if i.startswith('std-') and why.startswith(STD_DROP):
        plan[i] = ['삭제', '산림청 등산로로 자동으로 만든 길이 지도 사진과 안 맞음: ' + why.replace(' (지도 사진)', '') + ' — 다른 길을 새로 만들어야 해서 정비로는 못 고침']; continue
    if not t['geo']: plan[i] = ['자료', '등산로 파일 없음 — 공식 GPX']; continue
    add_fix(t, 'mtn', t['geo'])

import math
def _len(f):
    p = json.load(open(f, encoding='utf-8'))['p']; k = math.pi / 180
    return sum(6371000 * math.hypot((p[i + 1][1] - p[i][1]) * k * math.cos((p[i][0] + p[i + 1][0]) / 2 * k), (p[i + 1][0] - p[i][0]) * k) for i in range(len(p) - 1))
for x in req:   # 60km 넘는 장거리(해파랑 전체 등)는 길 맞춤 요청이 너무 많아 곁가지 자르기만
    if _len(x['file']) > 60000: x['nomatch'] = True
json.dump(req, open('data/lab_fix_req.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(plan, open('data/lab_plan.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
from collections import Counter
print(Counter(v[0] for v in plan.values()), '정비 요청', len(req))
