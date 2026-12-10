/* After — theme behaviour. No dependencies. Everything degrades to plain
   links and forms when this file does not run. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = (cents) => {
    const f = (window.AFTER && AFTER.moneyFormat) || '₱{{amount}}';
    const amount = (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '');
    return f.replace(/\{\{\s*amount[a-z_]*\s*\}\}/, amount);
  };

  /* ---------- header: hide on the way down, return on the way up ---------- */
  const hd = $('.hd');
  if (hd) {
    let last = scrollY;
    addEventListener('scroll', () => {
      const y = scrollY;
      hd.classList.toggle('is-scrolled', y > 40);
      hd.classList.toggle('is-hidden', y > 320 && y > last && !document.body.classList.contains('cart-open'));
      last = y;
    }, { passive: true });
  }

  /* ---------- entrances: heading, then text, then picture ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -12% 0px' });
  $$('[data-rise]').forEach((el) => io.observe(el));

  /* ---------- a slow drift on large photographs ---------- */
  const drifts = $$('[data-drift]');
  if (drifts.length && !calm) {
    let ticking = false;
    const run = () => {
      drifts.forEach((el) => {
        const r = el.parentElement.getBoundingClientRect();
        const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
        el.style.transform = `translate3d(0, ${(p * -6).toFixed(2)}%, 0) scale(1.12)`;
      });
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
    run();
  }

  /* ---------- hero: the specimen and its chapter list ---------- */
  const spec = $('.spec');
  if (spec) {
    const h1 = $('.spec__title h1', spec);
    if (h1 && !calm) {
      const text = h1.textContent;
      h1.setAttribute('aria-label', text);
      h1.innerHTML = [...text].map((c, i) => c === ' ' ? ' ' : `<span class="ch" aria-hidden="true" style="--i:${i}">${c}</span>`).join('');
    }
    requestAnimationFrame(() => spec.classList.add('is-in'));

    const stage = $('.spec__stage', spec);
    const frames = $$('img', stage);
    let at = 0, timer;
    const cycle = () => {
      if (calm || frames.length < 2) return;
      clearInterval(timer);
      timer = setInterval(() => {
        if (document.hidden || stage.dataset.state === 'sealed') return;
        frames[at].classList.remove('is-on');
        at = (at + 1) % frames.length;
        frames[at].classList.add('is-on');
      }, 5600);
    };
    cycle();

    const picks = $$('.spec__pick', spec);
    const open = $('[data-when="open"]', spec);
    const sealed = $('[data-when="sealed"]', spec);
    const fact = $('.spec__fact', spec);
    picks.forEach((b) => b.addEventListener('click', () => {
      picks.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      const isSealed = b.dataset.state === 'sealed';
      stage.dataset.state = isSealed ? 'sealed' : 'open';
      $('.spec__seal-n', stage).textContent = $('.t', b).textContent;
      fact.innerHTML = b.dataset.fact;
      open.hidden = isSealed; sealed.hidden = !isSealed;
      b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
    }));
  }

  /* ---------- details: sticky photograph, active list ---------- */
  $$('.dl').forEach((dl) => {
    const rows = $$('.dl__row', dl);
    const imgs = $$('.dl__fig img', dl);
    const activate = (row) => {
      rows.forEach((r) => r.setAttribute('aria-expanded', r === row ? 'true' : 'false'));
      const i = rows.indexOf(row);
      imgs.forEach((im, k) => im.classList.toggle('is-on', k === i));
    };
    rows.forEach((r) => {
      r.addEventListener('click', () => activate(r));
      r.addEventListener('focus', () => activate(r));
      if (matchMedia('(hover: hover)').matches) r.addEventListener('mouseenter', () => activate(r));
    });
    const mid = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && activate(e.target)), { rootMargin: '-48% 0px -48% 0px' });
    rows.forEach((r) => mid.observe(r));
  });

  /* ---------- the edition ledger: fifty marks per size ---------- */
  const ledger = (root, variant, edition) => {
    if (!root) return;
    const grid = $('.ledger__grid', root);
    const left = $('[data-left]', root);
    const note = $('.ledger__note', root);
    if (!grid.children.length) grid.innerHTML = '<i></i>'.repeat(edition);
    const tracked = variant && variant.tracked;
    const qty = tracked ? Math.max(0, Math.min(edition, variant.qty)) : null;
    const gone = tracked ? edition - qty : 0;
    [...grid.children].forEach((m, i) => {
      m.className = i < gone ? 'is-gone' : (tracked && qty > 0 && i === gone ? 'is-yours' : '');
    });
    if (!variant) { left.textContent = '—'; note.textContent = 'Choose a size to see what is left of it.'; return; }
    if (!tracked) { left.textContent = `${edition} printed`; note.textContent = `Size ${variant.size}: one run of ${edition}, never reprinted.`; return; }
    left.textContent = `${qty} of ${edition} left`;
    note.textContent = qty > 0
      ? `Size ${variant.size}. Yours would be number ${gone + 1} of ${edition}.`
      : `Size ${variant.size} is gone. It will not be printed again.`;
  };

  /* ---------- product form ---------- */
  $$('[data-product]').forEach((root) => {
    const data = JSON.parse($('script[type="application/json"]', root).textContent);
    const form = $('form[action*="/cart/add"]', root);
    const idInput = $('input[name="id"]', form);
    const btn = $('[type="submit"]', form);
    const price = $('[data-price]', root);
    const stage = $('.pd__stage, .art__fig', root.closest('.pd, .art') || document);
    const led = $('.ledger', root);
    const pick = () => {
      const chosen = $$('fieldset.opt', root).map((fs) => ($('input:checked', fs) || {}).value);
      return data.variants.find((v) => v.options.every((o, i) => o === chosen[i]));
    };
    const showColour = (colour) => {
      if (!stage) return;
      const view = ($('.pd__views [aria-pressed="true"]', stage.parentElement) || {}).dataset?.view || 'front';
      $$('img[data-colour]', stage).forEach((im) => im.classList.toggle('is-on', im.dataset.colour === colour.toLowerCase() && (im.dataset.view || 'front') === (view === 'near' ? 'front' : view)));
    };
    const update = () => {
      const v = pick();
      if (v) idInput.value = v.id;
      if (price && v) price.textContent = money(v.price);
      btn.disabled = !v || !v.available;
      btn.textContent = !v ? 'Choose a size' : v.available ? btn.dataset.label : 'This size is gone';
      const ci = data.colourIndex;
      if (v && ci > -1) showColour(v.options[ci]);
      ledger(led, v && { ...v, size: v.options[data.sizeIndex] || v.title }, data.edition);
      if (v && root.dataset.product === 'main') history.replaceState(null, '', `${location.pathname}?variant=${v.id}`);
    };
    $$('input[type="radio"]', root).forEach((r) => r.addEventListener('change', update));
    update();

    const views = $$('.pd__views button', stage ? stage.parentElement : root);
    views.forEach((b) => b.addEventListener('click', () => {
      views.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      stage.classList.toggle('is-near', b.dataset.view === 'near');
      const v = pick();
      if (v && data.colourIndex > -1) showColour(v.options[data.colourIndex]);
    }));

    form.addEventListener('submit', async (e) => {
      if (!window.fetch) return;
      e.preventDefault();
      btn.disabled = true;
      const was = btn.textContent;
      btn.textContent = 'Adding…';
      try {
        const r = await fetch('/cart/add.js', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ items: [{ id: +idInput.value, quantity: 1 }] }) });
        if (!r.ok) throw new Error((await r.json()).description || 'Could not add this size.');
        btn.textContent = 'Added to your chapter';
        await Cart.refresh(true);
        setTimeout(() => { btn.textContent = was; btn.disabled = false; }, 1600);
      } catch (err) {
        btn.textContent = was; btn.disabled = false;
        const m = $('.msg', form); if (m) m.textContent = err.message;
      }
    });
  });

  /* ---------- cart drawer ---------- */
  const Cart = {
    el: $('.cd'),
    async refresh(open) {
      try {
        const cart = await (await fetch('/cart.js', { headers: { Accept: 'application/json' } })).json();
        this.render(cart);
        if (open) this.open();
      } catch { if (open) location.href = '/cart'; }
    },
    render(cart) {
      $$('.hd__count').forEach((c) => { c.textContent = cart.item_count; c.classList.remove('is-bump'); void c.offsetWidth; c.classList.add('is-bump'); });
      if (!this.el) return;
      const body = $('.cd__body', this.el);
      const ft = $('.cd__ft', this.el);
      if (!cart.item_count) {
        body.innerHTML = $('#cd-empty').innerHTML; ft.hidden = true; return;
      }
      ft.hidden = false;
      $('[data-subtotal]', ft).textContent = money(cart.total_price);
      body.innerHTML = '<div class="lines">' + cart.items.map((it, i) => `
        <div class="line">
          ${it.image ? `<img src="${it.image.replace(/(\.[a-z]+)(\?|$)/, '_200x$1$2')}" alt="" width="96" height="96" loading="lazy">` : '<span></span>'}
          <div>
            <a class="line__t" href="${it.url}">${it.product_title}</a>
            <p class="line__v">${(it.options_with_values || []).map((o) => o.value).join(', ')}</p>
            <div class="qty"><button type="button" data-q="${i + 1}" data-to="${it.quantity - 1}" aria-label="One fewer">−</button><output>${it.quantity}</output><button type="button" data-q="${i + 1}" data-to="${it.quantity + 1}" aria-label="One more">+</button></div>
          </div>
          <div style="text-align:right"><p class="num">${money(it.final_line_price)}</p><button class="rm" type="button" data-q="${i + 1}" data-to="0">Remove</button></div>
        </div>`).join('') + '</div>';
    },
    open() {
      if (!this.el) return;
      this.last = document.activeElement;
      this.el.classList.add('is-open'); this.el.setAttribute('aria-hidden', 'false');
      document.body.classList.add('cart-open');
      $('.cd__x', this.el).focus();
    },
    close() {
      if (!this.el) return;
      this.el.classList.remove('is-open'); this.el.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('cart-open');
      if (this.last) this.last.focus();
    },
  };
  window.AfterCart = Cart;
  if (Cart.el) {
    $$('[data-cart-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); Cart.refresh(true); }));
    $$('[data-cart-close]', Cart.el).forEach((b) => b.addEventListener('click', () => Cart.close()));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && Cart.el.classList.contains('is-open')) Cart.close(); });
    Cart.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      b.disabled = true;
      const r = await fetch('/cart/change.js', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ line: +b.dataset.q, quantity: +b.dataset.to }) });
      Cart.render(await r.json());
    });
  }

  /* ---------- cart page quantity buttons ---------- */
  $$('.qty [data-step]').forEach((b) => b.addEventListener('click', () => {
    const input = b.parentElement.querySelector('input');
    input.value = Math.max(0, +input.value + +b.dataset.step);
    input.form.requestSubmit ? input.form.requestSubmit() : input.form.submit();
  }));

  /* ---------- chapter reader: progress along the top ---------- */
  const bar = $('.rd-bar');
  if (bar) {
    const story = $('.rd') || document.body;
    const set = () => {
      const r = story.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      bar.style.transform = `scaleX(${p})`;
    };
    addEventListener('scroll', set, { passive: true }); set();
  }
})();
