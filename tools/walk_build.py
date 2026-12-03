"""11/30 걷기길 공공·지도 자료 → 앱 코스 묶음 만들기 (index.html 안 WALK_PUB 칸만 바꿈)
   입력: data/walk_list.json · walk_audit.json · walk_osm.json (Actions walk-fetch 결과) · data/course_dump.json(기존 코스 겹침 판단)
   고르기
     · 오픈스트리트맵 걷기길: 이름이 둘레길·산책길 종류인 것만(등산로·'○○ - ○○봉' 같은 산길은 등산 스레드 몫이라 뺌)
       기존 앱 코스(장거리 통째·자전거 제외)와 60% 넘게 겹치면 뺌(같은 길 두 번)
     · DMZ 평화의 길: 두루누비 공식 GPX → 코리아둘레길 구간 옆 'DMZ 평화의 길 구간'
     · 남파랑길 87코스: 앱에 없던 코리아둘레길 구간 → KT_SEG 에 더함
   오픈 = 되돌림 점검 '통과' + 그림 지도 길 밖 ≤5% + 찻길 ≤40% (보스 기준 11/27·11/28). 하나라도 아니면 lab:true(실험실)
   쓰는 법: python3 tools/walk_build.py  → 표 출력 + index.html 의 /* WALK_PUB_START */ ~ /* WALK_PUB_END */ 갱신"""
import json, re, shutil, sys, math

W = json.load(open('data/walk_list.json', encoding='utf-8'))
A = json.load(open('data/walk_audit.json', encoding='utf-8'))
O = json.load(open('data/walk_osm.json', encoding='utf-8'))
D = json.load(open('data/course_dump.json', encoding='utf-8'))
dump = {c['id']: c for c in D['roads']}
INC = re.compile(r'둘레길|올레|Olle|비렁길|자락길|산책|옛길|황톳길|에움길|누리길|서울로|바람길|노송길|달맞이길|바우길|서행길|해안|숲길|나들길|마실길|갈맷길|바래길|강변|호숫가|호수길|순례길|문화길|생태길|소풍길|이야기길|트레킹')
SKIP_NAMES = {'북한산둘레길'}
# 11/30 위성·그림 지도 사진으로 눈으로 본 결과 이상한 것 → 실험실 (보스 규칙: 애매하면 실험실)
MAP_LAB = {'osm-5637062': '좁은 곶 들어갔다 나옴', 'osm-11304602': '중간에 곁가지 고리', 'osm-15662694': '끝에 들판 한 바퀴 덧붙음', 'osm-15663109': '두 갈래 길이 겹침',
           'osm-21955973': '고속도로 건너 고리 엉킴', 'osm-22069922': '철길 옆 연결 구간만 있음(본 코스 아님)', 'osm-16262226': '강 건너 직선 구간'}   # 구간들이 따로 있어 통째 이름 하나는 뺌
SIDO = {'서울특별시': 'seoul-si', '부산광역시': 'busan-si', '대구광역시': 'daegu-si', '대전광역시': 'daejeon-si', '세종특별자치시': 'sejong-si',
        '인천광역시': 'incheon-si', '광주광역시': 'jeonnam', '울산광역시': 'ulsan-si', '경기도': 'gyeonggi-do', '강원특별자치도': 'gangwon', '충청북도': 'chungbuk',
        '충청남도': 'chungnam', '전북특별자치도': 'jeonbuk', '전남광주통합특별시': 'jeonnam', '경상북도': 'gyeongbuk', '경상남도': 'gyeongnam', '제주특별자치도': 'jeju-do'}
SIDO_KO = {v: k for k, v in SIDO.items()}; SIDO_KO['jeonnam'] = '전남광주통합특별시'
SHORT = {'seoul-si': '서울', 'busan-si': '부산', 'daegu-si': '대구', 'daejeon-si': '대전', 'sejong-si': '세종', 'incheon-si': '인천', 'ulsan-si': '울산', 'gyeonggi-do': '경기',
         'gangwon': '강원', 'chungbuk': '충북', 'chungnam': '충남', 'jeonbuk': '전북', 'jeonnam': '전남', 'gyeongbuk': '경북', 'gyeongnam': '경남', 'jeju-do': '제주'}


def hav(a, b):
    p = math.pi / 180; x = (b[1] - a[1]) * p * math.cos((a[0] + b[0]) / 2 * p); y = (b[0] - a[0]) * p
    return 6371000 * math.hypot(x, y)


# 12/1 실험실 승격: 위성·그림 지도 확대 사진 눈 확인 '맞음'(data/lab_mapok.json, 앱 id) → 되돌림 '경계'·길 밖 기준만 면제
try: LABOK = json.load(open('data/lab_mapok.json', encoding='utf-8'))
except FileNotFoundError: LABOK = {}
# 12/2 실험실 정리(tools/lab_apply.py): 정비 노선으로 다시 맞추고 사진 '맞음'인 코스(오픈)는 예전 노선 기준 사진 메모·끊김 표시를 안 씀 · 지운 코스(삭제)는 겹침 판정에 그대로 셈(겹쳐서 빠지던 길이 새로 생기지 않게)
try: LABRES = json.load(open('data/lab_result.json', encoding='utf-8'))
except FileNotFoundError: LABRES = {}
FIXED = {k for k, v in LABRES.items() if v[0] == '오픈'}; DROPPED = {k for k, v in LABRES.items() if v[0] == '삭제'}


