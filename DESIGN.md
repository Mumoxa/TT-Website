# Talent Tree: Frontend Design System

There are two layers.

- **The public layer** (`src/public/public.css` and `src/public/PublicChrome.jsx`)
  styles the four public pages: `/`, `/profile`, `/profile/finance` and
  `/downloads`. See "Public pages" below.
- **The shared system** is the token block at the top of `src/styles.css`. The
  tools (CV-Builda, specs, offers, assessments, admin, staff) still read it. The
  sections from "Principles" to "Buttons" describe this layer.

Neither document is a second source of truth. Each is a map of decisions
already encoded in the CSS.

## Public pages

Everything sits under a `.pub` root class. Inside `.pub` the shared token
names (`--ink`, `--paper`, `--accent`, `--accent-bright`, `--muted-on-dark`,
`--serif`, `--sans`, `--ease`) resolve to the public values, so page
stylesheets keep consuming tokens and the tools are untouched.

- **Colour.** The Talent Tree palette, the same values as the token block in
  `src/styles.css`. There is no black and no neutral grey.
  - Text is navy `#0e2a3a`. Dark bands and the primary button fill are deep
    navy `#071f2d`, and the footer is the deepest navy `#041722`.
  - The logo azure `#006da3` is the one brand band and the link and signal
    colour. On navy, the bright azure `#5ab9e8` takes that role.
  - The light alternate band is azure-soft `#d9eaf3`. The ground is white.
  - Secondary text is blue-grey `#4f6b7a` on light grounds and `#a9c4d2` on
    navy. On the azure band it is `#d9eaf3`, because `#a9c4d2` falls below AA
    there.
  - Hairlines are navy at 16% opacity.
  - There are no gradients, glows or frosted panels.
- **Type.** Schibsted Grotesk for display and interface; Source Serif 4 for
  reading copy (both self-hosted through `@fontsource`). Sentence case
  throughout. No tracked capitals, and no italic accent words in headlines.
- **Shape.** Square corners and no drop shadows. Hierarchy comes from size,
  weight, rules and position.
- **Space.** One scale: 4 8 12 16 24 32 48 64 96 144 (`--s1` to `--s10`).
- **Layout.** A 1320px shell with asymmetric, left-aligned grids. Section
  heads put the heading left and the prose offset right. Lists are ruled rows
  or registers (`.pub-register`), never grids of equal cards.
- **Chrome.** `PubHeader` is a sticky white bar with the page's own section
  links (`aria-current` follows the scroll) and one call to action. It
  collapses into a menu at 1100px (`aria-controls="pub-navigation"`, closes
  on Escape). `PubFooter` is ink, with a solid wordmark, site pages and page
  links.
- **Focus.** A two-colour ring (ink outline plus a white halo, inverted on the
  blue and ink bands) that stays visible on every ground.

### Pages

- **Home (`/`).** The hero line sits left. On the right, from 900px wide, is
  an SVG circuit tree (`src/landing/hero/HeroStage.jsx`): each branch tip leads
  to a real `<button>` label that opens a capability tab, a mandate in the
  register, or contact. Facts are one sentence on the blue band. The mandate
  book is one disclosure holding a plain register table. The method is the
  page's one pinned section. Testimonials are typeset quotes in an uneven
  layout, with no carousel.
- **Company profile (`/profile`).** A cover with a facts list, then ruled
  chapters: services accordion, a method tablist, a filterable mandate
  register (`aria-pressed` filters), reasons, quotes, FAQ, and contact on the
  blue band. `@media print` flattens the bands so the page prints as the
  profile.
- **Finance search (`/profile/finance`).** A comparison table of advertising
  against search, a pathways tablist with the professional bodies' own logos
  on white tiles, a six-step method tablist, a filterable client list with
  appointment disclosures, and a discipline register.
- **Downloads (`/downloads`).** A download-first page. The Terms of Business
  appear as a two-row file register (PDF and Word) with real `download` links.
  A short scope list follows; the full clause text lives only in the
  documents. The files are static in `public/downloads/` so clients can link
  them directly. Clause copy lives in `src/downloads/terms.json`, the source
  for both generated formats (`scripts/build-terms-pdf.py`,
  `scripts/build-terms-docx.mjs`).

### Motion

Only two moments: the hero tree draws on once (branches, then dots and
labels), and the home method section pins while its four steps advance.
Both run only under `prefers-reduced-motion: no-preference`. Everything else
is a colour or underline change on a real control. There are no scroll
reveals, hover lifts, marquees or count-ups.

### Sharing

`index.html` carries Open Graph and Twitter card tags. `public/og-image.png`
is a 1200x630 card set in the site's own type.

## Principles

1. **One ink, one paper, one accent.** Monochrome discipline with a single
   brand-azure accent drawn from the logo. The accent is a signal, not decoration.
2. **Type carries the design.** Fraunces (editorial serif) speaks; Inter
   (grotesque) works. No imagery competes with the headline.
