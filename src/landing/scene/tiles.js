/* Interactive glass icon tiles that orbit the stage (the DIGIT-style "app icons").
   Each tile is a shortcut to something that already exists on the page — a
   capability step, a mandate in the mandate book, the contact band — so the
   canvas never holds content or actions that keyboard and screen-reader users
   cannot reach through the normal page. Hover lifts and lights a tile and shows
   its name; click runs its action. */
import {
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* 24×24 stroke icons; the first five match src/landing/Primitives.jsx. */
const ICONS = {
  search: 'M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l5 5M8 10.5h5M10.5 8v5',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
  network: 'M8 2h8v6H8ZM2 16h7v6H2ZM15 16h7v6h-7ZM12 8v4H5.5v4M12 12h6.5v4',
  shield: 'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6ZM8 12l3 3 5-6',
  mail: 'M3 5h18v14H3ZM3 6l9 7 9-7',
  pulse: 'M2 12h4l3-8 4 16 3-8h6',
  chart: 'M4 20V11M10 20V5M16 20v-6M21 20H3',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z',
};

function iconTexture(name, anisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const s = (size / 24) * 0.5;
  ctx.translate(size / 2 - 12 * s, size / 2 - 12 * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = new Path2D(ICONS[name] || ICONS.search);
  ctx.strokeStyle = 'rgba(90, 185, 232, 0.85)';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(90, 185, 232, 1)';
  ctx.shadowBlur = 26;
  ctx.stroke(path);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#f4f8fb';
  ctx.lineWidth = 1.55;
  ctx.stroke(path);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function glowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

const INTERACTIVE = 'a, button, input, textarea, select, summary, label, [role="tab"], [tabindex], .ex-header';

export function createTiles({ scene, renderer, camera, items, onTileClick, labelEl }) {
  const pmrem = new PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();

  const ambient = new AmbientLight('#9fc7e0', 0.45);
  const key = new DirectionalLight('#ffffff', 1.1);
  key.position.set(-5, 7, 9);
  const accentLight = new PointLight('#5ab9e8', 26, 14, 1.6);
  scene.add(ambient, key, accentLight);

  const root = new Group();
  scene.add(root);
  const bodyGeometry = new RoundedBoxGeometry(1, 1, 0.24, 8, 0.2);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const faceGeometry = new PlaneGeometry(0.82, 0.82);
  const glowGeometry = new PlaneGeometry(2.3, 2.3);
  const glowMap = glowTexture();
  const accent = new Color('#5ab9e8');

  const tiles = items.map((item, index) => {
    const group = new Group();
    const body = new Mesh(bodyGeometry, new MeshPhysicalMaterial({
      color: '#06182a', roughness: 0.18, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05,
      envMapIntensity: 0.55, specularIntensity: 1, sheen: 0.6, sheenRoughness: 0.35, sheenColor: accent,
      emissive: accent, emissiveIntensity: 0.05,
    }));
    const map = iconTexture(item.icon, anisotropy);
    const face = new Mesh(faceGeometry, new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    face.position.z = 0.125;
    const glow = new Mesh(glowGeometry, new MeshBasicMaterial({
      map: glowMap, color: accent, transparent: true, opacity: 0.12, depthWrite: false, blending: AdditiveBlending,
    }));
    glow.position.z = -0.2;
    group.add(glow, body, face);
    body.userData.tile = index;
    root.add(group);
    return {
      item, group, body, face, glow, map,
      pos: new Vector3(0, -4, 0), hover: 0, pulse: 0, hi: 0, seed: index * 1.37,
    };
  });

  const raycaster = new Raycaster();
  const pointer = new Vector2(9, 9);
  const pointerPx = { x: -1, y: -1 };
  let allowed = false;
  let hovered = -1;
  let enabled = true;
  let angle = 0;
  let orbit = 1;
  const tmp = new Vector3();
  const lift = new Vector3(-1.3, 1.7, 1.6);
  const bodies = tiles.map((t) => t.body);

  const onMove = (event) => {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
    pointerPx.x = event.clientX;
    pointerPx.y = event.clientY;
    const target = event.target instanceof Element ? event.target : null;
    // Only over the open dark stage — never steal hover or clicks from page content.
    allowed = Boolean(target && target.closest('[data-stage], [data-stage-steps]') && !target.closest(INTERACTIVE));
  };
  const onLeave = () => { allowed = false; };
  const onClick = (event) => {
    if (!enabled || hovered < 0 || !allowed) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest(INTERACTIVE)) return;
    tiles[hovered].pulse = 1;
    onTileClick?.(tiles[hovered].item.action);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  window.addEventListener('click', onClick);

  const setHovered = (index) => {
    if (index === hovered) return;
    hovered = index;
    document.body.classList.toggle('tt-tile-hover', index >= 0);
    if (labelEl) {
      labelEl.classList.toggle('is-visible', index >= 0);
      if (index >= 0) labelEl.querySelector('[data-label]').textContent = tiles[index].item.label;
    }
  };

  return {
    /** p: blended tile layout; hi: index of the tile to bring forward; focus: world position. */
    update(dt, time, { p, hi, focus, offset, scale, width, height }) {
      const k = (r) => 1 - Math.exp(-dt * r);
      // The orbit eases to a stop while a tile is hovered, so it stays under the pointer to be clicked.
      orbit += ((hovered >= 0 ? 0 : 1) - orbit) * k(hovered >= 0 ? 12 : 2);
      angle += p.speed * dt * orbit;
      accentLight.position.copy(focus).add(tmp.set(0, 0.6, 2.5));

      // Hover test (cheap: nine boxes).
      if (enabled && allowed) {
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(bodies, false)[0];
        setHovered(hit ? hit.object.userData.tile : -1);
      } else {
        setHovered(-1);
      }

      const n = tiles.length;
      tiles.forEach((tile, index) => {
        const isHi = index === hi;
        const a = angle + (index / n) * Math.PI * 2;
        if (isHi) {
          tmp.copy(focus).add(lift);
        } else {
          tmp.set(
            offset[0] + (p.cx + Math.cos(a) * p.r) * scale,
            offset[1] + (p.cy + Math.sin(a) * p.r * p.ry + Math.sin(time * 0.7 + tile.seed) * 0.12 * (1 - tile.hover)) * scale,
            Math.sin(a) * p.r * p.rz * scale + 0.6,
          );
        }
        tile.hover += ((index === hovered ? 1 : 0) - tile.hover) * k(9);
        tile.hi += ((isHi ? 1 : 0) - tile.hi) * k(4);
        tile.pulse = Math.max(0, tile.pulse - dt * 1.8);
        tmp.z += tile.hover * 0.9;
        tile.pos.lerp(tmp, k(2.2 + index * 0.12));
        tile.group.position.copy(tile.pos);
        const s = p.scale * (1 + tile.hover * 0.32 + tile.hi * 0.75 + Math.sin(tile.pulse * Math.PI) * 0.25);
        tile.group.scale.setScalar(s);

        // Face the camera with a slow individual wobble; hovered tiles straighten up.
        tile.group.lookAt(camera.position);
        const wobble = (1 - tile.hover) * (p.tumble ? 0.9 : 0.22);
        tile.group.rotateZ(Math.sin(time * 0.6 + tile.seed) * wobble * 0.6);
        tile.group.rotateX(Math.cos(time * 0.5 + tile.seed) * wobble * 0.5);
        tile.group.rotateY(Math.sin(time * 0.4 + tile.seed * 2) * wobble);

        tile.body.material.emissiveIntensity = 0.05 + tile.hover * 0.55 + tile.hi * 0.32;
        tile.glow.material.opacity = 0.1 + tile.hover * 0.75 + tile.hi * 0.55 + tile.pulse * 0.4;
      });

      if (labelEl && hovered >= 0) {
        tiles[hovered].group.getWorldPosition(tmp).project(camera);
        const x = (tmp.x * 0.5 + 0.5) * width;
        const y = (0.5 - tmp.y * 0.5) * height;
        labelEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y - 62 * tiles[hovered].group.scale.x)}px, 0) translate(-50%, -100%)`;
      }
    },
    setEnabled(on) {
      enabled = on;
      if (!on) setHovered(-1);
    },
    dispose() {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('click', onClick);
      document.body.classList.remove('tt-tile-hover');
      tiles.forEach((t) => { t.body.material.dispose(); t.face.material.dispose(); t.glow.material.dispose(); t.map.dispose(); });
      bodyGeometry.dispose(); faceGeometry.dispose(); glowGeometry.dispose(); glowMap.dispose();
      envRT.dispose();
    },
  };
}
