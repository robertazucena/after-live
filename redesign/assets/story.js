/* After home: one story, then the shirt.
   Cart lives in theme.js (window.AfterCart, runs on every page); this file
   runs the home page only. Motion is transform/opacity only, and nothing
   pins or moves under prefers-reduced-motion. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  if (!d.querySelector('.ax-hero')) return;
  root.classList.add('ax-js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) root.classList.add('ax-flat');
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var clamp = function (v, a, b) { a = a || 0; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /* ---------- preloader, nav, menu ---------- */
  var pre = $('#preloader');
  if (pre) setTimeout(function () { pre.classList.add('hide'); }, reduce ? 200 : 2100);
  var nav = $('#siteNav');
  var navState = function () { if (nav) nav.classList.toggle('scrolled', scrollY > 40); };
  addEventListener('scroll', navState, { passive: true }); navState();
  var menu = $('#mobileMenu'), burger = $('#burgerBtn'), menuClose = $('#menuClose');
  if (burger && menu) {
    burger.addEventListener('click', function () { menu.classList.add('open'); });
    if (menuClose) menuClose.addEventListener('click', function () { menu.classList.remove('open'); });
    $$('a', menu).forEach(function (a) { if (a.id !== 'mobileCartLink') a.addEventListener('click', function () { menu.classList.remove('open'); }); });
  }

  /* ---------- reveals ---------- */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: .15, rootMargin: '0px 0px -6% 0px' });
  $$('.rv').forEach(function (el, i) {
    var sib = el.parentElement ? $$('.rv', el.parentElement).indexOf(el) : 0;
    el.style.transitionDelay = (reduce ? 0 : Math.min(sib, 5) * 80) + 'ms';
    io.observe(el);
  });

  /* ---------- the reel: plays on screen, subtitles follow the cuts ---------- */
  var reel = $('#axReel'), fig = $('.ax-reel'), subs = $$('.ax-subs li');
  var userPaused = reduce;
  if (reel) {
    var times = subs.map(function (li) { return parseFloat(li.getAttribute('data-at')); });
    var showSub = function () {
      var t = reel.currentTime, k = -1;
      times.forEach(function (at, i) { if (t >= at) k = i; });
      subs.forEach(function (li, i) { li.classList.toggle('on', i === k); });
    };
    reel.addEventListener('timeupdate', showSub);
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && !userPaused && !fig.classList.contains('landed')) reel.play().catch(function () {});
        else if (!e.isIntersecting) reel.pause();
      });
    }, { threshold: .25 }).observe(reel);
    reel.preload = 'auto';
  }

  /* ---------- the shirt: views, colour, size, stock, add to cart ---------- */
  var teeTabs = $$('#teeTabs button'), front = $('#teePhotoFront'), back = $('#teePhotoBack'), cap = $('#teeCaption');
  var imgs = window.AFTER_IMAGES, view = 'front';
  var captions = { front: 'Front, the mark, screen-printed once', back: 'Back, the horizon mark, printed low', detail: 'Detail, the ink sits slightly raised on heavyweight cotton' };
  teeTabs.forEach(function (b) {
    b.addEventListener('click', function () {
      teeTabs.forEach(function (x) { x.classList.toggle('active', x === b); });
      var v = b.getAttribute('data-view');
      if (v === 'detail') {
        front.classList.toggle('zoomed', view === 'front'); back.classList.toggle('zoomed', view === 'back');
      } else {
        view = v; front.classList.remove('zoomed'); back.classList.remove('zoomed');
        front.classList.toggle('active', v === 'front'); back.classList.toggle('active', v === 'back');
      }
      cap.textContent = captions[v] || '';
    });
  });

  var sizeTable = $('#sizeTable'), guide = $('#sizeGuideBtn');
  var closeGuide = function () { sizeTable.classList.remove('show'); guide.setAttribute('aria-expanded', 'false'); };
  guide.addEventListener('click', function (ev) {
    ev.stopPropagation();
    var open = !sizeTable.classList.contains('show');
    sizeTable.classList.toggle('show', open); guide.setAttribute('aria-expanded', String(open));
  });
  d.addEventListener('click', function (ev) { if (!sizeTable.contains(ev.target) && ev.target !== guide) closeGuide(); });
  d.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeGuide(); });

  var product = window.AFTER_PRODUCT || { variants: [] };
  var ALIAS = { s: 'S', small: 'S', m: 'M', medium: 'M', l: 'L', large: 'L', xl: 'XL', 'extra large': 'XL', 'x-large': 'XL', xlarge: 'XL',
    xxl: 'XXL', '2xl': 'XXL', 'double extra large': 'XXL', 'double x-large': 'XXL', 'xx-large': 'XXL' };
  product.variants.forEach(function (v) {
    v.color = v.color ? String(v.color).trim() : v.color;
    v.size = v.size ? (ALIAS[String(v.size).trim().toLowerCase()] || String(v.size).trim()) : v.size;
  });
  var ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  var sizes = [];
  product.variants.forEach(function (v) { if (v.size && sizes.indexOf(v.size) < 0) sizes.push(v.size); });
  sizes.sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });
  $$('#sizeTable tbody tr').forEach(function (tr) { if (sizes.length && sizes.indexOf(tr.getAttribute('data-s')) < 0) tr.remove(); });

  var colorGrid = $('#colorGrid'), colorLabel = $('#selectedColorLabel'), sizeGrid = $('#sizeGrid'), sizeLabel = $('#selectedSizeLabel');
  var inv = $('#inventoryLine'), own = $('#ownBtn'), ownLabel = $('.btn-label', own), ownText = ownLabel.textContent;
  var note = $('#addedNote'), cartBtn = $('#cartOpenBtn'), priceEl = $('#axPrice');
  var color = null, size = null;
  var peso = function (cents) { return '₱' + (cents / 100).toLocaleString('en-PH', { minimumFractionDigits: cents % 100 ? 2 : 0 }); };
  if (product.variants[0] && product.variants[0].price) priceEl.textContent = peso(product.variants[0].price);
  var find = function (c, s) { var m = null; product.variants.forEach(function (v) { if (v.color === c && v.size === s) m = v; }); return m; };
  var retrigger = function (el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, ms); };

  var refresh = function () {
    $$('.size-btn', sizeGrid).forEach(function (b) {
      var s = b.textContent, any = product.variants.some(function (v) { return v.size === s && v.available && (!color || v.color === color); });
      b.disabled = !any;
      b.setAttribute('aria-label', s + (any ? '' : ', sold out'));
    });
    var v = color && size ? find(color, size) : null;
    if (v) {
      if (v.price) priceEl.textContent = peso(v.price);
      var pct = clamp(v.inventory_quantity / 25) * 100;
      inv.innerHTML = (v.available ? v.inventory_quantity + ' left in ' : 'Sold out in ') + color.charAt(0).toUpperCase() + color.slice(1) + ' / ' + size + '<span class="inventory-bar"><i style="width:' + pct.toFixed(0) + '%"></i></span>';
    } else inv.textContent = color && !size ? 'Choose a size to see how many are left.' : '';
    own.disabled = !(v && v.available);
    ownLabel.textContent = !color ? 'Choose a colour' : !size ? 'Choose a size' : (v && v.available ? ownText : 'Sold out');
  };

  [{ key: 'black', label: 'Black' }, { key: 'white', label: 'White' }].forEach(function (c) {
    var b = d.createElement('button');
    b.type = 'button'; b.className = 'color-btn'; b.setAttribute('data-color', c.key); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<span class="swatch" aria-hidden="true"></span>' + c.label;
    b.addEventListener('click', function () {
      $$('.color-btn', colorGrid).forEach(function (x) { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      color = c.label; colorLabel.textContent = c.label;
      var stg = d.querySelector('.ax .tee-stage'); if (stg) stg.classList.toggle('is-white', c.key === 'white');
      var set = imgs && imgs[c.key]; if (set) { front.src = set.front; back.src = set.back; }
      if (size && !(find(color, size) || {}).available) { size = null; sizeLabel.textContent = 'Choose one'; $$('.size-btn', sizeGrid).forEach(function (x) { x.classList.remove('selected'); x.setAttribute('aria-pressed', 'false'); }); }
      refresh();
    });
    colorGrid.appendChild(b);
  });
  (sizes.length ? sizes : ['S', 'M', 'L', 'XL', 'XXL']).forEach(function (s) {
    var b = d.createElement('button');
    b.type = 'button'; b.className = 'size-btn'; b.textContent = s; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      $$('.size-btn', sizeGrid).forEach(function (x) { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      size = s; sizeLabel.textContent = s; refresh();
    });
    sizeGrid.appendChild(b);
  });
  refresh();

  own.addEventListener('click', function () {
    var v = color && size ? find(color, size) : null;
    if (!v || !v.available || !window.AfterCart) return;
    own.disabled = true;
    window.AfterCart.add(v.id, 1).then(function () {
      ownLabel.textContent = 'Added';
      retrigger(own, 'is-added', 500);
      if (cartBtn) retrigger(cartBtn, 'just-added', 550);
      own.classList.add('icon-success');
      note.classList.add('show');
      clearTimeout(note._t); note._t = setTimeout(function () { note.classList.remove('show'); }, 2600);
      setTimeout(function () { own.classList.remove('icon-success'); refresh(); }, 1600);
      if (window.AfterCart.refresh) window.AfterCart.refresh();
    }).catch(function () {
      inv.textContent = 'That size just sold out. Choose another.';
      own.disabled = false;
    });
  });

  /* ---------- questions ---------- */
  $$('.faq-item').forEach(function (item) {
    var q = $('.faq-q', item), a = $('.faq-a', item);
    q.addEventListener('click', function () {
      var open = item.classList.contains('open');
      $$('.faq-item.open').forEach(function (o) { o.classList.remove('open'); $('.faq-a', o).style.maxHeight = null; $('.faq-q', o).setAttribute('aria-expanded', 'false'); });
      if (!open) { item.classList.add('open'); a.style.maxHeight = a.scrollHeight + 'px'; q.setAttribute('aria-expanded', 'true'); }
    });
  });
  var nlNote = $('#nlNote');
  if (nlNote && location.search.indexOf('customer_posted=true') !== -1) nlNote.classList.add('show');
  else if (nlNote) nlNote.hidden = true;

  /* ---------- statement frames: each slot changes on its own clock while lit ---------- */
  var pills = $$('.say-i').map(function (el) { return { el: el, frames: $$('.sf', el), cur: 0 }; }).filter(function (p) { return p.frames.length > 1; });
  if (!reduce) {
    var sayOn = false;
    new IntersectionObserver(function (es) { sayOn = es[0].isIntersecting; }).observe($('.ax-say-big'));
    var swap = function (p) {
      var j = Math.floor(Math.random() * (p.frames.length - 1)); if (j >= p.cur) j++;
      var old = p.frames[p.cur], nx = p.frames[j];
      old.classList.remove('on'); old.classList.add('was'); nx.classList.add('on'); p.cur = j;
      setTimeout(function () { old.classList.remove('was'); }, 850);
    };
    var plan = function (p) { setTimeout(function () { if (sayOn && !d.hidden && p.el.classList.contains('lit')) swap(p); plan(p); }, 1900 + Math.random() * 1700); };
    pills.forEach(function (p, i) { setTimeout(function () { plan(p); }, i * 700); });
  }

  /* the nav is light while it sits on the full-screen reel */
  var heroEl = $('.ax-hero');
  var vidNav = function () { root.classList.toggle('ax-vid', scrollY < (heroEl.offsetHeight - innerHeight) * .12); };
  addEventListener('scroll', vidNav, { passive: true }); vidNav();

  /* ---------- one scroll engine ---------- */
  if (reduce) { $$('.ax-say-big > span').forEach(function (w) { w.classList.add('lit'); }); return; }

  var hero = $('.ax-hero'), lnA = $('.ln-a'), lnB = $('.ln-b'), copy = $('.ax-hero-copy');
  var sayPin = $('.ax-say'), sayStage = $('.ax-stage-pin', sayPin), sayBig = $('.ax-say-big'), words = $$('.ax-say-big > span'), iris = $('.ax-iris');
  var layers = $$('[data-p]').map(function (el) { return { el: el, s: parseFloat(el.getAttribute('data-p')), y: 0, h: 0, st: !!el.closest('.st') }; });
  /* story reader: pinned stage, pages hold while read then cross-fade */
  var st = $('.st'), stOn = false, stBox = { t: 0, r: 1 }, stFill = st && $('.st-fill', st), stBtns = st ? $$('.st-rail button', st) : [];
  var stScenes = st ? $$('.st-scene', st).map(function (sc) {
    return { big: $('.st-big', sc), img: $('.st-big img', sc), small: $('.st-small', sc), sImg: $('.st-small img', sc), copy: $('.st-copy', sc) };
  }) : [];
  var stN = stScenes.length || 1;
  var sstep = function (x) { return x * x * (3 - 2 * x); };
  stBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var i = +b.getAttribute('data-go');
      scrollTo({ top: stOn ? stBox.t + (i + .2) / stN * stBox.r : top(stScenes[i].copy) - vh * .3, behavior: 'smooth' });
    });
  });
  var vh = innerHeight, vw = innerWidth, heroH = 1, sayBox = { t: 0, r: 1 };
  var top = function (el) { return el.getBoundingClientRect().top + scrollY; };

  var measure = function () {
    measureCam();
    vh = innerHeight; vw = innerWidth;
    heroH = hero.offsetHeight || 1;
    sayBox = { t: top(sayPin), r: Math.max(1, sayPin.offsetHeight - sayStage.offsetHeight) };
    var pr0 = camPill.getBoundingClientRect(), sr0 = sayStage.getBoundingClientRect();
    land = { x: pr0.left, dy: pr0.top - sr0.top, w: pr0.width, h: pr0.height };
    if (st) {
      var on = vw > 960;
      if (on !== stOn) {
        stOn = on; st.classList.toggle('st-on', on);
        stScenes.forEach(function (o) { [o.big, o.img, o.small, o.sImg, o.copy].forEach(function (el) { el.style.cssText = ''; }); });
      }
      if (stOn) stBox = { t: top(st), r: Math.max(1, st.offsetHeight - vh) };
    }
    layers.forEach(function (l) {
      l.el.style.translate = 'none';
      var r = l.el.getBoundingClientRect(); l.y = r.top + scrollY; l.h = r.height;
      l.el.style.translate = '';
    });
  };
  /* camera: the push-in target is the frame after "a mark." */
  var camPill = $$('.say-i')[1], irisMk = $('.ax-iris-mk'), cam = { cx: 0, cy: 0, ox: 0, oy: 0, w: 1, h: 1, S: 1, W: 1, H: 1 };
  var measureCam = function () {
    if (!camPill) return;
    sayBig.style.transform = 'none';
    var st = sayStage.getBoundingClientRect(), b = sayBig.getBoundingClientRect(), p = camPill.getBoundingClientRect();
    cam.w = p.width; cam.h = p.height; cam.W = st.width; cam.H = st.height;
    cam.cx = p.left - st.left + p.width / 2; cam.cy = p.top - st.top + p.height / 2;
    cam.ox = p.left - b.left + p.width / 2; cam.oy = p.top - b.top + p.height / 2;
    /* far enough that the frame overfills the screen from its own centre */
    cam.S = Math.max(cam.W / cam.w, cam.H / cam.h) * 1.12;
    sayBig.style.transformOrigin = cam.ox.toFixed(1) + 'px ' + cam.oy.toFixed(1) + 'px';
    irisMk.style.width = (cam.h * .9 * 180 / 130).toFixed(1) + 'px';
    irisMk.style.height = (cam.h * .9).toFixed(1) + 'px';
    irisMk.style.left = (cam.cx - cam.h * .45 * 180 / 130).toFixed(1) + 'px';
    irisMk.style.top = (cam.cy - cam.h * .45).toFixed(1) + 'px';
  };

  var sayReel = $('.say-reel'), landed = false, land = { x: 0, dy: 0, w: 1, h: 1 };
  if (sayReel) new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) sayReel.pause(); else if (landed) sayReel.play().catch(function () {});
  }).observe(sayReel);
  root.classList.add('ax-fly');
  var smooth = scrollY, running = false;
  var render = function (force) {
    var y = smooth, k = vw <= 760 ? .5 : 1;
    layers.forEach(function (l) {
      if (l.st && stOn) return;
      var c = l.y + l.h / 2 - (y + vh / 2);
      if (Math.abs(c) > vh * 1.6 + l.h) return;
      l.el.style.translate = '0 ' + (c * l.s * k).toFixed(1) + 'px';
    });
    if (stOn) {
      /* u runs 0..n across the pin; each page holds for the first half of its
         stretch, then eases into the next over the second half */
      var u = clamp((y - stBox.t) / stBox.r) * stN, i0 = Math.min(stN - 1, Math.floor(u));
      var cc = i0 >= stN - 1 ? stN - 1 : i0 + sstep(clamp((u - i0 - .5) / .5));
      stScenes.forEach(function (o, i) {
        var d = cc - i, ad = Math.abs(d), w = clamp(1 - ad);
        if (ad > 1.2) { o.big.style.opacity = o.small.style.opacity = o.copy.style.opacity = '0'; o.copy.style.visibility = 'hidden'; return; }
        var drift = u - i - .5; /* keeps moving softly inside the frame while a page holds */
        /* frames stay locked in place; the next page is revealed bottom-up over the
           current one (a clean wipe, never a double exposure), the current one stays
           solid underneath until it is covered */
        var vis = ad < 1 ? 1 : 0, cut = d < 0 ? (-d * 100).toFixed(2) + '% 0 0 0' : '0 0 0 0';
        o.big.style.opacity = o.small.style.opacity = vis;
        o.big.style.clipPath = 'inset(' + cut + ')';
        o.small.style.clipPath = 'inset(' + (d < 0 ? (clamp(-d * 1.25) * 100).toFixed(2) + '% 0 0 0' : '0 0 0 0') + ')';
        o.img.style.translate = '0 ' + (Math.max(-1, Math.min(1, drift)) * -16).toFixed(1) + 'px';
        o.img.style.scale = (1.1 + .04 * clamp(-d)).toFixed(4);
        o.sImg.style.translate = '0 ' + (Math.max(-1, Math.min(1, drift)) * -12).toFixed(1) + 'px';
        var tw = clamp(1 - ad * 1.9); /* copy leaves fast and arrives late: never two texts at once */
        o.copy.style.opacity = tw.toFixed(3);
        o.copy.style.visibility = tw > .01 ? 'visible' : 'hidden';
        o.copy.style.translate = '0 ' + (d * -36).toFixed(1) + 'px';
      });
      if (stFill) stFill.style.transform = 'scaleX(' + ((cc + 1) / stN).toFixed(4) + ')';
      var act = Math.round(cc);
      stBtns.forEach(function (b, i) {
        b.classList.toggle('on', i === act);
        if (i === act) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }
    /* the reel leaves the full screen and flies into the frame after
       "Few leave a mark.", arriving as the statement pins; there a second
       copy of the reel takes over, picking up from the same moment */
    var hk = clamp(y / Math.max(1, heroH - vh));
    var fl = clamp(y / Math.max(1, sayBox.t)), fe = sstep(fl);
    if (fl < 1 || force) {
      /* where the frame will be at this (eased) scroll: it rides up with the
         sentence, so aim at mid-screen until it has risen that far */
      var tY = Math.min(sayBox.t + land.dy - y, vh * .55 - land.h / 2);
      var X = land.x * fe, Y = tY * fe, W = vw + (land.w - vw) * fe, H = vh + (land.h - vh) * fe;
      fig.style.transform = 'translate3d(' + X.toFixed(2) + 'px,' + Y.toFixed(2) + 'px,0)';
      fig.style.width = W.toFixed(2) + 'px'; fig.style.height = H.toFixed(2) + 'px';
      fig.style.borderRadius = (land.h / 2 * fe).toFixed(2) + 'px';
    }
    if ((fl >= 1) !== landed) {
      landed = fl >= 1; fig.classList.toggle('landed', landed); camPill.classList.toggle('landed', landed);
      if (landed) { sayReel.currentTime = reel.currentTime || 0; reel.pause(); sayReel.play().catch(function () {}); }
      else { reel.currentTime = sayReel.currentTime || reel.currentTime; sayReel.pause(); if (!userPaused) reel.play().catch(function () {}); }
    }
    if (fl < 1 || force || hero._hk !== 1) {
      hero._hk = fl >= 1 ? 1 : hk;
      hero.style.setProperty('--hk', Math.max(hk, fe).toFixed(4));
      lnA.style.translate = (-5 * fe).toFixed(2) + 'vw 0';
      lnB.style.translate = (3 * fe).toFixed(2) + 'vw 0';
      copy.style.opacity = (1 - sstep(clamp(fl / .32))).toFixed(3);
      copy.style.visibility = fl > .33 ? 'hidden' : 'visible';
    }
    var sp = clamp((y - sayBox.t) / sayBox.r);
    var lit = Math.round(clamp(sp / .6) * words.length);
    words.forEach(function (w, i) { w.classList.toggle('lit', i < lit); });
  };
  var loop = function () {
    var t = scrollY; smooth += (t - smooth) * .1;
    if (Math.abs(t - smooth) < .3) smooth = t;
    render();
    if (smooth === t) { running = false; return; }
    requestAnimationFrame(loop);
  };
  addEventListener('scroll', function () { if (!running) { running = true; requestAnimationFrame(loop); } }, { passive: true });
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { measure(); smooth = scrollY; render(true); }, 140); });
  addEventListener('load', function () { measure(); render(true); });
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { measure(); render(true); });
  measure(); render(true);
})();
