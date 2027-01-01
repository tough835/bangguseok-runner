/* 3D 자료 눌러 담기 (1/1). 새 3D 묶음(data/vr·data/vt)을 넣은 뒤, 올리기 전에 한 번 돌림.
   node tools/pk.js pack [폴더…]    큰 .json → 같은 이름 .pk (기본 data/vr data/vt). 만든 뒤 풀어서 원래와 같은지 바로 견줌. 이미 맞는 것은 건너뜀
   node tools/pk.js check [폴더…]   .json 과 .pk 가 둘 다 있으면 내용이 같은지, .pk 만 있으면 풀리는지 확인 (다르면 끝 번호 1)
   node tools/pk.js drop [폴더…]    내용이 같은 .pk 가 있는 .json 만 지움
   node tools/pk.js unpack <폴더…>  .pk → .json 으로 되돌림 (고치거나 견줄 때)
   누르는 파일 이름은 lib/pk.js 의 NAME. 풀기도 lib/pk.js 를 그대로 씀 */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), PK = require('../lib/pk.js');
const ROOT = path.join(__dirname, '..'), B64 = /^[A-Za-z0-9+/]{200,}={0,2}$/, AR = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };
const OPT = []; for (const e of [1, 2, 4]) for (const r of [1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32]) if (r % e === 0) for (const d of [0, 1]) for (const c of [0, 1]) if (!(c && r === e)) OPT.push([e, r, d, c]);
function turn(b, e, r, d, col) {   // lib/pk.js 의 undo 를 거꾸로
  const n = b.length, m = n - n % r, a = Uint8Array.from(b), o = new Uint8Array(n); if (m < n) o.set(b.subarray(m), m);
  if (d) { const x = new AR[e](a.buffer, 0, m / e), l = r / e, sh = 32 - 8 * e; for (let i = x.length - 1; i >= l; i--) { const v = (x[i] - x[i - l]) << sh >> sh; x[i] = (v << 1) ^ (v >> 31); } }
  const w = col ? r : e, k = m / w; for (let j = 0, p = 0; j < w; j++) for (let i = 0, q = j; i < k; i++, q += w) o[p++] = a[q];
  return o;
}
const size = b => zlib.deflateRawSync(b, { level: 6 }).length;
function best(b) { const cut = 1 << 17, at = b.length > cut * 1.5 ? (b.length - cut >> 1) - (b.length - cut >> 1) % 960 : 0, s = at ? b.subarray(at, at + cut - cut % 960) : b; let z = size(s), o = [0, 1, 0, 0];   // 큰 것은 가운데 조각으로 고름
  for (const p of OPT) { if (b.length % p[1]) continue; const t = size(turn(s, ...p)); if (t < z) { z = t; o = p; } } return o; }
function pack(txt) {
  const b = [], bin = [], walk = (x, at) => { if (typeof x === 'string') { if (!B64.test(x)) return x; const d = Buffer.from(x, 'base64'); if (d.toString('base64') !== x) return x; const o = best(d); b.push([d.length, ...o, ...at]); bin.push(o[0] ? turn(d, ...o) : d); return 0; }
    if (!x || typeof x !== 'object') return x; for (const k of Object.keys(x)) x[k] = walk(x[k], at.concat(Array.isArray(x) ? +k : k)); return x; };
  const j = walk(JSON.parse(txt), []), h = Buffer.from(JSON.stringify({ j, b })), n = Buffer.alloc(4); n.writeUInt32LE(h.length);
  return zlib.gzipSync(Buffer.concat([n, h, ...bin]), { level: 9 });
}
const open = f => PK.open(new Uint8Array(zlib.gunzipSync(fs.readFileSync(f)))), same = (txt, f) => JSON.stringify(JSON.parse(txt)) === JSON.stringify(open(f));
const list = (dirs, ext) => { const out = [], go = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) go(p); else if (p.endsWith(ext) && PK.NAME.test(path.relative(ROOT, p).split(path.sep).join('/').replace(/\.pk$/, '.json'))) out.push(p); } }; dirs.forEach(go); return out.sort(); };
function one(cmd, f) {
  const k = f.replace(/\.json$/, '.pk');
  if (cmd === 'pack') { const t = fs.readFileSync(f, 'utf8'); if (fs.existsSync(k)) { try { if (same(t, k)) return ['그대로', t.length, fs.statSync(k).size]; } catch (e) {} } fs.writeFileSync(k, pack(t)); if (!same(t, k)) { fs.unlinkSync(k); return ['다름', f]; } return ['만듦', t.length, fs.statSync(k).size]; }
  if (cmd === 'check' || cmd === 'drop') { const j = f.replace(/\.pk$/, '.json'); try { if (!fs.existsSync(j)) { open(f); return ['.pk만', 0, fs.statSync(f).size]; } const t = fs.readFileSync(j, 'utf8'); if (!same(t, f)) return ['다름', j]; if (cmd === 'drop') fs.unlinkSync(j); return [cmd === 'drop' ? '지움' : '같음', t.length, fs.statSync(f).size]; } catch (e) { return ['다름', f + ' ' + e.message]; } }
  if (cmd === 'unpack') { fs.writeFileSync(f.replace(/\.pk$/, '.json'), JSON.stringify(open(f))); return ['풂', 0, 0]; }
}
if (!isMainThread) { parentPort.postMessage(workerData.fs.map(f => one(workerData.cmd, f))); }
else {
  const [cmd, ...a] = process.argv.slice(2), dirs = (a.length || cmd === 'unpack' ? a : ['data/vr', 'data/vt'].map(d => path.join(ROOT, d))).map(d => path.resolve(d));
  if (!['pack', 'check', 'drop', 'unpack'].includes(cmd) || !dirs.length) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(2); }
  const fl = list(dirs, cmd === 'pack' ? '.json' : '.pk'), N = Math.min(4, require('os').cpus().length), part = Array.from({ length: N }, () => ({ s: 0, fs: [] }));
  fl.map(f => [fs.statSync(f).size, f]).sort((x, y) => y[0] - x[0]).forEach(([s, f]) => { const p = part.reduce((m, q) => q.s < m.s ? q : m); p.s += s; p.fs.push(f); });
  Promise.all(part.map(p => new Promise((ok, no) => new Worker(__filename, { workerData: { cmd, fs: p.fs } }).on('message', ok).on('error', no)))).then(R => { const c = {}; let j = 0, k = 0; R.flat().forEach(r => { c[r[0]] = (c[r[0]] || 0) + 1; if (r[0] === '다름') { console.log('다름', r[1]); process.exitCode = 1; } else { j += r[1]; k += r[2]; } }); console.log(cmd, c, 'json', j, 'pk', k); });
}
