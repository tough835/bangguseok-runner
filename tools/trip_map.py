#!/usr/bin/env python3
"""2027-01-02 '내 여행' 지도(🗺️) 자료 만들기 → app.html 의 TRIP_MAP 줄을 바꿔 씀.   쓰는 법: python3 tools/trip_map.py

TRIP_MAP[길] = { p: [[위도, 경도, km?]…], g: [끊긴 칸 번호…] | 1, a: 1 }
  · km  = 앱의 거점 거리(TRIP_EXTRA·TRIP_BIKE_X·landmarks)와 같은 값. 없는 점은 앱이 앞뒤 km 사이를 선 길이로 나눠 채움
  · g 1 = 실제 길 선이 없음 → 알려진 곳을 곧게 이은 점선.  g 배열 = 공식 노선이 끊긴 칸만 점선
  · a 1 = 출발·도착 지명조차 출처에 없음 → 산처럼 자리만 찍음
실제 길 선 출처(저장소 안 자료): 두루누비 코리아둘레길 GPX · 지리산둘레길 공식 GPX · 행정안전부 국토종주 자전거길 DB
곧게 이은 점: 손으로 적은 마을·고개 자리. 마을은 GeoNames와 견줌(12km 안), 산·국경은 Natural Earth·위키백과와 일부 견줌
"""
import json, math, re
KT = 'data/kt/'; B = 'data/bike/'

def km(a, b):
    r = math.pi / 180; x = (b[1] - a[1]) * r * math.cos((a[0] + b[0]) / 2 * r); y = (b[0] - a[0]) * r
    return 6371 * math.hypot(x, y)

def cum(p):
    c = [0.0]
    for a, b in zip(p, p[1:]): c.append(c[-1] + km(a, b))
    return c

def load(f): return [q[:2] for q in json.load(open(f))['p']]

def dp(p, keep, tol):   # 모양 줄이기. keep 번호는 꼭 남김
    out = set(keep); st = [(a, b) for a, b in zip(sorted(keep), sorted(keep)[1:])]
    while st:
        i, j = st.pop()
        if j - i < 2: continue
        cl = math.cos(p[i][0] * math.pi / 180); ax, ay = p[i][1] * cl, p[i][0]; dx, dy = p[j][1] * cl - ax, p[j][0] - ay; L = dx * dx + dy * dy; m, mk = 0, i
        for k in range(i + 1, j):
            x, y = p[k][1] * cl - ax, p[k][0] - ay; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0
            d = math.hypot(x - dx * t, y - dy * t) * 111.2
            if d > m: m, mk = d, k
        if m > tol: out.add(mk); st += [(i, mk), (mk, j)]
    return sorted(out)

def real(p, marks, gap=3):   # marks = [(km, 선 위 거리 km)]
    c = cum(p); at = {}
    for k, s in marks: at[min(range(len(p)), key=lambda i: abs(c[i] - s))] = k
    at[0] = marks[0][0]; at[len(p) - 1] = marks[-1][0]
    gaps = [i for i in range(1, len(p)) if c[i] - c[i - 1] > gap]
    ext = max(max(q[0] for q in p) - min(q[0] for q in p), (max(q[1] for q in p) - min(q[1] for q in p)) * .8) * 111
    ks = dp(p, {0, len(p) - 1, *at, *gaps, *[i - 1 for i in gaps]}, ext / 500)   # 300px 그림에서 0.6px
    o = {'p': [[round(p[i][0], 3), round(p[i][1], 3)] + ([round(at[i], 2)] if i in at else []) for i in ks]}
    if gaps: o['g'] = [ks.index(i) for i in gaps]
    return o

def official(f, lm, L):   # 거점의 선 위 자리 = 파일 ats (코스 길이에 맞춘 m)
    j = json.load(open(f)); p = load(f); T = cum(p)[-1]; a = j['ats']; assert len(a) == len(lm)
    return p, [(k, s / a[-1] * T) for k, s in zip(lm, a)], T

