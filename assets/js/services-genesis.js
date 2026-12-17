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
  /* Cinematic timing. BANG is the release; everything after it is the original choreography shifted by D, so the post-burst pacing is unchanged.
     The build-up has four phases: formation (to ~5.4), rotational acceleration (ACC0 -> PEAK), energy overload (INS0 -> BANG) and a held peak-speed crescendo (PEAK -> BANG). */
  var BANG = 12.35, D = BANG - 9.45, END = 16 + D;   // END ~ 18.9 s on desktop
  var SHK_T = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0.08], [0, 0, 0, 0, 0.3]];   // the three shock fronts' start delays (SHK[n][4] inside the scene), for the sound
  var ACC0 = 4.6, PEAK = BANG - 1.0, INS0 = BANG - 4.0, COMP0 = BANG - 2.0, CAM_A = 5.2, CAM_B = 9.6;
  var clock = { t: 0 };
  var lowData = !!(navigator.connection && navigator.connection.saveData);
  var seenBefore = false;
  try { seenBefore = !!sessionStorage.getItem(STORE); } catch (e) {}
  var playIntro = S7.motion && !lowData && !seenBefore;
  var mql = { narrow: window.matchMedia('(max-width: 900px)'), phone: window.matchMedia('(max-width: 600px)') };

  var skipBtn = $('.sv-skip', hero), flash = $('.sv-flash', hero), soundBtn = $('.sv-sound', hero), AU = window.S7Audio && window.S7Audio.supported ? window.S7Audio : null;
  var arts = $$('.sv-art', hero), nodes = $$('.sv-node', hero), contents = [];   // the disciplines panel fills this once it is built
  var svg = $('.sv-orbit', hero), line = $('.sv-line', svg), spark = $('.sv-spark', hero);

  /* ───────────────────────── helpers ───────────────────────── */
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var sm = function (x) { return x * x * (3 - 2 * x); };
  var out3 = function (x) { return 1 - Math.pow(1 - x, 3); };
  var eio = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var mix = function (a, b, k) { return a + (b - a) * k; };

  function webgl() {
    try {
      var c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'), gpu = '';
      if (!g) return { ok: false, gpu: '' };
      var x = g.getExtension('WEBGL_debug_renderer_info'); if (x) gpu = String(g.getParameter(x.UNMASKED_RENDERER_WEBGL) || '');
      var lose = g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();   // the probe must not hold one of the page's few contexts
      return { ok: true, gpu: gpu };
    } catch (e) { return { ok: false, gpu: '' }; }
  }

  /* ───────────────────────── shaders ───────────────────────── */
  var NOISE = [
    'float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);',
    ' return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),',
    '            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }',
    'float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }',
    'float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s*1.143; }',
    'float fbm2(vec3 p){ return (.5*vn(p)+.25*vn(p*2.03+vec3(1.7,9.2,3.1)))*1.333; }'
  ].join('\n');

  var FLOWFN = 'float coreFlow(vec3 d){ return fbm(d*2.1+vec3(uFlow*.17,uFlow*.1,-uFlow*.13)); }';   // one current field, shared by the surface and the inner source
  var LOGO_V = [
    'uniform float uTime, uInstab, uEnergy, uDef, uSee, uFlow; varying vec3 vN, vP, vV;', NOISE,
    // broad, smooth "pressure" displacement: two low-frequency layers plus a slow breath. Normals are rebuilt from the displaced surface.
    'vec3 dsp(vec3 p){ float a1=.07+.15*uInstab+.04*uEnergy, a2=.025+.07*uInstab;',
    ' float d1=vn(p*.9+vec3(uFlow*.11,0.,uFlow*.07)), d2=vn(p*1.7-vec3(0.,uFlow*.16,uFlow*.1));',
    ' return p*(1.+uDef*((d1-.5)*a1*2.+(d2-.5)*a2*2.)+.018*uDef*sin(uTime*1.3)); }',
    'void main(){ vec3 p=position, nrm=normal;',
    ' if(uSee>.5){ vec3 n0=normalize(position); vec3 up=abs(n0.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.); vec3 t1=normalize(cross(up,n0)), t2=cross(n0,t1); float r=length(position), e=.03;',
    '  vec3 P0=dsp(position), P1=dsp(normalize(n0+t1*e)*r), P2=dsp(normalize(n0+t2*e)*r); nrm=normalize(cross(P1-P0,P2-P0)); p=P0; }',
    ' else { float d=fbm(p*1.6+uTime*.3); p*=1.0+(d-.5)*(.05+.2*uInstab); }',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*nrm); vP=position; vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }'
  ].join('\n');
  var LOGO_F = [
    'uniform float uTime, uEnergy, uInstab, uCompress, uClip, uFace, uRim, uSee, uFlow, uRel; varying vec3 vN, vP, vV;', NOISE, FLOWFN,
    'void main(){ if(vP.y>uClip) discard; vec3 N=normalize(vN), V=normalize(vV); float f=max(dot(N,V),0.);',
    ' vec3 q=vP*1.7; float gi=coreFlow(normalize(vP));',
    ' float sw=fbm(q+vec3(0.,uFlow*.22,0.));',
    '#ifdef HQ',
    ' vec3 fl=vec3(fbm(q*.9+vec3(0.,uFlow*.12,3.)),fbm(q*.9+vec3(5.,uFlow*.1,0.)),fbm(q*.9+vec3(2.,7.,uFlow*.09))); vec3 q2=q+(fl-.5)*1.5;',
    '#elif defined(MQ)',
    ' vec3 fl=vec3(fbm(q*.9+vec3(0.,uFlow*.12,3.)),fbm3(q*.9+vec3(5.,uFlow*.1,0.)),fbm3(q*.9+vec3(2.,7.,uFlow*.09))); vec3 q2=q+(fl-.5)*1.5;',
    '#else',
    ' vec3 q2=q+(sw-.5)*1.5;',
    '#endif',
    ' float n=fbm(q2*1.4+sw*1.2+vec3(uFlow*.18,0.,uFlow*.1));',
    ' float chan=pow(1.-abs(2.*fbm(q2*2.7-vec3(0.,uFlow*.3,0.))-1.),9.);',          // soft channels flowing beneath the skin
    ' float vein=pow(1.-abs(2.*fbm(q2*4.+vec3(0.,0.,uFlow*.08))-1.),14.);',         // fine detail, visible up close
    ' float rch=.5+.5*uSee;',
    ' vec3 deep=vec3(.04,.012,.13), amy=vec3(.2,.06,.52), mid=vec3(.31,.1,.78), lav=vec3(.66,.55,.94), wht=vec3(.97,.95,1.);',
    ' float pl=smoothstep(.15,.85,n*.8+gi*.35+.2*uEnergy);',
    ' vec3 c=mix(deep,amy,smoothstep(0.,.45,pl)); c=mix(c,mid,smoothstep(.35,.8,pl)); c=mix(c,lav,pow(pl,3.)*(.25+.5*uEnergy));',
    // the interior answers the surface: where the inner current is strong the skin above it lifts in colour and brightness
    ' c+=mix(mid,lav,gi)*pow(gi,2.2)*(.25+.9*uEnergy+.6*uCompress)*(.5+.5*(1.-f))*uSee;',
    ' float face=pow(f,1.6)*uFace; c+=lav*face*(.3+.62*uEnergy); c+=wht*pow(f,7.)*(.2+.75*uEnergy)*uFace;',
    ' c+=lav*chan*(.18+.9*uEnergy+.9*uInstab)*(.4+.6*gi)*rch;',
    ' c+=lav*vein*(.08+.4*uEnergy+.4*uInstab)*(.5+.5*f)*rch;',
    ' float hs=smoothstep(.7,.96,n*.5+gi*.5+chan*.35+.2*uEnergy+.25*uInstab); c=mix(c,wht,hs*(.18+.5*uEnergy)*rch);',
    ' c+=vec3(.42,.16,.95)*pow(1.-f,3.)*(.3+.6*uEnergy)*uRim+lav*pow(1.-f,5.)*uRim*.35;',
    ' float fine=vn(q2*7.5+vec3(uFlow*.1,0.,0.)); c*=1.-.07*uSee+.14*fine*uSee;',
    ' c+=vec3(.95,.9,1.)*(1.-smoothstep(0.,.1,uClip-vP.y))*step(vP.y,uClip)*.9;',
    // lighting follows the displaced normal: a drifting key light, a tight specular and a grazing sheen that shows the curvature
    ' vec3 Ld=normalize(vec3(sin(uTime*.45)*.8,.55,.7+cos(uTime*.37)*.4)); float dif=max(dot(N,Ld),0.); float spc=pow(max(dot(reflect(-Ld,N),V),0.),26.);',
    ' c*=.78+.4*dif*uFace+.22*(1.-uFace); c+=wht*spc*(.25+.4*uEnergy)*uFace; c+=lav*pow(1.-f,3.5)*(.25+.5*dif)*.3*uSee;',
    ' c*=1.+uCompress*1.1; c=c/(1.+max(c.r,max(c.g,c.b))*.12);',
    // translucent skin: clearer face-on, denser at the limb and as it destabilises, and it thins at the instant of release so the interior shows through
    ' float al=mix(.64,1.,pow(1.-f,.75)); al=clamp(al+.2*chan+.2*uInstab+.1*uCompress,0.,1.); al*=1.-.5*uRel; gl_FragColor=vec4(c,mix(1.,al,uSee)); }'
  ].join('\n');

  /* ── primordial core ──
     Heat ramp shared by the surface and the nucleus so the transition from white-hot centre to deep indigo is one continuous scale. */
  var RAMP = [
    'vec3 ramp(float h){ vec3 c=mix(vec3(.025,.008,.1),vec3(.15,.035,.4),smoothstep(0.,.22,h));',
    ' c=mix(c,vec3(.34,.08,.8),smoothstep(.16,.52,h)); c=mix(c,vec3(.56,.26,.95),smoothstep(.45,.9,h));',
    ' c=mix(c,vec3(.84,.74,1.),smoothstep(.85,1.3,h)); return mix(c,vec3(1.,.975,1.),smoothstep(1.25,1.8,h)); }'
  ].join('\n');

  /* core-specific vertex shader: broad pressure bulges, slow travelling waves and local disturbances, all smooth, with normals rebuilt analytically from the displaced surface */
  var CORE_V = [
    'uniform float uTime, uInstab, uEnergy, uDef, uFlow, uCompress; varying vec3 vN, vP, vV, vVo; varying float vD;', NOISE,
    'vec3 dsp(vec3 p){ float T=uFlow; vec3 n=normalize(p);',
    ' float a1=.08+.1*uInstab+.03*uEnergy, a2=.03+.045*uInstab;',
    ' float d1=vn(p*.9+vec3(T*.11,0.,T*.07)), d2=vn(p*1.7-vec3(0.,T*.16,T*.1));',
    ' float w1=sin(dot(n,vec3(.62,.55,.56))*3.3-T*.7)*(.016+.032*uInstab);',
    ' float w2=sin(dot(n,vec3(-.5,.3,.81))*4.1+T*.55+1.7)*(.01+.024*uInstab);',
    ' float d3=(vn(p*3.2+vec3(T*.21,T*.13,-T*.18))-.5)*(.016+.055*uInstab*uInstab+.02*uCompress);',
    ' float k=(d1-.5)*a1*2.+(d2-.5)*a2*2.+w1+w2+d3+.018*sin(uTime*1.3);',
    ' return p*(1.+uDef*k); }',
    'void main(){ vec3 n0=normalize(position); vec3 up=abs(n0.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.); vec3 t1=normalize(cross(up,n0)), t2=cross(n0,t1); float r=length(position), e=.03;',
    ' vec3 P0=dsp(position), P1=dsp(normalize(n0+t1*e)*r), P2=dsp(normalize(n0+t2*e)*r); vec3 nrm=normalize(cross(P1-P0,P2-P0));',
    ' vD=length(P0)/r-1.; vec4 mv=modelViewMatrix*vec4(P0,1.); vN=normalize(normalMatrix*nrm); vP=position; vV=normalize(-mv.xyz); vVo=vV*mat3(modelViewMatrix); gl_Position=projectionMatrix*mv; }'
  ].join('\n');

  /* core surface: layered, counter-flowing domain-warped plasma. Large slow masses are twisted and sheared by a faster convective layer; a dark crust lets
     heat through where it thins, a deeper layer shifts with the view for parallax depth, and the nucleus behind lifts the colour of the plasma in front of it. */
  var CORE_F = [
    'uniform float uTime, uEnergy, uInstab, uCompress, uDef, uFlow, uRel, uNuc; varying vec3 vN, vP, vV, vVo; varying float vD;', NOISE, RAMP,
    'mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }',
    'void main(){ vec3 N=normalize(vN), V=normalize(vV), Vo=normalize(vVo); float f=max(dot(N,V),0.);',
    ' float T=uFlow, bld=uDef, ins=uInstab; vec3 d=normalize(vP);',
    ' vec3 S=vP*2.; float sb=dot(S,Vo); float win=1.-smoothstep(.15,1.15,sqrt(max(dot(S,S)-sb*sb,0.)));',   // how directly the nucleus lies behind this fragment
    ' float ws=1.+1.2*ins+.4*bld; vec3 q=d*1.35;',
    '#ifdef HQ',
    ' vec3 w1=vec3(fbm3(q+vec3(0.,T*.05,0.)),fbm3(q+vec3(5.2,1.3+T*.04,0.)),fbm3(q+vec3(2.7,0.,8.1-T*.05)))-.5;',
    '#elif defined(MQ)',
    ' vec3 w1=vec3(fbm3(q+vec3(0.,T*.05,0.)),fbm2(q+vec3(5.2,1.3+T*.04,0.)),fbm2(q+vec3(2.7,0.,8.1-T*.05)))-.5;',
    '#else',
    ' vec3 w1=vec3(fbm2(q+vec3(0.,T*.05,0.)),vn(q*1.6+vec3(5.2,T*.05,0.)),vn(q*1.3+vec3(2.7,0.,8.-T*.05)))-.5;',
    '#endif',
    ' vec3 q1=q; q1.xz=rot(w1.y*3.2*ws)*q1.xz; q1.yz=rot(w1.x*2.6*ws)*q1.yz; q1+=w1*1.5*ws;',    // spatially varying twist: currents swirl, split and merge
    ' vec3 qq=q1*2.4;',
    '#ifdef HQ',
    ' vec3 w2=vec3(fbm3(qq+vec3(-T*.16,T*.12,0.)),fbm3(qq+vec3(4.,T*.14,-T*.1)),fbm3(qq+vec3(1.,-T*.1,7.+T*.18)))-.5;',   // faster layer flowing against the large masses
    '#elif defined(MQ)',
    ' vec3 w2=vec3(fbm3(qq+vec3(-T*.16,T*.12,0.)),fbm2(qq+vec3(4.,T*.14,-T*.1)),fbm2(qq+vec3(1.,-T*.1,7.+T*.18)))-.5;',
    '#else',
    ' vec3 w2=vec3(fbm2(qq+vec3(-T*.16,T*.12,0.)),vn(qq*1.4+vec3(4.,T*.14,-T*.1)),vn(qq*1.2+vec3(1.,-T*.1,7.+T*.18)))-.5;',
    '#endif',
    ' vec3 q2=q1+w2*(.5+.45*bld+.55*ins);',
    ' float mass=fbm3(q2*1.1+vec3(0.,0.,T*.03)); float conv=fbm3(q2*3.1+vec3(0.,-T*.28,T*.2));',
    ' float crust=smoothstep(.36,.6,mass+(conv-.5)*.3), hot=1.-crust;',
    ' float rd=1.-abs(2.*fbm3(q2*2.2+vec3(-T*.1,T*.22,3.))-1.); float env=.5+.5*sin(T*.5+vn(q1*.9+4.)*6.2832); env*=env;',   // channels that ignite, travel and fade out
    ' float ch=pow(rd,9.)*env;',
    '#ifdef HQ',
    ' float deep=pow(fbm3((q2-Vo*.6)*1.7+vec3(0.,T*.2,11.)),1.7)*1.7;',
    '#elif defined(MQ)',
    ' float deep=pow(fbm2((q2-Vo*.6)*1.7+vec3(0.,T*.2,11.)),1.7)*1.7;',
    '#else',
    ' float deep=pow(vn((q2-Vo*.6)*2.1+vec3(0.,T*.2,11.)),1.7)*1.7;',
    '#endif',
    ' float hs=.1+.5*hot*(.45+.8*conv)+ch*(.55+1.4*ins+.5*bld);',
    ' hs=mix(hs,max(hs,deep*.8),crust*.6);',                                      // deeper heat shows through the thin crust
    ' hs+=win*win*uNuc*(.6*hot+.15)*(.6+.5*conv);',                                   // the nucleus lights the plasma in front of it, strongest through thin crust
    ' float h=hs*(.45+.65*uNuc)*(.72+.28*f)+uCompress*.15+max(vD,0.)*1.1*(.3+ins)+uRel*1.5+uEnergy*.05;',   // stretched (bulging) skin runs hotter
    ' vec3 c=ramp(h); float fine=vn(q2*7.+vec3(T*.12,0.,0.)); c*=.88+.24*fine; c=c/(1.+max(c.r,max(c.g,c.b))*.08);',
    ' float al=mix(.74,.97,crust)*(.4+.6*bld); al=mix(al,1.,pow(1.-f,2.5)*.55);',
    ' al*=1.-.78*win*clamp(uNuc,0.,1.)*(.55+.45*hot); al*=1.-.5*uRel;',
    // at release the cooler plasma is consumed first and the hottest regions burn out white
    ' float dis=mass*.7+hot*.25+(conv-.5)*.2; float thr=uRel*1.25-.15; if(dis<thr) discard;',
    ' c+=vec3(1.,.95,1.)*(1.-smoothstep(0.,.09,dis-thr))*uRel*1.5;',
    ' gl_FragColor=vec4(c,al); }'
  ].join('\n');

  /* the nucleus: an analytically integrated compact white-hot source plus a short turbulent march through the surrounding plasma body */
  var INNER_V = 'varying vec3 vP, vVo; void main(){ vP=normal; vec4 mv=modelViewMatrix*vec4(position,1.); vVo=normalize(-mv.xyz)*mat3(modelViewMatrix); gl_Position=projectionMatrix*mv; }';
  var INNER_F = [
    'varying vec3 vP, vVo; uniform float uI, uTime, uFlow;', NOISE, RAMP,
    '#ifdef HQ',
    '#define NS 5',
    '#define FBM fbm3',
    '#elif defined(MQ)',
    '#define NS 4',
    '#define FBM fbm3',
    '#else',
    '#define NS 3',
    '#define FBM fbm2',
    '#endif',
    'void main(){ vec3 e=normalize(vP), d=-normalize(vVo); float T=uFlow; float t0=max(-dot(e,d),0.); float b2=max(1.-t0*t0,0.);',
    ' float s=sqrt(1.+150.*b2); float nuc=2.*atan(12.25*t0/s)/(12.25*s)/.2415;',               // exact line integral of a compact 1/(1+K r^2) source: smooth at every view angle
    ' float L=2.*t0, acc=0., ns=0.;',
    ' for(int i=0;i<NS;i++){ vec3 p=e+d*((float(i)+.5)/float(NS)*L); float r2=dot(p,p); vec3 pp=p*2.3;',
    '  vec3 w=vec3(vn(pp*.8+vec3(T*.12,0.,0.)),vn(pp*.8+vec3(7.,T*.1,0.)),vn(pp*.8+vec3(0.,3.,T*.14)))-.5;',
    '  float n=FBM(pp+w*1.7+vec3(0.,-T*.2,T*.1)); n=n*n*3.; ns+=n;',
    '  acc+=exp(-r2*2.4)*(1.-r2*r2*r2)*n; }',
    ' acc*=L/float(NS); float nm=ns/float(NS);',
    ' float x=(2.3*nuc*(.7+.55*nm)+1.05*acc)*uI*.62;',
    ' vec3 c=ramp(x)*smoothstep(0.,.12,x)+vec3(.9,.82,1.)*clamp(x-1.4,0.,2.)*.5; gl_FragColor=vec4(c,1.); }'
  ].join('\n');
  /* a smooth glass shell with thin concentric bands that catch light at the limb (no geometry on it, so the silhouette stays clean) */
  var SHELL_F = [
    'varying vec3 vN, vV, vP; uniform float uA, uPow, uTime, uBand;', NOISE,
    'void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float rim=pow(1.-f,uPow); float n=vn(vP*2.6+uTime*.25);',
    ' float d=abs(fract(vP.y*4.6+vP.x*1.2+uTime*.015)-.5); float band=1.-smoothstep(0.,.02,.5-d); float d2=abs(fract(vP.z*3.2-vP.y*1.6-uTime*.012)-.5); band=max(band,(1.-smoothstep(0.,.016,.5-d2))*.7);',
    ' vec3 c=mix(vec3(.42,.18,.95),vec3(.9,.86,1.),pow(1.-f,3.))*(rim*(.55+.6*n)+band*pow(1.-f,.7)*.5*uBand); gl_FragColor=vec4(c*uA,1.); }'
  ].join('\n');

  var HALO_V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var HALO_F = [
    'varying vec2 vUv; uniform float uI, uTime, uSoft; uniform vec3 uCol;', NOISE,
    'void main(){ vec2 p=vUv*2.-1.; float r=length(p); float g=exp(-r*r*5.5)*.85+exp(-r*2.4)*.4;',
    ' float n=vn(vec3(p*(2.+uSoft*2.),uTime*.15)); g*=.8+.35*n; g*=smoothstep(1.,.5,r);',
    ' vec3 c=uCol*g*uI; float lum=max(c.r,max(c.g,c.b)); c=c/(1.+lum*.55)+vec3(.9,.86,1.)*smoothstep(.9,2.6,lum)*.45; gl_FragColor=vec4(c,1.); }'
  ].join('\n');

  var DUST_V = [
    'attribute vec4 aSeed; uniform float uTime,uAttract,uInstab,uAge,uPR,uVis,uSpin; varying float vA; varying vec3 vC;',
    'void main(){ vec3 p=position; float L=length(p);',
    ' float a=(uTime*(.05+aSeed.x*.11)*(1.+2.4*uInstab)+uSpin*(.5+aSeed.x*.7))/(.6+L*.22); float c=cos(a), s=sin(a); p.xz=mat2(c,-s,s,c)*p.xz;',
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
    'attribute vec3 aDir; attribute vec4 aSeed; attribute float aReach; uniform float uAge,uPR; varying float vA; varying vec3 vC;', NOISE,
    // Two populations. The prompt ejecta take the full impulse at once and are then limited by drag (a hard start, a long coast). A second population is the plasma shell that
    // ruptures a beat later and is thrown from the inside of the first, so the blast has depth and a continuing, dissipating expansion rather than one scaled sphere.
    // Reach is modulated by a low-frequency lobe field: a real release is never a perfect sphere.
    'void main(){ float h=fract(aSeed.x*7.31+aSeed.w*3.77); float lag=h>.62?.05+.22*fract(h*13.7):0.; float a0=max(uAge,0.); float a=max(a0-lag,0.);',
    ' float lobe=.8+.42*vn(aDir*1.9+vec3(3.,1.,7.)); float R=aReach*lobe; float k1=3.2+aSeed.x*2.6+(lag>0.?-.9:0.);',
    ' float d=R*(.7*(1.-exp(-a*k1))+.3*(1.-exp(-a*.55)))+.9+R*.05*a;',
    ' vec3 p=aDir*d; float w=a*(aSeed.w-.5)*.9*(1.-exp(-a)); float c=cos(w), s=sin(w); p.xz=mat2(c,-s,s,c)*p.xz;',
    ' float tb=(1.-exp(-a*1.6))*d*.07; p+=(vec3(vn(aDir*3.1+vec3(a*.5,0.,2.)),vn(aDir*3.1+vec3(5.,a*.45,1.)),vn(aDir*3.1+vec3(9.,3.,a*.4)))-.5)*tb*2.;',
    ' vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;',
    ' float life=smoothstep(0.,.05,a)*exp(-a0*(.2+aSeed.z*.45));',
    ' gl_PointSize=min((.8+aSeed.y*3.1)*uPR*(26./-mv.z)*(1.+exp(-a*3.)*1.6),58.);',
    ' vA=life*smoothstep(.4,2.,-mv.z);',
    ' vC=aSeed.w>.86?vec3(1.,.97,1.):(aSeed.w>.5?vec3(.66,.5,1.):(aSeed.w>.18?vec3(.42,.18,.95):vec3(.82,.83,.9)));',
    ' vC=mix(vec3(1.,.96,1.),vC,smoothstep(0.,.55,a)); }'
  ].join('\n');

  /* S assembly particles: an accelerating inward spiral from the debris cloud onto the logo's surface; the impact flares and is absorbed */
  var ASM_V = [
    'attribute vec3 aStart; attribute vec3 aInfo; uniform float uT,uPR; varying float vA; varying vec3 vC;',
    'void main(){ float p=clamp((uT-(aInfo.x-aInfo.y))/aInfo.y,0.,1.); float e=p*p*(3.-2.*p); e=mix(e,p*p*p,.55);',
    ' vec3 q=mix(aStart,position,e); float ang=(1.-e)*(1.-e)*(2.4+aInfo.z*2.2)*(aInfo.z>.5?1.:-1.); float c=cos(ang), s=sin(ang); q.xy=mat2(c,-s,s,c)*q.xy;',
    ' float ta=max(uT-aInfo.x,0.); float flare=exp(-ta*9.)*step(.999,p);',
    ' vec4 mv=modelViewMatrix*vec4(q,1.); gl_Position=projectionMatrix*mv;',
    ' gl_PointSize=min((1.3+aInfo.z*2.2)*uPR*(30./-mv.z)*(1.+flare*2.6),46.);',
    ' vA=smoothstep(0.,.08,p)*(1.-smoothstep(.12,.75,ta))*(.55+.9*flare)*(1.-.35*(1.-e));',
    ' vC=mix(mix(vec3(.45,.2,.97),vec3(.7,.58,1.),aInfo.z),vec3(1.,.96,1.),clamp(flare*1.3+e*e*.35,0.,1.)); }'
  ].join('\n');

  var STREAK_V = [
    'attribute vec3 aDir; attribute vec3 aSeed; attribute float aEnd; attribute float aReach; uniform float uAge; varying float vA;',
    'void main(){ float a=max(uAge,0.); float head=1.+aReach*(.6+aSeed.x*.5)*(1.-exp(-a*2.)); float tail=max(1.,head-(1.5+aSeed.y*7.)*(1.+a*.3));',
    ' vec3 p=aDir*mix(tail,head,aEnd); vA=aEnd*smoothstep(0.,.04,a)*exp(-a*(.5+aSeed.z)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }'
  ].join('\n');
  var STREAK_F = 'varying float vA; void main(){ gl_FragColor=vec4(vec3(.8,.7,1.)*vA,1.); }';

  var SHOCK_V = 'varying vec3 vN, vV, vP; void main(){ vN=normalize(normalMatrix*normal); vP=normal; vV=normalize(-(modelViewMatrix*vec4(position,1.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var SHOCK_F = [
    'varying vec3 vN, vV, vP; uniform float uA, uPow, uTime, uTurb, uWhite;', NOISE,
    'void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=vn(vP*3.+uTime*.6); float n2=vn(vP*7.-uTime*.9);',
    ' float rim=pow(clamp(1.-f+(n+n2*.6-.8)*uTurb,0.,1.),uPow); float edge=pow(clamp(1.-f+(n-.5)*uTurb,0.,1.),uPow*2.6);',
    ' vec3 c=mix(mix(vec3(.42,.18,.95),vec3(.66,.5,1.),n2),vec3(.97,.94,1.),clamp(edge+uWhite,0.,1.))*rim*(.6+.8*n);',
    ' gl_FragColor=vec4(c*uA,1.); }'
  ].join('\n');

  /* six streams: every particle follows its stream's cubic path; each stream draws a different kind of fragment */
  var STREAM_V = [
    'attribute vec4 aSeed; attribute float aStream; uniform vec3 uCtrl[24]; uniform float uProg[6]; uniform float uSettle[6]; uniform vec3 uCard[6]; uniform float uPR;',
    'varying float vA; varying vec3 vC; varying float vK; varying float vRot; varying float vHead;',
    'vec3 bez(vec3 a,vec3 b,vec3 c,vec3 d,float t){ float u=1.-t; return u*u*u*a+3.*u*u*t*b+3.*u*t*t*c+t*t*t*d; }',
    'void main(){ int s=int(aStream+.5); float h=uProg[s]; float se=uSettle[s];',
    ' float t=clamp(h-aSeed.x*.34,0.,1.); vec3 p=bez(uCtrl[s*4],uCtrl[s*4+1],uCtrl[s*4+2],uCtrl[s*4+3],t);',
    // each stream is a braid: three strands wound around the path, a single coherent flow with its own twist, wide in the middle and drawn tight at both ends
    ' float body=sin(3.14159*t); vec3 pa=bez(uCtrl[s*4],uCtrl[s*4+1],uCtrl[s*4+2],uCtrl[s*4+3],clamp(t-.02,0.,1.)), pb=bez(uCtrl[s*4],uCtrl[s*4+1],uCtrl[s*4+2],uCtrl[s*4+3],clamp(t+.02,0.,1.));',
    ' vec3 Tn=normalize(pb-pa+vec3(1e-4)); vec3 Nn=normalize(cross(Tn,vec3(0.,1.,.3))); vec3 Bn=cross(Tn,Nn);',
    ' float sd=floor(aSeed.y*3.), jt=fract(aSeed.y*3.); float ang=sd*2.094+t*(6.+1.5*float(s))*(mod(float(s),2.)<.5?1.:-1.)+h*1.5;',
    ' float rr=(.14+.12*jt)*(.18+.82*body)*(1.-se*.4); p+=(Nn*cos(ang)+Bn*sin(ang))*rr+(Nn*(aSeed.z-.5)+Bn*(aSeed.w-.5))*.07*body;',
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

  /* energy filaments: a Bezier thread from the explosion to each artwork, drawn by the same controls as the stream particles */
  var FIL_V = [
    'attribute float aU; attribute float aStream; attribute float aK; uniform vec3 uCtrl[24]; uniform float uProg[6]; uniform float uSettle[6]; uniform float uTime; uniform float uOp; varying float vA; varying float vL;',
    'vec3 bez(vec3 a,vec3 b,vec3 c,vec3 d,float t){ float u=1.-t; return u*u*u*a+3.*u*u*t*b+3.*u*t*t*c+t*t*t*d; }',
    'void main(){ int s=int(aStream+.5); float h=uProg[s]; float se=uSettle[s]; float t=aU*min(h,1.);',
    ' vec3 p=bez(uCtrl[s*4],uCtrl[s*4+1],uCtrl[s*4+2],uCtrl[s*4+3],t); float body=sin(3.14159*t);',
    ' p+=vec3(sin(aU*9.+aK*3.+uTime*.6),cos(aU*7.+aK*5.-uTime*.5),sin(aU*5.+aK*2.+uTime*.4)*.6)*.075*body*(.4+aK)*(1.-se*.55);',
    ' gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);',
    ' float lead=exp(-(1.-aU)*6.5); float pulse=exp(-pow((aU-fract(uTime*.16+aK*.37+float(s)*.19))*7.,2.));',
    ' vL=lead; vA=step(.001,h)*smoothstep(0.,.05,aU)*uOp*(((.2+lead*1.7)*(1.-se))+se*(.07+pulse*.5)); }'
  ].join('\n');
  var FIL_F = 'varying float vA; varying float vL; void main(){ vec3 c=mix(vec3(.5,.32,.96),vec3(.97,.94,1.),clamp(vL*1.4,0.,1.)); gl_FragColor=vec4(c*vA,1.); }';

  var TRACE_V = 'attribute float aU; varying float vU; void main(){ vU=aU; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  var TRACE_F = 'varying float vU; uniform float uDraw, uOp; void main(){ float vis=step(vU,uDraw); float head=exp(-(uDraw-vU)*14.); vec3 c=mix(vec3(.55,.4,.95),vec3(.97,.95,1.),head); gl_FragColor=vec4(c*vis*(.45+head*1.4)*uOp,1.); }';

  /* ───────────────────────── the scene ───────────────────────── */
  function createGenesis(THREE, host, opt) {
    /* `small` now means "low-poly device" (a phone or a weak GPU), never merely a narrow window; `tier` picks the shader variant (2 rich, 1 balanced, 0 light). */
    var Q = opt.quality, small = opt.small, tier = opt.tier, PR = opt.pr, prU = { value: PR };
    var DEFS = tier >= 2 ? { HQ: 1 } : (tier === 1 ? { MQ: 1 } : {});
    var renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true, powerPreference: 'high-performance', stencil: false });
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
    var coreU = { uTime: { value: 0 }, uEnergy: { value: 0 }, uInstab: { value: 0 }, uCompress: { value: 0 }, uClip: { value: 99 }, uFace: { value: 1 }, uRim: { value: 1 }, uDef: { value: 0 }, uFlow: { value: 0 }, uRel: { value: 0 }, uNuc: { value: 0 } };
    var coreMat = new THREE.ShaderMaterial({ uniforms: coreU, vertexShader: CORE_V, fragmentShader: CORE_F }); coreMat.transparent = true; coreMat.depthWrite = false;   // the nucleus behind is composited through the skin; rings still occlude both
    coreMat.defines = DEFS;   // rich: three-axis current warp everywhere; balanced: one full axis plus two cheaper; light: a single warp
    var coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, small ? 6 : 12), coreMat);   // dense enough that the displaced silhouette is smooth, with analytic normals
    coreMesh.renderOrder = 2; core.add(coreMesh);
    // the deep inner source (additive), seen through the translucent skin
    var innerU = { uI: { value: 0 }, uTime: coreU.uTime, uFlow: coreU.uFlow };
    var inner = new THREE.Mesh(new THREE.SphereGeometry(0.5, small ? 24 : 40, small ? 16 : 28), additive(new THREE.ShaderMaterial({ uniforms: innerU, vertexShader: INNER_V, fragmentShader: INNER_F, defines: DEFS })));
    inner.renderOrder = 1; inner.frustumCulled = false; core.add(inner);
    // a faint plasma shell hugging the surface (fresnel glow, no wireframe)
    var shellU = { uA: { value: 0 }, uPow: { value: 2.6 }, uTime: coreU.uTime, uBand: { value: 0.5 } };
    var shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, small ? 32 : 56, small ? 20 : 36), additive(new THREE.ShaderMaterial({ uniforms: shellU, vertexShader: SHOCK_V, fragmentShader: SHELL_F, side: THREE.FrontSide })));
    shell.renderOrder = 3; shell.frustumCulled = false; core.add(shell);
    // a thin outer membrane, smoother and fainter than the shell
    var memU = { uA: { value: 0 }, uPow: { value: 4.2 }, uTime: coreU.uTime, uBand: { value: 0 } };
    var membrane = new THREE.Mesh(new THREE.SphereGeometry(0.9, small ? 28 : 48, small ? 18 : 32), additive(new THREE.ShaderMaterial({ uniforms: memU, vertexShader: SHOCK_V, fragmentShader: SHELL_F, side: THREE.FrontSide })));
    membrane.renderOrder = 3; membrane.frustumCulled = false; core.add(membrane);
    // two faint elliptical field paths that precess around the core
    var fieldMat = additive(new THREE.LineBasicMaterial({ color: new THREE.Color(0, 0, 0) }));
    var fieldPts = new THREE.EllipseCurve(0, 0, 1.0, 0.82, 0, Math.PI * 2, false, 0).getPoints(small ? 72 : 120).map(function (p) { return new THREE.Vector3(p.x, p.y, 0); });
    var fieldGeo = new THREE.BufferGeometry().setFromPoints(fieldPts);
    var fields = [0, 1].map(function () { var l = new THREE.LineLoop(fieldGeo, fieldMat); l.renderOrder = 3; l.frustumCulled = false; core.add(l); return l; });
    // the burst cage: a faceted wireframe that exists only for the instant of the bang (never visible while the core builds)
    var cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.93, 1));
    var cageMat = additive(new THREE.LineBasicMaterial({ color: new THREE.Color(0.33, 0.2, 0.7) }));
    var cage = new THREE.LineSegments(cageGeo, cageMat); cage.visible = false; rig.add(cage);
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
    var dustU = { uSpin: { value: 0 }, uTime: coreU.uTime, uAttract: { value: 0 }, uInstab: coreU.uInstab, uAge: { value: -1 }, uPR: prU, uVis: { value: 0 } };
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
    var Y_AXIS = new THREE.Vector3(0, 1, 0);
    var dummy = new THREE.Object3D();
    /* each ring: orientation pivot -> roll group (tumbles about an in-plane axis) -> spin group (turns about its own normal) */
    var SPEC = [
      { R: 2.3, w: 0.1, th: 0.05, bev: 0.025, n: [0.1, 0.93, 0.35], tint: 0xb4b6c4, rough: 0.34, spin: 1.35, rAxis: [1, 0, 0.3], rW: 0.43, rPh: 0.4, pAxis: [0.2, 1, 0.1], pW: 0.085 },
      { R: 3.15, w: 0.14, th: 0.068, bev: 0.034, n: [0.6, 0.55, 0.58], tint: 0x9b9dac, rough: 0.4, spin: -0.85, rAxis: [0.25, 0, 1], rW: -0.72, rPh: 2.1, pAxis: [1, 0.2, 0.3], pW: -0.068 },
      { R: 4.1, w: 0.2, th: 0.1, bev: 0.05, n: [0.95, 0.05, 0.3], tint: 0x858797, rough: 0.46, spin: 0.6, rAxis: [1, 0, -0.55], rW: 0.46, rPh: 4.0, pAxis: [0.1, 1, 0.6], pW: 0.048 }
    ];
    /* asymmetric machined details: [angle, tangential length, height, depth] on the rim, so a turn is always readable */
    var DET = [
      { notch: [[0.2, 0.1, 0.05], [0.75, 0.16, 0.05], [1.3, 0.07, 0.05], [1.62, 0.12, 0.05], [2.35, 0.09, 0.05], [2.6, 0.15, 0.05], [3.5, 0.08, 0.05], [3.95, 0.13, 0.05], [4.7, 0.1, 0.05], [5.25, 0.07, 0.05], [5.8, 0.14, 0.05]],
        mark: [[0.5, 0.15, 0.03], [3.2, 0.12, 0.03]], plate: [[2.0, 0.62, 0.14]], face: [[0.2, 0.22, 0], [1.1, 0.12, 1], [2.9, 0.3, 2], [4.2, 0.14, 1], [5.4, 0.2, 0]] },
      { plate: [[0.0, 0.44, 0.2], [0.3, 0.3, 0.2], [0.6, 0.38, 0.2], [1.0, 0.24, 0.2], [1.25, 0.4, 0.2], [1.8, 0.46, 0.2], [2.15, 0.28, 0.2], [2.5, 0.36, 0.2], [3.1, 0.42, 0.2], [3.45, 0.26, 0.2], [3.8, 0.4, 0.2], [4.35, 0.3, 0.2], [4.7, 0.44, 0.2], [5.1, 0.28, 0.2], [5.55, 0.38, 0.2], [5.9, 0.3, 0.2]],
        long: [[1.5, 0.95, 0.12], [4.0, 0.8, 0.1]], mark: [[0.15, 0.06, 0.03], [0.85, 0.05, 0.03], [1.65, 0.09, 0.03], [2.3, 0.05, 0.03], [3.3, 0.07, 0.03], [3.95, 0.05, 0.03], [4.5, 0.08, 0.03], [5.3, 0.05, 0.03], [5.75, 0.07, 0.03]],
        face: [[0.4, 0.3, 1], [1.5, 0.7, 2], [2.7, 0.2, 0], [4.0, 0.6, 2], [5.0, 0.24, 1]] },
      { clamp: [[0.4, 0.62, 0.34], [1.85, 0.46, 0.3], [3.55, 0.7, 0.36], [5.0, 0.4, 0.28]],
        plate: [[0.95, 0.5, 0.16], [1.2, 0.3, 0.16], [2.6, 0.58, 0.18], [3.0, 0.26, 0.16], [4.3, 0.4, 0.16], [4.55, 0.3, 0.16], [5.6, 0.52, 0.18], [6.0, 0.24, 0.14]],
        mark: [[0.7, 0.07, 0.03], [1.45, 0.06, 0.03], [2.25, 0.08, 0.03], [3.85, 0.06, 0.03], [4.8, 0.07, 0.03], [5.35, 0.06, 0.03]],
        groove: [[0.1, 0.9, 0.03], [3.2, 1.2, 0.03]], strip: [[2.1, 1.1, 0.07]], face: [[0.2, 0.5, 1], [1.2, 0.3, 0], [2.3, 0.8, 2], [3.7, 0.4, 1], [4.6, 0.9, 2], [5.6, 0.3, 0]] }
    ];
    delete DET[0].plate; delete DET[1].plate; delete DET[1].long; delete DET[2].plate; delete DET[2].clamp;   // replaced by the new mechanical builds
    /* Draw-call consolidation: every detail list is staged, and lists that share a parent group, a geometry and a material
       (and whether they carry per-instance colour) are flushed as ONE InstancedMesh. Same pieces, same transforms, fewer draws. */
    var staged = {};
    function stageAdd(parent, geo, mat, mx, col) {
      var key = parent.id + '|' + geo.id + '|' + mat.id + '|' + (col ? 1 : 0), g = staged[key] || (staged[key] = { parent: parent, geo: geo, mat: mat, m: [], c: [] });
      g.m.push(mx.clone()); if (col) g.c.push(col);
    }
    function flushStaged() {
      Object.keys(staged).forEach(function (k) {
        var g = staged[k], m = new THREE.InstancedMesh(g.geo, g.mat, g.m.length);
        for (var i = 0; i < g.m.length; i++) { m.setMatrixAt(i, g.m[i]); if (g.c.length) m.setColorAt(i, g.c[i]); }
        g.parent.add(m);
      });
      staged = {};
    }
    function inst(parent, geo, mat, list, f) {
      list.forEach(function (it) { f(dummy, it); dummy.updateMatrix(); stageAdd(parent, geo, mat, dummy.matrix, null); });
    }
    var box = new THREE.BoxGeometry(1, 1, 1);
    var rings = SPEC.map(function (sp, i) {
      var mat = new THREE.MeshStandardMaterial({ color: sp.tint, metalness: 1, roughness: sp.rough, bumpMap: brushed, bumpScale: 0.5, roughnessMap: brushed, envMapIntensity: 1.15, transparent: true });
      var pivot = new THREE.Group(), roll = new THREE.Group(), spinG = new THREE.Group(); pivot.add(roll); roll.add(spinG); rig.add(pivot);
      spinG.add(new THREE.Mesh(lathe(sp.R, sp.w, sp.th, sp.bev), mat));
      var edgeMat = new THREE.MeshBasicMaterial({ color: 0xa98bef, transparent: true, toneMapped: false });
      var edgeGeo = new THREE.TorusGeometry(sp.R + sp.th * 0.2, 0.006 + i * 0.002, 6, segs);   // one geometry for both illuminated edges
      [-1, 1].forEach(function (sd) { // thin illuminated violet edges
        var tor = new THREE.Mesh(edgeGeo, edgeMat);
        tor.rotation.x = Math.PI / 2; tor.position.y = sd * (sp.w + 0.004); spinG.add(tor);
      });
      var detailMat = new THREE.MeshStandardMaterial({ color: sp.tint, metalness: 1, roughness: sp.rough + 0.12, envMapIntensity: 1.1, transparent: true });
      var marks = new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, toneMapped: false });
      var dark = new THREE.MeshBasicMaterial({ color: 0x07060c, transparent: true });
      var bright = new THREE.MeshBasicMaterial({ color: 0xe6e7f2, transparent: true, toneMapped: false });
      var D = DET[i], rim = sp.R + sp.th;
      var onRim = function (off, sy, sz) { return function (d, it) { var a = it[0]; d.position.set(Math.cos(a) * (rim + off), 0, Math.sin(a) * (rim + off)); d.rotation.set(0, -a + Math.PI / 2, 0); d.scale.set(it[1], sy || it[2], sz || 0.03); }; };
      if (D.notch) inst(spinG, box, detailMat, D.notch, onRim(0.012, 0.05, 0.03));
      if (D.plate) inst(spinG, box, detailMat, D.plate, function (d, it) { onRim(0.018, 0, 0.045)(d, it); d.scale.set(it[1], it[2], 0.045); });
      if (D.long) inst(spinG, box, detailMat, D.long, function (d, it) { onRim(0.03, 0, 0.06)(d, it); d.scale.set(it[1], sp.w * 1.7, 0.06); });
      if (D.clamp) inst(spinG, box, detailMat, D.clamp, function (d, it) { onRim(0.05, 0, 0.12)(d, it); d.scale.set(it[1], it[2], 0.12); });
      if (D.mark) inst(spinG, box, marks, D.mark, function (d, it) { onRim(i === 2 ? 0.14 : 0.048, 0, 0.02)(d, it); d.scale.set(it[1], it[2] * (i === 2 ? 1.1 : 0.9), 0.02); });
      if (D.groove) inst(spinG, box, dark, D.groove, function (d, it) { onRim(0.003, 0, 0.01)(d, it); d.position.y = (it[0] > 1 ? 1 : -1) * sp.w * 0.45; d.scale.set(it[1], it[2], 0.012); });
      if (D.strip) inst(spinG, box, bright, D.strip, function (d, it) { onRim(0.004, 0, 0.008)(d, it); d.position.y = sp.w * 0.2; d.scale.set(it[1], it[2], 0.01); });
      // marks laid on both faces: violet, bright, dark, so the turn reads from any angle
      var faceMats = [marks, bright, dark];
      var fl = [[], [], []];
      (D.face || []).forEach(function (f) { fl[f[2]].push([f[0], f[1]]); });
      fl.forEach(function (list, k) {
        if (!list.length) return;
        [-1, 1].forEach(function (sd) {
          inst(spinG, box, faceMats[k], list, function (d, it) {
            var a = it[0], rr = sp.R + (k === 0 ? 0 : (k === 1 ? -0.3 : 0.3)) * sp.th;
            d.position.set(Math.cos(a) * rr, sd * (sp.w + 0.003), Math.sin(a) * rr); d.rotation.set(0, -a + Math.PI / 2, 0);
            d.scale.set(it[1] * (i + 1) * 0.5 + 0.08, 0.006, sp.th * (k === 0 ? 0.9 : 0.55));
          });
        });
      });
      /* ── mechanical architecture: each ring gets its own build, with sub-assemblies on their own pivots ──
         railG / railG2 are inner tracks that turn against the ring, segG carries armour that creeps the other way, indG carries lit indicators. */
      var subs = [], TAU = Math.PI * 2;
      var sub = function (rate, ph) { var g = new THREE.Group(); spinG.add(g); subs.push({ g: g, rate: rate, ph: ph || 0 }); return g; };
      var ti = new THREE.MeshStandardMaterial({ color: 0xc9cbd8, metalness: 1, roughness: 0.28, bumpMap: brushed, bumpScale: 0.35, envMapIntensity: 1.25, transparent: true });
      var gr = new THREE.MeshStandardMaterial({ color: 0x3f404b, metalness: 0.92, roughness: 0.5, envMapIntensity: 1.0, transparent: true });
      var an = new THREE.MeshStandardMaterial({ color: 0x1d1729, metalness: 0.85, roughness: 0.36, envMapIntensity: 1.1, transparent: true });
      var multi = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.34, envMapIntensity: 1.2, transparent: true });   // per-instance finishes
      var ind = new THREE.MeshBasicMaterial({ color: 0x9a6bff, transparent: true, toneMapped: false });
      var tick = new THREE.MeshBasicMaterial({ color: 0x9a9cb0, transparent: true });
      var cA = new THREE.Color(0xc4c6d3), cB = new THREE.Color(0x4a4b57), cC = new THREE.Color(0x2a2434), cD = new THREE.Color(0x8d8fa0);
      // batch(): [angle, radius, y, tangential, height, radial] boxes laid on the ring, one InstancedMesh, optional per-instance colour
      var batch = function (parent, geo, mat, list, colFn) {
        list.forEach(function (b, k) {
          dummy.position.set(Math.cos(b[0]) * b[1], b[2], Math.sin(b[0]) * b[1]); dummy.rotation.set(0, -b[0] + Math.PI / 2, 0); dummy.scale.set(b[3], b[4], b[5]); dummy.updateMatrix();
          stageAdd(parent, geo, mat, dummy.matrix, colFn ? colFn(k) : null);
        });
      };
      var ring3 = function (parent, mat, R0, hw, th0, bev0, y0) { var m = new THREE.Mesh(lathe(R0, hw, th0, bev0), mat); m.position.y = y0 || 0; parent.add(m); return m; };
      var groove = function (r0, y0) { var m = new THREE.Mesh(new THREE.TorusGeometry(r0, 0.007, 4, segs), an); m.rotation.x = Math.PI / 2; m.position.y = y0; spinG.add(m); };
      var rim0 = sp.R + sp.th, k0, list;
      if (i === 0) {   // 01 — inner precision gyroscope: calibrated face, twin counter-turning inner rails, cutouts, travelling indicators
        list = []; for (k0 = 0; k0 < 120; k0++) [1, -1].forEach(function (sd) { var big = k0 % 5 === 0; list.push([k0 / 120 * TAU, sp.R - (big ? 0.012 : 0.02), sd * (sp.w + 0.002), 0.005, 0.004, big ? 0.05 : 0.028]); });
        batch(spinG, box, tick, list);
        list = []; for (k0 = 0; k0 < 10; k0++) list.push([0.2 + k0 * 0.63, sp.R + 0.015, sp.w + 0.001, 0.09, 0.006, 0.026]);
        batch(spinG, box, an, list);
        var r1 = sub(-1.7, 0.4); ring3(r1, ti, sp.R - 0.15, 0.05, 0.02, 0.008);
        batch(r1, box, gr, [0, 1.571, 3.142, 4.712].map(function (a) { return [a, sp.R - 0.09, 0, 0.02, 0.03, 0.08]; }));
        var r2 = sub(2.3, 1.7); ring3(r2, gr, sp.R - 0.25, 0.03, 0.012, 0.006);
        var g1 = sub(2.9, 0); batch(g1, box, ind, [0, 2.1, 4.2].map(function (a) { return [a, sp.R - 0.15, 0.056, 0.06, 0.016, 0.02]; }));
      } else if (i === 1) {   // 02 — articulated ring: segmented armour with gaps, bolted faces, bridged inner rails, recessed channels
        var seg1 = sub(-0.16, 0);
        list = []; for (k0 = 0; k0 < 24; k0++) if (k0 % 8 !== 5) list.push([(k0 + 0.5) / 24 * TAU, rim0 + 0.03, 0, TAU * rim0 / 24 * 0.8, sp.w * 2.08, 0.05]);
        batch(seg1, box, multi, list, function (k) { return k % 3 === 0 ? cB : (k % 3 === 1 ? cA : cD); });
        batch(seg1, box, ind, [5, 13, 21].map(function (k) { return [(k + 0.5) / 24 * TAU, rim0 + 0.012, 0, 0.1, sp.w * 1.1, 0.012]; }));
        list = []; for (k0 = 0; k0 < 32; k0++) [1, -1].forEach(function (sd) { list.push([k0 / 32 * TAU + 0.05, sp.R, sd * (sp.w + 0.003), 0.024, 0.008, 0.024]); });
        batch(spinG, new THREE.CylinderGeometry(0.5, 0.5, 1, 6), gr, list);
        groove(sp.R - 0.03, sp.w + 0.001); groove(sp.R - 0.03, -sp.w - 0.001);
        var r3 = sub(-0.95, 1.2); ring3(r3, ti, sp.R - 0.34, 0.07, 0.025, 0.01);
        batch(r3, box, gr, [0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { return [k / 8 * TAU, sp.R - 0.195, 0, 0.035, 0.05, 0.24]; }));
        var r4 = sub(1.4, 0.3); ring3(r4, an, sp.R - 0.5, 0.04, 0.015, 0.007);
        var g2 = sub(1.9, 0.6); batch(g2, box, ind, [0, 3.14].map(function (a) { return [a, sp.R - 0.34, 0.073, 0.08, 0.016, 0.022]; }));
      } else {   // 03 — outer structural ring: flanged frame, radial ribs, angular outer panels, clamps, inner track with energy arcs
        [1, -1].forEach(function (sd) { ring3(spinG, ti, sp.R, 0.014, sp.th + 0.06, 0.007, sd * (sp.w + 0.012)); groove(sp.R - 0.045, sd * (sp.w + 0.027)); });
        ring3(spinG, gr, rim0 + 0.03, sp.w * 0.55, 0.03, 0.012);
        list = []; for (k0 = 0; k0 < 16; k0++) [1, -1].forEach(function (sd) { list.push([k0 / 16 * TAU, sp.R, sd * (sp.w + 0.04), 0.06, 0.03, sp.th * 2 + 0.14]); });
        batch(spinG, box, multi, list, function (k) { return k % 4 < 2 ? cA : cB; });
        var chip = jitterGeo(new THREE.BoxGeometry(1, 1, 1), 0.12, 61);
        list = []; for (k0 = 0; k0 < 14; k0++) if (k0 % 3 !== 0) list.push([k0 / 14 * TAU + 0.1, rim0 + 0.07, 0, 0.55, sp.w * 1.8, 0.1]);
        batch(spinG, chip, multi, list, function (k) { return k % 2 ? cB : cD; });
        list = []; for (k0 = 0; k0 < 14; k0++) if (k0 % 3 === 0) list.push([k0 / 14 * TAU + 0.1, rim0 + 0.1, 0, 0.66, sp.w * 2.3, 0.16]);
        batch(spinG, chip, multi, list, function () { return cC; });
        list = []; for (k0 = 0; k0 < 24; k0++) [1, -1].forEach(function (sd) { list.push([k0 / 24 * TAU + 0.08, sp.R + 0.075, sd * (sp.w + 0.03), 0.026, 0.01, 0.026]); });
        batch(spinG, new THREE.CylinderGeometry(0.5, 0.5, 1, 6), gr, list);
        var r5 = sub(-0.58, 0.9); ring3(r5, ti, sp.R - 0.32, 0.09, 0.03, 0.012);
        batch(r5, box, gr, [0, 1, 2, 3, 4, 5].map(function (k) { return [k / 6 * TAU, sp.R - 0.195, 0, 0.05, 0.07, 0.19]; }));
        var g3 = sub(0.95, 0), g4 = sub(0.95, Math.PI);
        [g3, g4].forEach(function (g) { var arc = new THREE.Mesh(new THREE.TorusGeometry(sp.R - 0.32, 0.016, 6, 40, 1.0), ind); arc.rotation.x = Math.PI / 2; arc.position.y = 0.093; g.add(arc); });
      }
      flushStaged();
      var base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(sp.n).normalize());
      pivot.quaternion.copy(base);
      return { sp: sp, base: base, pAxis: new THREE.Vector3().fromArray(sp.pAxis).normalize(), pivot: pivot, roll: roll, spinG: spinG, mats: [mat, detailMat, dark, bright, ti, gr, an, multi, tick], ind: ind, subs: subs, edge: edgeMat, marks: marks, rAxis: new THREE.Vector3().fromArray(sp.rAxis).normalize() };
    });
    var FINAL_RING = 0.85;
    /* ONE speed profile drives every rotation. Speed rises from 1x at ACC0 to Mx at PEAK (u^1.8: gentle first, then steeper), is held at Mx until the bang,
       and after the bang decays exponentially (TAU) to the calm 0.62x of the finished composition. It is the integral, so angle and speed are continuous everywhere. */
    var V_END = 0.62, TAU = 1.1;
    function prof(t, M) {
      var P = PEAK - ACC0, k = M - 1;
      if (t < ACC0) return t;
      if (t < PEAK) return t + k * P * Math.pow((t - ACC0) / P, 2.8) / 2.8;
      var aP = PEAK + k * P / 2.8;
      if (t < BANG) return aP + M * (t - PEAK);
      var a = t - BANG;
      return aP + M * (BANG - PEAK) + V_END * a + (M - V_END) * TAU * (1 - Math.exp(-a / TAU));
    }
    function warp(t) { return prof(t, 5); }   // the core's own tumble
    /* peak speed multipliers per rotation mode (relative to each ring's base rate and its own direction) */
    var M_SPIN = 14.4, M_ROLL = 17.2, M_PIVOT = 17.8, M_SUB = 12, M_BG = 18;
    function ringState(t, i) {   // intact only up to the release: afterwards the rings exist only as debris (see updatePieces) and never re-form
      var form = out3(seg(t, 3.0 + 0.45 * i, 4.5 + 0.45 * i));
      return { s: 0.35 + 0.65 * form, o: t <= BANG ? form : 0, form: form };
    }
    /* Each ring has its own mass. The outer rings are heavier: they spool up later (RING_LAG), top out slower (RING_MK) and are squeezed harder by the
       compression (RING_PULL). As the build tips into instability, torque ripple makes the speed of each ring surge and sag, and the ring planes nutate
       as if the bearings were binding. Everything is a pure function of the master time, and the break-up reads the very same state (ringParts), so there is no seam at the release. */
    var RING_LAG = [0, 0.45, 0.95], RING_MK = [1.08, 1.0, 0.86], RING_PULL = [0.03, 0.045, 0.062];
    var RA = { S: 0, R: 0, P: 0, U: 0, rip: 0, nut: 0, pull: 0 }, qRP = new THREE.Quaternion(), qRR = new THREE.Quaternion(), qRS = new THREE.Quaternion(), qNu = new THREE.Quaternion();
    var NUT_AX = [new THREE.Vector3(1, 0, 0.2).normalize(), new THREE.Vector3(0.3, 0, 1).normalize(), new THREE.Vector3(1, 0, -0.6).normalize()];
    function ringAng(i, te) {
      var tl = te - RING_LAG[i], k = RING_MK[i], ins = sm(seg(te, INS0, BANG));
      RA.S = prof(tl, M_SPIN * k); RA.R = prof(tl, M_ROLL * k); RA.P = prof(tl, M_PIVOT * k); RA.U = prof(tl, M_SUB * k);
      RA.rip = 0.22 * ins * ins; RA.nut = ins * ins; RA.pull = RING_PULL[i] * Math.pow(sm(seg(te, COMP0, BANG)), 1.5);
      return RA;
    }
    /* the three rotations of ring i at master time te: precession+nutation (pivot), roll, spin */
    function ringParts(i, te) {
      var R = rings[i], sp = R.sp, A = ringAng(i, te);
      qRP.setFromAxisAngle(R.pAxis, sp.pW * A.P).multiply(R.base);
      qNu.setFromAxisAngle(NUT_AX[i], 0.04 * A.nut * Math.sin(5.1 * te + i * 2.3)); qRP.premultiply(qNu);
      qRR.setFromAxisAngle(R.rAxis, sp.rW * A.R + sp.rPh + 0.8 * A.rip * Math.sin(1.7 * te + i * 2.6));
      qRS.setFromAxisAngle(Y_AXIS, sp.spin * A.S + i * 2.0 + A.rip * Math.sin(2.4 * te * (1 + 0.27 * i) + i * 1.9));
      return A;
    }
    function updateRings(t, instab, energy, tR) {
      if (t > BANG) { for (var h = 0; h < 3; h++) rings[h].pivot.visible = false; return; }   // post-release: the debris owns the rings' pieces
      var te = tR === undefined ? t : tR;
      for (var i = 0; i < 3; i++) {
        var R = rings[i], st = ringState(t, i), sp = R.sp, A = ringParts(i, te), wU = A.U;
        R.pivot.quaternion.copy(qRP); R.roll.quaternion.copy(qRR); R.spinG.quaternion.copy(qRS);
        var vib = (0.006 + 0.03 * instab * instab) * (t < BANG ? 1 : 0);
        R.pivot.position.set(Math.sin(t * 31 + i) * vib, Math.cos(t * 27 + i * 2) * vib, 0);
        R.pivot.scale.setScalar(st.s * (1 - A.pull) * (1 + instab * 0.012 * Math.sin(t * 50 + i)));
        R.pivot.visible = st.o > 0.01;
        if (R.lastO !== st.o) { for (var mi = 0; mi < R.mats.length; mi++) R.mats[mi].opacity = st.o; R.edge.opacity = R.marks.opacity = R.ind.opacity = st.o; R.lastO = st.o; }
        for (var q = 0; q < R.subs.length; q++) R.subs[q].g.rotation.y = R.subs[q].rate * wU + R.subs[q].ph;   // sub-assemblies turn at their own rates
        var ip = 0.75 + 0.5 * Math.sin(wU * 1.3 + i * 2.1); R.ind.color.setRGB(0.6 * ip, 0.42 * ip, 1.0 * ip);
        var glow = 0.28 + 1.0 * (1 - st.form) * st.form * 4 + 0.6 * instab + energy * 0.08;
        R.edge.color.setRGB(0.66 * glow, 0.55 * glow, 0.94 * glow);
      }
    }

    /* ── explosion layers ── */
    /* three pressure fronts: [radius x shockR, rate, peak, decay, delay, power, turbulence, whiteness]: a compact bright release, the main turbulent plasma shell, a broad soft outer shell */
    var SHK = [[0.55, 3.4, 1.7, 2.4, 0, 3.2, 0.12, 0.5], [1.0, 1.7, 1.25, 0.9, 0.08, 2.4, 0.5, 0.05], [1.65, 1.05, 0.7, 0.6, 0.3, 1.4, 0.35, 0]];
    var shockU = SHK.map(function (c) { return { uA: { value: 0 }, uPow: { value: c[5] }, uTurb: { value: c[6] }, uWhite: { value: c[7] }, uTime: coreU.uTime }; });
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
    var BN = Math.round(5000 * Q), bpos = new Float32Array(BN * 3), bdir = new Float32Array(BN * 3), bseed = new Float32Array(BN * 4), breach = new Float32Array(BN);
    sphereDirs(BN, bdir, 3, 0);
    for (var bi = 0; bi < BN * 4; bi++) bseed[bi] = Math.random();
    var burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3)); burstGeo.setAttribute('aDir', new THREE.BufferAttribute(bdir, 3)); burstGeo.setAttribute('aSeed', new THREE.BufferAttribute(bseed, 4)); burstGeo.setAttribute('aReach', new THREE.BufferAttribute(breach, 1));
    var burstU = { uAge: { value: -1 }, uPR: prU };
    var burst = new THREE.Points(burstGeo, additive(new THREE.ShaderMaterial({ uniforms: burstU, vertexShader: BURST_V, fragmentShader: DOT_F.replace('varying float vA; varying vec3 vC;', 'varying float vA; varying vec3 vC;') })));
    burst.frustumCulled = false; burst.visible = false; rig.add(burst);

    var SN = Math.round(260 * Q), spos = new Float32Array(SN * 2 * 3), sdir = new Float32Array(SN * 2 * 3), sseed = new Float32Array(SN * 2 * 3), send = new Float32Array(SN * 2), sreach = new Float32Array(SN * 2);
    var tmpD = new Float32Array(SN * 3); sphereDirs(SN, tmpD, 3, 0);
    for (var si = 0; si < SN; si++) {
      var sx = Math.random(), sy = Math.random(), sz = Math.random();
      for (var e = 0; e < 2; e++) { var o = (si * 2 + e) * 3; sdir[o] = tmpD[si * 3]; sdir[o + 1] = tmpD[si * 3 + 1]; sdir[o + 2] = tmpD[si * 3 + 2]; sseed[o] = sx; sseed[o + 1] = sy; sseed[o + 2] = sz; send[si * 2 + e] = e; }
    }
    var streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(spos, 3)); streakGeo.setAttribute('aDir', new THREE.BufferAttribute(sdir, 3));
    streakGeo.setAttribute('aSeed', new THREE.BufferAttribute(sseed, 3)); streakGeo.setAttribute('aEnd', new THREE.BufferAttribute(send, 1)); streakGeo.setAttribute('aReach', new THREE.BufferAttribute(sreach, 1));
    var streakU = { uAge: { value: -1 } };
    var streaks = new THREE.LineSegments(streakGeo, additive(new THREE.ShaderMaterial({ uniforms: streakU, vertexShader: STREAK_V, fragmentShader: STREAK_F })));
    streaks.frustumCulled = false; streaks.visible = false; rig.add(streaks);

    /* debris: irregular, flat-shaded chunks (jittered primitives) so no two pieces read as the same cube.
       Geometry is shared per class, colour/size/spin/lifetime are per instance. */
    function jitterGeo(g, amt, seed) {
      g = g.index ? g.toNonIndexed() : g;
      var p = g.attributes.position, map = {}, r = seed;
      var rnd = function () { r = (r * 16807) % 2147483647; return r / 2147483647 - 0.5; };
      for (var i = 0; i < p.count; i++) {
        var k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
        var o = map[k] || (map[k] = [rnd() * amt, rnd() * amt, rnd() * amt]);
        p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
      }
      g.computeVertexNormals(); return g;
    }
    var pick = function (list) { return list[(Math.random() * list.length) | 0]; };
    var rv = function () { return new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5); };
    function classMeshes(geos, mats, total) {
      var per = Math.ceil(total / geos.length);
      return geos.map(function (g, k) {
        var m = new THREE.InstancedMesh(g, mats[k], per); m.frustumCulled = false; m.visible = false; rig.add(m);
        m.setColorAt(0, new THREE.Color()); // allocates the per-instance colour buffer
        return m;
      });
    }

    /* ── the destruction of the three rings ──
       At the release the intact rings are replaced, in the same frame, by their own pieces: curved arc sections cut from each ring's real profile (with end caps),
       detached armour plates, metal chips and a few energy sparks. Every piece is born at its exact place on its ring and keeps turning with the ring's own
       motion for a moment (time-dilated through the shared speed profile), then is thrown to a target outside the frame. Position, rotation and scale are all
       pure functions of the time since the release, so scrubbing, skipping and replay are exact. */
    var PI2 = Math.PI * 2, AEND = 5.0, TAU_R = 0.3, ARC_SPANS = [0.52, 0.8, 1.15];
    var RING_BIAS = [[0.75, 0.66], [0.55, -0.84], [1.0, 0.25]];        // each ring's main exit direction on screen (up, down, sideways)
    var RING_Z = [[-0.38, -0.06], [0.15, 0.55], [-0.18, 0.22]];        // and its depth band: toward the camera, away from it, around the middle
    var RING_T = [1.55, 1.95, 2.4];                                    // and the moment its major sections are out of the frame
    var ringMetal = SPEC.map(function (sp) {
      return new THREE.MeshStandardMaterial({ color: sp.tint, metalness: 1, roughness: sp.rough, bumpMap: brushed, bumpScale: 0.5, roughnessMap: brushed, envMapIntensity: 1.15, side: THREE.DoubleSide });
    });
    function mergeGeos(list) {
      var n = 0, i, g; list = list.map(function (x) { return x.index ? x.toNonIndexed() : x; });
      list.forEach(function (x) { n += x.attributes.position.count; });
      var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), o = 0;
      list.forEach(function (x) { pos.set(x.attributes.position.array, o * 3); nor.set(x.attributes.normal.array, o * 3); uv.set(x.attributes.uv.array, o * 2); o += x.attributes.position.count; x.dispose(); });
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      return g;
    }
    /* an arc of the ring: the ring's own cross-section swept through `span` radians, closed with two caps, centred on its own middle so it can tumble about itself */
    function ringArcGeo(sp, span) {
      var R = sp.R, w = sp.w, th = sp.th, bev = sp.bev;
      var pts = [[R - th, -w + bev], [R - th + bev, -w], [R + th - bev, -w], [R + th, -w + bev], [R + th, w - bev], [R + th - bev, w], [R - th + bev, w], [R - th, w - bev]]
        .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      var lat = new THREE.LatheGeometry(pts.concat([pts[0].clone()]), Math.max(4, Math.round(segs * span / PI2)), -span / 2, span);
      var cap = function (phi, sign) {
        var sg = new THREE.ShapeGeometry(new THREE.Shape(pts)); sg = sg.index ? sg.toNonIndexed() : sg;
        var p = sg.attributes.position, nrm = new Float32Array(p.count * 3), s = Math.sin(phi), c = Math.cos(phi);
        for (var i = 0; i < p.count; i++) { var x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * s, y, x * c); nrm[i * 3] = c * sign; nrm[i * 3 + 1] = 0; nrm[i * 3 + 2] = -s * sign; }
        sg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); return sg;
      };
      var g = mergeGeos([lat, cap(-span / 2, -1), cap(span / 2, 1)]);
      g.translate(0, 0, -R * Math.sin(span / 2) / (span / 2));
      return g;
    }
    var debris = [], debrisMeshes = [];
    function instMesh(geo, mat, n) {
      var m = new THREE.InstancedMesh(geo, mat, Math.max(n, 1)); m.frustumCulled = false; m.visible = false; m.setColorAt(0, new THREE.Color()); rig.add(m); debrisMeshes.push(m); return m;
    }
    function addPiece(m, slot, ri, kind, pl, ql, sc) {
      var P = { m: m, s: slot, ri: ri, kind: kind, pl: pl, ql: ql, sc: sc, p0: new THREE.Vector3(), tgt: new THREE.Vector3(), imp: new THREE.Vector3(), Om: new THREE.Vector3(), omN: new THREE.Vector3(),
        T: 2, tau: 1.4, lag: 0, f0: 3, f1: 4, ph: Math.random() * 6.28, side: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), par: Math.random() < 0.5 };
      debris.push(P); return P;
    }
    var RQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], qT = new THREE.Quaternion(), qS = new THREE.Quaternion(), axT = new THREE.Vector3();
    /* the ring's orientation at any master time: the same three rotations updateRings composes (pivot, roll, spin) */
    function ringQuat(i, te, out) {
      ringParts(i, te);
      return out.copy(qRP).multiply(qRR).multiply(qRS);
    }
    var SH = Math.round(190 * Q);
    var shardGeos = [jitterGeo(new THREE.BoxGeometry(1, 0.35, 0.5), 0.2, 11), jitterGeo(new THREE.TetrahedronGeometry(0.7), 0.14, 23),
                     jitterGeo(new THREE.OctahedronGeometry(0.6), 0.16, 37), jitterGeo(new THREE.BoxGeometry(1, 0.12, 0.8), 0.24, 5)];
    var shardMats = [[0.22, 1], [0.34, 1], [0.5, 0.92], [0.42, 0.97]].map(function (rm) {
      return new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: rm[1], roughness: rm[0], envMapIntensity: 1.2 });
    });
    var SILVER = [0xe3e4ec, 0xc2c4d0, 0xa4a6b4, 0x8d8fa0], GRAPHITE = [0x55565f, 0x3e3f48, 0x6a6877], PALE = [0xe9e9ef, 0xd6d7de], VIOLET = [0x9b8ccc, 0x8a74c0];
    var pick = function (list) { return list[(Math.random() * list.length) | 0]; };
    var rv = function () { return new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5); };
    function seedPieces() {
      var col = new THREE.Color(), eu = new THREE.Euler(), i, k, c;
      var plateGeo = jitterGeo(new THREE.BoxGeometry(1, 1, 1), 0.12, 53), plateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.95, roughness: 0.38, envMapIntensity: 1.2 });
      var plateN = [0, 1, 2].map(function (r) { return Math.max(4, Math.round((10 + 4 * r) * Math.max(Q, 0.6))); }), plateMesh = instMesh(plateGeo, plateMat, plateN[0] + plateN[1] + plateN[2]), ps = 0;
      for (i = 0; i < 3; i++) {
        var sp = SPEC[i], list = [], ang = Math.random() * PI2, rem = PI2, counts = [0, 0, 0];
        for (;;) {   // lay the ring out as a sequence of arcs with small gaps (the gaps are where it has already shattered into chips)
          c = (Math.random() * ARC_SPANS.length) | 0;
          if (rem - ARC_SPANS[c] < 0.3) { if (rem >= ARC_SPANS[0]) c = 0; else break; }
          list.push({ c: c, mid: ang + ARC_SPANS[c] / 2 }); ang += ARC_SPANS[c] + 0.05; rem -= ARC_SPANS[c] + 0.05;
        }
        list.forEach(function (a) { counts[a.c]++; });
        var meshes = counts.map(function (n, ci) { return n ? instMesh(ringArcGeo(sp, ARC_SPANS[ci]), ringMetal[i], n) : null; }), used = [0, 0, 0];
        list.forEach(function (a) {
          var span = ARC_SPANS[a.c], Rc = sp.R * Math.sin(span / 2) / (span / 2), slot = used[a.c]++;
          col.setHex(0xffffff).multiplyScalar(0.82 + Math.random() * 0.3); meshes[a.c].setColorAt(slot, col);
          addPiece(meshes[a.c], slot, i, 'arc', new THREE.Vector3(Math.sin(a.mid) * Rc, 0, Math.cos(a.mid) * Rc), new THREE.Quaternion().setFromAxisAngle(Y_AXIS, a.mid), new THREE.Vector3(1, 1, 1));
        });
        for (k = 0; k < plateN[i]; k++) {   // armour plates torn from the rim
          var pa = Math.random() * PI2, pr = sp.R + sp.th + 0.02, slotP = ps++;
          col.setHex(Math.random() < 0.3 ? pick(GRAPHITE) : sp.tint).multiplyScalar(0.85 + Math.random() * 0.3); plateMesh.setColorAt(slotP, col);
          addPiece(plateMesh, slotP, i, 'plate', new THREE.Vector3(Math.sin(pa) * pr, (Math.random() - 0.5) * sp.w, Math.cos(pa) * pr), new THREE.Quaternion().setFromAxisAngle(Y_AXIS, pa),
            new THREE.Vector3(0.3 + Math.random() * 0.5, sp.w * (1.1 + Math.random() * 1.2), 0.08 + i * 0.03 + Math.random() * 0.05));
        }
      }
      plateMesh.count = ps;
      var shardMeshes = [0, 1, 2, 3].map(function (cl) { return instMesh(shardGeos[cl], shardMats[cl], Math.ceil(SH / 4) + 1); }), cnt = [0, 0, 0, 0];
      for (i = 0; i < SH; i++) {   // metal chips, born on the rings
        var ri = i % 3, sp2 = SPEC[ri], a2 = Math.random() * PI2, cl = i % 4, r2 = sp2.R + (Math.random() - 0.5) * sp2.th * 2, slot = cnt[cl]++, q = Math.random();
        col.setHex(q < 0.4 ? pick(SILVER) : (q < 0.7 ? pick(GRAPHITE) : (q < 0.88 ? pick(PALE) : pick(VIOLET)))).multiplyScalar(0.8 + Math.random() * 0.4); shardMeshes[cl].setColorAt(slot, col);
        eu.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        var sz = 0.06 + Math.random() * 0.15 * (1 + ri * 0.3);
        addPiece(shardMeshes[cl], slot, ri, 'chip', new THREE.Vector3(Math.sin(a2) * r2, (Math.random() - 0.5) * sp2.w * 2, Math.cos(a2) * r2), new THREE.Quaternion().setFromEuler(eu),
          new THREE.Vector3(1.4 + Math.random() * 1.6, 0.4 + Math.random() * 0.5, 0.35 + Math.random() * 0.6).multiplyScalar(sz));
      }
      shardMeshes.forEach(function (m, cl) { m.count = Math.max(cnt[cl], 1); });
      var SPK = Math.round(48 * Q), sparkMesh = instMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), SPK);
      for (i = 0; i < SPK; i++) {   // a few bright violet / white energy particles in the wake
        var rj = i % 3, spj = SPEC[rj], aj = Math.random() * PI2;
        col.setHex(Math.random() < 0.45 ? 0xf6f2ff : 0xa98bef).multiplyScalar(1.1 + Math.random() * 0.6); sparkMesh.setColorAt(i, col);
        eu.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); var ss = 0.04 + Math.random() * 0.06;
        addPiece(sparkMesh, i, rj, 'spark', new THREE.Vector3(Math.sin(aj) * spj.R, (Math.random() - 0.5) * spj.w * 2, Math.cos(aj) * spj.R), new THREE.Quaternion().setFromEuler(eu), new THREE.Vector3(ss, ss, ss));
      }
      debrisMeshes.forEach(function (m) { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
      for (i = 0; i < 3; i++) ringQuat(i, BANG, RQ[i]);
      debris.forEach(function (P) { var pk = 1 - ringAng(P.ri, BANG).pull; P.pl.multiplyScalar(pk); P.sc.multiplyScalar(pk); });   // the pieces inherit the squeezed ring
      debris.forEach(function (P) { P.p0.copy(P.pl).applyQuaternion(RQ[P.ri]); P.nw = new THREE.Vector3(0, 1, 0).applyQuaternion(RQ[P.ri]); });
    }
    seedPieces();
    var qs = new THREE.Quaternion(), vs = new THREE.Vector3(), one = new THREE.Vector3(), qr2 = new THREE.Quaternion();
    /* where each piece is thrown: a target outside the frame, in the frame the camera will have while they leave, different for every ring */
    var RX = { dist: 14, hw: 5, hh: 3, R: new THREE.Vector3(1, 0, 0), U: new THREE.Vector3(0, 1, 0), F: new THREE.Vector3(0, 0, -1) };
    function retargetPieces() {
      for (var n = 0; n < debris.length; n++) {
        var P = debris[n], ri = P.ri, b = RING_BIAS[ri], zr = RING_Z[ri], kind = P.kind;
        var x = P.p0.dot(RX.R), y = P.p0.dot(RX.U), l = Math.hypot(x, y) || 1; x /= l; y /= l;
        var sx = x >= 0 ? 1 : -1, by = ri === 2 ? b[1] * (P.par ? 1 : -1) : b[1];
        var dx = x * 0.55 + b[0] * sx * 0.85 + (Math.random() - 0.5) * 0.4, dy = y * 0.55 + by * 0.85 + (Math.random() - 0.5) * 0.4, dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        var S = kind === 'arc' ? 1.7 + Math.random() * 0.7 : (kind === 'plate' ? 1.5 + Math.random() * 1.2 : (kind === 'spark' ? 2.0 + Math.random() * 1.5 : 1.5 + Math.random() * 1.6));
        var mx = Math.max(Math.abs(dx), Math.abs(dy)) || 1, zd = (zr[0] + Math.random() * (zr[1] - zr[0])) * RX.dist, k = (RX.dist + zd) / RX.dist;
        P.tgt.set(0, 0, 0).addScaledVector(RX.F, zd).addScaledVector(RX.R, dx / mx * S * RX.hw * k).addScaledVector(RX.U, dy / mx * S * RX.hh * k);
        var rl = P.p0.length() || 1;
        if (kind === 'arc') { P.T = RING_T[ri] + (Math.random() - 0.5) * 0.5; P.tau = 1.6; P.f0 = P.T * 1.25; P.f1 = P.T * 1.6; P.imp.copy(P.p0).multiplyScalar(0.35 / rl * (0.6 + Math.random() * 0.8)); P.lag = 0; }
        else if (kind === 'plate') { P.T = RING_T[ri] * 0.8 + Math.random() * 0.5; P.tau = 1.3; P.f0 = P.T * 1.25; P.f1 = P.T * 1.6; P.imp.copy(P.p0).multiplyScalar(0.6 / rl * (0.6 + Math.random() * 0.8)); P.lag = Math.random() * 0.05; }
        else if (kind === 'spark') { P.T = 0.7 + Math.random() * 1.0; P.tau = 0.8; P.f0 = P.T * 0.9; P.f1 = P.T * 1.3; P.imp.copy(P.p0).multiplyScalar(1.1 / rl); P.lag = Math.random() * 0.15; }
        else { P.T = 0.9 + Math.random() * 1.6; P.tau = 1.0; P.f0 = P.T * 1.1; P.f1 = P.T * 1.6; P.imp.copy(P.p0).multiplyScalar(0.8 / rl * (0.6 + Math.random() * 0.8)); P.lag = Math.random() * 0.12; }
        // angular momentum: a share of the ring's own spin about its normal (so the sense of rotation survives the break) plus a tumble that is faster for smaller pieces
        var tum = kind === 'arc' ? 0.9 + Math.random() * 1.3 : (kind === 'plate' ? 2.5 + Math.random() * 3 : 6 + Math.random() * 8);
        P.Om.copy(P.nw).multiplyScalar(SPEC[ri].spin * M_SPIN * (kind === 'arc' ? 0.09 : 0.05)).addScaledVector(rv().normalize(), tum);
      }
    }
    retargetPieces();
    function updatePieces(a) {
      var show = a > 0 && a < AEND, mi, n;
      for (mi = 0; mi < debrisMeshes.length; mi++) if (debrisMeshes[mi].visible !== show) debrisMeshes[mi].visible = show;
      if (!show) return;
      var te = BANG + TAU_R * (1 - Math.exp(-a / TAU_R));   // the rings' own motion carries on for a moment as they break: no discontinuity at the release
      for (mi = 0; mi < 3; mi++) ringQuat(mi, te, RQ[mi]);
      var kimp = 1 - Math.exp(-a * 10);
      for (n = 0; n < debris.length; n++) {
        var P = debris[n], aa = Math.max(a - P.lag, 0), u = aa / P.T, f;
        // heavy arcs and plates are shoved and gather speed slowly (inertia); light chips and sparks take the blast's impulse at once and then coast on drag-limited momentum
        if (P.kind === 'arc' || P.kind === 'plate') f = u < 1 ? Math.pow(u, 1.8) : 1 + 1.8 * (u - 1);
        else f = u < 1 ? 0.45 * u + 0.55 * (1 - (1 - u) * (1 - u)) : 1 + 0.45 * (u - 1);
        vs.copy(P.pl).applyQuaternion(RQ[P.ri]);
        vs.x += (P.tgt.x - vs.x) * f + P.imp.x * kimp; vs.y += (P.tgt.y - vs.y) * f + P.imp.y * kimp; vs.z += (P.tgt.z - vs.z) * f + P.imp.z * kimp;
        vs.addScaledVector(P.side, Math.sin(a * 1.6 + P.ph) * Math.min(f, 1) * 0.3);
        var om = P.Om.length(), ang = om * P.tau * (1 - Math.exp(-a / P.tau));
        qr2.copy(RQ[P.ri]).multiply(P.ql);
        if (om > 1e-6) { qs.setFromAxisAngle(axT.copy(P.Om).divideScalar(om), ang); qs.multiply(qr2); } else qs.copy(qr2);
        one.copy(P.sc).multiplyScalar(1 - sm(seg(a, P.f0, P.f1)));
        dummy.position.copy(vs); dummy.quaternion.copy(qs); dummy.scale.copy(one); dummy.updateMatrix(); P.m.setMatrixAt(P.s, dummy.matrix);
      }
      for (mi = 0; mi < debrisMeshes.length; mi++) debrisMeshes[mi].instanceMatrix.needsUpdate = true;
    }

    /* core fragments: the plasma sphere genuinely breaks apart. Interiors are dark violet and amethyst, the surfaces lavender,
       a few pieces start white-hot; every piece cools (dims and shifts toward its own colour) as it travels outward. */
    var CN = Math.round(150 * Q), CR0 = 0.5;
    var fragGeos = [jitterGeo(new THREE.IcosahedronGeometry(1, 0), 0.22, 7), jitterGeo(new THREE.TetrahedronGeometry(1), 0.18, 19), jitterGeo(new THREE.OctahedronGeometry(1), 0.2, 31)];
    var fragMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.38, transparent: true });
    fragMat.onBeforeCompile = function (sh) { // emissive follows each instance's colour, so brightness and hue vary per piece
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor;\n#endif');
    };
    var fragMeshes = classMeshes(fragGeos, [fragMat, fragMat, fragMat], CN);
    var CORE_COL = [[0x2a1466, 0.25], [0x4a1f9e, 0.25], [0x6a35c8, 0.2], [0xb9a3ff, 0.2], [0xf6f2ff, 0.1]];
    var frag = [], fcnt = [0, 0, 0], fcol = new THREE.Color();
    for (var fi = 0; fi < CN; fi++) {
      var fd = rv().normalize(), fcl = fi % 3, pr = Math.random(), acc = 0, ph = CORE_COL[0][0];
      for (var pi = 0; pi < CORE_COL.length; pi++) { acc += CORE_COL[pi][1]; if (pr <= acc) { ph = CORE_COL[pi][0]; break; } }
      var hot = ph === 0xf6f2ff;
      frag.push({ cl: fcl, slot: fcnt[fcl]++, d: fd, sp: 0.9 + Math.pow(Math.random(), 1.6) * 5.2, ax: rv().normalize(), w: (Math.random() - 0.5) * 12, g: 0.1 + Math.random() * 0.2,
        sz: 0.04 + Math.random() * 0.12, asp: new THREE.Vector3(1.0 + Math.random() * 0.9, 0.6 + Math.random() * 0.5, 0.4 + Math.random() * 0.5), life: 2.6 + Math.random() * 3.4, lag: Math.random() * 0.1,
        c0: new THREE.Color(hot ? 0xffffff : ph).multiplyScalar(hot ? 1.8 : 1), c1: new THREE.Color(hot ? 0xb9a3ff : ph), b: 0.7 + Math.random() * 0.7 });
    }
    fragMeshes.forEach(function (m, k) { m.count = Math.max(fcnt[k], 1); });
    function updateFrags(a) {
      var show = a > 0 && a < 7;
      for (var mi = 0; mi < fragMeshes.length; mi++) if (fragMeshes[mi].visible !== show) fragMeshes[mi].visible = show;
      if (!show) return;
      for (var i = 0; i < CN; i++) {
        var F = frag[i], aa = Math.max(a - F.lag, 0), k = (1 - Math.exp(-1.6 * aa)) / 1.6, M = fragMeshes[F.cl];
        vs.copy(F.d).multiplyScalar(CR0).addScaledVector(F.d, F.sp * k); vs.y -= F.g * aa * aa * 0.5;
        qs.setFromAxisAngle(F.ax, F.w * aa);
        var sc = F.sz * (1 - sm(seg(aa, F.life * 0.45, F.life)));
        one.copy(F.asp).multiplyScalar(sc);
        dummy.position.copy(vs); dummy.quaternion.copy(qs); dummy.scale.copy(one); dummy.updateMatrix(); M.setMatrixAt(F.slot, dummy.matrix);
        fcol.copy(F.c0).lerp(F.c1, 1 - Math.exp(-aa * 1.5)).multiplyScalar(F.b * (0.3 + 0.7 * Math.exp(-aa * 0.7))); M.setColorAt(F.slot, fcol);
      }
      for (var mj = 0; mj < fragMeshes.length; mj++) { fragMeshes[mj].instanceMatrix.needsUpdate = true; fragMeshes[mj].instanceColor.needsUpdate = true; }
    }

    /* the studio's S as real geometry: the emblem's own vector path, extruded and bevelled, wearing the core's plasma material.
       A light trace draws its outline first, then the solid is revealed along it. */
    var sLogo = new THREE.Group(), sU = null, sMesh = null, asm = null, asmU = null, trace = null, traceU = { uDraw: { value: 0 }, uOp: { value: 0 } };
    var S_DEPTH = 0.3, S_BEVEL = 0.035, S_SCALE = 2.5 / 1000, sYmin = -1.3, sYmax = 1.3;
    function smoothCrease(g, cosT) {
      var p = g.attributes.position, n = new Float32Array(p.count * 3), fn = [], map = {}, i, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        var f = c.clone().sub(b).cross(a.clone().sub(b)); // (c-b) x (a-b): area-weighted face normal
        fn.push(f);
        for (var k = 0; k < 3; k++) { var key = p.getX(i + k).toFixed(4) + ',' + p.getY(i + k).toFixed(4) + ',' + p.getZ(i + k).toFixed(4); (map[key] || (map[key] = [])).push(i / 3); }
      }
      for (i = 0; i < p.count; i++) {
        var key2 = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4), me = fn[(i / 3) | 0].clone().normalize(), acc = new THREE.Vector3(), list = map[key2];
        for (var j = 0; j < list.length; j++) { var o = fn[list[j]]; if (o.clone().normalize().dot(me) > cosT) acc.add(o); }
        if (acc.lengthSq() < 1e-12) acc.copy(me); acc.normalize(); n[i * 3] = acc.x; n[i * 3 + 1] = acc.y; n[i * 3 + 2] = acc.z;
      }
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    }
    if (window.SEVEN_EMBLEM && window.SEVEN_EMBLEM.segments) {
      var shp = new THREE.Shape(), pts = [], cx = 0, cy = 0;
      var SX = function (x) { return (x - 500) * S_SCALE; }, SY = function (y) { return (500 - y) * S_SCALE; };
      var P = function (x, y) { return [(x - 500) / 230, (500 - y) / 230]; };
      window.SEVEN_EMBLEM.segments.forEach(function (sg) {
        if (sg[0] === 'M') { shp.moveTo(SX(sg[1]), SY(sg[2])); cx = sg[1]; cy = sg[2]; pts.push(P(cx, cy)); return; }
        if (sg[0] === 'L') { shp.lineTo(SX(sg[1]), SY(sg[2])); cx = sg[1]; cy = sg[2]; pts.push(P(cx, cy)); return; }
        if (sg[0] === 'Z') { shp.closePath(); return; }
        if (sg[0] === 'Q') shp.quadraticCurveTo(SX(sg[1]), SY(sg[2]), SX(sg[3]), SY(sg[4]));
        else shp.bezierCurveTo(SX(sg[1]), SY(sg[2]), SX(sg[3]), SY(sg[4]), SX(sg[5]), SY(sg[6]));
        for (var k = 1; k <= 6; k++) {
          var t = k / 6, u = 1 - t, x, y;
          if (sg[0] === 'Q') { x = u * u * cx + 2 * u * t * sg[1] + t * t * sg[3]; y = u * u * cy + 2 * u * t * sg[2] + t * t * sg[4]; }
          else { x = u * u * u * cx + 3 * u * u * t * sg[1] + 3 * u * t * t * sg[3] + t * t * t * sg[5]; y = u * u * u * cy + 3 * u * u * t * sg[2] + 3 * u * t * t * sg[4] + t * t * t * sg[6]; }
          pts.push(P(x, y));
        }
        cx = sg[sg.length - 2]; cy = sg[sg.length - 1];
      });
      var sGeo = new THREE.ExtrudeGeometry(shp, { depth: S_DEPTH, bevelEnabled: true, bevelThickness: S_BEVEL, bevelSize: S_BEVEL * 0.8, bevelOffset: 0, bevelSegments: small ? 3 : 5, curveSegments: small ? 2 : 4 });
      sGeo.translate(0, 0, -S_DEPTH / 2);
      smoothCrease(sGeo, 0.6);   // Extrude is non-indexed (flat normals): smooth across the bevel and curves, keep the hard lid/side edges
      sGeo.computeBoundingBox(); sYmin = sGeo.boundingBox.min.y; sYmax = sGeo.boundingBox.max.y;
      // the same shader and the same uniforms as the core (own energy and clip), so the S is the core's material reborn
      sU = { uTime: coreU.uTime, uEnergy: { value: 0 }, uInstab: { value: 0 }, uCompress: { value: 0 }, uClip: { value: -9 }, uFace: { value: 0.6 }, uRim: { value: 2.4 }, uFlow: coreU.uFlow, uDef: { value: 0 }, uRel: { value: 0 } };
      sMesh = new THREE.Mesh(sGeo, new THREE.ShaderMaterial({ uniforms: sU, vertexShader: LOGO_V, fragmentShader: LOGO_F, defines: DEFS }));
      sLogo.add(sMesh);
      pts.push(pts[0].slice());   // close the contour so the trace has no gap
      var tp = new Float32Array(pts.length * 3), tu = new Float32Array(pts.length);
      var acc = [0]; for (var ti = 1; ti < pts.length; ti++) acc.push(acc[ti - 1] + Math.hypot(pts[ti][0] - pts[ti - 1][0], pts[ti][1] - pts[ti - 1][1]));
      pts.forEach(function (q, i) { tp[i * 3] = q[0]; tp[i * 3 + 1] = q[1]; tp[i * 3 + 2] = 0; tu[i] = acc[i] / acc[acc.length - 1]; });
      var tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aU', new THREE.BufferAttribute(tu, 1));
      trace = new THREE.Line(tg, additive(new THREE.ShaderMaterial({ uniforms: traceU, vertexShader: TRACE_V, fragmentShader: TRACE_F })));
      trace.scale.setScalar(S_SCALE * 230); trace.position.z = S_DEPTH / 2 + S_BEVEL + 0.004; trace.frustumCulled = false;
      sLogo.add(trace);
      /* assembly: the S is built by what the blast left behind. Particles are sampled over the real surface of the extruded S; each one falls in from the debris cloud on an
         accelerating spiral and lands exactly when the solid's reveal front reaches its height, so the matter arrives where and when the form is being made. It flashes on impact
         and is absorbed. Pure function of the master time (uT), like everything else. */
      var AN = Math.round(1700 * Q), apos = new Float32Array(AN * 3), astart = new Float32Array(AN * 3), ainfo = new Float32Array(AN * 3);
      (function () {
        var gp = sGeo.attributes.position, tc = (gp.count / 3) | 0, cum = new Float32Array(tc), tot = 0, i, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
        for (i = 0; i < tc; i++) {
          a.fromBufferAttribute(gp, i * 3); b.fromBufferAttribute(gp, i * 3 + 1); c.fromBufferAttribute(gp, i * 3 + 2);
          e1.subVectors(b, a); e2.subVectors(c, a); var cr = e1.cross(e2), ar = cr.length() * 0.5;
          tot += ar * (cr.z / (cr.length() || 1) > 0.9 ? 1 : 0.45); cum[i] = tot;   // the face the camera sees gets most of the matter
        }
        var y0 = sYmin - 0.1, y1 = sYmax + 0.2, inv = function (u) { var lo = 0, hi = 1; for (var k = 0; k < 24; k++) { var m = (lo + hi) / 2; if (eio(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
        for (i = 0; i < AN; i++) {
          var r = Math.random() * tot, lo2 = 0, hi2 = tc - 1;
          while (lo2 < hi2) { var md = (lo2 + hi2) >> 1; if (cum[md] < r) lo2 = md + 1; else hi2 = md; }
          a.fromBufferAttribute(gp, lo2 * 3); b.fromBufferAttribute(gp, lo2 * 3 + 1); c.fromBufferAttribute(gp, lo2 * 3 + 2);
          var u1 = Math.random(), u2 = Math.random(); if (u1 + u2 > 1) { u1 = 1 - u1; u2 = 1 - u2; }
          var px = a.x + (b.x - a.x) * u1 + (c.x - a.x) * u2, py = a.y + (b.y - a.y) * u1 + (c.y - a.y) * u2, pz = a.z + (b.z - a.z) * u1 + (c.z - a.z) * u2;
          apos[i * 3] = px; apos[i * 3 + 1] = py; apos[i * 3 + 2] = pz;
          var zz = Math.random() * 2 - 1, an = Math.random() * 6.2832, rs = Math.sqrt(1 - zz * zz), rad = 2.2 + Math.pow(Math.random(), 0.8) * 6.5;
          astart[i * 3] = rs * Math.cos(an) * rad; astart[i * 3 + 1] = zz * rad * 0.8; astart[i * 3 + 2] = rs * Math.sin(an) * rad * 0.7 + 0.5;
          var yn = clamp((py - y0) / (y1 - y0), 0, 1), dur = 1.0 + Math.random() * 0.9;
          ainfo[i * 3] = 11.0 + D + inv(yn) * 2.2 - 0.04;   // the moment the reveal front crosses this particle's height
          ainfo[i * 3 + 1] = dur; ainfo[i * 3 + 2] = Math.random();
        }
      })();
      var asmGeo = new THREE.BufferGeometry();
      asmGeo.setAttribute('position', new THREE.BufferAttribute(apos, 3)); asmGeo.setAttribute('aStart', new THREE.BufferAttribute(astart, 3)); asmGeo.setAttribute('aInfo', new THREE.BufferAttribute(ainfo, 3));
      asmU = { uT: { value: 0 }, uPR: prU };
      asm = new THREE.Points(asmGeo, additive(new THREE.ShaderMaterial({ uniforms: asmU, vertexShader: ASM_V, fragmentShader: DOT_F })));
      asm.frustumCulled = false; sLogo.add(asm);
      sLogo.visible = false; rig.add(sLogo);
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
    var streamU = { uCtrl: { value: ctrl }, uProg: { value: [0, 0, 0, 0, 0, 0] }, uSettle: { value: [0, 0, 0, 0, 0, 0] }, uCard: { value: cards }, uPR: prU };
    var streams = new THREE.Points(streamGeo, additive(new THREE.ShaderMaterial({ uniforms: streamU, vertexShader: STREAM_V, fragmentShader: STREAM_F })));
    streams.frustumCulled = false; streams.visible = false; rig.add(streams);
    var filU = { uCtrl: streamU.uCtrl, uProg: streamU.uProg, uSettle: streamU.uSettle, uTime: coreU.uTime, uOp: { value: 0 } };
    var FN = small ? 36 : 56, fpos = new Float32Array(6 * 2 * FN * 2 * 3), fU = new Float32Array(6 * 2 * FN * 2), fS = new Float32Array(6 * 2 * FN * 2), fK = new Float32Array(6 * 2 * FN * 2);
    for (var fs = 0, fv = 0; fs < 6; fs++) for (var fk = 0; fk < 2; fk++) for (var fj = 0; fj < FN; fj++) for (var fe = 0; fe < 2; fe++, fv++) { fU[fv] = (fj + fe) / FN; fS[fv] = fs; fK[fv] = fk; }
    var filGeo = new THREE.BufferGeometry();
    filGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3)); filGeo.setAttribute('aU', new THREE.BufferAttribute(fU, 1)); filGeo.setAttribute('aStream', new THREE.BufferAttribute(fS, 1)); filGeo.setAttribute('aK', new THREE.BufferAttribute(fK, 1));
    var fil = new THREE.LineSegments(filGeo, additive(new THREE.ShaderMaterial({ uniforms: filU, vertexShader: FIL_V, fragmentShader: FIL_F })));
    fil.frustumCulled = false; fil.visible = false; rig.add(fil);

    /* ── the explosion's destinations, from the camera's real frustum ──
       At layout time we read the camera's world right / up / forward, size the visible rectangle at the distance the camera will keep
       a moment after the bang, and give every piece a target spread over that whole rectangle (a Halton sequence, so the coverage is even
       and nothing piles up in the middle) at a depth from the foreground to the background. Pieces then travel from their real origin to it. */
    var BX = { dist: 9, hw: 3, hh: 2, shockR: 26 };
    var refCam = new THREE.PerspectiveCamera(35, 1, 0.1, 400), bR = new THREE.Vector3(), bU = new THREE.Vector3(), bF = new THREE.Vector3(), bT = new THREE.Vector3(), bO = new THREE.Vector3(), bD = new THREE.Vector3();
    function halton(i, b) { var f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
    function screenTarget(i, out) {
      var nx, ny;
      if (i % 5 === 0) { var rr = Math.sqrt(Math.random()), an = Math.random() * 6.2832; nx = Math.cos(an) * rr; ny = Math.sin(an) * rr; }   // a minority stay near the core
      else { nx = (halton(i + 1, 2) * 2 - 1) * 1.65; ny = (halton(i + 1, 3) * 2 - 1) * 1.65; }                                           // the rest cover the frame, 65% past its edges
      var zd = (Math.pow(Math.random(), 1.15) * 1.45 - 0.5) * BX.dist, k = (BX.dist + zd) / BX.dist;                                       // -0.5..+0.95 of the distance: foreground to background
      return out.copy(bO).addScaledVector(bF, zd).addScaledVector(bR, nx * BX.hw * k).addScaledVector(bU, ny * BX.hh * k);
    }
    function seedExplosion() {
      var tRef = BANG + 1.4, z = baseZ(tRef), el = mix(0.2, L.el, sm(seg(tRef, CAM_A, BANG + 2.55)));
      refCam.fov = camera.fov; refCam.aspect = camera.aspect; refCam.updateProjectionMatrix();
      refCam.position.set(0, z * Math.sin(el), z * Math.cos(el)); refCam.lookAt(0, 0, 0); refCam.updateMatrixWorld(true);
      refCam.matrixWorld.extractBasis(bR, bU, bF); bF.negate();
      BX.dist = z; BX.hh = Math.tan(refCam.fov * Math.PI / 360) * z; BX.hw = BX.hh * refCam.aspect; BX.shockR = Math.max(BX.hw, BX.hh) * 2.6;
      var i;
      for (i = 0; i < BN; i++) {
        screenTarget(i, bT); var len = bT.length(); bD.copy(bT).divideScalar(len || 1);
        bdir[i * 3] = bD.x; bdir[i * 3 + 1] = bD.y; bdir[i * 3 + 2] = bD.z; var ly = i % 10; breach[i] = len * (ly < 3 ? 0.5 + Math.random() * 0.25 : (ly < 7 ? 0.85 + Math.random() * 0.4 : 1.25 + Math.random() * 0.5));   // dense inner plasma, mid-radius fragments, wide outer ejecta
      }
      burstGeo.attributes.aDir.needsUpdate = true; burstGeo.attributes.aReach.needsUpdate = true;
      for (i = 0; i < SN; i++) {
        screenTarget(i * 3 + 1, bT); var sl = bT.length(); bD.copy(bT).divideScalar(sl || 1);
        for (var e = 0; e < 2; e++) { var o = (i * 2 + e) * 3; sdir[o] = bD.x; sdir[o + 1] = bD.y; sdir[o + 2] = bD.z; sreach[i * 2 + e] = sl * (0.8 + (sseed[o] * 0.6)); }
      }
      streakGeo.attributes.aDir.needsUpdate = true; streakGeo.attributes.aReach.needsUpdate = true;
      for (i = 0; i < CN; i++) {   // core debris: out from the core surface to its own target
        var F = frag[i]; screenTarget(i * 7 + 2, bT); var fl = bT.length(); F.d.copy(bT).divideScalar(fl || 1); F.sp = fl * 1.6 * (0.5 + Math.random() * 0.55);
      }
      // ring debris: targets outside the frame the camera has while the pieces leave (about 2.2 s after the release)
      var t2 = BANG + 2.2, z2 = baseZ(t2), el2 = mix(0.2, L.el, sm(seg(t2, CAM_A, BANG + 2.55)));
      refCam.position.set(0, z2 * Math.sin(el2), z2 * Math.cos(el2)); refCam.lookAt(0, 0, 0); refCam.updateMatrixWorld(true);
      refCam.matrixWorld.extractBasis(RX.R, RX.U, RX.F); RX.F.negate();
      RX.dist = z2; RX.hh = Math.tan(refCam.fov * Math.PI / 360) * z2; RX.hw = RX.hh * refCam.aspect;
      retargetPieces();
    }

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
      camera.fov = probe.fov = fov; camera.aspect = probe.aspect = L.W / L.H; L.dirtyProj = true;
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
      seedExplosion();
    }

    /* ── the camera: a real dolly through the scene, never a scale ── */
    var shk = new THREE.Vector3(), upNow = 0, upEnd = -1, camOx = -1e9, camOy = -1e9, camRes = { ox: 0, oy: 0, z: 0 };
    function baseZ(t) {
      if (t < CAM_A) return 17 - 0.5 * sm(seg(t, 1.0, CAM_A));   // eased, so the velocity is continuous into the next leg
      if (t < CAM_B) return mix(16.5, 8.4, eio(seg(t, CAM_A, CAM_B)));
      if (t < BANG + 0.45) return mix(8.4, 6.7, sm(seg(t, CAM_B, BANG + 0.45)));   // the close framing is reached as the core releases
      return Math.exp(mix(Math.log(6.7), Math.log(L.zF), eio(seg(t, BANG + 0.45, BANG + 3.15))));
    }
    function placeCamera(t, ptr) {
      var z = baseZ(t);
      var a = t - BANG, impact = a > 0 ? (1 - Math.exp(-a * 40)) * Math.exp(-a * 3.8) : 0;   // a hard but not instantaneous kick, then a smooth recoil
      var instab = t < BANG ? sm(seg(t, INS0, BANG)) : 0;
      z += impact * 0.5 * (z / 6.7);
      var antC = a > 0 ? 0 : sm(seg(t, BANG - 0.65, BANG - 0.04));
      z -= 0.2 * antC * antC;                                   // anticipation: the camera leans in as the core draws itself together
      var amp = 0.006 * instab * instab;
      shk.set(Math.sin(t * 63.0) * Math.sin(t * 17.7) * amp, Math.sin(t * 55.0 + 1.3) * Math.cos(t * 25.5) * amp, 0);
      if (a > 0) { var ring = 0.05 * Math.exp(-a * 6.0) * (1 - Math.exp(-a * 60)); shk.x += Math.sin(a * 42 + 0.4) * ring; shk.y += Math.sin(a * 31 + 2.0) * ring * 0.8; }   // a short damped oscillation, not a rattle
      var pull = eio(seg(t, BANG + 0.45, BANG + 3.15));
      var el = mix(0.2, L.el, sm(seg(t, CAM_A, BANG + 2.55)));
      var fin = sm(seg(t, 13.5 + D, END));
      camera.position.set(shk.x + Math.sin(t * 0.13) * 0.25 * (1 - pull) + ptr.x * 0.15 + Math.sin(upNow * 0.17) * 0.3 * fin, z * Math.sin(el) + shk.y + Math.cos(upNow * 0.13) * 0.14 * fin, z * Math.cos(el));
      camera.lookAt(0, 0, 0);
      // a slow roll that tightens with the instability, and one damped roll as the blast hits (the camera is a physical body being shoved)
      var roll = 0.011 * instab * Math.sin(t * 0.9 + 0.7) + (a > 0 ? 0.034 * Math.exp(-a * 2.1) * Math.sin(a * 4.6 + 0.5) * (1 - Math.exp(-a * 30)) : 0);
      if (roll) camera.rotateZ(roll);
      var off = eio(seg(t, BANG + 0.55, BANG + 3.15));
      var ox = mix(L.ix, L.fx, off), oy = mix(L.iy, L.fy, off);
      // the projection only changes while the view offset slides, or when the layout changed: otherwise it is left alone
      if (L.dirtyProj || Math.abs(ox - camOx) > 0.01 || Math.abs(oy - camOy) > 0.01) {
        camera.setViewOffset(L.W, L.H, -(ox - L.W / 2), -(oy - L.H / 2), L.W, L.H);
        camera.updateProjectionMatrix(); camOx = ox; camOy = oy; L.dirtyProj = false;
      }
      camRes.ox = ox; camRes.oy = oy; camRes.z = z;
      return camRes;
    }

    /* ── frame update: everything is a function of t ── */
    var flowAcc = 0;
    var st = { spin: 1, rot: 0, flash: 0, lift: 0, bg: 0.1, cx: 0, cy: 0, vis: true };
    function update(t, uptime, dt, ptr, scroll) {
      var a = t - BANG;
      var light = sm(seg(t, 0.7, 2.0)), awake = sm(seg(t, 1.5, 3.0)), instab = sm(seg(t, INS0, BANG)), comp = a > 0 ? 0 : sm(seg(t, COMP0, BANG));
      // organic pulse: three incommensurate waves whose rate climbs with the instability
      var ph = 2.0 * t + 4.5 * instab * t;
      var pulse = 0.5 + 0.28 * Math.sin(ph) + 0.14 * Math.sin(ph * 1.73 + 1.1) + 0.08 * Math.sin(ph * 2.9 + 2.3);
      var calm = a > 0 ? Math.exp(-a * 0.9) : 0;
      // pressure surges: irregular, ever stronger spasms (never a steady beat) as the core fights its own containment, then a last held breath before the release
      var surge = a > 0 ? 0 : Math.pow(Math.max(0, Math.sin(5.1 * t + 2.0 * Math.sin(1.3 * t))), 4) * instab * instab;
      var ant = a > 0 ? 0 : sm(seg(t, BANG - 0.65, BANG - 0.04));
      var energy = (awake * (0.5 + 0.5 * pulse) * (0.55 + 0.6 * instab) + comp * 0.9 + 0.4 * surge + 0.45 * ant) * (a > 0 ? 0 : 1) + (a > 0 ? 0.5 + 0.2 * pulse + calm * 1.0 : 0);
      var radius = (0.04 + 0.96 * awake) * (1 + 0.05 * (pulse - 0.5) + 0.045 * surge) * (1 - 0.3 * comp - 0.09 * ant) * (a > 0 ? 1 + 0.06 * calm : 1);   // anticipation: the core draws in on itself an instant before it lets go
      var vibe = (0.004 + 0.045 * instab * instab) * (t < BANG ? 1 : 0);
      core.position.set(Math.sin(t * 43) * vibe, Math.cos(t * 37) * vibe, Math.sin(t * 29) * vibe * 0.5);
      core.scale.setScalar(Math.max(radius, 0.0001)); upNow = uptime;
      core.visible = awake > 0.01 && t < BANG + 0.24;
      if (a > 0) core.scale.setScalar(radius * (1 + 0.3 * sm(seg(a, 0, 0.22))));   // pressure release: the body swells as it burns away
      // multi-axis rotation: three independent rates that quicken with the energy, never a single spin
      var cw = warp(t);
      var cwc = cw + 1.5 * Math.pow(seg(t, BANG - 4.0, BANG), 2);   // extra spin-up through the energy build
      core.rotation.set(0.62 * cwc + 0.32 * Math.sin(0.8 * t), 0.98 * cwc + 0.25 * Math.sin(0.55 * t + 1.2), 0.37 * cwc + 0.28 * Math.sin(0.43 * t + 2.4));
      // burst envelope: snaps on at impact, expands with the shockwave and is gone within ~0.7s
      var cageA = a > 0 ? smWin2(a) * Math.exp(-a * 5.5) * (1 - sm(seg(a, 0.4, 0.75))) : 0;
      cage.visible = cageA > 0.01;
      if (cage.visible) {
        cage.rotation.set(-0.5 * cw - a * 2.2, 0.34 * cw + 0.6 + a * 3.1, -0.21 * cw);
        cage.scale.setScalar(0.9 + a * 4.2);
        cageMat.color.setRGB(0.8 * cageA, 0.6 * cageA, 1.0 * cageA);
      }
      // formation: the inner source glows first; buildup: skin, bands and membrane answer the energy; instability: everything brightens and tightens
      // The currents run on their own accumulated clock, so they speed up with the build and the instability without any jump in phase.
      flowAcc += dt * (0.8 + 1.1 * Math.min(energy, 1.4) * awake + 2.0 * instab);   // dt is real elapsed time (bounded by the scheduler), so the flow keeps its pace through a dropped frame
      coreU.uFlow.value = flowAcc;
      coreU.uDef.value = sm(seg(t, 2.4, 8.0));                       // the body's deformation starts almost imperceptibly and deepens with the build
      coreU.uRel.value = a > 0 ? sm(clamp(a / 0.22, 0, 1)) : 0;      // at the bang the plasma burns away from the cool regions first, so the energy leaves from within
      innerU.uI.value = (light * 0.5 + awake * (0.4 + 1.0 * Math.min(energy, 1.6)) + comp * 0.9 + instab * 0.35 + (a > 0 ? 3.4 * (1 - sm(clamp(a / 0.2, 0, 1))) : 0)) * (1 + (0.12 * instab + 0.08) * (pulse - 0.5));
      coreU.uNuc.value = clamp(innerU.uI.value / 2.2, 0, 1.5);   // the surface reads the nucleus' output, so heat and colour stay one system
      var rel = a > 0 ? sm(clamp(a / 0.2, 0, 1)) : 0; inner.scale.setScalar(1 + 0.9 * rel);   // the interior light erupts outward to the surface
      // the decorative layers stay quiet: the body is the subject
      shellU.uA.value = (0.1 + 0.15 * Math.min(energy, 1.5) + 0.1 * instab) * awake * (1 - comp * 0.3);
      shellU.uBand.value = 0.25 + 0.35 * Math.min(energy, 1.2) + 0.25 * instab;
      memU.uA.value = (0.05 + 0.1 * Math.min(energy, 1.5) + 0.08 * instab) * awake;
      var fa = (0.1 + 0.18 * Math.min(energy, 1.4)) * awake * (a > 0 ? 0 : 1);
      fieldMat.color.setRGB(0.5 * fa, 0.36 * fa, 0.95 * fa);
      fields[0].rotation.set(1.05 + 0.2 * Math.sin(t * 0.31), t * 0.22 + cw * 0.08, 0.3); fields[1].rotation.set(0.3, -t * 0.17 - cw * 0.06, 1.1 + 0.2 * Math.cos(t * 0.27));
      coreU.uTime.value = uptime; coreU.uEnergy.value = energy; coreU.uInstab.value = a > 0 ? instab * calm : instab; coreU.uCompress.value = comp;
      coreLight.intensity = (energy * 8.5 + light * 0.4) * (t < 3 ? awake : 1);
      // halo
      haloU.uI.value = (light * 0.35 + awake * (0.5 + 0.8 * energy) + (a > 0 ? calm * 0.8 : 0)) * (1 + 0.15 * (pulse - 0.5)) * (a > 0 ? 1 : 0.55);   // quieter before the bang so the body, not a halo, leads
      halo.scale.setScalar(1.2 + 3.4 * awake + 1.4 * Math.min(energy, 1.4));
      hazeU.uI.value = (0.1 * awake + 0.22 * energy) * (1 + (a > 0 ? calm * 1.2 : 0));
      // rings, filaments, particles
      var tR = t;
      if (t >= END - 0.001) { if (upEnd < 0) upEnd = uptime; tR = END + (uptime - upEnd); } else upEnd = -1;   // the profile continues past END, so the hand-over to the idle rotation has no jump
      updateRings(t, a > 0 ? 0 : instab, energy, tR);
      updateArcs(t, a > 0 ? 0 : clamp((instab - 0.25) * 1.6, 0, 1) * (1 - comp * 0.5));
      var bgSpin = 0.12 * prof(tR, M_BG) + 0.6 * out3(seg(tR - BANG, 0, 0.6)); dustU.uSpin.value = bgSpin; st.spin = prof(tR, M_SPIN); st.rot = bgSpin * 28.6;   // the same profile as the rings, plus a short rotational impulse at the release; st.rot (deg) turns the CSS glow layers
       haze.rotation.z = bgSpin * 0.12; halo.rotation.z = -bgSpin * 0.08;   // the starfield and the haze turn with the build-up and into the burst
      dustU.uAttract.value = a > 0 ? 0 : sm(seg(t, 2.4, BANG - 0.25)); dustU.uVis.value = 0.12 + 0.88 * sm(seg(t, 0.2, 2.5)); dustU.uAge.value = a;
      // explosion
      var bv = a > 0 && a < 9;
      if (burst.visible !== bv) burst.visible = streaks.visible = bv;
      burstU.uAge.value = streakU.uAge.value = a;
      for (var si2 = 0; si2 < 3; si2++) {
        var sc = SHK[si2], age = a - sc[4], show = age > 0 && age < 6, m = shocks[si2];
        if (m.visible !== show) m.visible = show;
        if (!show) continue;
        m.scale.setScalar(1 + BX.shockR * sc[0] * (1 - Math.exp(-age * sc[1])));
        shockU[si2].uA.value = sc[2] * Math.exp(-age * sc[3]) * smWin(age);
      }
      updatePieces(a);
      updateFrags(a);
      // the S: outlined in light after the core has burst, then built solid along the outline, then alive
      if (sMesh) {
        var d = seg(t, 10.1 + D, 12.0 + D), build = seg(t, 11.0 + D, 13.2 + D), fin2 = sm(seg(t, 13.2 + D, 15.4 + D));
        traceU.uDraw.value = out3(d) * 1.02;
        traceU.uOp.value = (t < 10.1 + D ? 0 : (t < 12.6 + D ? sm(seg(t, 10.1 + D, 10.7 + D)) : mix(1, 0.0, sm(seg(t, 12.6 + D, 14.2 + D)))));
        trace.visible = traceU.uOp.value > 0.005;
        sU.uClip.value = mix(sYmin - 0.1, sYmax + 0.2, eio(build));
        sU.uEnergy.value = mix(1.1, 0.5, sm(seg(t, 11.4 + D, 14.2 + D))) * (1 + 0.16 * Math.sin(uptime * 1.4) * fin2) + 0.12 * (a > 0 ? Math.exp(-a * 0.5) : 0);
        sLogo.visible = t > 9.8 + D;
        asmU.uT.value = t; asm.visible = t < 13.9 + D;
        var settle = 1 - sm(seg(t, 11.0 + D, 13.6 + D));
        sLogo.scale.setScalar(mix(1, 0.86, settle));
        sLogo.rotation.set(0.12 * Math.sin(uptime * 0.21 + 1) * fin2, -1.7 * settle + 0.34 * Math.sin(uptime * 0.31) * fin2, 0.05 * Math.sin(uptime * 0.17) * fin2);
        sLogo.position.set(0, 0.06 * Math.sin(uptime * 0.6) * fin2, 0);
      }
      // streams
      var any = false;
      for (var i = 0; i < 6; i++) {
        var s0 = 10.2 + D + 0.4 * i, h = out3(seg(t, s0, s0 + 2.0)), se = seg(t, s0 + 1.8, s0 + 3.3);
        streamU.uProg.value[i] = h; streamU.uSettle.value[i] = se; if (h > 0 && se < 1) any = true;
      }
      streams.visible = any;
      filU.uOp.value = sm(seg(t, 10.2 + D, 10.9 + D)); fil.visible = t > 10.2 + D;
      // screen-space light: flash, bg lift
      st.flash = a > 0 ? Math.min(1, Math.exp(-Math.max(a - 0.05, 0) * 4.8) * smWin2(a)) * 0.92 : comp * comp * 0.2;
      st.lift = a > 0 ? Math.exp(-a * 0.55) * 0.55 + 0.45 : 0.35 * awake + 0.45 * instab * pulse * 0.4;
      st.bg = t >= 12.6 + D ? 1 : clamp(0.1 + 0.35 * awake + 0.2 * instab + (a > 0 ? 0.55 * Math.exp(-a * 0.6) + 0.55 * seg(t, 10.5 + D, 12.6 + D) : 0), 0, 1);
      // pointer and scroll settle the finished composition
      var fin = sm(seg(t, 13.5 + D, END));
      var kRig = 1 - Math.exp(-3.75 * dt);   // = 0.06 per frame at 60 Hz, now independent of the refresh rate
      rig.rotation.y += ((ptr.x * 0.16 * fin) - rig.rotation.y) * kRig; rig.rotation.x += ((ptr.y * 0.1 * fin) - rig.rotation.x) * kRig;
      var cam = placeCamera(t, ptr);
      st.cx = cam.ox; st.cy = cam.oy;
      return st;
    }
    function smWin(x) { return sm(clamp(x / 0.12, 0, 1)); }
    function smWin2(x) { return sm(clamp(x / 0.06, 0, 1)); }

    /* resolution is the first thing the quality manager trades: everything that is sized in device pixels follows it */
    function setPR(p) { PR = p; prU.value = p; renderer.setPixelRatio(p); renderer.setSize(L.W, L.H, false); }
    /* the last resort once resolution has bottomed out: thin the point clouds (draw ranges only, no buffer or shader changes) */
    function setDensity(k) { dustGeo.setDrawRange(0, Math.round(DN * k)); burstGeo.setDrawRange(0, Math.round(BN * k)); }
    /* Precompile every program and upload every buffer before the first visible frame. Objects that start hidden (explosion, streams, the S, rings)
       are made visible for the warm-up and drawn once into a 16px target, so nothing compiles or uploads while the cinematic plays. */
    function warm() {
      var hidden = [], t0 = performance.now();
      rig.traverse(function (o) { if (!o.visible) { hidden.push(o); o.visible = true; } });
      var go = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
      return go.catch(function () {}).then(function () {
        try {
          renderer.setPixelRatio(1); renderer.setSize(16, 16, false); renderer.render(scene, camera);
          renderer.getContext().finish();
        } catch (e) {}
        for (var i = 0; i < hidden.length; i++) hidden[i].visible = false;
        renderer.setPixelRatio(PR); renderer.setSize(L.W, L.H, false);
        return performance.now() - t0;
      });
    }

    return {
      renderer: renderer, layout: layout, update: update, st: st, L: L, setPR: setPR, setDensity: setDensity, warm: warm, info: renderer.info,
      render: function () { renderer.render(scene, camera); },
      dispose: function () {
        scene.traverse(function (o) { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(function (m) { m.dispose(); }); });
        brushed.dispose(); envTarget.dispose(); renderer.dispose();
      }
    };
  }

  /* ───────────────────────── the HTML layers ───────────────────────── */
  /* Each service builds its own artwork. The overlay (.sv-build) holds that service's vocabulary; the timeline draws it,
     then opens the real work beneath it. Every builder returns the time at which its artwork is fully open. */
  function el(parent, cls, html) { var e = document.createElement('i'); e.className = cls; if (html) e.innerHTML = html; parent.appendChild(e); return e; }
  function svgIn(parent, vb, body) {
    parent.insertAdjacentHTML('beforeend', '<svg viewBox="' + vb + '" preserveAspectRatio="none" focusable="false">' + body + '</svg>');
    return $$('svg *', parent).filter(function (n) { return n.tagName !== 'svg'; });
  }
  var P1 = function (d, c) { return '<path pathLength="1" ' + (c ? 'class="' + c + '" ' : '') + 'd="' + d + '"/>'; };
  function draw(t, nodesList, at, dur, gap, rest) {
    t.set(nodesList, { strokeDasharray: 1 }, 0);
    t.fromTo(nodesList, { opacity: 1, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0, duration: dur, ease: 'power2.inOut', stagger: gap, immediateRender: false }, at);
    if (rest !== undefined) t.to(nodesList, { opacity: rest, duration: 0.8, ease: 'power2.out' }, at + dur + gap * nodesList.length);
  }
  var BUILD = {
    /* geometric composition: construction lines, three slanted colour planes and a typographic mark, then the poster opens through a mask */
    graphic: function (t, art, card, b, T) {
      var ln = svgIn(b, '0 0 100 133', P1('M6 6H94V127H6Z') + P1('M68 24A20 20 0 1 1 67.9 24', 'v') + P1('M6 100H94') + P1('M6 127L94 6', 'v') + P1('M22 22V38M14 30H30'));
      var pl = [el(b, 'pl p1'), el(b, 'pl p2'), el(b, 'pl p3')], tx = el(b, 't', 'Aa');
      draw(t, ln, T, 0.9, 0.07, 0.3);
      pl.forEach(function (p, k) { t.fromTo(p, { opacity: 0, x: [-50, 60, -30][k], y: [-30, 20, 50][k], rotation: [-8, 6, -4][k] }, { opacity: 1, x: 0, y: 0, rotation: [-2, 3, -1][k], duration: 1.0, ease: 'expo.out', immediateRender: false }, T + 0.1 + k * 0.14); });
      t.fromTo(tx, { opacity: 1, clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.7, ease: 'power3.out', immediateRender: false }, T + 0.45);
      t.fromTo(card, { autoAlpha: 0, clipPath: 'inset(100% 0 0 0)' }, { autoAlpha: 1, clipPath: 'inset(0% 0 0 0)', duration: 1.0, ease: 'power3.inOut', immediateRender: false }, T + 0.75);
      t.to(pl.concat(tx), { opacity: 0, duration: 0.7, ease: 'power2.out', stagger: 0.05 }, T + 1.3);
      return T + 1.9;
    },
    /* interface layers: a wireframe, a grid and a scanline that reads the page open from the top */
    web: function (t, art, card, b, T) {
      var gr = el(b, 'gr');
      var ln = svgIn(b, '0 0 160 100', P1('M1 1H159V99H1Z') + P1('M1 12H159') + P1('M8 6H30M120 6H152') + P1('M8 20H98V70H8Z', 'v') + P1('M106 20H152V44H106Z') + P1('M106 48H152V70H106Z') + P1('M8 76H48V94H8ZM56 76H96V94H56ZM104 76H152V94H104Z'));
      var sc = el(b, 'scan');
      draw(t, ln, T, 0.9, 0.06, 0.25);
      t.fromTo(gr, { opacity: 0 }, { opacity: 0.8, duration: 0.5, immediateRender: false }, T + 0.1);
      t.fromTo(card, { autoAlpha: 1, clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.2, ease: 'power2.inOut', immediateRender: false }, T + 0.55);
      t.fromTo(sc, { opacity: 1, top: '0%' }, { top: '100%', duration: 1.2, ease: 'power2.inOut', immediateRender: false }, T + 0.55);
      t.to(sc, { opacity: 0, duration: 0.3 }, T + 1.8).to([gr].concat(ln), { opacity: 0, duration: 0.8 }, T + 1.5);
      return T + 2.0;
    },
    /* a dimensional device: the outline draws, interface components arrive in depth, the screen lights from the middle */
    app: function (t, art, card, b, T) {
      var ln = svgIn(b, '0 0 50 105', P1('M9 1H41A8 8 0 0 1 49 9V96A8 8 0 0 1 41 104H9A8 8 0 0 1 1 96V9A8 8 0 0 1 9 1Z') + P1('M18 5H32', 'v'));
      var gl = el(b, 'glow'), cm = [el(b, 'cmp c1'), el(b, 'cmp c2'), el(b, 'cmp c3')];
      draw(t, ln, T, 0.9, 0.15, 0.35);
      t.fromTo(gl, { opacity: 0, scale: 0.3 }, { opacity: 0.9, scale: 1, duration: 0.9, ease: 'power2.out', immediateRender: false }, T + 0.2);
      cm.forEach(function (c, k) { t.fromTo(c, { opacity: 0, x: [-30, 34, -22][k], z: 140, rotationY: [50, -50, 40][k], transformPerspective: 500 }, { opacity: 1, x: 0, z: 0, rotationY: 0, duration: 0.9, ease: 'expo.out', immediateRender: false }, T + 0.3 + k * 0.14); });
      t.fromTo(card, { autoAlpha: 1, clipPath: 'inset(50% 0 50% 0)' }, { clipPath: 'inset(0% 0 0% 0)', duration: 1.1, ease: 'power3.inOut', immediateRender: false }, T + 0.8);
      t.to(cm.concat(gl), { opacity: 0, duration: 0.6, stagger: 0.04 }, T + 1.4);
      return T + 2.0;
    },
    /* a cinematic frame: letterbox bars open, film frames flicker in along a timeline and a playhead sweeps the picture on */
    video: function (t, art, card, b, T) {
      var fr = [0, 1, 2, 3, 4].map(function (k) { var f = el(b, 'fr'); f.style.left = (3 + k * 19.5) + '%'; f.style.backgroundPosition = (k * 25) + '% 50%'; return f; });
      var tk = el(b, 'tk'), ph = el(b, 'ph'), b1 = el(b, 'bar b1'), b2 = el(b, 'bar b2');
      t.fromTo([b1, b2], { opacity: 1, scaleY: 1 }, { scaleY: 0, duration: 0.8, ease: 'power3.inOut', immediateRender: false }, T + 1.1);
      t.fromTo(fr, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.35, stagger: 0.09, ease: 'power2.out', immediateRender: false }, T + 0.15);
      t.fromTo(tk, { opacity: 0, scaleX: 0, transformOrigin: '0 50%' }, { opacity: 1, scaleX: 1, duration: 0.7, immediateRender: false }, T + 0.1);
      t.fromTo(ph, { opacity: 1, left: '0%' }, { left: '100%', duration: 1.1, ease: 'power2.inOut', immediateRender: false }, T + 0.5);
      t.fromTo(card, { autoAlpha: 1, clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 1.1, ease: 'power2.inOut', immediateRender: false }, T + 0.5);
      t.to(fr.concat([tk, ph, b1, b2]), { opacity: 0, duration: 0.6, stagger: 0.03 }, T + 1.3);
      return T + 1.9;
    },
    /* atmosphere: volumetric light blooms, a blurred ghost of the shot and drifting particles resolve into the frame */
    vfx: function (t, art, card, b, T) {
      var gh = el(b, 'gh'), bl = [[8, 10, 50, 60], [42, 4, 56, 62], [20, 36, 60, 62], [50, 40, 46, 56]].map(function (r) { var e = el(b, 'bl'); e.style.cssText = 'left:' + r[0] + '%;top:' + r[1] + '%;width:' + r[2] + '%;height:' + r[3] + '%'; return e; });
      var dt = []; for (var k = 0; k < 9; k++) { var d = el(b, 'dt'); d.style.left = (8 + (k * 37) % 84) + '%'; d.style.top = (10 + (k * 53) % 76) + '%'; dt.push(d); }
      t.fromTo(gh, { opacity: 0, scale: 1.25 }, { opacity: 0.7, scale: 1, duration: 1.2, ease: 'power2.out', immediateRender: false }, T);
      bl.forEach(function (e, i) { t.fromTo(e, { opacity: 0, scale: 0.2 }, { opacity: 0.95, scale: 1.5, duration: 1.3, ease: 'power2.out', immediateRender: false }, T + i * 0.12); });
      t.fromTo(dt, { opacity: 0, y: 14 }, { opacity: 1, y: -10, duration: 1.3, stagger: 0.07, ease: 'power1.out', immediateRender: false }, T + 0.2);
      t.fromTo(card, { autoAlpha: 1, '--r': '0%', scale: 1.1 }, { '--r': '100%', scale: 1, duration: 1.8, ease: 'power2.out', immediateRender: false }, T + 0.25);
      t.to(bl.concat(dt, [gh]), { opacity: 0, duration: 0.9, ease: 'power2.in' }, T + 1.2);
      return T + 2.1;
    },
    /* dimensional fragments: six facets fly in from different depths and assemble the frame, then swap to the clean image */
    '3d': function (t, art, card, b, T) {
      var ti = []; for (var k = 0; k < 6; k++) { var f = el(b, 'tl'), c = k % 3, r = (k / 3) | 0; f.style.cssText = 'left:' + c * 33.33 + '%;top:' + r * 50 + '%;background-position:' + c * 50 + '% ' + r * 100 + '%'; ti.push(f); }
      var rnd = [[-1, -1, 1], [1, -1, -1], [-1, 1, -1], [1, 1, 1], [0, -1, 1], [-1, 0, -1]];
      ti.forEach(function (f, k) {
        t.fromTo(f, { opacity: 0, x: rnd[k][0] * 190, y: rnd[k][1] * 130, z: rnd[k][2] * 260, rotationX: rnd[k][1] * 110, rotationY: -rnd[k][0] * 100, transformPerspective: 700 },
          { opacity: 1, x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, duration: 1.3, ease: 'expo.out', immediateRender: false }, T + k * 0.1);
      });
      t.fromTo(card, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01, immediateRender: false }, T + 1.5);
      t.to(ti, { opacity: 0, duration: 0.5, ease: 'power2.out', stagger: 0.03 }, T + 1.55);
      return T + 2.1;
    }
  };

  /* connectors and node light: the orbit is a 0..100 box shared with the nodes, the spark and the core */
  var lit = -1, hovered = -1, at = [], len = 0;
  var nodePts = nodes.map(function (n) { return [parseFloat(n.style.left), parseFloat(n.style.top)]; });
  function measureNodes() {
    if (!line) return;
    len = line.getTotalLength(); at = [];
    nodes.forEach(function (n, k) {
      var best = 0, bd = 1e9;
      for (var i = 0; i <= 240; i++) { var p = line.getPointAtLength(len * i / 240), d = Math.hypot(p.x - nodePts[k][0], p.y - nodePts[k][1]); if (d < bd) { bd = d; best = i / 240; } }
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
  var sparkBox = { w: 0, h: 0 };
  function refreshSpark() { var par = spark && spark.offsetParent; if (par) { sparkBox.w = par.clientWidth; sparkBox.h = par.clientHeight; } lastPlaceKey = ''; }
  function place(f) {
    if (!line || !len) return;
    var p = line.getPointAtLength((((f % 1) + 1) % 1) * len);
    if (!sparkBox.w) refreshSpark();
    var kx = (p.x * sparkBox.w / 100).toFixed(1), ky = (p.y * sparkBox.h / 100).toFixed(1);   // a compositor transform: moving the spark never triggers layout
    if (kx + ky !== lastPlaceKey) { lastPlaceKey = kx + ky; spark.style.transform = 'translate3d(' + kx + 'px,' + ky + 'px,0)'; }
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

  /* ───────────────────────── controller ─────────────────────────
     ONE scheduler drives the WebGL scene. It rides GSAP's ticker (a single requestAnimationFrame for the whole page), which updates the master timeline
     and Lenis first, so a frame always renders the time the DOM layers were just given: no second clock, no one-frame lag between canvas and HTML.
     Three states: CINEMATIC (every frame, quality managed), IDLE (finished hero: ~30 fps, full rate while the pointer or scroll is active),
     and ASLEEP (offscreen, hidden tab, or a still frame already drawn: no callback is registered at all). */
  var gen = null, tl = null, playing = false, seen = true, ptr = { x: 0, y: 0 }, ptrT = { x: 0, y: 0 }, scrollP = 0, uptime = 0, lastNow = 0;
  var qt = null, liveLoop = true, lastPlaceKey = '';
  var bgEl = $('.sv-bg', hero), bgGlow = $('.sv-bg-glow', hero), bgBounce = $('.sv-bg-bounce', hero);
  var DEBUG = /[?&]gdebug\b/.test(location.search);
  var IDLE_MS = 1000 / 30 - 4;
  var sched = { on: false, ticker: !!(window.gsap && gsap.ticker), raf: 0, lastTick: 0, lastRender: 0, dirty: false, layoutDirty: false, layoutAt: 0, boostUntil: 0, lastSP: 0, fullRate: true, refresh: 1000 / 60, iv: [], ivN: 0, settle: 0 };
  var armed = false;   // nothing is scheduled until the warm-up has finished and the intro (or the finished state) has been set up
  var qm = null;       // the quality manager: a ladder of pixel ratios with hysteresis
  var perf = { on: DEBUG, dts: [], cpu: [], progs: [], gpu: [], renders: 0, ticks: 0, compileMs: 0, steps: [] };

  function wake() {
    if (!gen || !armed || sched.on || !seen || document.hidden) return;
    sched.on = true; sched.lastTick = lastNow = performance.now(); sched.settle = 3;
    if (sched.ticker) gsap.ticker.add(tick); else sched.raf = requestAnimationFrame(rafTick);
  }
  function sleep() {
    if (!sched.on) return;
    sched.on = false;
    if (sched.ticker) gsap.ticker.remove(tick); else { cancelAnimationFrame(sched.raf); sched.raf = 0; }
  }
  function rafTick() { sched.raf = 0; if (!sched.on) return; tick(); if (sched.on) sched.raf = requestAnimationFrame(rafTick); }
  function kick() { sched.dirty = true; wake(); }
  function boost(ms) { sched.boostUntil = Math.max(sched.boostUntil, performance.now() + ms); }

  function tick() {
    if (!gen) { sleep(); return; }
    var now = performance.now(), raw = now - sched.lastTick; sched.lastTick = now; perf.ticks++;
    // the display's real refresh interval: the median of recent ticks, never allowed to rise (a slow frame is not a slow display)
    sched.iv[sched.ivN++ % 30] = raw;
    if (sched.ivN >= 30 && sched.ivN % 30 === 0) { var m = sched.iv.slice().sort(function (a, b) { return a - b; })[15]; sched.refresh = clamp(sched.ivN === 30 ? m : Math.min(sched.refresh, m), 6.5, 34); }
    if (scrollP !== sched.lastSP) { sched.lastSP = scrollP; boost(500); }
    var idle = !playing && liveLoop, pending = sched.dirty || sched.layoutDirty || (qm && qm.pending >= 0);
    if (!playing && !liveLoop && !pending) { sleep(); return; }              // the still frame has been drawn
    if (idle && !pending) {
      var busy = now < sched.boostUntil || Math.abs(ptrT.x - ptr.x) > 0.002 || Math.abs(ptrT.y - ptr.y) > 0.002;
      sched.fullRate = busy;
      if (!busy && now - sched.lastRender < IDLE_MS) return;
    } else sched.fullRate = true;
    frame(now);
  }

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

  /* layout is queued by the observers and applied here, inside the frame, never synchronously from a callback */
  var fl = { on: false, o: -1, x: NaN, y: NaN, R: 0, k: 1 };
  function flashGeom(info) {
    var far = function (x, y) { return Math.hypot(Math.max(x, info.W - x), Math.max(y, info.H - y)); };
    fl.R = 0.7 * Math.max(far(info.ix, info.iy), far(info.fx, info.fy)); fl.k = 2 * fl.R / 256; fl.x = NaN; fl.o = -1;
  }
  function relayout(now) {
    var info = measure();
    gen.layout(info);   // the orbit nodes live in viewBox units, so measureNodes() is size-independent and runs once
    flashGeom(info);
    sched.layoutDirty = false; sched.layoutAt = now; sched.settle = 4; refreshSpark();
  }
  /* screen-space light: only opacity and a translate change per frame, on a small pre-rasterised gradient that is scaled once per layout */
  function paint(s) {
    var o = Math.round(s.flash * 250) / 250, on = o > 0.004;
    if (on !== fl.on) { fl.on = on; flash.classList.toggle('is-on', on); if (!on) { fl.o = -1; flash.style.opacity = 0; } }
    if (on) {
      if (o !== fl.o) { fl.o = o; flash.style.opacity = o; }
      if (!(Math.abs(s.cx - fl.x) <= 0.5 && Math.abs(s.cy - fl.y) <= 0.5)) { fl.x = s.cx; fl.y = s.cy; flash.style.transform = 'translate3d(' + (s.cx - fl.R).toFixed(1) + 'px,' + (s.cy - fl.R).toFixed(1) + 'px,0) scale(' + fl.k.toFixed(4) + ')'; }
    }
    paintRot(s.rot);
    var bg = Math.round(s.bg * 400) / 400;
    if (bg !== paint.bg && bgEl) { paint.bg = bg; bgEl.style.opacity = bg; }
  }
  paint.bg = -1; paint.rot = 1e9;
  /* the atmospheric glow layers turn with the rings (counter-rotating at a different rate); a compositor transform, written only when it moved by 0.1 degree */
  function paintRot(deg) {
    var r = Math.round(deg * 10) / 10;
    if (r === paint.rot) return;
    paint.rot = r;
    if (bgGlow) bgGlow.style.transform = 'rotate(' + r + 'deg)';
    if (bgBounce) bgBounce.style.transform = 'rotate(' + (-r * 1.3).toFixed(1) + 'deg)';
  }

  /* diagnostics only (?gdebug): GPU time per frame from a timer query, where the browser exposes one */
  var gq = { ext: null, gl: null, open: null, pend: [] };
  function gpuBegin() {
    if (gq.ext === null) { gq.gl = gen.renderer.getContext(); gq.ext = (gq.gl.getExtension && gq.gl.getExtension('EXT_disjoint_timer_query_webgl2')) || false; }
    if (!gq.ext) return;
    gq.open = gq.gl.createQuery(); gq.gl.beginQuery(gq.ext.TIME_ELAPSED_EXT, gq.open);
  }
  function gpuEnd() {
    if (!gq.ext || !gq.open) return;
    gq.gl.endQuery(gq.ext.TIME_ELAPSED_EXT); gq.pend.push([gq.open, clock.t]); gq.open = null;
    while (gq.pend.length) {
      var e = gq.pend[0];
      if (!gq.gl.getQueryParameter(e[0], gq.gl.QUERY_RESULT_AVAILABLE)) break;
      if (!gq.gl.getParameter(gq.ext.GPU_DISJOINT_EXT)) perf.gpu.push([+e[1].toFixed(2), +(gq.gl.getQueryParameter(e[0], gq.gl.QUERY_RESULT) / 1e6).toFixed(2)]);
      gq.gl.deleteQuery(e[0]); gq.pend.shift();
    }
  }

  function frame(now) {
    var t0 = perf.on ? performance.now() : 0;
    var dtR = clamp((now - lastNow) / 1000, 0, 0.25); lastNow = now; uptime += dtR;       // real elapsed time, bounded only against a resumed tab
    sched.dirty = false;
    if (qm && qm.pending >= 0) { qm.level = qm.pending; qm.pending = -1; gen.setPR(qm.ladder[qm.level]); gen.setDensity(qm.level >= qm.ladder.length - 1 && qm.ladder.length > 2 ? 0.7 : 1); sched.settle = 4; }
    if (sched.layoutDirty && (now - sched.layoutAt > 100 || !sched.layoutAt)) relayout(now);
    var kp = 1 - Math.exp(-3.1 * dtR);                                  // = 0.05 per frame at 60 Hz, now independent of the refresh rate
    ptr.x += (ptrT.x - ptr.x) * kp; ptr.y += (ptrT.y - ptr.y) * kp;
    var s = gen.update(clock.t, uptime, dtR, ptr, scrollP);
    paint(s);
    if (AU) AU.sync(clock.t, playing, tl ? tl.timeScale() : 1, s.spin);   // sound follows the same master time
    // the connector light travels the orbit once the composition exists
    if (clock.t > 14) { var k = (uptime * 0.04 + scrollP * 0.5); if (hovered >= 0) { place(at[hovered] || 0); } else place(k + (at[0] || 0)); }
    if (perf.on) gpuBegin(); gen.render(); if (perf.on) gpuEnd();
    sched.lastRender = now; perf.renders++;
    if (perf.on) { perf.dts.push(dtR * 1000); perf.cpu.push(performance.now() - t0); perf.progs.push(gen.info.programs.length); }
    adapt(now, dtR);
  }

  /* ── adaptive resolution: sustained lateness steps down one rung, long smooth stretches (finished hero only) step back up, and a rung that
        failed right after climbing is never tried again ── */
  function makeQuality(top, start) {
    var ladder = [];
    [1, 0.8, 0.64, 0.5].forEach(function (f) { var v = Math.round(Math.max(0.6, top * f) * 20) / 20; if (ladder.indexOf(v) < 0) ladder.push(v); });
    var lvl = 0; while (lvl < ladder.length - 1 && ladder[lvl] > start + 0.01) lvl++;
    return { ladder: ladder, level: lvl, pending: -1, bad: 0, good: 0, changedAt: 0, upAt: -1e9, floorLvl: 0 };
  }
  function adapt(now, dtR) {
    var q = qm; if (!q) return;
    if (sched.settle > 0) { sched.settle--; return; }
    var ms = dtR * 1000, tgt = sched.fullRate || playing ? sched.refresh : 1000 / 30, late = ms > tgt * 1.4 + 2;
    if (late) { q.bad += 1; q.good = 0; } else { q.bad = Math.max(0, q.bad - 0.34); q.good += ms; }
    if (q.bad >= 6 && now - q.changedAt > 1200) {
      if (q.level < q.ladder.length - 1) {
        if (now - q.upAt < 5000) q.floorLvl = q.level + 1;                     // it failed right after a climb: that rung is too heavy for this device
        q.pending = q.level + 1; perf.steps.push(['down', q.ladder[q.pending], Math.round(now)]);
      }
      q.bad = 0; q.good = 0; q.changedAt = now;
    } else if (!playing && q.level > q.floorLvl && q.good > 7000 && now - q.changedAt > 3000) {
      q.pending = q.level - 1; q.upAt = now; q.changedAt = now; q.good = 0; perf.steps.push(['up', q.ladder[q.pending], Math.round(now)]);
    }
  }

  /* The services never depend on the animation having run: this writes the finished state straight into the DOM,
     so a skipped, interrupted, failed or throttled intro can never leave an artwork, node or caption hidden. */
  function settleDom() {
    if (!window.gsap) return;
    arts.forEach(function (a) {
      ['--zin', '--rin', '--sin'].forEach(function (v) { a.style.removeProperty(v); });
      gsap.set(a, { autoAlpha: 1 });
      var c = $('.sv-card', a), cap = $('figcaption', a);
      gsap.set(c, { autoAlpha: 1, clipPath: 'none' }); c.style.removeProperty('--r');
      if (cap) gsap.set(cap, { autoAlpha: 1, y: 0 });
    });
    gsap.set(nodes.concat(spark ? [spark] : []), { autoAlpha: 1 });
    gsap.set($$('.sv-line, .sv-guide, .sv-trail', hero), { opacity: 1, strokeDashoffset: 0 });
    gsap.set($$('.sv-title, .sv-cta', hero), { autoAlpha: 1, y: 0 });
    gsap.set($$('.sv-title .mask > span', hero), { autoAlpha: 1, yPercent: 0 });
  }
  function finish() {
    playing = false;
    if (AU) AU.stop(2.4);   // the tail rings out; a skip has already cut it short
    settleDom();
    root.classList.remove('sv-gen');
    try { sessionStorage.setItem(STORE, '1'); } catch (e) {}
    if (skipBtn) { skipBtn.textContent = 'Replay intro'; skipBtn.setAttribute('aria-label', 'Replay the opening animation'); }
    hero.classList.add('is-done');
    armReveal();
  }

  function buildTimeline() {
    var q = function (s) { return $$(s, hero); };
    var t = gsap.timeline({ paused: true, onComplete: finish });
    t.to(clock, { t: END, duration: END, ease: 'none' }, 0);
    // connectors
    gsap.set(q('.sv-line, .sv-guide'), { strokeDasharray: 1, strokeDashoffset: 1 });
    t.fromTo(q('.sv-guide'), { opacity: 0, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', immediateRender: false }, 13.0 + D)
     .fromTo(q('.sv-trail'), { opacity: 0 }, { opacity: 1, duration: 1.6, immediateRender: false }, 13.6 + D)
     .fromTo(q('.sv-line'), { opacity: 0, strokeDashoffset: 1 }, { opacity: 1, strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', immediateRender: false }, 13.2 + D)
     .fromTo(nodes, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, stagger: 0.2, immediateRender: false }, 13.4 + D)
     .fromTo(spark, { opacity: 0 }, { opacity: 1, duration: 1, immediateRender: false }, 15 + D);
    // artworks: each stream arrives with its own filament, then the service builds its own artwork
    var rin = [16, -12, 20, -18, 10, -14], zin = [-160, 120, -200, 90, 150, -120];
    arts.forEach(function (art, i) {
      var kind = art.getAttribute('data-kind'), card = $('.sv-card', art), T = 10.2 + D + 0.4 * i + 1.55;
      var b = document.createElement('div'); b.className = 'sv-build sv-b--' + kind; b.setAttribute('aria-hidden', 'true');
      var im = $('img', art); if (im) b.style.setProperty('--img', 'url("' + new URL(im.getAttribute('src'), document.baseURI).href + '")');
      art.appendChild(b);
      t.set(card, { autoAlpha: 0 }, 0);
      t.set(art, { autoAlpha: 1 }, T - 0.35);
      t.fromTo(art, { '--zin': zin[i] + 'px', '--rin': rin[i] + 'deg', '--sin': 0.86 }, { '--zin': '0px', '--rin': '0deg', '--sin': 1, duration: 2.1, ease: 'expo.out', immediateRender: false }, T - 0.2);
      BUILD[kind](t, art, card, b, T);
      t.fromTo($('figcaption', art), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', immediateRender: false }, T + 1.5);
    });
    // type
    t.set(q('.sv-title'), { autoAlpha: 1 }, 14.5 + D)
     .fromTo(q('.sv-title .mask > span'), { autoAlpha: 0, yPercent: 108 }, { autoAlpha: 1, yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.14, immediateRender: false }, 14.55 + D)
     .fromTo(q('.sv-cta'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.0, immediateRender: false }, 15.2 + D);
    return t;
  }

  function showFinal() {
    // the finished composition: used for reduced motion, data saving, a repeat visit, and Skip
    if (tl) tl.progress(1, true);
    clock.t = END;
    finish();
  }
  function skipNow() { if (tl && playing) { if (AU) AU.stop(0.35); tl.progress(1, true); clock.t = END; finish(); kick(); } }

  function flatFallback() {
    if (tl) { tl.kill(); tl = null; }
    hero.classList.add('is-flat');
    settleDom();
    root.classList.remove('sv-gen');
    window.__svHero = true;
    if (S7.motion && line) { measureNodes(); place(at[0] || 0); spark.style.opacity = 1; }
    if (skipBtn) skipBtn.hidden = true;
    if (soundBtn) soundBtn.hidden = true;
  }

  /* Device profile. Never the width of the window alone: input type, core count, memory, the GPU's own name, the pixel ratio and the data-saver flag.
     ?gq=0|1|2 forces a shader tier (for testing); the default is chosen here. */
  function profile(gpu) {
    var ua = navigator.userAgent || '', dpr = window.devicePixelRatio || 1, cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    var coarse = window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var mobile = coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    var phone = mobile && Math.min(screen.width, screen.height) <= 600;
    var weak = /Mali-4|Mali-T[0-7]\d\d|Adreno \(TM\) [23]\d\d|PowerVR|SwiftShader|llvmpipe|Software|Basic Render|HD Graphics [2-5]\d{2,3}\b/i.test(gpu || '');
    var tier = weak ? 0 : (mobile ? ((phone && (cores <= 6 || mem <= 3)) ? 0 : 1) : ((cores >= 6 || mem >= 8) ? 2 : 1));
    var forced = (location.search.match(/[?&]gq=([012])/) || [])[1]; if (forced !== undefined) tier = +forced;
    var top = tier >= 2 ? Math.min(dpr, 2) : (tier === 1 ? Math.min(dpr, 1.6) : Math.min(dpr, 1.25));
    var start = tier >= 2 ? Math.min(dpr, 1.6) : (tier === 1 ? Math.min(dpr, 1.4) : Math.min(dpr, 1.1));
    var Q = [0.6, 0.85, 1][tier] * (cores <= 4 ? 0.85 : 1);
    if (lowData) { top = start = 1; Q *= 0.8; }
    return { tier: tier, small: tier === 0 || phone, phone: phone, top: top, start: Math.min(start, top), Q: Q, gpu: gpu || '' };
  }

  /* The artworks are heavy to show for the first time (image decode and upload, layer creation, blur filters). Decode the images now and give the layers
     a two-frame, 2%-opacity raster pass while the intro is still hidden, so the first reveal inside the cinematic costs nothing. Bounded by a timeout. */
  function prewarmDom() {
    var imgs = $$('.sv-arts img', hero), done = Promise.all(imgs.map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; }));
    return Promise.race([done, new Promise(function (r) { setTimeout(r, 1500); })]).then(function () {
      return new Promise(function (res) {
        hero.classList.add('sv-prewarm');
        requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.remove('sv-prewarm'); res(); }); });
      });
    });
  }

  function start() {
    var env = webgl();
    if (!env.ok) { flatFallback(); return; }
    var prof = profile(env.gpu);
    import(THREE_URL).then(function (THREE) {
      try {
        qm = makeQuality(prof.top, prof.start);
        gen = createGenesis(THREE, glHost, { quality: prof.Q, small: prof.small, tier: prof.tier, pr: qm.ladder[qm.level] });
      }
      catch (e) { console.warn('Genesis scene unavailable, showing the static hero.', e && e.message); flatFallback(); return; }
      measureNodes();
      var info0 = measure(); gen.layout(info0); flashGeom(info0); refreshSpark();
      sched.layoutAt = performance.now();
      hero.classList.add('is-gl');
      tl = buildTimeline();
      window.__svHero = true;

      var lastW = hero.clientWidth, lastH = hero.clientHeight;
      var ro = new ResizeObserver(function () {   // queued: the next scheduled frame lays out and draws. The observer's initial callback and same-size notifications do nothing.
        if (!gen || (hero.clientWidth === lastW && hero.clientHeight === lastH)) return;
        lastW = hero.clientWidth; lastH = hero.clientHeight; sched.layoutDirty = true; boost(400); wake();
      });
      ro.observe(hero);
      new IntersectionObserver(function (en) {
        seen = en[en.length - 1].isIntersecting;
        if (seen) wake(); else sleep();
        // scrolled well past while it was still playing: stop wasting frames, land on the finished state
        if (!seen && playing) skipNow();
      }, { threshold: 0 }).observe(hero);
      document.addEventListener('visibilitychange', function () { if (AU) AU.hold(document.hidden); if (document.hidden) sleep(); else wake(); });
      window.addEventListener('pagehide', function (e) { if (e.persisted) return; sleep(); ro.disconnect(); if (gen) gen.dispose(); });
      gen.renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); sleep(); hero.classList.remove('is-gl'); hero.classList.add('is-flat'); if (playing) skipNow(); gen = null; });

      // Repeat visit, reduced motion or data saving: the finished page is shown at once; only the canvas waits for the warm-up.
      if (!playIntro) {
        showFinal();
        if (!S7.motion || lowData) skipBtn.hidden = true; if (soundBtn) soundBtn.hidden = true;   // no cinematic to replay for reduced motion / data saving
        liveLoop = S7.motion && !lowData;   // reduced motion / data saving: one still frame, no loop
      }
      // The intro begins only when every program is compiled and every buffer is on the GPU (bounded: a stalled compile never blocks the page).
      glHost.style.visibility = 'hidden';
      var guard = new Promise(function (res) { setTimeout(function () { res(-1); }, 5000); });
      Promise.race([gen.warm(), guard]).catch(function () { return -1; }).then(function (ms) { perf.compileMs = ms; return prewarmDom(); }).catch(function () {}).then(function () {
        if (DEBUG) console.info('[genesis] warm-up ' + Math.round(perf.compileMs) + ' ms, tier ' + prof.tier + ', gpu "' + prof.gpu + '", pr ' + qm.ladder[qm.level] + ', ladder ' + qm.ladder.join('/'));
        glHost.style.visibility = '';
        if (!gen) return;
        if (playIntro) {
          playing = true;
          if (prof.phone) tl.timeScale(1.2);
          tl.play(0);
          setTimeout(function () { if (playing) skipNow(); }, (END + 25) * 1000);   // a stalled or throttled intro still lands on the finished hero
          if (!seen) skipNow();   // scrolled away while the scene was warming up
        }
        armed = true; kick();
      });
    }).catch(function (e) {
      console.warn('Three.js could not be loaded, showing the static hero.', e && e.message);
      flatFallback();
    });
  }

  /* ───────────────────────── first-scroll cinematic reveal ─────────────────────────
     One scrubbed, pinned timeline: the scene blurs and recedes, a frosted panel rises, and the six disciplines are typeset over it.
     The links are generated from the sticky chapter index (single source of truth); that index stays the real navigation. */
  var pinTrig = null, revealMM = null, reveal = $('.sv-reveal', hero), panel = $('.sv-panel', hero), veil = $('.sv-veil', hero), disc = $('.sv-disc', hero);
  function buildDisciplines() {
    var src = $$('.sv-index a');
    if (!reveal || !disc || !src.length) return false;
    if (!disc.children.length) src.forEach(function (a) {
      var num = $('.meta', a), li = document.createElement('li'), l = document.createElement('a');
      l.href = a.getAttribute('href');
      l.innerHTML = '<span class="meta"></span><span class="nm"><span></span></span><span class="go" aria-hidden="true">&darr;</span>';
      $('.meta', l).textContent = num ? num.textContent : '';
      $('.nm > span', l).textContent = a.textContent.slice(num ? num.textContent.length : 0).trim();
      li.appendChild(l); disc.appendChild(li);
    });
    var byHref = $$('a', disc);
    contents = arts.map(function (art) { return byHref.filter(function (a) { return a.getAttribute('href') === '#' + art.getAttribute('data-to'); })[0]; }).filter(Boolean);
    contents.forEach(function (a, i) {
      ['pointerenter', 'focus'].forEach(function (ev) { a.addEventListener(ev, function () { hovered = i; light(i); }); });
      ['pointerleave', 'blur'].forEach(function (ev) { a.addEventListener(ev, function () { hovered = -1; }); });
    });
    return true;
  }
  function armReveal() {
    if (revealMM || !S7.motion || !window.gsap || !window.ScrollTrigger || !gsap.matchMedia || location.hash || hero.classList.contains('is-flat')) return;
    if (!buildDisciplines()) return;
    hero.classList.add('has-reveal');
    var names = $$('.nm > span', panel), lis = $$('li', disc), stage = $('.sv-stage', hero);
    revealMM = gsap.matchMedia();
    revealMM.add('(min-width: 901px)', function () {
      reveal.inert = true; reveal.setAttribute('aria-hidden', 'true');
      gsap.set(panel, { yPercent: 105 }); gsap.set(names, { yPercent: 112 }); gsap.set(lis, { '--ln': 0 }); gsap.set(veil, { opacity: 0, '--vb': '0px' });
      var tl2 = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: {
        trigger: hero, start: 'top top', end: function () { return '+=' + Math.round(window.innerHeight * 1.15); }, pin: true, scrub: 0.6, anticipatePin: 1,
        invalidateOnRefresh: true, refreshPriority: 1,
        onUpdate: function (self) {
          scrollP = self.progress;
          var live = self.isActive && self.progress > 0.5;
          if (reveal.classList.contains('is-live') !== live) { reveal.classList.toggle('is-live', live); reveal.inert = !live; reveal.setAttribute('aria-hidden', live ? 'false' : 'true'); }
        }
      } });
      pinTrig = tl2.scrollTrigger;
      tl2.to(veil, { opacity: 1, '--vb': '16px', duration: 0.38 }, 0)
         .to(glHost, { scale: 0.9, opacity: 0.55, duration: 0.7, transformOrigin: '50% 50%' }, 0)
         .to(stage, { scale: 0.96, opacity: 0.4, duration: 0.55, transformOrigin: '50% 50%' }, 0)
         .to(panel, { yPercent: 0, duration: 0.5, ease: 'power2.out' }, 0.24)
         .to(names, { yPercent: 0, duration: 0.34, ease: 'power3.out', stagger: 0.06 }, 0.52)
         .to(lis, { '--ln': 1, duration: 0.34, stagger: 0.06 }, 0.5)
         .to({}, { duration: 0.22 }, 1.02);
      return function () { pinTrig = null; reveal.inert = false; reveal.classList.remove('is-live'); gsap.set([glHost, stage, veil, panel].concat(names, lis), { clearProps: 'all' }); };
    });
    revealMM.add('(max-width: 900px)', function () {
      // no pin on small screens: the disciplines arrive as a typeset list under the artwork
      reveal.inert = false; reveal.setAttribute('aria-hidden', 'false');
      gsap.set(names, { yPercent: 112 }); gsap.set(lis, { '--ln': 0 });
      var tl3 = gsap.timeline({ scrollTrigger: { trigger: disc, start: 'top 88%', once: true } });
      tl3.to(names, { yPercent: 0, duration: 0.8, ease: 'power3.out', stagger: 0.07 }, 0).to(lis, { '--ln': 1, duration: 0.8, stagger: 0.07 }, 0);
      return function () { gsap.set(names.concat(lis), { clearProps: 'all' }); };
    });
    ScrollTrigger.refresh();
  }

  /* controls */
  if (skipBtn) {
    skipBtn.addEventListener('click', function () {
      if (playing && tl) { skipNow(); }
      else if (tl) { // replay
        root.classList.add('sv-gen'); hero.classList.remove('is-done'); skipBtn.textContent = 'Skip intro'; skipBtn.setAttribute('aria-label', 'Skip the opening animation');
        if (window.scrollY > 4) { if (S7.lenis) S7.lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0); }
        if (AU) AU.stop(0.2); playing = true; liveLoop = true; if (qm) { qm.bad = 0; qm.good = 0; } tl.restart(); kick();
      }
    });
  }
  if (soundBtn) {
    if (!AU) soundBtn.hidden = true;
    else {
      AU.config({ BANG: BANG, D: D, END: END, ACC0: ACC0, PEAK: PEAK, INS0: INS0, COMP0: COMP0, SHK: SHK_T, small: mql.narrow.matches });
      var paintSound = function (on) { soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); soundBtn.setAttribute('aria-label', on ? 'Sound on, turn sound off' : 'Sound off, turn sound on'); soundBtn.classList.toggle('is-on', on); };
      paintSound(false);
      soundBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (AU.enabled) { AU.disable(); paintSound(false); } else if (AU.enable()) { paintSound(true); kick(); } else soundBtn.hidden = true;
      });
      soundBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') skipNow(); });
  hero.addEventListener('pointerdown', function (e) { if (playing && !e.target.closest('a, button')) skipNow(); });
  if (S7.finePointer && !S7.reduced) {
    hero.addEventListener('pointermove', function (e) {
      if (mql.narrow.matches) return;
      var r = hero.getBoundingClientRect(); ptrT.x = (e.clientX - r.left) / r.width - 0.5; ptrT.y = (e.clientY - r.top) / r.height - 0.5;
      boost(900);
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
      ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onUpdate: function (self) { if (pinTrig) return; arts.forEach(function (a, i) { a.style.setProperty('--dy', (drifts[i] * self.progress).toFixed(2) + '%'); }); } });
    } });
    ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onUpdate: function (self) { if (pinTrig) return; scrollP = self.progress; glHost.style.opacity = (1 - self.progress * 0.75).toFixed(3); } });
  }

  S7.genesis = { get t() { return clock.t; }, get perf() { return perf; }, get gen() { return gen; }, get quality() { return qm; }, get sched() { return sched; }, seek: function (t) { if (tl) { playing = false; tl.pause(); tl.time(t); clock.t = t; kick(); } }, skip: skipNow, get state() { return gen ? gen.st : null; } };
  start();
})();
