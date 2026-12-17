/* Homepage: introduction, hero, marquee, work cinema, services index, studio, process, enquiry. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var root = document.documentElement;
  var emblem = S7.emblemScene ? S7.emblemScene($('.hero-emblem'), S7.motion ? { portal: 'assets/media/work/autosphere.webp' } : null) : {};
  var acts = S7.acts || {}; // sections the homepage director has taken over (home-director.js)
  S7.emblem = emblem; // the camera's exit move belongs to the director (cinema.js)

  /* ───── introduction + hero entrance ───── */
  /* each element arrives from its own direction, overlapping the one before it */
  var entrance = null;
  function heroEntrance(delay, fromIntro) {
    if (!S7.motion) return;
    // it runs once: a second set of from() tweens would record the hidden start state as the finish
    if (entrance) { entrance.progress(1); return; }
    var tl = entrance = gsap.timeline({ delay: delay || 0, paused: true });
    signal(tl);
    tl.from('.hero', { '--amb': 0, duration: 1.8, ease: 'power2.out' }, 0)
      .from('.hero-grid i', { scaleY: 0, transformOrigin: 'top', duration: 1.5, ease: 'power2.inOut', stagger: 0.12 }, 0.05)
      .from('.hero-title .l1 > span', { yPercent: 108, rotationX: -38, letterSpacing: '0.04em', transformOrigin: '50% 100%', duration: 1.35, ease: 'expo.out', clearProps: 'letterSpacing' }, 0.3)
      .from('.hero-title .l2 > span', { xPercent: -26, clipPath: 'inset(0% 100% 0% 0%)', duration: 1.35, ease: 'expo.out', clearProps: 'clipPath' }, 0.48)
      .from('.hero-title .l3 > span', { yPercent: 108, xPercent: 7, rotationX: -30, letterSpacing: '0.02em', transformOrigin: '50% 100%', duration: 1.45, ease: 'expo.out', clearProps: 'letterSpacing' }, 0.66)
      .from('.hero-foot .lede', { opacity: 0, x: -28, duration: 0.9 }, 0.95)
      .from('.hero-meta span', { opacity: 0, y: -14, duration: 0.8, stagger: 0.1 }, 1.05)
      .from('.hero-actions', { opacity: 0, y: 22, duration: 0.9, clearProps: 'all' }, 1.15)
      .from('.hero-side', { opacity: 0, duration: 0.9 }, 1.25)
      .from('.hero-scroll', { opacity: 0, y: -16, duration: 0.8, clearProps: 'all' }, 1.45);
    if (S7.orbitEntrance) S7.orbitEntrance(tl, 0.35);
    // cold open after the introduction: the lens starts on a detail of the metal and pulls back
    // to the hero frame, and the words wait for it. Otherwise it is a short settle.
    emblem.enter = fromIntro ? 0 : 0.6;
    gsap.to(emblem, { enter: 1, duration: fromIntro ? 3.1 : 1.8, ease: fromIntro ? 'power2.inOut' : 'expo.out', delay: delay || 0 });
    if (fromIntro) tl.delay(1.25);
    if (!fromIntro) tl.from('.hero-emblem > img', { scale: 0.7, rotate: -14, duration: 1.7, ease: 'expo.out' }, 0.12);
    if (!fromIntro) tl.timeScale(1.45); // without the intro in front of it, the buttons should not be kept waiting
    whenCalm(function () { if (tl.progress() === 0) tl.restart(true); });
  }

  /* the 3D scene compiles while the page loads and can hold a frame for seconds; an animation
     already running would jump to its end, so wait until frames are arriving steadily */
  function whenCalm(run) {
    var began = performance.now(), last = began, calm = 0;
    requestAnimationFrame(function frame(now) {
      calm = now - last < 150 ? calm + 1 : 0;
      last = now;
      if (calm >= 2 || now - began > 2500) run();
      else requestAnimationFrame(frame);
    });
  }

  /* the creative signal: a violet light crosses the frame, the first word is decoded,
     the second warms from silver to violet, the third arrives as an outline and is filled and weighted */
  function signal(tl) {
    var line = document.createElement('i');
    line.className = 'hero-signal';
    line.setAttribute('aria-hidden', 'true');
    $('.hero').appendChild(line);
    tl.fromTo(line, { left: '-2%', opacity: 1 }, { left: '102%', duration: 1.5, ease: 'power2.inOut', onComplete: function () { line.remove(); } }, 0.1);
    tl.add(function () { S7.decode($('.hero-title .l1 > span'), { duration: 0.75 }); }, 0.3);
    $$('.hero-meta span').forEach(function (s, i) {
      tl.add(function () { S7.decode(s, { duration: 0.7, order: 'centre' }); }, 1.05 + i * 0.12);
    });
    var em = $('.hero-title .l2 em'), last = $('.hero-title .l3 > span');
    tl.from(em, { color: '#D5D7DF', duration: 1.1, ease: 'power1.inOut', clearProps: 'color' }, 0.95);
    var weight = getComputedStyle(last).fontWeight;
    last.style.setProperty('--ink', getComputedStyle(last).color);
    last.classList.add('type-fill');
    tl.fromTo(last, { '--fill': 0, fontWeight: 300 }, {
      '--fill': 1, fontWeight: weight, duration: 1.2, ease: 'power2.inOut',
      onComplete: function () { last.classList.remove('type-fill'); gsap.set(last, { clearProps: 'fontWeight' }); }
    }, 0.95);
  }

  function introduction() {
    var intro = $('.intro');
    if (!intro) return;
    if (!root.classList.contains('intro-pending') || !S7.motion) {
      intro.remove();
      root.classList.remove('intro-pending');
      heroEntrance(root.classList.contains('is-arriving') ? 0.45 : 0.05);
      return;
    }
    root.classList.add('intro-running');
    try { sessionStorage.setItem('s7-intro', '1'); } catch (e) { /* private mode */ }
    S7.lockScroll();
    var rest = $$('.site-nav, main, footer');
    rest.forEach(function (n) { n.inert = true; });
    var skip = $('.intro-skip', intro);
    skip.focus({ preventScroll: true });

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      intro.remove();
      root.classList.remove('intro-pending', 'intro-running');
      rest.forEach(function (n) { n.inert = false; });
      S7.unlockScroll();
      document.removeEventListener('keydown', onKey);
      S7.refresh();
    }

    var hole = { p: 0 };
    function aperture() {
      // a seven-sided hole, turning as it widens past the corners of the screen
      var w = intro.offsetWidth, h = intro.offsetHeight, r = hole.p * Math.hypot(w, h) * 0.6, turn = hole.p * 1.2 - Math.PI / 2, pts = [];
      for (var i = 0; i <= 7; i++) {
        var a = turn + (i % 7) * Math.PI * 2 / 7;
        pts.push((w / 2 + r * Math.cos(a)).toFixed(1) + 'px ' + (h / 2 + r * Math.sin(a)).toFixed(1) + 'px');
      }
      intro.style.clipPath = 'polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ' + pts.join(', ') + ')';
    }

    var tl = gsap.timeline({ onComplete: finish, paused: true });
    // the 3D emblem compiles during load and stalls the page; starting before that would skip the intro
    var waited = performance.now();
    (function ready() {
      if (finished) return;
      if (!emblem.ready && performance.now() - waited < 2500) return setTimeout(ready, 60);
      whenCalm(function () { if (!finished) tl.play(); });
    })();
    tl.fromTo('.intro-line', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.inOut' }, 0)
      .to('.intro-line', { opacity: 0, scaleY: 40, duration: 0.4, ease: 'power2.in' }, 0.52)
      .to('.i-draw', { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut' }, 0.32)
      .to('.i-ring', { strokeDashoffset: 0, duration: 1.35, ease: 'power2.inOut', stagger: 0.16 }, 0.45)
      // it opens on a detail: only a short run of the outline is in frame, then the lens pulls back to the whole mark
      .fromTo('.intro-mark', { scale: 6.5, rotate: -9 }, { scale: 1, rotate: 0, duration: 1.95, ease: 'power3.inOut', transformOrigin: '72% 27%' }, 0.3)
      .to('.i-fill', { opacity: 1, duration: 0.75, ease: 'power1.inOut' }, 1.15)
      .to('.i-draw', { opacity: 0, duration: 0.55 }, 1.45)
      .set('.i-sweep', { opacity: 1 }, 1.45)
      .fromTo('.i-sweep', { attr: { x: -600 } }, { attr: { x: 1600 }, duration: 1.05, ease: 'power2.inOut' }, 1.45)
      .to('.intro-word span', { y: 0, duration: 0.85, ease: 'expo.out', stagger: 0.1 }, 1.35)
      .to('.intro-word', { opacity: 0, y: 16, duration: 0.4, ease: 'power2.in' }, 2.35)
      .to('.intro-mark', { scale: 2.6, opacity: 0, duration: 0.8, ease: 'power3.in' }, 2.3)
      .to(skip, { opacity: 0, duration: 0.2 }, 2.35)
      .to(hole, { p: 1, duration: 0.95, ease: 'expo.inOut', onUpdate: aperture }, 2.55)
      .add(function () { heroEntrance(0, true); }, 2.65);

    function skipNow() {
      if (finished) return;
      tl.kill();
      finish();
      heroEntrance(0);
    }
    function onKey(e) {
      if (e.key === 'Escape') skipNow();
      if (e.key === 'Tab') { e.preventDefault(); skip.focus(); }
    }
    skip.addEventListener('click', skipNow);
    document.addEventListener('keydown', onKey);
  }

  /* ───── marquee ───── */
  function marquee() {
    var section = $('.marquee');
    if (!section || !S7.motion) return;
    var rows = $$('.mq-track', section).map(function (track, i) {
      return { el: track, dir: i % 2 ? 1 : -1, speed: i % 2 ? 22 : 44, x: 0 };
    });
    var boost = 0, wanted = 0, visible = false;
    /* each row's loop length is measured when it changes, not on every frame between two writes */
    var measure = function () { rows.forEach(function (r) { r.half = r.el.firstElementChild.offsetWidth; }); };
    if (window.ResizeObserver) { var sizes = new ResizeObserver(measure); rows.forEach(function (r) { sizes.observe(r.el.firstElementChild); }); }
    measure();
    if (S7.lenis) S7.lenis.on('scroll', function (l) { wanted = Math.min(Math.abs(l.velocity) * 3.2, 120); });
    function tick(time, delta) {
      var dt = Math.min(delta, 60) / 1000;
      boost += (wanted - boost) * 0.07;   // eases up and down, never jumps
      wanted *= 0.94;
      rows.forEach(function (r, i) {
        var half = r.half;
        if (!half) return;
        r.x += r.dir * (r.speed + boost * (i ? 0.55 : 1)) * dt;
        r.x = ((r.x % half) - half) % half; // always in (-half, 0], so the loop has no seam
        r.el.style.transform = 'translate3d(' + r.x + 'px,0,0)';
      });
    }
    section.classList.add('is-moving'); // separators turn only while the rows do
    /* leaving: the large row eases back and dims as the work sheet arrives */
    gsap.fromTo($('.mq-a', section), { scale: 1, opacity: 1 }, { scale: 0.95, opacity: 0.35, ease: 'none', immediateRender: false, scrollTrigger: { trigger: section, start: 'center 32%', end: 'bottom top', scrub: true } });
    gsap.fromTo($$('.mq-row', section), { '--mq-in': 0.25 }, { '--mq-in': 1, ease: 'none', scrollTrigger: { trigger: section, start: 'top bottom', end: 'top 55%', scrub: true } });
    /* entrance from opposite sides, and a violet line that leads into the work */
    $$('.mq-row', section).forEach(function (row, i) {
      gsap.fromTo(row, { xPercent: i ? -14 : 14 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: section, start: 'top bottom', end: 'center 55%', scrub: 0.6 } });
    });
    gsap.fromTo(section, { '--lead': 0 }, { '--lead': 1, ease: 'none', scrollTrigger: { trigger: section, start: 'top 55%', end: 'bottom 60%', scrub: true } });
    new IntersectionObserver(function (en) {
      if (en[en.length - 1].isIntersecting === visible) return;
      visible = en[en.length - 1].isIntersecting;
      if (visible) gsap.ticker.add(tick); else gsap.ticker.remove(tick);
    }).observe(section);
  }

  /* ───── selected work: pinned horizontal cinema on desktop ───── */
  function workCinema() {
    var work = $('.work'), track = $('.work-track'), count = $('.work-count'), bar = $('.work-bar i'), label = $('.work-name');
    var projects = $$('article.panel', track);
    var mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)', function () {
      work.classList.add('is-horizontal');
      var added = [], shown = 1, span = 0, starts = [];
      var distance = function () { return track.scrollWidth - window.innerWidth; };
      var measure = function () { span = distance(); starts = projects.map(function (p) { return p.offsetLeft; }); };
      var move = gsap.to(track, {
        x: function () { return -distance(); }, ease: 'none',
        onUpdate: function () { if (S7.walk) S7.walk(); },
        scrollTrigger: {
          trigger: '.work-pin', start: 'top top', end: function () { return '+=' + distance(); },
          pin: true, scrub: 0.7, invalidateOnRefresh: true, anticipatePin: 1,
          onRefresh: measure,
          onUpdate: function (self) {
            bar.style.transform = 'scaleX(' + self.progress + ')';
            if (!starts.length) measure();
            var x = self.progress * span + window.innerWidth * 0.6, n = 1;
            starts.forEach(function (left, i) { if (left < x) n = i + 1; });
            if (n === shown) return;
            gsap.fromTo([count, label], { y: n > shown ? 12 : -12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', stagger: 0.05, overwrite: true });
            shown = n;
            count.textContent = '0' + n + ' / 0' + projects.length;
            label.textContent = projects[n - 1].getAttribute('data-name');
          }
        }
      });

      /* one transition per project: [from, to] for its frames, offset per frame */
      var FULL = 'inset(0% 0% 0% 0%)';
      var OPENINGS = {
        'Sponge': function (i) {            // mockups arrive from three different depths
          return [{ clipPath: 'inset(0% 49% 0% 49%)', x: [30, 130, 240][i], yPercent: [0, -9, 11][i], rotationY: [10, -9, -16][i], transformPerspective: 1100 },
            { clipPath: FULL, x: 0, yPercent: 0, rotationY: 0, transformPerspective: 1100 }];
        },
        'Poison Punch': function () {       // diagonal reveal
          return [{ clipPath: 'polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)' }, { clipPath: 'polygon(0% 0%, 135% 0%, 100% 100%, 0% 100%)' }];
        },
        'Void Station': function () {       // the frame expands to fill the room
          return [{ clipPath: 'inset(24% 22% 24% 22%)' }, { clipPath: FULL }];
        },
        'Stag Motorcycles': function (i) {  // split panels closing in from top and bottom
          return [{ clipPath: i % 2 ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)', yPercent: i % 2 ? -8 : 8 }, { clipPath: FULL, yPercent: 0 }];
        },
        'Poster series': function (i) {     // three masks from three sides, turning to face the viewer
          var mask = ['inset(100% 0% 0% 0%)', 'inset(0% 100% 0% 0%)', 'inset(0% 0% 100% 0%)'][i];
          return [{ clipPath: mask, xPercent: 14 + i * 10, rotationY: -22, transformPerspective: 1200 }, { clipPath: FULL, xPercent: 0, rotationY: 0, transformPerspective: 1200 }];
        }
      };

      projects.forEach(function (panel) {
        var at = function (start, end) { return { trigger: panel, containerAnimation: move, start: start, end: end, scrub: true }; };
        var name = panel.getAttribute('data-name'), whole = name === 'Void Station';
        var frames = $$('.frame', panel);
        frames.forEach(function (f, i) {
          var img = $('img', f);
          if (name !== 'Poster series') {  // no parallax crop on poster artwork
            var near = name === 'Poison Punch' ? 1.3 : 1.12; // the advertising frames also pull back
            gsap.fromTo(img, { xPercent: -5, scale: near }, { xPercent: 5, scale: 1.12, ease: 'none', scrollTrigger: at('left right', 'right left') });
          }
          var pair = OPENINGS[name](i);
          pair[1].ease = whole ? 'none' : 'power2.out';
          pair[1].scrollTrigger = whole ? at('left 90%', 'left 4%') : at('left ' + (98 - i * 8) + '%', 'left ' + (44 - i * 8) + '%');
          gsap.fromTo(f, pair[0], pair[1]);
        });
        /* a detail that belongs to this project only */
        var light = function (host, start, end) {
          var band = S7.sheen(host);
          added.push(band);
          gsap.fromTo(band, { x: 0, xPercent: -140, skewX: -14 }, { x: 0, xPercent: 320, skewX: -14, ease: 'power1.inOut', scrollTrigger: at(start, end) });
        };
        if (name === 'Poison Punch') frames.forEach(function (f, i) { light(f, 'left ' + (62 - i * 12) + '%', 'left ' + (4 - i * 12) + '%'); });
        if (name === 'Void Station') {
          var glow = document.createElement('i');
          glow.className = 'p-glow';
          glow.setAttribute('aria-hidden', 'true');
          panel.appendChild(glow);
          added.push(glow);
          gsap.fromTo(glow, { xPercent: -45, opacity: 0.1 }, { xPercent: 55, opacity: 1, ease: 'none', scrollTrigger: at('left right', 'right 40%') });
          light(frames[0], 'left 45%', 'left -35%');
        }
        if (name === 'Stag Motorcycles') {
          frames.forEach(function (f, i) {
            var edge = S7.trace(f);
            added.push(edge.parentNode);
            gsap.fromTo(edge, { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: at('left ' + (68 - i * 9) + '%', 'left ' + (22 - i * 9) + '%') });
          });
        }
        /* exit: the room recedes as the next one arrives */
        if (name !== 'Poster series') {
          gsap.fromTo(frames, { scale: 1, filter: 'brightness(1)' }, {
            scale: 0.93, filter: 'brightness(0.42)', ease: 'power1.in', immediateRender: false,
            scrollTrigger: at('right 62%', 'right 6%')
          });
        }
        gsap.fromTo($('.p-title', panel), { x: 160 }, { x: 0, ease: 'power2.out', scrollTrigger: at('left 95%', 'left 25%') });
        gsap.fromTo($$('.p-num, .p-desc, .p-copy > a', panel), { opacity: 0, y: 24 }, { opacity: 1, y: 0, stagger: 0.12, ease: 'none', scrollTrigger: at('left 70%', 'left 30%') });
      });

      /* keyboard users: bring a focused panel link into view */
      var onFocus = function (e) {
        var panel = e.target.closest('.panel');
        if (!panel) return;
        var st = move.scrollTrigger;
        var y = st.start + Math.min(distance(), Math.max(0, panel.offsetLeft - 24));
        $('.work-pin').scrollLeft = 0;
        if (S7.lenis) S7.lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
      };
      track.addEventListener('focusin', onFocus);

      return function () {
        work.classList.remove('is-horizontal');
        track.removeEventListener('focusin', onFocus);
        added.forEach(function (n) { n.remove(); });
      };
    });
    /* artwork leans towards the pointer inside its frame; finished posters stay put */
    $$('.panel:not(.panel--posters) .frame', track).forEach(function (f) { S7.drift(f, $('img', f), 8); });
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', function () {
      $$('.panel .frame', track).forEach(function (f) {
        gsap.fromTo(f, { clipPath: 'inset(12% 8% 12% 8%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: f, start: 'top 88%', once: true } });
      });
    });
  }

  /* ───── websites: each capture opens like a window, the phone follows ───── */
  function websites() {
    $$('.web-item').forEach(function (li) {
      var at = { trigger: li, start: 'top 84%', once: true };
      gsap.fromTo($('.web-shot', li), { clipPath: 'inset(14% 10% 14% 10%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'expo.out', clearProps: 'clipPath', scrollTrigger: at });
      gsap.fromTo($('.web-phone', li), { yPercent: 18 }, { yPercent: -6, ease: 'none', scrollTrigger: { trigger: li, start: 'top bottom', end: 'bottom top', scrub: true } });
      S7.drift($('.web-shot', li), $('.web-shot img', li), 8);
      if (!S7.finePointer) ScrollTrigger.create({
        trigger: li, start: 'top 30%', once: true,
        onEnter: function () { li.classList.add('is-peek'); setTimeout(function () { li.classList.remove('is-peek'); }, 1900); }
      });
    });
  }

  /* ───── services index ───── */
  function services() {
    var items = $$('.svc'), shots = $$('.svc-shot'), current = 0;
    var stage = $('.svc-stage-in'), number = $('.svc-count b');
    function activate(i) {
      if (i === current) return;
      var down = i > current;
      stage.setAttribute('data-dir', down ? 'down' : 'up');
      stage.getBoundingClientRect(); // park the incoming shot on the correct side before it opens
      number.textContent = '0' + (i + 1);
      if (S7.motion) gsap.fromTo(number, { yPercent: down ? 70 : -70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6, ease: 'expo.out', overwrite: true });
      shots.forEach(function (s, k) {
        s.classList.toggle('is-prev', k === current);
        s.classList.toggle('is-active', k === i);
      });
      items.forEach(function (li, k) {
        li.classList.toggle('is-active', k === i);
        $('.svc-title', li).setAttribute('aria-expanded', String(k === i));
      });
      current = i;
      if (S7.motion) gsap.fromTo($$('.svc-body-in > p', items[i]), { x: -18, opacity: 0.25 }, { x: 0, opacity: 1, duration: 0.7, delay: 0.1, ease: 'power3.out', overwrite: true });
      if (window.matchMedia('(max-width: 900px)').matches) setTimeout(S7.refresh, 650);
    }
    var hoverTimer;
    items.forEach(function (li, i) {
      var btn = $('.svc-title', li);
      btn.addEventListener('click', function () { activate(i); });
      btn.addEventListener('focus', function () { if (btn.matches(':focus-visible')) activate(i); });
      if (S7.finePointer) {
        btn.addEventListener('pointerenter', function () { hoverTimer = setTimeout(function () { activate(i); }, 140); }); // long enough that crossing a row does nothing
        btn.addEventListener('pointerleave', function () { clearTimeout(hoverTimer); });
      }
    });
    /* the preview is a shortcut to the active discipline for mouse users; the text link stays the real one */
    var preview = $('.svc-stage-in');
    if (preview && S7.finePointer) {
      preview.setAttribute('data-cursor', 'Explore');
      preview.addEventListener('click', function () { $('.svc-body-in > a', items[current]).click(); });
      if (S7.motion) {
        preview.addEventListener('pointermove', function (e) {
          var r = preview.getBoundingClientRect();
          preview.style.setProperty('--px', ((0.5 - (e.clientX - r.left) / r.width) * 12).toFixed(1) + 'px');
          preview.style.setProperty('--py', ((0.5 - (e.clientY - r.top) / r.height) * 12).toFixed(1) + 'px');
        });
        preview.addEventListener('pointerleave', function () { preview.style.setProperty('--px', '0px'); preview.style.setProperty('--py', '0px'); });
      }
    }
  }

  /* ───── studio ident video ───── */
  function ident() {
    var video = $('.ident-video');
    if (!video) return;
    var play = $('[data-play]'), sound = $('[data-sound]');
    var small = window.matchMedia('(max-width: 760px)').matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    var auto = !small && !S7.reduced && !saveData;
    var userPaused = false;
    function load() { if (!video.src) video.src = small ? video.dataset.srcSmall : video.dataset.src; }
    function start() {
      load();
      var p = video.play();
      if (p) p.catch(function () {});
    }
    video.addEventListener('play', function () { play.textContent = 'Pause'; play.setAttribute('aria-pressed', 'true'); });
    video.addEventListener('pause', function () { play.textContent = 'Play'; play.setAttribute('aria-pressed', 'false'); });
    play.addEventListener('click', function () {
      if (S7.motion) gsap.fromTo(play, { scale: 0.9 }, { scale: 1, duration: 0.35, ease: 'power3.out' });
      if (video.paused) { userPaused = false; start(); } else { userPaused = true; video.pause(); }
    });
    sound.addEventListener('click', function () {
      video.muted = !video.muted;
      sound.textContent = video.muted ? 'Sound off' : 'Sound on';
      sound.setAttribute('aria-pressed', String(!video.muted));
      if (!video.muted && video.paused) { userPaused = false; start(); }
    });
    new IntersectionObserver(function (en) {
      if (!en[en.length - 1].isIntersecting) video.pause();
      else if (auto && !userPaused) start();
    }, { threshold: 0.25 }).observe(video);
  }

  /* ───── studio + process ───── */
  function story() {
    var statement = $('[data-scrub]');
    var filmed = acts.studio, staged = acts.process;
    if (statement) {
      var words = S7.splitWords(statement);
      gsap.fromTo(words, { opacity: 0.14 }, {
        opacity: 1, ease: 'none', stagger: 0.5,
        scrollTrigger: { trigger: statement, start: 'top 82%', end: 'bottom 48%', scrub: true }
      });
    }
    gsap.fromTo('.studio-ghost', { rotate: -18, yPercent: -6, rotationY: -26, transformPerspective: 1400 }, { rotate: 24, yPercent: 22, rotationY: 26, transformPerspective: 1400, ease: 'none', scrollTrigger: { trigger: '.studio', start: 'top bottom', end: 'bottom top', scrub: true } });
    /* the mark is drawn as you arrive, carries a slow violet highlight, then quietens before the film */
    var ghost = $('.studio-ghost path');
    if (ghost) {
      ghost.setAttribute('pathLength', '1');
      var run = ghost.cloneNode(false);
      run.setAttribute('class', 'ghost-run');
      ghost.parentNode.appendChild(run);
      gsap.fromTo(ghost, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.studio', start: 'top 85%', end: 'top 5%', scrub: 0.8 } });
      gsap.fromTo('.studio-ghost', { opacity: 1 }, { opacity: 0.2, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.ident', start: 'top bottom', end: 'top 40%', scrub: true } });
    }
    if (!filmed) gsap.fromTo('.ident-frame', { clipPath: 'inset(12% 22% 12% 22% round 18px)' }, {
      clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
      scrollTrigger: { trigger: '.ident', start: 'top 92%', end: 'center 58%', scrub: true }
    });

    /* the screen switches on: one light pass, then its edge is traced and the caption follows */
    var screen = $('.ident-frame');
    if (screen && !filmed) {
      var band = S7.sheen(screen), edge = S7.trace(screen);
      gsap.timeline({ scrollTrigger: { trigger: '.ident', start: 'center 68%', once: true } })
        .fromTo(band, { x: 0, xPercent: -140, skewX: -14 }, { x: 0, xPercent: 320, skewX: -14, duration: 1.5, ease: 'power2.inOut' }, 0)
        .fromTo(edge, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3, ease: 'power2.inOut' }, 0.15)
        .to(edge, { opacity: 0.35, duration: 0.8 }, 1.45)
        .from('.ident figcaption > *', { opacity: 0, y: 12, duration: 0.6, stagger: 0.12, ease: 'power3.out' }, 0.5);
    }

    if (!filmed) gsap.fromTo('.ident-side > *', { opacity: 0, x: -36 }, { opacity: 1, x: 0, duration: 1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.ident', start: 'top 72%', once: true } });
    if (!filmed) gsap.fromTo('.ident-video', { scale: 1 }, { scale: 1.08, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '.ident', start: 'center 45%', end: 'bottom top', scrub: true } });

    /* process: one continuous line; the stage at the reading height is the current one */
    if (!staged) processScroll();
    credentials();
  }

  function processScroll() {
    var timeline = $('.timeline'), steps = $$('.step', timeline), head = $('.timeline-line b');
    var lineAt = { trigger: timeline, start: 'top 62%', end: 'bottom 62%', scrub: true };
    gsap.fromTo('.timeline-line i', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: lineAt });
    gsap.fromTo(head, { top: '0%' }, { top: '100%', ease: 'none', scrollTrigger: Object.assign({ onToggle: function (self) { head.style.opacity = self.isActive ? 1 : 0; } }, lineAt) });
    var current = function (step) {
      timeline.classList.toggle('is-live', !!step);
      steps.forEach(function (s) { s.classList.toggle('is-current', s === step); });
    };
    steps.forEach(function (step, i) {
      var side = window.innerWidth > 760 && i % 2 === 0 ? -1 : 1;
      var tl = gsap.timeline({ scrollTrigger: { trigger: step, start: 'top 76%', toggleActions: 'play none none reverse' } });
      tl.from($('.step-num span', step), { yPercent: 110, duration: 1, ease: 'expo.out' }, 0)
        .from($('h3', step), { opacity: 0, x: 52 * side, duration: 1, ease: 'power3.out' }, 0.1)
        .from($('p.muted', step), { opacity: 0, y: 30, duration: 0.9 }, 0.24)
        .from($$('.step-glyph > *', step), { strokeDasharray: 200, strokeDashoffset: 200, duration: 1.5, ease: 'power2.inOut' }, 0.2);
      ScrollTrigger.create({
        trigger: step, start: 'top 62%', end: 'bottom 62%',
        onEnter: function () { step.classList.add('is-on'); },
        onLeaveBack: function () { step.classList.remove('is-on'); if (i === 0) current(null); },
        onToggle: function (self) { if (self.isActive) current(step); }
      });
    });

  }

  /* credentials: each rule draws, then its statement follows */
  function credentials() {
    $$('.cred-list li').forEach(function (li) {
      var tl = gsap.timeline({ scrollTrigger: { trigger: li, start: 'top 84%', once: true } });
      tl.fromTo(li, { '--draw': 0 }, { '--draw': 1, duration: 1.2, ease: 'power2.inOut' })
        .from($('h3', li), { opacity: 0, x: 40, duration: 0.9 }, 0.35)
        .from($('.meta', li), { opacity: 0, x: -26, duration: 0.8, ease: 'expo.out' }, 0.2)
        .from($('p', li), { opacity: 0, y: 18, duration: 0.8 }, 0.55);
    });
  }

  /* ───── enquiry → WhatsApp ───── */
  function enquiry() {
    var form = $('#enquiry-form');
    if (!form) return;
    var status = $('.form-status', form), button = $('button[type="submit"]', form);
    var f = form.elements;
    var fields = { name: f['name'], email: f.email, phone: f.phone, reason: f.reason, budget: f.budget, deadline: f.deadline, flexible: f.flexible, site: f.site, message: f.message };
    var ASSESS = 'Free initial website assessment';
    var messageLabel = $('#f-message-label');
    function say(text, error) {
      status.textContent = text;
      status.classList.toggle('is-error', !!error);
      if (S7.motion) gsap.fromTo(status, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out', overwrite: true });
    }
    function mode() {
      var assess = fields.reason.value === ASSESS;
      messageLabel.textContent = assess ? 'What would you like improved? *' : 'Project description *';
      $('#f-site').previousElementSibling.textContent = assess ? 'Your current website *' : 'Current website, if you have one';
    }
    function assess() { fields.reason.value = ASSESS; mode(); }
    var today = new Date();
    fields.deadline.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    fields.reason.addEventListener('change', mode);
    fields.flexible.addEventListener('change', function () {
      fields.deadline.disabled = fields.flexible.checked;
      if (fields.flexible.checked) { fields.deadline.value = ''; fields.deadline.removeAttribute('aria-invalid'); }
    });
    $$('[data-assess]').forEach(function (a) { a.addEventListener('click', assess); });
    if (/[?&]enquiry=assessment/.test(location.search)) assess();
    form.addEventListener('input', function (e) { e.target.removeAttribute('aria-invalid'); });
    function reject(list, text) {
      list.forEach(function (n) { n.setAttribute('aria-invalid', 'true'); });
      list[0].focus();
      say(text, true);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (n) { return fields[n].value.trim(); };
      var isAssess = v('reason') === ASSESS;
      var bad = ['name', 'email', 'reason'].concat(isAssess ? ['site'] : [], ['message']).filter(function (n) { return !v(n); }).map(function (n) { return fields[n]; });
      if (bad.length) return reject(bad, 'Please fill in the highlighted fields.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) return reject([fields.email], 'Please enter a valid email address.');
      var phone = v('phone').replace(/[\s\-().]/g, '');
      if (phone && phone !== '+91' && !/^\+?\d{8,15}$/.test(phone)) return reject([fields.phone], 'Please enter a phone number of 8 to 15 digits, for example +91 98765 43210, or leave it empty.');
      var site = v('site');
      if (site && !/^(https?:\/\/)?[^\s\/.]+(\.[^\s\/.]+)+(\/\S*)?$/i.test(site)) return reject([fields.site], 'Please enter a website address such as example.com.');
      if (v('deadline') && v('deadline') < fields.deadline.min) return reject([fields.deadline], 'Please choose a date from today onwards.');

      var lines = [isAssess ? 'Hello, I would like a free initial website assessment.' : 'Hello, I would like to discuss a project.', ''];
      lines.push('Name: ' + v('name'), 'Email: ' + v('email'));
      if (phone && phone !== '+91') lines.push('Mobile: ' + phone);
      lines.push('Project type: ' + v('reason'));
      lines.push('Approximate budget: ' + (v('budget') || 'Not stated'));
      lines.push('Preferred deadline: ' + (fields.flexible.checked ? 'Flexible' : v('deadline') || 'Not stated'));
      lines.push('Current website: ' + (site || 'None given'));
      lines.push('', (isAssess ? 'What I would like improved:' : 'Project description:'), v('message'));
      var url = 'https://wa.me/919344304597?text=' + encodeURIComponent(lines.join('\n'));

      button.classList.add('is-loading');
      setTimeout(function () { button.classList.remove('is-loading'); }, 1500);
      var win = window.open(url, '_blank'); // inside the click, so it is not treated as a popup
      if (win) {
        win.opener = null;
        say('WhatsApp opened in a new tab. Press send there to deliver your enquiry. ', false);
      } else {
        say('Your browser blocked the new tab. ', true);
      }
      var link = document.createElement('a');
      link.href = url; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Open WhatsApp';
      status.appendChild(link);
    });
  }

  if (S7.heroAtmosphere) S7.heroAtmosphere();
  introduction();
  services();
  ident();
  enquiry();
  if (S7.motion) {
    marquee();
    workCinema();   // pinned first, so later triggers account for its spacing
    websites();
    S7.initScroll();
    story();
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    if (location.hash) setTimeout(function () { S7.scrollTo(location.hash, { immediate: true }); }, 350);
  }
})();