def ok(idx, official=False, aid=None):
    a, o = A.get(idx, {}), O.get(idx, {})
    why = []
    seen = LABOK.get(aid or ('dw' + idx[4:] if idx.startswith('osm-') else idx)) == '맞음'
    if a.get('grade') != '통과' and not (seen and a.get('grade') == '경계'): why.append('되돌림·엉킴 %s(되돌림%s 겹침%s 교차%s U턴%s)' % (a.get('grade'), a.get('rev'), a.get('same'), a.get('cross'), a.get('uturn')))
    if o.get('off', 99) > 5 and not (seen and o.get('off', 99) <= 10): why.append('그림 지도 길 밖 %s%%' % o.get('off'))
    if o.get('car', 99) > 40 and not (official and not why): why.append('찻길 %s%%' % o.get('car'))   # 11/30 보스 '열어': 두루누비 공식 노선은 찻길만 걸리면 오픈('찻길 많음' 표시는 verify_courses CAR_HEAVY)
    return why


def five(p):
    n = len(p); return [[round(p[min(n - 1, int(i * (n - 1) / 4))][0], 4), round(p[min(n - 1, int(i * (n - 1) / 4))][1], 4)] for i in range(5)]


def scene(nm):
    if re.search(r'해안|비렁|올레|Olle|바다', nm): return 'coast'
    if re.search(r'서울로|하천|천 ', nm): return 'city'
    return 'forest'


def tidy(nm):   # 12/2 전체 검수: 같은 길 이름 표기 통일 — '지리산둘레길 (가탄-송정)' → '지리산둘레길 가탄→송정'(함양 구간과 같게), 영어 덧붙임 빼기, 'N코스(이름)' → 'N코스 (이름)'
    nm = re.sub(r'^Ollegil\s*(\d+)', r'올레길\1', nm)
    nm = re.sub(r'\s*\((?:Ollegil|Olle)[^)]*\)', '', nm)
    m = re.match(r'^지리산둘레길 \(([^)]+)\)$', nm)
    if m: nm = '지리산둘레길 ' + '→'.join(x.strip() for x in re.split('[-–]', m.group(1)))
    nm = re.sub(r'^\[([^\]]+)\]\s*', r'\1 ', nm)   # 12/3 재검수: '[서울둘레길] 10코스' → '서울둘레길 10코스'
    nm = re.sub(r'^올레길\s*(\d+[A-Z]?)(?:\s*코스)?', r'제주올레 \1코스', nm)   # '올레길7' → '제주올레 7코스' (기존 제주올레 코스와 같게)
    nm = re.sub(r'([가-힣])\.([가-힣])', r'\1·\2', nm)   # '장지.탄천' → '장지·탄천'
    return re.sub(r'(\d코스)\(', r'\1 (', nm)


rows, table, sido_of = [], [], {}
for c in W:
    if not c['idx'].startswith('osm-'): continue
    nm = c['name'].strip()
    if not INC.search(nm) or nm in SKIP_NAMES: table.append(('제외', nm, '둘레길·산책길 이름 아님(산길·이름 없음)')); continue
    dup = [x for x in A[c['idx']].get('over', []) if x[1] >= 60 and (x[0] in dump or x[0] in DROPPED) and not x[0].startswith(('dw', 'kt-dmz', 'kt-np-87')) and not dump.get(x[0], {}).get('long') and '자전거' not in (dump.get(x[0], {}).get('kind') or '')]
    if dup: table.append(('제외', nm, '이미 있는 코스와 같은 길: %s %d%%' % (dump[dup[0][0]]['name'] if dup[0][0] in dump else LABRES[dup[0][0]][2] + '(12/2 지움)', dup[0][1]))); continue
    tok = (c.get('sigun') or '').split()
    sd = SIDO.get(tok[0]) if tok else None
    if not sd:   # 시도 이름이 없으면 가까운 다른 코스의 시도
        near = sorted((hav(c['start'], x['start']), sido_of[x['idx']]) for x in W if x['idx'] in sido_of)
        sd = near[0][1] if near else 'jeonnam'
    sido_of[c['idx']] = sd
    sgg = tok[-1] if len(tok) > 1 else (tok[0] if tok and tok[0] not in SIDO else '')
    p = json.load(open('data/walk/%s.json' % c['idx']))['p']
    why = ok(c['idx'])
    if c['idx'] in MAP_LAB and 'dw' + c['idx'][4:] not in FIXED: why.append('지도 사진 확인: ' + MAP_LAB[c['idx']])
    if c.get('fixed') and c.get('gapm', 0) > 200 and 'dw' + c['idx'][4:] not in FIXED: why.append('끊긴 묶음을 이어 붙임(틈 %dm)' % c['gapm'])   # 11/30 끊긴 묶음 고침: 이은 틈이 크면 실험실
    nm0, nm = nm, tidy(nm)
    short = re.sub(r'^\[([^\]]+)\]\s*', r'\1 ', nm).replace(' / ', ' ')   # '[서울둘레길] 20코스' → '서울둘레길 20코스'
    rows.append(['dw' + c['idx'][4:], sd, nm, short, sgg, c['len'], 1 if c['gap'] < 150 else 0, five(p), scene(nm0), 1 if why else 0, c['idx']])
    table.append(('실험실' if why else '오픈', nm, (SHORT[sd] + ' ' + sgg + ' · %.1fkm' % (c['len'] / 1000)) + (' · ' + ' / '.join(why) if why else '')))

