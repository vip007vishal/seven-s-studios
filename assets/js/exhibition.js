/* The Digital Experience Archive: screen switching, project sheets, assembly and scroll motion.
   The markup is complete without this file (details open in place, anchors scroll). */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var exhibit = $('.wx-exhibit');
  if (!exhibit) return;
  var projects = $$('.wx-project', exhibit);

  /* ───── screens: the labelled buttons choose which capture the browser shows ───── */
  projects.forEach(function (p) {
    var shots = $$('.wx-browser .wx-screen img', p), buttons = $$('.wx-views button', p);
    buttons.forEach(function (b, i) {
      b.addEventListener('click', function () {
        shots.forEach(function (s, k) { s.classList.toggle('is-on', k === i); });
        buttons.forEach(function (x, k) { x.setAttribute('aria-pressed', String(k === i)); });
      });
    });
  });
  document.documentElement.classList.add('wx-js');

  /* ───── project sheet ───── */
  var dialog = $('.wx-dialog'), body = $('.wx-dialog-body'), home = null, opener = null;
  if (dialog && dialog.showModal) {
    var open = function (project, from) {
      var sheet = $('.wx-sheet', project);
      if (!sheet || dialog.open) return;
      home = sheet.parentNode;
      opener = from;
      body.appendChild(sheet);
      dialog.setAttribute('aria-label', project.dataset.name + ' project details');
      S7.lockScroll();
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    dialog.addEventListener('close', function () {
      if (home && body.firstChild) home.appendChild(body.firstChild);
      home = null;
      S7.unlockScroll();
      if (opener) opener.focus({ preventScroll: true });
    });
    $('.wx-close', dialog).addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    projects.forEach(function (p) {
      var summary = $('.wx-more > summary', p);
      summary.setAttribute('aria-haspopup', 'dialog');
      summary.addEventListener('click', function (e) { e.preventDefault(); open(p, summary); });
    });
  }

  /* ───── progress rail ───── */
  var rail = $('.wx-rail'), links = $$('a', rail), bar = $('i', rail), list = $('ol', rail), current = -1, queued = false;
  function track() {
    queued = false;
    var box = exhibit.getBoundingClientRect(), mid = window.innerHeight * 0.5, now = 0;
    projects.forEach(function (p, i) { if (p.getBoundingClientRect().top < mid) now = i; });
    var done = Math.min(1, Math.max(0, (mid - box.top) / (box.height - mid)));
    bar.style.transform = 'scaleX(' + done.toFixed(3) + ')';
    if (now === current) return;
    current = now;
    links.forEach(function (a, i) {
      if (i === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    var a = links[now];
    list.scrollTo({ left: a.parentNode.offsetLeft - (list.clientWidth - a.offsetWidth) / 2, behavior: S7.reduced ? 'auto' : 'smooth' });
  }
  window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(track); } }, { passive: true });
  track();

  if (!S7.motion) return;

  /* ───── the entrance: windows come out of the dark and assemble, centre first ───── */
  var surfaces = $$('.wx-surface');
  var late = document.documentElement.classList.contains('is-arriving') ? 0.45 : 0.1;
  gsap.from('#wx-title .mask > span', { yPercent: 108, duration: 1.2, ease: 'expo.out', stagger: 0.12, delay: late });
  gsap.from(surfaces, {
    opacity: 0, z: -900, rotationX: 24, y: function (i) { return 60 + i * 30; },
    duration: 1.7, ease: 'expo.out', stagger: 0.12, delay: late + 0.2, clearProps: 'opacity'
  });
  gsap.from('.wx-intro > *, .wx-kicker', { opacity: 0, y: 18, duration: 0.9, delay: late + 0.5, stagger: 0.1, clearProps: 'all' });

  /* leaving the hero: the centre window comes forward, the others part around it */
  var leave = { trigger: '.wx-wall', start: 'top 25%', end: 'bottom top', scrub: true };
  [[0, -4], [-14, -10], [14, -10], [-9, 8], [9, 8]].forEach(function (d, i) {
    if (surfaces[i]) gsap.to(surfaces[i], { xPercent: d[0], yPercent: d[1], ease: 'none', scrollTrigger: leave });
  });

  /* pointer parallax on the wall (mouse only) */
  var wall = $('.wx-wall');
  if (S7.finePointer && wall) {
    var rx = gsap.quickTo(wall, '--mx', { duration: 0.9, ease: 'power3.out' });
    var ry = gsap.quickTo(wall, '--my', { duration: 0.9, ease: 'power3.out' });
    wall.addEventListener('pointermove', function (e) {
      var r = wall.getBoundingClientRect();
      rx((e.clientX - r.left) / r.width - 0.5);
      ry((e.clientY - r.top) / r.height - 0.5);
    });
    wall.addEventListener('pointerleave', function () { rx(0); ry(0); });
  }

  /* ───── each project: the surface turns to face you, then the phone rises ───── */
  var TILT = { wide: { rotationX: 22, scale: 0.86 }, split: { rotationY: -18, scale: 0.9 }, offset: { rotationY: 18, rotationX: 6, scale: 0.9 } };
  var mm = gsap.matchMedia();
  mm.add({ wide: '(min-width: 900px)', narrow: '(max-width: 899px)' }, function (ctx) {
    projects.forEach(function (p) {
      var layout = p.classList.contains('wx--wide') ? 'wide' : p.classList.contains('wx--split') ? 'split' : 'offset';
      var stage = $('.wx-stage', p);
      var from = ctx.conditions.wide ? Object.assign({ transformPerspective: 1600 }, TILT[layout]) : { scale: 0.93, y: 30 };
      gsap.fromTo($('.wx-browser', p), from, {
        rotationX: 0, rotationY: 0, scale: 1, y: 0, ease: 'none',
        scrollTrigger: { trigger: stage, start: 'top 96%', end: 'top 28%', scrub: 0.5 }
      });
      var phone = $('.wx-phone', p);
      if (phone) gsap.fromTo(phone, { yPercent: 28, opacity: 0 }, { yPercent: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: stage, start: 'top 72%', end: 'top 18%', scrub: 0.5 } });
      var at = { trigger: p, start: 'top 72%', once: true };
      gsap.from($('.wx-name', p), { clipPath: 'inset(0% 100% 0% 0%)', x: -30, duration: 1.2, ease: 'expo.out', clearProps: 'clipPath,transform', scrollTrigger: at });
      gsap.from($$('.wx-num, .wx-tag', p), { opacity: 0, y: 20, duration: 0.9, stagger: 0.1, delay: 0.15, clearProps: 'all', scrollTrigger: at });
      gsap.from($$('.wx-info > *', p), { opacity: 0, y: 28, duration: 0.9, stagger: 0.1, clearProps: 'all', scrollTrigger: { trigger: $('.wx-info', p), start: 'top 90%', once: true } });
    });
  });
})();
