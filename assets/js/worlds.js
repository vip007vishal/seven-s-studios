/* Services: six sets, one for each discipline, each with its own subject, light and camera move.
   One WebGL renderer is shared; it moves to whichever set is on screen and sleeps otherwise.
   Without WebGL or with reduced motion no sets are built and the chapters read as before. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
  if (!S7.motion || !document.body.classList.contains('page-services')) return;
  var probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;

  var W = 'portfolio/web-development/', P = 'assets/img/work/portfolio/graphic-design/posters/', R = 'assets/img/work/portfolio/3d-animation/';
  var SETS = [
    { id: 'web-development', title: 'Digital architecture', line: 'Screens stand like walls. The page is built around you.' },
    { id: 'graphic-design', title: 'The typographic darkroom', line: 'One moving lamp. Prints and letterforms come up out of the black.' },
    { id: 'app-development', title: 'Interface in motion', line: 'Layers of a product lock into a single working screen.' },
    { id: 'video-production', title: 'The editing room', line: 'A strip of frames from our own studio film, running past the lens.' },
    { id: 'vfx-cgi', title: 'Beyond the physical', line: 'A rendered poster, taken apart into light and put back together.' },
    { id: '3d-animation', title: 'Matter and movement', line: 'One letter: from wire, to clay, to polished metal.' }
  ];
  SETS.forEach(function (s, i) {
    var chapter = document.getElementById(s.id);
    if (!chapter) return;
    var el = document.createElement('div');
    el.className = 'world world--' + (i + 1);
    el.innerHTML = '<div class="world-stage" aria-hidden="true"></div><p class="world-cap"><span class="meta">Set 0' + (i + 1) + ' / 06</span><b>' + s.title + '</b><span>' + s.line + '</span></p>';
    var head = $('.ch-head', chapter);
    chapter.insertBefore(el, head ? head.nextSibling : chapter.firstChild);
    s.el = el;
  });
  var sets = SETS.filter(function (s) { return s.el; });
  if (!sets.length) return;
  window.dispatchEvent(new Event('scroll'));
  if (window.ScrollTrigger) ScrollTrigger.refresh();

  var started = false;
  var near = new IntersectionObserver(function (en) {
    if (!started && en.some(function (e) { return e.isIntersecting; })) { started = true; near.disconnect(); boot(); }
  }, { rootMargin: '900px 0px' });
  sets.forEach(function (s) { near.observe(s.el); });

  function boot() {
    import(THREE_URL).then(build).catch(function (e) { console.warn('Sets unavailable.', e.message); drop(); });
  }
  function drop() { sets.forEach(function (s) { s.el.remove(); }); if (window.ScrollTrigger) ScrollTrigger.refresh(); }

  function build(T) {
    var small = window.matchMedia('(max-width: 760px)').matches;
    var renderer;
    try { renderer = new T.WebGLRenderer({ antialias: !small, powerPreference: 'high-performance' }); } catch (e) { return drop(); }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.2 : 1.5));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.domElement.setAttribute('aria-hidden', 'true');

    var loader = new T.TextureLoader();
    var tex = function (url) {
      var t = loader.load(url, function () { dirty = true; });
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return t;
    };
    var envMap = (function () {
      var env = new T.Scene();
      env.background = new T.Color(0x03040E);
      var panel = function (c, k, w, h, x, y, z) {
        var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
      };
      panel(0xffffff, 3.4, 8, 4.5, -4.5, 5, 5); panel(0x6d20f5, 5, 1.2, 9, 7, 0.5, -1); panel(0xf4f4f6, 1.6, 11, 0.6, 0, 1.4, 8); panel(0x9ea0ae, 0.5, 12, 5, 0, -2, 9);
      var pm = new T.PMREMGenerator(renderer), out = pm.fromScene(env, 0.04);
      pm.dispose();
      return out.texture;
    })();

    var flat = function (w, h, map, extra) {
      var o = { map: map || null, side: T.DoubleSide, toneMapped: false };
      for (var k in extra) o[k] = extra[k];
      return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(o));
    };
    var edges = function (mesh, color, opacity) {
      var l = new T.LineSegments(new T.EdgesGeometry(mesh.geometry), new T.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
      mesh.add(l);
      return l;
    };
    var ease = function (p, a, b) { var t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
    var mix = function (a, b, t) { return a + (b - a) * t; };

    /* each maker fills a scene and returns update(progress, time, pointerX, pointerY, camera) */
    var MAKERS = {
      'web-development': function (scene) {
        var shots = ['autosphere', 'morrow', 'construct', 'curalor', 'pixtruct', 'gargantua'].map(function (n) { return tex(W + n + '/desktop-1-720.webp'); });
        var walls = [];
        /* two rows of screens receding into the distance, a corridor */
        for (var i = 0; i < 10; i++) {
          var side = i % 2 ? 1 : -1, m = flat(4.2, 2.63, shots[i % shots.length]);
          m.userData = { x: side * 3.5, y: (i % 4 < 2 ? 0.4 : -0.2), z: -Math.floor(i / 2) * 3.4, side: side, order: i };
          edges(m, 0xa98bef, 0.6);
          scene.add(m); walls.push(m);
        }
        var floor = new T.GridHelper(60, 60, 0x6d20f5, 0x1a1c3a);
        floor.position.y = -2.2; scene.add(floor);
        var far = flat(5.4, 3.38, shots[0]); far.position.set(0, 0.2, -18); edges(far, 0xf4f4f6, 0.8); scene.add(far);
        return function (p, t, px, py, cam) {
          walls.forEach(function (m) {
            var u = m.userData, a = ease(p, 0.02 + u.order * 0.025, 0.3 + u.order * 0.025);
            m.position.set(u.x + u.side * (1 - a) * 7, u.y + (1 - a) * (u.order % 3 - 1) * 3, u.z);
            m.rotation.y = -u.side * mix(1.45, 0.82, a);
          });
          far.scale.setScalar(0.6 + 0.4 * ease(p, 0.45, 0.8));
          cam.position.set(px * 0.8, 0.5 - py * 0.4, mix(9.5, -7.5, ease(p, 0.12, 0.95)));
          cam.lookAt(px * 0.3, 0.1, cam.position.z - 9);
        };
      },
      'graphic-design': function (scene) {
        scene.add(new T.AmbientLight(0xffffff, 0.035));
        var lamp = new T.SpotLight(0xfff1e0, 90, 30, 0.42, 0.75, 1.4), violet = new T.PointLight(0x6d20f5, 26, 18, 1.6);
        lamp.position.set(0, 2.5, 6); scene.add(lamp, lamp.target, violet);
        var wall = new T.Mesh(new T.PlaneGeometry(40, 16), new T.MeshStandardMaterial({ color: 0x14152a, roughness: 0.9 }));
        wall.position.z = -1.4; scene.add(wall);
        var files = ['Burgerman-Final', 'Headphones', 'Nike_Shoes2', 'Porsche-Poster', 'Pizzzaria-1', 'Mouse_Main'];
        var prints = files.map(function (f, i) {
          var m = new T.Mesh(new T.PlaneGeometry(2.1, 2.62), new T.MeshStandardMaterial({ map: tex(P + f + '-960.webp'), roughness: 0.55 }));
          m.position.set((i - 2.5) * 2.55, (i % 2 ? -0.25 : 0.2), (i % 3) * 0.18);
          scene.add(m);
          return m;
        });
        /* monumental letters, cut from the site's serif, hanging in front of the prints */
        var letters = document.createElement('canvas');
        letters.width = 1024; letters.height = 640;
        var c = letters.getContext('2d');
        var tl = new T.CanvasTexture(letters);
        var ink = function () {
          c.clearRect(0, 0, 1024, 640); c.textAlign = 'center'; c.textBaseline = 'middle';
          c.font = 'italic 620px "Instrument Serif", serif'; c.fillStyle = '#e9e4ff'; c.fillText('Aa', 512, 330);
          tl.needsUpdate = true; dirty = true;
        };
        ink();
        if (document.fonts) document.fonts.load('italic 100px "Instrument Serif"').then(ink).catch(function () {});
        var type = new T.Mesh(new T.PlaneGeometry(5.6, 3.5), new T.MeshStandardMaterial({ map: tl, transparent: true, roughness: 0.3, depthWrite: false }));
        type.position.z = 1.5; scene.add(type);
        return function (p, t, px, py, cam) {
          var x = mix(-7.5, 7.5, ease(p, 0.05, 0.95));
          lamp.position.set(x + px * 3, 2.4 - py * 2, 5.5);
          lamp.target.position.set(x + px * 2, 0, 0);
          violet.position.set(-x, -1.6, 2.2);
          prints.forEach(function (m, i) { m.rotation.z = Math.sin(t * 0.5 + i * 1.7) * 0.015; m.rotation.y = (m.position.x - x) * 0.03; });
          type.position.x = -x * 0.55; type.rotation.y = -x * 0.04;
          cam.position.set(x * 0.62, 0, mix(8.6, 6.4, Math.sin(p * Math.PI)));
          cam.lookAt(x * 0.7, 0, 0);
        };
      },
      'app-development': function (scene) {
        /* components drawn once each, then assembled in depth into one screen */
        var part = function (w, h, draw) {
          var cv = document.createElement('canvas'); cv.width = w * 200; cv.height = h * 200;
          var c = cv.getContext('2d'); draw(c, cv.width, cv.height);
          var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace;
          return flat(w, h, t, { transparent: true });
        };
        var box = function (c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
        var bars = function (c, x, y, w, n, color) { for (var i = 0; i < n; i++) box(c, x, y + i * 34, w * (1 - (i % 3) * 0.18), 14, 7, color); };
        var pieces = [
          [part(3.2, 5.6, function (c, w, h) { box(c, 0, 0, w, h, 56, '#10122a'); c.strokeStyle = '#a98bef'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); }), 0, 0, 0],
          [part(2.8, 0.7, function (c, w, h) { box(c, 0, 0, w, h, 24, '#1c1f42'); box(c, 30, 45, 50, 50, 25, '#a98bef'); bars(c, 110, 50, 280, 2, '#8f93b8'); }), 0, 2.2, 0.1],
          [part(2.8, 1.7, function (c, w, h) { box(c, 0, 0, w, h, 30, '#6d20f5'); bars(c, 40, 200, 340, 3, '#f4f4f6'); box(c, 400, 40, 110, 110, 55, '#d5d7df'); }), 0, 0.85, 0.2],
          [part(1.34, 1.2, function (c, w, h) { box(c, 0, 0, w, h, 28, '#d5d7df'); box(c, 30, 30, 60, 60, 16, '#6d20f5'); bars(c, 30, 130, 200, 3, '#3a3d63'); }), -0.73, -0.72, 0.15],
          [part(1.34, 1.2, function (c, w, h) { box(c, 0, 0, w, h, 28, '#1c1f42'); for (var i = 0; i < 6; i++) box(c, 34 + i * 36, 200 - 24 * (i % 4 + 1), 22, 24 * (i % 4 + 1), 6, '#a98bef'); }), 0.73, -0.72, 0.25],
          [part(2.8, 0.66, function (c, w, h) { box(c, 0, 0, w, h, 66, '#f4f4f6'); bars(c, 180, 58, 200, 1, '#10122a'); }), 0, -2.0, 0.3]
        ];
        pieces.forEach(function (q, i) { q[0].renderOrder = i; scene.add(q[0]); });
        var rig = new T.Group(); pieces.forEach(function (q) { rig.add(q[0]); }); scene.add(rig);
        return function (p, t, px, py, cam) {
          var a = ease(p, 0.08, 0.62);
          pieces.forEach(function (q, i) {
            var m = q[0], apart = 1 - a;
            m.position.set(q[1] + apart * (i % 2 ? 1 : -1) * i * 0.75, q[2] + apart * (i - 2.5) * 0.5, q[3] + apart * (i - 1) * 1.5);
            m.rotation.set(0, apart * (i % 2 ? -0.7 : 0.7), apart * (i % 3 - 1) * 0.25);
          });
          rig.rotation.y = mix(-0.75, 0.42, p) + px * 0.25; rig.rotation.x = -py * 0.14;
          cam.position.set(0, 0, mix(12.5, 9, a)); cam.lookAt(0, 0, 0);
        };
      },
      'video-production': function (scene) {
        var frames = [1, 2, 3, 4, 5, 6].map(function (n) { return tex('assets/media/frame-' + n + '.webp'); });
        var sprocket = document.createElement('canvas'); sprocket.width = 256; sprocket.height = 144;
        var c = sprocket.getContext('2d'); c.fillStyle = '#05060f'; c.fillRect(0, 0, 256, 144); c.fillStyle = '#d5d7df';
        for (var i = 0; i < 8; i++) { c.fillRect(8 + i * 32, 6, 16, 10); c.fillRect(8 + i * 32, 128, 16, 10); }
        var base = new T.CanvasTexture(sprocket); base.colorSpace = T.SRGBColorSpace;
        var cells = [], N = small ? 14 : 22, RAD = 9;
        for (var k = 0; k < N; k++) {
          var g = new T.Group();
          g.add(flat(3.04, 1.71, base));
          var f = flat(2.82, 1.21, frames[k % 6]); f.position.z = 0.012; g.add(f);
          scene.add(g); cells.push(g);
        }
        /* the playhead: a single white line the strip runs under */
        var head = flat(0.025, 3.2, null, { color: 0xf4f4f6 }); head.position.set(0, 0, RAD + 0.25); scene.add(head);
        return function (p, t, px, py, cam) {
          var run = p * 2.4 + t * 0.035, step = 3.1 / RAD, total = N * step;
          cells.forEach(function (g, k) {
            var a = ((k * step - run) % total + total) % total - total / 2;
            g.position.set(Math.sin(a) * RAD, Math.sin(a * 1.6) * 0.75, Math.cos(a) * RAD);
            g.rotation.set(0, a, Math.cos(a * 1.6) * 0.08);
          });
          var a = ease(p, 0, 0.45);
          cam.position.set(mix(7.5, 0, a) + px * 1.4, mix(3.4, 0.25, a) - py, mix(17, 14.6, a) - ease(p, 0.6, 1) * 1.6);
          cam.lookAt(0, 0, RAD - 1);
        };
      },
      'vfx-cgi': function (scene) {
        var cols = small ? 110 : 210, rows = Math.round(cols * 1.25), geo = new T.PlaneGeometry(4.4, 5.5, cols, rows);
        var seed = new Float32Array(geo.attributes.position.count);
        for (var i = 0; i < seed.length; i++) seed[i] = Math.random();
        geo.setAttribute('seed', new T.BufferAttribute(seed, 1));
        var mat = new T.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { map: { value: tex(R + 'Void_Station_Poster_2-960.webp') }, apart: { value: 1 }, time: { value: 0 }, size: { value: (small ? 5.2 : 4.6) * renderer.getPixelRatio() } },
          vertexShader: 'attribute float seed; uniform float apart, time, size; varying vec2 vUv; varying float vHot;'
            + 'void main(){ vUv = uv; vec3 q = position; float wave = clamp(apart * 1.5 - (uv.y * 0.5), 0.0, 1.0);'
            + 'float a = seed * 6.2831 + time * 0.35 + position.y;'
            + 'q += vec3(cos(a) * (0.6 + seed * 2.6), sin(a * 1.3) * 0.9 + seed * 1.8, sin(a) * (1.0 + seed * 3.0)) * wave * wave;'
            + 'vHot = wave; vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * (1.0 - wave * 0.45) * (9.0 / -mv.z); }',
          fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float vHot;'
            + 'void main(){ vec3 c = pow(texture2D(map, vUv).rgb, vec3(0.78)) * 1.35; c = mix(c, vec3(0.55, 0.3, 1.0) * (0.6 + c.r), vHot * 0.8); gl_FragColor = vec4(c, 1.0 - vHot * 0.35);'
            + '\n#include <colorspace_fragment>\n }'
        });
        mat.uniforms.map.value.colorSpace = T.SRGBColorSpace;
        var cloud = new T.Points(geo, mat); scene.add(cloud);
        return function (p, t, px, py, cam) {
          mat.uniforms.apart.value = 1 - ease(p, 0.08, 0.5) + ease(p, 0.74, 1);
          mat.uniforms.time.value = t;
          cloud.rotation.y = mix(-0.5, 0.35, p) + px * 0.3; cloud.rotation.x = -py * 0.12;
          cam.position.set(0, 0, mix(10.5, 8.2, ease(p, 0.1, 0.6))); cam.lookAt(0, 0, 0);
        };
      },
      '3d-animation': function (scene) {
        var shape = new T.Shape(), vx = function (x) { return (x - 500) / 230; }, vy = function (y) { return (500 - y) / 230; };
        (window.SEVEN_EMBLEM ? window.SEVEN_EMBLEM.segments : []).forEach(function (s) {
          if (s[0] === 'M') shape.moveTo(vx(s[1]), vy(s[2]));
          else if (s[0] === 'L') shape.lineTo(vx(s[1]), vy(s[2]));
          else if (s[0] === 'Q') shape.quadraticCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]));
          else if (s[0] === 'C') shape.bezierCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]), vx(s[5]), vy(s[6]));
        });
        var geo = new T.ExtrudeGeometry(shape, { depth: 0.6, curveSegments: small ? 8 : 16, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.04, bevelOffset: -0.04, bevelSegments: 5 });
        geo.center();
        /* three states of one object, separated by a plane of light that travels down it */
        var above = new T.Plane(new T.Vector3(0, 1, 0), 0), below = new T.Plane(new T.Vector3(0, -1, 0), 0);
        var metal = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xf4f4f6, metalness: 1, roughness: 0.14, envMap: envMap, envMapIntensity: 2.6, clippingPlanes: [above] }));
        var clay = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x8c8794, roughness: 0.95, transparent: true, clippingPlanes: [below] }));
        var wire = new T.LineSegments(new T.EdgesGeometry(geo, 12), new T.LineBasicMaterial({ color: 0xa98bef, transparent: true }));
        var obj = new T.Group(); obj.add(metal, clay, wire); scene.add(obj);
        var key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(-4, 5, 4);
        var rim = new T.DirectionalLight(0x6d20f5, 5); rim.position.set(5, -1, -3);
        scene.add(key, rim, new T.AmbientLight(0xffffff, 0.12));
        var blade = flat(7, 0.02, null, { color: 0xf4f4f6, transparent: true }); scene.add(blade);
        var floor = new T.GridHelper(40, 40, 0x2a2d55, 0x14162c); floor.position.y = -2.7; scene.add(floor);
        renderer.localClippingEnabled = true;
        return function (p, t, px, py, cam) {
          var build = ease(p, 0.02, 0.2), render = ease(p, 0.22, 0.5), y = mix(2.6, -2.6, render);
          /* metal above the line of light, clay below it */
          above.constant = -y; below.constant = y;
          clay.visible = build > 0.02; metal.visible = render > 0.001;
          clay.material.opacity = build;
          wire.material.opacity = 1 - 0.92 * render;
          blade.position.set(0, y, 1.2); blade.material.opacity = Math.sin(Math.PI * render);
          obj.rotation.y = mix(-1.15, 0.5, p) + px * 0.35 + Math.sin(t * 0.4) * 0.05;
          var a = ease(p, 0.55, 1);
          cam.position.set(Math.sin(a * 0.9) * 3, mix(0.3, 1.1, a) - py * 0.4, mix(9.5, 7.4, ease(p, 0, 0.5))); cam.lookAt(0, 0, 0);
        };
      }
    };

    var built = {}, active = null, raf = 0, dirty = true, time = 0, last = 0;
    var pointer = { x: 0, y: 0 }, look = { x: 0, y: 0 };
    var camera = new T.PerspectiveCamera(38, 1, 0.1, 80);
    if (S7.finePointer) window.addEventListener('pointermove', function (e) { pointer.x = e.clientX / window.innerWidth - 0.5; pointer.y = e.clientY / window.innerHeight - 0.5; }, { passive: true });

    function size() {
      if (!active) return;
      var host = active.stage, w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      /* keep the subject whole on narrow screens */
      camera.fov = camera.aspect < 1.2 ? Math.min(70, 2 * Math.atan(Math.tan(19 * Math.PI / 180) * 1.25 / camera.aspect) * 180 / Math.PI) : 38;
      camera.updateProjectionMatrix();
    }
    var shown = 0;
    function draw(now) {
      raf = requestAnimationFrame(draw);
      var dt = Math.min((now - last) / 1000 || 0, 0.05);
      last = now; time += dt;
      var r = active.el.getBoundingClientRect(), target = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
      shown += (target - shown) * Math.min(1, dt * 9);
      look.x += (pointer.x - look.x) * 0.05; look.y += (pointer.y - look.y) * 0.05;
      active.update(shown, time, look.x, look.y, camera);
      renderer.render(active.scene, camera);
      active.stage.setAttribute('data-p', shown.toFixed(2));
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }
    function show(s) {
      stop();
      if (!s || document.hidden) return;
      if (!built[s.id]) {
        var scene = new T.Scene();
        scene.background = new T.Color(0x03040E);
        scene.fog = new T.Fog(0x03040E, 14, 34);
        built[s.id] = { scene: scene, update: MAKERS[s.id](scene), el: s.el, stage: $('.world-stage', s.el) };
      }
      if (active !== built[s.id]) {
        active = built[s.id];
        active.stage.appendChild(renderer.domElement);
        var r = s.el.getBoundingClientRect();
        shown = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
        size();
        s.el.classList.add('is-live');
      }
      last = 0;
      raf = requestAnimationFrame(draw);
    }

    var seen = new Map();
    var visible = function () {
      var best = null, most = 0;
      seen.forEach(function (ratio, s) { if (ratio > most) { most = ratio; best = s; } });
      return best;
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var s = sets.filter(function (x) { return x.el === e.target; })[0];
        if (e.isIntersecting) seen.set(s, e.intersectionRect.height + 1); else seen.delete(s);
      });
      show(visible());
    }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
    sets.forEach(function (s) { io.observe(s.el); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else show(visible()); });
    window.addEventListener('resize', size);
    renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); drop(); io.disconnect(); });
    window.addEventListener('pagehide', function (e) {
      if (e.persisted) return;
      stop(); io.disconnect();
      Object.keys(built).forEach(function (k) {
        built[k].scene.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) [].concat(o.material).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); });
        });
      });
      renderer.dispose();
    });
  }
})();
