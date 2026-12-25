import * as THREE from 'three';
import type { RankInfo } from '../game/types';
import { createContactShadowTexture, createGroundTexture, createRedWhiteStripeTexture, createWoodTexture } from './textures';

function makeContactShadow(radius: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 28),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.016;
  return m;
}

export interface TimingRingsRig {
  group: THREE.Group;
  targetRing: THREE.Mesh;
  targetMat: THREE.MeshBasicMaterial;
  approachRing: THREE.Mesh;
  approachMat: THREE.MeshBasicMaterial;
  pulseDisk: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
  cueSprite: THREE.Sprite;
  poundCueTex: THREE.CanvasTexture;
  turnCueTex: THREE.CanvasTexture;
  goldPoundCueTex: THREE.CanvasTexture;
  goldTurnCueTex: THREE.CanvasTexture;
}

export interface KagamiShowcaseRig {
  group: THREE.Group;
  spinGroup: THREE.Group;
}

function createActionCueTexture(kind: 'pound' | 'turn', isBonus: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  const mainBg = kind === 'pound' ? '#E8453C' : '#17B0C4';
  const darkEdge = kind === 'pound' ? '#A3251D' : '#0B6F7E';
  const borderCol = isBonus ? '#FFF399' : '#FFFDF5';

  // Pill backdrop
  const x = 18;
  const y = 18;
  const w = 220;
  const h = 92;
  const r = 46;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = darkEdge;
  ctx.fill();

  ctx.save();
  ctx.translate(0, -4);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = mainBg;
  ctx.fill();
  ctx.lineWidth = isBonus ? 9 : 7;
  ctx.strokeStyle = borderCol;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 44px "M PLUS Rounded 1c", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const prefix = isBonus ? '★ ' : '';
  const txt = kind === 'pound' ? `${prefix}🔨 つく` : `${prefix}👐 かえす`;
  ctx.fillText(txt, 128, 66);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFujiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#FFFDF9');
  grad.addColorStop(0.24, '#F4F8FF');
  grad.addColorStop(0.30, '#DCE8F7');
  grad.addColorStop(0.38, '#5E8AC0');
  grad.addColorStop(0.72, '#4A73A8');
  grad.addColorStop(1.0, '#3C5D8A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Scalloped snow ridges around upper 32%
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 165);
  const bumps = 10;
  for (let i = bumps; i >= 0; i--) {
    const bx = (i / bumps) * 512;
    const by = i % 2 === 0 ? 150 : 196;
    ctx.lineTo(bx, by);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFanTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const cx = 256;
  const cy = 250;
  const r = 240;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, r);
  grad.addColorStop(0, '#FFF2A6');
  grad.addColorStop(0.55, '#F9C440');
  grad.addColorStop(1, '#E09214');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Red decorative sun motif arc
  ctx.beginPath();
  ctx.arc(cx, cy - 55, 62, 0, Math.PI * 2);
  ctx.fillStyle = '#E8453C';
  ctx.fill();

  // Golden bamboo ribs
  ctx.strokeStyle = 'rgba(130, 72, 10, 0.45)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();

  // Outer gold rim
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, Math.PI, 0);
  ctx.strokeStyle = '#FFF7D1';
  ctx.lineWidth = 7;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface ShrineEnvRig {
  group: THREE.Group;
  sunRays: THREE.Group;
  clouds: THREE.Group[];
  lanterns: THREE.Group[];
}

