/* Act 02, the digital corridor. The camera comes out of the emblem facing the AutoSphere footage and
   travels through four environments, one per project, each leaving in its own way. One renderer; it draws
   only when the scroll moves or a take is playing. Without motion, WebGL or with Save-Data the plain list
   of projects stays exactly as it was. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var web = $('#websites');
  var link = navigator.connection || {};
  if (!web || !S7.motion || link.saveData || /2g/.test(link.effectiveType || '')) return;
  try {
    var probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  } catch (e) { return; }

  var small = window.matchMedia('(max-width: 760px)').matches;
  var IDS = ['autosphere', 'morrow', 'curalor', 'pixtruct'];
  var items = $$('.web-item', web);
  var projects = IDS.map(function (id, i) {
    var li = items[i];
    return {
      id: id,
      name: $('.web-cap b', li).textContent,
      kind: $('.web-cap .muted', li).textContent,
      status: $('.web-status', li).textContent,
      tone: $('.web-status', li).style.getPropertyValue('--tone')
    };
  });
  var LIVE = { autosphere: 'https://autosphere-lovat.vercel.app/', morrow: 'https://morrow-taupe.vercel.app/', curalor: 'https://curalor.vercel.app/', pixtruct: 'https://pixtruct.vercel.app/' };
  var N = IDS.length;

  var section = document.createElement('section');
  section.className = 'corridor';
  section.setAttribute('aria-label', 'Four websites, filmed');
  section.innerHTML = '<div class="co-stage"><div class="co-view" aria-hidden="true"></div>'
    + '<div class="co-cap"><p class="meta co-count"></p><h3 class="co-name"></h3><p class="co-kind"></p><p class="meta co-status"></p>'
    + '<p class="co-links"><a class="btn co-open" href="portfolio.html">View project <span class="arrow" aria-hidden="true">&rarr;</span></a>'
    + '<a class="co-live meta" href="#" target="_blank" rel="noopener">Visit the live site <span aria-hidden="true">&nearr;</span></a></p></div>'
    + '<div class="co-bar" role="group" aria-label="Projects in this sequence">' + projects.map(function (p) { return '<button type="button" aria-label="Go to ' + p.name + '"><i></i></button>'; }).join('') + '</div>'
    + '<a class="co-skip meta" href="#websites">All four as a list <span aria-hidden="true">&darr;</span></a></div>';
  web.parentNode.insertBefore(section, web);
  /* the word strip would sit between the portal and what is behind it, so it plays after the corridor */
  var marquee = $('.marquee');
  if (marquee) web.parentNode.insertBefore(marquee, web);
  web.classList.add('has-corridor');
  var stage = $('.co-stage', section), view = $('.co-view', section), cap = $('.co-cap', section), bars = $$('.co-bar button', section);

  /* until the section reaches the top of the screen the hero is still in front of it, built or not */
  var veil = function () {
    var waiting = section.getBoundingClientRect().top > 1;
    stage.style.opacity = waiting ? 0 : 1;
    stage.style.visibility = waiting ? 'hidden' : '';
  };
  window.addEventListener('scroll', veil, { passive: true });
  window.addEventListener('resize', veil);
  veil();

  var started = false;
  var near = new IntersectionObserver(function (en) {
    if (!en[en.length - 1].isIntersecting || started) return;
    started = true;
    near.disconnect();
    import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js').then(build).catch(function (e) {
      console.warn('Corridor unavailable, keeping the list.', e.message);
      drop();
    });
  }, { rootMargin: '200% 0px' });
  near.observe(section);
  function drop() {
    section.remove();
    web.classList.remove('has-corridor');
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }

  bars.forEach(function (b, i) {
    b.addEventListener('click', function () {
      var top = section.getBoundingClientRect().top + window.scrollY;
      S7.scrollTo(top + (section.offsetHeight - stage.offsetHeight) * (i + 0.42) / N);
    });
  });

  var shown = -1;
  function caption(i) {
    var p = projects[i];
    $('.co-count', cap).textContent = '0' + (i + 1) + ' / 0' + N;
    $('.co-name', cap).textContent = p.name;
    $('.co-kind', cap).textContent = p.kind;
    $('.co-status', cap).textContent = p.status;
    cap.style.setProperty('--tone', p.tone);
    cap.setAttribute('data-id', p.id);
    $('.co-open', cap).href = 'portfolio.html#' + p.id;
    $('.co-live', cap).href = LIVE[p.id];
    cap.classList.remove('is-new');
    void cap.offsetWidth;
    cap.classList.add('is-new');
    bars.forEach(function (b, k) { b.setAttribute('aria-current', String(k === i)); });
  }
  caption(0);

  function build(THREE) {
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { return drop(); }
    var ratio = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6);
    renderer.setPixelRatio(ratio);
    renderer.autoClear = false;
    view.appendChild(renderer.domElement);
    var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    var flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
    var span = function (p, a, b) { var t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
    var mix = function (a, b, t) { return a + (b - a) * t; };
    var SW = 4.8, SH = 2.7;

    /* textures are used as they are, so a screen on the wall matches the portal it came from */
    var loader = new THREE.TextureLoader();
    function still(url) {
      return loader.load(url, function () { dirty = true; wake(); });
    }
    var BASIC_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    function picture(tex, gain) {
      return new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, gain: { value: gain === undefined ? 1 : gain } },
        vertexShader: BASIC_VS,
        fragmentShader: 'uniform sampler2D map; uniform float gain; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * gain, 1.0); }'
      });
    }
    /* a soft pool of light or haze, painted once */
    function glow(inner) {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, inner); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    }
    function light(tex, w, h, x, y, z, opacity) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.set(x, y, z);
      return m;
    }
    function slab(w, h, color, x, y, z) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      return m;
    }
    function outline(w, h, color, opacity) {
      var g = new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h));
      return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
    }

    /* what every station shares: the footage on a framed screen, and its reflection in the floor */
    function room(i, background) {
      var scene = new THREE.Scene();
      scene.background = new THREE.Color(background);
      var poster = still('assets/media/work/' + IDS[i] + '.webp');
      var screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), picture(poster));
      var frame = outline(SW + 0.06, SH + 0.06, 0xd5d7df, 0.55);
      var mirror = new THREE.Mesh(screen.geometry, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { map: { value: poster } },
        vertexShader: BASIC_VS,
        fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { float a = 0.24 * (1.0 - smoothstep(0.0, 0.55, vUv.y)); vec2 s = vec2(0.004, 0.012); vec3 c = (texture2D(map, vUv).rgb + texture2D(map, vUv + s).rgb + texture2D(map, vUv - s).rgb) / 3.0; gl_FragColor = vec4(c, a); }'
      }));
      mirror.scale.y = -1;
      mirror.position.y = -SH - 0.16;
      scene.add(screen, frame, mirror);
      return { scene: scene, screen: screen, mirror: mirror, poster: poster, tex: poster, video: null, objects: [] };
    }

    /* how far back to stand, as a multiple of the covering distance. A tall screen needs its own rule:
       the widest shot there is the one that holds the whole picture. */
    var back = function (m, fill) {
      if (camera.aspect >= 1) return fill * m;
      var whole = SW * 1.12 / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
      return fill + (whole - fill) * Math.min(1.08, (m - 1) / 1.1);
    };
    /* and on a tall screen the picture sits above the middle, clear of the caption */
    var lift = function (d, amount) { return camera.aspect < 1 ? -d * Math.tan(camera.fov * Math.PI / 360) * 0.3 * amount : 0; };
    var MAKERS = [
      function (s) { // automotive showroom: strip lights overhead, a lateral tracking move
        for (var k = -2; k <= 2; k++) {
          var strip = slab(0.09, 9, 0xd5d7df, k * 2.5, 2.9, 1);
          strip.rotation.x = Math.PI / 2;
          s.scene.add(strip);
          var bar = slab(0.035, 5.6, 0x9ea0ae, k * 3.3 + (k < 0 ? -0.6 : 0.6), 0.6, -1.4);
          if (k) s.scene.add(bar);
        }
        s.scene.add(light(glow('rgba(169,176,200,0.34)'), 16, 5, 0, -1.6, -0.6));
        return function (t, fill) {
          var pull = span(t, 0, 0.24), push = span(t, 0.66, 0.86), track = span(t, 0.16, 0.66);
          var d = mix(mix(fill, back(2.1, fill), pull), fill, push);
          var x = mix(0, mix(-2.7, 2.7, track), span(t, 0.04, 0.26)) * (1 - push) * (camera.aspect < 1 ? 0.6 : 1);
          var y = lift(d, pull * (1 - push));
          camera.position.set(x, y - 0.25 * pull * (1 - push), d);
          camera.lookAt(x * 0.3, y, 0);
        };
      },
      function (s) { // an intimate café at dusk: warm pools of light, two prints beside the screen, a slow push
        var warm = glow('rgba(232,174,104,0.5)');
        s.scene.add(light(warm, 11, 8, -4.6, 1.4, -1.2), light(warm, 8, 5, 5.2, -0.8, -0.6, 0.7), light(warm, 9, 2.4, 0, -1.55, 0.6, 0.6));
        var a = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.32), picture(still('portfolio/web-development/morrow/desktop-2-720.webp'), 0.8));
        a.position.set(-3.7, -0.15, 1); a.rotation.y = 0.5;
        var b = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.69), picture(still('portfolio/web-development/morrow/mobile-1.webp'), 0.85));
        b.position.set(3.35, -0.25, 1.4); b.rotation.y = -0.45;
        s.scene.add(a, b);
        return function (t, fill) {
          var push = span(t, 0.66, 0.86), creep = span(t, 0, 0.66);
          var d = mix(mix(back(2.5, fill), back(1.5, fill), creep), fill, push);
          var y = lift(d, 1 - push);
          camera.position.set(mix(0.9, 0.15, creep) * (1 - push), y + mix(0.35, 0.05, creep) * (1 - push), d);
          camera.lookAt(0, y, 0);
        };
      },
      function (s) { // the atelier: tall arches in plum, and a crane that comes down to the screen
        var plum = glow('rgba(138,92,196,0.55)');
        s.scene.add(light(plum, 14, 10, 0, 1.2, -2), light(plum, 6, 6, -4.5, -1, 0, 0.55), light(plum, 6, 6, 4.5, -1, 0, 0.55));
        for (var k = 0; k < 4; k++) {
          var w = 6.4 + k * 1.5, shape = [], r = w / 2, base = -1.7, top = 1.1 + k * 0.28;
          shape.push(new THREE.Vector3(-r, base, 0), new THREE.Vector3(-r, top, 0));
          for (var a = 0; a <= 24; a++) shape.push(new THREE.Vector3(-r * Math.cos(Math.PI * a / 24), top + r * 0.62 * Math.sin(Math.PI * a / 24), 0));
          shape.push(new THREE.Vector3(r, base, 0));
          var arch = new THREE.Line(new THREE.BufferGeometry().setFromPoints(shape), new THREE.LineBasicMaterial({ color: k % 2 ? 0x8a5cc4 : 0xd9c0e8, transparent: true, opacity: 0.62 - k * 0.11 }));
          arch.position.z = 1.6 - k * 1.5;
          s.scene.add(arch);
        }
        var phone = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.56), picture(still('portfolio/web-development/curalor/mobile-1.webp'), 0.85));
        phone.position.set(-3.1, -0.35, 1.3); phone.rotation.y = 0.42;
        s.scene.add(phone);
        return function (t, fill) {
          var down = span(t, 0, 0.6), push = span(t, 0.66, 0.86);
          var d = mix(mix(back(2.6, fill), back(1.62, fill), down), fill, push);
          var y = lift(d, 1 - push);
          camera.position.set(mix(-0.5, 0.35, down) * (1 - push), y + mix(2.3, 0.1, down) * (1 - push), d);
          camera.lookAt(0, y + mix(0.35, 0, down), 0);
        };
      },
      function (s) { // voxel architecture: copper and stone blocks built up around the screen, an arc past them
        var count = small ? 260 : 460;
        var box = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.12 }), count);
        var dummy = new THREE.Object3D(), tint = new THREE.Color(), cells = [];
        var palette = [0xa85f3f, 0x8a5340, 0xc9c2b4, 0x6c6e82, 0x2a2a3c];
        var n = 0;
        while (n < count) {
          var col = Math.floor(rnd() * 34) - 17, depth = Math.floor(rnd() * 14) - 9;
          var x = col * 0.44, z = depth * 0.44;
          if (Math.abs(x) < 3.1 && z > -0.7) continue; // keep the screen and the approach clear
          var tall = 1 + Math.floor(rnd() * rnd() * 11);
          for (var y = 0; y < tall && n < count; y++, n++) cells.push([x, -1.62 + y * 0.44, z, rnd(), palette[Math.floor(rnd() * palette.length)]]);
        }
        cells.forEach(function (c, k) { box.setColorAt(k, tint.setHex(c[4])); });
        var key = new THREE.DirectionalLight(0xffe2cc, 2.2); key.position.set(4, 6, 5);
        s.scene.add(box, key, new THREE.AmbientLight(0x8890b0, 0.7));
        var built = -1;
        return function (t, fill) {
          var rise = span(t, 0, 0.45);
          if (Math.abs(rise - built) > 0.002) {
            built = rise;
            cells.forEach(function (c, k) {
              var k2 = clamp((rise * 1.6 - c[3]) * 2.2);
              dummy.position.set(c[0], c[1] - (1 - k2) * 3, c[2]);
              dummy.scale.setScalar(Math.max(0.001, k2));
              dummy.updateMatrix();
              box.setMatrixAt(k, dummy.matrix);
            });
            box.instanceMatrix.needsUpdate = true;
          }
          var arc = span(t, 0, 0.7), push = span(t, 0.66, 0.86);
          var d = mix(mix(back(2.55, fill), back(1.62, fill), arc), fill, push), y = lift(d, 1 - push);
          var az = mix(-0.55, 0.16, arc) * (1 - push), el = 0.14 * (1 - push);
          camera.position.set(d * Math.sin(az) * Math.cos(el), y + d * Math.sin(el), d * Math.cos(az) * Math.cos(el));
          camera.lookAt(0, y, 0);
        };
      }
    ];

    /* leaving a project: its take fills the frame, then opens onto the next room in its own way */
    var cover = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: null }, k: { value: 0 }, kind: { value: 0 }, crop: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1.6 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D map; uniform float k, aspect; uniform int kind; uniform vec2 crop; varying vec2 vUv;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }',
        'vec3 take(vec2 uv) { return texture2D(map, (uv - 0.5) * crop + 0.5).rgb; }',
        'void main() {',
        '  vec2 uv = vUv; vec3 col = take(uv); float a = 1.0;',
        '  if (kind == 0) {',            // a showroom strip light wipes it away
        '    float x = uv.x + (uv.y - 0.5) * 0.28, edge = mix(-0.2, 1.22, k);',
        '    a = smoothstep(edge - 0.004, edge + 0.004, x);',
        '    col += vec3(0.9, 0.92, 1.0) * exp(-abs(x - edge) * 34.0) * step(0.001, k);',
        '  } else if (kind == 1) {',     // the evening light burns through, warm from the window side
        '    float n = hash(floor(uv * vec2(aspect, 1.0) * 5.0)) * 0.12;',
        '    float f = distance(uv * vec2(aspect, 1.0), vec2(0.15 * aspect, 0.8)) / (aspect + 0.3) + n;',
        '    float e = k * 1.35 - 0.08;',
        '    a = smoothstep(e - 0.08, e + 0.08, f);',
        '    col += vec3(1.0, 0.68, 0.36) * exp(-abs(f - e) * 16.0) * smoothstep(0.0, 0.1, k) * 0.9;',
        '  } else if (kind == 2) {',     // the atelier curtain parts
        '    float side = sign(uv.x - 0.5), gap = k * k * 0.56, x = abs(uv.x - 0.5) - gap;',
        '    a = step(0.0, x);',
        '    float fold = sin(x * 70.0) * 0.5 + 0.5;',
        '    col = take(vec2(0.5 + side * max(x, 0.0), uv.y)) * (1.0 - 0.5 * fold * smoothstep(0.0, 0.5, k)) * (1.0 - 0.35 * k);',
        '    col += vec3(0.66, 0.5, 0.9) * exp(-x * 90.0) * step(0.001, k);',
        '  } else {',                    // taken down block by block
        '    vec2 grid = vec2(floor(9.0 * aspect), 9.0), cell = floor(uv * grid);',
        '    float order = hash(cell) * 0.45 + (1.0 - cell.y / grid.y) * 0.45;',
        '    float g = clamp((k * 1.25 - order) * 3.0, 0.0, 1.0);',
        '    vec2 local = fract(uv * grid) - 0.5;',
        '    a = step(max(abs(local.x), abs(local.y)), 0.5 * (1.0 - g));',
        '    col *= 1.0 - 0.5 * g;',
        '  }',
        '  gl_FragColor = vec4(col, a);',
        '}'
      ].join('\n')
    });
    var coverScene = new THREE.Scene();
    coverScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cover));

    var rooms = [null, null, null, null];
    function get(i) {
      if (!rooms[i]) { rooms[i] = room(i, [0x05060f, 0x0d0806, 0x0c0614, 0x07070d][i]); rooms[i].move = MAKERS[i](rooms[i]); }
      return rooms[i];
    }
    function free(i) {
      var s = rooms[i];
      if (!s) return;
      stop(s);
      s.scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        [].concat(o.material || []).forEach(function (m) {
          var t = m.map || (m.uniforms && m.uniforms.map && m.uniforms.map.value);
          if (t) t.dispose();
          m.dispose();
        });
      });
      rooms[i] = null;
    }

    /* footage: fetched only for the room in frame and the one after it */
    function roll(s, i) {
      if (s.video) { if (s.video.paused) s.video.play().catch(function () {}); return; }
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      v.src = 'assets/media/work/' + IDS[i] + (small ? '-sm' : '') + '.mp4';
      s.video = v;
      s.paced = S7.videoFrames(v, function () { if (s.video === v) { dirty = true; wake(); } });
      v.addEventListener('playing', function () {
        if (s.video !== v || s.live) return;
        s.live = new THREE.VideoTexture(v);
        s.live.needsUpdate = true; // upload the current frame now, or the screen is black until the next one
        s.tex = s.live;
        s.screen.material.uniforms.map.value = s.tex;
        s.mirror.material.uniforms.map.value = s.tex;
        wake();
      });
      v.play().catch(function () {});
    }
    function stop(s) {
      if (!s.video) return;
      s.video.pause();
      s.video.removeAttribute('src');
      s.video.load();
      s.video = null;
      if (s.live) { s.live.dispose(); s.live = null; }
      s.tex = s.poster;
      s.screen.material.uniforms.map.value = s.poster;
      s.mirror.material.uniforms.map.value = s.poster;
    }

    var W = 1, H = 1, dirty = true;
    function size() {
      var w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      W = w; H = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = camera.aspect < 1 ? 46 : 38;
      camera.updateProjectionMatrix();
      dirty = true;
      wake();
    }
    function fill() { // the distance at which the screen exactly covers the frame
      var t = Math.tan(camera.fov * Math.PI / 360);
      return Math.min(SH / (2 * t), SW / (2 * t * camera.aspect));
    }

    var at = -1, raf = 0, then = 0, visible = true, lost = false;
    function progress() {
      var r = section.getBoundingClientRect(), run = r.height - stage.offsetHeight;
      return { p: clamp(-r.top / Math.max(1, run)), top: r.top };
    }
    function frame(time) {
      raf = 0;
      var dt = Math.min(50, time - then || 16.7);
      then = time;
      if (!visible || document.hidden || lost) return;
      var now = progress();
      veil();
      var target = now.p * N, next = at < 0 || Math.abs(target - at) > 1.1 ? target : at + (target - at) * (1 - Math.pow(0.84, dt / 16.7)); // the same ease at any refresh rate
      if (Math.abs(target - next) < 0.0015) next = target;
      var moving = next !== at;
      at = next;
      var i = Math.min(N - 1, Math.floor(at)), t = at - i;
      var s = get(i), leaving = span(t, 0.86, 1);
      var playing = now.top <= 1;
      if (playing) roll(s, i); else if (s.video) s.video.pause();
      if (moving || dirty || playing) {
        dirty = false;
        var after = i < N - 1;
        if (leaving > 0 && after) {
          var n = get(i + 1);
          roll(n, i + 1);
          n.move(0, fill());
          renderer.setClearColor(0x03040e, 1);
          renderer.clear();
          renderer.render(n.scene, camera);
          paint(s, i, leaving);
        } else {
          s.move(t, fill());
          renderer.setClearColor(0x03040e, 1);
          renderer.clear();
          renderer.render(s.scene, camera);
        }
        /* the last project only dims: the stage scrolls away with it still in frame */
        view.style.opacity = !after ? 1 - span(t, 0.9, 1) * 0.35 : 1;
        var face = leaving > 0.5 && after ? i + 1 : i;
        if (face !== shown) { shown = face; caption(face); }
        cap.style.opacity = i === 0 ? span(t, 0.07, 0.2) : (!after ? 1 - span(t, 0.82, 0.92) : 1);
        section.setAttribute('data-at', at.toFixed(2));
        bars.forEach(function (b, k) { b.firstChild.style.transform = 'scaleX(' + clamp(at - k) + ')'; });
        for (var k = 0; k < N; k++) if (rooms[k] && (k < i - 1 || k > i + 1)) free(k);
        if (rooms[i - 1]) stop(rooms[i - 1]);
      }
      if (moving || (playing && s.video && !s.video.paused && !s.paced)) wake();
    }
    function paint(s, i, k) {
      var u = cover.uniforms, a = W / H, ia = SW / SH;
      u.map.value = s.tex;
      u.k.value = k;
      u.kind.value = i;
      u.aspect.value = a;
      u.crop.value.set(a > ia ? 1 : a / ia, a > ia ? ia / a : 1);
      renderer.render(coverScene, flat);
    }
    function wake() { if (!raf) raf = requestAnimationFrame(frame); }

    var io = new IntersectionObserver(function (en) {
      visible = en[en.length - 1].isIntersecting;
      if (visible) { dirty = true; wake(); }
      else rooms.forEach(function (s) { if (s && s.video) s.video.pause(); });
    });
    io.observe(section);
    var ro = new ResizeObserver(size);
    ro.observe(view);
    window.addEventListener('scroll', wake, { passive: true });
    var onHide = function () {
      if (document.hidden) rooms.forEach(function (s) { if (s && s.video) s.video.pause(); });
      else { dirty = true; wake(); }
    };
    document.addEventListener('visibilitychange', onHide);
    function teardown() {
      cancelAnimationFrame(raf); raf = 0;
      lost = true;
      io.disconnect(); ro.disconnect();
      window.removeEventListener('scroll', wake);
      document.removeEventListener('visibilitychange', onHide);
      for (var k = 0; k < N; k++) free(k);
      renderer.dispose();
    }
    renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); teardown(); drop(); });
    window.addEventListener('pagehide', function (e) { if (!e.persisted) teardown(); });
    size();
    wake();
  }

  if (window.ScrollTrigger) { ScrollTrigger.sort(); ScrollTrigger.refresh(); }
  if (location.hash) setTimeout(function () { ScrollTrigger.refresh(); S7.scrollTo(location.hash, { immediate: true }); }, 700);
})();
