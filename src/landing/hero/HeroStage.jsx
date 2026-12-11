/* Hero visual: the circuit tree (WebGL, lazy-loaded) with real HTML tile buttons
   hanging on its branch tips. The tiles are DOM + SVG, so they are pixel-sharp at
   any display scaling, reachable by keyboard, and named for screen readers.
   Hover or focus lifts a tile 2px, lights it, shows its name and sends a pulse up
   the branch it sits on; click runs its action. The tree grows once and rests.
   Wide screens only; without WebGL the hero simply keeps its static ground. */
import { useEffect, useRef, useState } from 'react';

/* 24×24 stroke icons (the first six match src/landing/Primitives.jsx). */
const ICONS = {
  search: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l5 5M8 10.5h5M10.5 8v5',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
  network: 'M9 2h6a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM3 16h5a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM16 16h5a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1ZM12 8v4M5.5 16v-4h13v4',
  shield: 'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6ZM8.5 12l2.5 2.5 4.5-5',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM3.5 6.5l8.5 6.5 8.5-6.5',
  pulse: 'M2 12h4l3-8 4 16 3-8h6',
  chart: 'M4 20V11M10 20V5M16 20v-6M21 20H3',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z',
};

function TileIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICONS[name] || ICONS.search} />
    </svg>
  );
}

const TILE = 56; // px, the tile's box
const GAP = 78; // px, minimum distance between tile centres

/** The free box beside the copy, in the stage's CSS px: where the tree is fitted. */
function freeRegion(stage, hero) {
  const box = stage.getBoundingClientRect();
  const W = stage.clientWidth;
  const range = document.createRange();
  let textRight = W * 0.5;
  hero.querySelectorAll('h1, .ex-hero-copy p').forEach((el) => {
    range.selectNodeContents(el);
    [...range.getClientRects()].forEach((r) => { textRight = Math.max(textRight, r.right - box.left); });
  });
  hero.querySelectorAll('.ex-hero-actions a, .ex-hero-actions button').forEach((el) => {
    textRight = Math.max(textRight, el.getBoundingClientRect().right - box.left);
  });
  const meta = hero.querySelector('.ex-hero-meta');
  const foot = hero.querySelector('.ex-hero-foot');
  const top = meta ? meta.getBoundingClientRect().bottom - box.top + 36 : 220;
  const bottom = foot ? foot.getBoundingClientRect().top - box.top - 28 : stage.clientHeight - 140;
  return { l: textRight + 56, t: top, r: W - Math.max(48, (W - (hero.querySelector('.ex-shell')?.clientWidth || W)) / 2), b: bottom };
}

/** Choose well-spread branch tips that keep every tile clear of the hero copy. */
function pickTips(tips, stage, hero, count) {
  const box = stage.getBoundingClientRect();
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const half = TILE / 2 + 14;
  // Measure the copy line by line (a heading's block box spans the full width; its words do not).
  const textRects = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()];
  };
  const rects = [
    ...[...hero.querySelectorAll('h1, .ex-hero-meta > *, .ex-hero-copy p')].flatMap(textRects),
    ...[...hero.querySelectorAll('.ex-hero-actions a, .ex-hero-actions button, .ex-hero-foot')].map((el) => el.getBoundingClientRect()),
  ];
  const keepOut = rects
    .filter((r) => r.width && r.height)
    .map((r) => ({ l: r.left - box.left - 18, t: r.top - box.top - 18, r: r.right - box.left + 18, b: r.bottom - box.top + 18 }));
  const header = document.querySelector('.ex-header');
  // The header is fixed: keep tiles clear of where it sits over the hero at the top of the page.
  const headerBottom = header ? header.getBoundingClientRect().bottom - (box.top + window.scrollY) + 24 : 120;
  // Stay inside the page's content edges (the .ex-shell), like every other block.
  const shellEl = hero.querySelector('.ex-shell');
  const shell = shellEl?.getBoundingClientRect();
  const right = shell ? shell.right - box.left - parseFloat(getComputedStyle(shellEl).paddingRight || '0') : W - 40;
  const candidates = tips.filter((p) => p.x > W * 0.5 && p.x + TILE / 2 <= right && p.y > headerBottom + half && p.y < H - 40
    && !keepOut.some((k) => p.x + half > k.l && p.x - half < k.r && p.y + half > k.t && p.y - half < k.b));
  if (!candidates.length) return [];
  const chosen = [candidates.reduce((a, b) => (b.y < a.y ? b : a))];
  while (chosen.length < count) {
    let best = null; let bestDist = 0;
    candidates.forEach((c) => {
      const d = Math.min(...chosen.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
      if (d > bestDist) { bestDist = d; best = c; }
    });
    if (!best || bestDist < GAP) break;
    chosen.push(best);
  }
  // Read them in a circle around their centre so neighbours stay neighbours on resize.
  const cx = chosen.reduce((s, p) => s + p.x, 0) / chosen.length;
  const cy = chosen.reduce((s, p) => s + p.y, 0) / chosen.length;
  return chosen.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
}

