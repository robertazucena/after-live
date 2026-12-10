/* ============================================================
   AFTER — theme.js
   Ported from the original static site to run on Shopify.
   Only the commerce logic changed (cart + checkout now talk to
   Shopify's real Cart AJAX API). Animations, tabs, the FAQ
   accordion, parallax, etc. are untouched from the original.
   ============================================================ */

/* ============ SHARED: CART (runs on every page) ============ */
(function(){
  "use strict";

  var cartOpenBtn     = document.getElementById('cartOpenBtn');
  var footerCartLink2 = document.getElementById('footerCartLink2');
  var mobileCartLink  = document.getElementById('mobileCartLink');
  var cartCloseBtn    = document.getElementById('cartCloseBtn');
  var overlay          = document.getElementById('overlay');
  var drawer            = document.getElementById('cartDrawer');
  var cartCountEl       = document.getElementById('cartCount');
  var cartItemsEl       = document.getElementById('cartItems');
  var cartFootEl        = document.getElementById('cartFoot');
  var cartItemCountEl   = document.getElementById('cartItemCount');
  var checkoutBtn       = document.getElementById('checkoutBtn');
  var mobileMenu        = document.getElementById('mobileMenu');

  function openCart(){ if(drawer) drawer.classList.add('open'); if(overlay) overlay.classList.add('show'); }
  function closeCart(){ if(drawer) drawer.classList.remove('open'); if(overlay) overlay.classList.remove('show'); }

  if(cartOpenBtn) cartOpenBtn.addEventListener('click', openCart);
  if(footerCartLink2) footerCartLink2.addEventListener('click', function(ev){ ev.preventDefault(); openCart(); });
  if(mobileCartLink) mobileCartLink.addEventListener('click', function(ev){
    ev.preventDefault();
    if(mobileMenu) mobileMenu.classList.remove('open');
    openCart();
  });
  if(cartCloseBtn) cartCloseBtn.addEventListener('click', closeCart);
  if(overlay) overlay.addEventListener('click', closeCart);

  /* Real Shopify checkout — hosted, PCI-compliant, handles PayMongo */
  if(checkoutBtn) checkoutBtn.addEventListener('click', function(){
    window.location.href = '/checkout';
  });

  function money(cents, currency){
    try { return new Intl.NumberFormat('en-PH', {style:'currency', currency: currency || 'PHP'}).format(cents / 100); }
    catch(e){ return '₱' + (cents / 100).toFixed(2); }
  }

  function renderCart(cartData){
    if(!cartCountEl) return; /* cart markup not on this page */
    cartCountEl.textContent = cartData.item_count;
    if(cartItemCountEl) cartItemCountEl.textContent = cartData.item_count;
    var subEl = document.getElementById('cartSubtotal');
    if(subEl) subEl.textContent = money(cartData.total_price, cartData.currency);

    if(cartData.item_count === 0){
      cartItemsEl.innerHTML = '<div class="cart-empty">Nothing owned yet.<br>The story is still just a story.</div>';
      if(cartFootEl) cartFootEl.style.display = 'none';
      return;
    }
    if(cartFootEl) cartFootEl.style.display = 'block';

    cartItemsEl.innerHTML = '';
    cartData.items.forEach(function(item){
      var row = document.createElement('div');
      row.className = 'cart-item';
      var price = money(item.final_line_price, cartData.currency);
      var qty = item.quantity > 1 ? ' × ' + item.quantity : '';
      row.innerHTML =
        '<div class="thumb">' + (item.image ? '<img src="' + item.image + '" alt="' + item.product_title + '">' : '') + '</div>' +
        '<div class="ci-info">' +
          '<div class="t1">' + item.product_title + '</div>' +
          '<div class="t2">' + item.variant_title + qty + ' · ' + price + '</div>' +
        '</div>' +
        '<button class="remove" data-key="' + item.key + '">Remove</button>';
      cartItemsEl.appendChild(row);
    });
    cartItemsEl.querySelectorAll('.remove').forEach(function(btn){
      btn.addEventListener('click', function(){
        changeItem(btn.getAttribute('data-key'), 0);
      });
    });
  }

  function fetchCart(){
    return fetch('/cart.js', {headers:{'Accept':'application/json'}})
      .then(function(r){ return r.json(); })
      .then(function(data){ renderCart(data); return data; });
  }

  function addToCart(variantId, quantity){
    return fetch('/cart/add.js', {
      method: 'POST',
      headers: {'Content-Type':'application/json', 'Accept':'application/json'},
      body: JSON.stringify({ items: [{ id: variantId, quantity: quantity || 1 }] })
    }).then(function(r){
      if(!r.ok){ return r.json().then(function(err){ throw err; }); }
      return r.json();
    }).then(function(added){
      return fetchCart().then(function(){ return added; });
    });
  }

  function changeItem(key, quantity){
    return fetch('/cart/change.js', {
      method: 'POST',
      headers: {'Content-Type':'application/json', 'Accept':'application/json'},
      body: JSON.stringify({ id: key, quantity: quantity })
    }).then(function(r){ return r.json(); }).then(renderCart);
  }

  /* Populate the drawer with whatever's already in the cart on page load
     — this also means the cart now correctly persists across pages,
     which the original localStorage-free version didn't do. */
  fetchCart();

  window.AfterCart = { open: openCart, close: closeCart, add: addToCart, refresh: fetchCart };
})();


