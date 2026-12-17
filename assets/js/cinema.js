/* Scroll as a camera: apertures that open onto a chapter, title cards at another depth,
   a light that crosses each scene, and end credits. All scrubbed, so it reverses exactly.
   Loads after the page scripts and leaves their animations alone. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;

  var make = function (tag, cls, html) {
    var el = document.createElement(tag);
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    if (html) el.innerHTML = html;
    return el;
  };

  /* end credits, on every page: true statements only */
  var mark = $('.site-foot .foot-mark');
  if (mark) {
    var card = make('div', 'end-card', '<p>End of reel</p><p class="fin">Designed, built and <em>directed</em> by one.</p><p>Founder-led &middot; Madurai &middot; Working worldwide</p>');
    card.removeAttribute('aria-hidden');
    mark.parentNode.insertBefore(card, mark);
  }

  if (!S7.motion) return;

  var scrub = function (trigger, start, end, extra) {
    return Object.assign({ trigger: trigger, start: start || 'top bottom', end: end || 'bottom top', scrub: 0.5 }, extra || {});
  };

  /* ───── the aperture: seven points growing from a centre, turning as they open ───── */
  var iris = function (el, start, end) {
    var set = function (p) {
      if (p >= 0.999) { el.classList.remove('iris'); return; }
      var w = el.offsetWidth, cx = w / 2, cy = Math.min(window.innerHeight * 0.34, el.offsetHeight / 2);
      var full = Math.hypot(w / 2, window.innerHeight) * 1.12, r = full * (0.06 + 0.94 * p * p), turn = (1 - p) * -1.2;
      el.classList.add('iris');
      for (var i = 0; i < 7; i++) {
        var a = turn + i * Math.PI * 2 / 7 - Math.PI / 2;
        el.style.setProperty('--p' + (i + 1) + 'x', (cx + r * Math.cos(a)).toFixed(1) + 'px');
        el.style.setProperty('--p' + (i + 1) + 'y', (cy + r * Math.sin(a)).toFixed(1) + 'px');
      }
    };
    var st = ScrollTrigger.create({ trigger: el, start: start || 'top 92%', end: end || 'top 18%', onUpdate: function (s) { set(s.progress); }, onRefresh: function (s) { set(s.progress); } });
    // keyboard users who jump into the chapter must see it
    el.addEventListener('focusin', function () { el.classList.remove('iris'); });
    set(st.progress);
  };

  /* ───── a title card at its own depth ───── */
  var depth = function (section, text) {
    if (!section) return;
    if (getComputedStyle(section).position === 'static') section.style.position = 'relative';
    section.classList.add('has-depth');
    var t = make('p', 'depth-title');
    t.textContent = text;
    section.insertBefore(t, section.firstChild);
    gsap.fromTo(t, { xPercent: 14, yPercent: 40 }, { xPercent: -34, yPercent: -20, ease: 'none', scrollTrigger: scrub(section) });
  };

  var light = function (section, glow) {
    if (!section) return;
    if (getComputedStyle(section).position === 'static') section.style.position = 'relative';
    section.classList.add('has-depth');
    var l = make('div', 'scene-light');
    l.style.setProperty('--glow', glow);
    section.insertBefore(l, section.firstChild);
    gsap.fromTo(l, { '--lx': '-10%' }, { '--lx': '110%', ease: 'none', scrollTrigger: scrub(section) });
  };

  var body = document.body.classList;

  if (body.contains('page-home')) {
    /* camera push: the emblem comes towards the lens as the first scene is left */
    var st = scrub('.hero', 'top top', 'bottom top');
    gsap.fromTo('.hero-emblem', { scale: 1 }, { scale: 1.75, ease: 'power1.in', scrollTrigger: st });
    gsap.fromTo('.hero-foot, .hero-meta', { opacity: 1 }, { opacity: 0, ease: 'none', immediateRender: false, scrollTrigger: scrub('.hero', 'top top', '45% top') });

    iris($('#studio'));
    iris($('#contact'));
    depth($('#websites'), 'Live');
    depth($('#services'), 'Six');
    depth($('.process'), 'Method');
    depth($('.creds'), 'Credits');

    /* each website arrives from further back */
    $$('.web-item').forEach(function (item, i) {
      gsap.fromTo(item, { transformPerspective: 1400, rotationX: 16, scale: 0.86, z: -120 }, { rotationX: 0, scale: 1, z: 0, ease: 'power1.out', scrollTrigger: scrub(item, 'top 100%', 'top 55%') });
    });
  }

  if (body.contains('page-services')) {
    var grades = {
      'web-development': 'rgba(109, 32, 245, 0.16)', 'graphic-design': 'rgba(169, 139, 239, 0.2)', 'app-development': 'rgba(109, 32, 245, 0.2)',
      'video-production': 'rgba(213, 215, 223, 0.13)', 'vfx-cgi': 'rgba(79, 25, 183, 0.24)', '3d-animation': 'rgba(109, 32, 245, 0.18)'
    };
    var names = { 'web-development': 'Architecture', 'graphic-design': 'Typography', 'app-development': 'Interface', 'video-production': 'The edit', 'vfx-cgi': 'Atmosphere', '3d-animation': 'Dimension' };
    Object.keys(grades).forEach(function (id) {
      var s = document.getElementById(id);
      light(s, grades[id]);
      depth(s, names[id]);
    });
    iris($('#graphic-design'));
    iris($('#video-production'));
  }

  if (body.contains('page-portfolio')) {
    var ordinals = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
    $$('.wx-project').forEach(function (p, n) {
      depth(p, ordinals[n]);
      light(p, 'color-mix(in srgb, ' + (p.style.getPropertyValue('--tone') || '#A98BEF') + ' 14%, transparent)');
      /* the screen opens from a letterbox to the full frame */
      var stage = $('.wx-stage', p);
      if (stage) gsap.fromTo(stage, { clipPath: 'inset(24% 12% 24% 12%)' }, { clipPath: 'inset(-8% -8% -8% -8%)', ease: 'power1.out', scrollTrigger: scrub(p, 'top 90%', 'top 30%') });
    });
  }

  /* the credits roll up into place */
  $$('.end-card p').forEach(function (line, i) {
    gsap.fromTo(line, { y: 40 + i * 26, opacity: 0 }, { y: 0, opacity: 1, ease: 'none', scrollTrigger: scrub(card, 'top 100%', 'top 62%') });
  });

  if (document.fonts) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