def join(ids, rev=False):
    o = []
    for i in ids: q = load(B + i + '.json'); o += q[1:] if o and km(o[-1], q[0]) < .05 else q
    return o[::-1] if rev else o

LM = {  # 앱 landmarks 의 at(km) — 첫 거점 0, 끝 거점 = 길이
 'haeparang-750k': [0, 20, 70, 110, 170, 240, 300, 370, 470, 560, 680, 750],
 'nampa-1470k': [0, 120, 260, 370, 500, 620, 880, 950, 1080, 1310, 1470],
 'seohae-1800k': [0, 170, 420, 580, 700, 880, 1150, 1350, 1650, 1800]}
M = {}
for k, f in [('haeparang-750k', 'haeparang2'), ('nampa-1470k', 'nampa2'), ('seohae-1800k', 'seohae2')]:
    p, m, _ = official(KT + f + '.json', LM[k], LM[k][-1]); M[k] = real(p, m)
# 지리산둘레길: 앱이 함양 금계(44km)부터 다시 셈 → 선도 금계에서 시작하게 돌림
p, m, T = official('data/jiri/loop2.json', [0, 15, 24, 44, 55, 67, 110, 137, 175, 215, 250, 274], 274)
c = cum(p); s0 = m[3][1]; i0 = min(range(len(p)), key=lambda i: abs(c[i] - s0)); q = p[i0:] + p[1:i0 + 1]
M['hy:jirisan-dulle-274k'] = real(q, sorted([((k - 44 + 274) % 274, (s - s0) % T) for k, s in m[:-1]]) + [(274, T)])
j = json.load(open(B + 'jeju-ring-gov.json')); T = cum(load(B + 'jeju-ring-gov.json'))[-1]
JM = [0, 26.744, 47.544, 81.616, 110.571, 123.825, 151.942, 173.535, 201.577, 211.735, 235.047]
M['jeju-ring-234k'] = real(load(B + 'jeju-ring-gov.json'), [(k, k / 235.047 * T) for k in JM])
# 국토종주: 아라 → 한강 → (광나루~팔당은 자료가 끊김 = 점선) → 남한강(탄금대까지) → 새재 → 낙동강
nh5 = load(B + 'bk-nh-05.json'); tg = load(B + 'bk-sj-01.json')[0]; nh5 = nh5[:min(range(len(nh5)), key=lambda i: km(nh5[i], tg)) + 1]
p = join(['bk-ara-01', 'bk-hg-01', 'bk-hg-02'])
p += join(['bk-nh-0%d' % i for i in range(1, 5)]) + nh5[1:] + join(['bk-sj-0%d' % i for i in range(1, 5)]) + join(['bk-nd-%02d' % i for i in range(2, 11)])
KL = [(0, [37.5574, 126.6035]), (35, [37.518, 126.945]), (85, [37.5468, 127.2414]), (110, [37.498, 127.4853]), (211, tg), (265, [36.7559, 128.0395]), (311, [36.4987, 128.2657]),
      (380, [36.2373, 128.3495]), (435, [35.842, 128.4626]), (510, [35.5907, 128.3617]), (600, [35.3157, 128.9743]), (633, [35.1085, 128.9479])]
c = cum(p); M['kukto-633k'] = real(p, [(k, c[min(range(len(p)), key=lambda i: km(p[i], q))]) for k, q in KL], 5)
def river(ids, L, mid=(), rev=False):
    p = join(ids, rev); c = cum(p); return real(p, [(0, 0)] + [(k, c[min(range(len(p)), key=lambda i: km(p[i], q))]) for k, q in mid] + [(L, c[-1])], 5)
