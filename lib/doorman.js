/* 문에서 뛰어나와 응원하는 캐릭터 (12/30). 영상을 트는 대신 폰이 매 순간 3D 캐릭터를 바로 그림.
   · 왜: 영상은 느린 폰에서 푸는 속도가 못 따라가면 늘어져 슬로우모션이 됐음 → 이제는 '지금 몇 초인가'만 보고 그 순간의 자세를 셈하므로, 폰이 느려도 늦어지지 않음
   · 몸은 코스에서 마주 오는 캐릭터(lib/vfun.js)와 같은 비율과 옷 자리, 얼굴은 img/who/face8.webp(표정 여덟 칸)
   · 자세 = 때마다 '이 자세로 가라'를 적어 두면 용수철처럼 지나쳤다 돌아오며 이어짐. 발은 늘 땅에 닿게 몸 높이를 맞춤
   쓰는 법  const v = DoorMan(칸); await v.load(얼굴 그림 주소) → true면 v.play(이름, 몇 ms 뒤 0초(음수면 그만큼 지난 자리부터), 안 되면 부를 것) · v.stop() */
/* 동작 표. 때(초) 0 = 문이 열린 때. dur 끝 · say 말풍선 넷이 뜨는 때 · out 문 앞으로 나온 때 · back 다시 문 안으로 · shut 문이 닫히는 때
   pose 한 줄 = [언제부터, 걸리는 초, 지나침(0 없음 · 1 조금 · 2 많이), { 자세 }]. 자세 이름 — z 깊이(0 = 문 앞, 뒤로 +) · X 옆 · yaw 몸 돌림 · c 웅크림 · lean 숙임 · roll 기울기 · tw 허리 비틀기 · cp cr ct 가슴 · hp hy hr 고개 · 팔: a 앞으로 들기, b 옆으로 들기, x 팔 비틀기, e 팔꿈치, w 손목 · st 다리 벌림 · J 뛰기 세기 · B 들썩임 · W 손 흔들기 · U 주먹 지르기 */
const DM_PLAY = { start: {
    dur: 5.5, out: .42, back: 4.62, shut: 5.02, say: [.30, 1.36, 2.30, 4.45],
    pose: [
      [-1, .1, 0, { z: 2.9, J: 1, lean: .20, st: .02 }], [0, .62, 0, { z: .05 }],
      [.78, .15, 1, { J: 0, lean: -.24, c: .60, st: .32, a: .85, b: .60, e: .35, hp: .20, z: -.12, h: 1 }],        // 끼익 멈춤: 몸은 뒤로, 두 팔은 앞으로
      [1.00, .20, 1, { lean: .04, c: .14, a: .15, b: .40, e: 1.0, hp: -.04, z: 0, st: .18, h: 0 }],
      [1.18, .13, 1, { lean: -.16, c: .42, cp: .18, a: .35, b: .75, e: 1.7, hp: .26, z: .12 }],                    // 숨을 들이켜며 뒤로 젖혔다가
      [1.36, .11, 2, { lean: .46, c: .26, cp: -.10, a: -.75, b: .62, e: .45, hp: -.12, z: -.58, st: .30 }],        // 버럭! 얼굴을 들이밂
      [1.58, .09, 1, { hr: .10, lean: .38 }], [1.72, .09, 1, { hr: -.10, lean: .48, z: -.68 }], [1.86, .09, 1, { hr: .08, lean: .40 }], [2.00, .1, 1, { hr: 0 }],   // 고함에 머리가 흔들림
      [2.12, .16, 1, { c: .90, lean: .20, cp: 0, a: -.80, b: .30, e: .5, hp: .12, z: -.05, st: .16 }],              // 웅크림
      [2.34, .11, 1, { c: -.05, lean: -.08, a: .30, b: 2.20, e: .10, hp: .24, st: .12, h: 1 }],                    // 뛰어오르며 만세
      [2.72, .11, 1, { c: .66, lean: .10, b: 1.75, e: .70, hp: 0, st: .24 }], [2.88, .16, 1, { c: .10, lean: 0, b: 2.10, e: .35, B: 1 }],
      [3.52, .13, 1, { c: .52, lb: .50, la: .30, le: 2.0, rb: .70, ra: -.30, re: 2.2, B: 0, cr: -.12, tw: -.35, ct: -.15, h: 0, hr: -.08 }],   // 오른주먹을 감았다가
      [3.68, .10, 2, { c: -.02, rb: 2.36, ra: .30, re: .02, lb: .62, la: -.30, le: 1.8, cr: .22, roll: -.08, tw: .34, ct: .20, hp: .16, hr: .16, X: .06, st: .28 }],   // 하늘로 한 방
      [3.98, .11, 1, { c: .42, rb: 1.5, re: 1.7, cr: -.04, roll: 0, X: 0, hr: 0 }], [4.12, .10, 2, { c: -.02, rb: 2.36, re: .02, cr: .22, roll: -.08, X: .06, hr: .16 }],
      [4.40, .22, 0, { yaw: 2.80, c: .22, cr: 0, roll: 0, tw: 0, ct: 0, X: 0, st: .04, hr: 0, hy: -.60, lb: .25, la: 0, le: .3, lean: .08, hp: 0 }],   // 돌아서며
      [4.48, .18, 1, { rb: 2.15, ra: 0, re: .35, W: 1, J: 1, c: 0, lean: .16 }], [4.52, .66, 0, { z: 3.0 }], [4.80, .2, 0, { hy: -.15 }], [4.86, .13, 0, { W: 0, rb: .25, re: .8 }] ],
    run: [[-1, 4.9], [.70, 4.4], [.95, 2.4], [2.9, 2.4], [4.35, 4.8]],   // 1초에 몇 걸음
    air: [[2.38, .36, .15], [3.72, .20, .045], [4.16, .20, .045]],
    face: [[-1, 1], [.50, 0], [.80, 3], [1.18, 0], [1.34, 4], [2.12, 5], [2.32, 6], [3.52, 5], [3.68, 6], [4.40, 5]]
  } };
