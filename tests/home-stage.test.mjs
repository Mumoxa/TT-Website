import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('../src/main.jsx');
const sections = read('../src/landing/ExecutiveSections.jsx');
const stage = read('../src/landing/scene/stage.jsx');
const scene = read('../src/landing/scene/TreeScene.js');
const css = read('../src/landing.css');

test('the WebGL scene is lazy-loaded, never statically imported into the main bundle', () => {
  assert.match(stage, /import\('\.\/TreeScene\.js'\)/);
  for (const source of [main, sections, stage]) assert.doesNotMatch(source, /from ['"](?:three|\.\/TreeScene\.js|\.\/scene\/TreeScene\.js)['"]/);
});

test('stage mode is gated on wide screens and no reduced-motion preference', () => {
  assert.match(stage, /\(min-width: 900px\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(main, /<SceneStage enabled=\{stage\}/);
});

test('pinned sections keep real controls: capability tabs and method step buttons', () => {
  assert.match(sections, /data-stage-steps="cap0,cap1,cap2,cap3"/);
  assert.match(main, /data-stage-steps="app0,app1,app2,app3"/);
  assert.match(sections, /stage \? goToService\(index\) : setChosenService\(index\)/);
  assert.match(main, /stage \? goToStep\(index\) : setChosenStep\(index\)/);
});

test('every stage state referenced by the markup exists in the scene', () => {
  const keys = [...(main + sections).matchAll(/data-stage(?:-steps)?="([^"]+)"/g)].flatMap((m) => m[1].split(','));
  for (const key of keys) assert.match(scene, new RegExp(`\\b${key}: compile\\(`), `missing scene state ${key}`);
});

test('the odometer exposes the plain value to assistive technology', () => {
  assert.match(sections, /<span className="visually-hidden">\{value\}<\/span>/);
  assert.match(sections, /aria-hidden="true" className="ex-odometer-digits"/);
});

test('the decorative canvas and wordmark are hidden from assistive technology', () => {
  assert.match(stage, /className=\{`tt-stage[^`]*`\} aria-hidden="true"/);
  assert.match(sections, /className="ex-footer-wordmark" aria-hidden="true"/);
  assert.match(css, /\.tt-stage \{[^}]*pointer-events: none/);
});

test('every 3D tile is a shortcut to something that exists on the page', () => {
  const block = main.slice(main.indexOf('const stageTiles = ['), main.indexOf('];', main.indexOf('const stageTiles = [')));
  const mandates = [...block.matchAll(/mandate: '(client-mandate-\d+)'/g)].map((m) => m[1]);
  assert.ok(mandates.length > 0);
  for (const id of mandates) assert.match(main, new RegExp(`number: '${id.slice(-2)}'`), `${id} must exist in the mandate book`);
  for (const [, step] of block.matchAll(/capability: (\d)/g)) assert.ok(Number(step) < 4);
  for (const [, anchor] of block.matchAll(/anchor: '([^']+)'/g)) assert.match(sections, new RegExp(`id="${anchor}"`));
});

test('tiles never take hover or clicks from real page controls', () => {
  const tiles = read('../src/landing/scene/tiles.js');
  assert.match(tiles, /closest\('\[data-stage\], \[data-stage-steps\]'\) && !target\.closest\(INTERACTIVE\)/);
  assert.match(tiles, /if \(target && target\.closest\(INTERACTIVE\)\) return;/);
});
