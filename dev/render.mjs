// Local preview of the After theme: renders the real Liquid with mock store data
// (mirrors the live product) into dev/preview/*.html, openable from file://.
// Usage: node dev/render.mjs
import { Liquid, Tag } from 'liquidjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const THEME = path.join(DEV, '..', 'theme');
const OUT = path.join(DEV, 'preview');
fs.mkdirSync(OUT, { recursive: true });

const engine = new Liquid({ root: [path.join(THEME, 'snippets')], partials: path.join(THEME, 'snippets'), extname: '.liquid', jsTruthy: false, strictFilters: true });

// ---------- mock data ----------
const sizes = ['S', 'M', 'XL', 'XXL'];
const left = { Black: { S: 31, M: 12, XL: 40, XXL: 47 }, White: { S: 44, M: 0, XL: 38, XXL: 50 } };
let vid = 1000;
const variants = ['Black', 'White'].flatMap((c) => sizes.map((s) => ({
  id: ++vid, title: `${c} / ${s}`, options: [c, s], option1: c, option2: s, price: 111100,
  available: left[c][s] > 0, inventory_quantity: left[c][s], inventory_management: 'shopify',
})));
const product = {
  id: 77, handle: 'the-after-chapter-01', title: 'The After. — Chapter 01', url: '/products/the-after-chapter-01', price: 111100, available: true,
  description: '', options_with_values: [{ name: 'Colors', values: ['Black', 'White'] }, { name: 'Size', values: sizes }],
  variants, selected_or_first_available_variant: variants[0], media: [], featured_image: { src: 'tee-black-front.webp' },
};
const settingsData = JSON.parse(fs.readFileSync(path.join(THEME, 'config/settings_data.json'), 'utf8')).current;
const shop = { name: 'After', money_format: '₱{{amount}}', password_message: '', url: '/' };
const routes = { root_url: '/', cart_url: '/cart', all_products_collection_url: '/collections/all', search_url: '/search' };
const cartEmpty = { item_count: 0, items: [], total_price: 0, currency: { iso_code: 'PHP' } };
const cartFull = { item_count: 2, total_price: 222200, currency: { iso_code: 'PHP' }, items: [
  { url: product.url, product, variant: variants[1], quantity: 1, final_line_price: 111100, image: { src: 'tee-black-front.webp' }, url_to_remove: '#' },
  { url: product.url, product, variant: variants[6], quantity: 1, final_line_price: 111100, image: { src: 'tee-white-front.webp' }, url_to_remove: '#' },
] };