export function HeroStage({ enabled, tiles, onTileAction }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const treeRef = useRef(null);
  const actionRef = useRef(onTileAction);
  actionRef.current = onTileAction;
  const [placed, setPlaced] = useState([]);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    const stage = stageRef.current;
    const hero = stage?.closest('.ex-hero');
    if (!stage || !hero) return undefined;
    let disposed = false;
    let tree = null;
    let timer = 0;

    const layout = () => {
      if (!tree || disposed || stage.clientWidth < 2) return;
      tree.setRegion(freeRegion(stage, hero));
      const spots = pickTips(tree.tips(), stage, hero, tiles.length);
      setWidth(stage.clientWidth);
      // Priority order: capabilities, brief, sectors — the first ones get a spot if space is short.
      setPlaced(spots.map((spot, i) => ({ ...spot, item: tiles[i] })));
    };
    const relayout = () => { clearTimeout(timer); timer = setTimeout(layout, 60); };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    import('./HeroTree.js')
      .then(({ createHeroTree }) => {
        if (disposed || !canvasRef.current) return;
        const cores = navigator.hardwareConcurrency || 4;
        tree = createHeroTree(canvasRef.current, { count: cores <= 4 ? 600 : 900, reducedMotion, pointerTarget: hero });
        treeRef.current = tree;
        tree.onResize(relayout);
        relayout();
        document.fonts?.ready.then(relayout);
        setReady(true);
      })
      .catch(() => setReady(false));

    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => tree?.setVisible(entry.isIntersecting))
      : null;
    io?.observe(hero);
    return () => {
      disposed = true;
      clearTimeout(timer);
      io?.disconnect();
      tree?.dispose();
      treeRef.current = null;
      setReady(false);
      setPlaced([]);
    };
  }, [enabled, tiles]);

  if (!enabled) return null;
  const light = (tip) => treeRef.current?.lightPath(tip);
  return (
    <div ref={stageRef} className={`ex-hero-stage${ready ? ' is-ready' : ''}`}>
      <canvas ref={canvasRef} className="ex-hero-canvas" aria-hidden="true" />
      {placed.length > 0 ? (
        <ul className="ex-hero-tiles" aria-label="Explore what we do">
          {placed.map(({ item, x, y, index }, order) => (
            <li key={item.label} style={{ '--x': `${Math.round(x)}px`, '--y': `${Math.round(y)}px`, '--i': order }}>
              <button
                type="button"
                className={`ex-tile${x > width - 200 ? ' label-left' : ''}`}
                aria-label={item.label}
                onPointerEnter={() => light(index)}
                onPointerLeave={() => light(-1)}
                onFocus={() => light(index)}
                onBlur={() => light(-1)}
                onClick={() => actionRef.current?.(item.action)}
              >
                <TileIcon name={item.icon} />
                <span className="ex-tile-label" aria-hidden="true">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