export function createUsu(): THREE.Group {
  const usu = new THREE.Group();
  const woodTex = createWoodTexture('#BA7A3F', '#864E21');
  const usuMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });

  // Carved wooden mortar silhouette using LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.0),
    new THREE.Vector2(0.84, 0.14),
    new THREE.Vector2(0.72, 0.44),
    new THREE.Vector2(0.84, 0.78),
    new THREE.Vector2(0.95, 1.02),
    new THREE.Vector2(0.95, 1.12),
    new THREE.Vector2(0.80, 1.12),
    new THREE.Vector2(0.72, 0.90),
    new THREE.Vector2(0.0, 0.85),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  const mesh = new THREE.Mesh(geo, usuMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  usu.add(mesh);

  // Inner dark recessed bowl
  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(0.76, 28),
    new THREE.MeshStandardMaterial({ color: 0x6f421e, roughness: 0.9 }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.88;
  inner.receiveShadow = true;
  usu.add(inner);

  // Festive red-white twisted collar rope tied around waist
  const ropeTex = createRedWhiteStripeTexture();
  ropeTex.repeat.set(4, 1);
  const rope = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.068, 12, 32),
    new THREE.MeshStandardMaterial({ map: ropeTex, roughness: 0.65 }),
  );
  rope.position.y = 0.56;
  rope.rotation.x = Math.PI / 2;
  usu.add(rope);

  // Front knot & two hanging tassels
  const knot = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.6 }),
  );
  knot.position.set(0, 0.56, 0.84);
  usu.add(knot);

  const tasselGeo = new THREE.ConeGeometry(0.05, 0.2, 10);
  const t1 = new THREE.Mesh(tasselGeo, new THREE.MeshStandardMaterial({ color: 0xfffbf2, roughness: 0.6 }));
  t1.position.set(-0.08, 0.42, 0.86);
  t1.rotation.z = 0.2;
  usu.add(t1);
  const t2 = new THREE.Mesh(tasselGeo, new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.6 }));
  t2.position.set(0.08, 0.42, 0.86);
  t2.rotation.z = -0.2;
  usu.add(t2);

  usu.add(makeContactShadow(1.18));

  return usu;
}

export function createMochi(): { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial } {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.0,
    emissive: 0xfff8eb,
    emissiveIntensity: 0.16,
  });
  // Slightly wider, pillowy pounded-rice cake shape (not a tall egg)
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.64, 32, 24), mat);
  mesh.position.y = 1.08;
  mesh.scale.set(1.12, 0.54, 1.12);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, mat };
}

export function createTimingRings(): TimingRingsRig {
  const group = new THREE.Group();
  group.position.set(0, 1.18, 0);

  const targetMat = new THREE.MeshBasicMaterial({
    color: 0xe8453c,
    transparent: true,
    opacity: 0.92,
  });
  const targetRing = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.068, 12, 48), targetMat);
  targetRing.rotation.x = Math.PI / 2;
  group.add(targetRing);

  const approachMat = new THREE.MeshBasicMaterial({
    color: 0xe8453c,
    transparent: true,
    opacity: 0.88,
  });
  const approachRing = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.06, 10, 48), approachMat);
  approachRing.rotation.x = Math.PI / 2;
  approachRing.position.y = 0.03;
  group.add(approachRing);

  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffd23f,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const pulseDisk = new THREE.Mesh(new THREE.CircleGeometry(0.94, 36), pulseMat);
  pulseDisk.rotation.x = -Math.PI / 2;
  pulseDisk.position.y = -0.02;
  group.add(pulseDisk);

  const poundCueTex = createActionCueTexture('pound', false);
  const turnCueTex = createActionCueTexture('turn', false);
  const goldPoundCueTex = createActionCueTexture('pound', true);
  const goldTurnCueTex = createActionCueTexture('turn', true);

  const cueSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: poundCueTex, transparent: true, depthTest: false }),
  );
  cueSprite.position.set(0, 1.25, 0);
  cueSprite.scale.set(1.65, 0.82, 1);
  cueSprite.renderOrder = 20;
  group.add(cueSprite);

  return {
    group,
    targetRing,
    targetMat,
    approachRing,
    approachMat,
    pulseDisk,
    pulseMat,
    cueSprite,
    poundCueTex,
    turnCueTex,
    goldPoundCueTex,
    goldTurnCueTex,
  };
}

function createKadomatsu(): THREE.Group {
  const g = new THREE.Group();

  // Straw base wrapped with dark brown rope
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xdfb878, roughness: 0.88 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.62, 16), baseMat);
  base.position.y = 0.31;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.85 });
  for (const ry of [0.16, 0.36, 0.54]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.038, 8, 20), ropeMat);
    ring.position.y = ry;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }

  // Fluffy green pine collar
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f7d44, roughness: 0.8 });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), pineMat);
    tuft.position.set(Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34);
    tuft.scale.set(1.1, 0.78, 1.1);
    tuft.castShadow = true;
    g.add(tuft);
  }

  // 3 Bamboo stalks at festive heights
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x63ad4a, roughness: 0.48 });
  const cutMat = new THREE.MeshStandardMaterial({ color: 0xeadfb8, roughness: 0.6 });
  const stalks: Array<[number, number, number]> = [
    [0, 1.65, -0.05],
    [-0.17, 1.32, 0.08],
    [0.17, 1.18, 0.08],
  ];
  for (const [x, h, z] of stalks) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, h, 14), bambooMat);
    stalk.position.set(x, h / 2 + 0.32, z);
    stalk.castShadow = true;
    g.add(stalk);

    const cut = new THREE.Mesh(new THREE.CircleGeometry(0.112, 14), cutMat);
    cut.position.set(x, h + 0.32, z + 0.01);
    cut.rotation.x = -Math.PI / 2 + 0.35;
    g.add(cut);
  }

  // Cute decorative red plum blossom dot
  const ume = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.5 }),
  );
  ume.position.set(0.02, 0.76, 0.46);
  g.add(ume);

  g.add(makeContactShadow(0.76));

  return g;
}

