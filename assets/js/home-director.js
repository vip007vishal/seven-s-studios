/* The homepage director: the acts after the opening that are staged with layout and type.
   It loads before home.js so that it can say which sections it takes over (S7.acts), and builds once every
   script has run. The 3D acts have their own modules: home-corridor.js and home-machine.js; the opening
   belongs to three-scenes.js. Nothing here runs without motion, so the plain page is the fallback. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  if (!document.body.classList.contains('page-home')) return;
  S7.acts = { studio: S7.motion, process: S7.motion };
  if (!S7.motion) return;

  var make = function (tag, cls, html) {
    var el = document.createElement(tag);
    el.className = cls;
    if (html) el.innerHTML = html;
    return el;
  };
  var hide = function (el) { el.setAttribute('aria-hidden', 'true'); return el; };
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var span = function (p, a, b) { var t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
  var link = navigator.connection || {};

  /* ── Act 03: the exhibition hall. The pinned walk stays home.js's; this builds the room around it. ── */
  function hall() {
    var work = $('.work'), pin = $('.work-pin'), track = $('.work-track');
    if (!work || !pin || !track) return;
    var wide = window.matchMedia('(min-width: 1024px) and (min-height: 560px)');
    var panels = $$('article.panel', track);
    var floor = hide(make('div', 'hall', '<i class="hall-floor"><b></b></i><i class="hall-ceil"><b></b></i>'));
    pin.insertBefore(floor, pin.firstChild);
    var grids = $$('b', floor);
    var rooms = panels.map(function (p) {
      var spot = hide(make('i', 'spot', '<b></b>')), column = hide(make('i', 'column')); // a pillar in the foreground, passing faster than the wall
      p.appendChild(spot);
      p.appendChild(column);
      return { panel: p, spot: spot, beam: spot.firstChild, column: column, left: 0, width: 0 };
    });
    var shown = false, stale = true, width = 0, origin = 0;
    /* positions are measured when the layout changes; during the walk it is arithmetic on the track's offset,
       and every value goes straight to the one element that shows it */
    function measure(x) {
      stale = false;
      width = window.innerWidth;
      origin = track.getBoundingClientRect().left - x;
      rooms.forEach(function (r) { r.left = r.panel.offsetLeft; r.width = r.panel.offsetWidth; });
    }
    function light() {
      if (!shown) return;
      var x = +gsap.getProperty(track, 'x');
      if (stale) measure(x);
      var walk = 'translate3d(' + ((origin + x) % 240).toFixed(1) + 'px,0,0)';
      grids.forEach(function (g) { g.style.transform = walk; });
      rooms.forEach(function (r) {
        var left = origin + x + r.left;
        if (left > width * 1.5 || left + r.width < -width * 0.5) return; // out of sight: leave it as it was
        var off = (left + r.width / 2 - width / 2) / width, on = clamp(1.15 - Math.abs(off) * 1.25);
        r.spot.style.opacity = (1 - on * 0.75).toFixed(3);
        r.beam.style.opacity = on.toFixed(3);
        r.beam.style.transform = 'translate3d(' + (clamp((off + 1) / 2) * 250).toFixed(1) + '%,0,0)';
        r.column.style.transform = 'translate3d(' + ((left / width) * 22).toFixed(1) + 'vw,0,0)';
      });
    }
    S7.walk = light; // home.js calls this as the walk moves, so there is no second loop
    var again = function () { stale = true; light(); };
    window.addEventListener('resize', again);
    if (window.ScrollTrigger) ScrollTrigger.addEventListener('refresh', again);
    function set() {
      work.classList.toggle('is-hall', wide.matches && work.classList.contains('is-horizontal'));
      stale = true;
    }
    set();
    wide.addEventListener('change', function () { setTimeout(set, 60); });
    new IntersectionObserver(function (en) {
      shown = en[en.length - 1].isIntersecting && work.classList.contains('is-hall');
      again();
    }).observe(pin);
  }

  /* ── Act 05: the studio film. The S fills the frame and becomes the window the film plays in. ── */
  function studio() {
    var figure = $('.ident'), frame = $('.ident-frame'), video = $('.ident-video');
    if (!figure || !frame || !video) return;
    var stage = make('div', 'ident-stage');
    figure.parentNode.insertBefore(stage, figure);
    stage.appendChild(figure);
    figure.classList.add('is-staged');
    var shutters = hide(make('div', 'shutters', '<i></i><i></i>'));
    frame.appendChild(shutters);
    /* the excerpt ends on the finished wordmark: play it through once and hold that frame */
    video.loop = false;
    $('figcaption span', figure).textContent = 'Excerpt';
    var opened = false;
    S7.director.scene(stage, { start: 'top bottom', end: 'bottom top' }, function () {
      var r = stage.getBoundingClientRect(), vh = window.innerHeight;
      var p = clamp(-r.top / Math.max(1, r.height - vh));
      var k = span(p, 0.0, 0.42);
      if (k < 0.995) {
        /* from a letter in the dark to a window wider than the screen: the middle of the S is solid */
        var box = frame.getBoundingClientRect(), from = Math.min(box.width, box.height) * 0.82, to = Math.max(box.width, box.height) * 11;
        var s = from * Math.pow(to / from, k);
        frame.style.webkitMaskSize = frame.style.maskSize = s + 'px ' + s + 'px';
        frame.classList.add('is-masked');
      } else frame.classList.remove('is-masked');
      figure.style.setProperty('--told', span(p, 0.4, 0.56).toFixed(3));
      shutters.style.setProperty('--shut', span(p, 0.86, 1).toFixed(3));
      if (p > 0.02 && p < 0.98 && !opened) { opened = true; video.currentTime = 0; }
      if (p <= 0 || p >= 1) opened = false;
    });
  }

  /* ── Act 06: the process film. One object made in five materials; the words stay ordinary text. ── */
  function processFilm() {
    var section = $('.process'), list = $('.timeline'), steps = $$('.step', list);
    if (!section || steps.length !== 5) return;
    var path = $('.studio-ghost path').getAttribute('d');
    var layer = function (name, inner) { return '<g class="pf-' + name + '">' + inner + '</g>'; };
    var S = '<path d="' + path + '"/>';
    var rails = '';
    for (var i = 1; i < 10; i++) rails += '<path d="M' + i * 100 + ' -60V1060M-60 ' + i * 100 + 'H1060"/>';
    var object = hide(make('div', 'pf-object',
      '<svg viewBox="-90 -90 1180 1180" focusable="false"><defs>'
      + '<linearGradient id="pfMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f4f6"/><stop offset="0.32" stop-color="#8e90a2"/><stop offset="0.52" stop-color="#e4e5ec"/><stop offset="0.78" stop-color="#4a4c60"/><stop offset="1" stop-color="#a98bef"/></linearGradient>'
      + '<linearGradient id="pfClay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9b6b4"/><stop offset="1" stop-color="#5d5a62"/></linearGradient>'
      + '<clipPath id="pfClip">' + S + '</clipPath></defs>'
      + layer('discover', '<g class="pf-rule"><circle cx="500" cy="500" r="540"/><circle cx="500" cy="500" r="330"/></g>' + '<path class="pf-draw" pathLength="1" d="' + path + '"/>')
      + layer('plan', '<g class="pf-rule">' + rails + '</g><g class="pf-line">' + S + '</g>')
      + layer('design', '<g fill="url(#pfClay)">' + S + '</g>')
      + layer('develop', '<g class="pf-line">' + S + '</g><g clip-path="url(#pfClip)" class="pf-rule">' + rails + '<path d="M-90 -90L1090 1090M1090 -90L-90 1090M500 -90V1090"/></g>')
      + layer('deliver', '<g class="pf-depth" transform="translate(26 30)">' + S + '</g><g fill="url(#pfMetal)">' + S + '</g>')
      + '</svg>'));
    var trace = make('div', 'pf-trace');
    trace.setAttribute('role', 'group');
    trace.setAttribute('aria-label', 'Jump to a stage');
    var wrap = make('div', 'pf-stage');
    list.parentNode.insertBefore(wrap, list);
    var head = make('div', 'pf-head');
    $$(':scope > .section-head, :scope > .process-title', section).forEach(function (n) { head.appendChild(n); });
    var inner = make('div', 'pf-pin');
    inner.appendChild(head);
    inner.appendChild(object);
    inner.appendChild(list);
    inner.appendChild(trace);
    wrap.appendChild(inner);
    section.classList.add('is-film');
    var dots = steps.map(function (s, n) {
      var b = make('button', '', '<span class="meta">' + $('h3', s).textContent + '</span>');
      b.type = 'button';
      b.addEventListener('click', function () {
        var top = wrap.getBoundingClientRect().top + window.scrollY;
        S7.scrollTo(top + (wrap.offsetHeight - window.innerHeight) * (n + 0.5) / 5);
      });
      trace.appendChild(b);
      return b;
    });
    var layers = $$('svg > g', object), draw = $('.pf-draw', object), current = -1;
    S7.director.scene(wrap, { start: 'top bottom', end: 'bottom top' }, function () {
      var r = wrap.getBoundingClientRect(), vh = window.innerHeight;
      var p = clamp(-r.top / Math.max(1, r.height - vh)), at = p * 5, n = Math.min(4, Math.floor(at)), t = at - n;
      if (n !== current) {
        current = n;
        steps.forEach(function (s, k) { s.classList.toggle('is-current', k === n); });
        dots.forEach(function (d, k) { d.setAttribute('aria-current', String(k === n)); });
        object.setAttribute('data-stage', n);
        layers.forEach(function (g, k) { g.style.opacity = k === n ? 1 : 0; });
      }
      draw.style.strokeDashoffset = 1 - span(p, 0, 0.17);
      object.style.setProperty('--turn', ((p - 0.5) * 26 + (t - 0.5) * 5).toFixed(2) + 'deg');
      trace.style.setProperty('--p', p.toFixed(3));
    });
  }

  /* ── Act 07: the interlude. Calm: one statement lit at a time over a still from the studio film. ── */
  function interlude() {
    var section = $('.creds'), items = $$('.cred-list li', section);
    if (!section) return;
    var still = hide(make('div', 'creds-still', '<img src="assets/media/studio-loop-poster.webp" alt="" loading="lazy" decoding="async">'));
    section.insertBefore(still, section.firstChild);
    section.classList.add('is-editorial');
    var reading = new IntersectionObserver(function (en) {
      en.forEach(function (e) { e.target.classList.toggle('is-lit', e.isIntersecting); });
    }, { rootMargin: '-38% 0px -38% 0px' });
    items.forEach(function (li) { reading.observe(li); });
  }

  /* ── Act 08: the final frame. The emblem returns in its own dark and the lens draws back from it. ── */
  function finale() {
    var contact = $('#contact');
    if (!contact || !S7.emblemScene) return;
    var frame = hide(make('div', 'finale', '<div class="finale-emblem"><img src="assets/img/brand/emblem.svg" alt="" width="1000" height="1000" loading="lazy"></div><i class="finale-light"></i>'));
    contact.insertBefore(frame, contact.firstChild);
    contact.classList.add('has-finale');
    var emblem = null, at = 0;
    var apply = function (p) {
      at = p;
      if (emblem) emblem.enter = 0.34 + 0.66 * span(p, 0.05, 0.62);
      frame.style.setProperty('--pass', span(p, 0.2, 0.75).toFixed(3));
    };
    /* a second emblem renderer, created only on arrival; the hero's is asleep by then */
    var near = new IntersectionObserver(function (en) {
      if (!en[en.length - 1].isIntersecting || emblem || link.saveData) return;
      near.disconnect();
      emblem = S7.emblemScene($('.finale-emblem', frame));
      apply(at);
    }, { rootMargin: '80% 0px' });
    near.observe(frame);
    S7.director.scene(frame, { start: 'top bottom', end: 'bottom 30%' }, apply);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!S7.director || !window.ScrollTrigger) return;
    hall();
    studio();
    processFilm();
    interlude();
    finale();
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  });
})();
