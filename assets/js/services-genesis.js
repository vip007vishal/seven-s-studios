/*
 * Services hero: COSMIC GENESIS.
 * One violet energy core, three metallic gyroscope rings, a slow dolly-in, an instability build-up, the Big Bang,
 * then six streams of energy that assemble into the six service artworks.
 *
 * Architecture: ONE renderer and ONE clock. The scene is a pure function of the master time `clock.t` (0..END), and a single
 * GSAP timeline both advances that clock and drives the HTML layers (type, artworks, connectors). That makes skip,
 * replay and "show the finished state" the same operation: set the time. Nothing here pins or hijacks the scroll.
 */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var hero = $('.sv-hero'), glHost = $('.sv-gl'), spot = $('.sv-core-spot');
  if (!hero || !glHost || !spot) return;

  var root = document.documentElement;
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
  var STORE = 's7-genesis';
  var END = 16;                                   // seconds of cinematic on desktop
  var clock = { t: 0 };
  var lowData = !!(navigator.connection && navigator.connection.saveData);
  var seenBefore = false;
  try { seenBefore = !!sessionStorage.getItem(STORE); } catch (e) {}
  var playIntro = S7.motion && !lowData && !seenBefore;
  var mql = { narrow: window.matchMedia('(max-width: 900px)'), phone: window.matchMedia('(max-width: 600px)') };

  var skipBtn = $('.sv-skip', hero), flash = $('.sv-flash', hero);
  var arts = $$('.sv-art', hero), nodes = $$('.sv-node', hero), contents = $$('.sv-contents a', hero);
  var svg = $('.sv-orbit', hero), line = $('.sv-line', svg), spark = $('.sv-spark', svg);

  /* ───────────────────────── helpers ───────────────────────── */
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var sm = function (x) { return x * x * (3 - 2 * x); };
  var out3 = function (x) { return 1 - Math.pow(1 - x, 3); };
  var eio = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var mix = function (a, b, k) { return a + (b - a) * k; };
  var BANG = 9.45;                                 // the instant the core releases

  function webgl() {
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }

  /* ───────────────────────── shaders ───────────────────────── */
  var NOISE = [
    'float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);',
    ' return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),',
    '            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }',
    'float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }'
  ].join('\n');

  var CORE_V = [
    'uniform float uTime, uInstab; varying vec3 vN, vP, vV;', NOISE,
    'void main(){ vec3 p=position; float d=fbm(p*1.6+uTime*.3); p*=1.0+(d-.5)*(.05+.2*uInstab);',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vP=position; vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }'
  ].join('\n');
  var CORE_F = [
    'uniform float uTime, uEnergy, uInstab, uCompress; varying vec3 vN, vP, vV;', NOISE,
    'void main(){ vec3 N=normalize(vN), V=normalize(vV); float f=max(dot(N,V),0.);',
    ' vec3 q=vP*1.7; float sw=fbm(q+vec3(0.,uTime*.22,0.));',
    ' float n=fbm(q*1.5+sw*1.6+vec3(uTime*.18,0.,uTime*.1));',
    ' float ridge=pow(1.-abs(2.*fbm(q*2.6-vec3(0.,uTime*.35,0.)+sw)-1.),7.);',
    ' vec3 deep=vec3(.05,.015,.15), mid=vec3(.29,.09,.74), hot=vec3(.66,.55,.94), wht=vec3(.97,.95,1.);',
    ' float pl=smoothstep(.2,.8,n+.22*uEnergy); vec3 c=mix(deep,mid,pl);',
    ' c=mix(c,hot,pow(pl,2.5)*(.3+.5*uEnergy));',
    ' float face=pow(f,1.6); c+=hot*face*(.3+.62*uEnergy); c+=wht*pow(f,7.)*(.2+.75*uEnergy);',
    ' c+=hot*ridge*(.2+1.1*uInstab)*(.4+.6*face);',
    ' c+=vec3(.42,.16,.95)*pow(1.-f,3.)*(.3+.6*uEnergy);',
    ' c*=1.+uCompress*1.1; c=c/(1.+max(c.r,max(c.g,c.b))*.12); gl_FragColor=vec4(c,1.); }'
  ].join('\n');

  var HALO_V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var HALO_F = [
    'varying vec2 vUv; uniform float uI, uTime, uSoft; uniform vec3 uCol;', NOISE,
    'void main(){ vec2 p=vUv*2.-1.; float r=length(p); float g=exp(-r*r*5.5)*.85+exp(-r*2.4)*.4;',
    ' float n=vn(vec3(p*(2.+uSoft*2.),uTime*.15)); g*=.8+.35*n; g*=smoothstep(1.,.5,r);',
    ' vec3 c=uCol*g*uI; float lum=max(c.r,max(c.g,c.b)); c=c/(1.+lum*.55)+vec3(.9,.86,1.)*smoothstep(.9,2.6,lum)*.45; gl_FragColor=vec4(c,1.); }'
  ].join('\n');

  var DUST_V = [
    'attribute vec4 aSeed; uniform float uTime,uAttract,uInstab,uAge,uPR,uVis; varying float vA; varying vec3 vC;',
    'void main(){ vec3 p=position; float L=length(p);',
    ' float a=uTime*(.05+aSeed.x*.11)*(1.+2.4*uInstab)/(.6+L*.22); float c=cos(a), s=sin(a); p.xz=mat2(c,-s,s,c)*p.xz;',
    ' float pull=uAttract*step(aSeed.w,.55); p*=mix(1.,.2+.4*aSeed.y,pull*(.55+.45*sin(uTime*.7+aSeed.z*6.)));',
    ' float k=uAge>0.?1.-exp(-uAge*1.3):0.; p+=normalize(position+vec3(1e-3))*k*(3.+aSeed.z*9.);',
    ' p.y+=sin(uTime*.3+aSeed.z*20.)*.12;',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;',
    ' gl_PointSize=min((.7+aSeed.y*1.6)*(1.+pull*.8)*uPR*(20./-mv.z),30.);',
    ' vA=uVis*(.12+.55*aSeed.y)*(1.-k*.5)*smoothstep(.5,3.,-mv.z);',
    ' vC=mix(vec3(.6,.44,1.),vec3(.86,.87,.93),step(.8,aSeed.z)); }'
  ].join('\n');
  var DOT_F = 'varying float vA; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,r); a*=a; gl_FragColor=vec4(vC*a*vA,1.); }';

  var BURST_V = [
    'attribute vec3 aDir; attribute vec4 aSeed; uniform float uAge,uPR; varying float vA; varying vec3 vC;',
    'void main(){ float a=max(uAge,0.); float sp=5.+aSeed.x*24.; float d=sp*(1.-exp(-a*1.45))/1.45+.9;',
    ' vec3 p=aDir*d; float w=a*(aSeed.w-.5)*.9*(1.-exp(-a)); float c=cos(w), s=sin(w); p.xz=mat2(c,-s,s,c)*p.xz;',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;',
    ' float life=smoothstep(0.,.05,a)*exp(-a*(.2+aSeed.z*.45));',
    ' gl_PointSize=min((.7+aSeed.y*2.6)*uPR*(26./-mv.z)*(1.+exp(-a*3.)*1.5),48.);',
    ' vA=life*smoothstep(.4,2.,-mv.z);',
    ' vC=aSeed.w>.86?vec3(1.,.97,1.):(aSeed.w>.5?vec3(.66,.5,1.):(aSeed.w>.18?vec3(.42,.18,.95):vec3(.82,.83,.9))); }'
  ].join('\n');

  var STREAK_V = [
    'attribute vec3 aDir; attribute vec3 aSeed; attribute float aEnd; uniform float uAge; varying float vA;',
    'void main(){ float a=max(uAge,0.); float head=1.+(8.+aSeed.x*30.)*(1.-exp(-a*1.2))/1.2; float tail=max(1.,head-(1.5+aSeed.y*7.)*(1.+a*.3));',
    ' vec3 p=aDir*mix(tail,head,aEnd); vA=aEnd*smoothstep(0.,.04,a)*exp(-a*(.5+aSeed.z)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }'
  ].join('\n');
  var STREAK_F = 'varying float vA; void main(){ gl_FragColor=vec4(vec3(.8,.7,1.)*vA,1.); }';

  var SHOCK_V = 'varying vec3 vN, vV, vP; void main(){ vN=normalize(normalMatrix*normal); vP=normal; vV=normalize(-(modelViewMatrix*vec4(position,1.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var SHOCK_F = [
    'varying vec3 vN, vV, vP; uniform float uA, uPow, uTime;', NOISE,
    'void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float rim=pow(1.-f,uPow); float n=vn(vP*3.+uTime*.6);',
    ' float edge=pow(1.-f,uPow*2.6); vec3 c=mix(vec3(.42,.18,.95),vec3(.97,.94,1.),edge)*rim*(.65+.7*n);',
    ' gl_FragColor=vec4(c*uA,1.); }'
  ].join('\n');

  /* six streams: every particle follows its stream's cubic path; each stream draws a different kind of fragment */
  var STREAM_V = [
    'attribute vec4 aSeed; attribute float aStream; uniform vec3 uCtrl[24]; uniform float uProg[6]; uniform float uSettle[6]; uniform vec3 uCard[6]; uniform float uPR;',
    'varying float vA; varying vec3 vC; varying float vK; varying float vRot; varying float vHead;',
    'vec3 bez(vec3 a,vec3 b,vec3 c,vec3 d,float t){ float u=1.-t; return u*u*u*a+3.*u*u*t*b+3.*u*t*t*c+t*t*t*d; }',
    'void main(){ int s=int(aStream+.5); float h=uProg[s]; float se=uSettle[s];',
    ' float t=clamp(h-aSeed.x*.34,0.,1.); vec3 p=bez(uCtrl[s*4],uCtrl[s*4+1],uCtrl[s*4+2],uCtrl[s*4+3],t);',
    ' float body=sin(3.14159*t); p+=vec3(aSeed.y-.5,aSeed.z-.5,(aSeed.w-.5)*.6)*(.12+.85*body)*(1.-se*.4);',
    ' vec3 cd=uCard[s]; p=mix(p,uCtrl[s*4+3]+vec3((aSeed.y-.5)*2.*cd.x,(aSeed.z-.5)*2.*cd.y,(aSeed.w-.5)*cd.z),se*se*(3.-2.*se)*.85);',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;',
    ' float head=step(aSeed.x,.02);',
    ' gl_PointSize=min((1.5+aSeed.z*2.8+head*6.)*uPR*(34./-mv.z)*(s==4?2.2:1.),80.);',
    ' vA=step(.001,h)*smoothstep(0.,.08,t)*(1.-se)*(1.-aSeed.x*.55)*smoothstep(.4,2.,-mv.z);',
    ' vK=float(s); vRot=aSeed.w*6.283+h*3.; vHead=head;',
    ' vC=s==0?mix(vec3(.43,.13,.96),vec3(.9,.9,.95),step(.6,aSeed.y)):(s==1?vec3(.66,.55,.94):(s==2?mix(vec3(.66,.55,.94),vec3(.95,.95,.98),step(.7,aSeed.z)):(s==3?vec3(.85,.86,.92):(s==4?vec3(.5,.24,.98):mix(vec3(.43,.13,.96),vec3(.84,.85,.92),step(.5,aSeed.y)))))); }'
  ].join('\n');
  var STREAM_F = [
    'varying float vA; varying vec3 vC; varying float vK; varying float vRot; varying float vHead;', NOISE,
    'void main(){ vec2 d=gl_PointCoord-.5; float cs=cos(vRot), sn=sin(vRot); vec2 q=mat2(cs,-sn,sn,cs)*d; float a=0.;',
    ' if(vK<.5) a=step(max(abs(q.x),abs(q.y)),.34);',                                    // graphic: solid geometric blocks
    ' else if(vK<1.5){ a=step(abs(q.y),.04)*step(abs(q.x),.5)+step(abs(q.x),.04)*step(abs(q.y),.3); }',     // web: fine lines and ticks
    ' else if(vK<2.5){ vec2 b=abs(q)-vec2(.24,.36); a=step(max(b.x,b.y),0.)-step(max(b.x+.07,b.y+.07),0.)*.65; }', // app: small device outlines
    ' else if(vK<3.5){ vec2 b=abs(q)-vec2(.4,.27); float fr=step(max(b.x,b.y),0.)-step(max(b.x+.06,b.y+.06),0.); a=fr; }', // video: film frames
    ' else if(vK<4.5){ a=smoothstep(.5,.0,length(d))*(.45+.7*vn(vec3(d*5.,vRot))); }',        // vfx: soft volumetric smoke
    ' else { float dm=abs(q.x)+abs(q.y); a=step(dm,.42)-step(dm,.3)*.8; }',                  // 3D: diamonds / facets
    ' a=clamp(a,0.,1.); a*=1.+vHead*1.5; gl_FragColor=vec4(vC*a*vA,1.); }'
  ].join('\n');

  var TRACE_V = 'attribute float aU; varying float vU; void main(){ vU=aU; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var TRACE_F = 'varying float vU; uniform float uDraw, uOp; void main(){ float vis=step(vU,uDraw); float head=exp(-(uDraw-vU)*14.); vec3 c=mix(vec3(.55,.4,.95),vec3(.97,.95,1.),head); gl_FragColor=vec4(c*vis*(.45+head*1.4)*uOp,1.); }';

  /* ───────────────────────── the scene ───────────────────────── */
  function createGenesis(THREE, host, opt) {
    var Q = opt.quality, small = opt.small, PR = Math.min(window.devicePixelRatio || 1, small ? 1.2 : 1.6);
    var renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(PR);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400), probe = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
    var rig = new THREE.Group();
    scene.add(rig);

    var additive = function (m) {
      m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
      m.transparent = true; m.depthWrite = false;
      return m;
    };

    /* reflections for the metal: a dark room with one soft key, a cool fill and a violet strip */
    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x05040c);
    [[0xffffff, 6.0, 8, 4.5, -4.5, 5, 5], [0xd5d7df, 2.2, 3, 9, -7, -1, 3], [0x6d20f5, 2.2, 1.1, 9, 7, 0.5, -1], [0x4f19b7, 0.5, 9, 2, 0, -6, 2],
     [0xf4f4f6, 1.5, 11, 0.55, 0, 1.4, 8], [0x9ea0ae, 0.3, 9, 9, 0, 0, -9]].forEach(function (p) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(p[3], p[4]), new THREE.MeshBasicMaterial({ color: new THREE.Color(p[0]).multiplyScalar(p[1]), side: THREE.DoubleSide }));
      m.position.set(p[5], p[6], p[7]); m.lookAt(0, 0, 0); envScene.add(m);
    });
    var pmrem = new THREE.PMREMGenerator(renderer), envTarget = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    scene.environment = envTarget.texture;
    envScene.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });

    var coreLight = new THREE.PointLight(0xb7a2ff, 0, 0, 2);
    var key = new THREE.DirectionalLight(0xf0eefa, 1.1); key.position.set(-4, 5, 6);
    var rimL = new THREE.DirectionalLight(0x6d20f5, 0.8); rimL.position.set(5, -2, -5);
    rig.add(coreLight, key, rimL);

    /* ── the energy core ── */
    var core = new THREE.Group(); rig.add(core);
    var coreU = { uTime: { value: 0 }, uEnergy: { value: 0 }, uInstab: { value: 0 }, uCompress: { value: 0 } };
    var coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, small ? 3 : 5), new THREE.ShaderMaterial({ uniforms: coreU, vertexShader: CORE_V, fragmentShader: CORE_F }));
    core.add(coreMesh);
    var haloU = { uI: { value: 0 }, uTime: coreU.uTime, uSoft: { value: 0 }, uCol: { value: new THREE.Color(0.36, 0.17, 1) } };
    var halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(new THREE.ShaderMaterial({ uniforms: haloU, vertexShader: HALO_V, fragmentShader: HALO_F })));
    halo.position.z = -0.05; rig.add(halo);
    var hazeU = { uI: { value: 0 }, uTime: coreU.uTime, uSoft: { value: 1 }, uCol: { value: new THREE.Color(0.3, 0.12, 0.7) } };
    var haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(new THREE.ShaderMaterial({ uniforms: hazeU, vertexShader: HALO_V, fragmentShader: HALO_F })));
    haze.position.z = -1.5; haze.scale.setScalar(26); rig.add(haze);

    /* electrical filaments: short jagged arcs that reach out of the surface once the core destabilises */
    var ARCS = Math.round(14 * Math.max(Q, 0.5)), ASEG = 14, arcPos = new Float32Array(ARCS * ASEG * 2 * 3);
    var arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
    var arcMat = additive(new THREE.LineBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
    var arcLines = new THREE.LineSegments(arcGeo, arcMat); arcLines.frustumCulled = false; rig.add(arcLines);
    var arcs = []; for (var ai = 0; ai < ARCS; ai++) arcs.push({ until: 0, d: new THREE.Vector3(), len: 1, seed: 0 });
    var arcClock = 0;
    function updateArcs(t, k) {
      arcMat.color.setRGB(0.5 * k, 0.4 * k, 0.78 * k);
      arcLines.visible = k > 0.02;
      if (!arcLines.visible) return;
      if (t < arcClock) arcClock = 0;
      for (var i = 0; i < ARCS; i++) {
        var A = arcs[i];
        if (t > A.until) { A.until = t + 0.07 + Math.random() * 0.22; A.d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); A.len = 0.45 + Math.random() * 0.7; A.seed = Math.random() * 100; A.on = Math.random() < 0.35 + 0.6 * k; }
        var o = i * ASEG * 6;
        for (var s = 0; s < ASEG; s++) {
          var u0 = s / ASEG, u1 = (s + 1) / ASEG;
          for (var e = 0; e < 2; e++) {
            var u = e ? u1 : u0, r = A.on ? 0.7 + u * A.len : 0.5, j = A.on ? Math.sin(u * 3.1416) * 0.11 : 0;
            var n = Math.sin(A.seed + u * 7.0 + t * 26), m = Math.cos(A.seed * 1.7 + u * 6.0 + t * 21);
            var b = o + s * 6 + e * 3;
            arcPos[b] = A.d.x * r + n * j; arcPos[b + 1] = A.d.y * r + m * j; arcPos[b + 2] = A.d.z * r + (n * m) * j;
          }
        }
      }
      arcGeo.attributes.position.needsUpdate = true;
    }

    /* dust and the particles the core attracts: one Points object, the camera flies through it */
    var DN = Math.round(2000 * Q), dpos = new Float32Array(DN * 3), dseed = new Float32Array(DN * 4);
    for (var di = 0; di < DN; di++) {
      var rr = 1.6 + Math.pow(Math.random(), 0.7) * 15, ang = Math.random() * 6.2832, zz = (Math.random() - 0.5) * 2;
      dpos[di * 3] = Math.cos(ang) * rr; dpos[di * 3 + 1] = (Math.random() - 0.5) * 9 * (0.4 + zz * zz); dpos[di * 3 + 2] = Math.sin(ang) * rr * 0.9 + (zz > 0.4 ? zz * 6 : 0);
      dseed[di * 4] = Math.random(); dseed[di * 4 + 1] = Math.random(); dseed[di * 4 + 2] = Math.random(); dseed[di * 4 + 3] = Math.random();
    }
    var dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3)); dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dseed, 4));
    var dustU = { uTime: coreU.uTime, uAttract: { value: 0 }, uInstab: coreU.uInstab, uAge: { value: -1 }, uPR: { value: PR }, uVis: { value: 0 } };
    var dust = new THREE.Points(dustGeo, additive(new THREE.ShaderMaterial({ uniforms: dustU, vertexShader: DUST_V, fragmentShader: DOT_F })));
    dust.frustumCulled = false; rig.add(dust);

    /* ── three metallic rings on independent axes ── */
    var brushed = (function () {
      var c = document.createElement('canvas'); c.width = 64; c.height = 256; var g = c.getContext('2d');
      for (var y = 0; y < 256; y++) { var v = 120 + Math.random() * 90 | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(0, y, 64, 1); }
      var tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(6, 1); return tx;
    })();
    var segs = small ? 96 : 200;
    function lathe(R, w, th, bev) {
      var pts = [[R - th, -w + bev], [R - th + bev, -w], [R + th - bev, -w], [R + th, -w + bev], [R + th, w - bev], [R + th - bev, w], [R - th + bev, w], [R - th, w - bev], [R - th, -w + bev]];
      return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), segs);
    }
    var dummy = new THREE.Object3D();
    var SPEC = [
      { R: 2.3, w: 0.1, th: 0.05, bev: 0.025, n: [0.1, 0.93, 0.35], tint: 0xb4b6c4, rough: 0.34, spin: 0.55, pAxis: [0.2, 1, 0.1], pW: 0.1 },
      { R: 3.15, w: 0.14, th: 0.068, bev: 0.034, n: [0.6, 0.55, 0.58], tint: 0x9b9dac, rough: 0.4, spin: -0.38, pAxis: [1, 0.2, 0.3], pW: -0.085 },
      { R: 4.1, w: 0.2, th: 0.1, bev: 0.05, n: [0.95, 0.05, 0.3], tint: 0x858797, rough: 0.46, spin: 0.2, pAxis: [0.1, 1, 0.6], pW: 0.05 }
    ];
    var ringMatShare = [];
    var rings = SPEC.map(function (sp, i) {
      var mat = new THREE.MeshStandardMaterial({ color: sp.tint, metalness: 1, roughness: sp.rough, bumpMap: brushed, bumpScale: 0.5, roughnessMap: brushed, envMapIntensity: 1.15, transparent: true });
      ringMatShare.push(mat);
      var pivot = new THREE.Group(), spinG = new THREE.Group(); pivot.add(spinG); rig.add(pivot);
      spinG.add(new THREE.Mesh(lathe(sp.R, sp.w, sp.th, sp.bev), mat));
      var edgeMat = new THREE.MeshBasicMaterial({ color: 0xa98bef, transparent: true, toneMapped: false });
      [-1, 1].forEach(function (sd) { // thin illuminated violet edges
        var tor = new THREE.Mesh(new THREE.TorusGeometry(sp.R + sp.th * 0.2, 0.006 + i * 0.002, 6, segs), edgeMat);
        tor.rotation.x = Math.PI / 2; tor.position.y = sd * (sp.w + 0.004); spinG.add(tor);
      });
      var detailMat = new THREE.MeshStandardMaterial({ color: sp.tint, metalness: 1, roughness: sp.rough + 0.12, envMapIntensity: 1.1, transparent: true });
      ringMatShare.push(detailMat);
      var marks = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, toneMapped: false });
      if (i === 0) { // small machined notches
        var notch = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.05, 0.03), detailMat, 18);
        for (var k = 0; k < 18; k++) { var a = k / 18 * 6.2832; dummy.position.set(Math.cos(a) * (sp.R + sp.th + 0.01), 0, Math.sin(a) * (sp.R + sp.th + 0.01)); dummy.rotation.set(0, -a + Math.PI / 2, 0); dummy.updateMatrix(); notch.setMatrixAt(k, dummy.matrix); }
        spinG.add(notch);
      } else if (i === 1) { // segmented plates with a few violet markers
        var plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.2, 0.045), detailMat, 28);
        for (var p = 0; p < 28; p++) { var b = p / 28 * 6.2832; dummy.position.set(Math.cos(b) * (sp.R + sp.th + 0.018), 0, Math.sin(b) * (sp.R + sp.th + 0.018)); dummy.rotation.set(0, -b + Math.PI / 2, 0); dummy.updateMatrix(); plates.setMatrixAt(p, dummy.matrix); }
        spinG.add(plates);
        var dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.026, 0.02), marks, 14);
        for (var q = 0; q < 14; q++) { var c = (q + 0.5) / 14 * 6.2832; dummy.position.set(Math.cos(c) * (sp.R + sp.th + 0.046), 0, Math.sin(c) * (sp.R + sp.th + 0.046)); dummy.rotation.set(0, -c + Math.PI / 2, 0); dummy.updateMatrix(); dots.setMatrixAt(q, dummy.matrix); }
        spinG.add(dots);
      } else { // heavy clamps and a groove: slow, weighty
        var clamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.34, 0.12), detailMat, 4);
        for (var m = 0; m < 4; m++) { var d = m / 4 * 6.2832 + 0.4; dummy.position.set(Math.cos(d) * (sp.R + sp.th + 0.05), 0, Math.sin(d) * (sp.R + sp.th + 0.05)); dummy.rotation.set(0, -d + Math.PI / 2, 0); dummy.updateMatrix(); clamps.setMatrixAt(m, dummy.matrix); }
        spinG.add(clamps);
        var ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), marks, 8);
        for (var n2 = 0; n2 < 8; n2++) { var e2 = n2 / 8 * 6.2832 + 0.4; dummy.position.set(Math.cos(e2) * (sp.R + sp.th + 0.136), 0, Math.sin(e2) * (sp.R + sp.th + 0.136)); dummy.rotation.set(0, -e2 + Math.PI / 2, 0); dummy.updateMatrix(); ticks.setMatrixAt(n2, dummy.matrix); }
        spinG.add(ticks);
      }
      var base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(sp.n).normalize());
      return { sp: sp, pivot: pivot, spinG: spinG, mat: mat, detail: detailMat, edge: edgeMat, marks: marks, base: base, pAxis: new THREE.Vector3().fromArray(sp.pAxis).normalize(), phase: i * 1.7 };
    });
    var qa = new THREE.Quaternion();
    var FINAL_RING = 0.85;
    function warp(t) { var x = seg(t, 7.2, BANG); return t + 1.7 * Math.pow(x, 2.5) + (t > BANG ? 0 : 0); }
    function ringState(t, i) {
      var form = out3(seg(t, 3.0 + 0.45 * i, 4.5 + 0.45 * i)), sep = seg(t, BANG, BANG + 1.9), re = out3(seg(t, 12.9 + 0.3 * i, 14.5 + 0.3 * i));
      var s, o;
      if (t < BANG) { s = 0.35 + 0.65 * form; o = form; }
      else if (t < 12.9) { s = 1 + 1.5 * out3(sep); o = 1 - sm(clamp(sep * 1.5 - 0.15, 0, 1)); }
      else { s = mix(0.5, FINAL_RING, re); o = re; }
      return { s: s, o: o, form: form };
    }
    function updateRings(t, instab, energy) {
      var w = warp(t);
      for (var i = 0; i < 3; i++) {
        var R = rings[i], st = ringState(t, i), sp = R.sp;
        qa.setFromAxisAngle(R.pAxis, sp.pW * w + R.phase);
        R.pivot.quaternion.multiplyQuaternions(qa, R.base);
        var vib = (0.006 + 0.03 * instab * instab) * (t < BANG ? 1 : 0);
        R.pivot.position.set(Math.sin(t * 31 + i) * vib, Math.cos(t * 27 + i * 2) * vib, 0);
        var boost = t > BANG && t < 12.9 ? 1 + 5 * seg(t, BANG, BANG + 1.5) : 1;
        R.spinG.rotation.y = sp.spin * w * boost;
        R.pivot.scale.setScalar(st.s * (1 + instab * 0.012 * Math.sin(t * 50 + i)));
        R.pivot.visible = st.o > 0.01;
        R.mat.opacity = R.detail.opacity = st.o;
        R.edge.opacity = R.marks.opacity = st.o;
        var glow = 0.28 + 1.0 * (1 - st.form) * st.form * 4 + 0.6 * instab + energy * 0.08;
        R.edge.color.setRGB(0.66 * glow, 0.55 * glow, 0.94 * glow);
      }
    }

    /* ── explosion layers ── */
    var shockU = [0, 1].map(function (i) { return { uA: { value: 0 }, uPow: { value: i ? 1.6 : 3.4 }, uTime: coreU.uTime }; });
    var shocks = shockU.map(function (u) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 32 : 56, small ? 20 : 36), additive(new THREE.ShaderMaterial({ uniforms: u, vertexShader: SHOCK_V, fragmentShader: SHOCK_F, side: THREE.DoubleSide })));
      m.visible = false; m.frustumCulled = false; rig.add(m); return m;
    });
    function sphereDirs(n, arr, stride, off) {
      for (var i = 0; i < n; i++) {
        var z = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - z * z);
        arr[i * stride + off] = r * Math.cos(a); arr[i * stride + off + 1] = z; arr[i * stride + off + 2] = r * Math.sin(a);
      }
    }
    var BN = Math.round(3600 * Q), bpos = new Float32Array(BN * 3), bdir = new Float32Array(BN * 3), bseed = new Float32Array(BN * 4);
    sphereDirs(BN, bdir, 3, 0);
    for (var bi = 0; bi < BN * 4; bi++) bseed[bi] = Math.random();
    var burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3)); burstGeo.setAttribute('aDir', new THREE.BufferAttribute(bdir, 3)); burstGeo.setAttribute('aSeed', new THREE.BufferAttribute(bseed, 4));
    var burstU = { uAge: { value: -1 }, uPR: { value: PR } };
    var burst = new THREE.Points(burstGeo, additive(new THREE.ShaderMaterial({ uniforms: burstU, vertexShader: BURST_V, fragmentShader: DOT_F.replace('varying float vA; varying vec3 vC;', 'varying float vA; varying vec3 vC;') })));
    burst.frustumCulled = false; burst.visible = false; rig.add(burst);

    var SN = Math.round(170 * Q), spos = new Float32Array(SN * 2 * 3), sdir = new Float32Array(SN * 2 * 3), sseed = new Float32Array(SN * 2 * 3), send = new Float32Array(SN * 2);
    var tmpD = new Float32Array(SN * 3); sphereDirs(SN, tmpD, 3, 0);
    for (var si = 0; si < SN; si++) {
      var sx = Math.random(), sy = Math.random(), sz = Math.random();
      for (var e = 0; e < 2; e++) { var o = (si * 2 + e) * 3; sdir[o] = tmpD[si * 3]; sdir[o + 1] = tmpD[si * 3 + 1]; sdir[o + 2] = tmpD[si * 3 + 2]; sseed[o] = sx; sseed[o + 1] = sy; sseed[o + 2] = sz; send[si * 2 + e] = e; }
    }
    var streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(spos, 3)); streakGeo.setAttribute('aDir', new THREE.BufferAttribute(sdir, 3));
    streakGeo.setAttribute('aSeed', new THREE.BufferAttribute(sseed, 3)); streakGeo.setAttribute('aEnd', new THREE.BufferAttribute(send, 1));
    var streakU = { uAge: { value: -1 } };
    var streaks = new THREE.LineSegments(streakGeo, additive(new THREE.ShaderMaterial({ uniforms: streakU, vertexShader: STREAK_V, fragmentShader: STREAK_F })));
    streaks.frustumCulled = false; streaks.visible = false; rig.add(streaks);

    /* fragments of the rings that fly apart */
    var SH = Math.round(96 * Q), shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.35, 0.5), new THREE.MeshStandardMaterial({ color: 0xa4a6b4, metalness: 1, roughness: 0.35, envMapIntensity: 1.1 }), SH);
    shards.frustumCulled = false; shards.visible = false; rig.add(shards);
    var shard = [];
    function seedShards() {
      rig.updateMatrixWorld(true);
      updateRings(BANG, 1, 1);
      rig.updateMatrixWorld(true);
      var v = new THREE.Vector3();
      for (var i = 0; i < SH; i++) {
        var R = rings[i % 3], a = Math.random() * 6.2832;
        v.set(Math.cos(a) * R.sp.R, 0, Math.sin(a) * R.sp.R); R.spinG.localToWorld(v);
        var dir = v.clone().normalize().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7)).normalize();
        shard.push({ p: v.clone(), d: dir, sp: 3 + Math.random() * 7, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: (Math.random() - 0.5) * 9, sz: 0.035 + Math.random() * 0.1 * (1 + (i % 3) * 0.3) });
      }
    }
    seedShards();
    var qs = new THREE.Quaternion(), vs = new THREE.Vector3(), one = new THREE.Vector3();
    function updateShards(a) {
      shards.visible = a > 0 && a < 4.6;
      if (!shards.visible) return;
      for (var i = 0; i < SH; i++) {
        var S = shard[i], k = (1 - Math.exp(-1.1 * a)) / 1.1;
        vs.copy(S.p).addScaledVector(S.d, S.sp * k);
        qs.setFromAxisAngle(S.ax, S.w * a);
        var sc = S.sz * (1 - sm(seg(a, 1.5, 4.5)));
        one.set(sc * 2.6, sc * 0.6, sc * 0.5);
        dummy.position.copy(vs); dummy.quaternion.copy(qs); dummy.scale.copy(one); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    }

    /* the studio's S, drawn once in light as part of the release (read from the emblem data, never altered) */
    var trace = null, traceU = { uDraw: { value: 0 }, uOp: { value: 0 } };
    if (window.SEVEN_EMBLEM && window.SEVEN_EMBLEM.segments) {
      var pts = [], cx = 0, cy = 0;
      var P = function (x, y) { return [(x - 500) / 230, (500 - y) / 230]; };
      window.SEVEN_EMBLEM.segments.forEach(function (s) {
        if (s[0] === 'M' || s[0] === 'L') { cx = s[1]; cy = s[2]; pts.push(P(cx, cy)); return; }
        if (s[0] === 'Z') return;
        for (var k = 1; k <= 6; k++) {
          var t = k / 6, u = 1 - t, x, y;
          if (s[0] === 'Q') { x = u * u * cx + 2 * u * t * s[1] + t * t * s[3]; y = u * u * cy + 2 * u * t * s[2] + t * t * s[4]; }
          else { x = u * u * u * cx + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5]; y = u * u * u * cy + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]; }
          pts.push(P(x, y));
        }
        cx = s[s.length - 2]; cy = s[s.length - 1];
      });
      var tp = new Float32Array(pts.length * 3), tu = new Float32Array(pts.length);
      pts.forEach(function (p, i) { tp[i * 3] = p[0]; tp[i * 3 + 1] = p[1]; tp[i * 3 + 2] = 0; tu[i] = i / (pts.length - 1); });
      var tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aU', new THREE.BufferAttribute(tu, 1));
      trace = new THREE.Line(tg, additive(new THREE.ShaderMaterial({ uniforms: traceU, vertexShader: TRACE_V, fragmentShader: TRACE_F })));
      trace.scale.setScalar(0.4); trace.position.z = 1.3; trace.visible = false; trace.frustumCulled = false; rig.add(trace);
    }

    /* ── six streams ── */
    var SP = Math.round(260 * Q), ST = new Float32Array(6 * SP * 3), SS = new Float32Array(6 * SP * 4), SI = new Float32Array(6 * SP);
    for (var s6 = 0; s6 < 6; s6++) for (var j = 0; j < SP; j++) {
      var idx = s6 * SP + j;
      SS[idx * 4] = j === 0 ? 0 : 0.03 + Math.random() * 0.97; SS[idx * 4 + 1] = Math.random(); SS[idx * 4 + 2] = Math.random(); SS[idx * 4 + 3] = Math.random(); SI[idx] = s6;
    }
    var streamGeo = new THREE.BufferGeometry();
    streamGeo.setAttribute('position', new THREE.BufferAttribute(ST, 3)); streamGeo.setAttribute('aSeed', new THREE.BufferAttribute(SS, 4)); streamGeo.setAttribute('aStream', new THREE.BufferAttribute(SI, 1));
    var ctrl = []; for (var ci = 0; ci < 24; ci++) ctrl.push(new THREE.Vector3());
    var cards = []; for (var cj = 0; cj < 6; cj++) cards.push(new THREE.Vector3(0.6, 0.4, 0.3));
    var streamU = { uCtrl: { value: ctrl }, uProg: { value: [0, 0, 0, 0, 0, 0] }, uSettle: { value: [0, 0, 0, 0, 0, 0] }, uCard: { value: cards }, uPR: { value: PR } };
    var streams = new THREE.Points(streamGeo, additive(new THREE.ShaderMaterial({ uniforms: streamU, vertexShader: STREAM_V, fragmentShader: STREAM_F })));
    streams.frustumCulled = false; streams.visible = false; rig.add(streams);

    /* ── layout: where the core sits, how far the camera is, where the six streams land ── */
    var L = { W: 1, H: 1, f: 1428, zF: 21, el: 0.12, ix: 0, iy: 0, fx: 0, fy: 0 };
    var vtmp = new THREE.Vector3(), dtmp = new THREE.Vector3();
    var Zoff = [1.1, -1.4, 2.0, 0.5, 1.5, -0.8];
    function worldAt(px, py, z) {
      vtmp.set(px / L.W * 2 - 1, -(py / L.H * 2 - 1), 0.5).unproject(probe);
      dtmp.copy(vtmp).sub(probe.position).normalize();
      var k = (z - probe.position.z) / dtmp.z;
      return vtmp.copy(probe.position).addScaledVector(dtmp, k).clone();
    }
    function layout(info) {
      L.W = info.W; L.H = info.H; L.f = info.f; L.ix = info.ix; L.iy = info.iy; L.fx = info.fx; L.fy = info.fy;
      var fov = 2 * Math.atan(L.H / (2 * L.f)) * 180 / Math.PI;
      camera.fov = probe.fov = fov; camera.aspect = probe.aspect = L.W / L.H;
      L.zF = (4.1 * FINAL_RING) * L.f / info.rpx;
      renderer.setSize(L.W, L.H, false);
      probe.position.set(0, L.zF * Math.sin(L.el), L.zF * Math.cos(L.el)); probe.lookAt(0, 0, 0);
      probe.setViewOffset(L.W, L.H, -(L.fx - L.W / 2), -(L.fy - L.H / 2), L.W, L.H); probe.updateProjectionMatrix(); probe.updateMatrixWorld(true);
      var sc = L.zF / 21;
      info.arts.forEach(function (a, i) {
        var tgt = worldAt(a.x, a.y, Zoff[i] * sc), core0 = new THREE.Vector3(0, 0, 0);
        var dir = tgt.clone().sub(core0), len = dir.length(), nrm = dir.clone().normalize();
        var perp = new THREE.Vector3(-nrm.y, nrm.x, 0.35).normalize().multiplyScalar(len * (i % 2 ? 0.42 : -0.42));
        ctrl[i * 4].set(0, 0, 0);
        ctrl[i * 4 + 1].copy(nrm).multiplyScalar(len * 0.3).add(perp);
        ctrl[i * 4 + 2].copy(tgt).addScaledVector(nrm, -len * 0.32).addScaledVector(perp, -0.55).add(new THREE.Vector3(0, 0, (i % 3 - 1) * 0.8 * sc));
        ctrl[i * 4 + 3].copy(tgt);
        var dist = probe.position.distanceTo(tgt);
        cards[i].set(a.w * 0.5 * dist / L.f, a.h * 0.5 * dist / L.f, 0.5 * sc);
      });
    }

    /* ── the camera: a real dolly through the scene, never a scale ── */
    var shk = new THREE.Vector3();
    function placeCamera(t, ptr) {
      var z;
      if (t < 4.8) z = 17 - 0.5 * seg(t, 1.5, 4.8);
      else if (t < 7.5) z = mix(16.5, 8.4, eio(seg(t, 4.8, 7.5)));
      else if (t < 9.9) z = mix(8.4, 6.7, sm(seg(t, 7.5, 9.9)));
      else z = Math.exp(mix(Math.log(6.7), Math.log(L.zF), eio(seg(t, 9.9, 12.6))));
      var a = t - BANG, impact = a > 0 ? Math.exp(-a * 4.2) : 0;
      var instab = t < BANG ? sm(seg(t, 7.2, BANG)) : 0;
      z += impact * 0.55 * (z / 6.7);
      var amp = 0.006 * instab * instab + impact * 0.07;
      shk.set(Math.sin(t * 61.3) * Math.sin(t * 17.1) * amp, Math.sin(t * 53.7 + 1.3) * Math.cos(t * 23.9) * amp, 0);
      var pull = eio(seg(t, 9.9, 12.6));
      var el = mix(0.2, L.el, sm(seg(t, 4.8, 12)));
      camera.position.set(shk.x + Math.sin(t * 0.13) * 0.25 * (1 - pull) + ptr.x * 0.15, z * Math.sin(el) + shk.y, z * Math.cos(el));
      camera.lookAt(0, 0, 0);
      var off = eio(seg(t, 10.0, 12.6));
      var ox = mix(L.ix, L.fx, off), oy = mix(L.iy, L.fy, off);
      camera.setViewOffset(L.W, L.H, -(ox - L.W / 2), -(oy - L.H / 2), L.W, L.H);
      camera.updateProjectionMatrix();
      return { ox: ox, oy: oy, z: z };
    }

    /* ── frame update: everything is a function of t ── */
    var st = { flash: 0, lift: 0, bg: 0.1, cx: 0, cy: 0, vis: true };
    function update(t, uptime, ptr, scroll) {
      var a = t - BANG;
      var light = sm(seg(t, 0.7, 2.0)), awake = sm(seg(t, 1.5, 3.0)), instab = sm(seg(t, 7.2, BANG)), comp = a > 0 ? 0 : sm(seg(t, 9.0, BANG));
      // organic pulse: three incommensurate waves whose rate climbs with the instability
      var ph = 2.0 * t + 4.5 * instab * t;
      var pulse = 0.5 + 0.28 * Math.sin(ph) + 0.14 * Math.sin(ph * 1.73 + 1.1) + 0.08 * Math.sin(ph * 2.9 + 2.3);
      var calm = a > 0 ? Math.exp(-a * 0.9) : 0;
      var energy = (awake * (0.5 + 0.5 * pulse) * (0.55 + 0.6 * instab) + comp * 0.9) * (a > 0 ? 0 : 1) + (a > 0 ? 0.5 + 0.2 * pulse + calm * 1.0 : 0);
      var radius = (0.04 + 0.96 * awake) * (1 + 0.05 * (pulse - 0.5)) * (1 - 0.3 * comp) * (a > 0 ? 1 + 0.06 * calm : 1);
      var vibe = (0.004 + 0.045 * instab * instab) * (t < BANG ? 1 : 0);
      core.position.set(Math.sin(t * 43) * vibe, Math.cos(t * 37) * vibe, Math.sin(t * 29) * vibe * 0.5);
      core.scale.setScalar(Math.max(radius, 0.0001));
      core.visible = awake > 0.01;
      coreU.uTime.value = uptime; coreU.uEnergy.value = energy; coreU.uInstab.value = a > 0 ? instab * calm : instab; coreU.uCompress.value = comp;
      coreLight.intensity = (energy * 8.5 + light * 0.4) * (t < 3 ? awake : 1);
      // halo
      haloU.uI.value = (light * 0.35 + awake * (0.5 + 0.8 * energy) + (a > 0 ? calm * 0.8 : 0)) * (1 + 0.15 * (pulse - 0.5));
      halo.scale.setScalar(1.2 + 3.4 * awake + 1.4 * Math.min(energy, 1.4));
      hazeU.uI.value = (0.1 * awake + 0.22 * energy) * (1 + (a > 0 ? calm * 1.2 : 0));
      // rings, filaments, particles
      updateRings(t, a > 0 ? 0 : instab, energy);
      updateArcs(t, a > 0 ? 0 : clamp((instab - 0.25) * 1.6, 0, 1) * (1 - comp * 0.5));
      dustU.uAttract.value = a > 0 ? 0 : sm(seg(t, 2.4, 9.2)); dustU.uVis.value = 0.12 + 0.88 * sm(seg(t, 0.2, 2.5)); dustU.uAge.value = a;
      // explosion
      var bv = a > 0 && a < 9;
      burst.visible = streaks.visible = bv;
      burstU.uAge.value = streakU.uAge.value = a;
      shocks.forEach(function (m, i) {
        var age = a - i * 0.2, show = age > 0 && age < 6;
        m.visible = show; if (!show) return;
        m.scale.setScalar(1 + 26 * (1 - Math.exp(-age * (i ? 0.95 : 1.5))));
        shockU[i].uA.value = (i ? 0.7 : 1.3) * Math.exp(-age * (i ? 0.7 : 0.9)) * smWin(age);
      });
      updateShards(a);
      // the S, drawn once as light
      if (trace) {
        var d = seg(t, 10.0, 12.2), fo = a < 0 ? 0 : (t < 12.4 ? sm(seg(t, 10.0, 10.6)) : mix(1, 0.1, sm(seg(t, 12.4, 14.4))));
        traceU.uDraw.value = out3(d) * 1.02; traceU.uOp.value = fo * (t > 14.4 ? 0.8 + 0.2 * Math.sin(uptime * 0.9) : 1);
        trace.visible = fo > 0.005;
      }
      // streams
      var any = false;
      for (var i = 0; i < 6; i++) {
        var s0 = 10.2 + 0.4 * i, h = out3(seg(t, s0, s0 + 2.0)), se = seg(t, s0 + 1.8, s0 + 3.3);
        streamU.uProg.value[i] = h; streamU.uSettle.value[i] = se; if (h > 0 && se < 1) any = true;
      }
      streams.visible = any;
      // screen-space light: flash, bg lift
      st.flash = a > 0 ? Math.min(1, Math.exp(-Math.max(a - 0.05, 0) * 4.8) * smWin2(a)) * 0.92 : comp * comp * 0.2;
      st.lift = a > 0 ? Math.exp(-a * 0.55) * 0.55 + 0.45 : 0.35 * awake + 0.45 * instab * pulse * 0.4;
      st.bg = t >= 12.6 ? 1 : clamp(0.1 + 0.35 * awake + 0.2 * instab + (a > 0 ? 0.55 * Math.exp(-a * 0.6) + 0.55 * seg(t, 10.5, 12.6) : 0), 0, 1);
      // pointer and scroll settle the finished composition
      var fin = sm(seg(t, 13.5, 16));
      rig.rotation.y += ((ptr.x * 0.16 * fin) - rig.rotation.y) * 0.06; rig.rotation.x += ((ptr.y * 0.1 * fin) - rig.rotation.x) * 0.06;
      var cam = placeCamera(t, ptr);
      st.cx = cam.ox; st.cy = cam.oy;
      return st;
    }
    function smWin(x) { return sm(clamp(x / 0.12, 0, 1)); }
    function smWin2(x) { return sm(clamp(x / 0.06, 0, 1)); }

    return {
      renderer: renderer, layout: layout, update: update, st: st, L: L,
      render: function () { renderer.render(scene, camera); },
      dispose: function () {
        scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(function (m) { m.dispose(); }); });
        brushed.dispose(); envTarget.dispose(); renderer.dispose();
      }
    };
  }

  /* ───────────────────────── the HTML layers ───────────────────────── */
  var FRAG = {
    graphic: [[6, 8, 36, 24], [48, 4, 44, 14], [8, 46, 26, 30], [42, 54, 50, 26], [70, 28, 22, 20], [18, 84, 54, 8]],
    web: [[0, 0, 100, 11], [6, 17, 52, 46], [62, 17, 32, 21], [62, 43, 32, 20], [6, 69, 28, 24], [36, 69, 28, 24], [66, 69, 28, 24]],
    app: [[29, 4, 42, 92], [36, 18, 28, 4], [36, 26, 18, 4], [37, 38, 26, 20], [36, 78, 28, 7]],
    video: [[3, 14, 29, 42], [35, 14, 29, 42], [67, 14, 29, 42], [3, 66, 94, 3], [3, 78, 46, 3]],
    vfx: [[4, 14, 54, 66], [40, 6, 56, 66], [22, 38, 62, 66], [0, 46, 44, 56]],
    '3d': [[6, 8, 42, 46], [50, 6, 44, 42], [14, 48, 48, 46], [56, 46, 38, 46], [34, 26, 32, 34], [2, 60, 30, 34]]
  };
  function buildFrags() {
    arts.forEach(function (art) {
      var kind = art.getAttribute('data-kind'), box = document.createElement('div');
      box.className = 'sv-frags sv-frags--' + kind; box.setAttribute('aria-hidden', 'true');
      FRAG[kind].forEach(function (r, i) {
        var f = document.createElement('i'); f.className = 'sv-frag';
        f.style.cssText = 'left:' + r[0] + '%;top:' + r[1] + '%;width:' + r[2] + '%;height:' + r[3] + '%';
        if (kind === 'graphic') f.style.background = ['#6D20F5', '#A98BEF', '#D5D7DF', '#4F19B7', '#F4F4F6', '#251832'][i];
        if (kind === '3d') f.style.clipPath = ['polygon(50% 0,100% 100%,0 100%)', 'polygon(0 0,100% 20%,70% 100%)', 'polygon(30% 0,100% 50%,0 100%)', 'polygon(0 30%,100% 0,60% 100%)', 'polygon(50% 0,100% 50%,50% 100%,0 50%)', 'polygon(0 0,100% 50%,0 100%)'][i];
        if (kind === 'app' && i === 0) f.style.borderRadius = '14px';
        if (kind === 'app' && i === 3) f.style.borderRadius = '50%';
        box.appendChild(f);
      });
      art.appendChild(box);
    });
  }
  /* each artwork is revealed with its own gesture */
  var CLIP = {
    graphic: ['polygon(0 0,0 0,0 100%,0 100%)', 'polygon(0 0,100% 0,100% 100%,0 100%)'],
    web: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'],
    app: ['inset(50% 0 50% 0)', 'inset(0% 0 0% 0)'],
    video: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'],
    vfx: ['circle(0% at 50% 50%)', 'circle(80% at 50% 50%)'],
    '3d': ['polygon(50% 50%,50% 50%,50% 50%,50% 50%)', 'polygon(-60% -60%,160% -60%,160% 160%,-60% 160%)']
  };

  /* connectors and node light, reused from the earlier constellation */
  var lit = -1, hovered = -1, at = [], len = 0;
  // read the node positions once from the markup: GSAP rewrites the transform attribute when it animates them
  var nodePts = nodes.map(function (n) { var m = /translate\(([-\d.]+)[ ,]([-\d.]+)\)/.exec(n.getAttribute('transform')); return m ? [+m[1], +m[2]] : [0, 0]; });
  function measureNodes() {
    len = line.getTotalLength(); at = [];
    nodes.forEach(function (n, k) {
      var m = [0, nodePts[k][0], nodePts[k][1]], best = 0, bd = 1e9;
      for (var i = 0; i <= 240; i++) { var p = line.getPointAtLength(len * i / 240), d = Math.hypot(p.x - m[1], p.y - m[2]); if (d < bd) { bd = d; best = i / 240; } }
      at.push(best);
    });
  }
  function light(i) {
    if (i === lit) return;
    lit = i;
    nodes.forEach(function (n, k) { n.classList.toggle('is-lit', k === i); });
    arts.forEach(function (a, k) { a.classList.toggle('is-lit', k === i); });
    contents.forEach(function (a, k) { a.classList.toggle('is-lit', k === i); });
  }
  function place(f) {
    var p = line.getPointAtLength((((f % 1) + 1) % 1) * len);
    spark.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')');
    var near = -1, bd = 0.045;
    at.forEach(function (a, i) { var d = Math.abs((((f - a + 1.5) % 1) + 1) % 1 - 0.5); if (d < bd) { bd = d; near = i; } });
    light(near);
  }
  arts.forEach(function (a, i) {
    a.addEventListener('pointerenter', function () { hovered = i; light(i); });
    a.addEventListener('pointerleave', function () { hovered = -1; });
    a.addEventListener('click', function () { S7.scrollTo(a.getAttribute('data-to'), { focus: true }); });
  });
  contents.forEach(function (a, i) {
    ['pointerenter', 'focus'].forEach(function (ev) { a.addEventListener(ev, function () { hovered = i; light(i); }); });
    ['pointerleave', 'blur'].forEach(function (ev) { a.addEventListener(ev, function () { hovered = -1; }); });
  });

  /* ───────────────────────── controller ───────────────────────── */
  var gen = null, tl = null, playing = false, seen = true, ptr = { x: 0, y: 0 }, ptrT = { x: 0, y: 0 }, scrollP = 0, uptime = 0, lastNow = 0;
  var rafId = 0, qt = null;

  function measure() {
    var h = hero.getBoundingClientRect(), s = spot.getBoundingClientRect();
    var W = Math.round(h.width), H = Math.round(h.height);
    var vh = Math.min(H, window.innerHeight), fit = Math.min(W, vh);
    var f = 1428 * (fit / 900);
    var info = { W: W, H: H, f: f, fx: s.left - h.left + s.width / 2, fy: s.top - h.top + s.height / 2, rpx: s.width * 0.39, arts: [] };
    info.ix = W / 2; info.iy = vh * (mql.narrow.matches ? 0.46 : 0.5);
    if (!mql.narrow.matches) info.iy = vh * 0.5;
    arts.forEach(function (a) {
      var r = a.getBoundingClientRect();
      info.arts.push({ x: r.left - h.left + r.width / 2, y: r.top - h.top + r.height / 2, w: r.width, h: r.height });
    });
    return info;
  }

  function frame(now) {
    var dt = Math.min((now - lastNow) / 1000 || 0, 0.05); lastNow = now;
    if (!gen) return;
    uptime += dt;
    ptr.x += (ptrT.x - ptr.x) * 0.05; ptr.y += (ptrT.y - ptr.y) * 0.05;
    var s = gen.update(clock.t, uptime, ptr, scrollP);
    if (flash) {
      hero.style.setProperty('--flash', s.flash.toFixed(3));
      hero.style.setProperty('--lift', s.lift.toFixed(3));
      hero.style.setProperty('--bgA', s.bg.toFixed(3));
      hero.style.setProperty('--cx', s.cx.toFixed(0) + 'px'); hero.style.setProperty('--cy', s.cy.toFixed(0) + 'px');
    }
    // the connector light travels the orbit once the composition exists
    if (clock.t > 14) { var k = (uptime * 0.04 + scrollP * 0.5); if (hovered >= 0) { /* rests on the hovered service */ place(at[hovered] || 0); } else place(k + (at[0] || 0)); }
    gen.render();
  }
  function loop(now) { rafId = 0; if (!gen || !seen || document.hidden) return; frame(now); if (liveLoop) rafId = requestAnimationFrame(loop); }
  var liveLoop = true;
  function kick() { if (!rafId && gen && seen && !document.hidden) { lastNow = performance.now(); rafId = requestAnimationFrame(loop); } }

  function finish() {
    playing = false;
    root.classList.remove('sv-gen');
    try { sessionStorage.setItem(STORE, '1'); } catch (e) {}
    if (skipBtn) { skipBtn.textContent = 'Replay intro'; skipBtn.setAttribute('aria-label', 'Replay the opening animation'); }
    hero.classList.add('is-done');
  }

  function buildTimeline() {
    var q = function (s) { return $$(s, hero); };
    var t = gsap.timeline({ paused: true, onComplete: finish });
    t.to(clock, { t: END, duration: END, ease: 'none' }, 0);
    // connectors
    gsap.set(q('.sv-line, .sv-guide'), { strokeDasharray: 1, strokeDashoffset: 1 });
    t.fromTo(q('.sv-guide'), { opacity: 0, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', immediateRender: false }, 13.0)
     .fromTo(q('.sv-trail'), { opacity: 0 }, { opacity: 1, duration: 1.6, immediateRender: false }, 13.6)
     .fromTo(q('.sv-line'), { opacity: 0, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', immediateRender: false }, 13.2)
     .fromTo(nodes, { autoAlpha: 0, scale: 0.4, transformOrigin: '50% 50%' }, { autoAlpha: 1, scale: 1, duration: 0.9, stagger: 0.2, immediateRender: false }, 13.4)
     .fromTo(spark, { opacity: 0 }, { opacity: 1, duration: 1, immediateRender: false }, 15);
    // artworks: each stream arrives, its fragments assemble, the artwork opens
    arts.forEach(function (art, i) {
      var kind = art.getAttribute('data-kind'), card = $('.sv-card', art), frags = $$('.sv-frag', art), arrive = 10.2 + 0.4 * i + 1.55;
      var dx = (hero.clientWidth * 0.5 - (art.getBoundingClientRect().left - hero.getBoundingClientRect().left)) * 0.0;
      var from = function (k) { return { x: (Math.random() - 0.5) * 160, y: (Math.random() - 0.5) * 120, rotation: (Math.random() - 0.5) * 120, scale: 0.3, opacity: 0 }; };
      t.set(art, { autoAlpha: 1 }, arrive - 0.35);
      t.set(card, { autoAlpha: 0 }, 0);
      var spec = kind === 'web' || kind === 'video' ? { transformOrigin: '0% 50%', scaleX: 0, scaleY: 1, opacity: 0 } : null;
      frags.forEach(function (f, k) {
        var a0 = spec ? spec : from(k);
        t.fromTo(f, a0, { x: 0, y: 0, rotation: 0, scale: 1, scaleX: 1, opacity: kind === 'vfx' ? 0.65 : 1, duration: 1.15, ease: 'expo.out', immediateRender: false }, arrive - 0.35 + k * 0.07);
        t.to(f, { opacity: 0, scale: kind === 'vfx' ? 1.5 : 1, duration: 0.8, ease: 'power2.out' }, arrive + 0.75 + k * 0.02);
      });
      t.fromTo(card, { autoAlpha: 0, clipPath: CLIP[kind][0], scale: 1.06 }, { autoAlpha: 1, clipPath: CLIP[kind][1], scale: 1, duration: 1.4, ease: 'expo.out', immediateRender: false }, arrive + 0.45);
    });
    // type
    t.fromTo(q('.sv-eyebrow'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.0, immediateRender: false }, 14.4)
     .set(q('.sv-title'), { autoAlpha: 1 }, 14.5)
     .fromTo(q('.sv-title .mask > span'), { autoAlpha: 0, yPercent: 108 }, { autoAlpha: 1, yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.14, immediateRender: false }, 14.55)
     .fromTo(q('.sv-intro'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1.1, immediateRender: false }, 15.0)
     .fromTo(q('.sv-cta'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.0, immediateRender: false }, 15.2)
     .fromTo(q('.sv-contents li'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.07, immediateRender: false }, 14.9);
    return t;
  }

  function showFinal() {
    // the finished composition: used for reduced motion, data saving, a repeat visit, and Skip
    if (tl) tl.progress(1, true);
    clock.t = END;
    finish();
  }
  function skipNow() { if (tl && playing) { tl.progress(1, true); clock.t = END; finish(); kick(); } }

  function flatFallback() {
    hero.classList.add('is-flat');
    root.classList.remove('sv-gen');
    window.__svHero = true;
    if (S7.motion && line) { measureNodes(); place(at[0] || 0); spark.style.opacity = 1; }
    if (skipBtn) skipBtn.hidden = true;
  }

  function start() {
    if (!webgl()) { flatFallback(); return; }
    var small = mql.narrow.matches, phone = mql.phone.matches;
    var Q = phone ? 0.45 : (small ? 0.7 : 1);
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) Q *= 0.8;
    import(THREE_URL).then(function (THREE) {
      try { gen = createGenesis(THREE, glHost, { quality: Q, small: small }); }
      catch (e) { console.warn('Genesis scene unavailable, showing the static hero.', e && e.message); flatFallback(); return; }
      measureNodes();
      gen.layout(measure());
      hero.classList.add('is-gl');
      buildFrags();
      tl = buildTimeline();
      window.__svHero = true;

      if (playIntro) {
        playing = true;
        if (phone) tl.timeScale(1.2);
        tl.play(0);
      } else {
        showFinal();
        if (!S7.motion || lowData) skipBtn.hidden = true;   // no cinematic to replay for reduced motion / data saving
        liveLoop = S7.motion && !lowData;   // reduced motion / data saving: one still frame, no loop
      }
      kick();
      if (!liveLoop) { requestAnimationFrame(function () { frame(performance.now()); }); }

      var ro = new ResizeObserver(function () { if (gen) { gen.layout(measure()); measureNodes(); if (!rafId) kick(); frame(performance.now()); } });
      ro.observe(hero);
      new IntersectionObserver(function (en) {
        seen = en[0].isIntersecting;
        if (seen) kick();
        // scrolled well past while it was still playing: stop wasting frames, land on the finished state
        if (!seen && playing) skipNow();
      }, { threshold: 0 }).observe(hero);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
      window.addEventListener('pagehide', function (e) { if (e.persisted) return; if (rafId) cancelAnimationFrame(rafId); ro.disconnect(); if (gen) gen.dispose(); });
      gen.renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); hero.classList.remove('is-gl'); hero.classList.add('is-flat'); if (playing) skipNow(); gen = null; });
    }).catch(function (e) {
      console.warn('Three.js could not be loaded, showing the static hero.', e && e.message);
      flatFallback();
    });
  }

  /* controls */
  if (skipBtn) {
    skipBtn.addEventListener('click', function () {
      if (playing && tl) { skipNow(); }
      else if (tl) { // replay
        root.classList.add('sv-gen'); hero.classList.remove('is-done'); skipBtn.textContent = 'Skip intro'; skipBtn.setAttribute('aria-label', 'Skip the opening animation');
        playing = true; liveLoop = true; tl.restart(); kick();
      }
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') skipNow(); });
  hero.addEventListener('pointerdown', function (e) { if (playing && !e.target.closest('a, button')) skipNow(); });
  if (S7.finePointer && !S7.reduced) {
    hero.addEventListener('pointermove', function (e) {
      if (mql.narrow.matches) return;
      var r = hero.getBoundingClientRect(); ptrT.x = (e.clientX - r.left) / r.width - 0.5; ptrT.y = (e.clientY - r.top) / r.height - 0.5;
      // the artworks float at their own depth
      if (!playing && window.gsap) {
        if (!qt) qt = arts.map(function (a, i) {
          var card = $('.sv-card', a), o = { duration: 1.3, ease: 'power3.out' };
          gsap.set(card, { transformPerspective: 900 });
          return { d: [1.1, 0.7, 1.4, 0.9, 1.25, 0.8][i], x: gsap.quickTo(card, 'x', o), y: gsap.quickTo(card, 'y', o), ry: gsap.quickTo(card, 'rotationY', o), rx: gsap.quickTo(card, 'rotationX', o) };
        });
        qt.forEach(function (m) { m.x(-ptrT.x * 26 * m.d); m.y(-ptrT.y * 18 * m.d); m.ry(ptrT.x * 9 * m.d); m.rx(-ptrT.y * 7 * m.d); });
      }
    }, { passive: true });
  }
  if (S7.motion) {
    // the artworks drift at their own speed as the hero leaves, and the light follows the scroll
    var drifts = [-7, 5, -11, 8, -5, 10];
    ScrollTrigger.matchMedia({ '(min-width: 901px)': function () {
      arts.forEach(function (a, i) { gsap.to(a, { yPercent: drifts[i], ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } }); });
    } });
    ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onUpdate: function (self) { scrollP = self.progress; glHost.style.opacity = (1 - self.progress * 0.75).toFixed(3); } });
  }

  S7.genesis = { seek: function (t) { if (tl) { playing = false; tl.pause(); tl.time(t); clock.t = t; kick(); } }, skip: skipNow, get state() { return gen ? gen.st : null; } };
  start();
})();
