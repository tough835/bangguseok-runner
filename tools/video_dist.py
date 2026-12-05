#!/usr/bin/env python3
"""코스 영상 '거리표' 만들기 — 영상 몇 초 장면이 코스 몇 m 지점인지 [[영상초, 코스m], ...]
(12/5 보스 '영상을 시간 대신 거리 기준으로 재생' — 앱 index.html 의 video.dist 에 그대로 붙임)

앱은 이 표로 '지금 내가 간 코스 m' → '맞는 영상 초'를 찾아 영상을 맞춤.
안 찍힌 길(조각 사이)은 같은 영상초에 m만 다른 두 점으로 적음 → 앱은 그 길을 지나는 동안 영상을 멈춰 기다림.

쓰는 법 (파이썬 3.8+, 고프로 모드만 ffmpeg/ffprobe 필요)

 1) 고프로 (권장 — 영상 파일 안에 GPS가 초마다 18번 기록됨)
    python tools/video_dist.py gopro GX010001.MP4 GX020001.MP4 --course data/route/sangnim-gps2.json --length 2380
    · 여러 파일 = 이어 붙인 순서대로 (이은 영상에서 각 파일이 차례로 이어진다고 봄)
    · --cut-head 5 : 이은 영상 앞 5초를 잘라냈으면

 2) GPX 기록 + 영상 찍은 시각 (폰·다른 카메라 + 운동 앱 GPS 기록)
    python tools/video_dist.py gpx 걷기.gpx --timeline out/timeline.json --course data/route/sangnim-gps2.json --length 2380 --tz 9
    · timeline.json = 상림 영상 도구(run.py)가 만든 것 (조각마다 이은 영상 몇 초·찍은 시각)
    · timeline 대신 --start "2026-11-21 10:39:44" : 영상 한 편을 끊지 않고 찍었을 때 첫 장면 시각
    · --shift 3 : 카메라 시계가 GPS보다 3초 빠르면

 3) 조각 시각만 있을 때 (지금 상림 — 조각 안은 같은 속도로 걸었다고 봄, 정밀도 낮음)
    python tools/video_dist.py clips 재생목록_영상목록.tsv --length 2380 --walk-start 10:39:44 --walk-end 11:15:36 --vstarts 0,120,...,1726
    · tsv = 촬영시각(HHMMSS)·길이(초) 칸 · 3초 미만·같은 시각 중복은 run.py처럼 뺌

결과: --out 파일(기본 out_dist.json)에 {dist, ...} + 화면에 앱에 붙일 'dist: [...]' 한 줄
"""
import argparse, bisect, datetime as dt, json, math, os, re, struct, subprocess, sys
import xml.etree.ElementTree as ET

R = 6371008.8


# ---------- 코스 선 위에 올리기 ----------
def load_course(path):
    j = json.load(open(path, encoding='utf-8'))
    p = j['p'] if isinstance(j, dict) else j
    return [(float(a[0]), float(a[1])) for a in p]


class Line:
    """코스 선: 위경도 → 평면(m) → 선 위 몇 m 인지(투영)"""
    def __init__(self, pts, length=None):
        self.lat0 = sum(a for a, _ in pts) / len(pts)
        self.k = math.cos(math.radians(self.lat0))
        self.xy = [self.to_xy(a, b) for a, b in pts]
        self.cum = [0.0]
        for (x0, y0), (x1, y1) in zip(self.xy, self.xy[1:]):
            self.cum.append(self.cum[-1] + math.hypot(x1 - x0, y1 - y0))
        self.geo = self.cum[-1]
        self.scale = (length / self.geo) if length else 1.0   # 앱 코스 길이(lengthM)에 맞춤
        self.loop = math.hypot(self.xy[0][0] - self.xy[-1][0], self.xy[0][1] - self.xy[-1][1]) < 30

    def to_xy(self, lat, lon):
        return (math.radians(lon) * R * self.k, math.radians(lat) * R)

    def project(self, lat, lon, near=None, win=250.0):
        """가장 가까운 선 위 지점 (코스 m, 떨어진 거리 m). near = 앞 점의 m → 그 근처(±win)에서만 찾음 (한 바퀴 코스에서 출발·도착이 섞이지 않게)"""
        x, y = self.to_xy(lat, lon)
        best = (1e18, 0.0)
        for i in range(len(self.xy) - 1):
            if near is not None:
                a, b = self.cum[i], self.cum[i + 1]
                g = near / self.scale
                if b < g - win or a > g + win * 2:
                    continue
            (x0, y0), (x1, y1) = self.xy[i], self.xy[i + 1]
            dx, dy = x1 - x0, y1 - y0
            L2 = dx * dx + dy * dy
            t = 0 if L2 == 0 else max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / L2))
            px, py = x0 + dx * t, y0 + dy * t
            d = math.hypot(x - px, y - py)
            if d < best[0]:
                best = (d, self.cum[i] + math.sqrt(L2) * t)
        if best[0] > 1e17:
            return self.project(lat, lon, None)
        return best[1] * self.scale, best[0]