/*PLAYS*/
/* 나머지 아홉 가지. 들어오기(IN)·버럭(YELL)·돌아가기(OUT)는 몇 벌을 돌려쓰고, 가운데 응원은 저마다 다름 */
Object.assign(DM_PLAY, (() => {
  const face = (a, b) => [[-1, 1], [.50, 0], [.80, 3], [1.18, 0], [1.34, 4], [2.12, 5], ...a, ...b];
  const IN = {
    run: DM_PLAY.start.pose.slice(0, 5),
    leap: [ [-1, .1, 0, { z: 2.9, J: .25, A: 0, lean: .10, st: .10 }], [0, .60, 0, { z: .05 }], [0, .12, 1, { b: .9, a: .2, e: .5 }], [.34, .12, 1, { b: 1.7, e: .3 }],      // 두 번 껑충 뛰어 나옴
      [.70, .13, 1, { J: 0, c: .85, lean: .12, a: -.6, b: .35, e: .5, st: .24, hp: .05 }], [.92, .18, 1, { c: .12, lean: 0, a: 0, b: .30, e: .9 }], [1.18, .13, 1, { lean: -.14, c: .36, cp: .16, b: .6, e: 1.5, hp: .22 }] ],
    march: [ [-1, .1, 0, { z: 2.9, J: .85, K: .55, Ej: .35, lean: -.06, hp: .08, st: .03 }], [0, .70, 0, { z: .05 }],     // 무릎 높이, 씩씩하게
      [.80, .14, 1, { J: 0, K: 0, Ej: 1, c: .40, st: .14, hp: -.04, b: .10, e: .2 }], [.96, .16, 1, { c: .04, lean: -.04 }], [1.18, .13, 1, { lean: -.14, c: .34, cp: .16, b: .5, e: 1.4, hp: .22 }] ],
    spin: [ [-1, .1, 0, { z: 2.9, J: 1, lean: .20, st: .02 }], [0, .60, 0, { z: .05 }], [.44, .40, 0, { yaw: 6.2832 }],     // 뛰어나오다 한 바퀴 핑그르르
      [.80, .15, 1, { J: 0, lean: -.10, c: .62, st: .30, b: 1.25, a: .2, e: .25, h: 1 }], [1.02, .18, 1, { c: .14, b: .5, e: .9, lean: .02, st: .18, h: 0 }], [1.18, .13, 1, { lean: -.14, c: .40, cp: .16, b: .75, e: 1.6, hp: .24 }] ] };
  const YELL = {
    lunge: DM_PLAY.start.pose.slice(5, 10),
    stomp: [ [1.34, .10, 2, { c: .10, lean: .30, a: .35, b: .55, e: 1.9, hp: -.10, z: -.35, J: .75, A: 0, K: .35, hr: 0 }], [1.46, .07, 1, { a: -.2, e: 1.1, hr: .10 }], [1.60, .07, 1, { a: .5, e: 1.9, hr: -.10 }], [1.74, .07, 1, { a: -.2, e: 1.1, hr: .10 }], [1.88, .07, 1, { a: .5, e: 1.9, hr: -.08 }], [2.02, .10, 1, { J: 0, K: 0, A: 1, hr: 0, a: 0 }] ],     // 발을 구르며 두 주먹을 흔듦
    point: [ [1.36, .11, 2, { lean: .40, c: .30, tw: .30, ct: .25, ra: 1.50, rb: -.05, re: .02, la: -.55, lb: .55, le: 1.4, hp: -.16, z: -.50, st: .28, roll: 0 }], [1.60, .08, 1, { ra: 1.2, re: .5, lean: .30 }], [1.72, .08, 2, { ra: 1.52, re: .02, lean: .44, z: -.58 }], [1.90, .08, 1, { ra: 1.2, re: .5, lean: .32 }], [2.00, .10, 1, { tw: 0, ct: 0 }] ],     // 주먹을 쭉쭉 내밀며
    hips: [ [1.36, .11, 2, { lean: .42, c: .12, a: -.30, b: .85, e: 2.0, hp: -.06, z: -.55, st: .20, hr: .10 }], [1.56, .08, 1, { hr: -.12, lean: .34 }], [1.70, .08, 1, { hr: .12, lean: .46 }], [1.84, .08, 1, { hr: -.10, lean: .38 }], [1.98, .10, 1, { hr: 0 }] ] };     // 허리에 손을 얹고 고개를 들이밂
  const zero = { cr: 0, roll: 0, tw: 0, ct: 0, cp: 0, X: 0, hr: 0, B: 0, K: 0, H: 0, W: 0, h: 0, hp: 0, lw: 0, rw: 0 };
  const OUT = {
    turn: b => [ [b, .22, 0, Object.assign({}, zero, { yaw: 2.80, c: .22, st: .04, hy: -.60, lb: .25, la: 0, le: .3, lean: .08, A: 1, Ej: 1 })], [b + .08, .18, 1, { rb: 2.15, ra: 0, re: .35, W: 1, J: 1, c: 0, lean: .16 }], [b + .12, .66, 0, { z: 3.0 }], [b + .40, .2, 0, { hy: -.15 }], [b + .46, .13, 0, { W: 0, rb: .25, re: .8 }] ],
    jog: b => [ [b, .22, 0, Object.assign({}, zero, { yaw: -2.85, c: .15, st: .04, hy: .5, a: .35, b: .12, e: .9, x: 0, lean: .12, A: .5, Ej: 0 })], [b + .08, .18, 1, { J: 1, c: 0 }], [b + .12, .66, 0, { z: 3.0 }], [b + .42, .2, 0, { hy: .1 }] ],
    back: b => [ [b, .16, 1, Object.assign({}, zero, { J: .9, A: .3, Ej: 1, c: .05, lean: -.10, st: .04, a: 0, b: .25, e: .4, rb: 2.15, re: .3, W: 1 })], [b + .04, .70, 0, { z: 3.0 }], [b + .46, .13, 0, { W: 0, rb: .25, re: .8 }] ],     // 손 흔들며 뒷걸음질로 뛰어 들어감
    skip: b => [ [b, .20, 0, Object.assign({}, zero, { yaw: 3.48, c: .1, st: .06, hy: .60, a: 0, b: .3, e: .5, A: 1, Ej: 1 })], [b + .08, .16, 1, { J: .8, K: .5, lean: .06, b: 1.1, e: .9 }], [b + .12, .66, 0, { z: 3.0 }], [b + .38, .2, 0, { hy: .1, b: .3 }] ] };     // 깡충깡충
  const mk = (inn, yell, cheer, out, b, x) => Object.assign({ dur: b + 1.10, out: .42, back: b + .22, shut: b + .62, say: [.30, 1.36, 2.30, b + .05], pose: [...IN[inn], ...YELL[yell], ...cheer, ...OUT[out](b)], run: [[-1, 4.9], [.70, 4.4], [.95, 2.4], [b - .05, 4.8]], air: [], fx: [['dust', .82, 6, 0, 0]] }, x);
  const clap = (t, s) => [ [t - .17, .10, 1, { b: .12, a: 1.15, e: .35, X: s * .09, cr: s * .10, hr: s * -.10, c: .04 }], [t - .06, .06, 0, { b: -.60, a: 1.32, e: .10, c: .34 }] ];
  const jab = (t, s) => [ [t, .07, 2, { [s < 0 ? 'la' : 'ra']: 1.55, [s < 0 ? 'le' : 're']: .04, [s < 0 ? 'lb' : 'rb']: -.18, ct: s * .42, tw: s * .22, X: s * -.03, lean: .24, c: .26, z: -.18 }], [t + .13, .09, 1, { [s < 0 ? 'la' : 'ra']: .75, [s < 0 ? 'le' : 're']: 1.9, [s < 0 ? 'lb' : 'rb']: .18, ct: 0, tw: 0, X: s * .05, c: .42, z: 0, hr: s * .10 }] ];
  return {
    /* 4분의 1: 엄지 척 — 오른쪽, 왼쪽, 둘 다 */
    q1: mk('leap', 'hips', [
      [2.12, .15, 1, { c: .62, lean: .06, a: -.35, b: .35, e: 1.5, hp: .02, z: 0, h: 0, st: .16 }],
      [2.32, .11, 2, { c: .06, ra: 1.42, rb: .22, re: .06, rh: 2, tw: .22, ct: .22, hr: -.14, cr: .08, X: -.03, lean: .06, hp: .10 }], [2.62, .12, 1, { c: .34, ra: 1.25, re: .35, hr: -.06 }], [2.76, .10, 1, { c: .04, ra: 1.42, re: .06, hr: -.16 }],
      [3.00, .11, 1, { c: .40, rh: 0, ra: -.2, rb: .35, re: 1.4 }], [3.12, .11, 2, { c: .06, la: 1.42, lb: .22, le: .06, lh: 2, tw: -.22, ct: -.22, hr: .14, cr: -.08, X: .03 }], [3.40, .11, 1, { c: .34, la: 1.25, le: .35 }], [3.52, .10, 1, { c: .04, la: 1.42, le: .06 }],
      [3.72, .12, 1, { c: .70, tw: 0, ct: 0, cr: 0, hr: 0, X: 0, a: .4, e: 1.4, lh: 1.5, rh: 1.5 }], [3.90, .10, 2, { c: -.04, a: 1.48, b: .42, e: .04, h: 2, hp: .18, z: -.22 }], [4.16, .11, 1, { c: .36, a: 1.30, e: .30 }], [4.28, .10, 1, { c: .04, a: 1.48, e: .04 }] ], 'back', 4.52,
      { air: [[.02, .34, .13], [.36, .34, .15], [3.92, .24, .07]], fx: [['dust', .36, 4, 0, 0], ['dust', .70, 6, 0, 0]], face: face([[2.32, 6], [3.00, 5], [3.12, 6], [3.72, 5], [3.90, 6]], [[4.52, 5]]) }),
    /* 중간: 좌우로 발맞춰 손뼉, 마지막에 활짝 */
    half: mk('spin', 'stomp', [
      [2.10, .14, 1, { h: 1, c: .40, lean: .04, z: 0, st: .14, hp: .04, a: .9, b: .1, e: .6 }], ...clap(2.36, -1), ...clap(2.70, 1), ...clap(3.04, -1), ...clap(3.38, 1), ...clap(3.60, 0),
      [3.70, .12, 1, { c: .72, X: 0, cr: 0, hr: 0, a: -.4, b: .4, e: .4 }], [3.88, .11, 2, { c: -.05, a: .25, b: 1.95, e: .05, hp: .24, st: .30, cp: .10 }], [4.26, .12, 1, { c: .60, b: 1.6 }], [4.40, .14, 1, { c: .10, b: 1.9 }] ], 'skip', 4.62,
      { air: [[3.92, .34, .13]], fx: [['dust', .84, 6, 0, 0], ['spark', 2.42, 0, .06, .47], ['spark', 2.76, 0, -.06, .47], ['spark', 3.10, 0, .06, .47], ['spark', 3.44, 0, -.06, .47], ['spark', 3.66, 0, 0, .47], ['dust', 4.26, 6, 0, 0]], face: face([[2.34, 7], [2.52, 6], [2.68, 7], [2.86, 6], [3.02, 7], [3.20, 6], [3.36, 7], [3.72, 5], [3.88, 6]], [[4.62, 5]]) }),
    /* 4분의 3 · 달리기: 제자리 전력 질주 */
    run: mk('run', 'point', [
      [2.12, .14, 1, { c: .50, lean: .10, a: 0, b: 0, e: 0, hp: .04, z: .05, st: .05 }], [2.26, .16, 1, { c: 0, J: 1.10, K: .45, lean: .16, hp: .04, z: -.05 }], [2.80, .20, 1, { yaw: .55, hy: -.40, X: .03 }], [3.30, .20, 1, { yaw: -.55, hy: .40, X: -.03 }], [3.76, .16, 1, { yaw: 0, hy: 0, X: 0, lean: .02, z: -.20 }],
      [3.86, .11, 2, { rb: 2.30, ra: .25, re: .04, A: .7, cr: .16, hr: .12, hp: .14 }], [4.12, .10, 1, { rb: 1.7, re: 1.3 }], [4.24, .10, 2, { rb: 2.32, re: .04 }] ], 'turn', 4.52,
      { run: [[-1, 4.9], [.70, 4.4], [.95, 2.4], [2.20, 4.6], [2.80, 5.6], [3.80, 4.6], [4.52, 4.8]], fx: [['dust', .82, 6, 0, 0], ['dust', 2.42, 4, 0, 0], ['dust', 2.86, 4, 0, 0], ['dust', 3.30, 4, 0, 0], ['drop', 2.95, 6, 0, 1.0], ['drop', 3.45, 6, 0, 1.0]], face: face([[2.26, 3], [2.80, 5], [3.84, 6]], [[4.52, 5]]) }),
    /* 4분의 3 · 걷기: 팔을 휘두르며 씩씩하게 */
    walk: mk('march', 'hips', [
      [2.12, .14, 1, { c: .30, lean: -.04, a: 0, b: .06, e: .15, hp: .08, z: .05, st: .04 }], [2.26, .18, 1, { c: 0, J: .72, K: .75, Ej: .15, H: 1, A: 1.15 }], [2.56, .22, 1, { yaw: .75, hy: -.55, X: .07 }], [3.14, .26, 1, { yaw: -.75, hy: .55, X: -.07 }], [3.74, .20, 1, { yaw: 0, hy: 0, X: 0 }],
      [3.84, .12, 1, { J: 0, K: 0, H: 0, c: .50, a: -.3, b: .3, e: 1.2, st: .16 }], [3.98, .11, 2, { c: 0, lb: 1.15, la: .1, le: 2.2, rb: 2.25, ra: .3, re: .04, rh: 1, cr: .14, hr: .14, hp: .16 }] ], 'turn', 4.42,
      { run: [[-1, 4.2], [.80, 3.0], [2.20, 3.9], [3.84, 3.9], [4.42, 4.8]], fx: [['dust', .84, 4, 0, 0]], face: face([[2.26, 5], [3.14, 6], [3.72, 5], [3.98, 6]], [[4.42, 5]]) }),
    /* 산: 스틱 짚고 오르기 → 정상에서 두 팔 번쩍 */
    hike: mk('march', 'lunge', [
      [2.12, .14, 1, { c: .36, lean: .20, a: .55, b: .16, e: 1.0, hp: .12, z: .05, st: .06, w: 0 }], [2.26, .16, 1, { c: .10, J: .62, K: .55, A: .55, Ej: 0, lean: .30, hp: .02 }], [2.80, .2, 1, { yaw: .35, hy: -.2 }], [3.30, .2, 1, { yaw: -.35, hy: .2 }], [3.66, .16, 1, { yaw: 0, hy: 0 }],
      [3.72, .13, 1, { J: 0, K: 0, A: 1, Ej: 1, c: .72, lean: .14, a: .4, b: .3, e: 1.2 }], [3.90, .11, 2, { c: -.04, lean: -.06, a: 0, b: 2.18, e: .12, w: 1.95, hp: .24, st: .20 }], [4.26, .11, 1, { c: .46, b: 2.10, w: 2.15 }], [4.38, .12, 1, { c: .06, b: 2.20, w: 1.95 }] ], 'jog', 4.62,
      { mode: 'pole', air: [[3.94, .30, .11]], run: [[-1, 4.2], [.80, 3.0], [2.20, 3.4], [4.60, 4.8]], fx: [['dust', .84, 4, 0, 0], ['drop', 2.70, 4, 0, 1.0], ['drop', 3.30, 4, 0, 1.0], ['dust', 4.24, 6, 0, 0]], face: face([[2.26, 3], [2.95, 5], [3.70, 0], [3.90, 6]], [[4.62, 5]]) }),
    /* 계단: 상자를 두 번 오르내리고 올라서서 만세 */
    stair: mk('leap', 'point', [
      [2.02, .16, 1, { z: .02, lean: .04, c: .30, a: .2, b: .2, e: 1.3, hp: .02, st: .06 }], [2.04, .14, 2, { box: 1 }], [2.30, .12, 1, { c: .04 }],
      ...[0, 1, 2, 3].map(i => [2.34 + i * .36, .20, 1, { la: i % 2 ? .75 : -.45, ra: i % 2 ? -.45 : .75, e: 1.5, ct: i % 2 ? .22 : -.22, X: i % 2 ? .035 : -.035, hr: i % 2 ? .07 : -.07 }]),
      [3.76, .12, 1, { c: .30, X: 0, ct: 0, hr: 0, a: -.4, b: .3, e: .6 }], [3.92, .11, 2, { c: 0, a: .3, b: 2.12, e: .06, h: 1, hp: .20 }], [4.18, .1, 1, { b: 1.8 }], [4.30, .1, 1, { b: 2.12 }], [4.50, .10, 0, { box: 0 }] ], 'back', 4.58,
      { box: [2.34, .72, 2, 4.56], air: [[.02, .34, .13], [.36, .34, .15], [4.42, .28, .10]], fx: [['dust', .36, 4, 0, 0], ['dust', .70, 6, 0, 0], ['dust', 2.10, 6, 0, 0]], face: face([[2.30, 3], [3.00, 5], [3.90, 6]], [[4.58, 5]]) }),
    /* 자전거: 타고 나와 버럭, 페달 밟으며 손 흔들고 앞바퀴 들기 */
    bike: { mode: 'bike', dur: 5.75, out: .42, back: 4.86, shut: 5.24, say: [.30, 1.36, 2.30, 4.66],
      pose: [ [-1, .1, 0, { z: 3.0, lean: .10, hp: .26 }], [0, .74, 0, { z: .10 }], [.10, .2, 1, { bl: .10 }], [.40, .2, 1, { bl: -.10 }], [.74, .14, 1, { bl: 0, lean: -.10, wh: .10, hp: .26, yaw: .30 }], [.90, .14, 1, { wh: 0, lean: .04, yaw: 0 }],
        [1.18, .13, 1, { lean: -.10, hp: .34 }], [1.36, .11, 2, { lean: .24, hp: .10, z: -.38, ro: 1, ra: 1.0, rb: .9, re: 1.3, hr: .08 }], [1.56, .08, 1, { ra: 1.5, re: .4, hr: -.10 }], [1.70, .08, 1, { ra: 1.0, re: 1.3, hr: .10 }], [1.84, .08, 1, { ra: 1.5, re: .4, hr: -.08 }], [2.02, .12, 1, { ro: 0, hr: 0, z: 0, lean: .06, hp: .24 }],
        [2.24, .16, 1, { lean: .16, bl: .13, X: 0, yaw: .22 }], [2.50, .16, 1, { bl: -.13, yaw: -.22 }], [2.76, .16, 1, { bl: .13, yaw: .22 }], [3.02, .16, 1, { bl: -.10, yaw: -.16 }], [3.26, .14, 1, { bl: 0, yaw: 0, lean: .22 }],
        [3.42, .15, 2, { wh: .36, lean: -.05, hp: .20, lo: 1, lb: 2.10, la: .3, le: .1, lh: 1 }], [3.98, .13, 1, { wh: 0, lean: .20 }], [4.12, .12, 1, { lean: .04, lo: 1, Wl: 1 }], [4.60, .30, 0, { yaw: 2.95, Wl: 0, lh: 0, lo: 0, hy: -.4 }], [4.74, .74, 0, { z: 3.2, hy: 0 }] ],
      run: [[-1, 4.6], [.72, .5], [1.0, .3], [2.20, 4.6], [3.40, 1.2], [4.60, 5.0]], air: [], fx: [['dust', .84, 6, 0, 0], ['drop', 2.70, 4, 0, 1.1], ['dust', 4.04, 4, 0, 0]], face: face([[2.24, 3], [2.76, 5], [3.42, 6]], [[4.60, 5]]) },
    /* 도착: 색종이, 껑충껑충, 뛰어올라 한 바퀴 */
    arr: mk('run', 'stomp', [
      [2.10, .16, 1, { c: .85, lean: .16, a: -.7, b: .3, e: .5, hp: .08, z: .02, st: .16, h: 1 }], [2.30, .11, 1, { c: -.05, lean: -.06, a: .3, b: 2.15, e: .08, hp: .24 }], [2.66, .10, 1, { c: .60, b: 1.7 }], [2.80, .10, 1, { c: -.03, b: 2.18, cr: .10, hr: .12 }], [3.10, .10, 1, { c: .60, b: 1.7, cr: 0, hr: 0 }], [3.24, .10, 1, { c: -.03, b: 2.18, cr: -.10, hr: -.12 }],
      [3.54, .12, 1, { c: .95, b: .7, a: -.3, cr: 0, hr: 0, lean: .12, hp: 0 }], [3.74, .11, 1, { c: -.05, lean: 0, a: .3, b: 1.9, hp: .18 }], [3.74, .46, 0, { yaw: 6.2832 }], [4.20, .11, 1, { c: .74, st: .26, b: 1.5 }], [4.36, .13, 2, { c: .05, b: 2.05, hp: .22, B: .6 }] ], 'back', 4.86,
      { air: [[2.34, .34, .15], [2.82, .30, .12], [3.26, .30, .12], [3.76, .46, .19]], fx: [['dust', .82, 6, 0, 0], ['conf', 2.34, 34, 0, .75], ['conf', 3.80, 30, 0, .80], ['dust', 2.68, 4, 0, 0], ['dust', 4.22, 6, 0, 0]], face: face([[2.30, 6], [3.10, 7], [3.24, 6], [3.74, 7], [4.22, 6]], [[4.86, 5]]) }),
    /* 안부: 몸 풀며 잽, 잽, 훅 */
    keep: mk('run', 'hips', [
      [2.12, .14, 1, { c: .42, lean: .14, a: .75, b: .18, e: 1.9, hp: .02, z: 0, st: .22, B: 0 }], ...jab(2.36, -1), ...jab(2.64, 1), ...jab(2.92, -1), ...jab(3.10, 1), [3.34, .12, 1, { c: .85, X: -.09, hr: -.14, cr: -.14, ct: -.3, a: .7, e: 2.0 }], [3.54, .12, 1, { X: .09, hr: .14, cr: .14, ct: .3, rb: .5 }],     // 몸을 낮춰 피하고
      [3.72, .10, 2, { c: -.02, X: 0, cr: .16, hr: .14, ct: .1, ra: .6, rb: 2.15, re: .05, lean: 0, hp: .18 }], [4.02, .11, 1, { c: .34, ra: .8, rb: .5, re: 1.6, cr: 0, hr: 0, ct: 0 }], [4.16, .10, 1, { c: .05, a: .9, b: .5, e: 1.9, hp: .06 }] ], 'back', 4.50,
      { air: [[3.74, .22, .07]], fx: [['dust', .82, 6, 0, 0], ['drop', 3.10, 6, 0, 1.0], ['dust', 3.96, 4, 0, 0]], face: face([[2.34, 3], [2.62, 5], [2.92, 3], [3.10, 4], [3.34, 0], [3.72, 6]], [[4.50, 5]]) })
  }; })());
