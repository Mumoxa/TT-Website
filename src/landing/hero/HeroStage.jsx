/* Hero visual: the Talent Tree as a precise line diagram, drawn in the logo's
   own idiom (straight traces, 45° bends, solid end dots) in flat brand blue.
   No WebGL, no glow, no rays: one inline SVG plus real HTML buttons.

   Every labelled branch tip is a <button> on the right, joined to its tip by
   a leader line. Tips are placed so that no leader crosses another branch:
   each lower tip sits further right than the one above it. Hover or focus a
   label and the route from the trunk to that tip darkens while the label
   underlines; click runs its action (a capability tab, a mandate, contact).

   The tree draws once on load. With reduced motion it is simply drawn.
   Wide screens only (the copy carries the same links below 900px). */
import { useState } from 'react';

export const VIEW_W = 760;
export const VIEW_H = 600;
const TRUNK_X = 150;
const LABEL_X = 384; // where the label column starts, in viewBox units
const TIP_GAP = 46;

/** Route from the trunk base to labelled tip `i`: up the trunk, out at 45°, up to the tip. */
export function tipGeometry(i) {
  const ty = 24 + i * TIP_GAP;
  const dx = 36 + i * 20;
  const by = ty + dx + 10;
  const tx = TRUNK_X + dx;
  return { tx, ty, by, d: `M${TRUNK_X} ${VIEW_H}V${by}L${tx} ${by - dx}V${ty}` };
}

/* Unlabelled twigs on the left of the trunk, as in the logo: [branch y, run, rise]. */
const TWIGS = [
  [140, 50, 50],
  [220, 100, 50],
  [300, 140, 40],
  [380, 90, 70],
  [460, 130, 50],
];

function twigPath([by, dx, rise]) {
  return { x: TRUNK_X - dx, y: by - dx - rise, d: `M${TRUNK_X} ${by}L${TRUNK_X - dx} ${by - dx}V${by - dx - rise}` };
}

export function HeroStage({ enabled, tiles, onTileAction }) {
  const [active, setActive] = useState(-1);
  if (!enabled) return null;

  const tips = tiles.map((tile, i) => ({ ...tipGeometry(i), tile }));
  const twigs = TWIGS.map(twigPath);
  const pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;

  return (
    <div className="ex-tree">
      <svg
        className="ex-tree-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        aria-hidden="true"
        focusable="false"
      >
        <g className="ex-tree-twigs">
          {twigs.map((twig, i) => (
            <path key={twig.d} d={twig.d} pathLength="1" style={{ '--i': i }} />
          ))}
        </g>
        <g className="ex-tree-branches">
          {tips.map(({ d, tile }, i) => (
            <path key={tile.label} d={d} pathLength="1" style={{ '--i': i }} />
          ))}
        </g>
        <g className="ex-tree-leaders">
          {tips.map(({ tx, ty, tile }, i) => (
            <path
              key={tile.label}
              className={active === i ? 'is-active' : undefined}
              d={`M${tx + 9} ${ty}H${LABEL_X - 12}`}
              style={{ '--i': i }}
            />
          ))}
        </g>
        {active >= 0 ? <path className="ex-tree-route" d={tips[active].d} /> : null}
        <g className="ex-tree-dots">
          {twigs.map((twig, i) => <circle key={twig.d} cx={twig.x} cy={twig.y} r="4.5" style={{ '--i': i }} />)}
          {tips.map(({ tx, ty, tile }, i) => (
            <circle key={tile.label} className={active === i ? 'is-active' : undefined} cx={tx} cy={ty} r="5" style={{ '--i': i }} />
          ))}
        </g>
      </svg>

      <ul className="ex-tree-labels" aria-label="Go to">
        {tips.map(({ ty, tile }, i) => (
          <li key={tile.label} style={{ top: pct(ty, VIEW_H), left: pct(LABEL_X, VIEW_W), '--i': i }}>
            <button
              type="button"
              className="ex-tree-label"
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(-1)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(-1)}
              onClick={() => onTileAction?.(tile.action)}
            >
              {tile.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
