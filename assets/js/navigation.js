/* Navigation, mobile menu, footer clock. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav'), menu = $('#menu'), btn = $('.menu-btn');

  if (nav) {
    /* the bar takes its colours from whatever environment is currently under it */
    var surfaces = null, queued = false;
    var paint = function () {
      queued = false;
      nav.classList.toggle('is-scrolled', window.scrollY > 40);
      var box = nav.getBoundingClientRect(), y = box.top + box.height / 2, light = false; // what is behind the middle of the rail
      // dark sets built by the director sit inside light chapters, so they are read too
      if (!surfaces || document.querySelectorAll('.world').length !== surfaces.worlds) {
        surfaces = $$('main > section, main .world, .site-foot'); surfaces.worlds = document.querySelectorAll('.world').length;
      }
      surfaces.forEach(function (s) {
        var r = s.getBoundingClientRect();
        if (r.height && r.top <= y && r.bottom > y) light = s.classList.contains('env-ivory') || s.classList.contains('env-frost');
      });
      document.body.setAttribute('data-nav', light ? 'light' : 'dark');
    };
    var onScroll = function () { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('load', onScroll);
    paint();
  }

  if (menu && btn) {
    var open = false;
    var rest = function () { return $$('body > main, body > footer'); };
    var set = function (next, restoreFocus) {
      if (next === open) return;
      open = next;
      menu.classList.toggle('is-open', open);
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close index' : 'Open index');
      rest().forEach(function (n) { n.inert = open; });
      if (open) {
        S7.lockScroll();
        setTimeout(function () { var first = $('a[aria-current="page"]', menu) || $('a', menu); if (open && first) first.focus({ preventScroll: true, focusVisible: false }); }, 350);
      } else {
        S7.unlockScroll();
        if (restoreFocus) btn.focus({ preventScroll: true });
      }
    };
    btn.addEventListener('click', function () { set(!open, true); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); }, true);
    document.addEventListener('keydown', function (e) {
      if (!open) return;
      if (e.key === 'Escape') set(false, true);
      if (e.key === 'Tab') {
        // cycle through the menu button and the menu links
        var items = [btn].concat($$('a', menu));
        var i = items.indexOf(document.activeElement);
        e.preventDefault();
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      }
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) set(false); });
    document.documentElement.classList.add('nav-js'); // the plain links step aside for the Index
  }

  /* The contact address. Change it here (and in the HTML fallbacks) once a business domain exists. */
  var EMAIL = 'vishal15v2006@gmail.com';
  $$('a[href^="mailto:"]').forEach(function (a) {
    a.href = 'mailto:' + EMAIL;
    if (a.textContent.indexOf('@') > -1) a.textContent = EMAIL;
  });

  var clocks = $$('[data-clock]');
  if (clocks.length && window.Intl) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
    var tick = function () { var now = fmt.format(new Date()) + ' IST'; clocks.forEach(function (c) { c.textContent = now; }); };
    tick();
    setInterval(tick, 30000);
  }
  $$('[data-year]').forEach(function (n) { n.textContent = new Date().getFullYear(); });
  $$('[data-top]').forEach(function (b) {
    b.addEventListener('click', function () { S7.scrollTo(document.body, { offset: 0, focus: true }); });
  });
})();
