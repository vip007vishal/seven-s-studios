/* The director: the one place that stages scroll as camera work on top of the pages.
   Each scene is registered with its trigger and a render(progress) function. One ticker eases every
   scene towards its scroll position, so moves have weight, reverse exactly and can never stall halfway.
   It only animates elements (or wrappers) that no page script animates; see CINEMATIC_SHOT_BIBLE.md.
   Without motion, or without scripts, the pages are simply themselves. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var root = document.documentElement, body = document.body.classList;

  var make = function (tag, cls, html) {
    var el = document.createElement(tag);
    el.className = cls;
    if (html) el.innerHTML = html;
    return el;
  };
  var hide = function (el) { el.setAttribute('aria-hidden', 'true'); return el; };
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var span = function (p, a, b) { var t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); }; // eased slice of a scene

  /* ───── end credits, on every page: true statements only ───── */
  var mark = $('.site-foot .foot-mark'), card = null;
  if (mark) {
    card = make('div', 'end-card', '<p class="end-kicker">End of reel</p>'
      + '<p class="fin">Designed, built and <em>directed</em> by one.</p>'
      + '<dl class="credits">'
      + '<div><dt>Direction &amp; design</dt><dd>Vishal V P</dd></div>'
      + '<div><dt>Development</dt><dd>Vishal V P</dd></div>'
      + '<div><dt>Built with</dt><dd>HTML, CSS, JavaScript, Three.js, GSAP</dd></div>'
      + '<div><dt>Set in</dt><dd>Space Grotesk &amp; Instrument Serif</dd></div>'
      + '<div><dt>Location</dt><dd>Madurai, India &middot; working worldwide</dd></div>'
      + '</dl>');
    mark.parentNode.insertBefore(card, mark);
  }

  if (!S7.motion) return;

  /* ───── the director ───── */
  var scenes = [];
  gsap.ticker.add(function () {
    for (var i = 0; i < scenes.length; i++) {
      var s = scenes[i];
      if (s.at === s.to) continue;
      s.at += (s.to - s.at) * Math.min(1, s.ease * gsap.ticker.deltaRatio());
      if (Math.abs(s.to - s.at) < 0.001) s.at = s.to;
      s.render(s.at);
    }
  });
  function scene(trigger, opts, render) {
    var s = { at: 0, to: 0, render: render, ease: 0.14 };
    var vars = {
      trigger: trigger, start: 'top bottom', end: 'bottom top',
      onUpdate: function (self) { s.to = self.progress; },
      onRefresh: function (self) { s.to = s.at = self.progress; render(s.at); }
    };
    for (var k in opts) vars[k] = opts[k];
    s.trigger = ScrollTrigger.create(vars);
    s.to = s.at = s.trigger.progress;
    render(s.at);
    scenes.push(s);
    return s;
  }
  S7.director = { scene: scene, scenes: scenes };

  /* ───── the seven-blade iris: seven separate leaves that pivot closed and open ───── */
  var blades = (function () {
    var canvas = hide(make('canvas', 'iris-blades'));
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d'), state = { k: 0 }, STEP = Math.PI * 2 / 7, tween = null;
    function draw() {
      var k = state.k;
      canvas.style.display = k > 0.001 ? 'block' : 'none';
      if (k <= 0.001) return;
      var w = window.innerWidth, h = window.innerHeight;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.clearRect(0, 0, w, h);
      var R = Math.hypot(w, h) / 2, r = R * 1.13 * (1 - k), L = R * 2.6, turn = k * 1.35 - 0.4, cx = w / 2, cy = h / 2;
      for (var i = 0; i < 7; i++) {
        var a = turn + i * STEP, b = a + STEP;
        var v0x = cx + r * Math.cos(a), v0y = cy + r * Math.sin(a), v1x = cx + r * Math.cos(b), v1y = cy + r * Math.sin(b);
        var d0 = a + STEP / 2 - Math.PI / 2, d1 = d0 + STEP;
        ctx.beginPath();
        ctx.moveTo(v0x, v0y);
        ctx.lineTo(v1x, v1y);
        ctx.lineTo(v1x + L * Math.cos(d1), v1y + L * Math.sin(d1));
        ctx.lineTo(v0x + L * Math.cos(d0), v0y + L * Math.sin(d0));
        ctx.closePath();
        /* brushed dark metal, lit from the upper left */
        var lit = 0.5 + 0.5 * Math.cos(a + STEP / 2 + 2.2);
        var g = ctx.createLinearGradient(v0x, v0y, v0x + R * Math.cos(d0 + 1.2), v0y + R * Math.sin(d0 + 1.2));
        g.addColorStop(0, 'rgb(' + Math.round(12 + lit * 20) + ',' + Math.round(13 + lit * 18) + ',' + Math.round(28 + lit * 30) + ')');
        g.addColorStop(1, '#03040E');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(v1x, v1y);
        ctx.lineTo(v0x, v0y);
        ctx.lineTo(v0x + L * Math.cos(d0), v0y + L * Math.sin(d0));
        ctx.strokeStyle = 'rgba(169, 139, 239, ' + (0.16 + lit * 0.34) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    function stop() { if (tween) tween.kill(); tween = null; }
    function to(k, vars) { stop(); vars.k = k; vars.onUpdate = draw; tween = gsap.to(state, vars); }
    return {
      set: function (k) { stop(); state.k = k; draw(); },
      close: function () { to(1, { duration: 0.44, ease: 'power3.in' }); },
      open: function (delay) { to(0, { duration: 0.75, ease: 'power3.inOut', delay: delay || 0 }); },
      cut: function () {
        stop();
        tween = gsap.timeline().to(state, { k: 1, duration: 0.24, ease: 'power2.in', onUpdate: draw }).to(state, { k: 0, duration: 0.6, ease: 'power3.out', onUpdate: draw });
      }
    };
  })();
  S7.blades = blades;

  /* arriving from another page: the iris is closed on the first frame and opens on this one */
  var curtain = $('.curtain');
  if (curtain && root.classList.contains('is-arriving')) {
    blades.set(1);
    curtain.style.visibility = 'hidden';
    root.classList.remove('is-arriving');
    blades.open(0.1);
  }
  window.addEventListener('pageshow', function (e) { if (e.persisted) { blades.set(0); if (curtain) curtain.style.visibility = ''; } });

  /* the Index opens as a cut through the closed iris */
  var menu = $('#menu');
  if (menu) {
    root.classList.add('has-blades');
    var wasOpen = false;
    new MutationObserver(function () {
      var open = menu.classList.contains('is-open');
      if (open === wasOpen) return;
      wasOpen = open;
      if (open) blades.cut(); else blades.set(0);
    }).observe(menu, { attributes: true, attributeFilter: ['class'] });
  }

  /* ───── homepage ───── */
  if (body.contains('page-home')) {
    /* Scene: leaving the opening. The words part, the camera flies through the rings into the metal. */
    var hero = $('.hero'), emblem = S7.emblem || {};
    var titles = [$('.hero-title .l1'), $('.hero-title .l2'), $('.hero-title .l3')];
    var quiet = $$('.hero-meta, .hero-foot, .hero-side, .hero-grid', hero);
    var slit = hide(make('i', 'hero-slit'));
    hero.appendChild(slit);
    var exit = function (far) {
      return function (p) {
        emblem.progress = p * far;
        var part = span(p, 0.04, 0.55), solid = 1 - span(p, 0.18, 0.55), gone = 1 - span(p, 0.12, 0.5);
        [-42, 38, -26].forEach(function (x, i) {
          titles[i].style.transform = 'translate3d(' + (x * part) + 'vw,0,0)';
          titles[i].style.opacity = solid;
        });
        quiet.forEach(function (n) { n.style.opacity = gone; n.style.visibility = gone ? '' : 'hidden'; });
        slit.style.transform = 'scaleX(' + span(p, 0.62, 0.96) + ')';
        slit.style.opacity = span(p, 0.62, 0.72);
      };
    };
    var mm = gsap.matchMedia();
    var staged = function (opts, far) {
      var s = scene(hero, opts, exit(far));
      return function () {
        scenes.splice(scenes.indexOf(s), 1);
        s.trigger.kill(true);
        titles.concat(quiet).forEach(function (n) { n.style.transform = n.style.opacity = n.style.visibility = ''; });
        emblem.progress = 0;
      };
    };
    mm.add('(min-width: 1024px) and (min-height: 600px)', function () {
      return staged({ start: 'top top', end: '+=110%', pin: true, anticipatePin: 1, refreshPriority: 2 }, 1);
    });
    mm.add('(max-width: 1023px), (max-height: 599px)', function () {
      return staged({ start: 'top top', end: 'bottom top' }, 0.6);
    });

    /* Scene: the exhibition. Each project is shown under its own light, with its name behind the work. */
    var work = $('.work'), workName = $('.work-name'), pin = $('.work-pin');
    if (work && workName && pin) {
      var grade = hide(make('div', 'work-grade', '<i></i><p></p>'));
      pin.insertBefore(grade, pin.firstChild);
      var big = $('p', grade);
      var light = function () {
        var name = workName.textContent;
        work.setAttribute('data-scene', name.toLowerCase().replace(/[^a-z]+/g, '-'));
        big.textContent = name;
        gsap.fromTo(big, { xPercent: 9, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 1.3, ease: 'expo.out', overwrite: true });
      };
      new MutationObserver(light).observe(workName, { childList: true });
      light();
    }

    var contact = $('#contact');
    if (contact) scene(contact, { start: 'top 90%', end: 'top 20%' }, function (p) {
      contact.style.setProperty('--lamp', span(p, 0, 1).toFixed(3));
    });
  }

  /* ───── selected work: every project opens on an establishing shot ───── */
  if (body.contains('page-portfolio')) {
    var tiles = function (host, cols, rows) {
      var html = '';
      for (var i = 0; i < cols * rows; i++) html += '<b></b>';
      var el = make('div', 'film-tiles', html);
      el.style.setProperty('--cols', cols);
      el.style.setProperty('--rows', rows);
      host.appendChild(el);
      return el.children;
    };
    /* each recipe is how this project's camera behaves. p runs from entering (0) to leaving (1). */
    var RECIPES = {
      autosphere: function (s) { // automotive tracking shot, a strip light running along it
        return function (p) { s.img.style.transform = 'translate3d(' + (7 - 14 * p) + '%,0,0) scale(1.2)'; s.screen.style.setProperty('--sweep', (p * 180 - 40) + '%'); };
      },
      morrow: function (s) { // a slow, warm push-in as the light comes up
        return function (p) { s.img.style.transform = 'scale(' + (1.02 + 0.16 * p) + ')'; s.img.style.filter = 'brightness(' + (0.4 + 0.65 * span(p, 0.05, 0.5)) + ') sepia(' + (0.4 * (1 - span(p, 0.1, 0.6))) + ')'; };
      },
      'chicken-dinner': function (s) { // handheld energy: it rises, tilts and settles
        return function (p) { var a = span(p, 0, 0.5); s.img.style.transform = 'translate3d(0,' + (16 * (1 - a) - 6 * p) + '%,0) rotate(' + (-5 * (1 - a)) + 'deg) scale(1.16)'; };
      },
      pixtruct: function (s) { // assembled block by block
        var cells = tiles(s.screen, 10, 6), order = [];
        for (var i = 0; i < cells.length; i++) order.push(((i % 10) * 0.55 + (5 - Math.floor(i / 10)) * 1.1 + (i * 7 % 5) * 0.5) / 13);
        return function (p) {
          s.img.style.transform = 'scale(' + (1.12 - 0.08 * p) + ')';
          var build = span(p, 0.08, 0.5);
          for (var i = 0; i < cells.length; i++) cells[i].style.transform = 'scale(' + (1.03 * (1 - clamp((build * 1.25 - order[i]) * 4))) + ')';
        };
      },
      curalor: function (s) { // the atelier curtain parts
        return function (p) { var a = span(p, 0.06, 0.48); s.img.style.clipPath = 'inset(0% ' + (46 * (1 - a)) + '% 0% ' + (46 * (1 - a)) + '%)'; s.img.style.transform = 'scale(' + (1.22 - 0.16 * a) + ')'; };
      },
      construct: function (s) { // raised column by column, like a structure
        var cells = tiles(s.screen, 7, 1);
        return function (p) {
          s.img.style.transform = 'translate3d(0,' + (4 - 8 * p) + '%,0) scale(1.1)';
          for (var i = 0; i < cells.length; i++) cells[i].style.transform = 'scaleY(' + (1.01 * (1 - span(p, 0.08 + i * 0.045, 0.3 + i * 0.045))) + ')';
        };
      },
      gargantua: function (s) { // scale: a distant object in the dark that grows past the frame
        return function (p) { var a = span(p, 0.02, 0.62); s.screen.style.transform = 'scale(' + (0.16 + 0.84 * a) + ')'; s.img.style.transform = 'scale(' + (1.02 + 0.3 * p) + ')'; };
      },
      gtr: function (s) { // trackside: arrives at speed, brakes, moves off
        return function (p) { var a = 1 - Math.pow(1 - clamp(p / 0.45), 4); s.img.style.transform = 'translate3d(' + (38 * (1 - a) - 10 * span(p, 0.6, 1)) + '%,0,0) skewX(' + (-12 * (1 - a)) + 'deg) scale(1.16)'; };
      }
    };
    $$('.wx-project').forEach(function (p) {
      var shot = $('.wx-stage img', p), name = p.getAttribute('data-name');
      if (!shot) return;
      // the second capture, except where the first makes the stronger establishing shot
      var take = { autosphere: 1, gargantua: 1 }[p.id] || 2;
      var src = (shot.getAttribute('src') || '').replace(/desktop-\d-\d+/, 'desktop-' + take + '-1440');
      var live = $('.wx-info a[target="_blank"]', p);
      var film = make('div', 'film film--' + p.id,
        '<div class="film-screen" aria-hidden="true"><img src="' + src + '" alt="" loading="lazy" decoding="async"></div>'
        + '<p class="film-title" aria-hidden="true">' + name + '</p>'
        + (live ? '<a class="film-live meta" href="' + live.href + '" target="_blank" rel="noopener">Visit the live site <span aria-hidden="true">&nearr;</span><span class="sr-only"> of ' + name + ', opens in a new tab</span></a>' : ''));
      p.insertBefore(film, p.firstChild);
      var parts = { screen: $('.film-screen', film), img: $('img', film) };
      var run = (RECIPES[p.id] || RECIPES.morrow)(parts), title = $('.film-title', film);
      scene(film, {}, function (v) {
        run(v);
        title.style.transform = 'translate3d(' + (8 - 16 * v) + '%,' + (60 * (1 - span(v, 0.1, 0.5))) + 'px,0)';
        title.style.opacity = span(v, 0.12, 0.4);
      });
    });
  }

  /* ───── the credits roll up into place ───── */
  if (card) {
    var lines = $$('.end-kicker, .fin, .credits > div', card);
    scene(card, { start: 'top 100%', end: 'top 30%' }, function (p) {
      lines.forEach(function (line, i) {
        var a = span(p, i * 0.07, 0.42 + i * 0.07);
        line.style.opacity = a;
        line.style.transform = 'translate3d(0,' + ((1 - a) * 46) + 'px,0)';
      });
    });
  }

  var settle = function () { ScrollTrigger.sort(); ScrollTrigger.refresh(); };
  settle();
  if (document.fonts) document.fonts.ready.then(settle);
  if (location.hash) setTimeout(function () { settle(); S7.scrollTo(location.hash, { immediate: true }); }, 500);
})();
