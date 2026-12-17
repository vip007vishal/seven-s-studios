/*
 * Type in motion.
 *
 *   S7.decode(element, { duration, order, delay })   glyph decode: order 'left' (default) or 'centre'
 *   S7.fill(element, scrollTrigger)                  outline that fills with solid colour as it is read
 *   data-decode                                      decode once when the element arrives
 *   data-fill                                        fill linked to scroll
 *
 * The real text is what stays in the document. While a decode runs, screen readers get an
 * untouched copy and the moving glyphs are aria-hidden; afterwards the original markup is put back.
 * Nothing here runs without motion, so reduced-motion and no-GSAP visitors see finished type.
 */
(function () {
  'use strict';
  var S7 = window.S7, $$ = S7.$$;
  var GLYPHS = '01/<>#+=_*%$';

  S7.decode = function (el, opts) {
    if (!el || !S7.motion || el.dataset.decoding) return;
    opts = opts || {};
    var original = el.innerHTML, label = el.textContent;
    if (!label.trim()) return;
    el.dataset.decoding = '1';

    // custom tag names, so rules written for the page's own spans never reach the stand-ins
    var visual = document.createElement('s7-v'), chars = [];
    visual.setAttribute('aria-hidden', 'true');
    visual.innerHTML = original;
    /* every character keeps its own box, so nothing moves while the glyphs change */
    (function split(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) return split(n);
        if (n.nodeType !== 3) return;
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (word) {
          if (!word) return;
          if (/^\s+$/.test(word)) { frag.appendChild(document.createTextNode(word)); return; }
          var w = document.createElement('s7-w');
          w.className = 'gw';
          Array.from(word).forEach(function (ch) {
            var c = document.createElement('s7-c');
            c.className = 'gc is-coded';
            c.textContent = ch;
            w.appendChild(c);
            chars.push(c);
          });
          frag.appendChild(w);
        });
        node.replaceChild(frag, n);
      });
    })(visual);
    var sr = document.createElement('s7-sr');
    sr.className = 'sr-only';
    sr.textContent = label;
    el.textContent = '';
    el.appendChild(sr);
    el.appendChild(visual);

    var total = (opts.duration || 0.8) * 1000, n = chars.length, mid = (n - 1) / 2;
    var when = chars.map(function (_, i) {
      var rank = opts.order === 'centre' ? Math.abs(i - mid) / (mid || 1) : i / Math.max(1, n - 1);
      return total * (0.25 + 0.75 * rank);
    });
    var start = 0, delay = (opts.delay || 0) * 1000, last = -1;
    var frame = function (now) {
      if (!start) start = now + delay;
      var t = now - start, step = Math.floor(Math.max(0, t) / 55), left = 0;
      if (step !== last) {
        last = step;
        chars.forEach(function (c, i) {
          if (t >= when[i]) { c.classList.remove('is-coded'); return; }
          left++;
          c.setAttribute('data-g', GLYPHS.charAt((i * 7 + step * 3) % GLYPHS.length)); // deterministic
        });
        if (!left) { el.innerHTML = original; delete el.dataset.decoding; return; }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    chars.forEach(function (c, i) { c.setAttribute('data-g', GLYPHS.charAt((i * 7) % GLYPHS.length)); });
  };

  S7.fill = function (el, trigger) {
    if (!el || !S7.motion) return;
    el.style.setProperty('--ink', getComputedStyle(el).color);
    el.classList.add('type-fill');
    gsap.fromTo(el, { '--fill': 0 }, {
      '--fill': 1, ease: 'none',
      scrollTrigger: trigger || { trigger: el, start: 'top 88%', end: 'top 42%', scrub: 0.4 }
    });
  };

  if (!S7.motion || !('IntersectionObserver' in window)) return;

  /* identifiers and indices decode once, as they arrive */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      S7.decode(en.target, { duration: 0.7 });
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  $$('[data-decode], .section-head > span:first-child, .wx-num > .accent, .ch-num > span, .wx-kicker > span:first-child, .cta-frame > .meta')
    .forEach(function (el) { io.observe(el); });

  $$('[data-fill]').forEach(function (el) { S7.fill(el); });

  /* a service name decodes when it becomes the active one */
  $$('.svc-title').forEach(function (b) {
    b.addEventListener('click', function () { S7.decode(b.querySelector('.svc-name'), { duration: 0.5, order: 'centre' }); });
  });
})();
