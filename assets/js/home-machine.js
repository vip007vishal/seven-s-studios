/* Act 04, the creative machine. One body of matter, cut into tiles, becomes each discipline in turn:
   screen, printed sheet, layered interface, strip of film, rendered scatter, and finally the S.
   The six titles stay the controls. It draws only while changing or while the screen take plays. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var section = $('.page-home .services') || $('.services.env-home-services');
  var link = navigator.connection || {};
  if (!section || !S7.motion || link.saveData) return;
  try {
    var probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  } catch (e) { return; }
  var holder = $('.svc-stage-in', section), items = $$('.svc', section);
  if (!holder || items.length !== 6) return;
  var small = window.matchMedia('(max-width: 900px)').matches;
  var ORDER = ['web-development', 'graphic-design', 'app-development', 'video-production', 'vfx-cgi', '3d-animation'];
  var NOTES = ['Live site footage: Morrow', 'Poster from selected work', 'Illustrative interface study', 'Frames of the studio film', 'Void Station key art', 'The studio mark, rendered'];
  var W3 = 'assets/img/work/portfolio/';

  var started = false;
  var near = new IntersectionObserver(function (en) {
    if (!en[en.length - 1].isIntersecting || started) return;
    started = true;
    near.disconnect();
    import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js').then(build).catch(function (e) {
      console.warn('Services stage unavailable, keeping the images.', e.message);
    });
  }, { rootMargin: '100% 0px' });
  near.observe(section);

  function image(src) {
    return new Promise(function (done, fail) { var i = new Image(); i.onload = function () { done(i); }; i.onerror = fail; i.src = src; });
  }
  function sheet(w, h, paint) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    return c;
  }
  function cover(g, img, x, y, w, h) {
    var s = Math.max(w / img.width, h / img.height);
    g.drawImage(img, (img.width - w / s) / 2, (img.height - h / s) / 2, w / s, h / s, x, y, w, h);
  }

  function build(THREE) {
    Promise.all([
      image('assets/media/work/morrow.webp'),
      image(W3 + 'graphic-design/posters/Porsche-Poster-960.webp'),
      image('assets/media/frame-2.webp'), image('assets/media/frame-4.webp'), image('assets/media/frame-6.webp'),
      image(W3 + '3d-animation/Void_Station_Poster_2-960.webp'),
      image('assets/img/brand/emblem.svg')
    ]).then(function (img) { make(THREE, img); }).catch(function () {});
  }

  function make(THREE, img) {
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.6));

    var ui = sheet(720, 960, function (g, w, h) { // the interface, plainly a study and not a product
      g.fillStyle = '#101124'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#6d20f5'; g.fillRect(48, 48, w - 96, 260);
      g.fillStyle = '#f4f4f6'; g.font = 'italic 400 150px "Instrument Serif", serif'; g.fillText('Aa', 90, 230);
      g.fillStyle = '#d5d7df';
      for (var i = 0; i < 4; i++) { g.fillRect(48, 352 + i * 44, [520, 440, 560, 300][i], 16); }
      g.fillStyle = '#1c1d36'; g.fillRect(48, 548, 300, 230); g.fillRect(372, 548, 300, 230);
      g.fillStyle = '#a98bef';
      [70, 120, 92, 160, 132].forEach(function (v, i) { g.fillRect(80 + i * 48, 744 - v, 24, v); });
      g.fillStyle = '#d5d7df'; g.fillRect(404, 590, 200, 16); g.fillRect(404, 630, 150, 16); g.fillRect(404, 670, 220, 16);
      g.fillStyle = '#f4f4f6'; g.fillRect(48, 826, w - 96, 86);
      g.fillStyle = '#101124'; g.fillRect(w / 2 - 90, 862, 180, 14);
    });
    var strip = sheet(1440, 360, function (g, w, h) {
      g.fillStyle = '#0a0a14'; g.fillRect(0, 0, w, h);
      [img[2], img[3], img[4]].forEach(function (f, i) { cover(g, f, 14 + i * 478, 56, 456, 248); });
      g.fillStyle = '#d5d7df';
      for (var x = 12; x < w; x += 44) { g.fillRect(x, 16, 22, 22); g.fillRect(x, h - 38, 22, 22); }
    });
    var mark = sheet(900, 900, function (g, w, h) { // silver, lit from the upper left, with the violet rim of the hero
      var s = sheet(w, h, function (a) { a.drawImage(img[6], 0, 0, w, h); });
      var a = s.getContext('2d');
      a.globalCompositeOperation = 'source-in';
      var m = a.createLinearGradient(0, 0, w, h);
      m.addColorStop(0, '#f4f4f6'); m.addColorStop(0.34, '#8e90a2'); m.addColorStop(0.55, '#e4e5ec'); m.addColorStop(0.8, '#54566a'); m.addColorStop(1, '#a98bef');
      a.fillStyle = m; a.fillRect(0, 0, w, h);
      g.drawImage(s, 0, 0);
    });

    var tex = function (source) {
      var t = new THREE.Texture(source);
      t.needsUpdate = true;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      return t;
    };
    /* width, height, how it sits in space, yaw */
    var STATES = [
      { map: tex(img[0]), w: 4, h: 2.25, form: 0, yaw: -0.2 },
      { map: tex(img[1]), w: 2.55, h: 3.4, form: 0, yaw: 0.3 },
      { map: tex(ui), w: 2.45, h: 3.27, form: 1, yaw: -0.5 },
      { map: tex(strip), w: 5.6, h: 1.4, form: 2, yaw: 0.16 },
      { map: tex(img[5]), w: 4.1, h: 2.31, form: 3, yaw: -0.12 },
      { map: tex(mark), w: 3.5, h: 3.5, form: 4, yaw: 0.34 }
    ];

    var GX = small ? 28 : 40, GY = small ? 24 : 32, count = GX * GY;
    var base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('uv', base.attributes.uv);
    var cell = new Float32Array(count * 2), noise = new Float32Array(count * 3), seed = 77;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i < count; i++) {
      cell[i * 2] = i % GX; cell[i * 2 + 1] = Math.floor(i / GX);
      noise[i * 3] = rnd() - 0.5; noise[i * 3 + 1] = rnd() - 0.5; noise[i * 3 + 2] = rnd();
    }
    geo.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2));
    geo.setAttribute('noise', new THREE.InstancedBufferAttribute(noise, 3));
    geo.instanceCount = count;

    var mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        a: { value: STATES[0].map }, b: { value: STATES[0].map },
        da: { value: new THREE.Vector3(4, 2.25, 0) }, db: { value: new THREE.Vector3(4, 2.25, 0) },
        k: { value: 1 }, grid: { value: new THREE.Vector2(GX, GY) }
      },
      vertexShader: [
        'attribute vec2 cell; attribute vec3 noise; uniform vec3 da, db; uniform float k; uniform vec2 grid;',
        'varying vec2 vUv; varying float vE, vLift;',
        /* where a tile sits in each form: flat, stacked layers, a bowed film strip, a torn render, the mark */
        'vec3 place(vec3 d, vec2 c, vec2 corner) {',
        '  vec2 u = (c + corner) / grid;',
        '  vec3 p = vec3((u - 0.5) * d.xy, 0.0);',
        '  float mid = (c.y + 0.5) / grid.y;',
        '  if (d.z > 0.5 && d.z < 1.5) p.z = mid > 0.66 ? 0.5 : (mid > 0.42 ? 0.0 : (mid > 0.14 ? -0.45 : 0.3));',
        '  else if (d.z > 1.5 && d.z < 2.5) p.z = -0.11 * p.x * p.x + 0.35;',
        '  else if (d.z > 2.5 && d.z < 3.5) { float edge = smoothstep(0.24, 0.5, abs(u.x - 0.5) + abs(noise.y) * 0.2); p += vec3(noise.x * 0.7, noise.y * 0.7, noise.z * 1.3) * edge; }',
        '  else if (d.z > 3.5) p.z = sin(u.x * 3.14159) * 0.3;',
        '  return p;',
        '}',
        'void main() {',
        '  vec2 corner = position.xy + 0.5;',
        '  float e = clamp(k * 1.45 - noise.z * 0.45, 0.0, 1.0); e = e * e * (3.0 - 2.0 * e);',
        '  vec3 p = mix(place(da, cell, corner), place(db, cell, corner), e);',
        '  float lift = sin(e * 3.14159);',
        '  p += vec3(noise.x * 1.3, noise.y * 0.9, 0.5 + noise.z * 1.4) * lift;',
        '  vUv = (cell + corner) / grid; vE = e; vLift = lift;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D a, b; varying vec2 vUv; varying float vE, vLift;',
        'void main() {',
        '  vec4 c = vE < 0.5 ? texture2D(a, vUv) : texture2D(b, vUv);',
        '  if (c.a < 0.35) discard;',
        '  gl_FragColor = vec4(mix(c.rgb, vec3(0.66, 0.55, 0.94), vLift * 0.34), c.a);',
        '}'
      ].join('\n')
    });
    var body = new THREE.Mesh(geo, mat);
    body.frustumCulled = false;
    var scene = new THREE.Scene(), group = new THREE.Group();
    group.add(body);
    var floor = new THREE.GridHelper(14, 28, 0x3a1b86, 0x17182c);
    floor.position.y = -2.05;
    floor.material.transparent = true;
    floor.material.opacity = 0.55;
    scene.add(group, floor);
    var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

    var view = document.createElement('div');
    view.className = 'machine';
    view.setAttribute('aria-hidden', 'true');
    view.appendChild(renderer.domElement);
    var note = document.createElement('p');
    note.className = 'machine-note meta';
    view.appendChild(note);
    holder.appendChild(view);
    section.classList.add('has-machine');
    if (small) { // on a phone the stage sits above the list and follows the tapped title
      var box = holder.parentNode;
      box.parentNode.insertBefore(box, box.parentNode.firstChild);
    }

    var current = -1, k = 1, from = 0, yaw = STATES[0].yaw, raf = 0, visible = false, began = 0, reach = 1;
    var video = null, live = null, paced = false;
    function footage(on) {
      if (on && !video) {
        video = document.createElement('video');
        video.muted = true; video.loop = true; video.playsInline = true;
        video.src = 'assets/media/work/morrow-sm.mp4';
        paced = S7.videoFrames(video, function () { if (current === 0 && visible) wake(); });
        video.addEventListener('playing', function () {
          if (live) return;
          live = new THREE.VideoTexture(video);
          live.needsUpdate = true;
          STATES[0].map = live;
          if (current === 0) mat.uniforms.b.value = live;
          wake();
        });
      }
      if (!video) return;
      if (on) video.play().catch(function () {}); else video.pause();
    }
    function show(i) {
      if (i === current) return;
      var was = current < 0 ? i : current;
      var u = mat.uniforms;
      u.a.value = STATES[was].map;
      u.da.value.set(STATES[was].w, STATES[was].h, STATES[was].form);
      u.b.value = STATES[i].map;
      u.db.value.set(STATES[i].w, STATES[i].h, STATES[i].form);
      from = yaw;
      current = i;
      k = was === i ? 1 : 0;
      began = performance.now();
      note.textContent = NOTES[i];
      footage(i === 0 && visible);
      wake();
    }
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (k < 1) k = Math.min(1, (now - began) / 1250);
      var s = STATES[current], e = k * k * (3 - 2 * k);
      mat.uniforms.k.value = k;
      yaw = from + (s.yaw - from) * e;
      group.rotation.set(0.04, yaw, 0);
      /* pull the camera so every form is framed, whatever the shape of the stage */
      var t = Math.tan(camera.fov * Math.PI / 360), want = Math.max(s.w * 1.18 / (2 * t * camera.aspect), s.h * 1.3 / (2 * t));
      reach = k < 1 ? reach + (want - reach) * 0.1 : want;
      camera.position.set(0, 0.35, reach);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      if (k < 1 || (current === 0 && video && !video.paused && !paced)) wake();
    }
    function wake() { if (!raf) raf = requestAnimationFrame(frame); }
    function size() {
      var w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      wake();
    }
    var read = function () {
      var i = items.findIndex(function (li) { return li.classList.contains('is-active'); });
      show(i < 0 ? 0 : ORDER.indexOf(items[i].getAttribute('data-svc')));
    };
    new MutationObserver(read).observe($('.svc-list', section), { subtree: true, attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(size).observe(view);
    new IntersectionObserver(function (en) {
      visible = en[en.length - 1].isIntersecting;
      footage(visible && current === 0);
      if (visible) { if (!began) began = performance.now(); wake(); }
    }, { threshold: 0.05 }).observe(view);
    document.addEventListener('visibilitychange', function () {
      footage(!document.hidden && visible && current === 0);
      if (!document.hidden) wake();
    });
    renderer.domElement.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      visible = false;
      footage(false);
      view.remove();
      section.classList.remove('has-machine');
    });
    read();
    size();
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }
})();
