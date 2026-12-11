import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('../src/main.jsx');
const sections = read('../src/landing/ExecutiveSections.jsx');
const scroll = read('../src/landing/scroll.js');
const stage = read('../src/landing/hero/HeroStage.jsx');
const tree = read('../src/landing/hero/HeroTree.js');
const css = read('../src/landing.css');

test('the WebGL tree is lazy-loaded, never statically imported into the main bundle', () => {
  assert.match(stage, /import\('\.\/HeroTree\.js'\)/);
  for (const source of [main, sections, stage, scroll]) assert.doesNotMatch(source, /from ['"](?:three|\.\/HeroTree\.js|\.\/hero\/HeroTree\.js)['"]/);
  assert.ok(!fs.existsSync(new URL('../src/landing/scene', import.meta.url)), 'the old fixed scroll stage is gone');
});

test('the canvas is sized in exact device pixels so it stays sharp at fractional scaling', () => {
  assert.match(tree, /devicePixelContentBoxSize/);
  assert.match(tree, /box: 'device-pixel-content-box'/);
  assert.match(tree, /renderer\.setPixelRatio\(1\)/);
  assert.match(tree, /antialias: true/);
});

test('the tree grows once and rests: no spin, no scroll-driven motion', () => {
  assert.doesNotMatch(tree, /addEventListener\('scroll'/);
  assert.doesNotMatch(tree, /rotation\.y \+=|angle \+=|\.spin\b/);
  assert.match(tree, /Sleep when nothing changes/);
});

test('tiles are real, named buttons (HTML + SVG), not drawn in the canvas', () => {
  assert.match(stage, /<button\s+type="button"\s+className=\{`ex-tile/);
  assert.match(stage, /aria-label=\{item\.label\}/);
  assert.match(stage, /onFocus=\{\(\) => light\(index\)\}/);
  assert.match(stage, /<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">/);
  const tileCss = css.slice(css.indexOf('/* Tiles: real buttons'), css.indexOf('/* Capabilities on ink. */'));
  assert.match(tileCss, /\.ex-tile:hover,\s*\.app\.executive \.ex-tile:focus-visible \{\s*transform: translateY\(-2px\)/);
  assert.doesNotMatch(tileCss, /rotate|perspective|skew/, 'no tilt');
});

test('every tile is a shortcut to something that exists on the page', () => {
  const block = main.slice(main.indexOf('const stageTiles = ['), main.indexOf('];', main.indexOf('const stageTiles = [')));
  const mandates = [...block.matchAll(/mandate: '(client-mandate-\d+)'/g)].map((m) => m[1]);
  assert.ok(mandates.length > 0);
  for (const id of mandates) assert.match(main, new RegExp(`number: '${id.slice(-2)}'`), `${id} must exist in the mandate book`);
  for (const [, step] of block.matchAll(/capability: (\d)/g)) assert.match(sections, /id=\{`capability-tab-\$\{index\}`\}/, `tab ${step}`);
  for (const [, anchor] of block.matchAll(/anchor: '([^']+)'/g)) assert.match(sections, new RegExp(`id="${anchor}"`));
});

test('the hero tree is wide-screen only; the pinned method also needs motion allowed', () => {
  assert.match(scroll, /WIDE_QUERY = '\(min-width: 900px\)'/);
  assert.match(scroll, /STAGE_QUERY = '\(min-width: 900px\) and \(prefers-reduced-motion: no-preference\)'/);
  assert.match(main, /<HeroStage enabled=\{wide\}/);
  assert.match(main, /stage \? goToStep\(index\) : setChosenStep\(index\)/);
});

test('capabilities are ordinary tabs again (only one pinned moment on the page)', () => {
  assert.doesNotMatch(sections, /usePinnedSteps|is-pinned|data-stage/);
  assert.match(sections, /const \[activeService, setActiveService\] = useState\(0\);/);
});

test('the odometer exposes the plain value to assistive technology', () => {
  assert.match(sections, /<span className="visually-hidden">\{value\}<\/span>/);
  assert.match(sections, /aria-hidden="true" className="ex-odometer-digits"/);
});
