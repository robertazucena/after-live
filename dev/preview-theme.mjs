// Local preview of the store's own theme (original/ and improved/), openable from file://.
// Renders layout/theme.liquid around the three custom pages with mock store data.
// Usage: node dev/preview-theme.mjs   ->  dev/preview-original/*.html, dev/preview-improved/*.html
import { Liquid, Tag } from 'liquidjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(DEV, '..');

// mock product mirroring the live store: Colors (Black/White) x Size (S/M/XL/XXL), ₱1,111
const sizes = ['S', 'M', 'XL', 'XXL'];
const left = { Black: { S: 31, M: 12, XL: 40, XXL: 47 }, White: { S: 44, M: 0, XL: 38, XXL: 50 } };
let vid = 1000;
const variants = ['Black', 'White'].flatMap((c) => sizes.map((s) => ({
  id: ++vid, title: `${c} / ${s}`, option1: c, option2: s, price: 111100,
  available: left[c][s] > 0, inventory_quantity: left[c][s],
})));
const product = { id: 77, handle: 'the-after-chapter-01', title: 'The After. — Chapter 01', options: ['Colors', 'Size'], variants };

const pages = [
  ['index', 'index.liquid', 'After'],
  ['chapter-01', 'page.chapter-01.liquid', 'Chapter 01'],
  ['about', 'page.about.liquid', 'About'],
];
const links = [
  [/href="\/pages\/chapter-01"/g, 'href="chapter-01.html"'],
  [/href="\/pages\/about(#[^"]*)?"/g, 'href="about.html$1"'],
  [/href="\/#/g, 'href="index.html#'],
  [/href="\/"/g, 'href="index.html"'],
];

for (const name of ['original', 'improved', 'redesign']) {
  const THEME = path.join(ROOT, name);
  const OUT = path.join(DEV, `preview-${name}`);
  fs.mkdirSync(OUT, { recursive: true });
  const engine = new Liquid({ root: [path.join(THEME, 'snippets')], extname: '.liquid' });
  engine.registerFilter('asset_url', (n) => `../../${name}/assets/${n}`);
  engine.registerFilter('stylesheet_tag', (u) => `<link rel="stylesheet" href="${u}">`);
  engine.registerFilter('script_tag', (u) => `<script src="${u}"></script>`);
  engine.registerFilter('json', (v) => JSON.stringify(v ?? null));
  engine.registerTag('form', class extends Tag {
    constructor(token, rest, liquid) {
      super(token, rest, liquid); this.tpls = [];
      const s = liquid.parser.parseStream(rest).on('tag:endform', () => s.stop()).on('template', (t) => this.tpls.push(t)).on('end', () => { throw new Error('form not closed'); });
      s.start();
    }
    * render(ctx, emitter) {
      emitter.write('<form method="post" action="#" onsubmit="return false">');
      yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter);
      emitter.write('</form>');
    }
  });
  const layout = fs.readFileSync(path.join(THEME, 'layout', 'theme.liquid'), 'utf8');
  for (const [out, file, title] of pages) {
    const ctx = {
      template: { name: file.replace('.liquid', '').split('.')[0], suffix: file.replace('.liquid', '').split('.')[1] || null },
      all_products: { 'the-after-chapter-01': product }, routes: { root_url: '/' },
      cart: { item_count: 0 }, shop: { name: 'After' }, page_title: title, content_for_header: '',
    };
    const body = await engine.parseAndRender(fs.readFileSync(path.join(THEME, 'templates', file), 'utf8'), ctx);
    let html = await engine.parseAndRender(layout, { ...ctx, content_for_layout: body });
    links.forEach(([re, to]) => { html = html.replace(re, to); });
    fs.writeFileSync(path.join(OUT, `${out}.html`), html);
  }
  console.log('rendered', name);
}
