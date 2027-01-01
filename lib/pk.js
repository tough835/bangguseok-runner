/* 3D 자료 눌러 담기 (1/1): data/vr·data/vt 의 큰 .json 을 .pk 로 줄여 두고, 여기서 받아 풀어 줌.
   · 만들기·되돌리기·점검 = node tools/pk.js (쓰는 법은 그 파일 맨 위)
   · vrun.html·vtower.html 이 맨 먼저 부름. fetch 를 감싸므로 3D 엔진(vcourse·vtower…)은 그대로 '….json' 을 부르면 됨
   · .pk 가 없으면(아직 안 누른 새 묶음) 원래 .json 을 받음. 풀기 기능이 없는 옛 기기는 아래 inflate 로 풂
   · 모양: gzip( 머리말 길이 4바이트 · 머리말 JSON {j: 본문, b: [[길이, 낱수 크기, 한 줄 크기, 차이로 적음, 칸별로 모음, 자리…]]} · 숫자 덩어리들 ) */
(g => {
  const NAME = /(^|\/)data\/v[rt]\/[^?]*\/(course|props|near|c\d+|tower|road|hike|folk)\.json(?=$|\?)/;
  /* 옛 기기용 풀기 (RFC 1951) */
  function inflate(s) {
    let p = 10; const f = s[3]; if (f & 4) p += 2 + s[p] + (s[p + 1] << 8); if (f & 8) while (s[p++]); if (f & 16) while (s[p++]); if (f & 2) p += 2;
    const L = s.length, out = new Uint8Array(s[L - 4] | s[L - 3] << 8 | s[L - 2] << 16 | s[L - 1] << 24 >>> 0); let o = 0, bb = 0, bn = 0;
    const bits = n => { while (bn < n) { if (p >= L) throw Error('pk'); bb |= s[p++] << bn; bn += 8; } const v = bb & (1 << n) - 1; bb >>>= n; bn -= n; return v; };
    const tree = (a, i, n) => { const c = new Uint16Array(16), of = new Uint16Array(16), y = new Uint16Array(n); for (let k = 0; k < n; k++) c[a[i + k]]++; c[0] = 0; for (let k = 1; k < 16; k++) of[k] = of[k - 1] + c[k - 1]; for (let k = 0; k < n; k++) if (a[i + k]) y[of[a[i + k]]++] = k; return { c, y }; };
    const sym = t => { let code = 0, first = 0, ix = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = t.c[l]; if (code - n < first) return t.y[ix + code - first]; ix += n; first = first + n << 1; code <<= 1; } throw Error('pk'); };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
      DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    for (let end = 0; !end;) { end = bits(1); const ty = bits(2); let lt, dt;
      if (!ty) { p -= bn >> 3; bb = bn = 0; const n = s[p] | s[p + 1] << 8; p += 4; out.set(s.subarray(p, p + n), o); o += n; p += n; continue; }
      if (ty === 1) { const a = new Uint8Array(320); a.fill(8, 0, 144); a.fill(9, 144, 256); a.fill(7, 256, 280); a.fill(8, 280, 288); a.fill(5, 288, 318); lt = tree(a, 0, 288); dt = tree(a, 288, 30); }
      else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, a = new Uint8Array(320); for (let i = 0; i < nc; i++) a[OR[i]] = bits(3); const ct = tree(a, 0, 19); a.fill(0);
        for (let i = 0; i < nl + nd;) { const y = sym(ct); if (y < 16) a[i++] = y; else { const v = y === 16 ? a[i - 1] : 0; let n = y === 16 ? 3 + bits(2) : y === 17 ? 3 + bits(3) : 11 + bits(7); while (n--) a[i++] = v; } } lt = tree(a, 0, nl); dt = tree(a, nl, nd); }
      for (;;) { let y = sym(lt); if (y < 256) { out[o++] = y; continue; } if (y === 256) break; y -= 257; let n = LB[y] + bits(LX[y]); const d = sym(dt), q = o - DB[d] - bits(d < 2 ? 0 : (d >> 1) - 1); for (let i = 0; i < n; i++) out[o + i] = out[q + i]; o += n; } }
    return out;
  }
  const gunzip = async r => { if (typeof DecompressionStream !== 'undefined' && r.body && !PK.old) return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return inflate(new Uint8Array(await r.arrayBuffer())); };
  const AR = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };
  /* 덩어리 하나를 원래 바이트로: 칸별로 모은 것을 줄로 되돌리고, 앞줄과의 차이를 더함 */
  function undo(s, e, r, d, col) {
    const n = s.length, m = n - n % r, a = new Uint8Array(n); if (m < n) a.set(s.subarray(m), m);
    if (!e) { a.set(s); return a; }
    const w = col ? r : e, k = m / w; for (let j = 0, p = 0; j < w; j++) for (let i = 0, q = j; i < k; i++, q += w) a[q] = s[p++];
    if (d) { const x = new AR[e](a.buffer, 0, m / e), l = r / e; for (let i = l; i < x.length; i++) { const z = x[i]; x[i] = x[i - l] + ((z >>> 1) ^ -(z & 1)); } }
    return a;
  }
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 24576) s += btoa(String.fromCharCode.apply(null, a.subarray(i, i + 24576))); return s; };
  function open(u) {
    const n = u[0] | u[1] << 8 | u[2] << 16 | u[3] << 24, H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))); let p = 4 + n;
    for (const [len, e, r, d, col, ...at] of H.b) { const s = b64(undo(u.subarray(p, p + len), e, r, d, col)); p += len; if (!at.length) { H.j = s; continue; } let o = H.j; for (let i = 0; i < at.length - 1; i++) o = o[at[i]]; o[at[at.length - 1]] = s; }
    return H.j;
  }
  const PK = { NAME, inflate, open, old: 0 };
  if (typeof module !== 'undefined' && module.exports) { module.exports = PK; return; }
  g.PK = PK; const F = g.fetch.bind(g);
  g.fetch = (u, o) => typeof u !== 'string' || !NAME.test(u) ? F(u, o) : F(u.replace('.json', '.pk'), o).then(async r => { if (!r.ok) throw 0; const j = open(await gunzip(r)); return { ok: true, status: 200, url: u, json: async () => j, text: async () => JSON.stringify(j) }; }).catch(() => F(u, o));
})(typeof window !== 'undefined' ? window : globalThis);
