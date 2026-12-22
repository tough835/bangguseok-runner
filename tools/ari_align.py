"""응원 캐릭터 '아리판' 12장을 한 규격으로 맞춤 (12/22 보스 '이미지 연결이 부자연스럼')
   원본 = 드라이브 '캐릭터_아리' 01~12 PNG(1024, 투명) → img/who/ari2/*.webp
   · 그림마다 얼굴 크기가 달랐음(기지개 316 ~ 운동하기싫음 558) → 얼굴 크기를 비슷하게
   · 발바닥 높이와 몸 가운데(anchor)를 같은 자리에 · 테두리 없던 10·11·12는 나머지와 비슷한 얇은 흰 테두리
   쓰기: python3 tools/ari_align.py 원본폴더   (새 그림: 아래 표에 한 줄 추가 — 얼굴높이 = 머리끝~턱)"""
import sys, os
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'img', 'who', 'ari2')
W, H, AX, GROUND, K = 800, 1100, 365, 1085, 0.45   # 칸 크기 · 몸 가운데 x · 발바닥 y · 줄임 비율(→360×495)
FACE, SOFT = 440, 0.9     # 기준 얼굴 높이 · 1이면 완전히 같게(팔 든 그림이 너무 커져 조금 덜 맞춤)
# 이름: (파일, 얼굴높이, 몸 가운데 x, 테두리 덧대기, 배율 상한)
T = {'sleepy': ('01', 508, 530, 0, 9), 'shock': ('02', 442, 490, 0, 9), 'start': ('03', 554, 465, 0, 9), 'thumb': ('04', 423, 515, 0, 9),
     'clap': ('05', 435, 485, 0, 9), 'run': ('06', 456, 455, 0, 9), 'arrive': ('07', 361, 515, 0, 1.15), 'hello': ('08', 432, 440, 0, 9),
     'stretch': ('09', 316, 490, 0, 1.18), 'base': ('10', 478, 510, 1, 9), 'tired': ('11', 558, 460, 1, 9), 'hype': ('12', 466, 440, 1, 9)}
os.makedirs(OUT, exist_ok=True)
fs = os.listdir(SRC)
for k, (n, face, ax, edge, cap) in T.items():
    im = Image.open(os.path.join(SRC, next(f for f in fs if f.startswith(n)))).convert('RGBA')
    if edge:
        a = im.getchannel('A').filter(ImageFilter.GaussianBlur(7)).point(lambda v: min(255, max(0, (v - 14) * 9)))
        b = Image.new('RGBA', im.size, (250, 250, 250, 0)); b.putalpha(a); im = Image.alpha_composite(b, im)
    s = min(cap, (FACE / face) ** SOFT); bb = im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
    # 칸 전체를 한 번에 변환(축소 뒤 붙이면 반 픽셀씩 어긋남)
    im = im.crop((0, 0, im.width, bb[3])); sz = (round(im.width * s * K), round(im.height * s * K)); im = im.resize(sz, Image.LANCZOS)
    c = Image.new('RGBA', (round(W * K), round(H * K)), (0, 0, 0, 0)); c.paste(im, (round((AX - ax * s) * K), round(GROUND * K) - sz[1]))
    c.save(os.path.join(OUT, k + '.webp'), quality=84, method=6, alpha_quality=90)
    print(k, round(s, 3), c.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox(), os.path.getsize(os.path.join(OUT, k + '.webp')))