/* ============ stock pages (product, cart, collection, search, 404, ...) ============
   The story pages below run their own preloader, nav and menu code. Every other
   page uses the same layout, so give it the same basics here; otherwise the
   preloader never lifts. */
(function(){
  "use strict";
  if (!document.body.classList.contains('ax-stock')) return;
  var pre = document.getElementById('preloader');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lift(){ if (pre) pre.classList.add('hide'); }
  if (document.readyState === 'complete') setTimeout(lift, reduceMotion ? 0 : 600);
  else window.addEventListener('load', function(){ setTimeout(lift, reduceMotion ? 0 : 600); });
  setTimeout(lift, 4000); /* never leave the page covered if a slow asset holds up load */

  var nav = document.getElementById('siteNav');
  if (nav) {
    var onScrollNav = function(){ nav.classList.toggle('scrolled', window.scrollY > 40); };
    document.addEventListener('scroll', onScrollNav, {passive:true});
    onScrollNav();
  }
  /* Horizon's product form adds to cart on its own; when it does, refresh
     After's cart count and open its drawer so the add is confirmed. The event
     fires as the request starts, so re-read the cart once it has settled. */
  document.addEventListener('shopify:cart:lines-update', function(e){
    if (!window.AfterCart || (e.action && e.action !== 'add')) return;
    var before = Number((document.getElementById('cartCount') || {}).textContent) || 0;
    var tries = 0;
    (function check(){
      window.AfterCart.refresh().then(function(cart){
        if (cart.item_count > before || ++tries >= 6) { if (cart.item_count > before) window.AfterCart.open(); }
        else setTimeout(check, 400);
      });
    })();
  });

  var menu = document.getElementById('mobileMenu');
  var burger = document.getElementById('burgerBtn');
  var close = document.getElementById('menuClose');
  if (menu && burger && close) {
    burger.addEventListener('click', function(){ menu.classList.add('open'); });
    close.addEventListener('click', function(){ menu.classList.remove('open'); });
    menu.querySelectorAll('a').forEach(function(a){
      a.addEventListener('click', function(){ if (a.id !== 'mobileCartLink') menu.classList.remove('open'); });
    });
  }
})();


