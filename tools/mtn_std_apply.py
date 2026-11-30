#!/usr/bin/env python3
"""11/30 산림청 등산로 새 산 코스(build_<시도>.json + osm_<시도>.json) → index.html MTN_STD 줄 갱신
일반 공개 = 되돌림 '통과' + 오픈스트리트맵 길 밖 ≤5%. 대조 없음·길 밖 >5% = 실험실(lab 1)
사용: python3 tools/mtn_std_apply.py 48 [46 45 ...]  (이미 넣은 시도는 그대로 두고 인자로 준 시도만 바꿈)"""
import json, re, sys, os
SIDO = {'11': '서울', '26': '부산', '27': '대구', '28': '인천', '29': '광주', '30': '대전', '31': '울산', '36': '세종', '41': '경기', '42': '강원', '43': '충북', '44': '충남',
        '45': '전북', '46': '전남', '47': '경북', '48': '경남', '50': '제주', '51': '강원', '52': '전북'}
s = open('index.html', encoding='utf-8').read()
m = re.search(r'const MTN_STD = (\{.*?\});   // MTN_STD_END', s)
cur = json.loads(m.group(1)) if m else {}
rep = {}
JUNK = re.compile(r'^(화장실|이정표.*|안내도|안내판.*|벤치|음수대|테이블|주차지|임도.*|차도|입간판|시작점|거리|목계단|돌계단.*|등산입구|휴게시설|등산안내.*|\d+방향|시종점|종점|기타|운동기구|.*안내.*|.*플랜카드)$')
PLACE = re.compile(r'(마을|리|동|사|암|재|고개|령|주차장|입구|공원|저수지|소류지|서원|휴게소|정류소|교|골|아파트.*|연수소)$')
BADBASE = re.compile(r'^(인삼밭|주차장|대형주차장|체육공원|화기물초소|.*아파트.*|.*등산로)$')
RENAME = {'482202301': '지리산(사량도)'}   # 통영 사량도 지리산 — 지리산 국립공원과 헷갈리지 않게
def clean_base(bn, names, mname=''):
    r = _clean(bn, names)
    return '' if (BADBASE.match(r) or r == mname) else r
def _clean(bn, names):
    for t in re.split(r'[,·]', bn or ''):
        t = re.sub(r'\(.*?\)', '', t).strip(' -~')
        t = re.split(r'[-~]', t)[0].strip()
        t = re.sub(r'^(이정표|등산로)\s*', '', t).strip()
        if not t or JUNK.match(t): continue
        if PLACE.search(t) or len(t) <= 6: return t
    for n in names or []:
        n = n.replace('구간', '').replace('길', '').strip()
        if n and not JUNK.match(n): return n
    return ''
SGG2 = {'46110':'목포','46130':'여수','46150':'순천','46170':'나주','46230':'광양','46710':'담양','46720':'곡성','46730':'구례','46770':'고흥','46780':'보성','46790':'화순','46800':'장흥','46810':'강진','46820':'해남','46830':'영암','46840':'무안','46860':'함평','46870':'영광','46880':'장성','46890':'완도','46900':'진도','46910':'신안',
        '45110':'전주','45111':'전주','45113':'전주','45130':'군산','45140':'익산','45180':'정읍','45190':'남원','45210':'김제','45710':'완주','45720':'진안','45730':'무주','45740':'장수','45750':'임실','45770':'순창','45790':'고창','45800':'부안',
        '47110':'포항','47111':'포항','47113':'포항','47130':'경주','47150':'김천','47170':'안동','47190':'구미','47210':'영주','47230':'영천','47250':'상주','47280':'문경','47290':'경산','47720':'군위','47730':'의성','47750':'청송','47760':'영양','47770':'영덕','47820':'청도','47830':'고령','47840':'성주','47850':'칠곡','47900':'예천','47920':'봉화','47930':'울진','47940':'울릉'}
def sgg(code, area):
    if area: return area
    if code[:5] in SGG2: return SGG2[code[:5]]
    if code[:3] == '481' and code[:5] != '48170': return '창원'
    return ''
SKIPNAME = re.compile(r'(종주|둘레길|정맥)')
for P in sys.argv[1:]:
    rows = json.load(open('data/trail_std/build_%s.json' % P, encoding='utf-8'))
    osm = json.load(open('data/trail_std/osm_%s.json' % P, encoding='utf-8')) if os.path.exists('data/trail_std/osm_%s.json' % P) else {}
    out = []; nl = 0
    for r in rows:
        if not r.get('file') or SKIPNAME.search(r['name']): continue
        o = osm.get('std-' + r['code'])
        lab = 0 if (o and 'err' not in o and o.get('off', 100) <= 5) else 1
        nl += lab
        nm = RENAME.get(r['code'], r['name'].replace('_', ' '))
        out.append([r['code'], nm, sgg(r['code'], r['area']), r['km'], r['summit'], r['base'], clean_base(r['baseName'], r.get('names'), r['name']), round(r['peak'][0], 5), round(r['peak'][1], 5), lab])
    cur[P] = out; rep[P] = (len(out) - nl, nl)
line = 'const MTN_STD = ' + json.dumps(cur, ensure_ascii=False, separators=(',', ':')) + ';   // MTN_STD_END'
if m: s = s.replace(m.group(0), line)
else: raise SystemExit('MTN_STD 줄 없음')
open('index.html', 'w', encoding='utf-8').write(s)
for P, (a, b) in rep.items(): print(SIDO.get(P, P), '일반', a, '실험실', b)