dmz = []
for c in W:
    if c.get('kt') != 'DMZ': continue
    m = re.search(r'(\d+)(?:-(\d+))?\s*코스', c['name']);
    if not m: continue
    no = int(m.group(1)) + (int(m.group(2)) / 10 if m.group(2) else 0)
    p = json.load(open('data/walk/%s.json' % c['idx']))['p']
    why = ok(c['idx'], True, 'kt-dmz-' + str(no).replace('.', '-'))
    place = (c.get('sigun') or '').split()[-1] if c.get('sigun') and not c['sigun'].startswith('서울') else ''   # 두루누비 지역 칸이 서울로 잘못 든 우회로 2개
    nm = re.sub(r'\s+', ' ', c['name']).strip()
    dmz.append([no, nm, place, c['len'], five(p), 1 if why else 0, c['idx']])
    table.append(('실험실' if why else '오픈', nm, place + ' · %.1fkm' % (c['len'] / 1000) + (' · ' + ' / '.join(why) if why else '')))
dmz.sort()

ktadd = []
for c in W:
    if c.get('kt') == '남파랑길' and re.search(r'87\s*코스', c['name']):
        p = json.load(open('data/walk/%s.json' % c['idx']))['p']
        shutil.copy('data/walk/%s.json' % c['idx'], 'data/kt/seg/np-87.json')
        why = ok(c['idx'], True)
        if not why: ktadd.append(['kt-np', 87, c['len'], (c.get('sigun') or '완도').split()[-1], five(p), [], 0])
        table.append(('실험실' if why else '오픈', c['name'], '앱에 없던 코리아둘레길 구간' + (' · ' + ' / '.join(why) if why else '')))

js = ('/* WALK_PUB_START — tools/walk_build.py 가 만듦 (손으로 고치지 말 것) · 11/30 보스 "공공자료로 걷기·조깅 코스"\n'
      '   · WALK_OSM [id, 시도칸, 이름, 짧은이름, 시군구, 길이m, 순환, 위치5점, 장면, 실험실, 원본] · 노선 data/walk/osm-<번호>.json (오픈스트리트맵 길 관계, ODbL)\n'
      '   · WALK_DMZ [번호, 이름, 지역, 길이m, 위치5점, 실험실, 두루누비 코스번호] · 노선 data/walk/<코스번호>.json (두루누비 공식 GPX)\n'
      '   · 실험실 = 되돌림 점검·그림 지도 대조 중 하나라도 못 넘은 것 */\n'
      'KT_SEG.push(...' + json.dumps(ktadd, ensure_ascii=False, separators=(',', ':')) + ');\n'
      'const WALK_OSM = ' + json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + ';\n'
      'const WALK_DMZ = ' + json.dumps(dmz, ensure_ascii=False, separators=(',', ':')) + ';\n'
      'const WALK_SIDO = ' + json.dumps({k: [SIDO_KO.get(k, k), SHORT[k]] for k in sorted(set(r[1] for r in rows))}, ensure_ascii=False, separators=(',', ':')) + ';\n'
      '/* WALK_PUB_END */')
# 그림 지도 대조 결과를 앱 코스 id로도 남김 → 나중에 verify_courses.py 를 돌려도 같은 판정
P = json.load(open('data/route_osm_probe.json', encoding='utf-8'))
for r in rows: P[r[0]] = dict(O[r[10]], how='pbf-walk')
for r in dmz: P['kt-dmz-' + str(r[0]).replace('.', '-')] = dict(O[r[6]], how='pbf-walk')
for c in W:
    if c.get('kt') == '남파랑길' and re.search(r'87\s*코스', c['name']): P['kt-np-87'] = dict(O[c['idx']], how='pbf-walk')
json.dump(P, open('data/route_osm_probe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
src = open('index.html', encoding='utf-8').read()
a, b = src.index('/* WALK_PUB_START'), src.index('/* WALK_PUB_END */') + len('/* WALK_PUB_END */')
src = src[:a] + js + src[b:]
open('index.html', 'w', encoding='utf-8').write(src)
with open(sys.argv[1] if len(sys.argv) > 1 else '/dev/stdout', 'w', encoding='utf-8') as f:
    for t in table: f.write(' | '.join(t) + '\n')
from collections import Counter
print(Counter(t[0] for t in table), file=sys.stderr)