M['b:nakdong'] = river(['bk-nd-%02d' % i for i in range(1, 11)], 385)
M['b:seomjin'] = river(['bk-sm-0%d' % i for i in range(1, 8)], 149)
M['b:geum'] = river(['bk-gg-0%d' % i for i in range(1, 6)], 146)
M['b:yeongsan'] = river(['bk-ys-0%d' % i for i in range(1, 6)], 133, [(51, [35.0654, 126.7615])])
M['b:ocheon'] = river(['bk-oc-0%d' % i for i in range(1, 5)], 105)
M['b:gangwon-east-coast'] = river(['bk-ea-%02d' % i for i in range(1, 11)], 242, rev=True)

A = {
 'whw-154k': '밀가이,55.942,-4.317,0;드라이먼,56.064,-4.453,19.0;로몬드호 로워데넌,56.152,-4.64,43.0;틴드럼,56.435,-4.712,85.0;글렌코,56.655,-4.852,115.0;킨로클레븐,56.713,-4.967,130.0;포트윌리엄 · 벤네비스,56.819,-5.105,154.0',
 'tmb-170k': '레우슈,45.89,6.8,0;레콩타민,45.82,6.73,20.0;세뉴 고개,45.75,6.81,50.0;쿠르마예르,45.79,6.97,70.0;페레 고개,45.88,7.12,100.0;샹페 호수,46.03,7.11,120.0;샤모니,45.92,6.87,160.0;레우슈,45.889,6.801,170.0',
 'camino-780k': '생장피에드포르,43.163,-1.237,0;팜플로나,42.8125,-1.6458,65.0;로그로뇨,42.465,-2.445,155.0;부르고스,42.3439,-3.6969,275.0;레온,42.5987,-5.5671,455.0;폰페라다,42.546,-6.598,565.0;사리아,42.78,-7.414,665.0;산티아고 데 콤포스텔라 대성당,42.8806,-8.5446,780.0',
 'shikoku-1200k': '1번 료젠지,34.16,134.5,0;23번 야쿠오지,33.73,134.53,200.0;무로토곶,33.248,134.177,280.0;고치,33.56,133.53,400.0;아시즈리곶,32.722,133.02,640.0;우와지마,33.22,132.56,750.0;마쓰야마 이시테지,33.847,132.796,900.0;88번 오쿠보지,34.2,134.22,1150.0;1번 료젠지,34.159,134.501,1200.0',
 'x:at': 'Springer Mountain,34.6267,-84.1936,0;NC line,34.99,-83.56,123;Fontana Dam/TN line,35.53,-83.74,277;Hot Springs,35.893,-82.829;Damascus,36.636,-81.783,740;Pearisburg,37.327,-80.735;Daleville,37.41,-79.91;Waynesboro,38.068,-78.89;Harpers Ferry,39.325,-77.735,1626;Maryland,39.335,-77.72,1630;Pen Mar,39.72,-77.51,1695;Duncannon,40.39,-77.03;Port Clinton,40.58,-76.03;Delaware Water Gap,40.979,-75.138,2065;NY line,41.19,-74.32,2181;CT line,41.64,-73.52,2323;MA line,42.05,-73.44,2406;VT line,42.745,-73.155,2552;Hanover,43.702,-72.289,2792;Gorham,44.39,-71.17;Maine line,44.48,-71.02,3051;Monson,45.287,-69.50;Katahdin,45.9044,-68.9213,3537',
 'x:pct': 'Campo,32.5897,-116.4669,0;Idyllwild,33.74,-116.72;Big Bear,34.24,-116.91;Wrightwood,34.36,-117.63;Agua Dulce,34.496,-118.325;Tehachapi,35.13,-118.45;Kennedy Meadows,36.02,-118.13;Mammoth Lakes,37.65,-118.97;Tuolumne Meadows,37.873,-119.36;South Lake Tahoe,38.94,-119.98;Sierra City,39.566,-120.63;Belden,40.006,-121.25;Burney,40.88,-121.67;Dunsmuir,41.21,-122.27;Etna,41.457,-122.895;Seiad Valley,41.84,-123.19;Ashland,42.19,-122.71;Crater Lake,42.94,-122.11;McKenzie Pass,44.26,-121.81;Cascade Locks,45.67,-121.89;White Pass,46.638,-121.39;Snoqualmie Pass,47.42,-121.41;Stevens Pass,47.746,-121.089;Stehekin,48.31,-120.66;Canada,49.0,-120.80,4265',
 'x:pennine': 'Edale,53.369,-1.816,0;Crowden,53.489,-1.897,26;Hebden Bridge,53.74,-2.01;Malham,54.06,-2.15;Horton in Ribblesdale,54.148,-2.296;Hawes,54.30,-2.196;Middleton in Teesdale,54.625,-2.08;Dufton,54.62,-2.48;Alston,54.81,-2.44;Bellingham,55.144,-2.256;Byrness,55.315,-2.36,388;Kirk Yetholm,55.547,-2.276,431',
 'x:kungs': 'Abisko,68.35,18.83,0;Saltoluokta,67.394,18.52;Kvikkjokk,66.953,17.72;Jakkvik,66.386,16.97;Ammarnas,65.96,16.21;Hemavan,65.82,15.09,450',
 'x:jordan': 'Umm Qais,32.655,35.685,0;Ajloun,32.333,35.752;As-Salt,32.04,35.727;Karak,31.18,35.70;Dana,30.675,35.61;Petra|Wadi Musa,30.32,35.48;Wadi Rum,29.576,35.42;Aqaba,29.53,35.006,650',
 'x:int': 'Hermon,33.30,35.77,0;Tiberias,32.79,35.53;Nazareth,32.70,35.30;Zikhron Yaakov,32.57,34.95;Tel Aviv,32.09,34.78;Latrun,31.84,34.98;Arad,31.26,35.21;Mitzpe Ramon,30.61,34.80;Eilat,29.56,34.95,1000',
 'x:michinoku': 'Hachinohe,40.539,141.557,0;Kuji,40.19,141.776;Miyako,39.64,141.957;Kamaishi,39.276,141.886;Kesennuma,38.908,141.57;Ishinomaki,38.434,141.303;Shiogama,38.314,141.02;Soma,37.797,140.92,1025',
 'x:lycian': 'Oludeniz,36.573,29.14,0;Patara,36.26,29.314;Kas,36.20,29.64;Demre,36.244,29.985;Finike,36.30,30.145;Cirali,36.41,30.47;Kemer,36.60,30.56;Geyikbayiri,36.87,30.47,760',
 'x:nakasendo': 'Nihonbashi,35.684,139.774,0;Takasaki,36.32,139.01;Karuizawa,36.35,138.635;Shimosuwa,36.07,138.08;Shiojiri,36.115,137.953;Kiso-Fukushima,35.84,137.69;Nakatsugawa,35.488,137.50;Gifu,35.42,136.76;Sekigahara,35.365,136.467;Kusatsu,35.02,135.96;Sanjo Ohashi,35.009,135.772,534',
 'x:swcp': "Minehead,51.204,-3.48,0;Ilfracombe,51.21,-4.12;Bude,50.83,-4.55;Newquay,50.415,-5.08;St Ives,50.21,-5.48;Land's End,50.066,-5.715;Lizard,49.96,-5.206;Falmouth,50.15,-5.07;Plymouth,50.37,-4.14;Salcombe,50.237,-3.77;Exmouth,50.62,-3.41;Lyme Regis,50.725,-2.937;Weymouth,50.61,-2.455;South Haven Point,50.679,-1.949,1014",
 'x:gr20': 'Calenzana,42.508,8.855,0;Haut Asco,42.40,8.92;Vergio,42.29,8.90;Vizzavona,42.128,9.132;Bavella,41.796,9.224;Conca,41.735,9.333,180',
 'x:offa': 'Sedbury Cliffs,51.628,-2.649,0;Monmouth,51.81,-2.715;Hay-on-Wye,52.074,-3.126;Knighton,52.344,-3.05;Montgomery,52.56,-3.15;Welshpool,52.66,-3.147;Llangollen,52.97,-3.17;Prestatyn,53.337,-3.408,285',
 'x:rhein': 'Wiesbaden,50.08,8.24,0;Rudesheim,49.979,7.92;Sankt Goarshausen,50.155,7.715;Lahnstein,50.31,7.61;Linz am Rhein,50.568,7.285;Bonn,50.735,7.10,320',
 'x:hadrian': 'Wallsend,54.99,-1.53,0;Chollerford,55.03,-2.125;Housesteads,55.01,-2.33;Gilsland,54.99,-2.57;Carlisle,54.895,-2.935;Bowness,54.953,-3.214,135',
 'x:cdt': 'Crazy Cook,31.497,-108.209,0;Silver City,32.77,-108.28;Grants,35.147,-107.85;Cuba,36.02,-106.96;Chama,36.90,-106.58;Monarch Pass,38.497,-106.325;Grand Lake,40.25,-105.82;Steamboat Springs,40.485,-106.83;Rawlins,41.79,-107.24;South Pass,42.37,-108.91;Togwotee Pass,43.75,-110.07;Old Faithful,44.46,-110.83;Lima,44.637,-112.59;Butte,46.0,-112.53;MacDonald Pass,46.56,-112.31;Marias Pass,48.318,-113.352;Canada,49.0,-113.66,4989',
 'x:jmt': 'Happy Isles,37.732,-119.558,0;Tuolumne Meadows,37.873,-119.36;Reds Meadow,37.618,-119.075;Muir Pass,37.112,-118.67;Forester Pass,36.694,-118.372;Whitney,36.5786,-118.292,340',
 'x:long': 'MA line,42.745,-73.155,0;Manchester|Manchester Center,43.163,-73.07;Killington,43.605,-72.82;Camels Hump,44.32,-72.886;Mansfield,44.544,-72.814;Jay Peak,44.924,-72.526;Canada,45.015,-72.50,438',
 'x:azt': 'Coronado,31.334,-110.283,0;Patagonia,31.54,-110.756;Colossal Cave,32.06,-110.63;Oracle,32.61,-110.77;Superior,33.29,-111.10;Roosevelt,33.67,-111.15;Pine,34.384,-111.455;Flagstaff,35.198,-111.65;Grand Canyon Village,36.054,-112.14;Utah line,37.001,-112.035,1287',
 'x:crica': 'Parismina,10.31,-83.35,0;Turrialba,9.905,-83.683;Orosi,9.80,-83.855;San Pablo,9.68,-84.04;Quepos,9.43,-84.16,280',
 'x:estrada': 'Diamantina,-18.245,-43.60,0;Serro,-18.605,-43.379;Conceicao do Mato Dentro,-19.037,-43.425;Ouro Preto,-20.386,-43.504;Sao Joao del Rei,-21.136,-44.262;Juiz de Fora,-21.76,-43.35;Petropolis,-22.505,-43.18;Rio de Janeiro,-22.9,-43.2,1630',
 'x:fe': 'Aguas da Prata,-21.937,-46.717,0;Andradas,-22.068,-46.569;Ouro Fino,-22.283,-46.369;Borda da Mata,-22.274,-46.165;Paraisopolis,-22.554,-45.78;Campos do Jordao,-22.739,-45.591;Pindamonhangaba,-22.924,-45.461;Aparecida,-22.847,-45.23,497',
 'x:transc': 'Guaratiba,-23.066,-43.568,0;Pedra Branca,-22.932,-43.474;Tijuca,-22.943,-43.285;Corcovado,-22.952,-43.2105;Urca,-22.951,-43.165,180',
 'x:congo': 'Gisenyi,-1.7028,29.2564,0;Kibuye,-2.06,29.348;Cyangugu,-2.4846,28.907,227',
 'x:sinai': 'Ras Shetan,29.12,34.68,0;Saint Catherine,28.556,33.976;Serabit,29.036,33.459,550',
 'x:redsea': 'Red Sea Mts,27.0,33.45,0',
 'x:amatola': "King William's Town,-32.88,27.39,0;Maden Dam,-32.74,27.30;Hogsback,-32.59,26.93,100",
 'x:teararoa': 'Cape Reinga,-34.426,172.677,0;Kaitaia,-35.11,173.26;Kerikeri,-35.227,173.947;Whangarei,-35.72,174.32;Auckland,-36.85,174.76;Hamilton,-37.787,175.28;Te Kuiti,-38.333,175.165;Taumarunui,-38.883,175.26;Wanganui|Whanganui,-39.93,175.05;Palmerston North,-40.356,175.61;Wellington,-41.286,174.776;Ship Cove,-41.09,174.24;Havelock,-41.28,173.77;St Arnaud,-41.80,172.845;Arthurs Pass,-42.94,171.56;Lake Tekapo,-44.0,170.48;Wanaka,-44.70,169.13;Queenstown,-45.03,168.66;Te Anau,-45.41,167.72;Invercargill,-46.41,168.35;Bluff,-46.60,168.34,3000',
 'x:bibb': 'Kalamunda,-31.974,116.058,0;Dwellingup,-32.715,116.065;Collie,-33.36,116.156;Balingup,-33.785,115.98;Pemberton,-34.445,116.034;Northcliffe,-34.63,116.12;Walpole,-34.977,116.73;Denmark,-34.96,117.353;Albany,-35.027,117.884,1003',
 'x:lara': 'Telegraph Station,-23.67,133.886,0;Simpsons Gap,-23.68,133.717;Standley Chasm,-23.722,133.469;Ellery Creek,-23.78,133.07;Ormiston Gorge,-23.63,132.727;Mount Sonder,-23.58,132.57,230',
 'x:heysen': 'Cape Jervis,-35.607,138.105,0;Victor Harbor,-35.55,138.62;Mount Lofty,-34.975,138.708;Tanunda,-34.523,138.96;Burra,-33.67,138.935;Crystal Brook,-33.35,138.21;Melrose,-32.826,138.187;Quorn,-32.346,138.04;Hawker,-31.888,138.42;Wilpena,-31.53,138.605;Parachilna Gorge,-31.13,138.54,1200',
 'x:aawt': 'Walhalla,-37.943,146.45,0;Mount Hotham,-36.98,147.13;Falls Creek,-36.865,147.28;Thredbo,-36.505,148.305;Kiandra,-35.875,148.50;Tharwa,-35.51,149.07,650',
 'x:gow': 'Apollo Bay,-38.757,143.67,0;Cape Otway,-38.857,143.512;Princetown,-38.69,143.157;Twelve Apostles,-38.666,143.104,100',
 'b:taiwan-no1': 'Songshan,25.049,121.578,0;Hsinchu,24.80,120.97;Taichung,24.15,120.68;Chiayi,23.48,120.45;Tainan,22.99,120.21;Kaohsiung,22.63,120.30;Shouka,22.24,120.83;Taitung,22.76,121.14;Yuli,23.33,121.31;Hualien,23.98,121.60;Suao,24.596,121.85;Yilan,24.757,121.75;Fulong,25.016,121.94;Songshan,25.049,121.578,968',
 'b:eurovelo6': 'Saint-Brevin-les-Pins,47.246,-2.166,0;Nantes,47.218,-1.553;Angers,47.47,-0.55;Tours,47.394,0.685;Orleans,47.90,1.909;Nevers,46.99,3.16;Chalon-sur-Saone,46.78,4.85;Besancon,47.24,6.02;Mulhouse,47.75,7.34;Basel,47.56,7.59;Schaffhausen,47.70,8.64;Tuttlingen,47.985,8.82;Ulm,48.40,9.99;Regensburg,49.015,12.10;Passau,48.57,13.46;Linz,48.306,14.286;Vienna,48.208,16.37;Bratislava,48.146,17.107;Budapest,47.498,19.04;Baja,46.18,18.95;Novi Sad,45.25,19.84;Belgrade,44.80,20.47;Drobeta-Turnu Severin,44.63,22.66;Giurgiu,43.90,25.97;Calarasi,44.2,27.33;Constanta,44.18,28.634,4450',
 'b:loire-a-velo': 'Cuffy,46.965,3.05,0;Gien,47.69,2.63;Orleans,47.90,1.909;Blois,47.586,1.335;Tours,47.394,0.685;Saumur,47.26,-0.078;Angers,47.47,-0.55;Nantes,47.218,-1.553;Saint-Brevin-les-Pins,47.246,-2.166,900',
 'b:danube-passau-vienna': 'Passau,48.57,13.46,0;Linz,48.306,14.286;Grein,48.228,14.85;Melk,48.227,15.33;Krems,48.41,15.61;Tulln,48.33,16.05;Vienna,48.208,16.37,335',
 'b:rhine-ev15': 'Andermatt,46.636,8.594,0;Chur,46.85,9.53;Konstanz,47.66,9.175;Schaffhausen,47.70,8.64;Basel,47.56,7.59;Strasbourg,48.58,7.745;Speyer,49.32,8.43;Mainz,49.98,8.27;Koblenz,50.355,7.59;Koeln|Cologne|Köln,50.936,6.96;Dusseldorf,51.225,6.776;Arnhem,51.985,5.90;Rotterdam,51.92,4.48;Hoek van Holland,51.98,4.13,1233',
 'b:via-claudia-augusta': 'Donauworth,48.718,10.777,0;Augsburg,48.371,10.898;Landsberg,48.05,10.88;Fussen,47.57,10.70;Imst,47.245,10.74;Landeck,47.14,10.566;Merano,46.67,11.16;Bolzano,46.49,11.354;Trento,46.067,11.12;Feltre,46.02,11.91;Treviso,45.666,12.245;Venice,45.438,12.327,902',
 'b:transamerica': 'Astoria,46.188,-123.83,0;Eugene,44.05,-123.09;Baker City,44.77,-117.83;Missoula,46.87,-113.99;West Yellowstone,44.66,-111.10;Rawlins,41.79,-107.24;Breckenridge,39.48,-106.04;Pueblo,38.25,-104.61;Newton,38.047,-97.345;Farmington,37.78,-90.42;Carbondale,37.727,-89.217;Berea,37.57,-84.296;Damascus,36.634,-81.785;Charlottesville,38.03,-78.48;Richmond,37.55,-77.46;Yorktown,37.238,-76.51,6804',
 'b:great-divide': 'Jasper,52.873,-118.08,0;Banff,51.178,-115.57;Fernie,49.504,-115.06;Whitefish,48.41,-114.34;Helena,46.59,-112.04;Butte,46.0,-112.53;Lima,44.637,-112.59;Pinedale,42.866,-109.86;Rawlins,41.79,-107.24;Steamboat Springs,40.485,-106.83;Salida,38.53,-106.0;Del Norte,37.68,-106.35;Cuba,36.02,-106.96;Grants,35.147,-107.85;Silver City,32.77,-108.28;Antelope Wells,31.335,-108.53,4963',
 'b:pacific-coast': 'Vancouver,49.25,-123.12,0;Bellingham,48.76,-122.49;Bremerton,47.567,-122.63;Astoria,46.188,-123.83,665;Newport,44.64,-124.05;Coos Bay,43.37,-124.22;Crescent City,41.756,-124.20;Eureka,40.80,-124.16;Fort Bragg,39.445,-123.805;San Francisco,37.775,-122.42,1978;Monterey,36.60,-121.89;San Luis Obispo,35.28,-120.66;Santa Barbara,34.42,-119.70;Santa Monica,34.02,-118.49;San Diego,32.72,-117.16;Imperial Beach,32.584,-117.113,2945',
 'b:katy-trail': 'Machens,38.90,-90.33,0;Saint Charles|St. Charles,38.784,-90.48;Hermann,38.70,-91.437;Jefferson City,38.577,-92.17;Boonville,38.97,-92.74;Sedalia,38.70,-93.23;Clinton,38.369,-93.778,386',
 'b:carretera-austral': "Puerto Montt,-41.47,-72.94,0;Hornopiren,-41.96,-72.43,110;Chaiten,-42.916,-72.71;Coyhaique,-45.575,-72.066;Cochrane,-47.25,-72.57;Villa O'Higgins,-48.468,-72.56,1240",
 'b:cape-town-cycle-tour': "Cape Town,-33.925,18.424,0;Muizenberg,-34.106,18.47;Simon's Town,-34.19,18.43;Smitswinkel,-34.265,18.465;Scarborough,-34.20,18.372;Noordhoek,-34.10,18.365;Hout Bay,-34.045,18.36;Camps Bay,-33.95,18.38;Green Point,-33.905,18.405,109",
 'b:otago-rail-trail': 'Clyde,-45.188,169.317,0;Alexandra,-45.249,169.38;Omakau,-45.10,169.60;Ranfurly,-45.13,170.10;Middlemarch,-45.51,170.12,150',
 'b:munda-biddi': 'Mundaring,-31.90,116.17,0;Dwellingup,-32.715,116.065;Collie,-33.36,116.156;Nannup,-33.98,115.765;Manjimup,-34.24,116.146;Northcliffe,-34.63,116.12;Walpole,-34.977,116.73;Denmark,-34.96,117.353;Albany,-35.027,117.884,1000',
 'jeju-olle-437k': 'Siheung,33.482,126.89,0;Gwangchigi,33.452,126.925,19.863;Pyoseon,33.326,126.84,59.59;Soesokkak,33.252,126.623,112.56;Oedolgae,33.24,126.545,125.803;Songaksan,33.20,126.29,198.636;Hallim,33.395,126.24,264.848;Jeju,33.515,126.52,350.924;Jocheon,33.543,126.67,397.272;Jongdal,33.50,126.91,437',
}
for k, s in A.items():
    o = []
    for t in s.split(';'): f = t.split(','); o.append([round(float(f[1]), 3), round(float(f[2]), 3)] + ([float(f[3])] if len(f) > 3 else []))
    M[k] = {'p': o, 'g': 1}
