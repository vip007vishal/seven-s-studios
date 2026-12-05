/* Homepage: introduction, hero, marquee, work cinema, services index, studio, process, enquiry. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var root = document.documentElement;
  var emblem = S7.emblemScene ? S7.emblemScene($('.hero-emblem')) : {};

  /* ───── introduction + hero entrance ───── */
  function heroEntrance(delay) {
    if (!S7.motion) return;
    var tl = gsap.timeline({ delay: delay || 0 });
    tl.from('.hero-title .mask > span', { yPercent: 108, duration: 1.15, ease: 'expo.out', stagger: 0.13 })
      .from('.hero-meta', { opacity: 0, x: -24, duration: 0.8 }, 0.25)
      .from('.hero-foot > *', { opacity: 0, y: 18, duration: 0.8, stagger: 0.1, clearProps: 'all' }, 0.55)
      .from('.hero-grid i', { scaleY: 0, transformOrigin: 'top', duration: 1.4, ease: 'power2.inOut', stagger: 0.12 }, 0);
    emblem.enter = 0;
    tl.to(emblem, { enter: 1, duration: 1.8, ease: 'expo.out' }, 0.1)
      .from('.hero-emblem > img', { scale: 0.6, rotate: -30, duration: 1.6, ease: 'expo.out' }, 0.1);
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
      var x = 50 - hole.p * 50, y = 50 - hole.p * 50;
      var a = x + '% ' + y + '%', b = (100 - x) + '% ' + y + '%', c = (100 - x) + '% ' + (100 - y) + '%', d = x + '% ' + (100 - y) + '%';
      intro.style.clipPath = 'polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ' + [a, b, c, d, a].join(', ') + ')';
    }

    var tl = gsap.timeline({ onComplete: finish });
    tl.fromTo('.intro-line', { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: 'power3.inOut' }, 0)
      .to('.intro-line', { opacity: 0, scaleY: 40, duration: 0.35, ease: 'power2.in' }, 0.5)
      .to('.i-draw', { strokeDashoffset: 0, duration: 1.15, ease: 'power2.inOut' }, 0.35)
      .to('.i-ring', { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', stagger: 0.18 }, 0.45)
      .fromTo('.intro-mark', { scale: 0.86, rotate: -8 }, { scale: 1, rotate: 0, duration: 2.1, ease: 'power2.out', transformOrigin: '50% 50%' }, 0.3)
      .to('.i-fill', { opacity: 1, duration: 0.6, ease: 'power1.inOut' }, 1.25)
      .to('.i-draw', { opacity: 0, duration: 0.5 }, 1.45)
      .set('.i-sweep', { opacity: 1 }, 1.45)
      .fromTo('.i-sweep', { attr: { x: -600 } }, { attr: { x: 1600 }, duration: 0.9, ease: 'power2.inOut' }, 1.45)
      .to('.intro-word span', { y: 0, duration: 0.8, ease: 'expo.out', stagger: 0.1 }, 1.4)
      .to('.intro-stage', { scale: 1.12, opacity: 0, duration: 0.55, ease: 'power2.in' }, 2.35)
      .to(skip, { opacity: 0, duration: 0.2 }, 2.35)
      .to(hole, { p: 1, duration: 0.85, ease: 'expo.inOut', onUpdate: aperture }, 2.5)
      .add(function () { heroEntrance(0); }, 2.65);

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

  /* ───── hero scroll ───── */
  function heroScroll() {
    var st = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
    ScrollTrigger.create(Object.assign({ onUpdate: function (self) { emblem.progress = self.progress; } }, st));
    gsap.to('.hero-title .l1', { xPercent: -9, ease: 'none', scrollTrigger: st });
    gsap.to('.hero-title .l2', { xPercent: 10, ease: 'none', scrollTrigger: st });
    gsap.to('.hero-title .l3', { xPercent: -4, ease: 'none', scrollTrigger: st });
    gsap.to('.hero-emblem', { yPercent: 18, ease: 'none', scrollTrigger: st });
    /* architectural aperture: the hero closes into a frame as you leave it */
    gsap.fromTo('.hero', { clipPath: 'inset(0% 0% 0% 0%)' }, {
      clipPath: 'inset(6% 5% 0% 5%)', ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true }
    });
  }

  /* ───── marquee ───── */
  function marquee() {
    var section = $('.marquee');
    if (!section || !S7.motion) return;
    var rows = $$('.mq-track', section).map(function (track, i) {
      return { el: track, dir: i % 2 ? 1 : -1, speed: i % 2 ? 26 : 48, x: 0 };
    });
    var boost = 0, visible = false;
    if (S7.lenis) S7.lenis.on('scroll', function (l) { boost = Math.min(Math.abs(l.velocity) * 5, 220); });
    function tick(time, delta) {
      var dt = Math.min(delta, 60) / 1000;
      boost *= 0.93;
      rows.forEach(function (r) {
        var half = r.el.firstElementChild.offsetWidth;
        if (!half) return;
        r.x += r.dir * (r.speed + boost) * dt;
        r.x = ((r.x % half) - half) % half; // always in (-half, 0], so the loop has no seam
        r.el.style.transform = 'translate3d(' + r.x + 'px,0,0)';
      });
    }
    new IntersectionObserver(function (en) {
      if (en[0].isIntersecting === visible) return;
      visible = en[0].isIntersecting;
      if (visible) gsap.ticker.add(tick); else gsap.ticker.remove(tick);
    }).observe(section);
  }

  /* ───── selected work: pinned horizontal cinema on desktop ───── */
  function workCinema() {
    var work = $('.work'), track = $('.work-track'), count = $('.work-count'), bar = $('.work-bar i');
    var projects = $$('article.panel', track);
    var mm = gsap.matchMedia();
    mm.add('(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)', function () {
      work.classList.add('is-horizontal');
      var distance = function () { return track.scrollWidth - window.innerWidth; };
      var move = gsap.to(track, {
        x: function () { return -distance(); }, ease: 'none',
        scrollTrigger: {
          trigger: '.work-pin', start: 'top top', end: function () { return '+=' + distance(); },
          pin: true, scrub: 0.7, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: function (self) {
            bar.style.transform = 'scaleX(' + self.progress + ')';
            var x = self.progress * distance() + window.innerWidth * 0.6, n = 1;
            projects.forEach(function (p, i) { if (p.offsetLeft < x) n = i + 1; });
            count.textContent = '0' + n + ' / 0' + projects.length;
          }
        }
      });

      projects.forEach(function (panel) {
        var at = function (start, end) { return { trigger: panel, containerAnimation: move, start: start, end: end, scrub: true }; };
        $$('.frame', panel).forEach(function (f, i) {
          var img = $('img', f);
          if (!panel.classList.contains('panel--posters')) {  // no parallax crop on poster artwork
            gsap.fromTo(img, { xPercent: -5, scale: 1.12 }, { xPercent: 5, scale: 1.12, ease: 'none', scrollTrigger: at('left right', 'right left') });
          }
          // frames open in different directions
          var from = ['inset(0% 0% 100% 0%)', 'inset(100% 0% 0% 0%)', 'inset(0% 100% 0% 0%)'][i % 3];
          if (!panel.classList.contains('panel--void')) {
            gsap.fromTo(f, { clipPath: from }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.out', scrollTrigger: at('left ' + (96 - i * 7) + '%', 'left ' + (48 - i * 7) + '%') });
          } else {
            gsap.fromTo(f, { clipPath: 'inset(16% 14% 16% 14%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: at('left 85%', 'left 5%') });
          }
        });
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
      };
    });
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', function () {
      $$('.panel .frame', track).forEach(function (f) {
        gsap.fromTo(f, { clipPath: 'inset(12% 8% 12% 8%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: f, start: 'top 88%', once: true } });
      });
    });
  }

  /* ───── services index ───── */
  function services() {
    var items = $$('.svc'), shots = $$('.svc-shot'), current = 0;
    function activate(i) {
      if (i === current) return;
      shots.forEach(function (s, k) {
        s.classList.toggle('is-prev', k === current);
        s.classList.toggle('is-active', k === i);
      });
      items.forEach(function (li, k) {
        li.classList.toggle('is-active', k === i);
        $('.svc-title', li).setAttribute('aria-expanded', String(k === i));
      });
      current = i;
      if (window.matchMedia('(max-width: 900px)').matches) setTimeout(S7.refresh, 650);
    }
    var hoverTimer;
    items.forEach(function (li, i) {
      var btn = $('.svc-title', li);
      btn.addEventListener('click', function () { activate(i); });
      btn.addEventListener('focus', function () { if (btn.matches(':focus-visible')) activate(i); });
      if (S7.finePointer) {
        btn.addEventListener('pointerenter', function () { hoverTimer = setTimeout(function () { activate(i); }, 110); });
        btn.addEventListener('pointerleave', function () { clearTimeout(hoverTimer); });
      }
    });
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
      if (video.paused) { userPaused = false; start(); } else { userPaused = true; video.pause(); }
    });
    sound.addEventListener('click', function () {
      video.muted = !video.muted;
      sound.textContent = video.muted ? 'Sound off' : 'Sound on';
      sound.setAttribute('aria-pressed', String(!video.muted));
      if (!video.muted && video.paused) { userPaused = false; start(); }
    });
    new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) video.pause();
      else if (auto && !userPaused) start();
    }, { threshold: 0.25 }).observe(video);
  }

  /* ───── studio + process ───── */
  function story() {
    var statement = $('[data-scrub]');
    if (statement) {
      var words = S7.splitWords(statement);
      gsap.fromTo(words, { opacity: 0.14 }, {
        opacity: 1, ease: 'none', stagger: 0.5,
        scrollTrigger: { trigger: statement, start: 'top 82%', end: 'bottom 48%', scrub: true }
      });
    }
    gsap.fromTo('.studio-ghost', { rotate: -18, yPercent: -6 }, { rotate: 24, yPercent: 22, ease: 'none', scrollTrigger: { trigger: '.studio', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.ident-frame', { clipPath: 'inset(12% 22% 12% 22% round 18px)' }, {
      clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
      scrollTrigger: { trigger: '.ident', start: 'top 92%', end: 'center 58%', scrub: true }
    });

    gsap.fromTo('.timeline-line i', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 62%', end: 'bottom 62%', scrub: true } });
    $$('.step').forEach(function (step, i) {
      var side = window.innerWidth > 760 && i % 2 === 0 ? -1 : 1;
      var tl = gsap.timeline({ scrollTrigger: { trigger: step, start: 'top 72%', toggleActions: 'play none none reverse', onToggle: function () {} } });
      tl.from($$('p, h3', step), { opacity: 0, x: 44 * side, duration: 0.9, stagger: 0.08 })
        .from($$('.step-glyph > *', step), { strokeDasharray: 200, strokeDashoffset: 200, duration: 1.4, ease: 'power2.inOut' }, 0.15);
      ScrollTrigger.create({
        trigger: step, start: 'top 62%',
        onEnter: function () { step.classList.add('is-on'); },
        onLeaveBack: function () { step.classList.remove('is-on'); }
      });
    });
  }

  /* ───── enquiry → WhatsApp ───── */
  function enquiry() {
    var form = $('#enquiry-form');
    if (!form) return;
    var status = $('.form-status', form), button = $('button[type="submit"]', form);
    var fields = { name: form.elements['name'], phone: form.elements.phone, reason: form.elements.reason, message: form.elements.message };
    function say(text, error) { status.textContent = text; status.classList.toggle('is-error', !!error); }
    form.addEventListener('input', function (e) { e.target.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = fields.name.value.trim(), reason = fields.reason.value;
      var phone = fields.phone.value.replace(/[\s\-().]/g, '');
      var bad = [!name && fields.name, !phone && fields.phone, !reason && fields.reason].filter(Boolean);
      if (bad.length) {
        bad.forEach(function (f) { f.setAttribute('aria-invalid', 'true'); });
        bad[0].focus();
        say('Please fill in your name, number and what you need.', true);
        return;
      }
      if (!/^\+?\d{8,15}$/.test(phone)) {
        fields.phone.setAttribute('aria-invalid', 'true');
        fields.phone.focus();
        say('Please enter a phone number of 8 to 15 digits, for example +91 98765 43210.', true);
        return;
      }
      var text = 'Hello, my name is ' + name + '.\nMobile number: ' + phone + '.\nI’m contacting you about: ' + reason + '.';
      var message = fields.message.value.trim();
      if (message) text += '\n\nAdditional details:\n' + message;
      var url = 'https://wa.me/919344304597?text=' + encodeURIComponent(text);

      button.classList.add('is-loading');
      setTimeout(function () { button.classList.remove('is-loading'); }, 1500);
      var win = window.open(url, '_blank'); // inside the click, so it is not treated as a popup
      if (win) {
        win.opener = null;
        say('WhatsApp opened in a new tab. Press send there to reach us. ', false);
      } else {
        say('Your browser blocked the new tab. ', true);
      }
      var link = document.createElement('a');
      link.href = url; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Open WhatsApp';
      status.appendChild(link);
    });
  }

  introduction();
  services();
  ident();
  enquiry();
  if (S7.motion) {
    marquee();
    workCinema();   // pinned first, so later triggers account for its spacing
    heroScroll();
    S7.initScroll();
    story();
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    if (location.hash) setTimeout(function () { S7.scrollTo(location.hash, { immediate: true }); }, 350);
  }
})();