function createPaperLantern(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffece0,
      emissive: 0xff9e5e,
      emissiveIntensity: 0.35,
      roughness: 0.65,
    }),
  );
  body.scale.set(0.95, 1.28, 0.95);
  g.add(body);

  const capMat = new THREE.MeshStandardMaterial({ color: 0xd93a2b, roughness: 0.5 });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 12), capMat);
  topCap.position.y = 0.28;
  g.add(topCap);

  const botCap = topCap.clone();
  botCap.position.y = -0.28;
  g.add(botCap);

  const redStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.025, 8, 18),
    capMat,
  );
  redStripe.rotation.x = Math.PI / 2;
  g.add(redStripe);

  return g;
}

function createShide(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.02), mat);
    seg.position.set(i % 2 === 0 ? -0.05 : 0.05, -i * 0.16, 0);
    seg.rotation.z = i % 2 === 0 ? 0.35 : -0.35;
    g.add(seg);
  }
  return g;
}

function createCloud(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    emissive: 0xfff4df,
    emissiveIntensity: 0.2,
  });
  const puffs: Array<[number, number, number, number]> = [
    [0, 0, 0, 1.0],
    [-0.9, -0.15, 0, 0.76],
    [0.95, -0.12, 0, 0.8],
    [-0.45, 0.42, 0.1, 0.65],
    [0.45, 0.36, -0.1, 0.62],
  ];
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(x, y, z);
    m.scale.set(1.15, 0.85, 0.8);
    g.add(m);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createShrineEnvironment(): ShrineEnvRig {
  const group = new THREE.Group();

  // ---- Courtyard Circular Sand Platform ----
  const groundTex = createGroundTexture();
  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(8.6, 9.2, 0.4, 48),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 }),
  );
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  group.add(ground);

  // Extended lush meadow hills underneath
  const meadow = new THREE.Mesh(
    new THREE.CircleGeometry(60, 48),
    new THREE.MeshStandardMaterial({ color: 0xaad48e, roughness: 0.96 }),
  );
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.y = -0.42;
  meadow.receiveShadow = true;
  group.add(meadow);

  // ---- Festive Wooden Shrine Fence & Red-White Pillars (no trash-can posts!) ----
  const fenceWoodMat = new THREE.MeshStandardMaterial({ color: 0xb03324, roughness: 0.55 });
  const railGeo = new THREE.BoxGeometry(2.6, 0.14, 0.12);
  for (const side of [-1, 1]) {
    const fg = new THREE.Group();
    fg.position.set(side * 5.6, 0, -4.1);
    fg.rotation.y = side * -0.45;
    for (const px of [-1.1, 0, 1.1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.9, 10), fenceWoodMat);
      post.position.set(px, 0.45, 0);
      post.castShadow = true;
      fg.add(post);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xf6c43e, roughness: 0.35, metalness: 0.4 }),
      );
      cap.position.set(px, 0.94, 0);
      fg.add(cap);
    }
    const rTop = new THREE.Mesh(railGeo, fenceWoodMat);
    rTop.position.y = 0.7;
    fg.add(rTop);
    const rBot = new THREE.Mesh(railGeo, fenceWoodMat);
    rBot.position.y = 0.34;
    fg.add(rBot);
    group.add(fg);
  }

  // ---- Vermilion Torii Gate (鳥居) sized cleanly inside desktop viewport ----
  const torii = new THREE.Group();
  torii.position.set(0, 0, -6.5);
  torii.scale.setScalar(0.84);
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.45 });
  const darkCapMat = new THREE.MeshStandardMaterial({ color: 0x2f2523, roughness: 0.65 });

  const pillarGeo = new THREE.CylinderGeometry(0.28, 0.34, 5.2, 16);
  const pL = new THREE.Mesh(pillarGeo, vermilionMat);
  pL.position.set(-2.55, 2.6, 0);
  pL.castShadow = true;
  torii.add(pL);
  const pR = pL.clone();
  pR.position.x = 2.55;
  torii.add(pR);

  // Dark stone pillar bases
  const baseGeo = new THREE.CylinderGeometry(0.4, 0.44, 0.55, 16);
  const bL = new THREE.Mesh(baseGeo, darkCapMat);
  bL.position.set(-2.55, 0.27, 0);
  torii.add(bL);
  const bR = bL.clone();
  bR.position.x = 2.55;
  torii.add(bR);

  // Lower horizontal beam (nuki)
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.32, 0.3), vermilionMat);
  nuki.position.set(0, 4.15, 0);
  nuki.castShadow = true;
  torii.add(nuki);

  // Upper main lintel (kasagi) + dark cap
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.46, 0.62), vermilionMat);
  kasagi.position.set(0, 5.15, 0);
  kasagi.castShadow = true;
  torii.add(kasagi);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.2, 0.72), darkCapMat);
  cap.position.set(0, 5.45, 0);
  torii.add(cap);

  // Center plaque (額束)
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.92, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x261d1b, roughness: 0.5 }),
  );
  plaque.position.set(0, 4.65, 0.22);
  torii.add(plaque);
  const plaqueGold = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.74, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xf6c43e, roughness: 0.35, metalness: 0.45 }),
  );
  plaqueGold.position.set(0, 4.65, 0.3);
  torii.add(plaqueGold);

  // Shimenawa rope & white Shide zigzags
  const shimenawa = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.15, 10, 28, Math.PI * 0.65),
    new THREE.MeshStandardMaterial({ color: 0xe3c27d, roughness: 0.85 }),
  );
  shimenawa.position.set(0, 5.2, 0.34);
  shimenawa.rotation.z = Math.PI + Math.PI * 0.175;
  torii.add(shimenawa);

  for (const sx of [-1.15, 0, 1.15]) {
    const shide = createShide();
    shide.position.set(sx, sx === 0 ? 2.86 : 3.12, 0.38);
    torii.add(shide);
  }
  group.add(torii);

  // ---- Pair of Kadomatsu (門松) ----
  const kadoL = createKadomatsu();
  kadoL.position.set(-4.3, 0, -4.1);
  kadoL.rotation.y = 0.25;
  group.add(kadoL);

  const kadoR = createKadomatsu();
  kadoR.position.set(4.3, 0, -4.1);
  kadoR.rotation.y = -0.25;
  group.add(kadoR);

  // ---- Festive Red & White Bamboo Lantern Poles + Connecting Garland Rope ----
  const lanterns: THREE.Group[] = [];
  const lanternCoords: Array<[number, number, number]> = [
    [-3.8, 3.25, -4.4],
    [-2.55, 3.05, -4.75],
    [2.55, 3.05, -4.75],
    [3.8, 3.25, -4.4],
  ];
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5d3d28, roughness: 0.85 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7d4c2c, roughness: 0.72 });
  // Support poles on outer ends so lanterns are grounded!
  for (const sx of [-4.45, 4.45]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.8, 10), poleMat);
    pole.position.set(sx, 1.9, -4.25);
    pole.castShadow = true;
    group.add(pole);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), poleMat);
    cross.position.set(sx > 0 ? sx - 0.3 : sx + 0.3, 3.68, -4.25);
    group.add(cross);
  }
  const addCord = (a: THREE.Vector3, b: THREE.Vector3) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 6), ropeMat);
    cord.position.copy(mid);
    cord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(cord);
  };
  addCord(new THREE.Vector3(-4.2, 3.66, -4.25), new THREE.Vector3(-3.8, 3.45, -4.4));
  addCord(new THREE.Vector3(-3.8, 3.45, -4.4), new THREE.Vector3(-2.55, 3.28, -4.75));
  addCord(new THREE.Vector3(-2.55, 3.28, -4.75), new THREE.Vector3(-2.12, 3.42, -6.4));
  addCord(new THREE.Vector3(4.2, 3.66, -4.25), new THREE.Vector3(3.8, 3.45, -4.4));
  addCord(new THREE.Vector3(3.8, 3.45, -4.4), new THREE.Vector3(2.55, 3.28, -4.75));
  addCord(new THREE.Vector3(2.55, 3.28, -4.75), new THREE.Vector3(2.12, 3.42, -6.4));

  for (const [x, y, z] of lanternCoords) {
    const l = createPaperLantern();
    l.position.set(x, y, z);
    group.add(l);
    lanterns.push(l);
  }

  // ---- Distant Snow-Capped Mt. Fuji (富士山) clearly framed with iconic snowcap ----
  const fujiGroup = new THREE.Group();
  fujiGroup.position.set(-7.6, -0.45, -24);
  const fujiTex = createFujiTexture();
  // Bottom -> Top order gives OUTWARD-facing normals in LatheGeometry!
  const fujiPts: THREE.Vector2[] = [
    new THREE.Vector2(11.4, 0.0),
    new THREE.Vector2(8.8, 0.6),
    new THREE.Vector2(5.1, 2.9),
    new THREE.Vector2(2.8, 5.5),
    new THREE.Vector2(1.4, 7.45),
    new THREE.Vector2(0.0, 7.6),
  ];
  const fujiGeo = new THREE.LatheGeometry(fujiPts, 40);
  const fuv = fujiGeo.attributes.uv;
  for (let i = 0; i < fuv.count; i++) {
    const vy = fujiGeo.attributes.position.getY(i);
    fuv.setY(i, Math.max(0, Math.min(1, vy / 7.6)));
  }
  fuv.needsUpdate = true;
  fujiGeo.computeVertexNormals();
  const fujiMesh = new THREE.Mesh(
    fujiGeo,
    new THREE.MeshBasicMaterial({ map: fujiTex }),
  );
  fujiGroup.add(fujiMesh);
  group.add(fujiGroup);

  // Rolling festive green distant hill on right
  const rightHill = new THREE.Mesh(
    new THREE.SphereGeometry(9, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x8bc177, roughness: 0.95 }),
  );
  rightHill.position.set(11.2, -5.0, -21);
  rightHill.scale.set(1.4, 0.88, 1.0);
  group.add(rightHill);

  // ---- Cute Wooden Side Offering Box / Bucket / Mochi Tray ----
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0xd9a86c, roughness: 0.65 });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.4, 16), bucketMat);
  bucket.position.set(3.45, 0.2, 0.85);
  bucket.castShadow = true;
  bucket.receiveShadow = true;
  group.add(bucket);
  const bucketShadow = makeContactShadow(0.5);
  bucketShadow.position.set(3.45, 0.016, 0.85);
  group.add(bucketShadow);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.29, 16),
    new THREE.MeshStandardMaterial({ color: 0x76ddf4, roughness: 0.1, metalness: 0.2 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(3.45, 0.37, 0.85);
  group.add(water);

  // Small tray with cute finished mochi balls on left side
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.08, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x8a5631, roughness: 0.7 }),
  );
  tray.position.set(-3.45, 0.04, 0.95);
  tray.castShadow = true;
  tray.receiveShadow = true;
  group.add(tray);
  const trayShadow = makeContactShadow(0.8);
  trayShadow.position.set(-3.45, 0.015, 0.95);
  group.add(trayShadow);

  const miniMochiMat = new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.32 });
  for (const [mx, mz] of [
    [-0.24, -0.1],
    [0.05, 0.1],
    [0.28, -0.1],
  ]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), miniMochiMat);
    ball.scale.set(1.12, 0.64, 1.12);
    ball.position.set(-3.45 + mx, 0.14, 0.95 + mz);
    ball.castShadow = true;
    group.add(ball);
  }

  // ---- First Sunrise (初日の出) clearly peeking over right horizon ----
  const sunGroup = new THREE.Group();
  sunGroup.position.set(6.2, 5.2, -26);

  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 28, 22),
    new THREE.MeshBasicMaterial({ color: 0xffe478 }),
  );
  sunGroup.add(sunOrb);

  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(3.7, 36),
    new THREE.MeshBasicMaterial({ color: 0xfff3b5, transparent: true, opacity: 0.36 }),
  );
  sunHalo.position.z = -0.15;
  sunGroup.add(sunHalo);

  const sunRays = new THREE.Group();
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xfff0aa,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 12; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 11.2), rayMat);
    ray.rotation.z = (i * Math.PI) / 6;
    ray.position.z = -0.25;
    sunRays.add(ray);
  }
  sunGroup.add(sunRays);
  group.add(sunGroup);

  // ---- Drifting Stylized Clouds clearly framed in the upper sky ----
  const clouds: THREE.Group[] = [];
  const cloudPlacements: Array<[number, number, number, number]> = [
    [-11.5, 6.4, -22, 1.25],
    [10.2, 7.2, -23, 1.1],
    [1.8, 7.9, -25, 1.2],
  ];
  for (const [x, y, z, s] of cloudPlacements) {
    const c = createCloud(s);
    c.position.set(x, y, z);
    group.add(c);
    clouds.push(c);
  }

  return { group, sunRays, clouds, lanterns };
}

