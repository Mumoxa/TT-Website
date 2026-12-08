/* Talent Tree home-page stage: one persistent WebGL scene behind the dark bands.
   About 900 glowing points (the market's people) are reshaped by scroll into
   named states: a circuit tree (the brand mark's idea), a market field, a
   mapped sphere, a shortlist, one hire. Every state is precomputed once; each
   frame blends two states and damps every point towards the blend, so motion
   stays smooth whatever the scroll does. Loaded on demand by SceneStage.jsx —
   never part of the main bundle and never loaded on other routes. */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createTiles } from './tiles.js';

const TINT = {
  azure: '#5ab9e8', // --accent-bright
  pale: '#9fd8f5',
  cyan: '#4fd1d9',
  sky: '#6aa8ff',
};

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/* ---------- layouts ---------- */

function buildTree(rand) {
  const nodes = [[0, 0, 0]];
  const depth = [0];
  const pairs = [];
  const children = [0];
  const MAX = 6;
  const grow = (parent, dir, len, d) => {
    const p = nodes[parent];
    const end = [p[0] + dir[0] * len, p[1] + dir[1] * len, (p[2] + dir[2] * len)];
    const idx = nodes.length;
    nodes.push(end);
    depth.push(d + 1);
    children.push(0);
    children[parent] += 1;
    pairs.push([parent, idx]);
    if (d + 1 > MAX) return;
    const kids = d === 0 ? 3 : d < 3 ? 2 + (rand() < 0.4 ? 1 : 0) : rand() < 0.7 ? 2 : 1;
    for (let k = 0; k < kids; k += 1) {
      const az = (k / kids) * Math.PI * 2 + rand() * 1.4 + d * 0.9;
      const tilt = d === 0 ? 0.7 + rand() * 0.35 : 0.3 + rand() * 0.6;
      const h = [Math.cos(az), 0, Math.sin(az) * 0.6];
      const n = [
        dir[0] * Math.cos(tilt) + h[0] * Math.sin(tilt),
        dir[1] * Math.cos(tilt) + 0.22,
        dir[2] * Math.cos(tilt) + h[2] * Math.sin(tilt),
      ];
      const l = Math.hypot(n[0], n[1], n[2]);
      grow(idx, [n[0] / l, n[1] / l, n[2] / l], len * (0.66 + rand() * 0.12), d + 1);
    }
  };
  grow(0, [0, 1, 0], 2.8, 0);

  // Normalise to ~9 units tall, centred on the origin.
  let minY = Infinity; let maxY = -Infinity;
  nodes.forEach((n) => { minY = Math.min(minY, n[1]); maxY = Math.max(maxY, n[1]); });
  const s = 9 / (maxY - minY);
  const cy = (maxY + minY) / 2;
  nodes.forEach((n) => { n[0] *= s; n[1] = (n[1] - cy) * s; n[2] *= s; });

  const tips = nodes.filter((_, i) => children[i] === 0);
  const crown = tips.reduce((acc, t) => [acc[0] + t[0], acc[1] + t[1], acc[2] + t[2]], [0, 0, 0]).map((v) => v / tips.length);
  return { nodes, depth, pairs, children, crown, maxDepth: MAX + 1 };
}

function fibonacciSphere(i, n, r) {
  const y = 1 - (i / (n - 1)) * 2;
  const rad = Math.sqrt(1 - y * y);
  const theta = i * 2.399963229728653;
  return [Math.cos(theta) * rad * r, y * r, Math.sin(theta) * rad * r];
}

/* Tile orbit per state: radius, vertical/depth squash, centre, speed, tile size,
   which tile is pulled forward (hi), and whether tiles tumble. */
const TILE_DEFAULT = { r: 4.3, ry: 0.55, rz: 0.75, cx: 0, cy: 0.9, speed: 0.12, scale: 0.6, hi: -1, tumble: 0 };
const TILE_CAP = { r: 3.4, ry: 0.62, rz: 0.6, cx: 0.5, cy: 0, speed: 0.07, scale: 0.52 };
const TILE_APP = { r: 3.3, ry: 0.16, rz: 0.9, cx: 0, cy: -3.4, speed: 0.16, scale: 0.44 };