/* ============ index.liquid (homepage) ============ */
(function(){
  "use strict";
  if (!document.getElementById('atmosCanvas')) return; /* only run on the homepage */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- PRELOADER ---------- */
  window.addEventListener('load', function(){
    setTimeout(function(){ document.getElementById('preloader').classList.add('hide'); }, 1500);
  });

  /* ---------- NAV SCROLL STATE ---------- */
  var nav = document.getElementById('siteNav');
  function onScrollNav(){
    if(window.scrollY > 40){ nav.classList.add('scrolled'); } else { nav.classList.remove('scrolled'); }
  }
  document.addEventListener('scroll', onScrollNav, {passive:true});
  onScrollNav();

  /* ---------- PARALLAX ---------- */
  if(!reduceMotion){
    var heroCanvasEl = document.getElementById('atmosCanvas');
    var heroTopEl = document.querySelector('.hero-top');
    var parallaxImgs = Array.prototype.slice.call(document.querySelectorAll('.parallax-img'));
    var vh = window.innerHeight;
    var pTicking = false;
    function updateParallax(){
      var y = window.scrollY;
      if(heroCanvasEl && y < vh * 1.4){ heroCanvasEl.style.transform = 'translateY(' + (y * 0.12) + 'px)'; }
      if(heroTopEl && y < vh * 1.4){ heroTopEl.style.transform = 'translateY(' + (y * -0.14) + 'px)'; }
      parallaxImgs.forEach(function(img){
        var rect = img.parentElement.getBoundingClientRect();
        if(rect.bottom < -200 || rect.top > vh + 200) return;
        var speed = parseFloat(img.getAttribute('data-parallax-speed')) || 0.15;
        var delta = (rect.top + rect.height / 2 - vh / 2) * speed;
        img.style.transform = 'translateY(' + delta + 'px)';
      });
      pTicking = false;
    }
    function onScrollParallax(){
      if(!pTicking){ requestAnimationFrame(updateParallax); pTicking = true; }
    }
    window.addEventListener('scroll', onScrollParallax, {passive:true});
    window.addEventListener('resize', function(){ vh = window.innerHeight; updateParallax(); }, {passive:true});
    updateParallax();
  }

  /* ---------- MOBILE MENU ---------- */
  var burger = document.getElementById('burgerBtn');
  var menu = document.getElementById('mobileMenu');
  document.getElementById('menuClose').addEventListener('click', function(){ menu.classList.remove('open'); });
  burger.addEventListener('click', function(){ menu.classList.add('open'); });
  menu.querySelectorAll('a').forEach(function(a){
    a.addEventListener('click', function(ev){
      if(a.id==='mobileCartLink'){ /* handled by the shared cart module */ }
      else { menu.classList.remove('open'); }
    });
  });

  /* ---------- REVEAL ON SCROLL ---------- */
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); } });
  }, {threshold:0.2, rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('.reveal').forEach(function(el){ io.observe(el); });

  /* ---------- AFTER TRAIL (signature motion) ---------- */
  var lagged = window.scrollY;
  var afterEls = [document.getElementById('afterWord')];
  afterEls.forEach(function(el){
    if(!el) return;
    var t = document.createElement('span');
    t.className = 'trail';
    t.textContent = el.textContent;
    t.setAttribute('aria-hidden','true');
    el.appendChild(t);
  });
  function raf(){
    var current = window.scrollY;
    lagged += (current - lagged) * 0.08;
    var diff = current - lagged;
    if(!reduceMotion){
      afterEls.forEach(function(el){
        if(!el) return;
        var trail = el.querySelector('.trail');
        if(!trail) return;
        var stretch = 1 + Math.min(Math.abs(diff)/40, 0.5);
        trail.style.transform = 'translateY(' + (diff*0.9) + 'px) scaleY(' + stretch + ')';
        trail.style.opacity = Math.min(Math.abs(diff)/70, 0.35);
      });
    }
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

  /* ---------- ATMOSPHERE CANVAS (hero) ---------- */
  var canvas = document.getElementById('atmosCanvas');
  var ctx = canvas.getContext('2d');
  var W,H,dpr;
  function resize(){
    dpr = Math.min(window.devicePixelRatio||1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W*dpr; canvas.height = H*dpr;
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  window.addEventListener('resize', resize);
  resize();
  var blobs = [
    {x:.25,y:.35,r:.34,c:'46,65,87',dx:.00012,dy:.00009,phase:0},
    {x:.72,y:.22,r:.28,c:'222,222,222',dx:-.00010,dy:.00013,phase:2},
    {x:.55,y:.68,r:.3,c:'46,65,87',dx:.00008,dy:-.00011,phase:4}
  ];
  var t0 = performance.now();
  function drawAtmos(now){
    var t = (now - t0)/1000;
    ctx.clearRect(0,0,W,H);
    blobs.forEach(function(b){
      var cx = (b.x + Math.sin(t*0.06+b.phase)*0.06) * W;
      var cy = (b.y + Math.cos(t*0.05+b.phase)*0.05) * H;
      var r = b.r * Math.max(W,H);
      var grad = ctx.createRadialGradient(cx,cy,0,cx,cy,r);
      grad.addColorStop(0,'rgba('+b.c+',0.10)');
      grad.addColorStop(1,'rgba('+b.c+',0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill();
    });
    if(!reduceMotion){ requestAnimationFrame(drawAtmos); }
  }
  requestAnimationFrame(drawAtmos);

  /* ---------- TEE VIEW TABS ---------- */
  var teeTabs = document.querySelectorAll('#teeTabs button');
  var teePhotoFront = document.getElementById('teePhotoFront');
  var teePhotoBack = document.getElementById('teePhotoBack');
  var teeCaption = document.getElementById('teeCaption');
  var teeCurrentView = 'front';
  var teePhotos = window.AFTER_IMAGES || {
    black: { front: teePhotoFront.getAttribute('src'), back: teePhotoBack.getAttribute('src') },
    white: { front: teePhotoFront.getAttribute('src'), back: teePhotoBack.getAttribute('src') }
  };
  function applyTeeColor(colorKey){
    var set = teePhotos[colorKey] || teePhotos.black;
    teePhotoFront.src = set.front;
    teePhotoBack.src = set.back;
  }
  var captions = {
    front:'Front — the mark, screen-printed once',
    back:'Back — the horizon mark, printed low',
    detail:'Detail — ink sits slightly raised on heavyweight cotton'
  };
  teeTabs.forEach(function(btn){
    btn.addEventListener('click', function(){
      teeTabs.forEach(function(b){ b.classList.remove('active'); });
      btn.classList.add('active');
      var view = btn.getAttribute('data-view');
      if(view === 'detail'){
        teePhotoFront.classList.toggle('zoomed', teeCurrentView === 'front');
        teePhotoBack.classList.toggle('zoomed', teeCurrentView === 'back');
      } else {
        teeCurrentView = view;
        teePhotoFront.classList.remove('zoomed');
        teePhotoBack.classList.remove('zoomed');
        teePhotoFront.classList.toggle('active', view === 'front');
        teePhotoBack.classList.toggle('active', view === 'back');
      }
      teeCaption.textContent = captions[view] || '';
    });
  });

  /* ---------- SIZE GUIDE TOOLTIP ---------- */
  var sizeTable = document.getElementById('sizeTable');
  var sizeGuideBtn = document.getElementById('sizeGuideBtn');
  sizeGuideBtn.addEventListener('click', function(ev){
    ev.stopPropagation();
    sizeTable.classList.toggle('show');
  });
  document.addEventListener('click', function(ev){
    if(sizeTable.classList.contains('show') && !sizeTable.contains(ev.target) && ev.target !== sizeGuideBtn){
      sizeTable.classList.remove('show');
    }
  });
  document.addEventListener('keydown', function(ev){
    if(ev.key === 'Escape') sizeTable.classList.remove('show');
  });

  /* ---------- CHAPTERS ARCHIVE (Chapter 01 available, 2-4 still sealed) ---------- */
  var chapterMarkSVG = document.getElementById('chapterMarkTemplate') ? document.getElementById('chapterMarkTemplate').innerHTML : '';
  var chapterData = [
    { number:'01', keyword:'The After.', teaser:'What remains once the noise is gone.', status:'available', mark:chapterMarkSVG, href:'/pages/chapter-01' },
    { number:'02', keyword:'Anchor', teaser:'The one before this. Not yet ready to be seen.', status:'sealed' },
    { number:'03', keyword:'Distance', teaser:'A place, maybe. Or a decision that felt like one.', status:'sealed' },
    { number:'04', keyword:'Return', teaser:'Still being written by someone who lived it.', status:'sealed' }
  ];
  var archiveGrid = document.getElementById('archiveGrid');
  function renderArchiveGrid(){
    archiveGrid.innerHTML = '';
    chapterData.forEach(function(ch, idx){
      var card = document.createElement('div');
      var delayClass = idx > 0 ? ' d' + Math.min(idx, 6) : '';
      card.className = 'chapter-card reveal' + delayClass + ' ' + (ch.status==='available' ? 'available' : 'locked');
      card.innerHTML =
        '<div class="cheader"><div class="cnum">Chapter ' + ch.number + '</div></div>' +
        '<div class="cbody">' +
          (ch.mark ? '<div class="cmark">' + ch.mark + '</div>' : '') +
          '<div class="ctext">' +
            '<div class="ckeyword"' + (ch.status!=='available' ? ' aria-label="Chapter sealed"' : '') + '>' + ch.keyword + '</div>' +
            '<div class="cteaser">' + ch.teaser + '</div>' +
            '<div class="cstatus" style="margin-top:.6rem;">' + (ch.status==='available' ? 'Read the chapter →' : 'Sealed') + '</div>' +
          '</div>' +
        '</div>';
      if(ch.status==='available' && ch.href){
        card.addEventListener('click', function(){ window.location.href = ch.href; });
      }
      archiveGrid.appendChild(card);
      io.observe(card);
    });
  }
  renderArchiveGrid();

  /* ---------- PRODUCT: real Shopify variants ---------- */
  var productData = window.AFTER_PRODUCT || { variants: [] };
  /* Normalize whatever size wording is in the admin (Small, Extra Large, 2XL, etc.)
     to the abbreviations this UI uses, so it doesn't break if the wording changes. */
  var SIZE_ALIASES = {
    's':'S','small':'S',
    'm':'M','medium':'M',
    'l':'L','large':'L',
    'xl':'XL','extra large':'XL','x-large':'XL','xlarge':'XL',
    'xxl':'XXL','2xl':'XXL','double extra large':'XXL','double x-large':'XXL','xx-large':'XXL'
  };
  function normalizeSize(raw){
    if(!raw) return raw;
    var key = String(raw).trim().toLowerCase();
    return SIZE_ALIASES[key] || raw;
  }
  productData.variants.forEach(function(v){
    v.color = v.color ? String(v.color).trim() : v.color;
    v.size = normalizeSize(v.size);
  });
  var sizesOrder = ['S','M','L','XL','XXL'];

  var colorGrid = document.getElementById('colorGrid');
  var selectedColorLabel = document.getElementById('selectedColorLabel');
  var currentColor = null;
  var colorOptions = [{ key:'black', label:'Black' }, { key:'white', label:'White' }];

  var sizeGrid = document.getElementById('sizeGrid');
  var selectedSizeLabel = document.getElementById('selectedSizeLabel');
  var inventoryLine = document.getElementById('inventoryLine');
  var ownBtn = document.getElementById('ownBtn');
  var ownBtnLabel = ownBtn.querySelector('.btn-label');
  var ownBtnDefaultLabel = ownBtnLabel.textContent;
  var addedNote = document.getElementById('addedNote');
  var cartOpenBtn = document.getElementById('cartOpenBtn');
  var currentSize = null;

  function retrigger(el, cls, duration){
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function(){ el.classList.remove(cls); }, duration);
  }

  function findVariant(colorLabel, sizeLabel){
    var match = null;
    productData.variants.forEach(function(v){
      if(v.color === colorLabel && v.size === sizeLabel) match = v;
    });
    return match;
  }

  function updateInventoryLine(){
    var v = currentColor && currentSize ? findVariant(currentColor.label, currentSize.s) : null;
    if(!v){ inventoryLine.innerHTML = ''; return; }
    var startingEdition = 50; /* bar denominator — set your real per-size starting count here if different */
    var pct = Math.max(0, Math.min(100, Math.round((v.inventory_quantity / startingEdition) * 100)));
    inventoryLine.innerHTML = (v.available ? v.inventory_quantity + ' remaining' : 'Sold out') +
      '<span class="inventory-bar"><i style="width:' + pct + '%"></i></span>';
  }

  function updateOwnBtnState(){
    var v = currentColor && currentSize ? findVariant(currentColor.label, currentSize.s) : null;
    ownBtn.disabled = !(v && v.available);
  }

  colorOptions.forEach(function(c){
    var b = document.createElement('button');
    b.className = 'color-btn';
    b.setAttribute('data-color', c.key);
    b.innerHTML = '<span class="swatch"></span>' + c.label;
    b.addEventListener('click', function(){
      colorGrid.querySelectorAll('.color-btn').forEach(function(x){ x.classList.remove('selected'); });
      b.classList.add('selected');
      currentColor = c;
      selectedColorLabel.textContent = c.label;
      applyTeeColor(c.key);
      updateInventoryLine();
      updateOwnBtnState();
    });
    colorGrid.appendChild(b);
  });

  sizesOrder.forEach(function(s){
    var b = document.createElement('button');
    b.className = 'size-btn';
    b.textContent = s;
    b.addEventListener('click', function(){
      sizeGrid.querySelectorAll('.size-btn').forEach(function(x){ x.classList.remove('selected'); });
      b.classList.add('selected');
      currentSize = { s: s };
      selectedSizeLabel.textContent = s;
      updateInventoryLine();
      updateOwnBtnState();
    });
    sizeGrid.appendChild(b);
  });

  ownBtn.addEventListener('click', function(){
    var v = currentColor && currentSize ? findVariant(currentColor.label, currentSize.s) : null;
    if(!v || !v.available) return;
    ownBtn.disabled = true;

    window.AfterCart.add(v.id, 1).then(function(){
      ownBtnLabel.textContent = 'Added ✓';
      retrigger(ownBtn, 'is-added', 550);
      retrigger(cartOpenBtn, 'just-added', 550);
      addedNote.classList.add('show');
      clearTimeout(addedNote._hideTimer);
      addedNote._hideTimer = setTimeout(function(){ addedNote.classList.remove('show'); }, 2200);
      setTimeout(function(){ ownBtnLabel.textContent = ownBtnDefaultLabel; }, 1400);
      ownBtn.classList.add('icon-success');
      clearTimeout(ownBtn._iconTimer);
      ownBtn._iconTimer = setTimeout(function(){ ownBtn.classList.remove('icon-success'); }, 5000);

      /* refresh remaining-inventory display from the server's live count */
      window.AfterCart.refresh();
      setTimeout(function(){ ownBtn.disabled = false; updateOwnBtnState(); }, 1400);
    }).catch(function(){
      ownBtn.disabled = false;
      alert('Sorry — that size just sold out.');
      updateOwnBtnState();
    });
  });

  /* ---------- FAQ ACCORDION ---------- */
  document.querySelectorAll('.faq-item').forEach(function(item){
    var q = item.querySelector('.faq-q');
    var a = item.querySelector('.faq-a');
    q.addEventListener('click', function(){
      var isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item.open').forEach(function(o){
        o.classList.remove('open');
        o.querySelector('.faq-a').style.maxHeight = null;
      });
      if(!isOpen){
        item.classList.add('open');
        a.style.maxHeight = a.scrollHeight + 'px';
      }
    });
  });

  /* ---------- NEWSLETTER ----------
     Wired to Shopify's customer list via the standard newsletter form
     action in the template — this just shows the confirmation note
     after a normal form submit redirects back with ?customer_posted=true. */
  var nlNote = document.getElementById('nlNote');
  if(window.location.search.indexOf('customer_posted=true') !== -1){
    nlNote.classList.add('show');
  }

})();


