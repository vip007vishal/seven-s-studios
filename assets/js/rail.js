/*
 * The Prismatic Rail: gliding marker, pointer light and the optical rim.
 *
 * The rim's optics are adapted from the "prism" look of charles-liquid-glass
 * (github.com/LemonFace0309/charles-skills), MIT licence, Copyright (c) 2026 Charles Liu;
 * licence text in assets/vendor/charles-liquid-glass-LICENSE.txt. Its measured response is kept:
 * dispersion [1.094, 1, 0.9055] (red bends most, blue least), falloff exponent 3.593, bevel and
 * refraction of about a third of the shorter side, rim opacity 0.885.
 *
 * What it bends: a browser gives scripts no access to the pixels of the page, so this does NOT
 * refract the content behind the rail (CSS blurs that). It refracts procedural studio light, only in
 * the bevel; the interior stays fully transparent. Frames are drawn only while something changes.
 */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav');
  if (!nav) return;

  /* ───── the marker rests on the current page and glides to whatever is approached ───── */
  var list = $('.nav-links', nav);
  if (list) {
    var links = $$('a', list);
    var marker = document.createElement('li');
    marker.className = 'rail-marker';
    marker.setAttribute('aria-hidden', 'true');
    list.appendChild(marker);
    var page = $('a[aria-current="page"]', list), home = page, hover = null;
    var place = function () {
      var a = hover || home;
      marker.style.opacity = a ? 1 : 0;
      if (!a) return;
      marker.style.transform = 'translateX(' + a.parentNode.offsetLeft + 'px) scaleX(' + (a.offsetWidth / 100) + ')';
    };
    links.forEach(function (a) {
      a.addEventListener('pointerenter', function () { hover = a; place(); });
      a.addEventListener('focus', function () { if (a.matches(':focus-visible')) { hover = a; place(); } });
      a.addEventListener('blur', function () { hover = null; place(); });
    });
    list.addEventListener('pointerleave', function () { hover = null; place(); });
    window.addEventListener('resize', place);
    if (document.fonts) document.fonts.ready.then(place);
    place();

    /* on the home page "Studio" is a section: the marker moves there while it is being read */
    var studio = document.getElementById('studio'), toStudio = $('a[href="#studio"]', list);
    if (studio && toStudio && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        home = en[0].isIntersecting ? toStudio : page;
        place();
      }, { rootMargin: '-45% 0px -50% 0px' }).observe(studio);
    }
  }

  /* ───── optics ───── */
  var VERT = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    '#version 300 es',
    'precision highp float;',
    'uniform vec2 uRes; uniform float uRad, uPx, uDpr, uLight, uGain;',
    'out vec4 o;',
    // studio light: a moving softbox under the pointer, two fixed strips and a sky along the top
    'float strip(vec2 q, float x, float w, float lean){ float d = (q.x - x + (q.y - uRes.y*.5)*lean) / w; return exp(-d*d); }',
    'vec3 env(vec2 q){',
    '  float h = uRes.y;',
    '  vec3 c = vec3(.96,.96,1.) * strip(q, uPx*uRes.x, h*.62, .9) * .62;',
    '  c += vec3(.80,.74,1.) * strip(q, uRes.x*.045, h*.44, .7) * .55;',
    '  c += vec3(.62,.42,1.) * strip(q, uRes.x*.93, h*.70, -.8) * .75;',
    '  c += vec3(.55,.36,.95) * exp(-pow((q.y - h*.02)/(h*.10), 2.)) * .35;',
    '  return c;',
    '}',
    'float box(vec2 p){ vec2 c = uRes*.5; vec2 q = abs(p-c) - (c - uRad); return length(max(q,0.)) + min(max(q.x,q.y),0.) - uRad; }',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  float sd = box(p); float cover = clamp(.5 - sd, 0., 1.);',
    '  if (cover <= 0.) { o = vec4(0.); return; }',
    '  float H = uRes.y, e = max(-sd, 0.);',
    '  float t = clamp(1. - e / (H*.322), 0., 1.);',           // bevel
    '  if (t <= 0.) { o = vec4(0.); return; }',
    '  float k = H * .326 * pow(t, 3.593);',                  // refraction, rising towards the rim
    '  vec2 spine = vec2(clamp(p.x, H*.5, uRes.x - H*.5), H*.5);', // "centre" of a long body is its axis
    '  vec2 aim = normalize(spine - p + vec2(1e-4));',
    '  vec3 col = vec3(env(p + aim*k*1.094).r, env(p + aim*k).g, env(p + aim*k*.9055).b);',
    '  vec2 g = vec2(box(p+vec2(1.,0.)) - box(p-vec2(1.,0.)), box(p+vec2(0.,1.)) - box(p-vec2(0.,1.)));',
    '  vec2 n = normalize(g + vec2(1e-5));',
    '  float face = max(dot(n, vec2(0.,-1.)), 0.)*.8 + max(dot(n, vec2(0.,1.)), 0.)*.35;',
    // the rim line, split very slightly by channel
    '  float w = 1.1*uDpr;',
    '  vec3 rim = vec3(smoothstep(w, 0., abs(e - .5*uDpr)), smoothstep(w, 0., abs(e - 1.1*uDpr)), smoothstep(w, 0., abs(e - 1.7*uDpr)));',
    '  rim *= (.10 + face*.5) * .885 * (.45 + env(p));',
    '  vec3 c = col * pow(t, 2.6) * .50 * uGain + rim;',
    '  c = clamp(c, 0., 1.);',
    // on silver glass light cannot add, so the same fringes are laid down as ink
    '  float a = max(c.r, max(c.g, c.b));',
    '  if (uLight > .5) { vec3 ink = clamp(vec3(a) - c*.72, 0., 1.); o = vec4(ink, a*.5) * cover; o.rgb *= o.a > 0. ? .5 : 0.; return; }',
    '  o = vec4(c, a * .92) * cover;',
    '}'
  ].join('\n');

  var canvas = document.createElement('canvas');
  canvas.className = 'rail-prism';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  var uni = {}, frame = 0, lost = false;
  var now = { x: -0.15, gain: 1 }, aim = { x: 0.3, gain: 1 };
  var small = window.matchMedia('(max-width: 900px)');

  function build() {
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
      gl.deleteShader(sh);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('rail: ' + gl.getProgramInfoLog(prog)); return false; }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uRad', 'uPx', 'uDpr', 'uLight', 'uGain'].forEach(function (n) { uni[n] = gl.getUniformLocation(prog, n); });
    return true;
  }

  function draw() {
    frame = 0;
    if (lost || document.hidden) return;
    var dpr = Math.min(window.devicePixelRatio || 1, small.matches ? 1.5 : 2);
    var w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    var k = S7.reduced ? 1 : 0.085;
    now.x += (aim.x - now.x) * k;
    now.gain += (aim.gain - now.gain) * k;
    gl.uniform2f(uni.uRes, w, h);
    gl.uniform1f(uni.uRad, (parseFloat(getComputedStyle(nav).borderTopLeftRadius) || 20) * dpr);
    gl.uniform1f(uni.uPx, now.x);
    gl.uniform1f(uni.uDpr, dpr);
    gl.uniform1f(uni.uLight, document.body.getAttribute('data-nav') === 'light' && !nav.classList.contains('is-open') ? 1 : 0);
    gl.uniform1f(uni.uGain, now.gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (Math.abs(aim.x - now.x) > 0.0015 || Math.abs(aim.gain - now.gain) > 0.004) wake();
  }
  function wake() { if (!frame && !lost) frame = requestAnimationFrame(draw); }

  /* compiled after the page has loaded and gone idle; the CSS rim stands in until then */
  var start = function () {
    if (!gl || !build()) return;
    nav.insertBefore(canvas, nav.firstChild);
    nav.classList.add('has-prism');
    if (S7.reduced) now.x = aim.x;
    new ResizeObserver(wake).observe(nav);
    new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ['data-nav'] });
    document.addEventListener('visibilitychange', wake);
    nav.addEventListener('transitionend', wake);
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      lost = true;
      nav.classList.remove('has-prism');
      canvas.remove();
    });
    wake();
  };
  var idle = function () {
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 3000 });
    else setTimeout(start, 600);
  };
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });

  /* ───── pointer: the highlight and the softbox follow, the bar itself never moves ───── */
  if (S7.finePointer && !S7.reduced) {
    nav.addEventListener('pointermove', function (e) {
      var r = nav.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      nav.style.setProperty('--px', (x * 100).toFixed(1) + '%');
      nav.classList.add('is-pointed');
      aim.x = x; aim.gain = 1.35;
      wake();
    });
    nav.addEventListener('pointerleave', function () { nav.classList.remove('is-pointed'); aim.gain = 1; wake(); });
    var queued = false;
    window.addEventListener('scroll', function () {
      if (queued || nav.classList.contains('is-pointed')) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        aim.x = 0.12 + 0.76 * (max > 0 ? window.scrollY / max : 0); // the reflection travels as the page does
        wake();
      });
    }, { passive: true });
  }
})();