3. **Dark bands anchor the story.** Hero → numbers → approach → contact form
   one continuous deep-ink thread through a warm-paper page.
4. **Every motion is felt, not noticed.** One easing curve, short durations,
   everything disabled under `prefers-reduced-motion`.

## Color

| Token | Value | Role |
| --- | --- | --- |
| `--ink` | `#0e2a3a` | primary text on light surfaces |
| `--ink-deep` | `#071f2d` | dark bands; primary button fill on light |
| `--ink-abyss` | `#041722` | footer — the deepest surface |
| `--paper` | `#f4f1ea` | warm paper band |
| `--paper-soft` | `#fbf9f4` | elevated paper band |
| `--white` | `#ffffff` | cards, primary button on dark |
| `--accent` | `#006da3` | the one accent — brand azure from the logo (links, chips, hover, rules) |
| `--accent-bright` | `#5ab9e8` | accent for dark surfaces (7.7:1 on ink) |
| `--accent-soft` | `#d9eaf3` | quiet accent wash (CV-Builda consumes it) |
| `--muted` | `#4f6b7a` | secondary text on light (≈5:1 on paper) |
| `--muted-on-dark` | `#a9c4d2` | secondary text on ink (≈8.6:1) |
| `--line` | `rgba(14,42,58,.16)` | hairline on light |
| `--line-strong` | `rgba(14,42,58,.42)` | list rules that must lead |
| `--line-invert` | `rgba(255,255,255,.14)` | hairline on dark |

All body-text pairs meet WCAG AA (≥4.5:1); large display pairs meet AAA.

## Typography

- Display: Fraunces 500, tight tracking (`-0.035em`), balanced wrapping.
  `--fs-900` hero `clamp(3.3rem → 6.4rem)`; `--fs-800` section h2
  `clamp(2.25rem → 3.8rem)`.
- Subheads: Fraunces 500 — `--fs-700` (cards), `--fs-600` (list items).
- Body: Inter 400, 1rem / 1.65, measure capped 56–64ch.
- Labels/eyebrows: Inter 600–700, `--fs-100` (0.72rem), `0.16em` tracking,
  uppercase, with a hairline rule.
- Numerals are `tabular-nums` everywhere they align (stats, ledger, steps).

## Spacing & layout

- 4-point discipline; section rhythm `--section-y: clamp(88px → 148px)`.
- Container: `--shell: 1200px`, gutters `--gutter: clamp(20px → 48px)`.
- Header rail is wider (1280px) so the brand aligns with, but does not crowd,
  the content grid.
- Radius: `--radius: 2px` (chips, buttons, cards) — deliberately sharp;
  only the toggle control is a full circle.
- Elevation: `--shadow-soft` (resting cards), `--shadow-lift` (hover),
  `--shadow-header` (scrolled glass bar). No other shadows exist.

## Header & navigation

- **Fixed and transparent over the hero** — the navigation is part of the
  hero, not a bar above it. There is no white strip anywhere on the site.
- Past 16px of scroll it becomes a single dark-glass bar (blur + saturate,
  hairline, soft shadow) that reads correctly over both light and dark
  sections. Height 84px → 64px, mark 42px → 34px.
- Brand lockup: original mark + “Talent Tree” (Fraunces) + micro descriptor,
  separated by a hairline — aligned to the header grid, never floating.
- Links: underline draws on hover; the active section carries
  `aria-current` and a persistent accent underline (scrollspy).
- ≤1000px: full-height drawer under the header rail, serif links, solid
  CTA, scroll locked, Escape closes, focus returns to the toggle.

## Buttons

| Tier | Rest | Hover | Active/Focus |
| --- | --- | --- | --- |
| Primary (light bg) | ink fill, white text | accent fill | accent-deep / accent ring |
| Primary (dark bg) | white fill, ink text | accent-bright fill | accent fill |
| Quiet | 1px outline, transparent | surface-inverted fill | accent ring |
| Small (`button-sm`) | 44px min-height | — | — |

Min-height 50px (44px small, 54px drawer CTA), 2px radius, arrow glyph
slides 4px on hover. All states have visible `:focus-visible` rings that
switch color per surface.

## Motion (shared system)

- One curve: `--ease: cubic-bezier(.22, 1, .36, 1)`; durations 180/320/640ms.
- Scroll reveals: 16px rise + fade, staggered per list item.
- Panels/accordion: 300ms fade-and-settle when opened.
- Marquee: 46s linear, edge-masked, aria-hidden.
- `prefers-reduced-motion: reduce` disables all of the above.

## Breakpoints

`1100` (4-col → 2-col steps/cards/stats) · `1000` (nav drawer, hero row
stacks) · `900` (heading rows & split sections stack, FAQ sticky off) ·
`640` (grids to single column) · `560` (type floor, full-width actions).

## Accessibility contract

Skip link, semantic landmarks, `aria-expanded`/`aria-controls` on every
disclosure, keyboard-operable accordion and drawer, focus-visible rings on
every interactive element, AA contrast throughout, honest form status
messaging (`role="status"/"alert"`).
