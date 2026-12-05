/* Services page: chapter index sync, chapter choreography, video and ember canvas. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;

  /* links shared before the redesign keep working */
  var legacy = {
    'galaxy-design': 'graphic-design', 'cosmic-app-dev': 'app-development', 'interstellar-web': 'web-development',
    'universal-video': 'video-production', 'nebula-vfx': 'vfx-cgi', 'universe-animation': '3d-animation'
  };
  var hash = location.hash.slice(1);
  if (legacy[hash]) { hash = legacy[hash]; history.replaceState(null, '', '#' + hash); }

  /* ───── index synchronised with scrolling ───── */
  var links = $$('.sv-index a'), list = $('.sv-index ul'), bar = $('.sv-progress');
  var chapters = $$('.chapter');
  var current = '';
  function setActive(id) {
    if (id === current) return;
    current = id;
    links.forEach(function (a) {
      var on = a.dataset.for === id;
      a.classList.toggle('is-active', on);
      if (on) {
        a.setAttribute('aria-current', 'true');
        list.scrollTo({ left: a.parentElement.offsetLeft - list.clientWidth / 2 + a.offsetWidth / 2, behavior: S7.reduced ? 'auto' : 'smooth' });
      } else a.removeAttribute('aria-current');
    });
  }
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var line = window.innerHeight * 0.4, id = '';
      chapters.forEach(function (c) { if (c.getBoundingClientRect().top <= line) id = c.id; });
      var first = chapters[0].getBoundingClientRect().top - line;
      var last = chapters[chapters.length - 1].getBoundingClientRect().bottom - line;
      if (last < 0) id = '';
      setActive(id);
      var p = Math.min(1, Math.max(0, -first / (last - first)));
      bar.style.transform = 'scaleX(' + p + ')';
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ───── videos play only while visible ───── */
  $$('.auto-video').forEach(function (video) {
    var button = video.parentElement.querySelector('.video-toggle');
    var small = window.matchMedia('(max-width: 760px)').matches;
    var auto = !small && !S7.reduced && !(navigator.connection && navigator.connection.saveData);
    var userPaused = false;
    function start() {
      if (!video.src) video.src = small ? video.dataset.srcSmall : video.dataset.src;
      var p = video.play();
      if (p) p.catch(function () {});
    }
    video.addEventListener('play', function () { button.textContent = 'Pause'; button.setAttribute('aria-pressed', 'true'); });
    video.addEventListener('pause', function () { button.textContent = 'Play'; button.setAttribute('aria-pressed', 'false'); });
    button.addEventListener('click', function () {
      if (video.paused) { userPaused = false; start(); } else { userPaused = true; video.pause(); }
    });
    new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) video.pause();
      else if (auto && !userPaused) start();
    }, { threshold: 0.3 }).observe(video);
  });

  /* ───── embers over the VFX frame (2D canvas, only while visible) ───── */
  function embers() {
    var canvas = $('.embers');
    if (!canvas || S7.reduced) return;
    var ctx = canvas.getContext('2d'), w = 0, h = 0, frame = 0, visible = false, last = 0;
    var dots = [];
    var count = window.innerWidth < 760 ? 28 : 70;
    for (var i = 0; i < count; i++) dots.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + 0.4, v: Math.random() * 0.05 + 0.015, s: Math.random() * 6.28 });
    function size() { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; }
    function draw(t) {
      var dt = Math.min((t - last) / 1000 || 0, 0.05);
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#d9ccff';
      dots.forEach(function (d) {
        d.y -= d.v * dt; d.x += Math.sin(t / 1400 + d.s) * 0.006 * dt;
        if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
        ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t / 900 + d.s));
        ctx.beginPath(); ctx.arc(d.x * w, d.y * h, d.r, 0, 6.283); ctx.fill();
      });
      frame = requestAnimationFrame(draw);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !document.hidden) { size(); frame = requestAnimationFrame(draw); }
    }
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; sync(); }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('resize', size);
  }
  embers();

  /* ───── FAQ: re-measure triggers after opening ───── */
  $$('.faq').forEach(function (d) { d.addEventListener('toggle', function () { setTimeout(S7.refresh, 480); }); });

  /* ───── choreography ───── */
  if (S7.motion) {
    S7.initScroll();
    var scrub = function (trigger, start, end) { return { trigger: trigger, start: start || 'top bottom', end: end || 'bottom top', scrub: true }; };

    gsap.fromTo('.browser', { rotateX: 24, scale: 0.86, y: 60 }, { rotateX: 0, scale: 1, y: 0, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 95%', 'center 55%') });
    gsap.fromTo('.layer-a', { x: -90, y: 90, opacity: 0 }, { x: 0, y: 0, opacity: 1, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 65%', 'center 45%') });
    gsap.fromTo('.layer-b', { x: 90, y: -60, opacity: 0 }, { x: 0, y: 0, opacity: 1, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 60%', 'center 40%') });

    /* device turns and its screens change as you scroll */
    var tl = gsap.timeline({ scrollTrigger: { trigger: '.device-wrap', start: 'top 75%', end: 'bottom 25%', scrub: 0.5 } });
    tl.fromTo('.device', { rotateY: -28, rotateX: 8 }, { rotateY: 28, rotateX: -4, ease: 'none', duration: 3 }, 0)
      .fromTo('.scr-2', { yPercent: 100 }, { yPercent: 0, ease: 'power2.inOut', duration: 0.6 }, 0.8)
      .fromTo('.scr-3', { yPercent: 100 }, { yPercent: 0, ease: 'power2.inOut', duration: 0.6 }, 1.9);

    gsap.fromTo('.strip-track', { xPercent: 0 }, { xPercent: -35, ease: 'none', scrollTrigger: scrub('.strip') });

    gsap.fromTo('.vfx-frame', { clipPath: 'inset(14% 18% 14% 18%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: scrub('.vfx-frame', 'top 90%', 'center center') });

    $$('.dim').forEach(function (d, i) {
      gsap.fromTo(d, { rotateY: i % 2 ? -16 : 16, rotateX: 10, z: -120 }, { rotateY: 0, rotateX: 0, z: 0, ease: 'none', scrollTrigger: scrub(d, 'top bottom', 'center 55%') });
    });
    gsap.fromTo('.sv-line2', { xPercent: 0 }, { xPercent: 5, ease: 'none', scrollTrigger: scrub('.sv-hero', 'top top', 'bottom top') });
    ScrollTrigger.refresh();
  } else {
    /* static state: show the first app screen */
    $$('.scr-2, .scr-3').forEach(function (s) { s.hidden = true; });
  }

  if (hash) {
    var go = function () { S7.scrollTo(hash, { immediate: true }); };
    if (document.readyState === 'complete') setTimeout(go, 250);
    else window.addEventListener('load', function () { setTimeout(go, 250); });
  }
})();
