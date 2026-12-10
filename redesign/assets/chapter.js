/* After: Chapter 01. Cart lives in theme.js; this file runs the chapter page
   only: nav, menu, lines that rise in as they arrive, and one eased parallax
   engine (each [data-p] moves at its own speed). Nothing moves under
   prefers-reduced-motion. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  if (!d.querySelector('.rf')) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('ax-js');
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };

  /* preloader, nav, menu */
  var pre = $('#preloader');
  if (pre) setTimeout(function () { pre.classList.add('hide'); }, reduce ? 200 : 2100);
  var nav = $('#siteNav'), end = $('#crEnd');
  var navState = function () {
    if (nav) nav.classList.toggle('scrolled', scrollY > 40);
    if (end) { var r = end.getBoundingClientRect(); root.classList.toggle('cr-dark', r.top <= 40 && r.bottom > 40); }
  };
  addEventListener('scroll', navState, { passive: true }); navState();
  var menu = $('#mobileMenu'), burger = $('#burgerBtn'), menuClose = $('#menuClose');
  if (burger && menu) {
    burger.addEventListener('click', function () { menu.classList.add('open'); });
    if (menuClose) menuClose.addEventListener('click', function () { menu.classList.remove('open'); });
    $$('a', menu).forEach(function (a) { if (a.id !== 'mobileCartLink') a.addEventListener('click', function () { menu.classList.remove('open'); }); });
  }

  /* each line rises in, in order, as its page arrives */
  var rv = $$('.rv');
  if (reduce) { rv.forEach(function (el) { el.classList.add('in'); }); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: .2, rootMargin: '0px 0px -8% 0px' });
  rv.forEach(function (el) { io.observe(el); });

  /* parallax: positions are cached, scroll is eased, layers use `translate`
     so they never fight the reveal's transform */
  var L = $$('[data-p]').map(function (el) { return { el: el, s: parseFloat(el.getAttribute('data-p')), y: 0, h: 0 }; });
  var vh = innerHeight, k = 1;
  var measure = function () {
    vh = innerHeight; k = innerWidth <= 760 ? .45 : 1;
    L.forEach(function (l) {
      l.el.style.translate = 'none';
      var r = l.el.getBoundingClientRect(); l.y = r.top + scrollY; l.h = r.height;
      l.el.style.translate = '';
    });
  };
  var smooth = scrollY, running = false;
  var render = function () {
    L.forEach(function (l) {
      var c = l.y + l.h / 2 - (smooth + vh / 2);
      if (Math.abs(c) > vh * 1.5 + l.h) return;
      l.el.style.translate = '0 ' + (c * l.s * k).toFixed(1) + 'px';
    });
  };
  var loop = function () {
    var t = scrollY; smooth += (t - smooth) * .09;
    if (Math.abs(t - smooth) < .3) smooth = t;
    render();
    if (smooth === t) { running = false; return; }
    requestAnimationFrame(loop);
  };
  addEventListener('scroll', function () { if (!running) { running = true; requestAnimationFrame(loop); } }, { passive: true });
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { measure(); smooth = scrollY; render(); }, 140); });
  var init = function () { measure(); smooth = scrollY; render(); };
  addEventListener('load', init);
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(init);
  init();
})();