/*END*/
function dmCore(){
  const PI = Math.PI, S = Math.sin, K = Math.cos, cl = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* ---------- 셈 ---------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const trs = (p, e, s = 1) => { const a = K(e[0]), b = S(e[0]), c = K(e[1]), d = S(e[1]), f = K(e[2]), h = S(e[2]);   // 돌림 차례 YXZ
    return new Float32Array([(c * f + d * b * h) * s, a * h * s, (-d * f + c * b * h) * s, 0, (-c * h + d * b * f) * s, a * f * s, (d * h + c * b * f) * s, 0, d * a * s, -b * s, c * a * s, 0, p[0], p[1], p[2], 1]); };
  const at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* ---------- 모양: 둥근 마디(ball)와 단면을 이은 통(loft) ---------- */
  /* 같은 몸을 세 가지 촘촘함으로 만듦: 0 = 색칠하는 몸 · 1 = 먹선 · 2 = 흰 테두리(가장 거칠게). 세 번 그려도 모두 합쳐 1만 면 아래 */
  let G, LV = 0; const n3 = a => Array.isArray(a) ? a[LV] : a, V = (p, n, c, a, b, w, t) => { G.p.push(...p); G.n.push(...n); G.c.push(...c); G.k.push(a, b, w, t); return G.p.length / 3 - 1; };
  function ball(c, r, o = {}){ const nu = n3(o.nu || [10, 8, 8]), nv = n3(o.nv || [6, 5, 4]), b = o.b || 0, q = o.sq || 2, R = trs([0, 0, 0], o.r || [0, 0, 0]), base = G.p.length / 3, sg = (x, e) => Math.sign(x) * Math.abs(x) ** e;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++){ const a = j / nv * PI, u = i / nu * PI * 2; let v = [S(a) * K(u), K(a), S(a) * S(u)]; if (q !== 2){ const f = v.reduce((s, x) => s + Math.abs(x) ** q, 0) ** (-1 / q); v = v.map(x => x * f); }
      const p = at(R, v.map((x, m) => x * r[m])), n = nrm(at(R, v.map((x, m) => sg(x, q - 1) / r[m]))); V(p.map((x, m) => x + c[m]), n, o.col || SK, b, b, 0, o.part || 0); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++){ const a = base + j * nu + i, d = base + j * nu + (i + 1) % nu; if (j) G.i.push(a, d, a + nu); if (j < nv - 1) G.i.push(d, d + nu, a + nu); } }
  function loft(R, up, o = {}){ const sm = n3(o.sm || 1), n = n3(o.n || 8), fat = LV ? 1 + (1 / K(PI / n) - 1) * .6 : 1; if (sm > 1) R = R.flatMap((r, i) => i === R.length - 1 ? [r] : Array.from({ length: sm }, (_, j) => { const t = j / sm, g = m => R[cl(m, 0, R.length - 1)], cr = f => { const a = f(g(i - 1)), b = f(g(i)), c = f(g(i + 1)), d = f(g(i + 2)); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t); }, k = r.b, l = g(i + 1).b, same = k[0] === l[0] && k[1] === l[1]; return { c: [0, 1, 2].map(m => cr(q => q.c[m])), rx: cr(q => q.rx), ry: cr(q => q.ry), b: same ? [k[0], k[1], mix(k[2], l[2], t)] : k }; }));
    if (fat > 1) R = R.map(r => ({ ...r, rx: r.rx * fat, ry: r.ry * fat }));   // 거친 통은 각진 만큼 조금 부풀려 테두리 굵기를 맞춤
    const base = G.p.length / 3; R.forEach((r, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], d = [0, 1, 2].map(m => b.c[m] - a.c[m]), len = Math.hypot(...d) || 1, t = nrm(d), x = nrm(crs(up, t)), y = crs(t, x), sl = cl((a.rx + a.ry - b.rx - b.ry) / 2 / len, -2, 2), k = r.b || [0, 0, 0];
      for (let j = 0; j < n; j++){ const w = j / n * PI * 2, cx = K(w), sy = S(w), N = nrm([0, 1, 2].map(m => x[m] * cx / r.rx + y[m] * sy / r.ry)); V([0, 1, 2].map(m => r.c[m] + x[m] * cx * r.rx + y[m] * sy * r.ry), nrm(N.map((v, m) => v + t[m] * sl)), o.col || SK, k[0], k[1], k[2], o.part || 0); }
      if (i) for (let j = 0; j < n; j++){ const a1 = base + i * n + j, b1 = base + i * n + (j + 1) % n; G.i.push(a1 - n, b1 - n, b1, a1 - n, b1, a1); } });
    if (o.cap !== 0) for (const e of [0, R.length - 1]){ const r = R[e], q = R[e ? e - 1 : 1], t = nrm([0, 1, 2].map(m => r.c[m] - q.c[m])), f = (o.cap || .5) * Math.min(r.rx, r.ry), k = r.b || [0, 0, 0], m = V(r.c.map((v, j) => v + t[j] * f), t, o.col || SK, k[0], k[1], k[2], o.part || 0); for (let j = 0; j < n; j++){ const a = base + e * n + j, b = base + e * n + (j + 1) % n; e ? G.i.push(a, b, m) : G.i.push(b, a, m); } } }
  /* ---------- 관절: 0 엉덩이 1 가슴 2 머리 · 왼팔 3 4 5 · 오른팔 6 7 8 · 왼다리 9 10 11 · 오른다리 12 13 14 · 손 모양 15 16(편 손) 17 18(엄지) · 물건 19~25 ---------- */
  const J = [[-1, [0, .38, 0]], [0, [0, .47, 0]], [1, [0, .69, 0]], [1, [-.158, .605, 0]], [3, [-.19, .47, 0]], [4, [-.20, .345, 0]], [1, [.158, .605, 0]], [6, [.19, .47, 0]], [7, [.20, .345, 0]], [0, [-.08, .355, 0]], [9, [-.085, .215, 0]], [10, [-.085, .085, 0]], [0, [.08, .355, 0]], [12, [.085, .215, 0]], [13, [.085, .085, 0]], [5, [-.20, .345, 0]], [8, [.20, .345, 0]], [5, [-.20, .345, 0]], [8, [.20, .345, 0]], [5, [-.20, .30, 0]], [8, [.20, .30, 0]], [-1, [0, 0, 0]], [-1, [0, 0, 0]], [-1, [0, .165, -.27]], [-1, [0, .165, .25]], [-1, [0, .17, 0]]], NB = J.length;   // 19 20 스틱 · 21 계단 상자 · 22 자전거 몸통 23 앞바퀴 24 뒷바퀴 25 페달
  const SK = [.984, .745, .58], Z = [0, 0, 1];
  const row = (a, f) => a.map(f);
  const make3 = lv => { LV = lv; G = { p: [], n: [], c: [], k: [], i: [] };
  loft(row([[.345, .118, .094, 0, 0, 0], [.375, .134, .104, 0, 0, 0], [.398, .139, .108, 0, 1, .2], [.42, .133, .104, 0, 1, .4], [.47, .134, .102, 0, 1, .9], [.53, .147, .106, 1, 1, 0], [.585, .150, .102, 1, 1, 0], [.625, .128, .092, 1, 1, 0], [.652, .092, .078, 1, 1, 0], [.680, .086, .076, 1, 2, .3]], ([y, x, z, a, b, w]) => ({ c: [0, y, 0], rx: x, ry: z, b: [a, b, w] })), Z, { n: [16, 12, 10], part: 1, sm: [2, 1, 1] });
  loft(row([[.66, .064, .06, 1, 2, .3], [.74, .064, .06, 2, 2, 0]], ([y, x, z, a, b, w]) => ({ c: [0, y, 0], rx: x, ry: z, b: [a, b, w] })), Z, { n: [10, 6, 6] });
  const fist = (b, s) => { if (LV > 1) ball([s * .190, .281, 0], [.030, .027, .050], { b, sq: 3, nu: 8, nv: 4 }); else for (let f = 0; f < 4; f++) ball([s * .190, .279 + .003 * Math.abs(f - 1.5), (f - 1.5) * .0235], [.030, .026, .0138], { b, sq: 2.6, nu: [8, 6], nv: [4, 4] }); };   // 말린 네 손가락(흰 테두리에서는 한 덩이)
  for (const s of [-1, 1]){ const A = s < 0 ? 3 : 6, L = s < 0 ? 9 : 12, O = s < 0 ? 15 : 16, Th = O + 2;
    loft(row([[.128, .618, .050, 1, A, .5], [.155, .604, .058, 1, A, .9], [.176, .560, .055, A, A, 0], [.185, .515, .051, A, A + 1, .1], [.189, .490, .050, A, A + 1, .3], [.190, .470, .049, A, A + 1, .5], [.192, .450, .048, A, A + 1, .7], [.194, .425, .047, A, A + 1, .92], [.198, .385, .043, A + 1, A + 1, 0], [.199, .368, .038, A + 1, A + 1, 0], [.200, .348, .036, A + 1, A + 1, 0]], ([x, y, r, a, b, w]) => ({ c: [s * x, y, 0], rx: r, ry: r, b: [a, b, w] })), Z, { n: [10, 8, 6], part: 2 });
    loft(row([[.352, .027], [.325, .027]], ([y, r]) => ({ c: [s * .2, y, 0], rx: r, ry: r, b: [A + 2, A + 2, 0] })), Z, { n: [8, 6, 4] });   // 손목
    /* 주먹: 손등 + 말린 네 손가락 + 엄지 */
    ball([s * .204, .300, 0], [.038, .048, .050], { b: A + 2, sq: 2.7 }); fist(A + 2, s); ball([s * .168, .304, -.030], [.016, .031, .017], { b: A + 2, nu: [8, 6, 5], nv: [4, 4, 3], r: [.7, 0, 0] });
    /* 편 손 */
    ball([s * .203, .300, 0], [.025, .047, .047], { b: O, sq: 2.7 }); for (let f = 0; f < 4; f++) loft(row([[.268, .0142], [.232, .0142], [.202 + .008 * Math.abs(f - 1.4), .0115]], ([y, r]) => ({ c: [s * (.203 - (.268 - y) * .10), y, (f - 1.5) * .0255 * (1 + (.268 - y) * 6)], rx: r, ry: r, b: [O, O, 0] })), Z, { n: [8, 6, 5], cap: .9 }); loft(row([[.318, -.034, .017], [.292, -.064, .0155], [.264, -.080, .012]], ([y, z, r]) => ({ c: [s * .199, y, z], rx: r, ry: r, b: [O, O, 0] })), [1, 0, 0], { n: [8, 6, 5], cap: .9 });
    /* 엄지 척: 주먹에서 엄지만 앞으로 곧게 */
    ball([s * .204, .300, 0], [.038, .048, .050], { b: Th, sq: 2.7 }); fist(Th, s); loft(row([[.306, -.030, .019], [.306, -.070, .0175], [.308, -.104, .0155]], ([y, z, r]) => ({ c: [s * .190, y, z], rx: r, ry: r, b: [Th, Th, 0] })), [1, 0, 0], { n: [8, 6, 5], cap: .9 });
    loft(row([[.072, .385, .074, 0, L, .5], [.078, .345, .074, 0, L, .85], [.083, .300, .067, L, L, 0], [.085, .255, .060, L, L + 1, .12], [.085, .232, .058, L, L + 1, .32], [.085, .215, .057, L, L + 1, .5], [.085, .198, .056, L, L + 1, .68], [.085, .175, .054, L, L + 1, .9], [.085, .130, .050, L + 1, L + 1, 0], [.085, .102, .046, L + 1, L + 1, 0], [.085, .092, .041, L + 1, L + 2, .3], [.085, .066, .037, L + 2, L + 2, 0]], ([x, y, r, a, b, w]) => ({ c: [s * x, y, 0], rx: r, ry: r, b: [a, b, w] })), Z, { n: [12, 8, 7], part: 3 });
    loft(row([[.062, .034, .034, .032], [.046, .038, .042, .037], [.015, .041, .047, .041], [-.03, .038, .049, .038], [-.075, .032, .051, .032], [-.105, .028, .046, .027], [-.122, .024, .032, .019]], ([z, y, x, h]) => ({ c: [s * .087, y, z], rx: x, ry: h, b: [L + 2, L + 2, 0] })), [0, 1, 0], { n: [12, 9, 7], part: 4, cap: .5 }); }
  loft(row([[.690, .075, .075, -.030], [.700, .125, .120, -.022], [.717, .148, .146, -.015], [.745, .168, .170, -.008], [.80, .186, .190, 0], [.88, .200, .206, .006], [.96, .212, .216, .010], [1.04, .218, .220, .012], [1.11, .212, .214, .012], [1.18, .188, .190, .012], [1.235, .145, .146, .012], [1.268, .085, .086, .012]], ([y, x, z, o]) => ({ c: [0, y, o], rx: x, ry: z, b: [2, 2, 0] })), Z, { n: [24, 18, 16], part: 5, cap: .22, sm: [2, 1, 1] });
  for (const s of [-1, 1]){ ball([s * .222, .905, .02], [.036, .068, .048], { b: 2, r: [0, s * .5, s * -.12] }); if (!LV) ball([s * .240, .902, .006], [.017, .040, .026], { b: 2, col: [.83, .53, .38], nu: 8, nv: 4, r: [0, s * .5, 0] }); }
  /* ---------- 물건 ---------- */
  const tube = (P, r, b, col, n = [5, 4, 3]) => loft(P.map(c => ({ c, rx: r, ry: r, b: [b, b, 0] })), Math.abs(P[1][1] - P[0][1]) > .02 ? Z : [0, 1, 0], { n, col, cap: .4 });
  for (const s of [-1, 1]){ const b = s < 0 ? 19 : 20, x = s * .20, y = .292; tube([[x, y, -.085], [x, y, .06]], .017, b, [.22, .22, .25]); tube([[x, y, .06], [x, y, .47]], .0095, b, [.93, .42, .16]); ball([x, y, .455], [.024, .024, .007], { b, col: [.2, .2, .22], nu: [8, 6, 5], nv: [4, 3, 3] }); }   // 등산 스틱: 주먹에 쥔 채 아래로
  ball([0, .058, 0], [.225, .058, .115], { b: 21, sq: 9, nu: [20, 16, 16], nv: [10, 8, 6], col: [.98, .72, .22], part: 6 });   // 계단 상자
  { const fr = [.17, .66, .62], bk = [.17, .17, .19], hoop = (c, R, r, b, col) => { const m = [18, 14, 11][LV], k = 4, base = G.p.length / 3; for (let i = 0; i < m; i++) for (let j = 0; j < k; j++){ const a = i / m * PI * 2, w = (j + .5) / k * PI * 2, d = R + r * K(w); V([c[0] + r * S(w), c[1] + d * K(a), c[2] + d * S(a)], [S(w), K(w) * K(a), K(w) * S(a)], col, b, b, 0, 0); } for (let i = 0; i < m; i++) for (let j = 0; j < k; j++){ const a = base + i * k + j, d = base + ((i + 1) % m) * k + j, e = base + i * k + (j + 1) % k, f = base + ((i + 1) % m) * k + (j + 1) % k; G.i.push(a, d, e, d, f, e); } };
    for (const [b, z] of [[23, -.27], [24, .25]]){ hoop([0, .165, z], .145, .020, b, bk); if (!LV) for (let i = 0; i < 4; i++){ const a = i * PI / 4, u = [0, K(a) * .14, S(a) * .14]; loft([-1, 1].map(q => ({ c: [0, .165 + u[1] * q, z + u[2] * q], rx: .0045, ry: .0045, b: [b, b, 0] })), [1, 0, 0], { n: 3, col: [.8, .8, .84], cap: 0 }); } if (!LV) ball([0, .165, z], [.028, .018, .018], { b, col: [.75, .75, .8], nu: 6, nv: 3 }); }
    for (const s of [-1, 1]) tube([[s * .034, .165, -.27], [s * .034, .345, -.245]], .011, 22, fr); tube([[-.04, .345, -.245], [.04, .345, -.245]], .014, 22, fr); tube([[0, .345, -.245], [0, .50, -.215]], .015, 22, fr); tube([[-.215, .505, -.205], [0, .50, -.215], [.215, .505, -.205]], .013, 22, [.78, .78, .82]); for (const s of [-1, 1]) tube([[s * .165, .505, -.206], [s * .235, .505, -.204]], .020, 22, bk);
    tube([[0, .40, -.235], [0, .17, 0]], .017, 22, fr); tube([[0, .17, 0], [0, .355, .10]], .015, 22, fr); tube([[0, .165, .25], [0, .34, .09]], .010, 22, fr); if (LV < 2) ball([0, .372, .085], [.062, .024, .095], { b: 22, col: bk, nu: [10, 8, 6], nv: [5, 4, 3] }); if (LV < 2) ball([0, .43, -.265], [.034, .034, .022], { b: 22, col: [1, .92, .5], nu: [10, 8, 6], nv: [6, 4, 4] });
    for (const s of [-1, 1]){ tube([[s * .035, .17, 0], [s * .035, .17 + s * .065, 0]], .009, 25, [.6, .6, .65]); } }
  for (let i = 0; i < G.i.length; i += 3){ const [a, b, c] = [0, 1, 2].map(j => G.i[i + j]), P = k => G.p.slice(k * 3, k * 3 + 3), p = P(a), u = P(b).map((v, m) => v - p[m]), w = P(c).map((v, m) => v - p[m]), n = crs(u, w); let d = 0; for (const k of [a, b, c]) for (let m = 0; m < 3; m++) d += n[m] * G.n[k * 3 + m]; if (d < 0){ G.i[i + 1] = c; G.i[i + 2] = b; } }   // 겉이 모두 바깥을 보게
  /* 관절별로 모아 두고, 그 칸에 보이는 것만 그림(안 쓰는 손 모양·물건은 건너뜀) → 한 번에 6,900~8,900면 */
  const RUN = (() => { const g = J.map(() => []); for (let i = 0; i < G.i.length; i += 3) g[G.k[G.i[i] * 4]].push(G.i[i], G.i[i + 1], G.i[i + 2]); G.i = [].concat(...g); let a = 0; return g.map(x => { a += x.length; return [a - x.length, x.length]; }); })();
  return Object.assign(G, { RUN }); }, GS = [0, 1, 2].map(make3);
  /* ---------- 겉면 ---------- */
  const SKN = `attribute vec3 p,n; attribute vec4 k; uniform mat4 uB[${NB}],uP;`, SK2 = 'mat4 m=uB[int(k.x+.5)]*(1.-k.z)+uB[int(k.y+.5)]*k.z; vec4 w=m*vec4(p,1.); vec3 N0=mat3(m)*n; gl_Position=uP*w; float sc=min(1.,length(m[0].xyz)); if(sc<.02){ gl_Position=vec4(0.,0.,-9.,1.); return; }';
  const VSO = SKN + 'uniform vec2 uO; void main(){ ' + SK2 + ' vec4 e=uP*vec4(w.xyz+normalize(N0+vec3(1e-5))*.01,1.); vec2 d=e.xy/e.w-gl_Position.xy/gl_Position.w; d.x*=uO.y; d/=max(length(d),1e-5); d.x/=uO.y; gl_Position.xy+=d*uO.x*sc*gl_Position.w; gl_Position.z+=.006*gl_Position.w; }', FSO = 'precision mediump float; uniform vec4 uC; void main(){ gl_FragColor=uC; }';
  const VSH = SKN + 'attribute vec3 c; varying vec3 r,N,q,rn; varying float pt; void main(){ r=p; rn=n; q=c; pt=k.w; N=vec3(0.); ' + SK2 + ' N=N0; }';
  /* 옷 자리는 몸의 자리(r)를 보고 칠함. uK: 0 윗옷 1 어깨 2 소매 3 줄·지퍼·깃·끝단 4 가슴 띠 5 바지 6 바지 옆 7 바지 끝 8 종아리 */
  const FSH = `#extension GL_OES_standard_derivatives : enable
  precision highp float; varying vec3 r,N,q,rn; varying float pt; uniform vec3 uK[9]; uniform sampler2D tF; uniform vec3 uE;
  float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
  vec3 fc(float e,vec2 u){ return texture2D(tF,vec2((mod(e,4.)+clamp(u.x,.008,.992))/4.,(floor(e/4.)+clamp(u.y,.004,.996))/2.)).rgb; }
  void main(){ vec3 c=q, sk=vec3(.984,.745,.58), ik=vec3(.07,.06,.07); float ax=abs(r.x), f=max(fwidth(r.y),.0015), fx=max(fwidth(r.x),.0015), sh=1., tex=0.;
    if(pt>.5&&pt<1.5){ float yk=.572; c=mix(uK[0],uK[4],smoothstep(-f,f,.026-abs(r.y-.512))); c=mix(c,uK[1],smoothstep(yk-f,yk+f,r.y)); c=mix(c,uK[3],1.-smoothstep(.0032,.0032+f,abs(r.y-yk)));
      c=mix(c,uK[3],smoothstep(.648-f,.648+f,r.y)); if(rn.z<-.2){ float z=1.-smoothstep(.0058,.0058+fx,ax); c=mix(c,ik,1.-smoothstep(.0100,.0100+fx,ax)); c=mix(c,uK[3],z); } float rb=1.-smoothstep(.404-f,.404+f,r.y); c=mix(c,uK[3]*(.86+.14*step(.5,fract(atan(r.x,r.z)*9.))),rb); c=mix(c,ik,1.-smoothstep(.0014,.0014+f,abs(r.y-.404))); c=mix(c,ik,1.-smoothstep(.0014,.0014+f,abs(r.y-.648))); if(r.y<.376) c=uK[5];
      if(rn.z<-.2){ float d=abs((ax-.078)+(r.y-.445)*.45); c=mix(c,ik,(1.-smoothstep(.0022,.0022+f,d))*step(.424,r.y)*step(r.y,.470)); } }
    else if(pt<2.5&&pt>1.5){ float y=r.y; c=mix(uK[2],uK[1],smoothstep(.560-f,.560+f,y)); c=mix(c,uK[3],(1.-smoothstep(.0085,.0085+f,abs(r.z)))*step(.35,sign(r.x)*rn.x)); c=mix(c,uK[3],1.-smoothstep(.374,.374+f,y)); c=mix(c,ik,1.-smoothstep(.0012,.0012+f,abs(y-.374))); }
    else if(pt<3.5&&pt>2.5){ float y=r.y; c=mix(uK[8],uK[5],smoothstep(.165-f,.165+f,y)); c=mix(c,uK[6],(1.-smoothstep(.021,.021+f,abs(r.z)))*step(.35,sign(r.x)*rn.x)); c=mix(uK[7],c,smoothstep(.106-f,.106+f,y)); c=mix(c,ik,1.-smoothstep(.0012,.0012+f,abs(y-.106))); c=mix(vec3(.96),c,smoothstep(.088-f,.088+f,y)); }
    else if(pt<4.5&&pt>3.5){ c=mix(vec3(.80),vec3(.965),smoothstep(.024-f,.024+f,r.y)); c=mix(c,ik,1.-smoothstep(.0014,.0014+f,abs(r.y-.024))); if(r.y>.045){ float l=abs(fract((r.z+.075)*36.)-.5); c=mix(c,ik,(1.-smoothstep(.10,.16,abs(l-.28)))*step(abs(r.z+.040),.036)*step(abs(ax-.087),.030)*.85); } if(r.z<-.080&&r.y>.024) c=mix(c,ik,1.-smoothstep(.0015,.0035,abs(length(vec2(ax-.087,r.z+.080))-.040)))*1.; }
    else if(pt>4.5&&pt<5.5){ float h=r.y-.70, ed=.345-.12*smoothstep(-.10,.10,r.z); float hr=smoothstep(ed-.01,ed+.01,h+.018*vn(r.xz*90.+r.y*40.)); hr=max(hr,smoothstep(.035,.055,r.z)*smoothstep(.12,.15,h)); vec3 hc=vec3(.125,.115,.12)*(.75+.7*vn(vec2(r.x*150.,r.y*110.+r.z*150.))); c=mix(sk,hc,hr); vec2 u=vec2(-r.x/.460+.5,1.-(r.y-.690)/.600); if(u.x>.0&&u.x<1.&&u.y>.0&&u.y<1.){ vec3 a=fc(uE.x,u); if(uE.z>0.) a=mix(a,fc(uE.y,u),uE.z); tex=smoothstep(.10,.42,-rn.z); c=mix(c,a,tex); } }
    if(pt>5.5){ c=mix(c,vec3(1.,.93,.62),smoothstep(.092-f,.092+f,r.y)); c=mix(c,ik,1.-smoothstep(.0016,.0016+f,abs(r.y-.092))); }
    vec3 M=normalize(N), L=normalize(vec3(-.45,.62,.64)); float d=dot(M,L); float s1=smoothstep(-.02,.10,d+.06); s1=mix(s1,max(s1,smoothstep(-.35,.1,d)),tex); c*=mix(vec3(.70,.66,.74),vec3(1.),s1); c*=1.+.06*smoothstep(.75,.95,d); gl_FragColor=vec4(min(c,1.),1.); }`;
  const VS3 = 'attribute vec3 p; attribute vec2 u; attribute vec4 c; attribute float k; uniform mat4 uP; varying vec2 w; varying vec4 q; varying float g; void main(){ w=u; q=c; g=k; gl_Position=uP*vec4(p,1.); }', FS3 = 'precision highp float; varying vec2 w; varying vec4 q; varying float g; void main(){ float d=g<.5?length(w):max(abs(w.x),abs(w.y)); if(d>1.) discard; vec3 c=d>(g<.5?.80:.74)?vec3(.10,.09,.10):q.rgb; gl_FragColor=vec4(c*q.a,q.a); }';
  const VS2 = 'attribute vec2 a; uniform mat4 uP; uniform vec4 uS; varying vec2 u; void main(){ u=a; gl_Position=uP*vec4(uS.x+a.x*uS.z,uS.w>0.?.003:0.,uS.y+a.y*uS.z*.8,1.); }', FS2 = 'precision highp float; varying vec2 u; uniform vec4 uS; void main(){ float a=smoothstep(1.,.35,length(u))*uS.w; gl_FragColor=vec4(0.,0.,0.,a); }';

  /* ---------- 자세: 이름마다 '언제부터 어디로'를 층층이 쌓음. 용수철 꼴이라 처음은 부드럽고, 닿은 뒤 살짝 지나쳤다 돌아옴 ---------- */
  const LAG = { hp: .04, hy: .03, hr: .05, ct: .02, cp: .02, le: .03, re: .03, lw: .06, rw: .06 };
  const spring = (x, d, o) => { if (x <= 0) return 0; if (!o){ const a = 3.6 * x / d; return 1 - Math.exp(-a) * (1 + a); } const b = 2.16 / d, a = (o === 2 ? .95 : 1.46) / d; return 1 - Math.exp(-a * x) * (K(b * x) + a / b * S(b * x)); };   // o: 0 = 지나치지 않음 · 1 = 12% · 2 = 25%
  const val = (T, k, t, v0 = 0) => { let v = v0; t -= LAG[k] || 0; const a = T[k]; if (a) for (const [t0, x, d, o] of a){ if (t <= t0) break; v += (x - v) * spring(t - t0, d, o); } return v; };
  function track(L){ const T = {}; for (const [t, d, o, P] of L) for (const k in P){ const both = { o: ['lo', 'ro'], h: ['lh', 'rh'], a: ['la', 'ra'], b: ['lb', 'rb'], e: ['le', 're'], x: ['lx', 'rx'], w: ['lw', 'rw'] }[k] || [k]; for (const q of both) (T[q] = T[q] || []).push([t, P[k], d, o]); } for (const k in T) T[k].sort((a, b) => a[0] - b[0]); return T; }
  const PLAY = {}; for (const k in DM_PLAY) PLAY[k] = Object.assign({}, DM_PLAY[k]);
  for (const k in PLAY){ const P = PLAY[k]; P.T = track(P.pose); const R = P.run; P.ph = t => { let s = 0; for (let i = 0; i < R.length; i++){ const [a, v] = R[i], b = i + 1 < R.length ? R[i + 1][0] : 1e9; if (t <= a) break; const e = Math.min(t, b), w = Math.min(.25, b - a), p = i ? R[i - 1][1] : v, x = Math.min(e - a, w); s += p * x + (v - p) * x * x / (2 * w) + v * Math.max(0, e - a - w); } return s * PI; }; }   // 한 걸음 = 반 바퀴
  const W0 = 184, H0 = 224, FEET = 24, SC = 119, D = 4.2, EYE = .42;   // 그림판(css px) · 발이 그림판 아래에서 몇 px · 1m가 몇 px
  function sole(m, s){ let y = 1e9; for (const z of [.055, -.03, -.110]) for (const x of [-.03, .03]) y = Math.min(y, at(m, [s * .087 + x, .003, z])[1]); return y; }
  /* 두 마디 팔다리를 정한 자리에 닿게: d = 어깨(엉덩이)에서 손목(발목)까지, g = 굽는 쪽 → [앞뒤, 옆, 굽힘] */
  function reach(d, l1, l2, g){ const L = Math.min(Math.hypot(...d), (l1 + l2) * .998), c = cl((L * L - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1), E = Math.acos(c), y0 = -(l1 + l2 * c), b = Math.asin(cl(-d[0] / y0, -1, 1)), y1 = K(b) * y0, z1 = -g * l2 * S(E); let a = Math.atan2(d[2], d[1]) - Math.atan2(z1, y1); a = Math.atan2(S(a), K(a)); return [a, b, g * E]; }
  const SIDE = .05;   // 문 앞으로 나오면 오른쪽으로 조금 비켜 섬(왼손이 화면 끝에 안 잘리게)
  const PALM = 1.35;   // 팔을 들면 편 손바닥이 앞을 봄
  function pose(P, t){   // → 관절 행렬
    const T = P.T, v = (k, d) => val(T, k, t, d), q = P.ph(t), Jg = v('J'), Am = v('A', 1), Kn = v('K'), st = v('st', .06), lean = v('lean'), B = v('B'), Wv = v('W'), Bf = P.bf || 2.4, beat = S(t * 2 * PI * Bf), bq = Math.abs(S(t * PI * Bf)), bike = P.mode === 'bike';
    let y = 0, jt = 0, c = v('c'); for (const [a, d, h] of P.air || []){ const x = (t - a) / d; if (x > 0 && x < 1){ y = Math.max(y, h * 4 * x * (1 - x)); jt = Math.max(jt, S(x * PI) * Math.min(1, h * 8)); } }
    const A = .95 * Jg, leg = p => { const h = S(p), sw = Math.max(0, S(p - 1.0)); return [h * A * (h > 0 ? 1.05 : .75) + .10 * Jg + Kn * Jg * Math.max(0, h) ** 1.5, (.22 + 1.45 * sw * sw) * Jg + Kn * Jg * 1.3 * Math.max(0, h) ** 1.5, (-.45 * Math.max(0, S(p - 1.7)) + .25 * Math.max(0, S(p + .6))) * Jg]; };
    const Lg = [leg(q), leg(q + PI)], e = J.map(() => [0, 0, 0]), o = J.map(() => [0, 0, 0]), roll = v('roll') + (.05 + .05 * v('H')) * S(q) * Jg + .05 * beat * B, sway = ((.018 + .03 * v('H')) * S(q + .3) * Jg + .050 * beat * B), cc = c + .42 * bq * B;
    e[0] = [-lean - .06 * Jg, v('tw') + .24 * S(q) * Jg * Am, roll]; e[1] = [-v('cp') - .25 * cc, v('ct') - .44 * S(q) * Jg * Am, v('cr') - roll * 1.5 - .06 * beat * B];
    [[9, -1], [12, 1]].forEach(([i, s], n) => { const [h, k, f] = Lg[n], u = jt * (n ? .55 : .95), th = h + cc * .95 + u * .9 + lean, kn = k + cc * 1.75 + u * 1.5; e[i] = [th, 0, s * (st + .04) - roll - sway * 1.6]; e[i + 1] = [-kn, 0, -s * st * .35]; e[i + 2] = [-(th - kn) + lean + .06 * Jg + f * -1 - jt * .55, s * -.18, -(s * (st + .04) - roll - sway * 1.6) + s * st * .35 - roll]; });
    const am = .95 * Jg * Am, ar = s => -s * S(q) * am, Ej = v('Ej', 1);   // 팔은 다리와 엇갈림
    [[3, -1, 'l'], [6, 1, 'r']].forEach(([i, s, n]) => { const up = cl(v(n + 'b') / 1.6, 0, 1), jg = Jg * Am * (1 - up), a = v(n + 'a') + ar(s) * (1 - up), E = v(n + 'e') + (1.55 * jg - .25 * s * S(q) * jg) * Ej, b = v(n + 'b') + .16 * jg + B * .30 * S(t * 4 * PI * Bf - 1.2), wv = n === 'r' ? Wv : v('Wl'); e[i] = [a, v(n + 'x') * s, s * (.10 + b)]; e[i + 1] = [E * (1 - .75 * up), 0, s * (E * .55 * up + .12 * B * beat + wv * .55 * S(t * 2 * PI * 3.1))]; e[i + 2] = [v(n + 'w'), s * PALM * ss(.5, 1.4, v(n + 'b')) * (1 - cl(Math.abs(v(n + 'h') + cl(wv * 1.2, 0, 1) - 1), 0, 1)), wv * .35 * S(t * 2 * PI * 3.1 - .7)]; });
    e[2] = [v('hp') + lean * .75 + .06 * Jg - .05 * S(2 * q + .9) * Jg + .25 * cc * .6 - .05 * bq * B, v('hy') - v('tw') - v('ct') + .16 * S(q) * Jg * Am, v('hr') + .07 * S(q - .5) * Jg - roll * .4 + .10 * S(t * 2 * PI * 1.2 - .4) * B]; o[2][1] = -.010 * K(2 * q - .6) * Jg;
    o[0][0] = v('X') + sway;
    /* 계단: 왼발 오름 → 오른발 오름 → 왼발 내림 → 오른발 내림. 발은 정한 자리에 붙음 */
    let foot = null, ry = null, rz = 0; const X0 = v('X'), box = P.box ? v('box') : 0;
    if (P.box){ const [b0, cy, n, f1] = P.box, p0 = cl((t - b0) / cy, 0, n), p = p0 >= n ? 0 : p0 % 1, w = ss(b0 - .12, b0, t) * (1 - ss(f1 - .1, f1, t)), H = .116, zg = .13, zb = -.01;
      const mv = (a, b, c1, d) => p < a ? [0, 0] : p < b ? [ss(a, b, p), S((p - a) / (b - a) * PI)] : p < c1 ? [1, 0] : p < d ? [1 - ss(c1, d, p), S((p - c1) / (d - c1) * PI)] : [0, 0], top = p0 >= n ? ss(b0 + cy * n, b0 + cy * n + .22, t) : 0, hop = p0 >= n ? S(cl((t - b0 - cy * n) / .22, 0, 1) * PI) : 0;
      const fl = mv(0, .22, .50, .72), fr = mv(.24, .46, .74, .96), bd = mv(.12, .42, .60, .92), ft = (f, s) => { const k = Math.max(f[0], top); return [s * (.085 + st * .25), H * k + .05 * f[1] + .07 * hop + .085, mix(zg, zb, k)]; };
      foot = [ft(fl, -1), ft(fr, 1), w]; const k = Math.max(bd[0], top); ry = [H * k + .012 * bd[1] + .07 * hop - .030 - .10 * cc, w]; rz = mix(zg, zb, k) * w; }
    if (bike){ const a = q, R1 = .065; foot = [[-.085, .17 + R1 * K(a) + .062, -R1 * S(a)], [.085, .17 - R1 * K(a) + .062, R1 * S(a)], 1]; ry = [.052, 1]; e[0][0] = -.22 - lean; e[0][2] = 0; e[0][1] = 0; o[0][0] = 0; rz = .045; }
    const XF = SIDE * (1 - ss(0, 1.6, v('z'))), wh = v('wh'), root = y0 => { let m = trs([XF, y0, -v('z')], [0, PI + v('yaw'), 0]); if (bike) m = mul(m, mul(trs([0, .02, .25], [wh, 0, v('bl')]), trs([0, -.02, -.25], [0, 0, 0]))); return m; };
    let gyF = 0; const build = rt => { const M = [], loc = (p, w) => { const m = M[p], d = [0, 1, 2].map(i => w[i] - m[12 + i]); return [0, 1, 2].map(i => m[i * 4] * d[0] + m[i * 4 + 1] * d[1] + m[i * 4 + 2] * d[2]); };
      J.forEach(([p, c0], i) => { const P0 = p < 0 ? [0, 0, 0] : J[p][1], off = [c0[0] - P0[0] + o[i][0], c0[1] - P0[1] + o[i][1], c0[2] - P0[2] + o[i][2]];
        if (foot && foot[2] > 0 && (i === 9 || i === 12)){ const f = foot[i === 9 ? 0 : 1], d = loc(p, at(rt, [f[0], f[1] - (bike ? 0 : gyF), f[2]])).map((x, m) => x - off[m]), [a, b, E] = reach(d, .14, .13, -1), w = foot[2]; e[i] = [mix(e[i][0], a, w), 0, mix(e[i][2], b, w)]; e[i + 1] = [mix(e[i + 1][0], E, w), 0, mix(e[i + 1][2], 0, w)]; e[i + 2] = [mix(e[i + 2][0], -(e[0][0] + a + E) + (bike ? .12 * S(q + (i > 9 ? PI : 0)) : 0), w), mix(e[i + 2][1], 0, w), mix(e[i + 2][2], -b - e[0][2], w)]; }
        if (bike && (i === 3 || i === 6)){ const s = i === 3 ? -1 : 1, w = 1 - cl(v(s < 0 ? 'lo' : 'ro'), 0, 1), d = loc(p, at(rt, [s * .198, .520, -.175])).map((x, m) => x - off[m]), [a, b, E] = reach(d, .137, .126, 1); e[i] = [mix(e[i][0], a, w), mix(e[i][1], 0, w), mix(e[i][2], b, w)]; e[i + 1] = [mix(e[i + 1][0], E, w), 0, mix(e[i + 1][2], 0, w)]; e[i + 2] = [mix(e[i + 2][0], .35, w), 0, mix(e[i + 2][2], 0, w)]; }
        M[i] = mul(p < 0 ? rt : M[p], trs(off, e[i])); }); return M.map((m, i) => mul(m, trs([-J[i][1][0], -J[i][1][1], -J[i][1][2]], [0, 0, 0]))); };
    o[0][2] += rz; const bones = J.length; e[23] = [-q * .5, 0, 0]; e[24] = [-q * .5, 0, 0]; e[25] = [-q, 0, 0];
    let M = build(root(0)); const low = Math.min(sole(M[11], -1), sole(M[14], 1)), jw = ss(.1, .9, Jg), hi = .010 + .034 * S(q - .25) ** 2; let gy = mix(-low, hi, jw); if (ry) gy = mix(gy, ry[0], ry[1]); if (bike){ o[0][1] = ry[0] + .006 * S(2 * q); gy = 0; } gyF = gy; M = build(root(gy + y));   // 서 있을 때는 낮은 발을 땅에, 뛸 때는 디딘 다리가 몸 밑을 지날 때 가장 낮고 두 발이 뜰 때 가장 높게
    if (!bike && foot && foot[2] > 0){ o[9][1] = 0; }
    /* 손 모양: 0 주먹 1 편 손 2 엄지 → 안 쓰는 모양은 한 점으로 줄임. 물건도 쓰는 응원에서만 */
    const hide = (i, k) => { const c0 = J[i][1]; const m = trs(c0, [0, 0, 0], Math.max(k, .001)); M[i] = mul(M[i], mul(m, trs([-c0[0], -c0[1], -c0[2]], [0, 0, 0]))); };
    for (const [f, op, th] of [[5, 15, 17], [8, 16, 18]]){ const h = v(f === 5 ? 'lh' : 'rh') + cl((f === 8 ? Wv : v('Wl')) * 1.2, 0, 1), kO = 1 - cl(Math.abs(h - 1), 0, 1), kT = 1 - cl(Math.abs(h - 2), 0, 1); M[op] = M[f].slice(); M[th] = M[f].slice(); const kF = 1 - cl(Math.abs(h), 0, 1), kM = Math.max(kF, kO, kT), z = i => i === kM ? cl(i * 1.8, 0, 1) : 0; hide(op, z(kO)); hide(th, z(kT) * (kT > kO ? 1 : 0)); hide(f, z(kF) * (kF > kO ? 1 : 0)); }
    if (P.mode !== 'pole') for (const i of [19, 20]) hide(i, 0); if (!bike) for (const i of [22, 23, 24, 25]) hide(i, 0);
    M[21] = trs([SIDE, 0, -v('bz', -.02)], [0, 0, 0], Math.max(.001, box));
    let f0 = 0, f1 = 0, fw = 0; for (const [a, x] of P.face){ if (t < a) break; f0 = f1; f1 = x; fw = cl((t - a) / .07, 0, 1); } if (fw >= 1){ f0 = f1; fw = 0; }
    return { M, f: [f0, f1, fw], sh: [XF - X0 - sway, -v('z') + (bike ? .02 : 0), (bike ? .24 : .25) - Math.min(.09, y * .5), .30 * (1 - cl(y * 3, 0, .6))] };
  }
  /* ---------- 흙먼지 · 색종이 · 손뼉 빛줄기 · 땀: 모두 때만 보고 셈 ---------- */
  const rnd = i => { const v = S(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }, CONF = [[1, .42, .42], [1, .82, .25], [.36, .78, .95], [.55, .86, .45], [.86, .56, .95]];
  function bits(P, t){ const o = [], put = (x, y, z, a, b, r, c, al, kind) => { const C0 = K(r), S0 = S(r); for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) o.push(x + SIDE + C0 * u * a - S0 * w * b, y + S0 * u * a + C0 * w * b, z, u, w, c[0], c[1], c[2], al, kind); };
    for (const [k, t0, n, x0, y0] of P.fx || []){ const d = t - t0; if (d < 0) continue;
      if (k === 'dust' && d < .55) for (let i = 0; i < n; i++){ const s = i % 2 ? 1 : -1, g = 1 - Math.exp(-d * 7), a = rnd(i + t0 * 9); put(x0 + s * (.10 + (.16 + .16 * a) * g), .035 + (.05 + .09 * rnd(i + 7)) * g, .05 + .1 * a, .030 + .035 * g * (.6 + .6 * rnd(i + 3)), .030 + .035 * g * (.6 + .6 * rnd(i + 3)), 0, [1, .97, .92], .95 * (1 - ss(.25, .55, d)), 0); }
      if (k === 'conf' && d < 2.6) for (let i = 0; i < n; i++){ const a = rnd(i) * PI * 2, sp = .5 + 1.1 * rnd(i + 50), dr = (1 - Math.exp(-d * 2.6)) / 2.6; put(x0 + K(a) * sp * .62 * dr * 2 + .04 * S(d * 5 + i), y0 + (1.0 + 1.5 * rnd(i + 90)) * dr - .30 * d * d, .12 * S(a) + .1, .020, .012 + .008 * Math.abs(S(d * 9 + i)), d * (4 + 5 * rnd(i + 20)) + i, CONF[i % 5], 1 - ss(2.0, 2.6, d), 1); }
      if (k === 'spark' && d < .22) for (let i = 0; i < 8; i++){ const a = i / 8 * PI * 2 + .2, g = d / .22; put(x0 + K(a) * (.09 + .10 * g), y0 + S(a) * (.09 + .10 * g), .45, .030 * (1 - g * .6), .0075, a, [1, .80, .16], 1 - g * g, 1); }
      if (k === 'drop' && d < .6) for (let i = 0; i < n; i++){ const s = i % 2 ? 1 : -1, a = .6 + rnd(i + t0) * .7; put(x0 + s * (.20 + K(a) * .75 * d), y0 + S(a) * .8 * d - 1.5 * d * d, .2, .013, .020, s * -.5, [.50, .80, 1], 1 - ss(.4, .6, d), 0); } }
    return o; }
  function make(cv, gl){
    if (!gl.getExtension('OES_standard_derivatives')) return null; const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (v, f, at) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const U = {}; return { p, u: n => n in U ? U[n] : U[n] = gl.getUniformLocation(p, n) }; };
    const A = prog(VSH, FSH, ['p', 'n', 'k', 'c']), O = prog(VSO, FSO, ['p', 'n', 'k']), Bp = prog(VS2, FS2, ['a']), Cp = prog(VS3, FS3, ['p', 'u', 'c', 'k']), db = gl.createBuffer(), buf = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
    const BF = GS.map(G => ({ vb: ['p', 'n', 'k', 'c'].map(k => buf(gl.ARRAY_BUFFER, new Float32Array(G[k]))), ib: buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(G.i)), RUN: G.RUN })), qb = buf(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), tx = gl.createTexture(); gl.clearColor(0, 0, 0, 0);
    return {
      face(img){ gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); },
      suit(c){ gl.useProgram(A.p); gl.uniform3fv(A.u('uK'), new Float32Array(c)); },
      clear(){ gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
      draw(kind, t, lt){   // lt = 풍경이 무거운 자리: 거친 몸 + 먹선만(5천 면 아래)
        const w = cv.width, h = cv.height, P = pose(PLAY[kind], t), n = .5, f = 20, sx = 2 * SC / W0 * D, sy = 2 * SC / H0 * D, foot = -1 + 2 * FEET / H0;
        const pr = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); pr[9] = -(foot + EYE * sy / D); const VP = mul(pr, trs([0, -EYE, -D], [0, 0, 0]));
        gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
        gl.useProgram(Bp.p); gl.uniformMatrix4fv(Bp.u('uP'), false, VP); gl.uniform4fv(Bp.u('uS'), P.sh); for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const all = new Float32Array(NB * 16), z = mix(1, .7, cl(-P.sh[1] / 2.9, 0, 1)); P.M.forEach((m, i) => all.set(m, i * 16)); this.tri = 0; gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW);
        const pass = (Q, lv, o, c) => { const B = BF[lv]; gl.useProgram(Q.p); gl.uniformMatrix4fv(Q.u('uB'), false, all); gl.uniformMatrix4fv(Q.u('uP'), false, VP); if (c){ gl.uniform2f(Q.u('uO'), o * 2 / H0, w / h); gl.uniform4fv(Q.u('uC'), c); } else { gl.uniform3fv(Q.u('uE'), P.f); gl.uniform1i(Q.u('tF'), 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx); }
          for (let i = 0; i < 4; i++) if (c && i > 2) gl.disableVertexAttribArray(i); else { gl.bindBuffer(gl.ARRAY_BUFFER, B.vb[i]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 4 : 3, gl.FLOAT, false, 0, 0); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.ib); gl.cullFace(c ? gl.FRONT : gl.BACK);
          const vis = []; B.RUN.forEach(([a, n], i) => { const m = P.M[i]; if (!n || Math.hypot(m[0], m[1], m[2]) < .02) return; const l = vis[vis.length - 1]; if (l && l[0] + l[1] === a) l[1] += n; else vis.push([a, n]); }); for (const [a, n] of vis){ gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, a * 2); this.tri += n / 3; } };
        if (!lt) pass(O, 2, 3.0 * z, [1, 1, 1, 1]); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); pass(O, lt ? 2 : 1, (lt ? 1.7 : 1.35) * z, [.055, .047, .055, 1]); pass(A, lt ? 1 : 0);   // 흰 테두리 → 먹선 → 몸
        const F = bits(PLAY[kind], t); if (F.length){ gl.disable(gl.CULL_FACE); gl.useProgram(Cp.p); gl.uniformMatrix4fv(Cp.u('uP'), false, VP); gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(F), gl.DYNAMIC_DRAW); [[3, 0], [2, 12], [4, 20], [1, 36]].forEach(([n, of], i) => gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, of)); gl.drawArrays(gl.TRIANGLES, 0, F.length / 10); }
      } };
  }
  return { make, PLAY, pose, tri: G.i.length / 3 };
}

