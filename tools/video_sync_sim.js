// 거리 기준 영상 맞춤 모의 시험 (12/5): node tools/video_sync_sim.js — 예전(HEAD 기준 /tmp/old.html)·새 엔진을 가짜 유튜브 플레이어로 돌려 '영상 장면 m - 내 위치 m' 차이를 잼. 먼저: git show <예전 커밋>:index.html > /tmp/old.html
const fs = require('fs');
function grab(file){
  const s = fs.readFileSync(file, 'utf8').split('\n');
  const a = s.findIndex(l => /^function vidTab|^\/\* 11\/26 상림 한 바퀴 영상\(sync\)/.test(l));
  const b = s.findIndex(l => l.startsWith("$('bVid').onclick"));
  return s.slice(a, b).join('\n').replace(/^function vidDrop[\s\S]*?(?=^\/\* 12\/5 거리 기준 맞춤|^function vidTick)/m, '');
}
const html = fs.readFileSync('/home/user/bangguseok-runner/index.html','utf8');
const vline = html.split('\n').find(l => l.includes("yt: 'nlrRMnEQPLw'"));
const NEWV = eval('({' + vline.trim().replace(/^video: /,'video: ').split('}, name:')[0] + '}})').video;
const oldHtml = fs.readFileSync('/tmp/old.html','utf8');
const OLDV = eval('({' + oldHtml.split('\n').find(l => l.includes("yt: 'nlrRMnEQPLw'")).trim().split('}, name:')[0] + '}})').video;

function run(code, v, opts){
  const L = 2380; let walkM = 0, now = 0;
  const realNow = Date.now; Date.now = () => now;
  const P = { t: 0, st: 1, rate: 1, busy: 0, snap: opts.snap,
    getCurrentTime(){ return this.t; }, getPlayerState(){ return this.st; },
    pauseVideo(){ this.st = 2; }, playVideo(){ this.st = 1; },
    seekTo(t){ this.t = t; this.busy = 0.8; seeks++; },
    setPlaybackRate(r){ if (this.snap) r = Math.round(r * 4) / 4; this.rate = Math.max(0.25, Math.min(2, r)); rates++; },
    getPlaybackRate(){ return this.rate; }, getAvailablePlaybackRates(){ return [0.25,0.5,0.75,1,1.25,1.5,1.75,2]; } };
  let seeks = 0, rates = 0;
  const env = { VID: { on: true, ready: true, P, rate: 1 }, S: { running: true, paused: false }, COURSE: { video: v }, DB: { meterShow: false },
    T: { tm_vidGap: 'gap {m}', tm_vidSlow: 'slow', tm_vidMax: 'max' }, $: () => ({ textContent: '' }), vSelf(){}, L, totalNow: () => walkM };
  const f = new Function(...Object.keys(env), code + '\nreturn { vidTick, vidAt };')(...Object.values(env));
  // ground truth: video sec -> m using NEW dist table (best data we have)
  const T = NEWV.dist;
  const mOf = s => { for (let i = 1; i < T.length; i++){ const a = T[i-1], b = T[i]; if (s <= b[0] && b[0] > a[0]) return a[1] + (b[1]-a[1]) * (s - a[0]) / (b[0]-a[0]); } return T[T.length-1][1]; };
  const inGap = m => { for (let i = 1; i < T.length; i++) if (T[i][0] === T[i-1][0] && m > T[i-1][1] && m < T[i][1]) return true; return false; };
  const dt = 0.2; let errs = [], tick = 0;
  for (now = 0; walkM < L - 5 && now < 4 * 3600e3; now += dt * 1000){
    const sec = now / 1000, kmh = opts.speed(sec);
    walkM += kmh / 3.6 * dt;
    if (P.st === 1){ if (P.busy > 0) P.busy -= dt; else P.t += P.rate * dt; }
    f.vidTick(kmh);
    if (sec > 5 && kmh > 0 && !inGap(walkM)) errs.push(Math.abs(mOf(P.t) - walkM));
  }
  Date.now = realNow;
  errs.sort((a,b)=>a-b);
  const pc = q => errs[Math.floor(errs.length * q)].toFixed(1);
  return `중간 ${pc(0.5)}m · 90% ${pc(0.9)}m · 최악 ${pc(0.999)}m · 건너뜀 ${seeks}번`;
}
const profiles = {
  '걷기 4km/h 고정': s => 4,
  '걷기 3→5→2.5 변속': s => s < 300 ? 3 : s < 700 ? 5 : 2.5,
  '아주 느리게 0.8km/h 섞임': s => (Math.floor(s / 120) % 2) ? 0.8 : 4,
  '조깅 7km/h': s => 7,
  '달리기 10km/h (2배 넘음)': s => 10,
  '멈췄다 걷기 반복': s => (Math.floor(s / 45) % 3 === 0) ? 0 : 4.5,
};
const oldCode = grab('/tmp/old.html'), newCode = grab('/home/user/bangguseok-runner/index.html');
for (const snap of [false, true]){
  console.log(snap ? '\n[폰 유튜브가 0.25 단위만 받을 때]' : '[배속 0.05 단위 받을 때]');
  for (const [k, sp] of Object.entries(profiles)){
    console.log(k.padEnd(22), '| 예전', run(oldCode, OLDV, { speed: sp, snap }), '| 새', run(newCode, NEWV, { speed: sp, snap }));
  }
}
