"""등산로 표준데이터 눌러 담기 (1/1). data/trail_std/mtn/<산코드>.json 2,700여 개 → 시도(코드 앞 두 자리)별 data/trail_std/mtn_<시도>.tar.xz
도구들은 예전처럼 data/trail_std/mtn/*.json 을 읽음: 맨 위에서 unpack() 을 부르면 없는 파일만 풀어 놓음(.gitignore 라 저장소에는 안 올라감)
사용: python3 tools/trail_std_store.py unpack | pack | check     pack 은 내용이 달라진 시도만 새로 만듦 (trail_std_fetch.py 가 끝에 저절로 부름)"""
import glob, io, os, sys, tarfile
from concurrent.futures import ThreadPoolExecutor
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'trail_std')
M = os.path.join(D, 'mtn')
def read(a):
    with tarfile.open(a, 'r:xz') as t: return {os.path.basename(m.name): t.extractfile(m).read() for m in t if m.isfile()}
def packs(): return sorted(glob.glob(os.path.join(D, 'mtn_*.tar.xz')))
def _un(a):
    n = 0
    for k, b in read(a).items():
        f = os.path.join(M, k)
        if not os.path.exists(f):
            with open(f, 'wb') as o: o.write(b)
            n += 1
    return n
def unpack():
    os.makedirs(M, exist_ok=True)
    with ThreadPoolExecutor() as ex: return sum(ex.map(_un, packs()))
def _files():
    g = {}
    for f in sorted(glob.glob(os.path.join(M, '*.json'))): g.setdefault(os.path.basename(f)[:2], []).append(f)
    return g
def _pk(x):
    p, fs = x; a = os.path.join(D, 'mtn_%s.tar.xz' % p); new = {os.path.basename(f): open(f, 'rb').read() for f in fs}
    if os.path.exists(a) and read(a) == new: return 0
    with tarfile.open(a + '.tmp', 'w:xz', preset=6) as t:
        for k in sorted(new): i = tarfile.TarInfo(k); i.size = len(new[k]); t.addfile(i, io.BytesIO(new[k]))
    if read(a + '.tmp') != new: raise SystemExit('다름 ' + a)
    os.replace(a + '.tmp', a); return 1
def pack():
    unpack()   # 일부만 받아 둔 채로 묶어도 나머지 산이 빠지지 않게
    with ThreadPoolExecutor() as ex: return sum(ex.map(_pk, sorted(_files().items(), key=lambda x: -len(x[1]))))
def check():
    a = {k: b for p in packs() for k, b in read(p).items()}; f = {os.path.basename(x): open(x, 'rb').read() for x in glob.glob(os.path.join(M, '*.json'))}
    bad = [k for k in f if a.get(k) != f[k]]; print('묶음', len(packs()), '산', len(a), '풀린 파일', len(f), '다름', len(bad), bad[:5]); return not bad
if __name__ == '__main__':
    c = sys.argv[1] if len(sys.argv) > 1 else ''
    if c == 'unpack': print('풂', unpack())
    elif c == 'pack': print('새로 묶음', pack())
    elif c == 'check': sys.exit(0 if check() else 1)
    else: print(__doc__)