// ---------- filters ----------
const kw = (args) => Object.fromEntries(args.filter(Array.isArray));
const fmt = (c, trim) => {
  const a = (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '₱' + (trim ? a.replace(/\.00$/, '') : a);
};
const asset = (n) => `../../theme/assets/${n}`;
engine.registerFilter('asset_url', (n) => asset(n));
engine.registerFilter('asset_img_url', (n) => asset(n));
engine.registerFilter('stylesheet_tag', (u) => `<link rel="stylesheet" href="${u}">`);
engine.registerFilter('money', (c) => fmt(+c || 0));
engine.registerFilter('money_without_trailing_zeros', (c) => fmt(+c || 0, true));
engine.registerFilter('json', (v) => JSON.stringify(v ?? null));
engine.registerFilter('handleize', (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
engine.registerFilter('image_url', (img) => (img && img.src ? asset(img.src) : ''));
engine.registerFilter('image_tag', (src, ...a) => {
  const o = kw(a); const attrs = Object.entries(o).filter(([k]) => !['widths'].includes(k)).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<img src="${src}" ${attrs}>`;
});
engine.registerFilter('format_code', (v) => v);
engine.registerFilter('t', (v) => v);

// ---------- tags ----------
const passthrough = (name, end) => engine.registerTag(name, class extends Tag {
  constructor(token, rest, liquid) {
    super(token, rest, liquid); this.tpls = [];
    const s = liquid.parser.parseStream(rest).on(`tag:${end}`, () => s.stop()).on('template', (t) => this.tpls.push(t)).on('end', () => { throw new Error(`${name} not closed`); });
    s.start();
  }
  * render(ctx, emitter) { if (name === 'paginate') yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter); }
});
['schema', 'stylesheet', 'javascript'].forEach((n) => passthrough(n, `end${n}`));
passthrough('paginate', 'endpaginate');

engine.registerTag('form', class extends Tag {
  constructor(token, rest, liquid) {
    super(token, rest, liquid); this.args = token.args; this.tpls = [];
    const s = liquid.parser.parseStream(rest).on('tag:endform', () => s.stop()).on('template', (t) => this.tpls.push(t)).on('end', () => { throw new Error('form not closed'); });
    s.start();
  }
  * render(ctx, emitter) {
    const kind = (this.args.match(/'([^']+)'/) || [])[1];
    const cls = (this.args.match(/class:\s*'([^']+)'/) || [])[1];
    const action = { product: '/cart/add', customer: '/contact#notify', storefront_password: '/password' }[kind] || '#';
    emitter.write(`<form method="post" action="${action}"${cls ? ` class="${cls}"` : ''}>`);
    ctx.push({ form: { 'posted_successfully?': false, errors: null } });
    yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter);
    ctx.pop();
    emitter.write('</form>');
  }
});

// ---------- sections ----------
const schemaOf = (file) => {
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/);
  return m ? JSON.parse(m[1]) : {};
};
const withDefaults = (defs = [], given = {}) => {
  const out = {};
  defs.forEach((d) => { if (d.id) out[d.id] = d.default ?? (d.type === 'checkbox' ? false : null); });
  Object.assign(out, given);
  for (const [k, v] of Object.entries(out)) if (v === product.handle) out[k] = product;
  return out;
};
let globals = {};
const renderSection = async (id, data) => {
  const file = path.join(THEME, 'sections', `${data.type}.liquid`);
  const schema = schemaOf(file);
  const blocks = (data.block_order || Object.keys(data.blocks || {})).map((bid) => {
    const b = data.blocks[bid];
    const def = (schema.blocks || []).find((x) => x.type === b.type) || {};
    return { id: bid, type: b.type, settings: withDefaults(def.settings, b.settings), shopify_attributes: '' };
  });
  const section = { id, settings: withDefaults(schema.settings, data.settings), blocks };
  const html = await engine.parseAndRender(fs.readFileSync(file, 'utf8'), { ...globals, section });
  return `<div id="shopify-section-${id}" class="shopify-section">${html}</div>`;
};
const renderGroup = async (name) => {
  const g = JSON.parse(fs.readFileSync(path.join(THEME, 'sections', `${name}.json`), 'utf8'));
  return (await Promise.all(g.order.map((id) => renderSection(id, g.sections[id])))).join('\n');
};
engine.registerTag('sections', class extends Tag {
  constructor(token, rest, liquid) { super(token, rest, liquid); this.name = token.args.replace(/['"\s]/g, ''); }
  async render(ctx, emitter) { emitter.write(await renderGroup(this.name)); }
});

// ---------- pages ----------
const links = [
  [/href="\/"/g, 'href="index.html"'], [/href="\/pages\/chapter-01(#[^"]*)?"/g, 'href="chapter.html$1"'], [/href="\/pages\/about"/g, 'href="about.html"'],
  [/href="\/pages\/faq"/g, 'href="faq.html"'], [/href="\/products\/the-after-chapter-01(\?[^"]*)?"/g, 'href="product.html$1"'],
  [/href="\/collections\/all"/g, 'href="collection.html"'], [/href="\/cart"/g, 'href="cart.html"'],
];
const pages = [
  ['index', 'index', {}, cartEmpty],
  ['product', 'product', { product, request: { page_type: 'product', locale: { iso_code: 'en' } } }, cartEmpty],
  ['chapter', 'page.chapter', { page: { title: 'Chapter 01' } }, cartEmpty],
  ['about', 'page.about', { page: { title: 'About' } }, cartEmpty],
  ['faq', 'page.faq', { page: { title: 'Questions' } }, cartEmpty],
  ['collection', 'collection', { collection: { title: 'All', products: [product] } }, cartEmpty],
  ['cart', 'cart', {}, cartFull],
  ['404', '404', {}, cartEmpty],
  ['search', 'search', { search: { performed: false } }, cartEmpty],
  ['password', 'password', {}, cartEmpty],
];
for (const [out, tname, extra, cart] of pages) {
  const t = JSON.parse(fs.readFileSync(path.join(THEME, 'templates', `${tname}.json`), 'utf8'));
  const [name, suffix] = tname.split('.');
  globals = {
    shop, routes, cart, settings: settingsData, product, collections: [{ title: 'All', url: '/collections/all', products_count: 1 }],
    request: { locale: { iso_code: 'en' }, page_type: name }, template: { name, suffix }, canonical_url: '#',
    page_title: extra.page?.title || (name === 'product' ? product.title : name), content_for_header: '', ...extra,
  };
  const body = (await Promise.all(t.order.map((id) => renderSection(id, t.sections[id])))).join('\n');
  const layout = fs.readFileSync(path.join(THEME, 'layout', `${t.layout || 'theme'}.liquid`), 'utf8');
  let html = await engine.parseAndRender(layout, { ...globals, content_for_layout: body });
  links.forEach(([re, to]) => { html = html.replace(re, to); });
  fs.writeFileSync(path.join(OUT, `${out}.html`), html);
  console.log('rendered', out);
}
