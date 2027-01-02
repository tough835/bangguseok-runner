/* 차도를 지나가는 자전거와 오토바이 (2027-01-01 보스 "중앙을 막 넘나들고 그러지는 않거든 · 자전거를 많이 타든지 하지 · 오토바이도 지나갈 수 있잖아"). 두 차로 길(course.json 의 hy·hyw)에서만.
   · 자리는 늘 중앙선으로 셈함: 마주 오는 이는 건너편 차로 안, 같은 쪽으로 가는 이는 내 차로 안. 굽이에서 몸이 기울어도 중앙선을 안 넘게 기우는 만큼도 막음
   · 산길 등산객(lib/vhike.js) 대신 나옴. 길 종류는 코스 자료로 정해짐: hy 두 차로 차도 → 이 파일 · tl 산길 → 등산객 · 그 밖 → 걷고 뛰는 사람
   · 몸은 코스의 걷는 사람과 같은 관절 그물(folk.json), 얼굴은 hiker.webp(새로 그린 그림), 탈것·헬멧·움직임은 road.json. 상표와 실제 모델은 안 씀
   쓰는 법  const R = await Riders.load(course, { bub: 말풍선 칸, lang, id: 코스 자료 이름 });  매 장면 R.tick(dt, s, v, { quiet })  — course.draw() 바로 앞 */