export function createKagamiMochiShowcase(rank: RankInfo): KagamiShowcaseRig {
  const group = new THREE.Group();
  const spinGroup = new THREE.Group();
  group.add(spinGroup);

  // Compact refined wooden Sanbo stand (三方)
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xe6c391, roughness: 0.62 });
  const ped = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 1.05), woodMat);
  ped.position.y = 0.36;
  ped.castShadow = true;
  ped.receiveShadow = true;
  spinGroup.add(ped);
  const sanboShadow = makeContactShadow(1.42);
  sanboShadow.position.y = -0.27;
  group.add(sanboShadow);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.16, 1.95), woodMat);
  tray.position.y = 0.78;
  tray.castShadow = true;
  tray.receiveShadow = true;
  spinGroup.add(tray);

  // Authentic 四方紅 (Shihobeni): white paper sheet with crisp vermilion border
  const paperRed = new THREE.Mesh(
    new THREE.BoxGeometry(1.86, 0.025, 1.86),
    new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.72 }),
  );
  paperRed.position.y = 0.875;
  spinGroup.add(paperRed);

  const paperWhite = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.032, 1.68),
    new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.76 }),
  );
  paperWhite.position.y = 0.882;
  spinGroup.add(paperWhite);

  // Authentic plump WHITE 2-tier Kagami Mochi (no distracting grey hanging shards or floating gold ring!)
  const mochiMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    roughness: 0.26,
    metalness: 0.0,
    emissive: rank.isGold ? 0xffe8a3 : 0xfff3df,
    emissiveIntensity: rank.isGold ? 0.2 : 0.08,
  });

  // Lower flat plump round mochi
  const bottomMochi = new THREE.Mesh(new THREE.SphereGeometry(0.84, 36, 26), mochiMat);
  bottomMochi.scale.set(1.0, 0.44, 1.0);
  bottomMochi.position.y = 1.24;
  bottomMochi.castShadow = true;
  bottomMochi.receiveShadow = true;
  spinGroup.add(bottomMochi);

  // Upper plump round mochi (~0.72 ratio)
  const topMochi = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 24), mochiMat);
  topMochi.scale.set(1.0, 0.48, 1.0);
  topMochi.position.y = 1.76;
  topMochi.castShadow = true;
  topMochi.receiveShadow = true;
  spinGroup.add(topMochi);

  // Vivid glossy Daidai (Mikan) clearly seated on top!
  const mikan = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xff8008,
      roughness: 0.26,
      emissive: 0xff5a00,
      emissiveIntensity: 0.14,
    }),
  );
  mikan.scale.set(1.08, 0.86, 1.08);
  mikan.position.y = 2.22;
  mikan.castShadow = true;
  spinGroup.add(mikan);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.04, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b6e22, roughness: 0.7 }),
  );
  stem.position.y = 2.47;
  spinGroup.add(stem);

  const leaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x2fa84a, roughness: 0.45 }),
  );
  leaf.position.set(0.14, 2.48, 0.02);
  leaf.scale.set(1.55, 0.28, 0.78);
  leaf.rotation.z = 0.35;
  spinGroup.add(leaf);

  // Clean Sanbo base — no floating ring hovering around bottom mochi!
  // Crisp golden folding fan cleanly BEHIND mochi (no blurry halo ring!)
  if (rank.rank === 'S' || rank.rank === 'A') {
    const fanTex = createFanTexture();
    const fan = new THREE.Mesh(
      new THREE.CircleGeometry(1.45, 32, 0, Math.PI),
      new THREE.MeshBasicMaterial({
        map: fanTex,
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
    fan.position.set(0, 1.38, -1.25);
    group.add(fan);
  }

  return { group, spinGroup };
}
