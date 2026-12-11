import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('../src/main.jsx');
const sections = read('../src/landing/ExecutiveSections.jsx');
const scroll = read('../src/landing/scroll.js');
const stage = read('../src/landing/hero/HeroStage.jsx');
const css = read('../src/landing.css');
const pkg = JSON.parse(read('../package.json'));

test('the hero tree is inline SVG: no WebGL, no three.js, no canvas', () => {
  assert.ok(!fs.existsSync(new URL('../src/landing/hero/HeroTree.js', import.meta.url)), 'the WebGL tree is retired');
  assert.ok(!fs.existsSync(new URL('../src/landing/scene', import.meta.url)), 'the old fixed scroll stage is gone');
  assert.ok(!('three' in (pkg.dependencies || {})), 'three.js is no longer a dependency');
  for (const source of [main, sections, stage, scroll]) assert.doesNotMatch(source, /from ['"]three['"]|<canvas|getContext\(/);
  assert.match(stage, /<svg\s+className="ex-tree-svg"/);
});

test('the tree draws on once, only when motion is allowed, and never spins or follows scroll', () => {
  assert.doesNotMatch(stage, /addEventListener\('scroll'|requestAnimationFrame/);
  const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
  assert.match(motion, /animation: ex-draw/);
  assert.match(css, /@keyframes ex-draw \{ to \{ stroke-dashoffset: 0; \} \}/);
});

test('branch labels are real, named buttons in HTML, not drawn in the SVG', () => {
  assert.match(stage, /<svg[\s\S]*?aria-hidden="true"/);
  assert.match(stage, /<button\s+type="button"\s+className="ex-tree-label"/);
  assert.match(stage, /onFocus=\{\(\) => setActive\(i\)\}/);
  assert.match(stage, /onClick=\{\(\) => onTileAction\?\.\(tile\.action\)\}/);
  const labelCss = css.slice(css.indexOf('.pub.executive .ex-tree-label {'), css.indexOf('@media (prefers-reduced-motion: no-preference)'));
  assert.doesNotMatch(labelCss, /translateY\(-2px\)|rotate|perspective|skew/, 'no hover lift, no tilt');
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

test('figures are plain sentences: no odometer or count-up', () => {
  assert.doesNotMatch(sections + main, /odometer|count-?up|\bCounter\b/);
});