M['x:redsea'] = {'p': M['x:redsea']['p'], 'a': 1}   # 출처에 출발·도착 지명이 없음(후르가다 서쪽 산지)
PEAK = {'seoraksan': (38.119, 128.465), 'jirisan': (35.337, 127.731), 'hallasan': (33.362, 126.529), 'baekdusan': (41.993, 128.077), 'fuji': (35.361, 138.727), 'yushan': (23.470, 120.957),
 'kinabalu': (6.075, 116.558), 'everest': (27.988, 86.925), 'jungfrau': (46.537, 7.963), 'matterhorn': (45.976, 7.659), 'mont-blanc': (45.833, 6.865), 'elbrus': (43.355, 42.439), 'kilimanjaro': (-3.076, 37.353),
 'aconcagua': (-32.653, -70.011), 'denali': (63.069, -151.007), 'vinson': (-78.526, -85.617), 'kosciuszko': (-36.456, 148.263)}
for k, v in PEAK.items(): M['m:' + k] = {'p': [list(v)], 'a': 1}
if __name__ == '__main__':
    js = json.dumps(M, separators=(',', ':')).replace('.0,', ',').replace('.0]', ']')
    s = open('app.html', encoding='utf-8').read(); s2, n = re.subn(r'(?m)^const TRIP_MAP = .*$', lambda _: 'const TRIP_MAP = ' + js + ';', s); assert n == 1
    open('app.html', 'w', encoding='utf-8').write(s2); print(len(M), '길', len(js), '바이트'); print({k: (len(v['p']), v.get('g')) for k, v in M.items() if v.get('g') != 1 and not v.get('a')})
