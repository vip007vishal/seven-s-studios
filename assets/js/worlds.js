/* Services: one camera move through the six disciplines.
   Every set ends on an image that the next set starts from (a screen becomes a print, a swatch becomes an
   interface card, a video card becomes a film frame, a poster becomes particles, particles become the S),
   so each cut is a match cut. One renderer; it draws only when something has changed; only the current
   set and its neighbours stay in memory. Without WebGL, with reduced motion or with Save-Data the section
   is not built and the chapters read as before. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$;
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
  if (!S7.motion || !document.body.classList.contains('page-services')) return;
  if (navigator.connection && navigator.connection.saveData) return;
  var probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  var index = $('.sv-index');
  if (!index) return;

  var W = 'portfolio/web-development/', P = 'assets/img/work/portfolio/graphic-design/posters/', R = 'assets/img/work/portfolio/3d-animation/';
  var SETS = [
    { id: 'web-development', title: 'Digital architecture', line: 'Screens stand like walls. One of them is the way through.' },
    { id: 'graphic-design', title: 'The typographic darkroom', line: 'The screen is now a print, and one lamp finds the others.' },
    { id: 'app-development', title: 'Interface in motion', line: 'A colour swatch becomes the first card of a product.' },
    { id: 'video-production', title: 'The editing room', line: 'The video card is a frame of our own studio film.' },
    { id: 'vfx-cgi', title: 'Beyond the physical', line: 'A rendered poster comes apart and gathers into a letter.' },
    { id: '3d-animation', title: 'Matter and movement', line: 'Wire, clay, structure, brushed metal, polish.' }
  ];
  var N = SETS.length;

  var section = document.createElement('section');
  section.className = 'journey';
  section.setAttribute('aria-labelledby', 'journey-title');
  section.innerHTML = '<div class="j-stage">'
    + '<h2 class="sr-only" id="journey-title">One camera move through the six disciplines</h2>'
    + '<div class="j-view" aria-hidden="true"></div>'
    + '<div class="j-cap"><p class="meta"></p><p class="j-title"></p><p class="j-line"></p><a class="meta j-read" href="#web-development">Read this discipline <span aria-hidden="true">&darr;</span></a></div>'
    + '<a class="meta j-skip" href="#web-development">Skip the film</a>'
    + '<div class="j-bar" aria-hidden="true">' + SETS.map(function () { return '<i></i>'; }).join('') + '</div>'
    + '</div>';
  index.parentNode.insertBefore(section, index);
  var view = $('.j-view', section), cap = $('.j-cap', section), bars = section.querySelectorAll('.j-bar i');

  var named = -1;
  function caption(i) {
    if (i === named) return;
    named = i;
    var s = SETS[i];
    cap.querySelector('.meta').textContent = 'Set 0' + (i + 1) + ' / 0' + N;
    cap.querySelector('.j-title').textContent = s.title;
    cap.querySelector('.j-line').textContent = s.line;
    cap.querySelector('.j-read').setAttribute('href', '#' + s.id);
    cap.classList.remove('is-new'); void cap.offsetWidth; cap.classList.add('is-new');
  }
  caption(0);

  var started = false;
  var near = new IntersectionObserver(function (en) {
    if (started || !en[en.length - 1].isIntersecting) return;
    started = true; near.disconnect();
    import(THREE_URL).then(build).catch(function (e) { console.warn('The journey is unavailable.', e.message); drop(); });
  }, { rootMargin: '1200px 0px' });
  near.observe(section);
  function drop() { section.remove(); if (window.ScrollTrigger) ScrollTrigger.refresh(); }

  /* the same numbers on every visit */
  function seeded(a) {
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function build(T) {
    var small = window.matchMedia('(max-width: 760px)').matches;
    var cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    var tier = small || cores <= 4 || mem <= 4 ? 0 : (cores >= 8 && mem >= 8 ? 2 : 1);
    var renderer;
    try { renderer = new T.WebGLRenderer({ antialias: tier > 0, powerPreference: 'high-performance' }); } catch (e) { return drop(); }
    var ratio = Math.min(window.devicePixelRatio || 1, [1.1, 1.3, 1.6][tier]);
    renderer.setPixelRatio(ratio);
    renderer.localClippingEnabled = true;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    view.appendChild(renderer.domElement);
    var camera = new T.PerspectiveCamera(38, 1, 0.1, 80);
    var dirty = true;

    var loader = new T.TextureLoader(), cache = {};
    var tex = function (url) {
      if (cache[url]) return cache[url];
      var t = loader.load(url, function () { dirty = true; wake(); });
      t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return (cache[url] = t);
    };
    /* a texture cropped from the middle of a wider or taller image */
    var crop = function (url, from, to) {
      var key = url + to;
      if (cache[key]) return cache[key];
      var t = loader.load(url, function () { dirty = true; wake(); });
      t.colorSpace = T.SRGBColorSpace;
      if (to > from) { t.repeat.set(1, from / to); t.offset.set(0, (1 - from / to) / 2); }
      else { t.repeat.set(to / from, 1); t.offset.set((1 - to / from) / 2, 0); }
      return (cache[key] = t);
    };
    var canvasTex = function (w, h, draw) {
      var key = 'canvas' + w + h + draw.name;
      if (cache[key]) return cache[key];
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      var t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return (cache[key] = t);
    };
    var envMap = null;
    function environment() {
      if (envMap) return envMap;
      var env = new T.Scene();
      env.background = new T.Color(0x03040E);
      var panel = function (c, k, w, h, x, y, z) {
        var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
      };
      panel(0xffffff, 3.6, 8, 4.5, -4.5, 5, 5); panel(0x6d20f5, 5, 1.2, 9, 7, 0.5, -1); panel(0xf4f4f6, 1.8, 11, 0.6, 0, 1.4, 8); panel(0x9ea0ae, 0.6, 12, 5, 0, -2, 9);
      var pm = new T.PMREMGenerator(renderer);
      envMap = pm.fromScene(env, 0.04).texture;
      pm.dispose();
      return envMap;
    }

    var ease = function (p, a, b) { var t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
    var mix = function (a, b, t) { return a + (b - a) * t; };
    var plane = function (w, h, map, extra) {
      var o = { map: map || null, side: T.DoubleSide, toneMapped: false, fog: false };
      for (var k in extra) o[k] = extra[k];
      return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(o));
    };
    var outline = function (mesh, color, opacity) {
      var l = new T.LineSegments(new T.EdgesGeometry(mesh.geometry), new T.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
      mesh.add(l);
      return l;
    };
    /* the distance at which a w x h plane covers the whole frame: both sides of every cut use it */
    var cover = function (w, h) { return Math.min(h / 2, w / 2 / camera.aspect) / Math.tan(camera.fov * Math.PI / 360) * 0.98; };
    var shoot = function (x, y, z, tx, ty, tz) { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); };

    function swatch(c, w, h) {
      c.fillStyle = '#6d20f5'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f4f4f6'; c.textBaseline = 'alphabetic';
      c.font = 'italic ' + h * 0.62 + 'px "Instrument Serif", serif'; c.fillText('Aa', w * 0.06, h * 0.66);
      ['#03040e', '#a98bef', '#d5d7df', '#f4f4f6'].forEach(function (col, i) { c.fillStyle = col; c.fillRect(w * (0.06 + i * 0.1), h * 0.8, w * 0.09, h * 0.1); });
      c.fillStyle = '#f4f4f6'; c.font = '500 ' + h * 0.05 + 'px "IBM Plex Mono", monospace'; c.fillText('#6D20F5', w * 0.72, h * 0.88);
    }
    var VOID = R + 'Void_Station_Poster_2-960.webp', FRAME_A = 2.336, POSTER_A = 16 / 9;

    /* the letter, shared by the last two sets */
    function letter() {
      var shape = new T.Shape(), vx = function (x) { return (x - 500) / 230; }, vy = function (y) { return (500 - y) / 230; };
      (window.SEVEN_EMBLEM ? window.SEVEN_EMBLEM.segments : []).forEach(function (s) {
        if (s[0] === 'M') shape.moveTo(vx(s[1]), vy(s[2]));
        else if (s[0] === 'L') shape.lineTo(vx(s[1]), vy(s[2]));
        else if (s[0] === 'Q') shape.quadraticCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]));
        else if (s[0] === 'C') shape.bezierCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]), vx(s[5]), vy(s[6]));
      });
      var solid = new T.ExtrudeGeometry(shape, { depth: 0.6, curveSegments: tier ? 18 : 8, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.04, bevelOffset: -0.04, bevelSegments: tier ? 6 : 3 });
      solid.computeBoundingBox();
      var mid = solid.boundingBox.getCenter(new T.Vector3());
      solid.translate(-mid.x, -mid.y, -mid.z);
      return { shape: shape, solid: solid, mid: mid };
    }
    /* points spread evenly over the face of the letter */
    function onLetter(count, rnd) {
      var l = letter(), g = new T.ShapeGeometry(l.shape, 24).toNonIndexed(), a = g.attributes.position, areas = [], total = 0;
      for (var i = 0; i < a.count; i += 3) {
        total += Math.abs((a.getX(i + 1) - a.getX(i)) * (a.getY(i + 2) - a.getY(i)) - (a.getX(i + 2) - a.getX(i)) * (a.getY(i + 1) - a.getY(i)));
        areas.push(total);
      }
      var out = new Float32Array(count * 3);
      for (var n = 0; n < count; n++) {
        var r = rnd() * total, lo = 0, hi = areas.length - 1;
        while (lo < hi) { var m = lo + hi >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
        var u = rnd(), v = rnd(), j = lo * 3;
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        out[n * 3] = a.getX(j) + u * (a.getX(j + 1) - a.getX(j)) + v * (a.getX(j + 2) - a.getX(j)) - l.mid.x;
        out[n * 3 + 1] = a.getY(j) + u * (a.getY(j + 1) - a.getY(j)) + v * (a.getY(j + 2) - a.getY(j)) - l.mid.y;
        out[n * 3 + 2] = 0.3;
      }
      g.dispose(); l.solid.dispose();
      return out;
    }
    var CLOUD = { x: [110, 170, 230][tier], y: [62, 96, 130][tier] };

    /* each maker fills a scene and returns update(v, pointerX, pointerY); v runs 0..1 between two cuts */
    var MAKERS = [
      function (scene) { // 1: architecture
        var shots = ['morrow', 'construct', 'curalor', 'pixtruct', 'gargantua', 'chicken-dinner'].map(function (n) { return tex(W + n + '/desktop-1-720.webp'); });
        var walls = [], rows = 5;
        for (var i = 0; i < rows * 2; i++) {
          var side = i % 2 ? 1 : -1, m = plane(4.2, 2.63, shots[i % shots.length], { fog: true });
          m.userData = { x: side * 3.6, y: i % 4 < 2 ? 0.4 : -0.3, z: -Math.floor(i / 2) * 3.4, side: side, order: i };
          outline(m, 0xa98bef, 0.55);
          scene.add(m); walls.push(m);
        }
        var floor = new T.GridHelper(70, 70, 0x6d20f5, 0x1a1c3a);
        floor.position.y = -2.3; scene.add(floor);
        var door = plane(4.8, 3.333, tex(W + 'autosphere/desktop-1-720.webp'));
        door.position.z = -18; scene.add(door);
        var edge = outline(door, 0xf4f4f6, 0.9);
        return function (v, px, py) {
          walls.forEach(function (m) {
            var u = m.userData, a = ease(v, u.order * 0.012 - 0.06, u.order * 0.012 + 0.2);
            m.position.set(u.x + u.side * (1 - a) * 7, u.y + (1 - a) * (u.order % 3 - 1) * 3, u.z);
            m.rotation.y = -u.side * mix(1.45, 0.8, a);
          });
          var go = ease(v, 0.08, 0.74), arrive = ease(v, 0.68, 0.97), free = 1 - arrive;
          edge.material.opacity = 0.9 * free;
          var z = mix(mix(10, -6, go), -18 + cover(4.8, 3.333), arrive);
          shoot(px * 0.9 * free, (0.6 - py * 0.4) * free, z, px * 0.3 * free, 0.1 * free, z - 9);
        };
      },
      function (scene) { // 2: the darkroom
        scene.add(new T.AmbientLight(0xffffff, 0.04));
        var lamp = new T.SpotLight(0xfff1e0, 110, 30, 0.44, 0.75, 1.4), violet = new T.PointLight(0x6d20f5, 28, 18, 1.6);
        scene.add(lamp, lamp.target, violet);
        var wall = new T.Mesh(new T.PlaneGeometry(46, 20), new T.MeshStandardMaterial({ color: 0x14152a, roughness: 0.9 }));
        wall.position.z = -1.6; scene.add(wall);
        var first = plane(4.8, 3.333, tex(W + 'autosphere/desktop-1-720.webp'));
        scene.add(first);
        var files = ['Burgerman-Final', 'Headphones', 'Nike_Shoes2', 'Porsche-Poster', 'Pizzzaria-1', 'Mouse_Main'];
        var at = [[-7.6, 0.3], [-4.6, -0.4], [4.6, 0.3], [7.6, -0.3], [-2.4, 3.5], [2.6, -3.5]];
        var prints = files.map(function (f, i) {
          var m = new T.Mesh(new T.PlaneGeometry(2.4, 3), new T.MeshStandardMaterial({ map: tex(P + f + '-960.webp'), roughness: 0.55 }));
          m.position.set(at[i][0], at[i][1], (i % 3) * 0.2 - 0.3);
          m.rotation.z = (i % 2 ? -1 : 1) * 0.025;
          scene.add(m);
          return m;
        });
        var card = plane(3.2, 2.2, canvasTex(1024, 704, swatch));
        scene.add(card);
        return function (v, px, py) {
          var back = ease(v, 0, 0.24), track = ease(v, 0.2, 0.74), pick = ease(v, 0.6, 0.86), arrive = ease(v, 0.78, 0.98);
          var x = Math.sin(track * Math.PI * 2) * -6.4 * (1 - arrive);
          lamp.position.set(x + px * 3, 2.6 - py * 2, 6);
          lamp.target.position.set(x, 0, 0);
          lamp.intensity = 110 * back; violet.position.set(-x, -1.8, 2.4);
          prints.forEach(function (m) { m.rotation.y = (m.position.x - x) * 0.03; });
          card.visible = v > 0.6;
          card.position.set(0, mix(5.4, 0, pick), 2);
          card.rotation.z = (1 - pick) * 0.3;
          var z = mix(mix(cover(4.8, 3.333), 10.5, back), 2 + cover(3.2, 2.2), arrive), k = back * (1 - arrive);
          shoot(x * 0.55 * k, 0, z, x * 0.7 * k, 0, 0);
        };
      },
      function (scene) { // 3: the interface
        var box = function (c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
        var bars = function (c, x, y, w, n, color) { for (var i = 0; i < n; i++) box(c, x, y + i * 34, w * (1 - (i % 3) * 0.18), 14, 7, color); };
        var part = function (w, h, draw) { return plane(w, h, canvasTex(Math.round(w * 200), Math.round(h * 200), draw), { transparent: true }); };
        var frame = part(3.4, 6, function shell(c, w, h) { box(c, 0, 0, w, h, 56, '#10122a'); c.strokeStyle = '#a98bef'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); });
        var pieces = [
          [part(2.9, 0.62, function head(c, w, h) { box(c, 0, 0, w, h, 24, '#1c1f42'); box(c, 26, 37, 50, 50, 25, '#a98bef'); bars(c, 104, 46, 300, 2, '#8f93b8'); }), 0, 2.45],
          [part(1.38, 1.2, function chart(c, w, h) { box(c, 0, 0, w, h, 28, '#1c1f42'); for (var i = 0; i < 6; i++) box(c, 34 + i * 36, 200 - 24 * (i % 4 + 1), 22, 24 * (i % 4 + 1), 6, '#a98bef'); }), -0.76, -1.3],
          [part(1.38, 1.2, function list(c, w, h) { box(c, 0, 0, w, h, 28, '#d5d7df'); box(c, 30, 30, 60, 60, 16, '#6d20f5'); bars(c, 30, 130, 200, 3, '#3a3d63'); }), 0.76, -1.3],
          [part(2.9, 0.6, function action(c, w, h) { box(c, 0, 0, w, h, 60, '#f4f4f6'); bars(c, 190, 52, 200, 1, '#10122a'); }), 0, -2.35]
        ];
        var card = plane(3.2, 2.2, canvasTex(1024, 704, swatch));
        var video = plane(2.9, 2.9 / FRAME_A, tex('assets/media/frame-1.webp'));
        var rig = new T.Group();
        frame.position.z = -0.15;
        rig.add(frame, card, video);
        pieces.forEach(function (q) { rig.add(q[0]); });
        scene.add(rig);
        return function (v, px, py) {
          var back = ease(v, 0.02, 0.3), build = ease(v, 0.14, 0.62), arrive = ease(v, 0.72, 0.97), apart = 1 - build, free = back * (1 - arrive);
          card.position.set(0, mix(0, 1.13, build), 0.02);
          card.scale.setScalar(mix(1, 0.9, build));
          frame.material.opacity = build;
          video.position.set(0, -0.28, 0.04 + apart * 2.4);
          video.material.transparent = true; video.material.opacity = ease(v, 0.2, 0.45);
          pieces.forEach(function (q, i) {
            q[0].position.set(q[1] + apart * (i % 2 ? 1 : -1) * (2 + i), q[2] + apart * (i - 1.5) * 1.3, apart * (i - 1) * 1.6);
            q[0].rotation.set(0, apart * (i % 2 ? -0.8 : 0.8), 0);
            q[0].material.opacity = ease(v, 0.1, 0.3) * (1 - 0.9 * arrive);
          });
          rig.rotation.set(-py * 0.14 * free, (mix(-0.55, 0.35, ease(v, 0.2, 0.75)) + px * 0.25) * free, 0);
          var z = mix(mix(cover(3.2, 2.2), 12, back), 0.04 + cover(2.9, 2.9 / FRAME_A), arrive);
          shoot(0, -0.28 * arrive, z, 0, -0.28 * arrive, 0);
        };
      },
      function (scene) { // 4: the editing room
        var sprocket = canvasTex(512, 288, function strip(c, w, h) { c.fillStyle = '#05060f'; c.fillRect(0, 0, w, h); c.fillStyle = '#d5d7df'; for (var i = 0; i < 8; i++) { c.fillRect(16 + i * 64, 10, 32, 20); c.fillRect(16 + i * 64, h - 30, 32, 20); } });
        var fw = 2.9, fh = 2.9 / FRAME_A, gap = 3.15, cells = [];
        for (var k = -3; k <= 10; k++) {
          var g = new T.Group(), back = plane(3.1, 1.75, sprocket);
          back.position.z = -0.012;
          var src = k === 7 ? crop(VOID, POSTER_A, FRAME_A) : tex('assets/media/frame-' + (((k % 6) + 6) % 6 + 1) + '.webp');
          g.add(back, plane(fw, fh, src));
          g.userData = k;
          scene.add(g); cells.push(g);
        }
        /* the monitor plays the studio's own film while the strip runs beneath it */
        var film = document.createElement('video');
        film.muted = true; film.loop = true; film.playsInline = true; film.preload = 'none';
        var screen = plane(6.4, 6.4 / FRAME_A, null, { color: 0x000000, transparent: true, opacity: 0 });
        screen.position.set(0, 2.55, -1.4); scene.add(screen);
        var feed = null, paced = false;
        var roll = function (on) {
          if (on) {
            if (!feed) {
              film.src = 'assets/media/studio-ident-sm.mp4';
              feed = new T.VideoTexture(film); feed.colorSpace = T.SRGBColorSpace;
              paced = S7.videoFrames(film, function () { if (S7.worldsWake) S7.worldsWake(); });
              screen.material.map = feed; screen.material.color.set(0xffffff); screen.material.needsUpdate = true;
            }
            if (film.paused) { var p = film.play(); if (p) p.catch(function () {}); }
          } else if (!film.paused) film.pause();
        };
        var head = plane(0.022, 2.5, null, { color: 0xf4f4f6, transparent: true }); head.position.z = 0.08; scene.add(head);
        scene.userData = { rest: function () { roll(false); }, live: function () { return !paced && !film.paused; }, free: function () { roll(false); film.removeAttribute('src'); film.load(); if (feed) feed.dispose(); } };
        return function (v, px, py) {
          var open = ease(v, 0.02, 0.28), run = ease(v, 0.2, 0.84), arrive = ease(v, 0.78, 0.97), free = open * (1 - arrive);
          var offset = run * 7 * gap;
          cells.forEach(function (g) {
            var x = g.userData * gap - offset;
            g.position.set(x, 0, -x * x * 0.012);
            g.rotation.y = x * 0.02;
          });
          screen.material.opacity = free;
          head.material.opacity = free;
          roll(free > 0.05);
          var z = mix(cover(fw, fh), 11, free);
          shoot(px * 1.6 * free, (1.1 - py) * free, z, 0, 1 * free, 0);
        };
      },
      function (scene) { // 5: beyond the physical
        var rnd = seeded(7), geo = new T.PlaneGeometry(6.4, 6.4 / POSTER_A, CLOUD.x, CLOUD.y), count = geo.attributes.position.count;
        var seed = new Float32Array(count);
        for (var i = 0; i < count; i++) seed[i] = rnd();
        geo.setAttribute('seed', new T.BufferAttribute(seed, 1));
        geo.setAttribute('aim', new T.BufferAttribute(onLetter(count, seeded(21)), 3));
        var mat = new T.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { map: { value: tex(VOID) }, apart: { value: 0 }, gather: { value: 0 }, show: { value: 0 }, turn: { value: 0 }, size: { value: 1 } },
          vertexShader: 'attribute float seed; attribute vec3 aim; uniform float apart, gather, turn, size; varying vec2 vUv; varying float vHot, vGo;'
            + 'void main(){ vUv = uv; float wave = clamp(apart * 1.6 - uv.y * 0.6, 0.0, 1.0); float a = seed * 6.2831 + turn * 4.0 + position.y;'
            + 'vec3 q = position + vec3(cos(a) * (0.4 + seed * 2.2), sin(a * 1.3) * 0.8 + seed * 1.4, sin(a) * (0.8 + seed * 2.6)) * wave * wave;'
            + 'float g = smoothstep(seed * 0.4, 0.6 + seed * 0.4, gather); q = mix(q, aim, g);'
            + 'vHot = wave; vGo = g; vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * (1.0 - wave * 0.4) * (9.0 / -mv.z); }',
          fragmentShader: 'uniform sampler2D map; uniform float show; varying vec2 vUv; varying float vHot, vGo;'
            + 'void main(){ vec3 c = pow(texture2D(map, vUv).rgb, vec3(0.8)) * 1.3; c = mix(c, vec3(0.55, 0.3, 1.0) * (0.5 + c.r), vHot * 0.8); c = mix(c, vec3(0.86, 0.87, 0.93), vGo); gl_FragColor = vec4(c, show * (1.0 - vHot * 0.3 * (1.0 - vGo)));'
            + '\n#include <colorspace_fragment>\n }'
        });
        var cloud = new T.Points(geo, mat); scene.add(cloud);
        var still = plane(2.9, 2.9 / FRAME_A, crop(VOID, POSTER_A, FRAME_A), { transparent: true });
        still.position.z = 0.02; scene.add(still);
        var whole = plane(6.4, 6.4 / POSTER_A, tex(VOID), { transparent: true }); scene.add(whole);
        return function (v, px, py) {
          var back = ease(v, 0.02, 0.24), apart = ease(v, 0.3, 0.56), gather = ease(v, 0.6, 0.92), free = back * (1 - gather);
          still.material.opacity = 1 - ease(v, 0.02, 0.14);
          still.visible = still.material.opacity > 0.01;
          whole.material.opacity = ease(v, 0.02, 0.14) * (1 - ease(v, 0.28, 0.34));
          whole.visible = whole.material.opacity > 0.01;
          mat.uniforms.show.value = ease(v, 0.27, 0.33);
          mat.uniforms.apart.value = apart;
          mat.uniforms.gather.value = gather;
          mat.uniforms.turn.value = v;
          /* points just wide enough to read as a surface */
          mat.uniforms.size.value = renderer.domElement.height / CLOUD.y * 0.36;
          var z = mix(cover(2.9, 2.9 / FRAME_A), Math.max(9, cover(6.4, 3.6) * 1.35), back);
          z = mix(z, fit(), gather);
          shoot(px * 1.2 * free, -py * 0.8 * free, z, 0, 0, 0);
        };
      },
      function (scene) { // 6: matter
        var l = letter(), geo = l.solid;
        var above = new T.Plane(new T.Vector3(0, 1, 0), 0), below = new T.Plane(new T.Vector3(0, -1, 0), 0);
        var env = environment();
        var states = [
          new T.MeshStandardMaterial({ color: 0x8c8794, roughness: 0.95 }),
          new T.MeshStandardMaterial({ color: 0xa9abb8, roughness: 0.55, metalness: 0.55, flatShading: true, envMap: env }),
          new T.MeshStandardMaterial({ color: 0xc9cbd6, roughness: 0.42, metalness: 1, envMap: env, envMapIntensity: 2 }),
          new T.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.1, metalness: 1, envMap: env, envMapIntensity: 2.8 })
        ];
        var fresh = new T.Mesh(geo, states[0]), old = new T.Mesh(geo, states[0]);
        var wire = new T.LineSegments(new T.EdgesGeometry(geo, 12), new T.LineBasicMaterial({ color: 0xa98bef, transparent: true }));
        var dots = new T.BufferGeometry();
        dots.setAttribute('position', new T.BufferAttribute(onLetter((CLOUD.x + 1) * (CLOUD.y + 1), seeded(21)), 3));
        var mist = new T.Points(dots, new T.PointsMaterial({ color: 0xdcdde7, size: 0.028, transparent: true }));
        var obj = new T.Group(); obj.add(fresh, old, wire, mist); scene.add(obj);
        var key = new T.DirectionalLight(0xffffff, 2.4); key.position.set(-4, 5, 4);
        var rim = new T.DirectionalLight(0x6d20f5, 5); rim.position.set(5, -1, -3);
        scene.add(key, rim, new T.AmbientLight(0xffffff, 0.12));
        var line = plane(6, 0.018, null, { color: 0xf4f4f6, transparent: true }); line.position.z = 1.1; scene.add(line);
        var floor = new T.GridHelper(40, 40, 0x2a2d55, 0x14162c); floor.position.y = -2.7; scene.add(floor);
        var SWEEPS = [[0.14, 0.3], [0.32, 0.46], [0.48, 0.62], [0.66, 0.84]];
        return function (v, px, py) {
          var k = 0;
          while (k < SWEEPS.length - 1 && v >= SWEEPS[k + 1][0]) k++;
          var run = ease(v, SWEEPS[k][0], SWEEPS[k][1]), y = mix(2.6, -2.6, run);
          fresh.material = states[k]; fresh.visible = v > SWEEPS[0][0];
          old.visible = k > 0 && run < 1; if (k > 0) old.material = states[k - 1];
          fresh.material.clippingPlanes = [above]; if (k > 0) old.material.clippingPlanes = [below];
          above.constant = -y; below.constant = y;
          mist.material.opacity = 1 - ease(v, 0.02, 0.14); mist.visible = mist.material.opacity > 0.01;
          wire.material.opacity = ease(v, 0.02, 0.12) * (1 - ease(v, 0.16, 0.34));
          line.position.y = y; line.material.opacity = Math.sin(Math.PI * run);
          var orbit = ease(v, 0.1, 0.9), free = ease(v, 0, 0.2);
          obj.rotation.y = (Math.sin(orbit * Math.PI * 2) * -0.7 + px * 0.3) * free;
          var a = Math.sin(orbit * Math.PI) * 0.45;
          shoot(Math.sin(a) * fit(), (0.9 * Math.sin(orbit * Math.PI) - py * 0.4) * free, Math.cos(a) * fit(), 0, 0, 0);
        };
      }
    ];
    /* one distance that holds the whole letter, used on both sides of the last cut */
    function fit() { return Math.max(9, 2.9 / (camera.aspect * Math.tan(camera.fov * Math.PI / 360))); }

    var built = [], current = -1;
    function get(i) {
      if (built[i]) return built[i];
      var scene = new T.Scene();
      scene.background = new T.Color(0x03040E);
      scene.fog = new T.Fog(0x03040E, 14, 36);
      var update = MAKERS[i](scene);
      return (built[i] = { scene: scene, update: update });
    }
    function free(i) {
      var s = built[i];
      if (!s) return;
      if (s.scene.userData.free) s.scene.userData.free();
      s.scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach(function (m) { m.dispose(); });
      });
      built[i] = null;
    }

    var pointer = { x: 0, y: 0 }, look = { x: 0, y: 0 }, shown = -1, visible = false, raf = 0, last = 0, slow = 0;
    if (S7.finePointer) window.addEventListener('pointermove', function (e) { pointer.x = e.clientX / window.innerWidth - 0.5; pointer.y = e.clientY / window.innerHeight - 0.5; }, { passive: true });

    function size() {
      var w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = camera.aspect < 1 ? 46 : 38;
      camera.updateProjectionMatrix();
      dirty = true;
      wake();
    }
    /* frames are requested only while something is changing; anything that changes the picture calls wake */
    function wake() { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(draw); } }
    S7.worldsWake = function () { dirty = true; if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); };
    window.addEventListener('scroll', wake, { passive: true });
    if (S7.finePointer) window.addEventListener('pointermove', wake, { passive: true });
    function progress() {
      var r = section.getBoundingClientRect(), run = r.height - view.clientHeight;
      return Math.min(1, Math.max(0, -r.top / Math.max(1, run)));
    }
    function draw(now) {
      raf = 0;
      var dt = Math.min(now - last || 16, 80);
      last = now;
      var target = progress() * N, jump = Math.abs(target - shown) > 1.2;
      var next = shown < 0 || jump ? target : shown + (target - shown) * Math.min(1, dt / 110);
      if (Math.abs(target - next) < 0.001) next = target;
      var lx = look.x + (pointer.x - look.x) * 0.06, ly = look.y + (pointer.y - look.y) * 0.06;
      var i = Math.min(N - 1, Math.floor(next));
      var moved = next !== shown || Math.abs(lx - look.x) + Math.abs(ly - look.y) > 0.0004;
      var live = current >= 0 && built[current] && built[current].scene.userData.live && built[current].scene.userData.live();
      look.x = lx; look.y = ly; shown = next;
      if (!moved && !dirty && !live) return; // a still frame is not redrawn
      dirty = false;
      if (i !== current) {
        if (built[current] && built[current].scene.userData.rest) built[current].scene.userData.rest();
        current = i;
        for (var k = 0; k < N; k++) if (Math.abs(k - i) > 1) free(k);
        caption(i);
        section.classList.remove('is-cut'); void section.offsetWidth; if (i > 0) section.classList.add('is-cut');
      }
      var v = Math.min(1, next - i), s = get(i), t0 = performance.now();
      s.update(v, lx, ly);
      renderer.render(s.scene, camera);
      section.setAttribute('data-at', (i + v).toFixed(2));
      for (var b = 0; b < N; b++) bars[b].style.setProperty('--p', Math.min(1, Math.max(0, next - b)).toFixed(3));
      /* build the neighbour before it is needed, so a cut never stalls */
      if (v > 0.6 && i < N - 1 && !built[i + 1]) { get(i + 1); }
      /* a machine that cannot keep up gets fewer pixels */
      slow = performance.now() - t0 > 24 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 20 && ratio > 1) { ratio = 1; renderer.setPixelRatio(ratio); size(); slow = 0; }
      var rolling = built[current] && built[current].scene.userData.live && built[current].scene.userData.live();
      if ((moved || dirty || rolling) && !raf) raf = requestAnimationFrame(draw);
    }
    function sync() {
      var should = visible && !document.hidden;
      if (should && !raf) { last = 0; dirty = true; raf = requestAnimationFrame(draw); }
      if (!should && raf) {
        cancelAnimationFrame(raf); raf = 0;
        if (built[current] && built[current].scene.userData.rest) built[current].scene.userData.rest();
      }
    }
    var io = new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; sync(); });
    io.observe(section);
    var ro = new ResizeObserver(size);
    ro.observe(view);
    document.addEventListener('visibilitychange', sync);
    renderer.domElement.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); visible = false; sync(); io.disconnect(); ro.disconnect(); drop();
    });
    window.addEventListener('pagehide', function (e) {
      if (e.persisted) return;
      visible = false; sync(); io.disconnect(); ro.disconnect();
      for (var k = 0; k < N; k++) free(k);
      Object.keys(cache).forEach(function (k) { cache[k].dispose(); });
      if (envMap) envMap.dispose();
      renderer.dispose();
    });
    size();
    section.classList.add('is-live');
  }
})();