/* 1순위: 따로 도는 일꾼(Worker)에서 그림 → 앱 본체가 바빠도 부드러움 · 2순위: 앱 본체에서 그림. 둘 다 시각은 performance.now 로 재므로 늦어지지 않음 */
function dmWorker(){
  let R, core, id = 0, cv; const raf = self.requestAnimationFrame ? f => requestAnimationFrame(f) : f => setTimeout(f, 16);
  onmessage = async e => { const m = e.data; try {
    if (m.cv){ cv = m.cv; const gl = dmGL(cv); if (!gl) throw new Error('그래픽 없음'); cv.addEventListener('webglcontextlost', () => postMessage({ err: '그래픽 빼앗김' })); core = dmCore(); R = core.make(cv, gl); if (!R) throw new Error('그래픽 모자람'); R.face(await createImageBitmap(new Blob([m.img], { type: 'image/webp' }))); R.suit(new Array(27).fill(.5)); R.draw('arr', 2.5); R.clear(); gl.finish(); postMessage({ ok: 'load' }); return; }
    if (m.play){ const my = id = m.play, P = core.PLAY[m.k], t0 = performance.now() + m.at; let n = 0, rt = 0, rn = 0, gap = 0, ld = 0; R.suit(m.suit); R.clear();
      const step = () => { if (my !== id) return; const now = performance.now(), t = (now - t0) / 1000; if (t >= P.dur){ R.clear(); postMessage({ ok: 'end', my, n }); return; } if (t >= 0 && now - ld >= gap){ ld = now; R.draw(m.k, t, m.lt); if (!n++) postMessage({ ok: 'play', my }); if (now - rt > 300){ if (rt){ const f = (n - rn) * 1000 / (now - rt); postMessage({ ok: 'rate', my, r: f }); if (f < 45) gap = 20; } rt = now; rn = n;   /* 1초 45칸을 못 그리는 폰에서는 30칸까지만 그려 풍경에 양보 */ } } raf(step); }; step(); return; }
    if (m.stop){ id = -1; R && R.clear(); }
  } catch (x){ postMessage({ err: String(x.message || x) }); } };
}
function dmGL(cv){ return cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false, preserveDrawingBuffer: false }); }
/* 옷 12벌: 겉옷 바탕·어깨·소매·줄(지퍼·깃·끝단)·가슴 띠, 바지 바탕·옆·끝단·종아리. 한 벌 더하려면 한 줄 */
const DM_SUITS = [
  '2b4a9b 2b4a9b 2b4a9b f4f4f6 2b4a9b 2b4a9b f4f4f6 2b4a9b 2b4a9b' /* 1 남색 */,
  '3a3d45 3a3d45 3a3d45 c8f03c c8f03c 3a3d45 c8f03c 3a3d45 3a3d45' /* 2 검정 형광 */,
  'b9bcc2 b9bcc2 b9bcc2 6d727c b9bcc2 b9bcc2 b9bcc2 6d727c b9bcc2' /* 3 회색 */,
  'd8352f f5f1ea d8352f f5f1ea d8352f 3b4152 d8352f 3b4152 3b4152' /* 4 빨강 하양 */,
  '2f8a57 2f8a57 f2e6c6 f2e6c6 2f8a57 2f8a57 f2e6c6 2f8a57 2f8a57' /* 5 초록 크림 */,
  '7cc4ee 2f4a86 7cc4ee ffffff 7cc4ee 2f4a86 7cc4ee 2f4a86 2f4a86' /* 6 하늘 남색 */,
  '7a52b3 7a52b3 7a52b3 ff9ec4 ff9ec4 7a52b3 ff9ec4 7a52b3 7a52b3' /* 7 보라 분홍 */,
  'ffc62e ffc62e 3a3d45 3a3d45 ffc62e 3a3d45 ffc62e 3a3d45 3a3d45' /* 8 노랑 검정 */,
  'd9b98c 7a5236 d9b98c 7a5236 d9b98c 7a5236 d9b98c 7a5236 7a5236' /* 9 밤색 베이지 */,
  '1f9c9c 1f9c9c 1f9c9c ff8a3c ff8a3c 1f9c9c ff8a3c 1f9c9c 1f9c9c' /* 10 청록 주황 */,
  'ff8fb3 ff8fb3 ff8fb3 ffffff ff8fb3 ff8fb3 ffffff ffffff ff8fb3' /* 11 분홍 */,
  'f6f7fa f6f7fa 2f74d0 2f74d0 f6f7fa f6f7fa 2f74d0 f6f7fa f6f7fa' /* 12 하양 파랑 */ ].map(x => x.split(' ').flatMap(c => [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16) / 255)));