(function (g) {
  const { T, PI, cl, mix, ss, HEAD, VP } = g.FunKit, un64 = (b, A) => { const s = atob(b), o = new Uint8Array(s.length); for (let i = 0; i < o.length; i++) o[i] = s.charCodeAt(i); return new A(o.buffer); }, rn = Math.random;
  const LINE = .18, EDGE = .32;   // 노란 두 줄의 바깥 끝 · 흰 줄 자리(길 끝에서)
  const SHUT = { 'odojae-3d-5k6': [[4540, 4668]] };   // 건너편 차로가 다른 문칸으로 갈라지는 곳(지리산제일문): 마주 오는 이를 안 둠
  /* 열여섯 사람: 윗옷 · 바지 · 헬멧 · 탈것 칠 · 머리카락 · 쓴 것(21 짧은 머리 22 단발 23 묶은 머리 29 안경) · 키 · 어깨 · 얼굴 칸. 앞 열은 자전거, 뒤 여섯은 오토바이 */
  const FIT = [[0xd8352f, 0x1c1d22, 0xf2f2f0, 0x22252b, 0x231f1e, [21, 29], 1.0, 1.0, 2], [0x2f74d0, 0x1b1c20, 0x1f2228, 0xd9dce0, 0x3a2a24, [23], .94, .93, 1], [0xf3c02c, 0x202126, 0xf3c02c, 0x1f2a3c, 0x26211f, [21], 1.03, 1.03, 7], [0x1f9c8c, 0x1d1e23, 0xf2f2f0, 0xc23a2c, 0x4a2f22, [23, 29], .95, .91, 6], [0xf2f2f0, 0x1a1b1f, 0xd8352f, 0x2b5fae, 0x1d1a1b, [21], 1.04, .99, 4],
    [0xe2672a, 0x24252a, 0x23262c, 0xe8e6df, 0xb9b5b0, [21, 29], .97, 1.0, 5], [0xb04a8c, 0x1f2025, 0xe9e4f0, 0x6b3f8a, 0x2c211d, [23, 29], .93, .92, 8], [0x3c8a3f, 0x1e1f24, 0xc8e04a, 0x2c2e33, 0x231e1d, [21], 1.02, 1., 9], [0x27365e, 0x1b1c21, 0x3a7fd0, 0xe0a52a, 0xd8d5d1, [21, 29], .98, 1.02, 10], [0xee8fa8, 0x22232a, 0xf4f1ec, 0x2a8a8a, 0x241c1b, [23], .94, .92, 11],
    [0x23252b, 0x1f2126, 0x1c1e23, 0x9c2420, 0, [], 1.03, 1.06, 0], [0x5a3a26, 0x2b3040, 0xe8e5dd, 0x20242c, 0, [], 1.0, 1.05, 0], [0x2c4a7c, 0x22242a, 0x2c4a7c, 0xe2e4e6, 0, [], 1.02, 1.04, 0], [0x6d7178, 0x26282d, 0xc9382c, 0x1f4f8a, 0, [], .98, 1., 0], [0x3c4a34, 0x2a2a28, 0x23262b, 0x4f5a3c, 0, [], 1.02, 1.07, 0], [0xa8342c, 0x24252b, 0xf0efec, 0x2a2c31, 0, [], .95, .95, 0]];
  const V3 = h => new T.Vector3((h >> 16) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);
  /* 탈것마다: 움직임 두 벌(그냥 · 인사) · 한 바퀴에 가는 m · 반폭(손잡이) · 굽이에서 버티는 힘 */
  const KIND = { bike: { A: 0, hw: .31, grip: 3., max: 1.45 }, moto: { A: 2, hw: .37, grip: 4.2, max: 3.2 } };
  class Riders {
    constructor(C, F, X, J, XH, o) {
      this.C = C; this.o = o; this.t = 0; this.bt = 0; this.bn = 3; this.P = []; this.next = 5; this.n = 0; this.last = { bike: [], moto: [] }; const D = C.D, NB = J.bones, N0 = J.n; this.J = J;
      const yc = this.yc = D.hy, hw = D.hyw; this.in0 = yc + LINE; this.out0 = yc - LINE;   // 내 차로의 왼쪽 끝 · 건너편 차로의 오른쪽 끝
      this.X = { bike: { on: yc - .58 * (hw - EDGE), slow: Math.min(yc + hw - EDGE - .46, .97), fast: Math.max(yc + LINE + .64, -.78) }, moto: { on: yc - .50 * hw, slow: .92, fast: Math.max(yc + LINE + .66, -.76) } };
      KIND.bike.step = J.step[0]; KIND.moto.step = J.step[1];
      { const a = un64(J.clip, Int16Array), d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) d[i] = a[i] / 8192; const q = this.tC = new T.DataTexture(d, NB * 3, d.length / NB / 12, T.RGBAFormat, T.FloatType); q.needsUpdate = true; }
      /* 한 명 = a: 자리 x y z · 키 | b: 바퀴 0~1 · 움직임 둘 · 섞기 | c: 앞쪽 x z · 비탈 · 보임 | d: 고개 돌림 · 끄덕임 · 사람 번호 · 오토바이 1 | h4: 웃음 · 눈 감음 · 어깨 · 기울기 */
      const VS = `attribute vec4 a,b,c,d,h4; attribute vec4 bw; uniform float uP[${FIT.length}]; attribute vec2 uu; uniform highp sampler2D tC; uniform vec3 uCam; varying vec2 u; varying vec3 w,n,l; varying vec4 k; varying float al,mo;
        vec4 R(float o,float r,float cl){ float f=fract(b.x)*${N0}.; float i=floor(f); int x=int(o*3.+r+.5), y=int(cl+.5)*${N0}; return mix(texelFetch(tC,ivec2(x,y+int(i)),0),texelFetch(tC,ivec2(x,y+int(mod(i+1.,${N0}.))),0),f-i); }
        vec4 Q(float r){ vec4 v=mix(R(bw.x,r,b.y),R(bw.y,r,b.y),bw.z); if(b.w>.004) v=mix(v,mix(R(bw.x,r,b.z),R(bw.y,r,b.z),bw.z),b.w); return v; }
        void main(){ vec4 x=Q(0.), y=Q(1.), z=Q(2.), p=vec4(position,1.); vec3 g=vec3(dot(x,p),dot(y,p),dot(z,p)), h=vec3(dot(x.xyz,normal),dot(y.xyz,normal),dot(z.xyz,normal));
          float hw=(abs(bw.x-2.)<.5?1.-bw.z:0.)+(abs(bw.y-2.)<.5?bw.z:0.); if(hw>.01){ vec3 o=vec3(dot(x,vec4(0.,1.46,-.005,1.)),dot(y,vec4(0.,1.46,-.005,1.)),dot(z,vec4(0.,1.46,-.005,1.))), q=g-o; float s=sin(d.x*hw), e=cos(d.x*hw), s2=sin(d.y*hw), e2=cos(d.y*hw); q=vec3(q.x,q.y*e2-q.z*s2,q.y*s2+q.z*e2); q=vec3(q.x*e+q.z*s,q.y,q.z*e-q.x*s); g=o+q; h=vec3(h.x,h.y*e2-h.z*s2,h.y*s2+h.z*e2); h=vec3(h.x*e+h.z*s,h.y,h.z*e-h.x*s); }
          if(bw.w<19.5) g.x*=h4.z; g*=a.w; if(bw.w>20.5&&bw.w<23.5||bw.w>28.5&&bw.w<29.5){ if(mod(floor(uP[int(d.z+.5)]/exp2(floor(bw.w+.5)-21.)),2.)<.5) g=vec3(0.,-9.,0.); }
          float rs=sin(h4.w), rc=cos(h4.w); g=vec3(g.x*rc+g.y*rs,g.y*rc-g.x*rs,g.z); h=vec3(h.x*rc+h.y*rs,h.y*rc-h.x*rs,h.z);
          w=a.xyz+vec3(g.x*c.y+g.z*c.x,g.y+g.z*c.z,g.z*c.y-g.x*c.x); n=vec3(h.x*c.y+h.z*c.x,h.y,h.z*c.y-h.x*c.x); u=uu; l=position; k=vec4(d.z,bw.w,h4.xy); al=c.w; mo=d.w; ${VP} }`;
      const FS = HEAD + `varying vec2 u; varying vec3 w,n,l; varying vec4 k; varying float al,mo; uniform sampler2D tT,tH; uniform vec3 uF[${FIT.length * 5}]; uniform float uI[${FIT.length}];
        vec3 fit(int j){ int i=int(k.x+.5)*5+j; return uF[i]; }
        vec3 face(float e){ float i=uI[int(k.x+.5)]; vec2 q=clamp(u,vec2(.03),vec2(.97)); q=(vec2(mod(i,6.),floor(i/6.)+e*2.)+q)/6.; return texture2D(tH,vec2(q.x,1.-q.y)).rgb; }
        void main(){ if(min(al,smoothstep(.75,1.5,length(w-uCam)))*1.02<ign(gl_FragCoord.xy)+.004) discard; vec3 q; float K=k.y, gl=0., em=0.; vec3 V=normalize(uCam-w);
          if(K<1.5){ vec4 c=texture2D(tT,u); float l1=dot(c.rgb,vec3(.3,.59,.11)), j=smoothstep(.35,1.,(c.b-c.r)/(l1+.02)), p=smoothstep(.3,.75,(c.g-max(c.r,c.b))/(l1+.02)), e=smoothstep(.02,.16,max(c.b-c.r,c.g-max(c.r,c.b))/(l1+.02));
            q=mix(mix(mix(c.rgb,vec3(l1),e)*vec3(1.22,1.12,1.02),fit(1)*(l1/.30),p),fit(0)*(l1/.375),j); if(mo>.5) q=mix(vec3(.085,.085,.09)*(.6+l1),q,max(j,p)); else { if(u.x>.667&&u.y>.60) q*=vec3(.95,.97,1.); float st=j*smoothstep(.006,.0,abs(l.y-1.235)-.022); q=mix(q,mix(vec3(.94),fit(3),.25),st*.9); }
            if(mo>.5) q=mix(q,mix(vec3(.80,.82,.80),fit(3),.2),j*smoothstep(.006,.0,abs(l.y-1.27)-.014)*.8); }
          else if(K<20.5){ q=mix(face(0.),face(1.),k.z); if(k.w>.5&&abs(u.y-.385)<.085) q=face(2.); } else if(K<23.5) q=fit(4)*(.80+.34*vn(vec2(atan(n.x,n.z)*26.,w.y*14.)));
          else if(K<27.5){ float a=abs(fract(u.x+.5)-.5), v=abs(fract(l.x/.040+.5)-.5), ve=(1.-smoothstep(.13,.19,v))*step(.18,u.y)*(1.-step(.93,u.y))*step(abs(l.x),.10); q=mix(fit(2),vec3(.045),ve*.92); gl=.25; }
          else if(K<28.5) q=vec3(.07); else if(K<29.5){ q=vec3(.05,.06,.08); gl=.7; }
          else if(K<30.5){ q=fit(3); gl=.45; } else if(K<31.5) q=vec3(.055,.055,.06); else if(K<32.5){ q=vec3(.52,.54,.57)*(.7+.45*n.y*n.y); gl=.5; } else if(K<33.5){ q=vec3(.86,.88,.86); em=mo>.5?.55:.2; } else if(K<34.5){ q=vec3(.70,.05,.04); em=.35; }
          else if(K<35.5){ q=vec3(.12,.125,.13); gl=.15; } else if(K<36.5){ float a=abs(l.x); q=mix(fit(2),mix(fit(3),vec3(.9),.3),smoothstep(.006,.0,abs(a-.040)-.007)*step(1.66,l.y)*.85); gl=.5; } else if(K<37.5){ q=vec3(.035,.04,.05)+.10*smoothstep(.2,1.,reflect(-V,normalize(n)).y); gl=.9; } else { if(.30<ign(gl_FragCoord.xy+17.)) discard; q=vec3(.50,.56,.60); gl=.6; }
          vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.); float s=dap(w.xz), dd=max(0.,dot(N,uSun)); vec3 li=vec3(.72,.75,.82)*(.90+.22*N.y)+vec3(.86,.76,.58)*(.28+.95*dd)*mix(.28,1.,s); if(K>19.5&&K<20.5) li=mix(li,vec3(1.12,1.07,1.),.5)*(.86+.14*clamp(dot(N,V)*1.5,0.,1.)); q*=mix(li,vec3(1.15),em); q+=gl*vec3(1.,.95,.85)*pow(max(0.,dot(N,normalize(V+uSun))),28.)*mix(.3,1.,s); gl_FragColor=vec4(fog(q,w),1.); }`;
      const M = C.mk({ side: T.DoubleSide, vertexShader: VS, fragmentShader: FS }, { tC: { value: this.tC }, tT: { value: X }, tH: { value: XH }, uI: { value: FIT.map(f => f[8]) }, uP: { value: FIT.map(f => f[5].reduce((a, i) => a + 2 ** (i - 21), 0)) }, uF: { value: FIT.flatMap(f => [f[0], f[1], f[2], f[3], f[4]]).map(V3) } });
      const f32 = (a, n) => new T.BufferAttribute(a instanceof Float32Array ? a : Float32Array.from(a), n), N = this.N = 6, mesh = (o, gear) => {
        const e = new T.InstancedBufferGeometry(), b = un64(o.b, Uint8Array), K = un64(o.k, Uint8Array), W = o.w && un64(o.w, Uint8Array), n = K.length, B = new Float32Array(n * 4); for (let i = 0; i < n; i++) { B[i * 4] = b[gear ? i : i * 2]; B[i * 4 + 1] = b[gear ? i : i * 2 + 1]; B[i * 4 + 2] = W ? W[i] / 255 : 0; B[i * 4 + 3] = K[i]; }
        e.setAttribute('position', f32(Float32Array.from(un64(o.p, Int16Array), v => v / 8000), 3)); e.setAttribute('normal', f32(Float32Array.from(un64(o.n, Int8Array), v => v / 127), 3)); e.setAttribute('uu', f32(gear ? Float32Array.from(un64(o.u, Uint16Array), v => v / 65535 * 3 - 1) : Float32Array.from(un64(o.u, Uint16Array), (v, i) => i % 2 ? 1 - v / 65535 : v / 65535), 2)); e.setAttribute('bw', f32(B, 4));
        let ix = un64(o.i, Uint16Array); if (!gear) { const y = []; for (let i = 0; i < ix.length; i += 3) if (!(b[ix[i] * 2] === 2 && b[ix[i + 1] * 2] === 2 && b[ix[i + 2] * 2] === 2)) y.push(ix[i], ix[i + 1], ix[i + 2]); ix = Uint16Array.from(y); } e.setIndex(new T.BufferAttribute(ix, 1));   // 몸의 원래 머리는 떼고 얼굴·헬멧으로
        const I = ['a', 'b', 'c', 'd', 'h4'].map(x => { const y = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); y.setUsage(T.DynamicDrawUsage); e.setAttribute(x, y); return y; }); e.instanceCount = 0; const m = new T.Mesh(e, M); m.frustumCulled = false; m.renderOrder = 7; C.S.add(m); return { e, m, I, tri: ix.length / 3 }; };
      const m = J.m; this.B = ['hi', 'lo', 'far'].map(k => mesh(F.m[k])); this.G = { bike: [mesh(m.cyHi, 1), mesh(m.cyLo, 1)], moto: [mesh(m.moHi, 1), mesh(m.moLo, 1)] }; const bk = mesh(m.bike, 1); this.V = { bike: [bk, bk], moto: [mesh(m.motoHi, 1), mesh(m.motoLo, 1)] }; this.all = [...this.B, ...this.G.bike, ...this.G.moto, bk, ...this.V.moto]; this.sh = this.shade(N);
      C.pp = []; if (C.pm) { C.pm.visible = false; C.pm.geometry.instanceCount = 0; } if (C.pf) C.pf.clear(); C.folk = () => { if (C.pm) C.pm.visible = false; if (C.pf) C.pf.clear(); };   // 차도 가운데로 걷는 사람은 없음
      /* 굽은 정도: 5m 마다 오른쪽 + 왼쪽 - */
      const st = this.st = 5, n = Math.ceil(D.len / st) + 1; this.kp = new Float32Array(n); for (let i = 0; i < n; i++) { const s = cl(i * st, 6, D.len - 6), a = C.dir(s - 4, 2), b = C.dir(s + 4, 2); this.kp[i] = cl((a[0] * b[1] - a[1] * b[0]) / 8, -.2, .2); }
      for (const q of C.im || []) this.old(q);
    }
    /* 그늘: 탈것 밑의 짙은 줄과, 해 반대쪽으로 눕는 옅은 그림자. a 자리·길이 | c 앞쪽 x z · 비탈 · 보임 */
    shade(N) {
      const C = this.C, e = new T.InstancedBufferGeometry(), I = ['a', 'c'].map(x => { const y = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); y.setUsage(T.DynamicDrawUsage); e.setAttribute(x, y); return y; }); e.setAttribute('position', new T.BufferAttribute(Float32Array.from([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); e.setIndex([0, 1, 2, 0, 2, 3]); e.instanceCount = 0;
      const m = new T.Mesh(e, C.mk({ side: T.DoubleSide, transparent: true, depthWrite: false, vertexShader: `attribute vec4 a,c; uniform vec3 uSun; varying vec2 u; varying vec3 w; varying float al,ln; varying vec2 sd; void main(){ vec2 f=c.xy, r=vec2(c.y,-c.x), o=-uSun.xz/max(.25,uSun.y)*.95; ln=a.w; vec2 q=position.xy*vec2(1.7,a.w+1.1); u=q; sd=vec2(dot(o,r),dot(o,f)); w=vec3(a.x,a.y+.016,a.z)+vec3(f.x*q.y+r.x*q.x,c.z*q.y,f.y*q.y+r.y*q.x); al=min(1.,c.w); ${VP} }`,
        fragmentShader: HEAD + 'varying vec2 u; varying vec3 w; varying float al,ln; varying vec2 sd; float cap(vec2 p,vec2 b,float r){ vec2 d=b; float h=clamp(dot(p,d)/max(.001,dot(d,d)),0.,1.); return length(p-d*h)-r; } void main(){ float a=.62*(1.-smoothstep(-.05,.22,length(vec2(u.x/.5,u.y/ln))*.5-.34)); vec2 v=u; v.y=sign(v.y)*max(0.,abs(v.y)-ln*.55); float b=(.20+.34*dap(w.xz))*(1.-smoothstep(-.12,.16,cap(v,sd,.20))); a=max(a,b)*al; if(a<.01) discard; gl_FragColor=vec4(.05,.05,.065,a); }' }, {})); m.frustumCulled = false; m.renderOrder = 6.5; C.S.add(m); this.SI = I; return m;
    }
    old(q) { /* 코스 자료의 굳은 등산객은 차도에서는 안 보임 */ const p = q.e.attributes.position; if (q.e.index.count !== 1062) return; let y = 0; for (let i = 0; i < p.count; i++) y = Math.max(y, p.getY(i)); if (y > 1.7 && y < 1.85) { q.o.visible = false; q.e.instanceCount = 0; q.n = 0; q.ln = q.ln ? [] : q.ln; } }
    bend(s) { const i = cl(s / this.st, 0, this.kp.length - 1.001), a = Math.floor(i); return mix(this.kp[a], this.kp[a + 1], i - a); }
    /* 건너편 차로에서 a~b 사이를 지나도 되는가 */
    free(a, b) { if (a > b) [a, b] = [b, a]; return !(SHUT[this.o.id] || []).some(([x, y]) => b > x && a < y); }
    /* 1/2 보스 "주행중 멈추는데? · 키가 안먹힘": 예전에는 자전거와 오토바이가 '최근 나온 사람' 목록을 함께 써서, 오토바이가 잇달아 나오면 여섯 명이 모두 목록에 들어가 고를 사람이 없어 끝없이 다시 뽑았음(앱 전체가 멈춤).
       이제 목록을 따로 두고, 남은 사람 가운데서 한 번만 뽑음 */
    wear(k) { const a = k === 'bike' ? 0 : 10, n = k === 'bike' ? 10 : 6, l = this.last[k], q = []; for (let i = a; i < a + n; i++) if (!l.includes(i)) q.push(i); const i = q[Math.floor(rn() * q.length)]; l.push(i); if (l.length > (k === 'bike' ? 6 : 3)) l.shift(); return i; }
    add(k, on, d, v, s, q) { const f = this.wear(k), p = { k, on, s: s + d, v, v0: v, f, z: k === 'moto' ? 1 : FIT[f][6], x: 0, ph: rn(), w: 0, ya: 0, al: 0, sm: 0, lean: 0, hi: k === 'bike' ? rn() < .85 : rn() < .6, j: this.n++, d }; Object.assign(p, q); p.x = on ? this.X[k].on : p.over ? this.X[k].fast : this.X[k].slow; this.P.push(p); return p; }
    /* 누가 언제: 움직인 시간으로 셈. 마주 오는 이가 셋 중 둘, 자전거가 오토바이보다 많음. 이따금 둘이 줄지어 감 */
    spawn(s, v, x) {
      const L = this.C.D.len, r = rn(), on = this.n < 1 || r < .66, k = this.n < 1 ? 'bike' : this.n === 1 ? 'moto' : rn() < .64 ? 'bike' : 'moto', two = rn() < .33; let n = 0;
      if (on) { const u = k === 'bike' ? 5.6 + 1.6 * rn() : 10 + 3 * rn(), d = cl((v + u) * 9, 70, k === 'bike' ? 120 : 150), m = s + v * d / (v + u); if (s + d + 12 > L || !this.free(m - 14, s + d + 14)) return 0; this.add(k, 1, d, u, s); if (two) this.add(k, 1, d + (k === 'bike' ? 6 : 13), u, s, { hi: rn() < .6 }); n = 1; }
      else if (k === 'bike' && v > 5) { const u = Math.max(2.4, v * .52), d = 62; if (s + d + 90 > L) return 0; this.add(k, 0, d, u, s, { over: 0 }); n = 1; }   // 앞서 천천히 오르는 이
      else { const u = k === 'bike' ? Math.max(6, v + 2.6) : Math.max(10.5, v + 4), d = k === 'bike' ? -9 : -16; if (s + d < 3 || s + 90 > L) return 0; this.add(k, 0, d, u, s, { over: 1 }); if (two && k === 'moto') this.add(k, 0, d - 13, u, s, { over: 1 }); n = 1; }   // 뒤에서 앞질러 가는 이
      return n;
    }
    say(p) { const a = this.J.say[p.on ? this.up > .03 ? 'cycD' : 'cycF' : 'over'], b = this.o.bub; if (!a || !b) return; const i = (this.li0 = (this.li0 || 0) + 1 + (rn() * (a.length - 1) | 0)) % a.length; b.textContent = a[i][this.li] || a[i][1]; b.hidden = false; this.bt = 1.7; this.bp = p; this.bn = 14; }
    hush() { this.bt = 0; if (this.o.bub) this.o.bub.hidden = true; }
    tick(dt, s, v, x = {}) {
      dt = Math.min(dt, .1); this.t += dt; const C = this.C, D = C.D, L = D.len, tri = C.R.info.render.triangles - (this.mine || 0), cam = C.cam.position; this.bn -= dt; if (!this.od && (C.im || this.t > 8)) { this.od = 1; for (const q of C.im || []) this.old(q); }
      if (this.s0 !== undefined && Math.abs(s - this.s0) > 25) { this.P.length = 0; this.hush(); } this.s0 = s; this.up = (C.alt(cl(s + 9, 0, L)) - C.alt(cl(s - 1, 0, L))) / 10;
      if (v > .4) this.next -= dt; if (this.next < 0 && !x.quiet && this.P.length < 3 && tri < 112500) this.next = this.spawn(s, v, x) ? 13 + 10 * rn() : 1.5;
      const near = []; for (const p of this.P) {
        const Q = KIND[p.k], g1 = p.on ? -1 : 1; let d = p.d = p.s - s; const k = t => 1 - Math.exp(-dt * t);
        // 빠르기: 굽이 앞에서 줄이고, 앞질러 가는 이는 늘 나보다 빠르게, 앞서 가는 이는 늘 나보다 느리게
        let to = p.v0; if (p.over === 1) to = Math.max(to, v + (p.k === 'bike' ? 2.2 : 3.5)); else if (p.over === 0 && d > -2) to = Math.min(to, Math.max(1.8, v * .75)); let bd = 0; for (let e = 0; e <= 15; e += 5) bd = Math.max(bd, Math.abs(this.bend(p.s + g1 * e))); to = Math.min(to, Math.max(3.6, Math.sqrt(Q.grip / Math.max(.002, bd))) + (p.over === 1 && Math.abs(d) < 8 ? v * .4 : 0));
        p.v += cl(to - p.v, -4.5 * dt, 2.5 * dt); p.s += g1 * p.v * dt; d = p.d = p.s - s; p.al = Math.min(1, p.al + dt * 1.4);
        const gone = p.on ? d < -7 : p.over === 1 ? d > 120 : d < -7 || d > 140, shut = p.on && !this.free(p.s - 12, p.s); if (gone || shut || p.s < 5 || p.s > L - 5) { p.out = 1; } if (p.out) { p.al -= dt * 3; if (p.al <= 0 || gone) { p.dead = 1; continue; } }
        // 옆자리: 늘 자기 차로 안
        if (p.over === 1 && !p.fix) { const f = this.X[p.k].fast; p.x += (mix(f, f * .12, ss(.6, 6, d)) - p.x) * k(3.2); }   // 앞지른 뒤에는 차로 가운데로 들어옴
        const xs = p.x, hw = Q.hw + .16 * p.w, kb = this.bend(p.s), gap = (p.on ? this.out0 - xs : xs - this.in0) - hw - .14, toL = p.on ? kb > 0 : kb < 0;   // 중앙선 쪽으로 기우는 굽이인가
        const le = cl(Math.atan(kb * p.v * p.v / 9.8), -.42, .42), lim = toL ? Math.max(0, Math.asin(cl(gap / 1.95, 0, .42))) : .42; p.lean += (cl(le, -lim, lim) - p.lean) * k(3.5);   // + 오른쪽(길 기준)
        const wave = p.hi && !p.out && (p.on ? d < 34 && d > .8 : p.over === 1 ? d > 1.5 && d < 9 : d < 7 && d > .5); if (wave && !p.sd && this.bn < 0 && !x.quiet && p.k === 'bike' && d < 26) { p.sd = 1; this.say(p); } p.w += ((wave ? 1 : 0) - p.w) * k(6); p.sm += ((d < 24 ? 1 : 0) - p.sm) * k(5);
        p.ph = (p.ph + Math.min(Q.max, p.v / Q.step) * dt) % 1; const q = C.at(p.s), h = C.dir(p.s, 1.5), X = q[0] - h[1] * p.x, Z = q[1] + h[0] * p.x, Y = C.alt(p.s), fx = h[0] * g1, fz = h[1] * g1, sl = (C.alt(cl(p.s + .7, 0, L)) - C.alt(cl(p.s - .7, 0, L))) / 1.4 * g1;
        let yaw = Math.atan2(cam.x - X, cam.z - Z) - Math.atan2(fx, fz); yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); const see = wave && Math.abs(yaw) < 2, ty = see ? cl(yaw, -.95, .95) : .10 * Math.sin(this.t * .6 + p.j); p.ya += (ty - p.ya) * k(4);
        let al = p.al; const me = C.me; if (me && me.s !== undefined && !p.on && Math.abs(me.s - p.s) < 2.2 && p.x > 0) al *= .0;   // 지난번의 나와 같은 자리면 비킴
        p.p = [X, Y, Z]; p.h = h; const bl = (this.t + p.j * 1.7) % (2.7 + .3 * (p.j % 5)); near.push([Math.hypot(X - cam.x, Z - cam.z), p, [X, Y + .012, Z, p.z], [p.ph, Q.A, Q.A + 1, p.w], [fx, fz, sl, al >= 1 ? 1.1 : al], [p.ya, .02, p.f, p.k === 'moto' ? 1 : 0], [p.sm, bl < .13 ? 1 : 0, FIT[p.f][7], -g1 * p.lean]]);
      }
      if (this.P.some(p => p.dead)) { if (this.bp && this.bp.dead) this.hush(); this.P = this.P.filter(p => !p.dead); }
      near.sort((a, b) => a[0] - b[0]); near.length = Math.min(near.length, tri > 116500 ? 1 : this.N); for (const m of this.all) m.e.instanceCount = 0; const put = (m, r) => { const i = m.e.instanceCount++; for (let k = 0; k < 5; k++) { m.I[k].array.set(r[k + 2], i * 4); m.I[k].needsUpdate = true; } };
      let mine = 0, left = 117500 - tri; const e = this.sh.geometry, [A1, B1] = this.SI; near.forEach((r, i) => { const kd = r[1].k, full = this.B[0].tri + this.G[kd][0].tri + this.V[kd][0].tri, l = r[0] < 22 && left > full + 900 ? 0 : 1, b = this.B[l ? r[0] < 42 ? 1 : 2 : 0]; put(b, r); put(this.G[kd][l], r); put(this.V[kd][l], r); const n = b.tri + this.G[kd][l].tri + this.V[kd][l].tri; mine += n; left -= n; A1.array.set([r[2][0], r[2][1], r[2][2], kd === 'moto' ? 1.05 : .92], i * 4); B1.array.set(r[4], i * 4); }); e.instanceCount = near.length; mine += near.length * 2; A1.needsUpdate = B1.needsUpdate = true; this.mine = mine;
      if (this.bt > 0) { this.bt -= dt; const p = this.bp, b = this.o.bub; if (this.bt <= 0 || x.quiet || p.d < .9 || p.dead) this.hush(); else if (b && p.p) { const q = this.v3 || (this.v3 = new T.Vector3()), cv = C.cv, W = cv.clientWidth || cv.width, Hh = cv.clientHeight || cv.height; q.set(p.p[0], p.p[1] + 2.0 * p.z, p.p[2]).project(C.cam); const bw = b.offsetWidth || 90, X = cl((q.x * .5 + .5) * W, bw / 2 + 8, W - bw / 2 - 8), Y = Math.max(70, C.top ? C.top + (b.offsetHeight || 34) + 10 : 0, (.5 - q.y * .5) * Hh - 6); b.style.transformOrigin = '50% 100%'; b.style.transform = `translate(${(X - bw / 2).toFixed(1)}px,${(Y - (b.offsetHeight || 34) - 4).toFixed(1)}px) scale(${cl(1.02 - p.d * .012, .74, .96).toFixed(3)})`; } }
    }
    /* 응원 캐릭터(lib/vmeet.js)가 나오려는 자리와 겹치는가: 앞으로 t 초 동안 이쪽 차로(on 1 건너편 · 0 내 쪽)에 누가 있나 */
    hit(on) { return this.P.some(p => !p.dead && !!p.on === !!on && (on ? p.d > -4 : p.d > -20 && p.d < 40)); }
    stop() { for (const m of this.all) m.e.instanceCount = 0; this.sh.geometry.instanceCount = 0; this.hush(); }
  }
  Riders.load = async (C, o) => { const [F, X, J, XH] = await Promise.all([C.io.json('folk.json'), C.io.tex('folk.webp'), C.io.json('road.json'), C.io.tex('hiker.webp')]); if (C.prep) C.prep(X, 'folk'), C.prep(XH, 'folk'); const h = new Riders(C, F, X, J, XH, o || {}); h.li = J.lang.indexOf(o.lang); if (h.li < 0) h.li = 1; return h; };
  g.Riders = Riders;
})(typeof window !== 'undefined' ? window : globalThis);
