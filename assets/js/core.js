/* Core: environment flags, one Lenis instance, scrolling, scroll lock, small helpers. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var locks = 0;

  var S7 = window.S7 = {
    reduced: reduced,
    finePointer: finePointer,
    motion: hasGsap && !reduced,
    lenis: null,
    $: function (s, c) { return (c || document).querySelector(s); },
    $$: function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  };

  if (hasGsap) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({ ease: 'power3.out', duration: 0.9 });
    ScrollTrigger.config({ ignoreMobileResize: true });
  }

  if (S7.motion && window.Lenis) {
    S7.lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95 });
    S7.lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { S7.lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
  }

  /* calls back once for every new picture a video presents, so a scene showing footage is redrawn at the
     footage's rate rather than the display's. False where the browser cannot say. */
  S7.videoFrames = function (video, cb) {
    if (!video.requestVideoFrameCallback) return false;
    (function next() { video.requestVideoFrameCallback(function () { next(); cb(); }); })();
    return true;
  };

  /* modest hardware: keep every scene, drop the decorative blur */
  if ((navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4) document.documentElement.classList.add('is-lite');

  S7.lockScroll = function () {
    if (++locks > 1) return;
    document.documentElement.classList.add('is-locked');
    if (S7.lenis) S7.lenis.stop();
  };
  S7.unlockScroll = function () {
    if (locks === 0 || --locks > 0) return;
    document.documentElement.classList.remove('is-locked');
    if (S7.lenis) S7.lenis.start();
  };

  S7.scrollTo = function (target, opts) {
    if (typeof target === 'number') { // a position inside a pinned sequence rather than an element
      if (S7.lenis) S7.lenis.resize();
      if (S7.lenis) S7.lenis.scrollTo(target, { immediate: reduced, duration: 1.3, force: true });
      else window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
      return;
    }
    var el = typeof target === 'string' ? document.getElementById(target.replace(/^#/, '')) : target;
    if (!el) return;
    var offset = (opts && opts.offset !== undefined) ? opts.offset : -(parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
    var immediate = reduced || (opts && opts.immediate);
    if (S7.lenis) {
      S7.lenis.resize(); // or a page that has just grown is clamped to its old height
      S7.lenis.scrollTo(el, { offset: offset, immediate: immediate, duration: 1.3, force: true });
    } else {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: immediate ? 'auto' : 'smooth' });
    }
    if (opts && opts.focus) {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    }
  };

  /* In-page anchors */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    var id = a.getAttribute('href').slice(1);
    var el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    history.pushState(null, '', '#' + id);
    S7.scrollTo(el, { focus: true });
  });

  /* Keep focus inside an open dialog / menu */
  S7.trapFocus = function (e, container) {
    if (e.key !== 'Tab') return;
    var items = S7.$$('a[href], button:not([disabled]), input, select, textarea, [tabindex="0"]', container)
      .filter(function (n) { return n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  };

  /* Measurements change once fonts and images arrive */
  if (hasGsap) {
    var t;
    S7.refresh = function () {
      clearTimeout(t);
      t = setTimeout(function () { ScrollTrigger.refresh(); }, 200);
    };
    window.addEventListener('load', S7.refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(S7.refresh);
    document.addEventListener('load', function (e) {
      if (e.target.tagName === 'IMG' && !e.target.hasAttribute('width')) S7.refresh();
    }, true);
  } else {
    S7.refresh = function () {};
  }
})();
