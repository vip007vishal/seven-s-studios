/*
 * The hero emblem: the studio's own "S" (traced from icon.png) extruded in metal,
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
        // front and back caps: a very slight dome, linear in position, so light rolls across without streaks
        sum.set(pos.getX(i) * 0.11, pos.getY(i) * 0.11, Math.sign(own.z));
      } else {
        sum.set(0, 0, 0);
        buckets.get(key(i)).forEach(function (n2) { if (own.dot(n2) > limit) sum.add(n2); });
      }
      sum.normalize().toArray(out, i * 3);
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  }

  function environment(THREE, renderer) {
    var env = new THREE.Scene();
    env.background = new THREE.Color(0x0b0a12);
    function panel(color, intensity, w, h, x, y, z) {
      var m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    }
    panel(0xfaf6ee, 3.2, 7, 3, -4, 6, 4);     // warm key softbox
    panel(0x9878ff, 3.4, 2.2, 9, 7, 0, 2);    // violet strip
    panel(0x6fd3e0, 1.9, 1.4, 8, -7, -1, 1);  // brand cyan strip
    panel(0xa8ded0, 0.7, 6, 1.5, 0, -6, 3);   // mint floor bounce
    panel(0xffffff, 1.1, 10, 0.6, 0, 1.5, 8); // thin sweep line
    panel(0xc0aeff, 0.8, 8, 8, 0, 0, -9);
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
    ctx.fillStyle = '#c0aeff';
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

  S7.emblemScene = function (host) {
    var api = { progress: 0, enter: 1 };
    if (!host || !window.SEVEN_EMBLEM || !webglAvailable()) return api;

    import(THREE_URL).then(function (THREE) {
      var small = window.matchMedia('(max-width: 760px)').matches;
      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch (e) { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
      var envTarget = environment(THREE, renderer);
      scene.environment = envTarget.texture;

      /* the S */
      var shape = new THREE.Shape(window.SEVEN_EMBLEM.points.map(function (p) {
        return new THREE.Vector2((p[0] - 500) / 230, (500 - p[1]) / 230);
      }));
      var geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.55, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.07, bevelOffset: -0.07, bevelSegments: small ? 3 : 6
      });
      geo.center();
      creaseNormals(THREE, geo, 48);
      var pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
      var left = new THREE.Color(0x8fd8e6), right = new THREE.Color(0xa189ff), mix = new THREE.Color();
      for (var i = 0; i < pos.count; i++) {
        mix.copy(left).lerp(right, THREE.MathUtils.clamp((pos.getX(i) + 2.2) / 4.4, 0, 1)).toArray(colors, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      var face = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 0.27, clearcoat: 0.8, clearcoatRoughness: 0.18 });
      var edge = new THREE.MeshPhysicalMaterial({ color: 0xded9f2, metalness: 1, roughness: 0.14, clearcoat: 0.5 });
      var glyph = new THREE.Mesh(geo, [face, edge]);

      /* badge rings + lettering */
      var ringMat = new THREE.MeshStandardMaterial({ color: 0xcfc7f2, metalness: 1, roughness: 0.22 });
      var seg = small ? 128 : 220;
      var ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.022, 10, seg), ringMat);
      var ringInner = new THREE.Mesh(new THREE.TorusGeometry(2.78, 0.014, 10, seg), ringMat);
      var textTex = letteringTexture(THREE);
      var lettering = new THREE.Mesh(
        new THREE.PlaneGeometry(6.55, 6.55),
        new THREE.MeshBasicMaterial({ map: textTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })
      );

      var orbit = new THREE.Group();
      orbit.add(ringOuter, ringInner, lettering);
      var emblem = new THREE.Group();
      emblem.add(glyph, orbit);
      scene.add(emblem);

      var sweep = new THREE.DirectionalLight(0xffffff, 1.3);
      scene.add(sweep);
      var rim = new THREE.DirectionalLight(0x9878ff, 2.2);
      rim.position.set(5, -2, -3);
      scene.add(rim);

      host.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('aria-hidden', 'true');

      function resize() {
        var w = host.clientWidth, h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        var half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        camera.position.z = 3.9 / (half * Math.min(1, camera.aspect));
        camera.updateProjectionMatrix();
        if (!running) draw(0);
      }

      var target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
      if (S7.finePointer && !S7.reduced) {
        window.addEventListener('pointermove', function (e) {
          target.x = e.clientX / window.innerWidth - 0.5;
          target.y = e.clientY / window.innerHeight - 0.5;
        }, { passive: true });
      }

      var running = false, visible = true, lost = false, last = 0, time = 0;
      function draw(now) {
        var dt = Math.min((now - last) / 1000 || 0, 0.05);
        last = now;
        if (!S7.reduced) time += dt;
        look.x += (target.x - look.x) * 0.045;
        look.y += (target.y - look.y) * 0.045;
        var p = api.progress, e = api.enter;
        emblem.rotation.y = Math.sin(time * 0.34) * 0.3 + look.x * 0.62 + p * 2.4 - (1 - e) * 1.9;
        emblem.rotation.x = Math.sin(time * 0.23) * 0.07 + look.y * 0.34 - p * 0.35;
        emblem.position.y = Math.sin(time * 0.6) * 0.06 + p * 0.9;
        emblem.scale.setScalar((0.55 + e * 0.45) * (1 - p * 0.18));
        ringOuter.rotation.set(Math.sin(time * 0.27) * 0.34 + p, Math.cos(time * 0.21) * 0.3, 0);
        ringInner.rotation.set(Math.cos(time * 0.31) * 0.42, Math.sin(time * 0.24) * 0.36 - p, 0);
        lettering.rotation.z = -time * 0.075;
        sweep.position.set(Math.sin(time * 0.55) * 7, 2.5, 4 + Math.cos(time * 0.55) * 2);
        renderer.render(scene, camera);
      }

      function sync() {
        var should = visible && !document.hidden && !lost && !S7.reduced;
        if (should === running) return;
        running = should;
        last = 0;
        renderer.setAnimationLoop(should ? draw : null);
      }

      var io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); });
      io.observe(host);
      var ro = new ResizeObserver(resize);
      ro.observe(host);
      document.addEventListener('visibilitychange', sync);

      renderer.domElement.addEventListener('webglcontextlost', function (e) {
        e.preventDefault(); lost = true; host.classList.remove('is-live'); sync();
      });
      renderer.domElement.addEventListener('webglcontextrestored', function () {
        lost = false;
        envTarget.dispose();
        envTarget = environment(THREE, renderer);
        scene.environment = envTarget.texture;
        host.classList.add('is-live');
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
      host.classList.add('is-live');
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
