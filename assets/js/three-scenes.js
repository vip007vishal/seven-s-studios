/*
 * The hero emblem: the studio's own "S" (from the original Illustrator vector) extruded in metal,
 * inside the two rings and circular lettering of the original badge.
 * One renderer, renders only while visible, falls back to the SVG emblem.
 */
(function () {
  'use strict';
  var S7 = window.S7;
  var THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  /* Smooth normals across shallow angles so the extruded curves read as one surface. */
  function creaseNormals(THREE, geometry, creaseDeg) {
    var pos = geometry.attributes.position;
    var count = pos.count, faces = new Array(count / 3), buckets = new Map();
    var a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    var key = function (i) { return Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4); };
    for (var f = 0; f < count / 3; f++) {
      a.fromBufferAttribute(pos, f * 3); b.fromBufferAttribute(pos, f * 3 + 1); c.fromBufferAttribute(pos, f * 3 + 2);
      var n = c.clone().sub(b).cross(a.clone().sub(b)).normalize();
      faces[f] = n;
      for (var v = 0; v < 3; v++) {
        var k = key(f * 3 + v);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(n);
      }
    }
    var out = new Float32Array(count * 3), limit = Math.cos(creaseDeg * Math.PI / 180), sum = new THREE.Vector3();
    for (var i = 0; i < count; i++) {
      var own = faces[(i / 3) | 0];
      if (Math.abs(own.z) > 0.999) {
        // front and back faces stay exactly flat: blending them with the bevel tilts the whole cap and streaks the reflections
        out[i * 3] = 0; out[i * 3 + 1] = 0; out[i * 3 + 2] = Math.sign(own.z);
        continue;
      }
      sum.set(0, 0, 0);
      buckets.get(key(i)).forEach(function (n2) { if (own.dot(n2) > limit) sum.add(n2); });
      sum.normalize().toArray(out, i * 3);
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  }

  /* The S is built once and shared by every emblem on the page: smoothing its normals takes about half a
     second, which froze the scroll when the closing frame built a second copy of it. */
  var glyphs = {};
  function glyphGeometry(THREE, small) {
    if (glyphs[small]) return glyphs[small];
    /* the outline is the studio's own Illustrator artwork, kept as exact quadratic / cubic segments (see gen_emblem.mjs) */
    var shape = new THREE.Shape();
    var vx = function (x) { return (x - 500) / 230; }, vy = function (y) { return (500 - y) / 230; };
    /* the two cut ends of the stroke are drawn in the artwork as ten-segment bows (about 5 units of wobble), which reads as a wavy edge on the front face.
       Replace each run with one straight line between its true end points. */
    var segs = window.SEVEN_EMBLEM.segments.slice();
    var straighten = function (from, to, x, y) {
      var e = segs[to];
      if (e && e[0] === 'C' && Math.abs(e[5] - x) < 0.01 && Math.abs(e[6] - y) < 0.01) segs.splice(from, to - from + 1, ['L', x, y]);
    };
    straighten(167, 176, 187.428, 638.052);   // later run first so the indices of the earlier one stay valid
    straighten(1, 10, 764.453, 303.828);
    segs.forEach(function (s) {
      if (s[0] === 'M') shape.moveTo(vx(s[1]), vy(s[2]));
      else if (s[0] === 'L') shape.lineTo(vx(s[1]), vy(s[2]));
      else if (s[0] === 'Q') shape.quadraticCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]));
      else if (s[0] === 'C') shape.bezierCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]), vx(s[5]), vy(s[6]));
    });
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.55, curveSegments: small ? 12 : 24, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.04, bevelOffset: -0.04, bevelSegments: small ? 6 : 10
    });
    geo.center();
    creaseNormals(THREE, geo, 48);
    var pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    var left = new THREE.Color(0xe4e5ec), right = new THREE.Color(0x8e90a2), mix = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      mix.copy(left).lerp(right, THREE.MathUtils.clamp((pos.getX(i) + 2.2) / 4.4, 0, 1)).toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return (glyphs[small] = geo);
  }

  /* fine horizontal brushing, only visible when the lens is close to the metal */
  function brushed(THREE) {
    var c = document.createElement('canvas'), ctx = c.getContext('2d'), seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    c.width = c.height = 512;
    ctx.fillStyle = 'rgb(222,222,222)'; ctx.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 2600; i++) {
      var v = 170 + Math.round(rnd() * 85);
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.55)';
      var x = rnd() * 512, y = rnd() * 512, len = 40 + rnd() * 240;
      ctx.fillRect(x, y, len, 1); ctx.fillRect(x - 512, y, len, 1);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.42, 0.42);
    tex.anisotropy = 8;
    return tex;
  }

  /* the opening, as one take. Columns: time, place on the contour, pull towards the whole mark, distance,
     azimuth, elevation, roll, centred, lift, exposure, reflections, key, rim, travelling light, rings */
  var FILM = [
    [0.0, 0.03, 0.0, 0.085, 0.95, -0.38, -0.40, 1, 0.00, 1.00, 0.00, 0.00, 0.0, 0.0, 0.0],
    [0.8, 0.07, 0.0, 0.090, 0.86, -0.34, -0.35, 1, 0.00, 1.00, 0.04, 0.00, 0.2, 2.2, 0.0],
    [2.2, 0.17, 0.0, 0.125, 0.62, -0.24, -0.22, 1, 0.00, 1.05, 0.42, 0.25, 0.55, 3.6, 0.0],
    [3.2, 0.23, 0.7, 0.440, 0.30, -0.09, -0.08, 1, 0.03, 1.06, 0.80, 0.80, 1.8, 2.4, 0.2],
    [4.1, 0.25, 1.0, 1.100, 0.03, 0.00, 0.00, 1, 0.07, 1.08, 1.00, 1.15, 3.4, 0.0, 1.0],
    [4.5, 0.25, 1.0, 1.070, -0.02, 0.00, 0.00, 1, 0.07, 1.08, 1.00, 1.15, 3.4, 0.0, 1.0],
    [5.6, 0.25, 1.0, 1.000, 0.00, 0.00, 0.00, 0, 0.00, 1.08, 1.00, 1.15, 3.4, 0.0, 1.0]
  ];
  S7.filmLength = FILM[FILM.length - 1][0];
  /* monotone cubic through the keys: the camera never stops between them and never overshoots */
  function sample(t) {
    var n = FILM.length, i = 0, out = [];
    while (i < n - 2 && t > FILM[i + 1][0]) i++;
    var a = FILM[i], b = FILM[i + 1], h = b[0] - a[0], s = Math.min(1, Math.max(0, (t - a[0]) / h));
    var slope = function (k, c) {
      if (k <= 0 || k >= n - 1) return 0;
      var p = (FILM[k][c] - FILM[k - 1][c]) / (FILM[k][0] - FILM[k - 1][0]), q = (FILM[k + 1][c] - FILM[k][c]) / (FILM[k + 1][0] - FILM[k][0]);
      return p * q <= 0 ? 0 : 2 * p * q / (p + q);
    };
    var s2 = s * s, s3 = s2 * s;
    for (var c = 1; c < a.length; c++) {
      out[c] = a[c] * (2 * s3 - 3 * s2 + 1) + slope(i, c) * h * (s3 - 2 * s2 + s) + b[c] * (3 * s2 - 2 * s3) + slope(i + 1, c) * h * (s3 - s2);
    }
    return { u: out[1], whole: out[2], dist: out[3], az: out[4], el: out[5], roll: out[6], centre: out[7], lift: out[8], exposure: out[9], env: out[10], key: out[11], rim: out[12], light: out[13], draw: out[14] };
  }

  /* a torus draws radial strip by strip; re-ordered around the circle it can be drawn like a line */
  function drawable(THREE, radius, tube, radial, tubular) {
    var g = new THREE.TorusGeometry(radius, tube, radial, tubular), from = g.index.array, to = [];
    for (var i = 0; i < tubular; i++) for (var j = 0; j < radial; j++) for (var k = 0; k < 6; k++) to.push(from[(j * tubular + i) * 6 + k]);
    g.setIndex(to);
    return g;
  }

  function environment(THREE, renderer) {
    var env = new THREE.Scene();
    env.background = new THREE.Color(0x03040E);
    function panel(color, intensity, w, h, x, y, z) {
      var m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    }
    panel(0xffffff, 3.6, 8, 4.5, -4.5, 5, 5);  // neutral key softbox
    panel(0x9ea0ae, 1.5, 3, 9, -7, -1, 3);      // soft grey fill
    panel(0x6d20f5, 5.2, 1.1, 9, 7, 0.5, -1);   // electric violet rim strip
    panel(0x4f19b7, 0.55, 9, 2, 0, -6, 2);      // faint deep-violet floor reflection
    panel(0xf4f4f6, 1.7, 11, 0.55, 0, 1.4, 8);  // thin highlight line
    panel(0x9ea0ae, 0.35, 9, 9, 0, 0, -9);
    panel(0x9ea0ae, 0.42, 12, 5, 0, -1, 10);    // low front card so the face never falls to black
    var pmrem = new THREE.PMREMGenerator(renderer);
    var target = pmrem.fromScene(env, 0.035);
    pmrem.dispose();
    env.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return target;
  }

  function letteringTexture(THREE) {
    var size = 2048, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    var ctx = canvas.getContext('2d');
    var text = 'GRAPHIC DESIGN  •  WEB  •  APPS  •  VIDEO  •  VFX & CGI  •  3D ANIMATION  •  SEVEN’S STUDIOS  •  ';
    ctx.translate(size / 2, size / 2);
    ctx.fillStyle = '#9EA0AE';
    ctx.font = '500 52px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var step = (Math.PI * 2) / text.length;
    for (var i = 0; i < text.length; i++) {
      ctx.save();
      ctx.rotate(i * step);
      ctx.fillText(text[i], 0, -size / 2 + 48);
      ctx.restore();
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /* opts.portal: an image address; the exit move then ends by flying into a real plane carrying it */
  S7.emblemScene = function (host, opts) {
    var api = { progress: 0, enter: 1 };
    opts = opts || {};
    if (!host || !window.SEVEN_EMBLEM || !webglAvailable()) return api;

    import(THREE_URL).then(function (THREE) {
      var small = window.matchMedia('(max-width: 760px)').matches;
      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch (e) { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
      var envTarget = environment(THREE, renderer);
      scene.environment = envTarget.texture;

      /* the S */
      var geo = glyphGeometry(THREE, small);
      var grain = brushed(THREE);
      var face = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 0.4, roughnessMap: grain, clearcoat: 0.25, clearcoatRoughness: 0.32 });
      var edge = new THREE.MeshPhysicalMaterial({ color: 0xdcdde4, metalness: 1, roughness: 0.22, clearcoat: 0.2 });
      var glyph = new THREE.Mesh(geo, [face, edge]);

      /* badge rings + lettering */
      var ringMat = new THREE.MeshStandardMaterial({ color: 0x8a8c99, metalness: 1, roughness: 0.3 });
      var seg = small ? 128 : 220;
      var ringOuter = new THREE.Mesh(drawable(THREE, 3.42, 0.022, 10, seg), ringMat);
      var ringInner = new THREE.Mesh(drawable(THREE, 2.78, 0.014, 10, seg), ringMat);
      var textTex = letteringTexture(THREE);
      var lettering = new THREE.Mesh(
        new THREE.PlaneGeometry(6.55, 6.55),
        new THREE.MeshBasicMaterial({ map: textTex, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })
      );

      var orbit = new THREE.Group();
      orbit.add(ringOuter, ringInner, lettering);
      var emblem = new THREE.Group();
      emblem.add(glyph, orbit);
      scene.add(emblem);

      /* the contour of the artwork: the path of the opening's light, and of the lens behind it */
      var contour = [];
      (function () {
        var path = new THREE.ShapePath(), vx = function (x) { return (x - 500) / 230; }, vy = function (y) { return (500 - y) / 230; };
        window.SEVEN_EMBLEM.segments.forEach(function (s) {
          if (s[0] === 'M') path.moveTo(vx(s[1]), vy(s[2]));
          else if (s[0] === 'L') path.lineTo(vx(s[1]), vy(s[2]));
          else if (s[0] === 'Q') path.quadraticCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]));
          else if (s[0] === 'C') path.bezierCurveTo(vx(s[1]), vy(s[2]), vx(s[3]), vy(s[4]), vx(s[5]), vy(s[6]));
        });
        contour = path.subPaths[0].getSpacedPoints(360);
      })();
      var onContour = function (u, into, z) {
        var f = ((u % 1) + 1) % 1 * (contour.length - 1), i = Math.floor(f), a = contour[i], b = contour[Math.min(contour.length - 1, i + 1)];
        return into.set(a.x + (b.x - a.x) * (f - i), a.y + (b.y - a.y) * (f - i), z);
      };

      var sweep = new THREE.DirectionalLight(0xffffff, 1.15);
      scene.add(sweep);
      var glint = new THREE.PointLight(0xf4f4f6, 0, 9, 1.6);
      scene.add(glint);
      var rim = new THREE.DirectionalLight(0x6d20f5, 3.4);
      rim.position.set(5, -2, -3);
      scene.add(rim);

      /* The canvas covers the whole hero, so the camera has room to move. The projection is offset
         so that at rest the emblem sits exactly where its layout box (the host) is. */
      var hero = host.parentElement;
      var stage = document.createElement('div');
      stage.className = 'hero-stage';
      stage.setAttribute('aria-hidden', 'true');
      stage.appendChild(renderer.domElement);
      hero.insertBefore(stage, host);
      var frame = { w: 0, h: 0, x: 0, y: 0, dist: 18 };
      var BASE_HALF = Math.tan(THREE.MathUtils.degToRad(12));

      /* the last ring the camera passes holds a surface: it starts as a disc inside the orbit, squares
         itself to the lens and ends filling the frame exactly, so the next scene can cut on it */
      var portal = null, END = null;
      if (opts.portal) {
        var shot = new THREE.TextureLoader().load(opts.portal, function () { if (!running) draw(0); });
        portal = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
          transparent: true,
          uniforms: { map: { value: shot }, size: { value: new THREE.Vector2(1, 1) }, round: { value: 1 }, show: { value: 0 }, image: { value: 0 }, rim: { value: 1 } },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: [
            'uniform sampler2D map; uniform vec2 size; uniform float round, show, image, rim; varying vec2 vUv;',
            'void main() {',
            '  vec2 half_ = size * 0.5, q = (vUv - 0.5) * size;',
            '  float r = round * min(half_.x, half_.y);',
            '  vec2 d = abs(q) - half_ + r;',
            '  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;',
            '  float px = fwidth(sd) + 1e-5;',
            '  float inside = 1.0 - smoothstep(-px, px, sd);',
            '  float a = size.x / size.y, ia = 16.0 / 9.0;',
            '  vec2 uv = vUv - 0.5; if (a > ia) uv.y *= ia / a; else uv.x *= a / ia; uv += 0.5;',
            '  float w = min(size.x, size.y);',
            '  vec3 glass = mix(vec3(0.012, 0.014, 0.05), vec3(0.09, 0.08, 0.17), smoothstep(0.2, 1.0, vUv.x * 0.5 + vUv.y * 0.5));',
            '  vec3 col = mix(glass, texture2D(map, uv).rgb, image);',
            '  float edge = (1.0 - smoothstep(0.0, w * 0.012 + px, abs(sd + w * 0.006))) * rim;',
            '  float halo = (1.0 - smoothstep(0.0, w * 0.006 + px, abs(sd + w * 0.035))) * rim;',
            '  col = mix(col, vec3(0.835, 0.843, 0.875), edge);',
            '  col = mix(col, vec3(0.663, 0.545, 0.937), halo * 0.75);',
            '  gl_FragColor = vec4(col, show * inside);',
            '}'
          ].join('\n')
        }));
        portal.renderOrder = 4;
        portal.visible = false;
        scene.add(portal);
      }
      var from = { at: new THREE.Vector3(0, 0, 0.75), turn: new THREE.Quaternion() }, ahead = new THREE.Vector3();
      var smooth = function (p, a, b) { var t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
      function measureEnd() { // where the lens finishes, and the size of the picture one unit in front of it
        shoot(0, 1);
        camera.updateMatrixWorld();
        camera.getWorldDirection(ahead);
        var tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        END = { at: camera.position.clone().addScaledVector(ahead, 1), turn: camera.quaternion.clone(), tall: tall, wide: tall * camera.aspect };
      }
      function place(p) {
        var on = smooth(p, 0.4, 0.58), m = portal.material.uniforms;
        portal.visible = on > 0.001;
        if (!portal.visible) return;
        var k = smooth(p, 0.56, 0.985), d = 2.3;
        portal.position.lerpVectors(from.at, END.at, k);
        portal.quaternion.slerpQuaternions(from.turn, END.turn, smooth(p, 0.5, 0.9));
        portal.scale.set(d + (END.wide * 1.004 - d) * k, d + (END.tall * 1.004 - d) * k, 1);
        m.size.value.set(portal.scale.x, portal.scale.y);
        m.round.value = 1 - smooth(p, 0.6, 0.94);
        m.show.value = on;
        m.image.value = smooth(p, 0.56, 0.8);
        m.rim.value = 1 - smooth(p, 0.88, 0.99);
      }

      function resize() {
        var w = stage.clientWidth, h = stage.clientHeight, bw = host.offsetWidth, bh = host.offsetHeight;
        if (!w || !h || !bw || !bh) return;
        renderer.setSize(w, h, false);
        frame.w = w; frame.h = h;
        frame.x = host.offsetLeft + bw / 2; frame.y = host.offsetTop + bh / 2;
        frame.dist = 3.9 / (BASE_HALF * Math.min(1, bw / bh));
        camera.aspect = w / h;
        camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(BASE_HALF * h / bh));
        if (portal) measureEnd();
        if (!running) draw(0);
      }

      /* two camera moves share one rig: the opening (from a macro detail of the metal out to the
         hero frame) and the exit (through the rings, into the face of the letter) */
      var aim = new THREE.Vector3(), detail = new THREE.Vector3(0.95, 1.45, 0.4);
      var spot = new THREE.Vector3();
      function film(k) {
        onContour(k.u, spot, 0.42);
        aim.copy(spot).multiplyScalar(1 - k.whole);
        var dist = frame.dist * k.dist;
        camera.position.set(aim.x + dist * Math.sin(k.az) * Math.cos(k.el), aim.y + dist * Math.sin(k.el), aim.z + dist * Math.cos(k.az) * Math.cos(k.el));
        camera.lookAt(aim);
        camera.rotateZ(k.roll);
        camera.setViewOffset(frame.w, frame.h, (frame.w / 2 - frame.x) * (1 - k.centre), (frame.h / 2 - frame.y) * (1 - k.centre) + frame.h * k.lift, frame.w, frame.h);
        renderer.toneMappingExposure = k.exposure;
      }
      var lit = function (env, k, whole) {
        face.envMapIntensity = ringMat.envMapIntensity = env;
        edge.envMapIntensity = env * (0.3 + 0.7 * whole); // up close the side walls would mirror the violet strip as a neon tube
        ringOuter.geometry.setDrawRange(0, Math.round(Math.min(1, k * 1.15) * seg) * 60);
        ringInner.geometry.setDrawRange(0, Math.round(Math.max(0, k * 1.3 - 0.3) * seg) * 60);
      };
      function shoot(open, out) {
        var m = open * open * (3 - 2 * open), p = out * out * (3 - 2 * out);
        var dist = frame.dist * Math.pow(0.11, m) * Math.pow(0.13, p);
        var az = m * 0.78 - p * 0.5, el = -m * 0.34 + p * 0.16;
        aim.copy(detail).multiplyScalar(m);
        aim.x -= p * 0.35;
        camera.position.set(aim.x + dist * Math.sin(az) * Math.cos(el), aim.y + dist * Math.sin(el), aim.z + dist * Math.cos(az) * Math.cos(el));
        camera.lookAt(aim);
        camera.rotateZ(-m * 0.26 + p * 0.2);
        var centre = Math.max(m, Math.min(1, p * 1.5));
        camera.setViewOffset(frame.w, frame.h, (frame.w / 2 - frame.x) * (1 - centre), (frame.h / 2 - frame.y) * (1 - centre), frame.w, frame.h);
        renderer.toneMappingExposure = 1.08 * (1 - 0.34 * m) * (1 - 0.3 * p);
      }

      var target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
      if (S7.finePointer && !S7.reduced) {
        window.addEventListener('pointermove', function (e) {
          target.x = e.clientX / window.innerWidth - 0.5;
          target.y = e.clientY / window.innerHeight - 0.5;
        }, { passive: true });
      }

      var running = false, visible = true, lost = false, last = 0, time = 0;
      var full = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6), ratio = full;
      var was = { p: -1, e: -1 }, pace = { sum: 0, n: 0, good: 0, bad: 0 };
      /* every display frame while the camera or the pointer is moving; at rest the slow drift is drawn at
         60 to 80 a second, which cannot be told apart and halves the work on a fast screen */
      function step(now) {
        var busy = api.film != null || api.progress !== was.p || api.enter !== was.e || Math.abs(target.x - look.x) + Math.abs(target.y - look.y) > 0.004;
        if (!busy && now - last < 12.5) return;
        was.p = api.progress; was.e = api.enter;
        if (busy) grade(now - last);
        draw(now);
      }
      /* fewer pixels only after a sustained shortfall, more again only after long stability */
      function grade(dt) {
        if (!(dt > 0 && dt < 100)) return;
        pace.sum += dt; if (++pace.n < 60) return;
        var mean = pace.sum / pace.n; pace.sum = pace.n = 0;
        pace.bad = mean > 22 ? pace.bad + 1 : 0;
        pace.good = mean < 17.5 ? pace.good + 1 : 0;
        var next = pace.bad >= 2 ? Math.max(1, ratio - 0.3) : (pace.good >= 10 ? Math.min(full, ratio + 0.3) : ratio);
        if (next === ratio) return;
        ratio = next; pace.bad = pace.good = 0;
        renderer.setPixelRatio(ratio); resize();
      }
      function draw(now) {
        var dt = Math.min((now - last) / 1000 || 0, 0.05);
        last = now;
        if (!S7.reduced) time += dt;
        var follow = 1 - Math.pow(0.955, (dt || 1 / 60) * 60); // the same ease at any refresh rate
        look.x += (target.x - look.x) * follow;
        look.y += (target.y - look.y) * follow;
        var p = api.progress, e = api.enter, k = api.film == null ? null : sample(api.film);
        var still = k ? Math.max(0, 1 - k.centre * 1.6) : (1 - p) * e;
        emblem.rotation.y = -0.16 + (Math.sin(time * 0.3) * 0.22 + look.x * 0.42) * still + p * 0.4;
        emblem.rotation.x = (Math.sin(time * 0.23) * 0.07 + look.y * 0.22) * still;
        emblem.position.y = Math.sin(time * 0.6) * 0.06 * still;
        ringOuter.rotation.set(Math.sin(time * 0.27) * 0.34 + p, Math.cos(time * 0.21) * 0.3, 0);
        ringInner.rotation.set(Math.cos(time * 0.31) * 0.42, Math.sin(time * 0.24) * 0.36 - p, 0);
        lettering.rotation.z = -time * 0.075;
        sweep.position.set(Math.sin(time * 0.55) * 7, 2.5, 4 + Math.cos(time * 0.55) * 2);
        // the rings sit behind the letter and answer the pointer the other way, which reads as depth
        // on the way out the rings travel past the lens: the visitor passes through them
        orbit.position.z = -0.45 + p * p * frame.dist * 0.75;
        orbit.rotation.set(-look.y * 0.2, -look.x * 0.3 - (1 - e) * 0.5, p * 0.8);
        orbit.scale.setScalar(1.04 + (1 - e) * 0.3);
        lettering.material.opacity = 0.7 * Math.min(1, Math.max(0, e * 1.6 - 0.6));
        // every nine seconds a narrow light crosses the face once
        var pass = (time + 6.5) % 9 / 1.9;
        var travel = Math.max(1 - e, p); // while the camera moves, the key light moves with it
        glint.intensity = travel > 0.01 ? 22 * Math.sin(travel * Math.PI) : (pass < 1 ? Math.sin(pass * Math.PI) * 26 : 0);
        glint.position.set(travel > 0.01 ? -3 + travel * 6 : -4.5 + Math.min(pass, 1) * 9, 1.4, 2.2);
        /* in the macro the room is nearly dark: one thin light runs over the bevel and reveals the material */
        var close = p > 0 ? 0 : Math.max(0, 1 - e * 2);
        sweep.intensity = 1.15 * (1 - 0.85 * close);
        rim.intensity = 3.4 * (1 - 0.6 * close);
        if (close > 0) {
          glint.intensity = 7 * Math.sin(Math.min(1, e * 2.6) * Math.PI * 0.92 + 0.12);
          glint.position.set(detail.x - 1.6 + e * 8, detail.y + 0.25, detail.z + 0.7);
        }
        if (k) {
          var settled = 1 - k.centre;
          lit(k.env, k.draw, k.whole);
          sweep.intensity = k.key;
          rim.intensity = k.rim;
          orbit.rotation.set(0, -0.5 * (1 - k.draw), 0);
          orbit.scale.setScalar(1.04);
          ringOuter.rotation.x *= settled; ringOuter.rotation.y *= settled;
          ringInner.rotation.x *= settled; ringInner.rotation.y *= settled;
          lettering.material.opacity = 0.7 * Math.max(0, k.draw * 2 - 1);
          onContour(k.u + 0.018, glint.position, 0.75);
          glint.intensity = k.light;
          film(k);
        } else {
          lit(1, 1, 1);
          shoot(1 - e, p);
        }
        if (portal && END) place(p);
        renderer.render(scene, camera);
      }

      function sync() {
        var should = visible && !document.hidden && !lost && !S7.reduced;
        if (should === running) return;
        running = should;
        last = 0;
        renderer.setAnimationLoop(should ? step : null);
      }

      var io = new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; sync(); });
      io.observe(host);
      var ro = new ResizeObserver(resize);
      ro.observe(host);
      ro.observe(stage);
      document.addEventListener('visibilitychange', sync);

      renderer.domElement.addEventListener('webglcontextlost', function (e) {
        e.preventDefault(); lost = true; host.classList.remove('is-live'); stage.classList.remove('is-live'); sync();
      });
      renderer.domElement.addEventListener('webglcontextrestored', function () {
        lost = false;
        envTarget.dispose();
        envTarget = environment(THREE, renderer);
        scene.environment = envTarget.texture;
        host.classList.add('is-live'); stage.classList.add('is-live');
        sync();
        if (!running) draw(0);
      });

      window.addEventListener('pagehide', function (e) {
        if (e.persisted) return;
        renderer.setAnimationLoop(null);
        io.disconnect(); ro.disconnect();
        scene.traverse(function (o) {
          if (!o.isMesh) return;
          o.geometry.dispose();
          [].concat(o.material).forEach(function (m) { m.dispose(); });
        });
        textTex.dispose(); envTarget.dispose(); renderer.dispose();
      });

      resize();
      draw(0);
      sync();
      host.classList.add('is-live'); stage.classList.add('is-live');
      api.ready = true;

      if (document.fonts && document.fonts.load) {
        document.fonts.load('500 52px "IBM Plex Mono"').then(function () {
          var fresh = letteringTexture(THREE);
          lettering.material.map = fresh;
          textTex.dispose();
          textTex = fresh;
          if (!running) draw(0);
        }).catch(function () {});
      }
    }).catch(function (e) {
      console.warn('3D emblem unavailable, showing the static emblem instead.', e.message);
    });

    return api;
  };
})();
