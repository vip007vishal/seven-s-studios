/*
 * Hero atmosphere: one orbital contour around the emblem and a slow violet light behind it.
 * The path is built from the emblem's real position, so they frame it at any size, and a CSS mask
 * fades it out before it reaches the headline. One ticker, only while the hero is on screen.
 */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;

  S7.heroAtmosphere = function () {
    var hero = $('.hero'), svg = $('.hero-orbit'), light = $('.hero-light'), host = $('.hero-emblem');
    if (!hero || !svg || !host) return;

    var strokes = $$('path', svg), foot = $('.hero-foot', hero);
    var size = { w: 0, h: 0, cx: 0, cy: 0, r: 0, floor: 0 };

    function measure() {
      var h = hero.getBoundingClientRect(), e = host.getBoundingClientRect();
      size.w = hero.clientWidth;
      size.h = hero.clientHeight;
      size.cx = e.left - h.left + e.width / 2;
      size.cy = host.offsetTop + host.offsetHeight / 2;
      size.r = Math.min(e.width, e.height) * 0.44;
      // the curve stays above the copy and buttons
      size.floor = foot ? foot.getBoundingClientRect().top - h.top - 12 : size.h;
      svg.setAttribute('viewBox', '0 0 ' + size.w + ' ' + size.h);
      if (light) {
        light.style.left = size.cx + 'px';
        light.style.top = size.cy + 'px';
      }
      draw(0);
    }

    /* one asymmetric contour: in from the top edge, round the emblem, out to the right */
    function draw(t) {
      var W = size.w, x = size.cx, y = size.cy, r = size.r;
      var a = Math.sin(t * 0.17) * r * 0.09, b = Math.cos(t * 0.13) * r * 0.11;
      var low = Math.min(y + r * 1.3, size.floor);
      var n = function (v) { return Math.round(v * 10) / 10; };
      var d = 'M' + n(x - r * 0.5 + b) + ' -30' +
        ' C' + n(x - r * 1.75 + a) + ' ' + n(y - r * 0.75) + ' ' + n(x - r * 1.55 - a) + ' ' + n(y + r * 1.0 + b * 0.5) +
        ' ' + n(x - r * 0.05) + ' ' + n(low - Math.abs(a) * 0.5) +
        ' S' + n(W - r * 0.2) + ' ' + n(y + r * 0.5 + b) + ' ' + n(W + 40) + ' ' + n(y - r * 0.25 + a);
      strokes.forEach(function (p) { p.setAttribute('d', d); });
    }

    var ro = new ResizeObserver(measure);
    ro.observe(hero);
    measure();
    if (!S7.motion) return; // reduced motion: the contours are simply there

    var look = { x: 0, y: 0 }, aim = { x: 0, y: 0 }, time = 0, frame = 0;
    var small = window.matchMedia('(max-width: 900px)').matches;
    if (S7.finePointer) {
      hero.addEventListener('pointermove', function (e) {
        aim.x = e.clientX / window.innerWidth - 0.5;
        aim.y = e.clientY / window.innerHeight - 0.5;
      }, { passive: true });
    }
    function tick(_, delta) {
      time += Math.min(delta, 60) / 1000;
      look.x += (aim.x - look.x) * 0.03;
      look.y += (aim.y - look.y) * 0.03;
      // the curves change shape imperceptibly, so every third frame is plenty
      if (!small && ++frame % 3 === 0) draw(time);
      svg.style.translate = (look.x * -16).toFixed(2) + 'px ' + (look.y * -12).toFixed(2) + 'px';
      if (light) {
        light.style.translate = (look.x * 46 + Math.sin(time * 0.21) * 28).toFixed(1) + 'px ' + (look.y * 30 + Math.cos(time * 0.17) * 20).toFixed(1) + 'px';
        light.style.scale = (1 + Math.sin(time * 0.29) * 0.07).toFixed(3);
      }
    }
    var running = false;
    new IntersectionObserver(function (en) {
      var should = en[en.length - 1].isIntersecting;
      if (should === running) return;
      running = should;
      if (should) gsap.ticker.add(tick); else gsap.ticker.remove(tick);
    }).observe(hero);

    /* leaving the hero: the contours turn slightly and fade as the marquee arrives */
    gsap.fromTo(svg, { opacity: 1, rotate: 0, yPercent: 0 }, {
      opacity: 0, rotate: -5, yPercent: 10, ease: 'none', transformOrigin: '75% 45%',
      scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom 35%', scrub: true }
    });
    if (light) {
      gsap.fromTo(light, { opacity: 1 }, { opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: 'center 45%', end: 'bottom 15%', scrub: true } });
    }
  };

  /* part of the hero entrance: the contours draw in, then a light starts along them */
  S7.orbitEntrance = function (tl, at) {
    var lines = $$('.orbit-line'), runners = $$('.orbit-run');
    if (!lines.length) return;
    tl.fromTo(lines, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', stagger: 0.25 }, at)
      .fromTo(runners, { opacity: 0 }, { opacity: 1, duration: 1.2, onStart: function () { $('.hero-orbit').classList.add('is-running'); } }, at + 1.8);
  };
})();
