/* Navigation, mobile menu, footer clock. */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var nav = $('.site-nav'), menu = $('#menu'), btn = $('.menu-btn');

  if (nav) {
    var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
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
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      rest().forEach(function (n) { n.inert = open; });
      if (open) {
        S7.lockScroll();
        setTimeout(function () { var first = $('a', menu); if (open && first) first.focus({ preventScroll: true }); }, 350);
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
    window.matchMedia('(min-width: 901px)').addEventListener('change', function (m) { if (m.matches) set(false); });
  }

  var clock = $('[data-clock]');
  if (clock && window.Intl) {
    var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
    var tick = function () { clock.textContent = fmt.format(new Date()) + ' IST'; };
    tick();
    setInterval(tick, 30000);
  }
  $$('[data-year]').forEach(function (n) { n.textContent = new Date().getFullYear(); });
  $$('[data-top]').forEach(function (b) {
    b.addEventListener('click', function () { S7.scrollTo(document.body, { offset: 0, focus: true }); });
  });
})();