let dmLast = +(() => { try { return localStorage.bgsj_suit || -1; } catch (e){ return -1; } })();
const dmPick = () => { let k = Math.floor(Math.random() * (DM_SUITS.length - 1)); if (dmLast < 0) k = Math.floor(Math.random() * DM_SUITS.length); else if (k >= dmLast) k++; dmLast = k; try { localStorage.bgsj_suit = k; } catch (e){} return k; };   // 나올 때마다 아무 옷이나, 바로 앞에 입은 것만 빼고
self.DM_TIME = k => DM_PLAY[k];
function DoorMan(el){
  let mode = 0, w = null, cv = null, img = null, R = null, core = null, id = 0, bad = null, wait = null, ready = null, tm = 0, url = '';
  const free = () => { clearTimeout(tm); if (w) w.terminate(); if (url) URL.revokeObjectURL(url); w = R = null; url = ''; if (cv) cv.remove(); cv = null; };
  const canvas = () => { cv = document.createElement('canvas'); const z = Math.min(3, Math.max(2, window.devicePixelRatio || 2)); cv.width = Math.round(184 * z); cv.height = Math.round(224 * z); el.append(cv); return cv; };
  const work = k => new Promise((ok, no) => {
    if (!(self.OffscreenCanvas && canvas().transferControlToOffscreen && self.createImageBitmap)) return no(new Error('일꾼 못 씀')); url = URL.createObjectURL(new Blob(['const DM_PLAY=' + JSON.stringify(DM_PLAY) + ';' + dmGL + ';' + dmCore + ';(' + dmWorker + ')()'], { type: 'text/javascript' })); w = new Worker(url); const off = cv.transferControlToOffscreen(), t = setTimeout(() => wait && wait('늦음'), 6000);
    wait = x => { clearTimeout(t); wait = null; x ? no(new Error(x)) : ok(); }; const err = x => { if (wait) wait(x); else if (bad){ const f = bad; bad = null; f(); } }; w.onerror = () => err('일꾼 오류');
    w.onmessage = e => { const m = e.data; if (m.my && m.my !== id) return; if (m.err) return err(m.err); if (m.ok === 'load') wait && wait(); else if (m.ok === 'play') clearTimeout(tm); else if (m.ok === 'rate') me.onrate && me.onrate(m.r); else if (m.ok === 'end') bad = null; }; w.postMessage({ cv: off, img, k }, [off]); });
  const main = k => new Promise((ok, no) => { const gl = dmGL(canvas()); if (!gl) return no(new Error('그래픽 없음')); core = dmCore(); R = core.make(cv, gl); if (!R) return no(new Error('그래픽 모자람')); const i = new Image(), u = URL.createObjectURL(new Blob([img], { type: 'image/webp' })); i.onload = () => { URL.revokeObjectURL(u); R.face(i); R.suit(new Array(27).fill(.5)); R.draw('arr', 2.5); R.clear(); gl.finish(); ok(); }; i.onerror = () => no(new Error('얼굴 그림')); i.src = u; });
  const me = { onrate: null, time: k => DM_PLAY[k], get dead(){ return mode > 1; }, get how(){ return ready ? ['일꾼', '본체'][mode] || '' : ''; },
    load(src){ return ready = ready || (async () => { if (!img) img = await fetch(src).then(r => { if (!r.ok) throw new Error('얼굴 그림'); return r.arrayBuffer(); }); while (mode < 2){ try { await (mode ? main : work)('start'); return true; } catch (e){ console.warn('문 응원', String(e.message || e)); free(); mode++; } } return false; })().catch(() => { ready = null; return false; }); },
    play(k, at, fail, lt){ const s = DM_SUITS[me.suit = dmPick()], my = ++id, out = () => { free(); mode++; ready = null; bad = null; fail(); }; bad = out;
      if (w){ w.postMessage({ play: my, k, at, suit: s, lt }); clearTimeout(tm); tm = setTimeout(() => { tm = setTimeout(() => bad === out && out(), 700); }, Math.max(0, at) + 2500); return; } if (!R) return fail();   // 2.5초가 지나도 첫 칸 소식이 없으면(밀린 소식은 0.7초 더 기다림) 다른 길로
      const P = core.PLAY[k], t0 = performance.now() + at; let n = 0, rt = 0, rn = 0, gap = 0, ld = 0; R.suit(s); R.clear(); const step = () => { if (my !== id || !R) return; const now = performance.now(), t = (now - t0) / 1000; if (t >= P.dur) return R.clear(); try { if (t >= 0 && now - ld >= gap){ ld = now; R.draw(k, t, lt); n++; if (now - rt > 300){ if (rt){ const f = (n - rn) * 1000 / (now - rt); me.onrate && me.onrate(f); if (f < 45) gap = 20; } rt = now; rn = n; } } } catch (e){ return out(); } requestAnimationFrame(step); }; step(); },
    stop(){ bad = null; id++; clearTimeout(tm); if (w) w.postMessage({ stop: 1 }); else if (R) R.clear(); } };
  return me;
}