/* ============ page.about.liquid ============ */
(function(){
  if (!document.querySelector('.about-page-head, main.ab')) return; /* only run on the About page */
  /* questions: one open at a time */
  document.querySelectorAll('main.ab .faq-item').forEach(function(item){
    var q = item.querySelector('.faq-q'), a = item.querySelector('.faq-a');
    q.addEventListener('click', function(){
      var isOpen = item.classList.contains('open');
      document.querySelectorAll('main.ab .faq-item.open').forEach(function(o){
        o.classList.remove('open'); o.querySelector('.faq-a').style.maxHeight = null; o.querySelector('.faq-q').setAttribute('aria-expanded','false');
      });
      if(!isOpen){ item.classList.add('open'); a.style.maxHeight = a.scrollHeight + 'px'; q.setAttribute('aria-expanded','true'); }
    });
  });

  setTimeout(function(){ document.getElementById('preloader').classList.add('hide'); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 2100);

  var nav = document.getElementById('siteNav');
  function onScrollNav(){ nav.classList.toggle('scrolled', window.scrollY > 40); }
  document.addEventListener('scroll', onScrollNav, {passive:true});
  onScrollNav();

  var menu = document.getElementById('mobileMenu');
  var burger = document.getElementById('burgerBtn');
  document.getElementById('menuClose').addEventListener('click', function(){ menu.classList.remove('open'); });
  burger.addEventListener('click', function(){ menu.classList.add('open'); });
  menu.querySelectorAll('a').forEach(function(a){
    a.addEventListener('click', function(){ if(a.id !== 'mobileCartLink') menu.classList.remove('open'); });
  });

  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); } });
  }, {threshold:.15});
  document.querySelectorAll('.reveal').forEach(function(el){ io.observe(el); });

  /* cart drawer open/close/checkout is handled by the shared module above */
})();