def track_to_m(line, samples, start_m=None):
    """samples = [(영상초, lat, lon), ...] 시간순 → [(영상초, 코스m)] (뒤로 가지 않게)"""
    out, near = [], start_m
    for t, la, lo in samples:
        m, d = line.project(la, lo, near)
        if d > 60:          # 코스에서 60m 넘게 벗어난 점(GPS 튐)은 버림
            continue
        if near is not None and line.loop and m < near - line.geo * line.scale * 0.5:
            m += line.geo * line.scale   # 한 바퀴 넘김
        out.append((t, m)); near = m
    return out


def clean(pts, med=5):
    """흔들림 다듬기: 가운데값 거르기 → 뒤로 안 가게(누적 최대)"""
    if not pts:
        return pts
    ms = [m for _, m in pts]
    h = med // 2
    sm = []
    for i in range(len(ms)):
        k = min(h, i, len(ms) - 1 - i)   # 끝에선 창을 양쪽 같게 줄임 (치우침 없게)
        w = sorted(ms[i - k:i + k + 1]); sm.append(w[len(w) // 2])
    out, top = [], -1e18
    for (t, _), m in zip(pts, sm):
        top = max(top, m); out.append((t, top))
    return out


def thin(pts, tol=1.0):
    """직선으로 이어도 tol(m) 안 틀리는 점은 뺌 (Douglas-Peucker) — 표 크기 줄이기"""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop()
        (t0, m0), (t1, m1) = pts[a], pts[b]
        worst, wi = 0, -1
        for i in range(a + 1, b):
            t, m = pts[i]
            mm = m0 if t1 == t0 else m0 + (m1 - m0) * (t - t0) / (t1 - t0)
            if abs(m - mm) > worst:
                worst, wi = abs(m - mm), i
        if worst > tol:
            keep[wi] = True; st += [(a, wi), (wi, b)]
    return [p for p, k in zip(pts, keep) if k]


def join_parts(parts, length=None):
    """조각별 [(영상초, m)] 들을 하나로. 조각 사이 안 찍힌 길은 '같은 초·다른 m' 두 점이 됨"""
    out = []
    for seg in parts:
        if not seg:
            continue
        if out:
            t0, m0 = seg[0]
            if m0 < out[-1][1]:   # 다음 조각이 앞 조각 끝보다 뒤 m 이면 안 됨 → 앞 조각 끝에 맞춤
                seg = [(t, max(m, out[-1][1])) for t, m in seg]
            if seg[0][0] > out[-1][0] and seg[0][1] > out[-1][1] + 3:
                out.append((seg[0][0], out[-1][1]))   # 이음매: 앞 조각 끝 m 그대로 다음 조각 첫 초까지
            elif seg[0][0] < out[-1][0]:
                seg = [(max(t, out[-1][0]), m) for t, m in seg]
        out += seg
    res = []
    for t, m in out:
        t, m = round(t, 1), round(m, 0 if (length or 0) > 3000 else 1)
        if res and t == res[-1][0] and m == res[-1][1]:
            continue
        res.append((t, m))
    return res


# ---------- 1) 고프로 GPMF ----------
def ffprobe_json(args):
    return json.loads(subprocess.run(['ffprobe', '-v', 'error', '-of', 'json'] + args, capture_output=True, check=True).stdout)


def gpmf_klv(buf):
    """GPMF 읽기: (열쇠, 형식, 크기, 반복, 값바이트) — 형식 0 = 안에 또 묶음"""
    i, n = 0, len(buf)
    while i + 8 <= n:
        key = buf[i:i + 4].decode('latin1'); typ = chr(buf[i + 4]); size = buf[i + 5]; rep = struct.unpack('>H', buf[i + 6:i + 8])[0]
        ln = size * rep; body = buf[i + 8:i + 8 + ln]
        yield key, typ, size, rep, body
        i += 8 + ((ln + 3) & ~3)


FMT = {'b': 'b', 'B': 'B', 's': 'h', 'S': 'H', 'l': 'i', 'L': 'I', 'f': 'f', 'd': 'd', 'j': 'q', 'J': 'Q'}


def gpmf_vals(typ, size, rep, body):
    if typ == 'c':
        return body.decode('latin1').rstrip('\0')
    if typ == 'U':
        return body[:16].decode('latin1')
    if typ == '?':   # 섞인 형식 (GPS9) — TYPE 열쇠로 알려 줌, 여기선 따로 처리
        return body
    f = FMT.get(typ)
    if not f:
        return None
    k = struct.calcsize(f); per = size // k
    vals = list(struct.unpack('>' + f * (per * rep), body[:k * per * rep]))
    return [vals[j * per:(j + 1) * per] for j in range(rep)]


def gpmf_gps(payload):
    """한 묶음(약 1초)에서 GPS 점들 → [(lat, lon, 정확도ok)]"""
    pts = []
    def walk(buf, ctx):
        scal, typ_desc = ctx.get('SCAL'), ctx.get('TYPE')
        for key, typ, size, rep, body in gpmf_klv(buf):
            if typ == '\0':
                walk(body, dict(ctx)); continue
            if key == 'SCAL':
                v = gpmf_vals(typ, size, rep, body); ctx['SCAL'] = [x[0] for x in v] if v and len(v) > 1 else (v[0] if v else None)
            elif key == 'TYPE':
                ctx['TYPE'] = body[:size * rep].decode('latin1')
            elif key == 'GPSF':
                ctx['FIX'] = gpmf_vals(typ, size, rep, body)[0][0]
            elif key == 'GPSP':
                ctx['DOP'] = gpmf_vals(typ, size, rep, body)[0][0]
            elif key == 'GPS5':
                sc = ctx.get('SCAL') or [1] * 5
                for v in gpmf_vals(typ, size, rep, body):
                    ok = ctx.get('FIX', 3) >= 2 and ctx.get('DOP', 0) < 1000
                    pts.append((v[0] / sc[0], v[1] / sc[1], ok))
            elif key == 'GPS9' and ctx.get('TYPE'):
                sc = ctx.get('SCAL') or [1] * 9
                fm = '>' + ''.join(FMT[c] for c in ctx['TYPE'])
                k = struct.calcsize(fm)
                for j in range(rep):
                    v = struct.unpack(fm, body[j * k:(j + 1) * k])
                    fix = v[8] / sc[8] if len(v) > 8 else 3
                    pts.append((v[0] / sc[0], v[1] / sc[1], fix >= 2))
    walk(payload, {})
    return pts


def gopro_samples(path):
    """고프로 파일 → [(파일 안 초, lat, lon)]"""
    info = ffprobe_json(['-show_streams', path])
    idx = next((s['index'] for s in info['streams'] if s.get('codec_tag_string') == 'gpmd'), None)
    if idx is None:
        sys.exit(f'{path}: 고프로 GPS 기록(gpmd)이 없어요. GPS를 켜고 찍었는지 확인')
    pk = ffprobe_json(['-select_streams', str(idx), '-show_packets', '-show_entries', 'packet=pts_time,duration_time,pos,size', path])['packets']
    out = []
    with open(path, 'rb') as f:
        for p in pk:
            f.seek(int(p['pos'])); buf = f.read(int(p['size']))
            g = [x for x in gpmf_gps(buf)]
            t0 = float(p.get('pts_time', 0)); d = float(p.get('duration_time', 1.0))
            for j, (la, lo, ok) in enumerate(g):
                if ok:
                    out.append((t0 + d * j / max(1, len(g)), la, lo))
    return out


def media_dur(path):
    return float(ffprobe_json(['-show_format', path])['format']['duration'])


# ---------- 2) GPX ----------
def read_gpx(path):
    ns = {'g': 'http://www.topografix.com/GPX/1/1'}
    root = ET.parse(path).getroot()
    tag = root.tag.split('}')[0] + '}' if '}' in root.tag else ''
    pts = []
    for p in root.iter(tag + 'trkpt'):
        tm = p.find(tag + 'time')
        if tm is None:
            continue
        s = tm.text.strip().replace('Z', '+00:00')
        t = dt.datetime.fromisoformat(s)
        if t.tzinfo is None:
            t = t.replace(tzinfo=dt.timezone.utc)
        pts.append((t.timestamp(), float(p.get('lat')), float(p.get('lon'))))
    pts.sort()
    if len(pts) < 2:
        sys.exit('GPX에 시각이 있는 점이 없어요 (운동 앱에서 GPX로 내보낼 때 시각 포함인지 확인)')
    return pts


def gpx_at(pts, ts):
    """시각 ts의 위치 (앞뒤 점 사이를 이음)"""
    tt = [p[0] for p in pts]
    if ts == tt[0]:
        return pts[0][1], pts[0][2]
    i = bisect.bisect_left(tt, ts)
    if i <= 0 or i >= len(pts):
        return None
    (t0, a0, b0), (t1, a1, b1) = pts[i - 1], pts[i]
    if t1 - t0 > 30:   # 기록이 30초 넘게 끊긴 곳은 믿지 않음
        return None
    k = (ts - t0) / (t1 - t0)
    return a0 + (a1 - a0) * k, b0 + (b1 - b0) * k


def local_ts(s, tz):
    s = s.strip().replace('T', ' ')
    t = dt.datetime.fromisoformat(s)
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone(dt.timedelta(hours=tz)))
    return t.timestamp()


# ---------- 3) 조각 시각 ----------
def read_tsv(path, skip_short=3):
    seen, out = set(), []
    for ln in open(path, encoding='utf-8'):
        c = ln.rstrip('\n').split('\t')
        if not c or not re.fullmatch(r'\d{6}', c[0].strip()):
            continue
        hms, d = c[0].strip(), float(c[1])
        if hms in seen or d < skip_short:
            continue
        seen.add(hms); out.append((hms, d))
    return out


def hms_sec(s):
    s = s.replace(':', '')
    return int(s[:2]) * 3600 + int(s[2:4]) * 60 + int(s[4:6])


def main():
    ap = argparse.ArgumentParser(description='코스 영상 거리표 만들기', formatter_class=argparse.RawDescriptionHelpFormatter, epilog=__doc__)
    ap.add_argument('mode', choices=['gopro', 'gpx', 'clips'])
    ap.add_argument('src', nargs='+', help='고프로 파일들 / GPX 파일 / tsv 파일')
    ap.add_argument('--course', help='코스 선 json (data/route/....json)')
    ap.add_argument('--length', type=float, help='앱 코스 길이 lengthM (m) — 코스 선 길이와 다르면 비례로 맞춤')
    ap.add_argument('--start-m', type=float, default=0, help='영상 첫 장면의 코스 m (보통 0)')
    ap.add_argument('--cut-head', type=float, default=0)
    ap.add_argument('--timeline', help='run.py 가 만든 timeline.json')
    ap.add_argument('--start', help='영상 첫 장면 시각 (끊지 않은 한 편일 때) 예: "2026-11-21 10:39:44"')
    ap.add_argument('--tz', type=float, default=9, help='카메라 시각의 시간대 (한국 9)')
    ap.add_argument('--shift', type=float, default=0, help='카메라 시계가 GPS보다 빠른 초')
    ap.add_argument('--walk-start'); ap.add_argument('--walk-end')
    ap.add_argument('--vstarts', help='clips 모드: 올린 영상에서 조각마다 시작한 초 (쉼표) — 다시 인코딩으로 길이가 조금 늘었을 때. 마지막 값 뒤에 영상 전체 길이')
    ap.add_argument('--tol', type=float, default=1.0, help='표 줄이기 허용 오차 m')
    ap.add_argument('--out', default='out_dist.json')
    o = ap.parse_args()

    parts, note = [], ''
    if o.mode in ('gopro', 'gpx'):
        if not o.course:
            sys.exit('--course 가 필요해요')
        line = Line(load_course(o.course), o.length)
        print(f'코스 선 {line.geo:.0f}m → 앱 길이 {line.geo * line.scale:.0f}m{" (한 바퀴 코스)" if line.loop else ""}')

    if o.mode == 'gopro':
        off, near = -o.cut_head, o.start_m
        for f in o.src:
            s = gopro_samples(f)
            seg = track_to_m(line, [(t + off, la, lo) for t, la, lo in s if t + off >= 0], near)
            seg = clean(seg, 9)   # 고프로 18점/초 → 가운데값 9점(0.5초)
            # 1초 간격으로 줄임
            sec, last = [], -1
            for t, m in seg:
                if int(t) != last:
                    sec.append((t, m)); last = int(t)
            parts.append(sec); near = seg[-1][1] if seg else near
            print(f'{os.path.basename(f)}: GPS {len(s)}점, 코스 위 {len(seg)}점, {seg[0][1]:.0f}→{seg[-1][1]:.0f}m' if seg else f'{f}: 코스 위 점 없음')
            off += media_dur(f)
        note = '고프로 GPS'

    elif o.mode == 'gpx':
        g = read_gpx(o.src[0])
        if o.timeline:
            tl = json.load(open(o.timeline, encoding='utf-8'))
            day = re.search(r'(\d{8})', tl['clips'][0]['src']).group(1)
            clips = [(c['start'] - tl.get('cut_head', 0), c['dur'], local_ts(f'{day[:4]}-{day[4:6]}-{day[6:]} {c["clock"]}', o.tz)) for c in tl['clips']]
        elif o.start:
            clips = [(0.0 - o.cut_head, 1e6, local_ts(o.start, o.tz))]
        else:
            sys.exit('--timeline 이나 --start 가 필요해요')
        near = o.start_m
        for v0, d, wall in clips:
            smp = []
            t = 0.0
            while t <= d:
                p = gpx_at(g, wall + t - o.shift)
                if p and v0 + t >= 0:
                    smp.append((v0 + t, p[0], p[1]))
                elif p is None and smp and t > 5:
                    if wall + t - o.shift > g[-1][0]:
                        break
                t += 1.0
            seg = clean(track_to_m(line, smp, near), 5)
            parts.append(seg); near = seg[-1][1] if seg else near
        note = 'GPX 기록 + 찍은 시각'

    else:   # clips
        cl = read_tsv(o.src[0])
        if not (o.length and o.walk_start and o.walk_end):
            sys.exit('clips 모드는 --length --walk-start --walk-end 가 필요해요')
        w0, w1 = hms_sec(o.walk_start), hms_sec(o.walk_end)
        ps = o.length / (w1 - w0)
        vs = [float(x) for x in o.vstarts.split(',')] if o.vstarts else None
        if vs and len(vs) != len(cl) + 1:
            sys.exit(f'--vstarts 는 조각 수+1 = {len(cl) + 1}개 (지금 {len(vs)}개)')
        v = 0.0
        for i, (hms, d) in enumerate(cl):
            m0 = o.start_m + (hms_sec(hms) - w0) * ps
            a, b = (vs[i], vs[i + 1]) if vs else (v, v + d)
            parts.append([(a, m0), (b, m0 + d * ps)])
            v += d
        note = f'조각 시각 비례 추정 (조각 안 {ps * 3.6:.2f}km/h 고정)'

    full = join_parts(parts, o.length)
    # 이음매(같은 초·다른 m)에서 나눠 줄임 → 이음매 두 점은 늘 남음
    dist, run = [], [full[0]]
    for a, b in zip(full, full[1:]):
        if b[0] == a[0]:
            dist += thin(run, o.tol); run = [b]
        else:
            run.append(b)
    dist += thin(run, o.tol)
    res = {'dist': [[t, m] for t, m in dist], 'how': note, 'n': len(dist)}
    json.dump(res, open(o.out, 'w', encoding='utf-8'), ensure_ascii=False)
    gaps = [(a[1], b[1]) for a, b in zip(dist, dist[1:]) if a[0] == b[0] and b[1] > a[1]]
    print(f'점 {len(dist)}개 · 영상 {dist[-1][0]:.0f}초 · 코스 {dist[0][1]:.0f}→{dist[-1][1]:.0f}m · 안 찍힌 길 {len(gaps)}곳 {sum(b - a for a, b in gaps):.0f}m')
    print('앱에 붙일 줄:\n  dist: ' + json.dumps(res['dist'], separators=(',', ':')) + ',')
    print('저장:', o.out)


if __name__ == '__main__':
    main()
