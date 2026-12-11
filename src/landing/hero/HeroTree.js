/* Talent Tree hero visual: a circuit tree (the idea in the logo) drawn in WebGL.
   It grows once on load, then rests. It never spins, drifts or reacts to scroll.
   It responds to the pointer: nodes near the cursor brighten, and lightPath()
   sends a pulse from the trunk up to one branch tip (used when a tile on that
   tip is hovered or focused).
   The canvas is sized to the exact device-pixel box (devicePixelContentBoxSize),
   so it stays sharp at fractional Windows scaling (125%, 150%). The render loop
   sleeps when nothing is changing.
   Loaded on demand by HeroStage.jsx, wide screens only, home page only. */
import {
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

const AZURE = '#5ab9e8'; // --accent-bright

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTree(rand) {
  const nodes = [[0, 0, 0]];
  const depth = [0];
  const parent = [-1];
  const children = [0];
  const pairs = [];
  const MAX = 6;
  const grow = (from, dir, len, d) => {
    const p = nodes[from];
    const idx = nodes.length;
    nodes.push([p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len]);
    depth.push(d + 1);
    parent.push(from);
    children.push(0);
    children[from] += 1;
    pairs.push([from, idx]);
    if (d + 1 > MAX) return;
    const kids = d === 0 ? 3 : d < 3 ? 2 + (rand() < 0.4 ? 1 : 0) : rand() < 0.7 ? 2 : 1;
    for (let k = 0; k < kids; k += 1) {
      const az = (k / kids) * Math.PI * 2 + rand() * 1.4 + d * 0.9;
      const tilt = d === 0 ? 0.7 + rand() * 0.35 : 0.3 + rand() * 0.6;
      const h = [Math.cos(az), 0, Math.sin(az) * 0.6];
      const n = [dir[0] * Math.cos(tilt) + h[0] * Math.sin(tilt), dir[1] * Math.cos(tilt) + 0.22, dir[2] * Math.cos(tilt) + h[2] * Math.sin(tilt)];
      const l = Math.hypot(n[0], n[1], n[2]);
      grow(idx, [n[0] / l, n[1] / l, n[2] / l], len * (0.66 + rand() * 0.12), d + 1);
    }
  };
  grow(0, [0, 1, 0], 2.8, 0);
  let minY = Infinity; let maxY = -Infinity;
  nodes.forEach((n) => { minY = Math.min(minY, n[1]); maxY = Math.max(maxY, n[1]); });
  const s = 9 / (maxY - minY);
  const cy = (maxY + minY) / 2;
  nodes.forEach((n) => { n[0] *= s; n[1] = (n[1] - cy) * s; n[2] *= s; });
  return { nodes, depth, parent, children, pairs, maxDepth: MAX + 1 };
}

export function createHeroTree(canvas, { count = 900, reducedMotion = false, pointerTarget = window } = {}) {
  const rand = seeded(2013);
  const tree = buildTree(rand);
  const N = Math.max(count, tree.nodes.length);
  const nodeCount = tree.nodes.length;

  /* ---------- point layout: nodes first, then signals along the branches ---------- */
  const target = new Float32Array(N * 3);
  const baseAlpha = new Float32Array(N);
  const baseSize = new Float32Array(N);
  const growth = new Float32Array(N);
  const owner = new Int32Array(N); // the branch (child node index) a fill point sits on
  const segLen = tree.pairs.map(([a, b]) => Math.hypot(...tree.nodes[a].map((v, k) => v - tree.nodes[b][k])));
  const totalLen = segLen.reduce((a, b) => a + b, 0);
  for (let i = 0; i < N; i += 1) {
    if (i < nodeCount) {
      target.set(tree.nodes[i], i * 3);
      const tip = tree.children[i] === 0;
      baseAlpha[i] = tip ? 1 : 0.85;
      baseSize[i] = tip ? 2.7 : 1.7;
      growth[i] = tree.depth[i] / tree.maxDepth;
      owner[i] = i;
    } else {
      let pick = rand() * totalLen;
      let s = 0;
      while (s < tree.pairs.length - 1 && pick > segLen[s]) { pick -= segLen[s]; s += 1; }
      const [a, b] = tree.pairs[s];
      const u = rand();
      const A = tree.nodes[a]; const B = tree.nodes[b];
      target.set([A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u], i * 3);
      baseAlpha[i] = 0.28;
      baseSize[i] = 0.85;
      growth[i] = (tree.depth[a] + u) / tree.maxDepth;
      owner[i] = b;
    }
  }
  const tips = [];
  for (let i = 0; i < nodeCount; i += 1) if (tree.children[i] === 0) tips.push(i);

  /* ---------- renderer at exact device pixels ---------- */
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); // we size the drawing buffer in device pixels ourselves
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 15);
  camera.lookAt(0, 0, 0);

  const bgMaterial = new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { uRes: { value: [1, 1] }, uOrigin: { value: [0.75, 0.6] }, uTint: { value: new Color(AZURE) } },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      precision highp float;
      uniform vec2 uRes; uniform vec2 uOrigin; uniform vec3 uTint;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        vec3 deep = vec3(0.016, 0.059, 0.098);
        vec3 ink  = vec3(0.043, 0.094, 0.157);
        vec3 col = mix(deep, ink, clamp(uv.y * 0.8 + uv.x * 0.35, 0.0, 1.0));
        vec2 p = (uv - uOrigin) * vec2(uRes.x / uRes.y, 1.0);
        float r = length(p);
        float a = atan(p.y, p.x + 1e-5);
        float s1 = pow(clamp(0.5 + 0.5 * sin(a * 11.0 + sin(a * 3.0) * 2.2), 0.0, 1.0), 9.0);
        float s2 = pow(clamp(0.5 + 0.5 * sin(a * 27.0), 0.0, 1.0), 16.0);
        float rays = (s1 * 0.65 + s2 * 0.35) * exp(-r * 1.5);
        float glow = exp(-r * r * 5.0);
        col += uTint * (rays * 0.26 + glow * 0.24);
        col *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.6, uv.x));   // quiet behind the copy
        col += (hash(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0);      // dither only
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`,
  });
  const bg = new Mesh(new PlaneGeometry(2, 2), bgMaterial);
  bg.frustumCulled = false;
  bg.renderOrder = -1;
  scene.add(bg);

  const group = new Group();
  scene.add(group);

  const cur = new Float32Array(N * 3);
  for (let i = 0; i < N; i += 1) cur.set(reducedMotion ? target.subarray(i * 3, i * 3 + 3) : [0, -4.5, 0], i * 3);
  const alpha = new Float32Array(N);
  const size = new Float32Array(N);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(cur, 3));
  geometry.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  geometry.setAttribute('aSize', new BufferAttribute(size, 1));
  const pointsMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uScale: { value: 60 }, uTint: { value: new Color(AZURE) } },
    vertexShader: `
      attribute float aAlpha; attribute float aSize; uniform float uScale; varying float vAlpha;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, aSize * uScale / -mv.z);
        vAlpha = aAlpha;
      }`,
    fragmentShader: `
      precision highp float; uniform vec3 uTint; varying float vAlpha;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        vec3 c = mix(uTint, vec3(1.0, 0.98, 0.94), pow(max(core, 0.0), 5.0));
        float a = clamp(vAlpha, 0.0, 1.6) * pow(max(core, 0.0), 1.6);
        gl_FragColor = vec4(c * a, a);
      }`,
  });
  const points = new Points(geometry, pointsMaterial);
  points.frustumCulled = false;
  group.add(points);

  const linePos = new Float32Array(tree.pairs.length * 6);
  const lineCol = new Float32Array(tree.pairs.length * 6);
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute('position', new BufferAttribute(linePos, 3));
  lineGeometry.setAttribute('color', new BufferAttribute(lineCol, 3));
  const lines = new LineSegments(lineGeometry, new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  lines.frustumCulled = false;
  group.add(lines);

  /* ---------- placement: fitted into the free region beside the copy ---------- */
  let cssW = 1; let cssH = 1; let devW = 1; let devH = 1;
  let region = null; // { l, t, r, b } in CSS px of the canvas, measured by the page
  const project = (i, out) => out.set(target[i * 3], target[i * 3 + 1], target[i * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
  const place = () => {
    const R = region || { l: cssW * 0.6, t: cssH * 0.15, r: cssW - 48, b: cssH * 0.85 };
    group.position.set(0, 0, 0);
    group.scale.setScalar(1);
    group.rotation.set(0.05, 0.42, 0); // a fixed three-quarter view: depth without motion
    group.updateMatrixWorld();
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    const v = new Vector3();
    for (let i = 0; i < nodeCount; i += 1) {
      project(i, v);
      const x = (v.x * 0.5 + 0.5) * cssW; const y = (0.5 - v.y * 0.5) * cssH;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const bw = Math.max(1, maxX - minX); const bh = Math.max(1, maxY - minY);
    const fit = Math.max(0.2, Math.min((R.r - R.l) / bw, (R.b - R.t) / bh));
    const worldPerPx = (2 * 15 * Math.tan((20 * Math.PI) / 180)) / cssH;
    const bcx = (minX + maxX) / 2 - cssW / 2; const bcy = (minY + maxY) / 2 - cssH / 2;
    const rcx = (R.l + R.r) / 2 - cssW / 2; const rcy = (R.t + R.b) / 2 - cssH / 2;
    group.scale.setScalar(fit);
    group.position.set((rcx - bcx * fit) * worldPerPx, -(rcy - bcy * fit) * worldPerPx, 0);
    group.updateMatrixWorld();
  };

  /* ---------- state ---------- */
  const tint = new Color(AZURE);
  const pathEdges = new Float32Array(nodeCount); // 0..1 light per branch (by child node)
  const pathGoal = new Float32Array(nodeCount);
  let pulse = { start: 0, tip: -1 };
  const pointer = { x: -9999, y: -9999, active: false, last: 0 };
  let raf = 0; let visible = true; let last = 0; let time = 0; let settled = reducedMotion;
  const tmp = new Vector3();

  const k = (dt, r) => 1 - Math.exp(-dt * r);

  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    time += dt;

    // Growth: each point eases from the root to its place; outer points arrive later.
    let moving = false;
    if (!settled) {
      const t = time;
      for (let i = 0; i < N; i += 1) {
        const delay = growth[i] * 0.9;
        if (t < delay) continue;
        const kk = k(dt, 3.4);
        for (let c = 0; c < 3; c += 1) {
          const j = i * 3 + c;
          const d = target[j] - cur[j];
          if (Math.abs(d) > 0.0008) { cur[j] += d * kk; moving = true; } else cur[j] = target[j];
        }
      }
      if (!moving && time > 1.2) settled = true;
      geometry.attributes.position.needsUpdate = true;
    }

    // Branch light: the pulse climbs from the trunk to the chosen tip, then holds.
    let lightMoving = false;
    if (pulse.tip >= 0) {
      const reach = reducedMotion ? tree.maxDepth + 1 : (now - pulse.start) / 1000 * 14; // depth levels per second
      for (let n = pulse.tip; n > 0; n = tree.parent[n]) pathGoal[n] = tree.depth[n] <= reach ? 1 : 0;
    }
    for (let n = 1; n < nodeCount; n += 1) {
      const d = pathGoal[n] - pathEdges[n];
      if (Math.abs(d) > 0.002) { pathEdges[n] += d * k(dt, pathGoal[n] > pathEdges[n] ? 16 : 5); lightMoving = true; } else pathEdges[n] = pathGoal[n];
    }

    // Alpha and size: base, grown in, branch light, pointer proximity.
    const pointerLive = pointer.active && now - pointer.last < 1200;
    for (let i = 0; i < N; i += 1) {
      const appear = reducedMotion ? 1 : Math.min(1, Math.max(0, (time - growth[i] * 0.9) * 2.5));
      const lit = pathEdges[owner[i]] || 0;
      let a = baseAlpha[i] * appear * (1 + lit * 1.4);
      let s = baseSize[i] * (1 + lit * 0.6);
      if (pointerLive && i < nodeCount) {
        tmp.set(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
        const dx = (tmp.x * 0.5 + 0.5) * cssW - pointer.x;
        const dy = (0.5 - tmp.y * 0.5) * cssH - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 140) { const f = 1 - dist / 140; a *= 1 + f * 0.9; s *= 1 + f * 0.5; }
      }
      alpha[i] = a;
      size[i] = s;
    }
    geometry.attributes.aAlpha.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;

    // Lines follow the points; lit branches glow brighter.
    tree.pairs.forEach(([i, j], e) => {
      const lit = pathEdges[j];
      const w = Math.min(1, alpha[i]) * Math.min(1, alpha[j]) * (0.42 + lit * 0.9);
      linePos.set([cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2], cur[j * 3], cur[j * 3 + 1], cur[j * 3 + 2]], e * 6);
      const r = tint.r * w + lit * 0.25; const g = tint.g * w + lit * 0.25; const b = tint.b * w + lit * 0.25;
      lineCol.set([r, g, b, r, g, b], e * 6);
    });
    lineGeometry.attributes.position.needsUpdate = true;
    lineGeometry.attributes.color.needsUpdate = true;

    renderer.render(scene, camera);
    // Sleep when nothing changes; wake on pointer, light or resize.
    if (visible && (!settled || lightMoving || pointerLive)) raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf && visible) { last = 0; raf = requestAnimationFrame(frame); } };

  /* ---------- exact-pixel sizing ---------- */
  let onResize = null;
  const apply = (w, h, cw, ch) => {
    // Keep 4K-class panels affordable: cap the drawing buffer near 2x of a 1600px-wide view.
    const scale = Math.min(1, Math.sqrt((3200 * 2000) / Math.max(1, w * h)));
    devW = Math.max(1, Math.round(w * scale));
    devH = Math.max(1, Math.round(h * scale));
    cssW = cw; cssH = ch;
    renderer.setSize(devW, devH, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    place();
    bgMaterial.uniforms.uRes.value = [devW, devH];
    const crown = tmp.set(0, 3, 0).applyMatrix4(group.matrixWorld).project(camera);
    bgMaterial.uniforms.uOrigin.value = [crown.x * 0.5 + 0.5, crown.y * 0.5 + 0.5];
    pointsMaterial.uniforms.uScale.value = devH * 0.07;
    wake();
  };
  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(([entry]) => {
      const box = entry.devicePixelContentBoxSize?.[0];
      const cw = entry.contentRect.width; const ch = entry.contentRect.height;
      const dpr = window.devicePixelRatio || 1;
      const ew = Math.round(cw * dpr); const eh = Math.round(ch * dpr);
      // Prefer the browser's exact device-pixel box; fall back to css × dpr when it disagrees
      // (some emulated or older environments report CSS pixels there).
      const exact = box && Math.abs(box.inlineSize - ew) <= 2 && Math.abs(box.blockSize - eh) <= 2;
      apply(exact ? box.inlineSize : ew, exact ? box.blockSize : eh, cw, ch);
      onResize?.();
    });
    try { observer.observe(canvas, { box: 'device-pixel-content-box' }); } catch { observer.observe(canvas); }
  } else {
    const dpr = window.devicePixelRatio || 1;
    apply(Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr), canvas.clientWidth, canvas.clientHeight);
  }
  const onPointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.active = true;
    pointer.last = performance.now();
    wake();
  };
  const onLeave = () => { pointer.active = false; wake(); };
  pointerTarget.addEventListener('pointermove', onPointer, { passive: true });
  pointerTarget.addEventListener('pointerleave', onLeave);
  wake();

  return {
    /** Screen positions (CSS px, canvas space) of every branch tip at its final place. */
    tips() {
      group.updateMatrixWorld();
      return tips.map((index) => {
        tmp.set(target[index * 3], target[index * 3 + 1], target[index * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
        return { index, x: (tmp.x * 0.5 + 0.5) * cssW, y: (0.5 - tmp.y * 0.5) * cssH };
      });
    },
    /** Light the branch from the trunk to this tip (or clear with -1). */
    lightPath(tip) {
      pathGoal.fill(0);
      pulse = { start: performance.now(), tip };
      wake();
    },
    onResize(callback) { onResize = callback; },
    /** Fit the tree into this box (CSS px, canvas space) and redraw. */
    setRegion(box) {
      region = box;
      place();
      const crown = tmp.set(0, 3, 0).applyMatrix4(group.matrixWorld).project(camera);
      bgMaterial.uniforms.uOrigin.value = [crown.x * 0.5 + 0.5, crown.y * 0.5 + 0.5];
      wake();
    },
    setVisible(on) { visible = on; if (on) wake(); },
    dispose() {
      visible = false;
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      pointerTarget.removeEventListener('pointermove', onPointer);
      pointerTarget.removeEventListener('pointerleave', onLeave);
      geometry.dispose(); lineGeometry.dispose(); bg.geometry.dispose();
      pointsMaterial.dispose(); bgMaterial.dispose(); lines.material.dispose();
      renderer.dispose();
    },
  };
}
