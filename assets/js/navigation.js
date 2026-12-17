/* Navigation, mobile menu, footer clock. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav'), menu = $('#menu'), btn = $('.menu-btn');

  if (nav) {
    /* the bar takes its colours from whatever environment is under it. An observer on a one-pixel band
       behind the bar reports the crossings, so scrolling itself measures nothing */
    var under = [], watcher = null, scrolled = null, later = 0;
    var compact = function () {
      var next = window.scrollY > 40;
      if (next !== scrolled) { scrolled = next; nav.classList.toggle('is-scrolled', next); }
    };
    var tint = function () {
      var top = null;
      under.forEach(function (s) { if (!top || top.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING) top = s; });
      var next = top && (top.classList.contains('env-ivory') || top.classList.contains('env-frost')) ? 'light' : 'dark';
      if (document.body.getAttribute('data-nav') !== next) document.body.setAttribute('data-nav', next);
    };
    var watch = function () {
      if (!window.IntersectionObserver) return;
      if (watcher) watcher.disconnect();
      under = [];
      var y = window.innerWidth > 900 ? 36 : 32; // the middle of the compact bar
      watcher = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var i = under.indexOf(e.target);
          if (e.isIntersecting && i < 0) under.push(e.target);
          if (!e.isIntersecting && i >= 0) under.splice(i, 1);
        });
        tint();
      }, { rootMargin: -y + 'px 0px ' + -(window.innerHeight - y - 1) + 'px 0px' });
      $$('main > section, .site-foot').forEach(function (s) { watcher.observe(s); });
    };
    var again = function () { clearTimeout(later); later = setTimeout(watch, 150); };
    window.addEventListener('scroll', compact, { passive: true });
    window.addEventListener('resize', again);
    var main = $('main');
    if (main && window.MutationObserver) new MutationObserver(again).observe(main, { childList: true }); // scripts add and remove sections
    compact();
    watch();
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
