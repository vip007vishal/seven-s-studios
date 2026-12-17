/* The Director's Index: the reel (chapters of this page) and the viewfinder in the menu.
   Opening, focus, scroll lock and Escape live in navigation.js. */
/* built once every script has run, so chapters added by the homepage director are counted */
document.addEventListener('DOMContentLoaded', function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav'), menu = $('#menu');
  if (!nav || !menu) return;

  /* ───── chapters: only those that exist on this page ───── */
  var chapters = [];
  var add = function (el, name) { if (el && el.offsetParent !== null) chapters.push({ el: el, name: name }); };
  [['.hero', 'Opening'], ['#websites', 'Websites'], ['#work', 'Selected frames'], ['.page-home #services', 'Disciplines'],
    ['#studio', 'Studio'], ['.process', 'Process'], ['.creds', 'Credits'], ['#contact', 'Begin'],
    ['.sv-hero', 'Genesis'], ['.journey', 'Six sets'], ['#web-development', 'Web design'], ['#graphic-design', 'Visual design'], ['#app-development', 'Digital products'],
    ['#video-production', 'Motion & film'], ['#vfx-cgi', 'VFX & CGI'], ['[id="3d-animation"]', '3D animation'], ['.toolmap', 'Tools'], ['.sv-process', 'Process'], ['.faq-section', 'Questions']]
    .forEach(function (c) {
      if (c[0] === '#websites' && $('.corridor')) return add($('.corridor'), 'Digital worlds');
      if (c[0] === '#websites' && document.body.classList.contains('page-portfolio')) return add($('.wx-hero'), 'Archive');
      add($(c[0]), c[1]);
    });
  $$('.wx-project').forEach(function (p) { add(p, p.getAttribute('data-name')); });
  add($('#artwork'), 'Artwork');

  var reel = document.createElement('div');
  reel.className = 'reel';
  reel.innerHTML = '<p class="reel-slate" aria-hidden="true"><b></b><span></span></p><div class="reel-track" role="group" aria-label="Chapters of this page"></div>';
  nav.insertBefore(reel, $('.nav-right', nav));
  var num = $('b', reel), title = $('.reel-slate span', reel), track = $('.reel-track', reel);

  var list = $('.menu-reel div', menu);
  var go = function (i) { S7.scrollTo(chapters[i].el, { focus: true }); };
  var segments = chapters.map(function (c, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Chapter ' + (i + 1) + ': ' + c.name);
    b.title = c.name;
    b.addEventListener('click', function () { go(i); });
    track.appendChild(b);
    return b;
  });
  var links = chapters.map(function (c, i) {
    var a = document.createElement('a');
    a.href = '#' + (c.el.id || '');
    a.textContent = c.name;
    // capture phase on the menu closes it first; wait for the scroll lock to lift
    a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); setTimeout(function () { go(i); }, 60); });
    if (list) list.appendChild(a);
    return a;
  });

  var current = -1, queued = false;
  var mark = function () {
    queued = false;
    var line = window.innerHeight * 0.45, i = 0, k;
    for (k = 0; k < chapters.length; k++) if (chapters[k].el.getBoundingClientRect().top <= line) i = k;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max > 0 && window.scrollY >= max - 2) i = chapters.length - 1;
    var r = chapters[i].el.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height)));
    segments[i].style.setProperty('--p', p.toFixed(3));
    if (i === current) return;
    current = i;
    segments.forEach(function (s, n) {
      s.classList.toggle('is-done', n < i);
      if (n > i) s.style.setProperty('--p', 0);
      if (n < i) s.style.removeProperty('--p');
      s.setAttribute('aria-current', String(n === i));
    });
    links.forEach(function (a, n) { if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    num.textContent = (i < 9 ? '0' : '') + (i + 1) + ' / ' + (chapters.length < 10 ? '0' : '') + chapters.length;
    title.textContent = chapters[i].name;
    title.classList.remove('is-new');
    void title.offsetWidth;
    title.classList.add('is-new');
  };
  var request = function () { if (!queued) { queued = true; requestAnimationFrame(mark); } };
  if (chapters.length) {
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    window.addEventListener('load', request);
    mark();
  }

  /* ───── viewfinder ───── */
  var finder = $('.viewfinder', menu), shots = $$('.vf-shot', menu), label = $('.vf-caption span', menu);
  var items = $$('nav ul a', menu);
  var here = Math.max(0, items.findIndex(function (a) { return a.hasAttribute('aria-current'); }));
  var small = window.matchMedia('(max-width: 760px)');
  var lean = navigator.connection && navigator.connection.saveData;
  /* every destination is previewed by footage of the real page; posters first, one take fetched and playing at a time */
  var takes = shots.map(function (s) { return $('video', s); });
  var load = function () { takes.forEach(function (v) { if (v && !v.getAttribute('poster')) v.poster = v.getAttribute('data-poster'); }); };
  var roll = function (i) {
    takes.forEach(function (v, n) {
      if (!v) return;
      if (n !== i || S7.reduced || lean) return v.pause();
      v.muted = true;
      if (!v.getAttribute('src')) {
        var src = v.getAttribute('data-src');
        v.src = small.matches ? src.replace(/(-sm)?\.mp4$/, '-sm.mp4') : src;
      }
      var p = v.play();
      if (p) p.catch(function () {});
    });
  };
  var show = function (i) {
    menu.setAttribute('data-at', i);
    roll(i);
    shots.forEach(function (s, n) { s.classList.toggle('is-on', n === i); });
    if (label && shots[i]) label.textContent = shots[i].getAttribute('data-caption');
  };
  items.forEach(function (a, i) {
    a.addEventListener('pointerenter', function () { show(i); });
    a.addEventListener('focus', function () { show(i); });
  });
  new MutationObserver(function () {
    if (!menu.classList.contains('is-open')) return roll(-1);
    load();
    show(here);
  }).observe(menu, { attributes: true, attributeFilter: ['class'] });
  var button = $('.menu-btn');
  if (button) button.addEventListener('pointerenter', load, { once: true });

  if (finder && S7.finePointer && !S7.reduced) {
    menu.addEventListener('pointermove', function (e) {
      finder.style.setProperty('--ty', ((e.clientX / window.innerWidth - 0.5) * 9).toFixed(2) + 'deg');
      finder.style.setProperty('--tx', ((0.5 - e.clientY / window.innerHeight) * 7).toFixed(2) + 'deg');
    });
  }
});
