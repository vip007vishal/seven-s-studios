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
  /* a pill that travels to the active chapter */
  var marker = document.createElement('li');
  marker.className = 'sv-marker';
  marker.setAttribute('aria-hidden', 'true');
  list.appendChild(marker);
  function moveMarker() {
    var on = list.querySelector('a.is-active');
    marker.style.opacity = on ? 1 : 0;
    if (!on) return;
    marker.style.width = on.offsetWidth + 'px';
    marker.style.transform = 'translateX(' + on.offsetLeft + 'px)';
  }
  window.addEventListener('resize', moveMarker);
  if (document.fonts) document.fonts.ready.then(moveMarker);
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
    moveMarker();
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

  /* ───── timecode read from the film itself ───── */
  var film = $('.cine .auto-video'), code = $('.cine .timecode');
  if (film && code) {
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    film.addEventListener('timeupdate', function () {
      var t = film.currentTime;
      code.textContent = two(Math.floor(t / 60)) + ':' + two(Math.floor(t % 60)) + '.' + Math.floor(t * 10 % 10);
    });
  }

  /* ───── embers over the VFX frame (2D canvas, only while visible) ───── */
  function embers() {
    var canvas = $('.embers');
    if (!canvas || S7.reduced) return;
    var ctx = canvas.getContext('2d'), w = 0, h = 0, frame = 0, visible = false, last = 0;
    var dots = [], aim = 0, aimY = 0, lx = 0, ly = 0;
    var small = window.innerWidth < 760;
    var count = small ? 28 : 70;
    for (var i = 0; i < count; i++) {
      var z = i % 11 === 0 ? 1 : Math.random() * 0.7 + 0.2; // depth: far points are small, slow and faint
      dots.push({ x: Math.random(), y: Math.random(), z: z, r: z * 2 + 0.3, v: z * 0.055 + 0.01, s: Math.random() * 6.28 });
    }
    /* one soft light sprite, reused for the near points */
    var glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    var g = glow.getContext('2d'), fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, 'rgba(169, 139, 239, 0.9)');
    fill.addColorStop(0.3, 'rgba(109, 32, 245, 0.35)');
    fill.addColorStop(1, 'rgba(109, 32, 245, 0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 64, 64);
    if (S7.finePointer) {
      canvas.parentElement.addEventListener('pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        aim = (e.clientX - r.left) / r.width - 0.5;
        aimY = (e.clientY - r.top) / r.height - 0.5;
      }, { passive: true });
    }
    function size() { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; }
    function draw(t) {
      var dt = Math.min((t - last) / 1000 || 0, 0.05);
      last = t;
      lx += (aim - lx) * 0.04; ly += (aimY - ly) * 0.04;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#8B4BFF';
      dots.forEach(function (d) {
        d.y -= d.v * dt; d.x += Math.sin(t / 1400 + d.s) * 0.006 * dt;
        if (d.y < -0.05) { d.y = 1.05; d.x = Math.random(); }
        var x = d.x * w - lx * d.z * 46, y = d.y * h - ly * d.z * 30;
        ctx.globalAlpha = (0.2 + 0.55 * Math.abs(Math.sin(t / 900 + d.s))) * (0.45 + d.z * 0.55);
        if (d.z === 1) ctx.drawImage(glow, x - 18, y - 18, 36, 36);
        else { ctx.beginPath(); ctx.arc(x, y, d.r, 0, 6.283); ctx.fill(); }
      });
      /* every eight seconds a trail of light crosses the foreground */
      var pass = (t % 8000) / 1700;
      if (pass < 1 && !small) {
        var hx = -0.2 * w + pass * 1.4 * w, hy = h * (0.82 - pass * 0.24), tail = w * 0.22;
        var line = ctx.createLinearGradient(hx - tail, hy + tail * 0.17, hx, hy);
        line.addColorStop(0, 'rgba(109, 32, 245, 0)');
        line.addColorStop(1, 'rgba(244, 244, 246, 0.75)');
        ctx.globalAlpha = Math.sin(pass * Math.PI);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(hx - tail, hy + tail * 0.17); ctx.lineTo(hx, hy); ctx.stroke();
      }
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

    /* 01 graphic design: layers assemble from three directions, then keep drifting apart */
    var gd = { trigger: '.art-gd', start: 'top 88%', once: true };
    gsap.from('.gd-big', { clipPath: 'inset(100% 0% 0% 0%)', y: 90, duration: 1.5, ease: 'expo.out', clearProps: 'clipPath', scrollTrigger: gd });
    gsap.from('.gd-side', { clipPath: 'inset(0% 0% 0% 100%)', x: 90, duration: 1.5, delay: 0.18, ease: 'expo.out', clearProps: 'clipPath', scrollTrigger: gd });
    gsap.from('.gd-wall li', { scale: 0.4, opacity: 0, duration: 1, ease: 'power3.out', stagger: { each: 0.06, from: 'random' }, scrollTrigger: { trigger: '.gd-wall', start: 'top 90%', once: true } });
    if (window.innerWidth > 900) {
      gsap.to('.gd-side', { yPercent: -9, ease: 'none', immediateRender: false, scrollTrigger: scrub('.art-gd', 'center 60%', 'bottom top') });
    }

    /* 02 web: window tips upright, its top edge draws, then the next screen wipes across */
    gsap.fromTo('.browser', { rotateX: 20, scale: 0.88, y: 60 }, { rotateX: 0, scale: 1, y: 0, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 95%', 'center 58%') });
    gsap.fromTo('.web-scene', { '--edge': 0 }, { '--edge': 1, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 80%', 'center 55%') });
    var wipe = gsap.timeline({ scrollTrigger: scrub('.web-scene', 'center 48%', 'bottom 18%') });
    wipe.set('.browser-screen', { '--cut-on': 1 }, 0.001)
      .fromTo('.screen-b', { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', duration: 1 }, 0)
      .fromTo('.browser-screen', { '--cut': '100%' }, { '--cut': '0%', ease: 'none', duration: 1 }, 0)
      .set('.browser-screen', { '--cut-on': 0 }, 0.999);
    gsap.fromTo('.layer-a', { x: -90, y: 90, z: -260, rotationY: 24, opacity: 0 }, { x: 0, y: 0, z: 0, rotationY: 0, opacity: 1, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 65%', 'center 45%') });
    gsap.fromTo('.layer-b', { x: 90, y: -60, z: 160, rotationY: -24, opacity: 0 }, { x: 0, y: 0, z: 0, rotationY: 0, opacity: 1, ease: 'none', scrollTrigger: scrub('.web-scene', 'top 60%', 'center 40%') });

    /* 03 app: a restrained turn while the screens hand over */
    var tl = gsap.timeline({ scrollTrigger: { trigger: '.device-wrap', start: 'top 75%', end: 'bottom 25%', scrub: 0.8 } });
    tl.fromTo('.device', { rotateY: -17, rotateX: 5, y: 40 }, { rotateY: 15, rotateX: -2, y: -20, ease: 'none', duration: 3 }, 0)
      .fromTo('.scr-2', { yPercent: 100 }, { yPercent: 0, ease: 'power2.inOut', duration: 0.7 }, 0.75)
      .to('.scr-1', { scale: 0.92, opacity: 0.4, ease: 'power2.inOut', duration: 0.7 }, 0.75)
      .fromTo('.scr-3', { xPercent: 100 }, { xPercent: 0, ease: 'power2.inOut', duration: 0.7 }, 1.85);

    /* 04 video: the frame opens from a letterbox; the film strip and rule follow the scroll */
    gsap.fromTo('.cine-frame', { clipPath: 'inset(34% 0% 34% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: scrub('.cine-frame', 'top 92%', 'center 62%') });
    gsap.fromTo('.cine-rule', { '--play': 0 }, { '--play': 1, ease: 'none', scrollTrigger: scrub('.art-video', 'top 60%', 'bottom 45%') });
    gsap.fromTo('.strip-track', { xPercent: 0 }, { xPercent: -35, ease: 'none', scrollTrigger: scrub('.strip') });

    /* 05 vfx: a slanted displacement reveal, with the two layers moving at different depths */
    gsap.fromTo('.vfx-frame', { clipPath: 'polygon(18% 24%, 82% 8%, 82% 76%, 18% 92%)' }, { clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', ease: 'none', scrollTrigger: scrub('.vfx-frame', 'top 90%', 'center 52%') });
    gsap.fromTo('.vfx-frame img', { scale: 1.28, skewY: 3 }, { scale: 1.04, skewY: 0, ease: 'none', scrollTrigger: scrub('.vfx-frame', 'top bottom', 'center 45%') });
    $$('.vfx-pair > *').forEach(function (el, i) {
      gsap.fromTo(el, { y: i ? 130 : 50 }, { y: i ? -30 : 0, ease: 'none', scrollTrigger: scrub('.vfx-pair', 'top bottom', 'bottom 40%') });
    });

    /* 06 3d: each render turns to face the viewer */
    $$('.dim').forEach(function (d, i) {
      gsap.fromTo(d, { rotateY: i % 2 ? -14 : 14, rotateX: 8, z: -150, xPercent: i % 2 ? 6 : -6 }, { rotateY: 0, rotateX: 0, z: 0, xPercent: 0, ease: 'none', scrollTrigger: scrub(d, 'top bottom', 'center 52%') });
    });

    /* ───── details that give each discipline its own character ───── */
    var add = function (host, tag, name, html) {
      var el = document.createElement(tag);
      el.className = name;
      el.setAttribute('aria-hidden', 'true');
      if (html) el.innerHTML = html;
      host.appendChild(el);
      return el;
    };
    var sweep = function (band, trigger, vars) {
      gsap.fromTo(band, { x: 0, xPercent: -140, skewX: -14 }, Object.assign({ x: 0, xPercent: 320, skewX: -14, ease: 'power2.inOut', scrollTrigger: trigger }, vars));
    };

    /* graphic design: the title slides into register, a letterform fills, outlines are drawn around the work */
    gsap.fromTo('.ch-graphic-design .ch-title .w', { x: function (i) { return i ? 110 : -70; } }, { x: 0, ease: 'power1.out', scrollTrigger: scrub('.ch-graphic-design .ch-head', 'top 95%', 'top 38%') });
    var glyph = add($('.art-gd'), 'span', 'gd-glyph', '<i>Aa</i><i>Aa</i>');
    gsap.fromTo(glyph.lastChild, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: scrub('.art-gd', 'top 75%', 'center 45%') });
    gsap.fromTo(glyph, { y: 70 }, { y: -70, ease: 'none', scrollTrigger: scrub('.art-gd') });
    $$('.gd-big, .gd-side').forEach(function (fig, i) {
      gsap.fromTo(S7.trace(fig), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, delay: 0.7 + i * 0.25, ease: 'power2.inOut', scrollTrigger: gd });
      S7.drift(fig, $('img', fig), 8);
    });

    /* web: the page loads, its blocks lift away, panels arrive from depth, a highlight follows the pointer */
    var screen = $('.browser-screen');
    var load = add($('.browser'), 'i', 'browser-load');
    var build = add(screen, 'div', 'build', '<i></i><i></i><i></i><i></i><i></i>');
    var spot = add(screen, 'i', 'spot');
    gsap.timeline({ scrollTrigger: { trigger: '.web-scene', start: 'top 62%', once: true }, onComplete: function () { build.remove(); } })
      .fromTo(load, { scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 1.1, ease: 'power2.inOut' }, 0)
      .to(build.children, { scaleY: 0, duration: 0.75, ease: 'power3.inOut', stagger: 0.11 }, 0.2)
      .to(load, { opacity: 0, duration: 0.4 }, 1.2);
    if (S7.finePointer) {
      screen.addEventListener('pointermove', function (e) {
        var r = screen.getBoundingClientRect();
        spot.style.translate = (e.clientX - r.left) + 'px ' + (e.clientY - r.top) + 'px';
      });
    }

    /* app: interface elements arrive inside each screen while two cards float at other depths */
    var wrap = $('.device-wrap');
    var cardA = add(wrap, 'div', 'app-card app-card-a', '<b></b><b></b><b></b>');
    var cardB = add(wrap, 'div', 'app-card app-card-b', '<b></b><b></b>');
    gsap.from('.scr-1 > *', { y: 26, opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: wrap, start: 'top 68%', once: true } });
    tl.from('.scr-2 > :not(span)', { x: 40, opacity: 0, stagger: 0.08, ease: 'power2.out', duration: 0.45 }, 1.05)
      .from('.scr-3 > :not(span)', { y: 34, opacity: 0, stagger: 0.08, ease: 'power2.out', duration: 0.45 }, 2.15);
    gsap.fromTo(cardA, { y: 150, rotation: -9 }, { y: -90, rotation: -3, ease: 'none', scrollTrigger: scrub(wrap) });
    gsap.fromTo(cardB, { y: 60, rotation: 8 }, { y: -190, rotation: 3, ease: 'none', scrollTrigger: scrub(wrap) });

    /* video: a playhead on the rule, one pass of light, frames of the strip arriving one by one */
    var head = add($('.cine-rule'), 'span', 'playhead', '<b></b>');
    gsap.fromTo(head, { xPercent: 0 }, { xPercent: 100, ease: 'none', scrollTrigger: scrub('.art-video', 'top 60%', 'bottom 45%') });
    sweep(S7.sheen($('.cine-frame')), { trigger: '.cine-frame', start: 'center 70%', once: true }, { duration: 1.6 });
    gsap.from('.strip-track li', { opacity: 0, clipPath: 'inset(0% 100% 0% 0%)', duration: 0.5, stagger: 0.09, ease: 'power2.out', clearProps: 'clipPath,opacity', scrollTrigger: { trigger: '.strip', start: 'top 90%', once: true } });

    /* vfx: the shot recedes with a dimensional shift as the next chapter arrives */
    gsap.fromTo('.vfx-frame', { scale: 1, rotateX: 0 }, { scale: 0.92, rotateX: 7, transformPerspective: 1400, transformOrigin: '50% 100%', ease: 'power1.in', immediateRender: false, scrollTrigger: scrub('.vfx-frame', 'bottom 62%', 'bottom 5%') });

    /* 3d: a violet specular pass over every render, a slow settle, and the last one is outlined */
    $$('.dim').forEach(function (d, i) {
      var img = $('img', d);
      sweep(S7.sheen(d), scrub(d, 'top 72%', 'center 30%'));
      gsap.fromTo(img, { scale: 1.16 }, { scale: 1.04, ease: 'none', scrollTrigger: scrub(d, 'top bottom', 'center 45%') });
      gsap.fromTo(d, { rotation: [-2.5, 2, -1.5][i] }, { rotation: 0, ease: 'none', scrollTrigger: scrub(d, 'top bottom', 'center 52%') });
      S7.drift(d, img, 8);
    });
    gsap.fromTo(S7.trace($('.dim-3')), { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: scrub('.dim-3', 'center 70%', 'bottom 55%') });

    gsap.fromTo('.sv-line2', { xPercent: 0 }, { xPercent: 5, ease: 'none', scrollTrigger: scrub('.sv-hero', 'top top', 'bottom top') });
    gsap.from('.sv-contents a', { opacity: 0, x: 30, duration: 0.9, stagger: 0.06, delay: 0.5, clearProps: 'all' });
    /* chapter exit: the numbered label slides away as the next sheet arrives */
    $$('.chapter').forEach(function (ch) {
      gsap.from($('.ch-num', ch), { x: -48, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: ch, start: 'top 74%', once: true } });
      gsap.fromTo($$('.deliver li', ch), { opacity: 0, x: -28 }, { opacity: 1, x: 0, duration: 0.9, stagger: 0.07, ease: 'power3.out', scrollTrigger: { trigger: $('.deliver', ch), start: 'top 86%', once: true } });
    });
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
