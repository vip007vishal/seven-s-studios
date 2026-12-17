/* The masthead's marker: it rests under the current page and measures out to whatever is approached.
   Everything is event-driven; nothing runs while the bar is still. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav'), list = nav && $('.nav-links', nav);
  if (!list) return;

  var add = function (name) {
    var el = document.createElement('i');
    el.className = name;
    el.setAttribute('aria-hidden', 'true');
    nav.appendChild(el);
    return el;
  };
  var marker = add('mast-marker'), tick = add('mast-tick');
  var page = $('a[aria-current="page"]', list), here = page, approach = null;

  var place = function () {
    var a = approach || here;
    marker.style.opacity = tick.style.opacity = a && a.offsetWidth ? 1 : 0;
    if (!a) return;
    var box = a.getBoundingClientRect(), left = box.left - nav.getBoundingClientRect().left;
    marker.style.transform = 'translateX(' + left + 'px) scaleX(' + (box.width / 100) + ')';
    tick.style.translate = (left + box.width / 2) + 'px 0';
  };

  $$('a', list).forEach(function (a) {
    a.addEventListener('pointerenter', function () { approach = a; place(); });
    a.addEventListener('focus', function () { if (a.matches(':focus-visible')) { approach = a; place(); } });
    a.addEventListener('blur', function () { approach = null; place(); });
  });
  list.addEventListener('pointerleave', function () { approach = null; place(); });
  window.addEventListener('resize', place);
  // the columns change width as the bar condenses
  nav.addEventListener('transitionend', function (e) { if (e.target === nav || e.propertyName === 'width') place(); });
  new ResizeObserver(place).observe(list);
  if (document.fonts) document.fonts.ready.then(place);
  place();

  /* on the home page "Studio" is a section: the setting moves there while it is being read */
  var studio = document.getElementById('studio'), toStudio = $('a[href="#studio"]', list);
  if (studio && toStudio && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      var reading = en[0].isIntersecting;
      here = reading ? toStudio : page;
      toStudio.classList.toggle('is-here', reading);
      list.classList.toggle('on-section', reading);
      place();
    }, { rootMargin: '-45% 0px -50% 0px' }).observe(studio);
  }
})();
