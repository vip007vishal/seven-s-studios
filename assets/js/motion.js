/*
 * Motion system. Declarative hooks used by all pages:
 *   data-words              word-by-word masked reveal
 *   data-lines              reveals .mask > span lines
 *   data-reveal="aperture | diagonal | wipe | compress | rise"
 *   data-parallax="12"      vertical drift (percent) of the element inside its frame
 *   data-assemble           children assemble as an editorial grid
 *   data-seam                      section slides over the previous one with a violet leading edge
 *   data-magnetic           restrained magnetic pull
 *   data-cursor="View"      contextual cursor label
 * Content is fully visible without JavaScript; hidden start states are only set here.
 */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;

  S7.ease = { out: 'expo.out', io: 'power2.inOut', soft: 'power3.out' };

  /* Split a heading into masked words, keeping <em> etc. and an accessible label. */
  S7.splitWords = function (el) {
    if (el.dataset.split) return $$('.w > span', el);
    el.dataset.split = '1';
    var label = el.textContent.replace(/\s+/g, ' ').trim();
    var visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    (function walk(source, target) {
      Array.prototype.slice.call(source.childNodes).forEach(function (node) {
        if (node.nodeType === 3) {
          node.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { target.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'), i = document.createElement('span');
            w.className = 'w'; i.textContent = part; w.appendChild(i); target.appendChild(w);
          });
        } else if (node.nodeName === 'BR') {
          target.appendChild(document.createElement('br'));
        } else {
          var copy = node.cloneNode(false);
          target.appendChild(copy);
          walk(node, copy);
        }
      });
    })(el, visual);
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    el.textContent = '';
    el.appendChild(sr);
    el.appendChild(visual);
    return $$('.w > span', el);
  };

  /* ───── shared decorations: all are aria-hidden and only exist when motion is allowed ───── */
  var SVG = 'http://www.w3.org/2000/svg';

  /* a band of light that can be driven across a framed image */
  S7.sheen = function (host) {
    var i = document.createElement('i');
    i.className = 'sheen';
    i.setAttribute('aria-hidden', 'true');
    host.appendChild(i);
    return i;
  };

  /* an outline that can be drawn around an element */
  S7.trace = function (host) {
    var svg = document.createElementNS(SVG, 'svg'), rect = document.createElementNS(SVG, 'rect');
    svg.setAttribute('class', 'trace');
    svg.setAttribute('aria-hidden', 'true');
    ['x', 'y'].forEach(function (a) { rect.setAttribute(a, '0'); });
    rect.setAttribute('width', '100%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('pathLength', '1');
    svg.appendChild(rect);
    host.appendChild(svg);
    return rect;
  };

  /* pictures lean a few pixels towards the pointer, inside their own frame */
  S7.drift = function (frame, target, amount) {
    if (!S7.finePointer || !S7.motion || !target) return;
    target.classList.add('drift');
    frame.addEventListener('pointermove', function (e) {
      var r = frame.getBoundingClientRect(), a = amount || 8;
      target.style.translate = ((e.clientX - r.left) / r.width - 0.5) * -a + 'px ' + ((e.clientY - r.top) / r.height - 0.5) * -a + 'px';
    });
    frame.addEventListener('pointerleave', function () { target.style.translate = '0px 0px'; });
  };

  /* CSS loops sleep while their element is off screen */
  S7.sleepOffscreen = function (els) {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.target.classList.toggle('is-idle', !en.isIntersecting); });
    });
    els.forEach(function (el) { io.observe(el); });
  };

  /* ───── cursor ───── */
  function cursor() {
    if (!S7.finePointer || !S7.motion) return;
    var c = document.createElement('div');
    c.className = 'cursor';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<i></i>';
    var point = document.createElement('div');
    point.className = 'cursor-dot';
    point.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    document.body.appendChild(point);
    var dot = c.firstChild;
    var px = gsap.quickTo(point, 'x', { duration: 0.07 });
    var py = gsap.quickTo(point, 'y', { duration: 0.07 });
    var x = gsap.quickTo(c, 'x', { duration: 0.42, ease: 'power3.out' });
    var y = gsap.quickTo(c, 'y', { duration: 0.42, ease: 'power3.out' });
    window.addEventListener('pointerdown', function () { c.classList.add('is-down'); });
    window.addEventListener('pointerup', function () { c.classList.remove('is-down'); });
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      x(e.clientX); y(e.clientY); px(e.clientX); py(e.clientY);
      c.classList.add('is-on');
      point.classList.add('is-on');
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { c.classList.remove('is-on'); point.classList.remove('is-on'); });
    document.addEventListener('pointerover', function (e) {
      var labelled = e.target.closest('[data-cursor]');
      var link = e.target.closest('a, button, summary, select, input, textarea, label');
      c.classList.toggle('is-label', !!labelled);
      c.classList.toggle('is-link', !labelled && !!link);
      var typing = !!e.target.closest('input, textarea, select');
      c.classList.toggle('is-hidden', typing);
      point.classList.toggle('is-hidden', typing || !!labelled);
      dot.textContent = labelled ? labelled.getAttribute('data-cursor') : '';
    });
  }

  /* ───── magnetic ───── */
  function magnetic() {
    if (!S7.finePointer || !S7.motion) return;
    $$('[data-magnetic]').forEach(function (el) {
      var x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
      var y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
      el.addEventListener('pointerenter', function () { x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' }); y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' }); });
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.11);
        y((e.clientY - r.top - r.height / 2) * 0.16);
      });
      el.addEventListener('pointerleave', function () { gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'back.out(1.6)', overwrite: 'auto' }); });
    });
  }

  /* ───── page transition curtain ───── */
  function transitions() {
    var curtain = $('.curtain');
    var root = document.documentElement;
    if (curtain) curtain.addEventListener('animationend', function () { root.classList.remove('is-arriving'); });
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      root.classList.remove('is-arriving');
      if (curtain) curtain.classList.remove('is-leaving');
    });
    if (!curtain || S7.reduced) return;
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target || a.hasAttribute('download')) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !/(\.html|\/)$/.test(url.pathname)) return;
      var here = location.pathname.replace(/index\.html$/, ''), there = url.pathname.replace(/index\.html$/, '');
      if (here === there && url.search === location.search) {
        var el = url.hash && document.getElementById(url.hash.slice(1));
        e.preventDefault();
        if (el) { history.pushState(null, '', url.hash); S7.scrollTo(el, { focus: true }); }
        else S7.scrollTo(document.body, { offset: 0 });
        return;
      }
      e.preventDefault();
      var at = e.clientX || e.clientY ? [e.clientX, e.clientY] : [window.innerWidth / 2, window.innerHeight / 2];
      if (S7.blades) S7.blades.close(); // the seven-blade iris; the flat curtain is its fallback
      else {
        curtain.style.setProperty('--x', at[0] + 'px');
        curtain.style.setProperty('--y', at[1] + 'px');
        curtain.classList.add('is-ready');
        curtain.getBoundingClientRect();
        curtain.classList.add('is-leaving');
      }
      try { sessionStorage.setItem('s7-transit', '1'); } catch (err) { /* private mode */ }
      setTimeout(function () { location.href = url.href; }, 470);
    });
  }

  /* ───── scroll choreography ───── */
  var REVEALS = {
    aperture: [{ clipPath: 'inset(18% 22% 18% 22%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.35, ease: 'expo.out' }],
    diagonal: [{ clipPath: 'polygon(0% 0%, 0% 0%, -30% 100%, 0% 100%)' }, { clipPath: 'polygon(0% 0%, 130% 0%, 100% 100%, 0% 100%)', duration: 1.3, ease: 'power3.inOut' }],
    wipe:     [{ clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.15, ease: 'expo.out' }],
    compress: [{ scaleY: 0.72, scaleX: 1.06, opacity: 0, transformOrigin: '50% 100%' }, { scaleY: 1, scaleX: 1, opacity: 1, duration: 1.2, ease: 'expo.out' }],
    rise:     [{ y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: 'power3.out' }]
  };

  S7.reveal = function (el) {
    var spec = REVEALS[el.getAttribute('data-reveal')] || REVEALS.rise;
    var from = Object.assign({}, spec[0]);
    var to = Object.assign({}, spec[1], {
      scrollTrigger: { trigger: el, start: 'top 86%', once: true },
      onComplete: function () { gsap.set(el, { clearProps: 'clipPath,transform,opacity' }); }
    });
    gsap.fromTo(el, from, to);
    var img = el.querySelector(':scope > img');
    if (img && /aperture|wipe|diagonal/.test(el.getAttribute('data-reveal')) && !img.hasAttribute('data-parallax')) {
      gsap.from(img, { scale: 1.22, duration: 1.7, ease: 'expo.out', clearProps: 'transform', scrollTrigger: { trigger: el, start: 'top 86%', once: true } });
    }
  };

  S7.initScroll = function () {
    if (!S7.motion) return;

    $$('[data-words]').forEach(function (el) {
      var words = S7.splitWords(el);
      gsap.from(words, {
        yPercent: 118, rotate: 2.5, duration: 1.05, ease: 'expo.out', stagger: 0.055,
        scrollTrigger: { trigger: el, start: 'top 84%', once: true }
      });
    });

    $$('[data-lines]').forEach(function (el) {
      gsap.from($$('.mask > span', el), {
        yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.11,
        scrollTrigger: { trigger: el, start: 'top 84%', once: true }
      });
    });

    $$('[data-reveal]').forEach(S7.reveal);

    $$('[data-parallax]').forEach(function (el) {
      var amount = parseFloat(el.getAttribute('data-parallax')) || 8;
      gsap.fromTo(el, { yPercent: -amount, scale: 1 + amount / 45 }, {
        yPercent: amount, scale: 1 + amount / 45, ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });

    $$('[data-assemble]').forEach(function (grid) {
      var items = Array.prototype.slice.call(grid.children);
      gsap.from(items, {
        x: function (i) { return [-48, 0, 48][i % 3]; },
        y: function (i) { return [24, 64, 24][i % 3]; },
        opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, clearProps: 'transform,opacity',
        scrollTrigger: { trigger: grid, start: 'top 82%', once: true }
      });
    });

    /* seams: the violet leading edge draws as each sheet slides up */
    $$('[data-seam]').forEach(function (el) {
      gsap.fromTo(el, { '--seam': 0 }, { '--seam': 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 22%', scrub: true } });
    });

    /* monumental footer wordmark */
    var mark = $('.foot-mark');
    if (mark) {
      gsap.fromTo($('.ink', mark), { yPercent: 60, clipPath: 'inset(0% 0% 100% 0%)' }, {
        yPercent: 0, clipPath: 'inset(0% 0% 0% 0%)', ease: 'none',
        scrollTrigger: { trigger: mark, start: 'top bottom', end: 'bottom bottom', scrub: 0.6 }
      });
      gsap.fromTo($('.ink', mark), { '--sweep': '100%' }, { '--sweep': '0%', duration: 2.2, ease: 'power2.inOut', scrollTrigger: { trigger: mark, start: 'top 85%', toggleActions: 'play none none reset' } });
      gsap.from($('.script', mark), { xPercent: -40, opacity: 0, ease: 'none', scrollTrigger: { trigger: mark, start: 'top 90%', end: 'bottom bottom', scrub: 0.8 } });
    }

    /* CTA frame draws itself */
    $$('.cta-frame').forEach(function (frame) {
      var tl = gsap.timeline({ scrollTrigger: { trigger: frame, start: 'top 80%', once: true } });
      tl.from($('rect', frame), { strokeDasharray: '1 1', strokeDashoffset: 1, duration: 1.6, ease: 'power2.inOut' })
        .from($$('i', frame), { scale: 0, rotate: 90, duration: 0.7, stagger: 0.08, ease: 'expo.out' }, 0.5);
      gsap.fromTo(frame.parentElement, { '--glow': 0 }, { '--glow': 1, ease: 'none', scrollTrigger: { trigger: frame, start: 'top 90%', end: 'center 50%', scrub: true } });
    });
  };

  cursor();
  magnetic();
  transitions();
  S7.sleepOffscreen($$('.marquee, .hero, .studio, .pf-hero, .site-foot'));
})();