/* ============ page.chapter-01.liquid ============ */
(function(){
  if (!document.querySelector('.pg-cover')) return; /* only run on the Chapter 01 page */

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.addEventListener('load', function(){
    setTimeout(function(){ document.getElementById('preloader').classList.add('hide'); }, 1500);
  });

  var nav = document.getElementById('siteNav');
  function onScrollNav(){
    if(window.scrollY > 40){ nav.classList.add('scrolled'); } else { nav.classList.remove('scrolled'); }
  }
  document.addEventListener('scroll', onScrollNav, {passive:true});
  onScrollNav();

  var menu = document.getElementById('mobileMenu');
  var burger = document.getElementById('burgerBtn');
  document.getElementById('menuClose').addEventListener('click', function(){ menu.classList.remove('open'); });
  burger.addEventListener('click', function(){ menu.classList.add('open'); });
  menu.querySelectorAll('a').forEach(function(a){
    a.addEventListener('click', function(){ if(a.id !== 'mobileCartLink') menu.classList.remove('open'); });
  });

  /* parallax: handled by the smooth module at the end of this file */

  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); } });
  }, {threshold:0.2, rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('.reveal').forEach(function(el){ io.observe(el); });

  var storyPages = document.querySelectorAll('.story-pg');
  var progressEl = document.getElementById('storyProgress');
  var dots = progressEl.querySelectorAll('.dot');
  var countEl = document.getElementById('storyCount');
  var storyEl = document.getElementById('story-start');
  var totalPages = storyPages.length;

  var pio = new IntersectionObserver(function(entries){
    entries.forEach(function(e){
      if(e.isIntersecting){
        var idx = Array.prototype.indexOf.call(storyPages, e.target);
        dots.forEach(function(d,i){ d.classList.toggle('active', i===idx); });
        countEl.textContent = String(idx+1).padStart(2,'0') + '/' + String(totalPages).padStart(2,'0');
      }
    });
  }, {threshold:0.55});
  storyPages.forEach(function(p){ pio.observe(p); });

  new IntersectionObserver(function(entries){
    entries.forEach(function(e){ progressEl.classList.toggle('show', e.isIntersecting); });
  }, {threshold:0.02}).observe(storyEl);

  var wordBefore = document.getElementById('wordBefore');
  if(wordBefore){
    var swapped = false;
    var bt = document.querySelector('.pg-beforethen');
    if(bt){
      new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          if(e.isIntersecting && !swapped){
            swapped = true;
            setTimeout(function(){
              wordBefore.style.transition = 'opacity .8s ease, transform .8s ease';
              wordBefore.style.opacity = '0';
              wordBefore.style.transform = 'translate(0,calc(-50% - 12px))';
              setTimeout(function(){
                wordBefore.textContent = 'Then';
                wordBefore.style.opacity = '1';
                wordBefore.style.transform = 'translate(0,-50%)';
              }, 460);
            }, 850);
          }
        });
      }, {threshold:0.6}).observe(bt);
    }
  }

  /* cart drawer open/close/checkout is handled by the shared module above */
})();

