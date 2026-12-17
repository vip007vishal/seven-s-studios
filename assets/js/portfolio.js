/*
 * Portfolio: the manifest.json files are the source of truth.
 * Categories with no files never appear in the gallery. assets/data/images.json
 * (from gen_thumbs.py) adds sizes; a file missing from it still shows from its original.
 */
(function () {
  'use strict';
  var S7 = window.S7, $ = S7.$, $$ = S7.$$;
  var CHUNK = 18;

  var DISCIPLINES = [
    { id: 'graphic-design', name: 'Graphic Design', service: 'graphic-design', subs: [
      { id: 'logos', name: 'Logos & Branding', dir: 'portfolio/graphic-design/logos/' },
      { id: 'mockups', name: 'Mockups', dir: 'portfolio/graphic-design/mockups/' },
      { id: 'posters', name: 'Posters', dir: 'portfolio/graphic-design/posters/' }
    ] },
    { id: '3d-animation', name: '3D Animation', service: '3d-animation', dir: 'portfolio/3d-animation/' },
    /* websites are not image pieces: they are the case studies above the gallery (projects.json) */
    { id: 'app-development', name: 'App Development', service: 'app-development', dir: 'portfolio/app-development/' },
    { id: 'video-editing', name: 'Video Editing', service: 'video-production', dir: 'portfolio/video-editing/' },
    { id: 'vfx-graphics', name: 'VFX & Graphics', service: 'vfx-cgi', dir: 'portfolio/vfx-graphics/' }
  ];

  /* Names are only those readable in the artwork or its file name: [pattern on "folder/file", project id, title] */
  var PROJECTS = [
    [/^mockups\/(10|[1-9])\.png$/i, 'sponge', 'Sponge'],
    [/^logos\/ba91964d/i, 'sponge', 'Sponge'],
    [/^logos\/8b121a5c/i, 'gym', 'Gym mark studies'],
    [/^logos\/Stag_/i, 'stag', 'Stag Motorcycles'],
    [/^logos\/(BARBERNATION|Untitled design)/i, 'barber-nation', 'Barber Nation'],
    [/^logos\/(work 2|Work1demo)/i, 'star', 'Star Fashion & Tailors'],
    [/^logos\/SEP_/i, 'smart-exam-planner', 'Smart Exam Planner'],
    [/^logos\/MinMini/i, 'goldflake', 'Goldflake Jewellers'],
    [/^logos\/ISLANDS/i, 'hotel-islands', 'Hotel Islands'],
    [/^logos\/Lora/i, 'lora', 'Lora Unisex Salon'],
    [/^logos\/Marakkalam/i, 'marakkalam', 'Marakkalam'],
    [/^logos\/Defence/i, 'defence-x', 'Defence X'],
    [/^logos\/Phoenix/i, 'phoenix', 'Phoenix Circle'],
    [/^logos\/Horse/i, 'horse', 'Horse'],
    [/^posters\/Burgerman/i, 'posters', 'Burger poster'],
    [/^posters\/Headphones/i, 'posters', 'Gaming headphones poster'],
    [/^posters\/Mouse/i, 'posters', 'Gaming mouse poster'],
    [/^posters\/Nike/i, 'posters', 'Running shoe poster'],
    [/^posters\/Pizz/i, 'posters', 'Pizza poster'],
    [/^posters\/Porsche/i, 'posters', 'Porsche 911 poster'],
    [/^3d-animation\/COKE/i, 'poison-punch', 'Poison Punch'],
    [/^3d-animation\/Void/i, 'void-station', 'Void Station']
  ];

  function describe(path) {
    var parts = path.split('/'), file = parts[parts.length - 1];
    var key = parts[parts.length - 2] + '/' + file;
    for (var i = 0; i < PROJECTS.length; i++) {
      if (PROJECTS[i][0].test(key)) return { project: PROJECTS[i][1], title: PROJECTS[i][2] };
    }
    var name = file.replace(/\.[^.]+$/, '').replace(/artboard.*$/i, '').replace(/[-_ ]*\(?\d+\)?$/, '')
      .replace(/\bcopy\b.*$/i, '').replace(/[-_]+/g, ' ').trim();
    // hashes, bare numbers and export defaults carry no meaning: leave them untitled
    if (!name || !/[a-z]{3}/i.test(name) || /^[0-9a-f]{6,}/i.test(name) || /untitled|demo/i.test(name)) return { project: '', title: '' };
    var title = name.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    return { project: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: title };
  }

  var meta = {};
  var items = [];
  var state = { cat: 'all', sub: 'all' };

  var gallery = $('.gallery'), sentinel = $('.gallery-sentinel'), countEl = $('.pf-count');
  var tabs = $('.pf-tabs'), subtabs = $('.pf-subtabs');

  var encode = function (p) { return p.split('/').map(encodeURIComponent).join('/'); };
  function variant(item, size) {
    var m = meta[item.src];
    if (!m) return encode(item.src);
    var pick = m.s.filter(function (s) { return s >= size; })[0] || m.s[m.s.length - 1];
    return encode('assets/img/work/' + item.src.replace(/\.[^.]+$/, '') + '-' + pick + '.webp');
  }
  function srcset(item) {
    var m = meta[item.src];
    if (!m) return '';
    var longest = Math.max(m.w, m.h);
    return m.s.filter(function (s) { return s <= 960; }).map(function (s) {
      return variant(item, s) + ' ' + Math.round(m.w * Math.min(1, s / longest)) + 'w';
    }).join(', ');
  }
  function ratio(item) { var m = meta[item.src]; return m ? m.w / m.h : 1; }
  function label(item) { return item.title || item.collection + ' piece'; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ───── data ───── */
  function json(url, fallback) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); })
      .catch(function (e) { console.warn('Could not load', url, e.message); return fallback; });
  }

  function load() {
    var jobs = [];
    DISCIPLINES.forEach(function (d) {
      (d.subs || [{ id: '', name: d.name, dir: d.dir }]).forEach(function (s) {
        jobs.push(json(s.dir + 'manifest.json', null).then(function (list) {
          return { d: d, s: s, failed: list === null, files: Array.isArray(list) ? list : [] };
        }));
      });
    });
    return Promise.all([json('assets/data/images.json', {}), Promise.all(jobs)]).then(function (res) {
      meta = res[0];
      var failed = res[1].every(function (r) { return r.failed; });
      res[1].forEach(function (r) {
        r.files.forEach(function (f) {
          var src = f.indexOf('portfolio/') === 0 ? f : r.s.dir + f;
          var info = describe(src);
          items.push({ src: src, cat: r.d.id, sub: r.s.id, collection: r.s.name, discipline: r.d.name, title: info.title, project: info.project });
        });
      });
      return failed;
    });
  }

  /* One piece per project first, then their variants, so near-identical files are not side by side. */
  function interleave(list) {
    var groups = [], index = {};
    list.forEach(function (it, i) {
      var k = it.project || 'solo' + i;
      if (!(k in index)) { index[k] = groups.length; groups.push([]); }
      groups[index[k]].push(it);
    });
    var out = [], round = 0, added = true;
    while (added) {
      added = false;
      groups.forEach(function (g) { if (g[round]) { out.push(g[round]); added = true; } });
      round++;
    }
    return out;
  }

  function filtered() {
    var list = items.filter(function (it) {
      return (state.cat === 'all' || it.cat === state.cat) && (state.sub === 'all' || it.sub === state.sub);
    });
    if (state.cat === 'all') {
      // lead with large-format work and weave the logo archive through it
      var big = interleave(list.filter(function (i) { return i.sub !== 'logos'; }));
      var marks = interleave(list.filter(function (i) { return i.sub === 'logos'; }));
      var out = [];
      while (big.length || marks.length) out = out.concat(big.splice(0, 5), marks.splice(0, big.length ? 4 : CHUNK));
      return out;
    }
    return interleave(list);
  }

  /* ───── editorial grid: row recipes of [column, drop(px), align] ───── */
  var RECIPES = [
    [['1 / span 5', 0], ['8 / span 4', 96]],
    [['1 / span 4', 48], ['5 / span 3', 0], ['9 / span 4', 80]],
    [['2 / span 3', 0], ['7 / span 5', 64]],
    [['1 / span 3', 0], ['4 / span 3', 56], ['7 / span 3', 16], ['10 / span 3', 80]],
    [['1 / span 5', 0, 'end'], ['6 / span 4', 0, 'end'], ['10 / span 3', 0, 'end']]
  ];
  var WIDE = ['1 / span 12', '1 / span 9', '4 / span 9', '2 / span 10'];

  var list = [], rendered = 0, rowN = 0, wideN = 0, token = 0;

  function card(item, index, span) {
    var li = el('div', 'g-item');
    var b = el('button', 'card');
    b.type = 'button';
    b.setAttribute('data-cursor', 'View');
    b.setAttribute('aria-label', 'View ' + label(item) + ', ' + item.collection);
    var media = el('span', 'card-media');
    var img = new Image();
    var m = meta[item.src];
    if (m) { img.width = m.w; img.height = m.h; }
    img.alt = label(item) + ' — ' + item.collection;
    img.loading = 'lazy';
    img.decoding = 'async';
    if (m) {
      img.sizes = '(max-width: 900px) ' + (span >= 9 ? '95vw' : '48vw') + ', ' + Math.round(span / 12 * 95) + 'vw';
      img.srcset = srcset(item);
    }
    img.onload = function () { img.classList.add('is-loaded'); S7.refresh(); };
    img.onerror = function () {
      if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.removeAttribute('srcset'); img.src = encode(item.src); }
      else { media.classList.add('is-broken'); img.remove(); }
    };
    img.src = variant(item, 960);
    media.appendChild(img);
    var cap = el('span', 'card-cap');
    cap.appendChild(el('b', '', item.title || item.collection));
    cap.appendChild(el('span', 'meta', item.title ? item.collection : item.discipline));
    b.appendChild(media);
    b.appendChild(cap);
    b.addEventListener('click', function () { viewer.open(list, index, media.querySelector('img'), b); });
    li.appendChild(b);
    return li;
  }

  function appendChunk() {
    var end = Math.min(rendered + CHUNK, list.length);
    var added = [];
    while (rendered < end) {
      var row = el('div', 'g-row');
      if (ratio(list[rendered]) > 1.3) {
        var span = WIDE[wideN++ % WIDE.length];
        var wide = card(list[rendered], rendered, parseInt(span.split('span ')[1], 10));
        wide.classList.add('is-wide');
        wide.style.setProperty('--col', span);
        row.appendChild(wide);
        added.push(wide);
        rendered++;
      } else {
        var recipe = RECIPES[rowN++ % RECIPES.length];
        for (var k = 0; k < recipe.length && rendered < list.length && ratio(list[rendered]) <= 1.3; k++, rendered++) {
          var slot = recipe[k];
          var node = card(list[rendered], rendered, parseInt(slot[0].split('span ')[1], 10));
          node.style.setProperty('--col', slot[0]);
          node.style.setProperty('--drop', slot[1] + 'px');
          if (slot[2]) node.style.setProperty('--align', slot[2]);
          row.appendChild(node);
          added.push(node);
        }
      }
      gallery.appendChild(row);
    }
    if (S7.motion && added.length) {
      added.forEach(function (node, i) {
        var from = ['inset(38% 0% 0% 0%)', 'inset(0% 38% 0% 0%)', 'inset(12% 12% 12% 12%)', 'inset(0% 0% 0% 38%)'][i % 4];
        gsap.fromTo(node.querySelector('.card'), { opacity: 0, y: 40, clipPath: from }, {
          opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'expo.out', delay: (i % 4) * 0.07,
          clearProps: 'transform,opacity,clipPath', scrollTrigger: { trigger: node, start: 'top 94%', once: true }
        });
      });
    }
    S7.refresh();
  }

  var nearEnd = false;
  function fill() {
    // keeps appending while the sentinel stays within reach
    if (!nearEnd || rendered >= list.length) return;
    var mine = token;
    appendChunk();
    setTimeout(function () {
      if (mine === token && sentinel.getBoundingClientRect().top < window.innerHeight + 700) { nearEnd = true; fill(); }
    }, 250);
  }
  new IntersectionObserver(function (en) { nearEnd = en[en.length - 1].isIntersecting; fill(); }, { rootMargin: '700px 0px' }).observe(sentinel);

  function paint() {
    if (S7.motion) {
      ScrollTrigger.getAll().forEach(function (t) { if (t.trigger && gallery.contains(t.trigger)) { if (t.animation) t.animation.kill(); t.kill(); } });
    }
    gallery.textContent = '';
    list = filtered();
    rendered = 0; rowN = 0; wideN = 0;
    var d = DISCIPLINES.filter(function (x) { return x.id === state.cat; })[0];
    var s = d && d.subs && d.subs.filter(function (x) { return x.id === state.sub; })[0];
    $('#gallery-title').textContent = s ? s.name : d ? d.name : 'All work';
    countEl.textContent = list.length + (list.length === 1 ? ' piece' : ' pieces');
    if (S7.motion) gsap.fromTo(countEl, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', overwrite: true });
    if (!list.length) gallery.appendChild(el('p', 'gallery-message', 'Nothing published here yet.'));
    else appendChunk();
  }

  function render(animate) {
    var mine = ++token;
    if (S7.motion) {
      gsap.killTweensOf(gallery);
      gsap.killTweensOf($$('.card', gallery));
    }
    var swap = function () {
      if (mine !== token) return; // a newer filter was chosen meanwhile
      paint();
      if (S7.motion) {
        gsap.set(gallery, { clearProps: 'all' });
        if (animate) gsap.fromTo($$('.card-cap', gallery), { opacity: 0 }, { opacity: 1, duration: 0.7, delay: 0.45, stagger: 0.05, clearProps: 'opacity' });
      }
    };
    var shown = S7.motion ? $$('.card', gallery).filter(function (card) {
      var r = card.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    }) : [];
    if (!animate || !shown.length) { swap(); return; }
    gsap.to(shown, { opacity: 0, clipPath: 'inset(0% 0% 100% 0%)', y: -18, duration: 0.36, ease: 'power2.in', stagger: 0.035, overwrite: true });
    gsap.to(gallery, { opacity: 0, duration: 0.2, delay: 0.34, onComplete: swap });
  }

  /* ───── filters ───── */
  var ink = el('i', 'pf-ink');
  function moveInk() {
    var on = $('button[aria-pressed="true"]', tabs);
    if (on) ink.style.transform = 'translateX(' + on.offsetLeft + 'px) scaleX(' + on.offsetWidth / 100 + ')';
  }

  function button(text, count, pressed, onClick) {
    var b = el('button', '', text);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(pressed));
    if (count !== null) b.appendChild(el('sup', '', String(count)));
    b.addEventListener('click', onClick);
    return b;
  }

  function present() { return DISCIPLINES.filter(function (d) { return items.some(function (i) { return i.cat === d.id; }); }); }

  function buildSubtabs() {
    var d = DISCIPLINES.filter(function (x) { return x.id === state.cat; })[0];
    var subs = d && d.subs ? d.subs.filter(function (s) { return items.some(function (i) { return i.cat === d.id && i.sub === s.id; }); }) : [];
    subtabs.textContent = '';
    subtabs.hidden = subs.length < 2;
    if (subtabs.hidden) return;
    [{ id: 'all', name: 'Everything' }].concat(subs).forEach(function (s) {
      var n = items.filter(function (i) { return i.cat === d.id && (s.id === 'all' || i.sub === s.id); }).length;
      subtabs.appendChild(button(s.name + ' · ' + n, null, state.sub === s.id, function () { choose(state.cat, s.id, true); }));
    });
  }

  function choose(cat, sub, fromUser) {
    if (fromUser && cat === state.cat && sub === state.sub) return;
    state.cat = cat;
    state.sub = sub;
    var order = ['all'].concat(present().map(function (d) { return d.id; }));
    $$('button', tabs).forEach(function (b, i) { b.setAttribute('aria-pressed', String(order[i] === cat)); });
    moveInk();
    var focusedSub = subtabs.contains(document.activeElement);
    buildSubtabs();
    if (focusedSub) { var on = $('button[aria-pressed="true"]', subtabs); if (on) on.focus({ preventScroll: true }); }
    render(fromUser);
    if (fromUser) {
      var url = new URL(location.href);
      url.searchParams.delete('project');
      if (cat === 'all') url.searchParams.delete('cat'); else url.searchParams.set('cat', cat);
      if (sub === 'all') url.searchParams.delete('sub'); else url.searchParams.set('sub', sub);
      history.replaceState(null, '', url);
      var head = $('.pf-gallery .section-head');
      var top = head.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) S7.scrollTo(head, {});
    }
  }

  function buildFilters() {
    tabs.textContent = '';
    var sites = $$('.wx-project').length;
    if (sites) {
      var web = el('a', 'pf-web', 'Web projects');
      web.href = '#websites';
      web.appendChild(el('sup', '', String(sites)));
      tabs.appendChild(web);
    }
    tabs.appendChild(button('All artwork', items.length, true, function () { choose('all', 'all', true); }));
    present().forEach(function (d) {
      var n = items.filter(function (i) { return i.cat === d.id; }).length;
      tabs.appendChild(button(d.name, n, false, function () { choose(d.id, 'all', true); }));
    });
    tabs.appendChild(ink);
    window.addEventListener('resize', moveInk);
    if (document.fonts) document.fonts.ready.then(moveInk);
  }

  function stats() {
    var dl = $('.pf-stats');
    var collections = {};
    items.forEach(function (i) { collections[i.cat + '/' + i.sub] = 1; });
    [[items.length, 'Pieces'], [present().length, 'Disciplines'], [Object.keys(collections).length, 'Collections']].forEach(function (s) {
      var wrap = el('div');
      wrap.appendChild(el('dt', 'meta', s[1]));
      wrap.appendChild(el('dd', '', String(s[0])));
      dl.appendChild(wrap);
    });
  }

  function upcoming() {
    var empty = DISCIPLINES.filter(function (d) { return present().indexOf(d) === -1; });
    if (!empty.length) return;
    var section = $('.pf-upcoming'), ul = $('.up-list');
    empty.forEach(function (d) {
      var li = el('li'), a = el('a', '', d.name);
      a.href = 'services.html#' + d.service;
      a.appendChild(el('span', '', 'About the service →'));
      li.appendChild(a);
      ul.appendChild(li);
    });
    section.hidden = false;
  }

  /* ───── full-screen viewer ───── */
  var viewer = (function () {
    var root = $('.lb'), img = $('.lb-img', root), related = $('.lb-related', root);
    var counter = $('.lb-counter', root), title = $('.lb-title', root), cat = $('.lb-cat', root);
    var original = $('.lb-original', root), bar = $('.lb-progress i', root), close = $('.lb-close', root);
    var set = [], index = 0, opener = null, isOpen = false, request = 0, closing = false, thumbs = null, startIndex = 0;
    var rest = function () { return $$('body > .site-nav, body > main, body > footer, body > .menu, body > .skip-link'); };

    function largest(item) { return variant(item, 2400); }

    function show(i, direction) {
      index = (i + set.length) % set.length;
      var item = set[index], mine = ++request;
      var full = largest(item);
      root.classList.add('is-loading');
      img.alt = label(item) + ' — ' + item.collection;
      img.src = variant(item, 960);
      var hi = new Image();
      hi.onload = function () { if (mine === request) { img.src = full; root.classList.remove('is-loading'); } };
      hi.onerror = function () { if (mine === request) { img.src = encode(item.src); root.classList.remove('is-loading'); } };
      hi.src = full;

      counter.textContent = (index + 1) + ' / ' + set.length;
      title.textContent = item.title || item.collection;
      cat.textContent = item.title && item.collection !== item.discipline ? item.discipline + ' · ' + item.collection : item.discipline;
      original.href = encode(item.src);
      var m = meta[item.src];
      original.textContent = 'Original' + (m ? ' · ' + m.mb + ' MB' : ' file');
      bar.style.transform = 'scaleX(' + (index + 1) / set.length + ')';
      var prevNext = set.length < 2;
      $('.lb-prev', root).hidden = prevNext;
      $('.lb-next', root).hidden = prevNext;
      buildRelated(item);
      if (set.length > 1) [index + 1, index - 1].forEach(function (n) { new Image().src = largest(set[(n + set.length) % set.length]); });
      if (S7.motion && direction) {
        gsap.fromTo(img, { x: 44 * direction, clipPath: direction > 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)', opacity: 1 },
          { x: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.85, ease: 'expo.out', overwrite: true, clearProps: 'clipPath' });
      }
      if (S7.motion) gsap.fromTo([title, cat], { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.65, delay: direction ? 0.12 : 0.35, stagger: 0.07, ease: 'power3.out', overwrite: true });
    }

    function buildRelated(item) {
      var group = item.project ? items.filter(function (i) { return i.project === item.project; }) : [];
      var key = group.length > 1 ? item.project : '';
      if (related.dataset.key !== key) {
        related.dataset.key = key;
        related.textContent = '';
        if (key) group.forEach(function (g) {
          var b = el('button');
          b.type = 'button';
          b.dataset.src = g.src;
          b.setAttribute('aria-label', 'Show ' + label(g) + ', ' + g.collection);
          var t = new Image();
          t.src = variant(g, 480); t.alt = ''; t.loading = 'lazy';
          b.appendChild(t);
          b.addEventListener('click', function () {
            var at = set.indexOf(g);
            if (at === -1) { set = group; at = group.indexOf(g); }
            show(at, 0);
          });
          related.appendChild(b);
        });
      }
      $$('button', related).forEach(function (b) {
        var on = b.dataset.src === item.src;
        if (on) { b.setAttribute('aria-current', 'true'); related.scrollLeft = b.offsetLeft - related.offsetLeft - related.clientWidth / 2 + 27; }
        else b.removeAttribute('aria-current');
      });
    }

    /* the thumbnail's on-screen box, expressed as a transform of the contained image */
    function fromRect(thumb) {
      if (!thumb) return null;
      var r = thumb.getBoundingClientRect(), s = img.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > window.innerHeight || !s.width) return null;
      var a = r.width / r.height;
      var shownW = Math.min(s.width, s.height * a);
      return { x: r.left + r.width / 2 - (s.left + s.width / 2), y: r.top + r.height / 2 - (s.top + s.height / 2), scale: r.width / shownW };
    }

    function open(source, i, thumb, from) {
      if (isOpen) return;
      isOpen = true;
      closing = false;
      set = source.slice();
      thumbs = thumb; startIndex = i;
      opener = from || document.activeElement;
      root.hidden = false;
      related.dataset.key = '-';
      rest().forEach(function (n) { n.inert = true; });
      S7.lockScroll();
      show(i, 0);
      close.focus({ preventScroll: true });
      if (S7.motion) {
        gsap.fromTo(root, { backgroundColor: 'rgba(3, 4, 14, 0)' }, { backgroundColor: 'rgba(3, 4, 14, 1)', duration: 0.45 });
        gsap.fromTo($$('.lb-top, .lb-bottom, .lb-nav, .lb-progress', root), { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.25, clearProps: 'opacity' });
        var f = fromRect(thumb);
        gsap.fromTo(img, f || { scale: 0.9, opacity: 0 }, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.85, ease: 'expo.out', overwrite: true });
      }
    }

    function shut() {
      if (!isOpen || closing) return;
      closing = true;
      var done = function () {
        isOpen = false;
        closing = false;
        request++;
        root.hidden = true;
        img.removeAttribute('src');
        if (S7.motion) { gsap.set(img, { clearProps: 'all' }); gsap.set(root, { clearProps: 'opacity,backgroundColor' }); }
        rest().forEach(function (n) { n.inert = false; });
        S7.unlockScroll();
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      };
      if (S7.motion) {
        // if the same piece is still on the wall, it travels back to its place
        gsap.set(img, { x: 0, y: 0, scale: 1 });
        var back = index === startIndex && thumbs && thumbs.isConnected ? fromRect(thumbs) : null;
        gsap.to(img, Object.assign({ duration: 0.55, ease: 'power3.inOut', overwrite: true }, back || { scale: 0.94, opacity: 0 }));
        gsap.to($$('.lb-top, .lb-bottom, .lb-nav, .lb-progress', root), { opacity: 0, duration: 0.2 });
        gsap.to(root, {
          opacity: 0, duration: 0.3, delay: back ? 0.32 : 0.12, ease: 'power2.in',
          onComplete: function () { gsap.set($$('.lb-top, .lb-bottom, .lb-nav, .lb-progress', root), { clearProps: 'opacity' }); done(); }
        });
      } else done();
    }

    close.addEventListener('click', shut);
    $('.lb-prev', root).addEventListener('click', function () { show(index - 1, -1); });
    $('.lb-next', root).addEventListener('click', function () { show(index + 1, 1); });
    $('.lb-stage', root).addEventListener('click', function (e) { if (e.target === e.currentTarget) shut(); });
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); shut(); }
      else if (e.key === 'ArrowLeft' && set.length > 1) { e.preventDefault(); show(index - 1, -1); }
      else if (e.key === 'ArrowRight' && set.length > 1) { e.preventDefault(); show(index + 1, 1); }
      else S7.trapFocus(e, root);
    });
    var startX = null, startY = 0;
    root.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch' && e.target === img) { startX = e.clientX; startY = e.clientY; } });
    root.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      startX = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && set.length > 1) show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    });
    root.addEventListener('pointercancel', function () { startX = null; });

    return { open: open };
  })();

  function openProject(slug, from) {
    var group = items.filter(function (i) { return i.project === slug; });
    if (group.length) viewer.open(group, 0, from && from.querySelector('img'), from);
  }
  $$('[data-open-project]').forEach(function (b) {
    b.addEventListener('click', function () { openProject(b.dataset.openProject, b); });
  });

  /* ───── start ───── */
  if (S7.motion) {
    S7.initScroll();
    /* featured work: the frame opens, then the picture settles and drifts as you pass */
    var feature = { trigger: '.feature-frame', start: 'top 84%', once: true };
    gsap.from('.feature-frame', { clipPath: 'inset(12% 16% 12% 16%)', duration: 1.5, ease: 'expo.out', clearProps: 'clipPath', scrollTrigger: feature });
    gsap.fromTo('.feature-view img', { yPercent: -5, scale: 1.14 }, { yPercent: 5, scale: 1.06, ease: 'none', scrollTrigger: { trigger: '.feature-frame', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.pf-window', { width: 0, duration: 1.4, delay: 0.55, ease: 'expo.out', clearProps: 'width' });
    gsap.from('.pf-hero-foot > *', { opacity: 0, y: 26, duration: 1, delay: 0.7, stagger: 0.12, clearProps: 'all' });
    gsap.to('.pf-hero h2', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: '.pf-hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.pf-line2 em', { x: 40, ease: 'none', scrollTrigger: { trigger: '.pf-hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.fromTo('.pf-hero-foot', { '--rule': 0 }, { '--rule': 1, duration: 1.4, delay: 0.55, ease: 'power2.inOut' });

    /* the artwork first, then light across it, then the words, and the link last */
    var frame = $('.feature-frame');
    gsap.fromTo(S7.sheen(frame), { x: 0, xPercent: -140, skewX: -14 }, { x: 0, xPercent: 320, skewX: -14, duration: 1.7, delay: 0.5, ease: 'power2.inOut', scrollTrigger: feature });
    gsap.from('.feature-copy > div > *', { opacity: 0, y: 26, duration: 0.9, delay: 0.25, stagger: 0.2, ease: 'power3.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: '.feature-copy', start: 'top 88%', once: true } });
    S7.drift(frame, $('.feature-view img'), 8);

    /* a card leans a couple of degrees towards the pointer; one listener serves every chunk */
    if (S7.finePointer) {
      var leaning = null;
      var settle = function () { if (leaning) leaning.style.transform = ''; leaning = null; };
      gallery.addEventListener('pointermove', function (e) {
        var card = e.target.closest('.card');
        var media = card && card.querySelector('.card-media');
        if (media !== leaning) settle();
        if (!media) return;
        leaning = media;
        var r = media.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        media.style.transform = 'perspective(900px) rotateX(' + (-y * 3.2).toFixed(2) + 'deg) rotateY(' + (x * 3.2).toFixed(2) + 'deg)';
      });
      gallery.addEventListener('pointerleave', settle);
    }
  }

  load().then(function (failed) {
    if (!items.length) {
      gallery.appendChild(el('p', 'gallery-message', failed
        ? 'The gallery could not be loaded. If you opened this file directly, serve the folder through a web server.'
        : 'Nothing published yet.'));
      return;
    }
    var params = new URLSearchParams(location.search);
    buildFilters();
    stats();
    upcoming();
    var cat = params.get('cat'), sub = params.get('sub') || 'all';
    if (cat === 'web-development') setTimeout(function () { S7.scrollTo('websites', {}); }, 400);
    else if (cat && !location.hash) setTimeout(function () { S7.scrollTo('artwork', { offset: 0, immediate: true }); }, 400);
    var d = present().filter(function (x) { return x.id === cat; })[0];
    if (!d || !(d.subs || []).some(function (s) { return s.id === sub; })) sub = 'all';
    choose(d ? cat : 'all', sub, false);
    var project = params.get('project');
    if (project) setTimeout(function () { openProject(project, null); }, document.documentElement.classList.contains('is-arriving') ? 800 : 250);
  });
})();