/* ---------- the scene ---------- */

export function createTreeScene(canvas, {
  count = 900, tiles: tileItems = [], onTileClick, labelEl, cardEl,
} = {}) {
  const rand = seeded(2013);
  const N = count;
  const tree = buildTree(rand);
  const nodeCount = Math.min(tree.nodes.length, N);

  // Per-point identity shared by every state.
  const rank = new Int32Array(N);
  const byRank = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [byRank[i], byRank[j]] = [byRank[j], byRank[i]];
  }
  byRank.forEach((pointIndex, r) => { rank[pointIndex] = r; });
  const seed = Float32Array.from({ length: N }, () => rand());
  const growth = new Float32Array(N); // 0 = root, 1 = outermost tip

  // Layout arrays (x, y, z per point).
  const L = {};
  const make = () => new Float32Array(N * 3);

  L.tree = make();
  const treeAlpha = new Float32Array(N);
  const treeSize = new Float32Array(N);
  const segLen = tree.pairs.map(([a, b]) => Math.hypot(...tree.nodes[a].map((v, k) => v - tree.nodes[b][k])));
  const totalLen = segLen.reduce((a, b) => a + b, 0);
  for (let i = 0; i < N; i += 1) {
    if (i < nodeCount) {
      const n = tree.nodes[i];
      L.tree.set(n, i * 3);
      const tip = tree.children[i] === 0;
      growth[i] = tree.depth[i] / tree.maxDepth;
      treeAlpha[i] = tip ? 1 : 0.85;
      treeSize[i] = tip ? 3.1 : 1.9;
    } else {
      // Fill points ride along the branches like signals on a circuit.
      let pick = rand() * totalLen;
      let s = 0;
      while (s < tree.pairs.length - 1 && pick > segLen[s]) { pick -= segLen[s]; s += 1; }
      const [a, b] = tree.pairs[s];
      const u = rand();
      const A = tree.nodes[a]; const B = tree.nodes[b];
      L.tree.set([
        A[0] + (B[0] - A[0]) * u + (rand() - 0.5) * 0.06,
        A[1] + (B[1] - A[1]) * u + (rand() - 0.5) * 0.06,
        A[2] + (B[2] - A[2]) * u + (rand() - 0.5) * 0.06,
      ], i * 3);
      growth[i] = (tree.depth[a] + u) / tree.maxDepth;
      treeAlpha[i] = 0.32;
      treeSize[i] = 0.95;
    }
  }

  L.field = make();
  L.band = make();
  L.sphere = make();
  L.ring = make();
  L.stars = make();
  for (let i = 0; i < N; i += 1) {
    L.field.set([(rand() - 0.5) * 19, (rand() - 0.5) * 10, -5 + rand() * 8], i * 3);
    const bx = -11 + (i / N) * 22;
    L.band.set([bx, Math.sin(bx * 0.55) * 0.9 + (rand() - 0.5) * 1.1, (rand() - 0.5) * 4], i * 3);
    L.sphere.set(fibonacciSphere(rank[i], N, 3.3), i * 3);
    const a = rand() * Math.PI * 2; const b = rand() * Math.PI * 2; const R = 2.5; const r = 0.42 * Math.sqrt(rand());
    const x = Math.cos(a) * (R + r * Math.cos(b)); const y = r * Math.sin(b); const z = Math.sin(a) * (R + r * Math.cos(b));
    const tilt = 1.15;
    L.ring.set([x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)], i * 3);
    L.stars.set([(rand() - 0.5) * 25, (rand() - 0.5) * 13, -7 + rand() * 6], i * 3);
  }

  // Constellation links between the brightest 220 stars.
  const STAR_COUNT = 220;
  const starPairs = [];
  for (let r = 0; r < STAR_COUNT; r += 1) {
    const i = byRank[r];
    const dists = [];
    for (let q = 0; q < STAR_COUNT; q += 1) {
      if (q === r) continue;
      const j = byRank[q];
      const d = Math.hypot(L.stars[i * 3] - L.stars[j * 3], L.stars[i * 3 + 1] - L.stars[j * 3 + 1], L.stars[i * 3 + 2] - L.stars[j * 3 + 2]);
      if (d < 3.4) dists.push([d, j]);
    }
    dists.sort((x, y) => x[0] - y[0]).slice(0, 2).forEach(([, j]) => { if (i < j) starPairs.push([i, j]); });
  }
  const teamPairs = [];
  for (let k = 0; k < 6; k += 1) teamPairs.push([byRank[k], byRank[(k + 1) % 6]]);
  teamPairs.push([byRank[0], byRank[3]], [byRank[1], byRank[4]], [byRank[2], byRank[5]]);

  /* ---------- states ---------- */
  const crown = new Vector3(...tree.crown);
  const compile = ({
    layout, alpha = 0.5, size = 1.4, hi = null, lines = {}, rays = 0, focus = 'center', tint = TINT.azure,
    offset = [0, 0], scale = 1, spin = 0, tiles = {},
  }) => {
    const pos = new Float32Array(L[layout]);
    const a = new Float32Array(N);
    const sz = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      a[i] = layout === 'tree' ? treeAlpha[i] * alpha : alpha * (0.55 + seed[i] * 0.45);
      sz[i] = layout === 'tree' ? treeSize[i] * size : size * (0.7 + seed[i] * 0.9);
    }
    if (hi) {
      for (let i = 0; i < N; i += 1) {
        const r = rank[i];
        const inSet = r < hi.count;
        if (inSet) {
          a[i] = hi.alpha;
          sz[i] = hi.size;
          if (hi.place) pos.set(hi.place(r, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), i * 3);
        } else {
          a[i] *= hi.restAlpha ?? 1;
          if (hi.rest) pos.set(hi.rest(r, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), i * 3);
        }
      }
    }
    let f;
    if (focus === 'crown') f = crown.clone();
    else if (focus === 'lead') f = new Vector3(pos[byRank[0] * 3], pos[byRank[0] * 3 + 1], pos[byRank[0] * 3 + 2]);
    else f = new Vector3(0, 0, 0);
    return {
      pos, alpha: a, size: sz,
      lines: { tree: lines.tree || 0, stars: lines.stars || 0, team: lines.team || 0 },
      rays, focus: f, tint: new Color(tint), offset, scale, spin,
      tiles: { ...TILE_DEFAULT, ...tiles },
    };
  };

  const states = {
    hero: compile({ layout: 'tree', alpha: 1, size: 1, lines: { tree: 1 }, rays: 0.85, focus: 'crown', offset: [4.9, -0.45], scale: 0.8, spin: 0.09, tiles: { r: 3.3, ry: 0.62, cx: 0.5, cy: 1.4 } }),
    band: compile({ layout: 'band', alpha: 0.55, size: 1.2, rays: 0.25, offset: [0, 0], tiles: { r: 7.6, ry: 0.12, rz: 0.4, cy: -3.9, speed: 0.05, scale: 0.48 } }),
    // Capabilities 01–04
    cap0: compile({
      layout: 'field', alpha: 0.42, size: 1.3, rays: 1, focus: 'lead', offset: [3.2, 0], tiles: { ...TILE_CAP, hi: 0 },
      hi: { count: 1, alpha: 1, size: 9, place: () => [0.6, 0.5, 2.6] },
    }),
    cap1: compile({
      layout: 'field', alpha: 0.4, size: 1.3, rays: 0.6, focus: 'lead', tint: TINT.pale, offset: [3.2, 0], tiles: { ...TILE_CAP, hi: 1 },
      hi: {
        count: 14, alpha: 1, size: 4.2, restAlpha: 0.45,
        place: (r) => { const t = (r / 13 - 0.5) * 1.9; return [Math.sin(t) * 3.3, -0.9 + Math.cos(t) * 2.9, 1.2]; },
        rest: (r, p) => [p[0], p[1] - 1.6, p[2]],
      },
    }),
    cap2: compile({ layout: 'sphere', alpha: 0.85, size: 1.25, rays: 0.35, tint: TINT.cyan, offset: [3.4, 0], spin: 0.16, tiles: { ...TILE_CAP, r: 4.4, hi: 2 } }),
    cap3: compile({
      layout: 'field', alpha: 0.35, size: 1.2, rays: 0.55, tint: TINT.sky, lines: { team: 1 }, offset: [3.2, 0], tiles: { ...TILE_CAP, hi: 3 },
      hi: { count: 6, alpha: 1, size: 5.2, place: (r) => [Math.cos((r / 6) * Math.PI * 2) * 1.7, Math.sin((r / 6) * Math.PI * 2) * 1.7, 1.6] },
    }),
    // How a mandate runs 01–04: the brief, the market, the shortlist, the hire.
    app0: compile({ layout: 'ring', alpha: 0.75, size: 1.25, rays: 0.4, offset: [3.4, 0.1], spin: 0.22, tiles: TILE_APP }),
    app1: compile({ layout: 'field', alpha: 0.75, size: 1.4, rays: 0.2, tint: TINT.pale, offset: [2.2, 0], spin: 0.02, tiles: { ...TILE_APP, cx: 1 } }),
    app2: compile({
      layout: 'field', alpha: 0.75, size: 1.3, rays: 0.45, offset: [3.2, 0], tiles: TILE_APP,
      hi: { count: 24, alpha: 1, size: 3.2, restAlpha: 0.18, place: (r, p) => [p[0] * 0.3, p[1] * 0.38, 1 + p[2] * 0.2] },
    }),
    app3: compile({
      layout: 'field', alpha: 0.75, size: 1.2, rays: 1, focus: 'lead', offset: [3.2, 0], tiles: TILE_APP,
      hi: {
        count: 1, alpha: 1, size: 12, restAlpha: 0.08,
        place: () => [0, 0.3, 2.4],
        rest: (r, p) => (r < 24 ? [p[0] * 0.55, p[1] * 0.6, p[2]] : [p[0] * 1.3, p[1] * 1.3, p[2] - 1]),
      },
    }),
    stars: compile({ layout: 'stars', alpha: 0.7, size: 1.3, rays: 0.3, lines: { stars: 1 }, tint: TINT.pale, offset: [0, 0], tiles: { r: 2.7, ry: 0.6, rz: 0.6, cx: 5.3, cy: 2.3, speed: 0.06, scale: 0.46 } }),
    roots: compile({ layout: 'tree', alpha: 0.8, size: 0.85, lines: { tree: 0.75 }, rays: 0.4, focus: 'crown', offset: [3.4, -3.3], scale: 0.42, spin: 0.12, tiles: { r: 5, ry: 0.5, rz: 0.8, cy: 3, speed: 0.22, scale: 0.36, tumble: 1 } }),
  };

  /* ---------- three.js objects ---------- */
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  // Full retina resolution (capped at 2×): anything lower is upscaled and reads as soft.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // Filmic tone mapping for the physical (glass) tiles; the custom shaders are not tone-mapped.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(dpr);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 15);

  const bgMaterial = new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uRes: { value: [1, 1] }, uOrigin: { value: [0.7, 0.6] }, uRays: { value: 0 },
      uTint: { value: new Color(TINT.azure) }, uTime: { value: 0 },
    },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float;
      uniform vec2 uRes; uniform vec2 uOrigin; uniform float uRays; uniform vec3 uTint; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        vec3 deep = vec3(0.016, 0.059, 0.098);   // ~ --ink-abyss
        vec3 ink  = vec3(0.043, 0.094, 0.157);
        vec3 col = mix(deep, ink, smoothstep(0.0, 1.0, uv.y * 0.8 + uv.x * 0.35));
        vec2 p = (uv - uOrigin) * vec2(uRes.x / uRes.y, 1.0);
        float r = length(p);
        float a = atan(p.y, p.x + 1e-5);
        float s1 = pow(clamp(0.5 + 0.5 * sin(a * 11.0 + sin(a * 3.0 + uTime * 0.12) * 2.2), 0.0, 1.0), 7.0);
        float s2 = pow(clamp(0.5 + 0.5 * sin(a * 27.0 - uTime * 0.07), 0.0, 1.0), 14.0);
        float rays = (s1 * 0.65 + s2 * 0.35) * exp(-r * 1.35);
        float glow = exp(-r * r * 5.0);
        col += uTint * (rays * 0.42 + glow * 0.30) * uRays;
        col += uTint * 0.07 * exp(-length((uv - vec2(0.85, 0.9)) * vec2(1.6, 2.4)));
        col *= 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.55, uv.x)) * (1.0 - glow * uRays); // quieter behind the copy column
        col += (hash(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0); // dither only: prevents banding, never visible as grain
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`,
  });
  const bg = new Mesh(new PlaneGeometry(2, 2), bgMaterial);
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  scene.add(bg);

  const group = new Group();
  scene.add(group);

  const cur = { pos: new Float32Array(L.tree.length), alpha: new Float32Array(N), size: new Float32Array(N) };
  for (let i = 0; i < N; i += 1) cur.pos.set([0, -4.5, 0], i * 3); // everything starts at the root and grows out
  const drawPos = new Float32Array(N * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(drawPos, 3));
  geometry.setAttribute('aAlpha', new BufferAttribute(cur.alpha, 1));
  geometry.setAttribute('aSize', new BufferAttribute(cur.size, 1));
  const pointsMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uScale: { value: 60 }, uTint: { value: new Color(TINT.azure) } },
    vertexShader: `
      attribute float aAlpha; attribute float aSize; uniform float uScale; varying float vAlpha;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, aSize * uScale / -mv.z);
        vAlpha = aAlpha;
      }`,
    fragmentShader: `
      precision highp float; uniform vec3 uTint; varying float vAlpha;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        vec3 c = mix(uTint, vec3(1.0, 0.98, 0.94), pow(max(core, 0.0), 5.0));
        float a = clamp(vAlpha, 0.0, 1.4) * pow(max(core, 0.0), 1.6);
        gl_FragColor = vec4(c * a, a);
      }`,
  });
  const points = new Points(geometry, pointsMaterial);
  points.frustumCulled = false;
  group.add(points);

  const maxPairs = tree.pairs.length + starPairs.length + teamPairs.length + 8;
  const linePos = new Float32Array(maxPairs * 6);
  const lineCol = new Float32Array(maxPairs * 6);
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute('position', new BufferAttribute(linePos, 3));
  lineGeometry.setAttribute('color', new BufferAttribute(lineCol, 3));
  const lines = new LineSegments(lineGeometry, new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  lines.frustumCulled = false;
  group.add(lines);

  /* ---------- runtime state ---------- */
  const target = { a: states.hero, b: states.hero, t: 0 };
  const live = {
    rays: 0, tint: new Color(TINT.azure), offset: [4.9, -0.45], scale: 0.8, spin: 0.09,
    lines: { tree: 0, stars: 0, team: 0 }, focus: crown.clone(), angle: 0,
    tiles: { ...states.hero.tiles },
  };
  const focusWorld = new Vector3();
  const tileLayer = tileItems.length
    ? createTiles({ scene, renderer, camera, items: tileItems, onTileClick, labelEl })
    : null;
  let cardSize = [0, 0];
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -9999, py: -9999 };
  const rate = Float32Array.from({ length: N }, (_, i) => 1.1 + 2.6 * (1 - growth[i]) + seed[i] * 0.6);
  let width = 1; let height = 1;
  let raf = 0; let running = false; let last = 0; let time = 0; let frameCount = 0;
  const tmp = new Vector3();
  const tintGoal = new Color();

  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    bgMaterial.uniforms.uRes.value = [width * dpr, height * dpr];
    pointsMaterial.uniforms.uScale.value = height * dpr * 0.07;
  };

  const frame = (now) => {
    raf = running ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    time += dt;
    const { a, b, t } = target;
    const k = (r) => 1 - Math.exp(-dt * r);

    for (let i = 0; i < N; i += 1) {
      const kk = k(rate[i]);
      for (let c = 0; c < 3; c += 1) {
        const j = i * 3 + c;
        const goal = a.pos[j] + (b.pos[j] - a.pos[j]) * t;
        cur.pos[j] += (goal - cur.pos[j]) * kk;
      }
      const ga = a.alpha[i] + (b.alpha[i] - a.alpha[i]) * t;
      const gs = a.size[i] + (b.size[i] - a.size[i]) * t;
      cur.alpha[i] += (ga - cur.alpha[i]) * k(3);
      cur.size[i] += (gs - cur.size[i]) * k(3);
      const w = 0.06 + seed[i] * 0.05;
      drawPos[i * 3] = cur.pos[i * 3] + Math.sin(time * 0.6 + seed[i] * 40) * w;
      drawPos[i * 3 + 1] = cur.pos[i * 3 + 1] + Math.cos(time * 0.5 + seed[i] * 31) * w;
      drawPos[i * 3 + 2] = cur.pos[i * 3 + 2];
    }

    const ks = k(2.4);
    const mix = (x, y) => x + (y - x) * t;
    live.rays += (mix(a.rays, b.rays) - live.rays) * ks;
    live.scale += (mix(a.scale, b.scale) - live.scale) * ks;
    live.spin += (mix(a.spin, b.spin) - live.spin) * ks;
    live.offset[0] += (mix(a.offset[0], b.offset[0]) - live.offset[0]) * ks;
    live.offset[1] += (mix(a.offset[1], b.offset[1]) - live.offset[1]) * ks;
    ['tree', 'stars', 'team'].forEach((key) => { live.lines[key] += (mix(a.lines[key], b.lines[key]) - live.lines[key]) * ks; });
    tmp.copy(a.focus).lerp(b.focus, t);
    live.focus.lerp(tmp, ks);
    tintGoal.copy(a.tint).lerp(b.tint, t);
    live.tint.lerp(tintGoal, ks);

    mouse.sx += (mouse.x - mouse.sx) * k(2);
    mouse.sy += (mouse.y - mouse.sy) * k(2);
    live.angle += live.spin * dt;
    // Formations that need to face the viewer (shortlist arc, team hexagon) ease back to front.
    if (live.spin < 0.03) {
      const front = Math.round(live.angle / (Math.PI * 2)) * Math.PI * 2;
      live.angle += (front - live.angle) * k(1.6);
    }
    // Offsets are authored for a 16:10 viewport; keep the same screen position at other ratios.
    group.position.set(live.offset[0] * Math.min(1.25, Math.max(0.7, camera.aspect / 1.6)), live.offset[1], 0);
    group.scale.setScalar(live.scale);
    group.rotation.set(mouse.sy * 0.08, live.angle + mouse.sx * 0.18, 0);
    camera.position.x = mouse.sx * 0.35;
    camera.position.y = mouse.sy * 0.2;
    camera.lookAt(0, 0, 0);
    group.updateMatrixWorld();

    // Cursor-lit constellation: stars near the pointer brighten.
    if (live.lines.stars > 0.25) {
      for (let r = 0; r < STAR_COUNT; r += 1) {
        const i = byRank[r];
        tmp.set(drawPos[i * 3], drawPos[i * 3 + 1], drawPos[i * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
        const sx = (tmp.x * 0.5 + 0.5) * width; const sy = (0.5 - tmp.y * 0.5) * height;
        const d = Math.hypot(sx - mouse.px, sy - mouse.py);
        if (d < 160) cur.alpha[i] = Math.min(1.4, cur.alpha[i] + (1 - d / 160) * 0.25 * live.lines.stars);
      }
    }

    // Lines follow the points they join.
    let n = 0;
    const tc = live.tint;
    const push = (i, j, w) => {
      if (w < 0.01) return;
      const wi = Math.min(1, cur.alpha[i]) * w; const wj = Math.min(1, cur.alpha[j]) * w;
      linePos.set([drawPos[i * 3], drawPos[i * 3 + 1], drawPos[i * 3 + 2], drawPos[j * 3], drawPos[j * 3 + 1], drawPos[j * 3 + 2]], n * 6);
      lineCol.set([tc.r * wi, tc.g * wi, tc.b * wi, tc.r * wj, tc.g * wj, tc.b * wj], n * 6);
      n += 1;
    };
    if (live.lines.tree > 0.01) tree.pairs.forEach(([i, j]) => { if (i < N && j < N) push(i, j, live.lines.tree * 0.55); });
    if (live.lines.stars > 0.01) starPairs.forEach(([i, j]) => push(i, j, live.lines.stars * 0.18));
    if (live.lines.team > 0.01) teamPairs.forEach(([i, j]) => push(i, j, live.lines.team * 0.8));
    lineGeometry.setDrawRange(0, n * 2);
    lineGeometry.attributes.position.needsUpdate = true;
    lineGeometry.attributes.color.needsUpdate = true;

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.aAlpha.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
    pointsMaterial.uniforms.uTint.value.copy(live.tint);

    // Tiles orbit in world space (not spun with the tree) and face the camera.
    focusWorld.copy(live.focus).applyMatrix4(group.matrixWorld);
    ['r', 'ry', 'rz', 'cx', 'cy', 'speed', 'scale', 'tumble'].forEach((key) => {
      live.tiles[key] += (mix(a.tiles[key], b.tiles[key]) - live.tiles[key]) * ks;
    });
    tileLayer?.update(dt, time, {
      p: live.tiles, hi: t < 0.5 ? a.tiles.hi : b.tiles.hi, focus: focusWorld,
      offset: [group.position.x, group.position.y], scale: live.scale, width, height,
    });

    // Rays radiate from the current focus point, projected to the screen.
    tmp.copy(focusWorld).project(camera);
    if (cardEl) {
      // The glass preview card rides beside the focus point, kept clear of the copy column.
      if (!cardSize[0] || frameCount % 30 === 0) cardSize = [cardEl.offsetWidth, cardEl.offsetHeight];
      const sx = (tmp.x * 0.5 + 0.5) * width;
      const sy = (0.5 - tmp.y * 0.5) * height;
      const cx = Math.min(width - cardSize[0] - 28, Math.max(width * 0.52, sx + 44));
      const cy = Math.min(height - cardSize[1] - 28, Math.max(110, sy - cardSize[1] * 0.5 - 40));
      cardEl.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
    }
    frameCount += 1;
    bgMaterial.uniforms.uOrigin.value = [tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5];
    bgMaterial.uniforms.uRays.value = live.rays;
    bgMaterial.uniforms.uTint.value.copy(live.tint);
    bgMaterial.uniforms.uTime.value = time;

    renderer.render(scene, camera);
  };

  const onPointer = (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
    mouse.px = event.clientX;
    mouse.py = event.clientY;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('resize', resize);
  resize();

  return {
    states: Object.keys(states),
    /** Blend from state `from` to state `to` by t (0–1). */
    setTarget(from, to = from, t = 0) {
      if (!states[from] || !states[to]) return;
      target.a = states[from];
      target.b = states[to];
      target.t = smooth(0, 1, t);
    },
    setActive(on) {
      if (on === running) return;
      running = on;
      tileLayer?.setEnabled(on);
      if (on) { last = 0; raf = requestAnimationFrame(frame); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    },
    dispose() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', resize);
      tileLayer?.dispose();
      geometry.dispose(); lineGeometry.dispose(); bg.geometry.dispose();
      pointsMaterial.dispose(); bgMaterial.dispose(); lines.material.dispose();
      renderer.dispose();
    },
  };
}