/* ============ Read + About: one smoothed parallax ============
   Same engine as the home story: scroll is eased (lerp), positions are cached,
   and layers move with the `translate` / `scale` properties so they never fight
   the reveal transforms. Nothing moves under prefers-reduced-motion. */
(function(){
  var d = document;
  if (!d.querySelector('.pg-cover, .about-page-head')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var L = [];
  function add(sel, speed, zoom){
    d.querySelectorAll(sel).forEach(function(el){
      var s = el.hasAttribute('data-parallax-speed') ? -parseFloat(el.getAttribute('data-parallax-speed')) : speed;
      if (zoom) { el.style.scale = String(zoom); if (el.parentElement) el.parentElement.style.overflow = 'hidden'; }
      el.style.transform = el.classList.contains('parallax-img') ? 'none' : el.style.transform;
      L.push({ el: el, s: s, y: 0, h: 0 });
    });
  }
  /* pictures drift inside their frames, words float a little against them */
  add('.parallax-img', -.15);
  add('.pg-open-visual img', -.08, 1.1);
  add('.artifact-trans-frame img', -.1, 1.14);
  add('.about-plate img', -.1, 1.14);
  add('.cover-inner', .18);
  add('.about-headline', .06);
  add('.artifact-trans-text', .05);
  add('.about-stats', -.04);
  /* moodboard prints drift at their own speeds, like loose paper */
  [-.05,.07,-.03,.09,.04,-.06,.06,-.08].forEach(function(sp,i){ add('.moodboard figure:nth-child('+(i+1)+')', sp); });
  if (!L.length) return;
  var vh = innerHeight, k = 1;
  function measure(){
    vh = innerHeight; k = innerWidth <= 760 ? .5 : 1;
    L.forEach(function(l){
      l.el.style.translate = 'none';
      var r = l.el.getBoundingClientRect(); l.y = r.top + scrollY; l.h = r.height;
    });
    render();
  }
  var smooth = scrollY, run = false;
  function render(){
    L.forEach(function(l){
      var c = l.y + l.h / 2 - (smooth + vh / 2);
      if (Math.abs(c) > vh * 1.5 + l.h) return;
      l.el.style.translate = '0 ' + (c * l.s * k).toFixed(2) + 'px';
    });
  }
  function loop(){
    var t = scrollY; smooth += (t - smooth) * .12;
    if (Math.abs(t - smooth) < .2) smooth = t;
    render();
    if (smooth === t) { run = false; return; }
    requestAnimationFrame(loop);
  }
  addEventListener('scroll', function(){ if (!run) { run = true; requestAnimationFrame(loop); } }, { passive: true });
  var rt; addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(function(){ smooth = scrollY; measure(); }, 140); });
  addEventListener('load', measure);
  measure();
})();
