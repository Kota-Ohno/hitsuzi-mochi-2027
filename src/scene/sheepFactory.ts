import * as THREE from 'three';
import { createContactShadowTexture, createWoodTexture } from './textures';

// Shared module-level geometries so all 7 sheep reuse the same GPU vertex buffers
const SHARED_UNIT_SPHERE = new THREE.SphereGeometry(1, 14, 12);
const SHARED_FACE_SPHERE = new THREE.SphereGeometry(1, 20, 16);
const SHARED_LEG_GEO = new THREE.CapsuleGeometry(0.14, 0.24, 6, 12);
const SHARED_HORN_GEO = new THREE.TorusGeometry(0.14, 0.055, 10, 18, Math.PI * 1.45);
const SHARED_EAR_GEO = new THREE.CapsuleGeometry(0.08, 0.24, 6, 10);
const SHARED_SHADOW_GEO = new THREE.CircleGeometry(0.76, 24);
const SHARED_BLUSH_MAT = new THREE.MeshBasicMaterial({ color: 0xff8ea3, transparent: true, opacity: 0.72 });
const SHARED_EYE_MAT = new THREE.MeshStandardMaterial({ color: 0x1a1312, roughness: 0.1 });
const SHARED_WHITE_BASIC = new THREE.MeshBasicMaterial({ color: 0xffffff });
const SHARED_NOSE_MAT = new THREE.MeshStandardMaterial({ color: 0x7b5244, roughness: 0.5 });
const SHARED_SMILE_MAT = new THREE.MeshBasicMaterial({ color: 0x6b4538 });
const SHARED_SHADOW_MAT = new THREE.MeshBasicMaterial({
  map: undefined as unknown as THREE.CanvasTexture,
  transparent: true,
  depthWrite: false,
});
let shadowMatReady = false;
function getSheepShadowMat(): THREE.MeshBasicMaterial {
  if (!shadowMatReady) {
    SHARED_SHADOW_MAT.map = createContactShadowTexture();
    SHARED_SHADOW_MAT.needsUpdate = true;
    shadowMatReady = true;
  }
  return SHARED_SHADOW_MAT;
}

export type SheepRole = 'pounder' | 'turner' | 'spectator';

export interface SheepRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  kineYawGroup?: THREE.Group;
  kineGroup?: THREE.Group;
  dizzyGroup?: THREE.Group;
  mikanHat?: THREE.Group;
  eyeLeft: THREE.Group;
  eyeRight: THREE.Group;
  accentMat: THREE.MeshStandardMaterial;
  baseAccentColor: number;
  baseY: number;
}

export interface SheepOptions {
  woolColor?: number;
  faceColor?: number;
  accentColor?: number;
  scale?: number;
  hasMikan?: boolean;
}

function createStarMesh(color: number): THREE.Mesh {
  const shape = new THREE.Shape();
  const outer = 0.14;
  const inner = 0.06;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
  geo.center();
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color }),
  );
}

export function createSheepCharacter(role: SheepRole, options: SheepOptions = {}): SheepRig {
  const woolColor = options.woolColor ?? 0xfffaf0;
  const faceColor = options.faceColor ?? 0xf9dfc4;
  const accentColor =
    options.accentColor ?? (role === 'pounder' ? 0xe8453c : role === 'turner' ? 0x1fb6c9 : 0xffb703);
  const scale = options.scale ?? 1.0;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft grounded contact shadow beneath sheep hooves
  const shadowDisc = new THREE.Mesh(SHARED_SHADOW_GEO, getSheepShadowMat());
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const woolMat = new THREE.MeshStandardMaterial({
    color: woolColor,
    roughness: 0.92,
    metalness: 0.0,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: faceColor,
    roughness: 0.65,
    metalness: 0.0,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: 0x5d4332,
    roughness: 0.7,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0xdca165,
    roughness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.6,
  });
  const whiteClothMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf8,
    roughness: 0.65,
  });

  // ---- Cute stubby legs ----
  const legL = new THREE.Mesh(SHARED_LEG_GEO, hoofMat);
  legL.position.set(-0.24, 0.22, 0.05);
  legL.castShadow = true;
  bodyGroup.add(legL);

  const legR = new THREE.Mesh(SHARED_LEG_GEO, hoofMat);
  legR.position.set(0.24, 0.22, 0.05);
  legR.castShadow = true;
  bodyGroup.add(legR);

  // ---- Fluffy Cloud Body (cluster of shared unit spheres scaled per puff) ----
  const coreBody = new THREE.Mesh(SHARED_FACE_SPHERE, woolMat);
  coreBody.position.set(0, 0.88, 0);
  coreBody.scale.set(0.62 * 1.06, 0.62 * 0.95, 0.62);
  coreBody.castShadow = true;
  coreBody.receiveShadow = true;
  bodyGroup.add(coreBody);

  const fluffOffsets: Array<[number, number, number, number]> = [
    [0.42, 0.95, 0.22, 0.34],
    [-0.42, 0.95, 0.22, 0.34],
    [0.45, 0.82, -0.25, 0.32],
    [-0.45, 0.82, -0.25, 0.32],
    [0, 1.15, -0.32, 0.36],
    [0.24, 1.15, 0.28, 0.3],
    [-0.24, 1.15, 0.28, 0.3],
    [0.22, 0.66, 0.36, 0.28],
    [-0.22, 0.66, 0.36, 0.28],
    [0, 0.68, -0.42, 0.32],
  ];
  for (const [x, y, z, r] of fluffOffsets) {
    const puff = new THREE.Mesh(SHARED_UNIT_SPHERE, woolMat);
    puff.position.set(x, y, z);
    puff.scale.setScalar(r);
    puff.castShadow = true;
    bodyGroup.add(puff);
  }

  // Puff tail
  const tail = new THREE.Mesh(SHARED_UNIT_SPHERE, woolMat);
  tail.position.set(0, 0.82, -0.68);
  tail.scale.setScalar(0.24);
  tail.castShadow = true;
  bodyGroup.add(tail);

  // Festive Happi sash around belly for pounder/turner
  if (role !== 'spectator') {
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.09, 10, 24), accentMat);
    sash.position.set(0, 0.82, 0.02);
    sash.rotation.x = Math.PI / 2;
    sash.scale.set(1.05, 1.0, 1.1);
    bodyGroup.add(sash);

    // Cute white collar trim on chest
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.075, 10, 20), whiteClothMat);
    collar.position.set(0, 1.24, 0.14);
    collar.rotation.x = Math.PI / 2.25;
    bodyGroup.add(collar);
  }

  // ---- Head Group ----
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0.34);
  bodyGroup.add(headGroup);

  // Rounded warm face
  const face = new THREE.Mesh(SHARED_FACE_SPHERE, faceMat);
  face.scale.set(0.46 * 1.08, 0.46 * 0.94, 0.46 * 0.96);
  face.castShadow = true;
  headGroup.add(face);

  // Fluffy head cloud crown (forelock)
  const crownPuffs: Array<[number, number, number, number]> = [
    [0, 0.38, -0.02, 0.28],
    [-0.24, 0.32, -0.04, 0.22],
    [0.24, 0.32, -0.04, 0.22],
    [0, 0.28, -0.26, 0.32],
    [-0.32, 0.16, -0.18, 0.24],
    [0.32, 0.16, -0.18, 0.24],
  ];
  for (const [x, y, z, r] of crownPuffs) {
    const puff = new THREE.Mesh(SHARED_UNIT_SPHERE, woolMat);
    puff.position.set(x, y, z);
    puff.scale.setScalar(r);
    puff.castShadow = true;
    headGroup.add(puff);
  }

  // Cute curled caramel horns
  const hornL = new THREE.Mesh(SHARED_HORN_GEO, hornMat);
  hornL.position.set(-0.34, 0.34, -0.08);
  hornL.rotation.set(0.35, -0.55, 0.6);
  hornL.castShadow = true;
  headGroup.add(hornL);

  const hornR = new THREE.Mesh(SHARED_HORN_GEO, hornMat);
  hornR.position.set(0.34, 0.34, -0.08);
  hornR.rotation.set(0.35, 0.55, -0.6);
  hornR.castShadow = true;
  headGroup.add(hornR);

  // Floppy ears
  const leftEar = new THREE.Group();
  leftEar.position.set(-0.48, 0.05, -0.04);
  const earMeshL = new THREE.Mesh(SHARED_EAR_GEO, faceMat);
  earMeshL.position.set(-0.14, -0.08, 0);
  earMeshL.rotation.z = Math.PI / 2.6;
  earMeshL.castShadow = true;
  leftEar.add(earMeshL);
  headGroup.add(leftEar);

  const rightEar = new THREE.Group();
  rightEar.position.set(0.48, 0.05, -0.04);
  const earMeshR = new THREE.Mesh(SHARED_EAR_GEO, faceMat);
  earMeshR.position.set(0.14, -0.08, 0);
  earMeshR.rotation.z = -Math.PI / 2.6;
  earMeshR.castShadow = true;
  rightEar.add(earMeshR);
  headGroup.add(rightEar);

  // Glossy dark eyes with bright catchlights (oversized & extra cute!)
  const makeEye = (x: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, 0.405);
    const pupil = new THREE.Mesh(SHARED_UNIT_SPHERE, SHARED_EYE_MAT);
    pupil.scale.set(0.104 * 0.96, 0.104 * 1.12, 0.104 * 0.58);
    g.add(pupil);

    const shine = new THREE.Mesh(SHARED_UNIT_SPHERE, SHARED_WHITE_BASIC);
    shine.scale.setScalar(0.036);
    shine.position.set(0.028, 0.04, 0.052);
    g.add(shine);

    const miniShine = new THREE.Mesh(SHARED_UNIT_SPHERE, SHARED_WHITE_BASIC);
    miniShine.scale.setScalar(0.017);
    miniShine.position.set(-0.026, -0.032, 0.05);
    g.add(miniShine);
    return g;
  };
  const eyeLeft = makeEye(-0.185);
  const eyeRight = makeEye(0.185);
  headGroup.add(eyeLeft, eyeRight);

  // Rosy blush cheeks
  const blushL = new THREE.Mesh(SHARED_UNIT_SPHERE, SHARED_BLUSH_MAT);
  blushL.position.set(-0.29, -0.1, 0.36);
  blushL.scale.set(0.085 * 1.25, 0.085 * 0.72, 0.085 * 0.35);
  headGroup.add(blushL);

  const blushR = blushL.clone();
  blushR.position.x = 0.29;
  headGroup.add(blushR);

  // Cute tiny nose & smile
  const nose = new THREE.Mesh(SHARED_UNIT_SPHERE, SHARED_NOSE_MAT);
  nose.position.set(0, -0.075, 0.44);
  nose.scale.set(0.04 * 1.25, 0.04 * 0.85, 0.04 * 0.65);
  headGroup.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.016, 8, 12, Math.PI),
    SHARED_SMILE_MAT,
  );
  smile.position.set(0, -0.12, 0.435);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Festive Hachimaki headband for main actors
  if (role !== 'spectator') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 10, 26), accentMat);
    band.position.set(0, 0.24, 0.02);
    band.rotation.x = Math.PI / 2 - 0.14;
    band.scale.set(1.06, 1.0, 1.0);
    headGroup.add(band);

    // Side knot ribbon tails
    const knotSide = role === 'pounder' ? -1 : 1;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), whiteClothMat);
    knot.position.set(knotSide * 0.46, 0.23, 0.08);
    headGroup.add(knot);

    const ribbonGeo = new THREE.BoxGeometry(0.05, 0.22, 0.02);
    const r1 = new THREE.Mesh(ribbonGeo, accentMat);
    r1.position.set(knotSide * 0.52, 0.14, 0.08);
    r1.rotation.z = knotSide * -0.45;
    headGroup.add(r1);
    const r2 = new THREE.Mesh(ribbonGeo, whiteClothMat);
    r2.position.set(knotSide * 0.55, 0.17, 0.02);
    r2.rotation.z = knotSide * -0.9;
    headGroup.add(r2);
  }

  // Optional tiny cute mikan balanced on spectator lamb head!
  let mikanHat: THREE.Group | undefined;
  if (options.hasMikan) {
    mikanHat = new THREE.Group();
    mikanHat.position.set(0, 0.64, 0.02);
    const mikan = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.35 }),
    );
    mikan.scale.set(1.08, 0.88, 1.08);
    mikan.castShadow = true;
    mikanHat.add(mikan);

    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x3ba64d, roughness: 0.6 }),
    );
    leaf.position.set(0.06, 0.16, 0);
    leaf.scale.set(1.4, 0.32, 0.7);
    leaf.rotation.z = 0.45;
    mikanHat.add(leaf);
    headGroup.add(mikanHat);
  }

  // ---- Arms ----
  const makeArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.56, 1.04, 0.18);
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), woolMat);
    sleeve.position.set(side * 0.06, -0.02, 0.08);
    sleeve.castShadow = true;
    g.add(sleeve);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.32, 6, 10), role === 'turner' ? new THREE.MeshStandardMaterial({ color: 0xd9f7ff, roughness: 0.25 }) : hoofMat);
    arm.position.set(side * 0.05, -0.1, 0.28);
    arm.rotation.x = Math.PI / 2.2;
    arm.castShadow = true;
    g.add(arm);
    return g;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  if (role === 'pounder') {
    // Pounder grips the Kine handle with attached paws inside kineGroup so hands never detach during swing!
    leftArm.visible = false;
    rightArm.visible = false;
  }
  bodyGroup.add(leftArm, rightArm);

  // ---- Wooden Kine (mallet) with independent yaw pivot so it aims DEAD-CENTER at Usu (0, y, 0)! ----
  let kineYawGroup: THREE.Group | undefined;
  let kineGroup: THREE.Group | undefined;
  if (role === 'pounder') {
    const woodTex = createWoodTexture('#D49757', '#9B5F2B');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.68 });
    const kineEndMat = new THREE.MeshStandardMaterial({ color: 0xedd1aa, roughness: 0.65 });

    // Pivot sits high enough that mallet bottom cap kisses mochi top (Y~1.19) at pitch=0.0!
    kineYawGroup = new THREE.Group();
    kineYawGroup.position.set(0.1, 1.44, 0.34);
    bodyGroup.add(kineYawGroup);

    kineGroup = new THREE.Group();
    kineYawGroup.add(kineGroup);

    // Handle pointing strictly along +Z from behind grip to mallet center (z=1.58)
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 1.78, 14), woodMat);
    handle.position.set(0, 0.0, 0.69);
    handle.rotation.x = Math.PI / 2;
    handle.castShadow = true;
    kineGroup.add(handle);

    // Two cute brown hoof-grip paws clamped cleanly onto the Kine handle!
    const pawGeo = new THREE.SphereGeometry(0.135, 12, 10);
    const pawRear = new THREE.Mesh(pawGeo, hoofMat);
    pawRear.scale.set(1.05, 0.9, 1.15);
    pawRear.position.set(-0.04, 0.02, 0.04);
    pawRear.castShadow = true;
    kineGroup.add(pawRear);

    const pawFront = new THREE.Mesh(pawGeo, hoofMat);
    pawFront.scale.set(1.05, 0.9, 1.15);
    pawFront.position.set(0.04, -0.01, 0.36);
    pawFront.castShadow = true;
    kineGroup.add(pawFront);

    // Chunky wooden mallet head centered at z = 1.58 (matches Usu center distance!)
    const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.74, 22), woodMat);
    mallet.position.set(0, 0.0, 1.58);
    mallet.castShadow = true;
    mallet.receiveShadow = true;
    kineGroup.add(mallet);

    // Slight bevel caps with lighter wood
    const capGeo = new THREE.CircleGeometry(0.23, 22);
    const capBottom = new THREE.Mesh(capGeo, kineEndMat);
    capBottom.position.set(0, -0.372, 1.58);
    capBottom.rotation.x = Math.PI / 2;
    kineGroup.add(capBottom);
    const capTop = new THREE.Mesh(capGeo, kineEndMat);
    capTop.position.set(0, 0.372, 1.58);
    capTop.rotation.x = -Math.PI / 2;
    kineGroup.add(capTop);

    // Festive red band wrapped around mallet center
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.252, 0.252, 0.14, 22),
      accentMat,
    );
    band.position.set(0, 0.0, 1.58);
    kineGroup.add(band);
  }

  // ---- Dizzy Stars (hidden until bonk) for Turner ----
  let dizzyGroup: THREE.Group | undefined;
  if (role === 'turner') {
    dizzyGroup = new THREE.Group();
    dizzyGroup.position.set(0, 0.72, 0);
    dizzyGroup.visible = false;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const star = createStarMesh(i % 2 === 0 ? 0xffd23f : 0xff7b54);
      star.position.set(Math.cos(a) * 0.56, Math.sin(i) * 0.08, Math.sin(a) * 0.56);
      dizzyGroup.add(star);
    }
    headGroup.add(dizzyGroup);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftEar,
    rightEar,
    kineYawGroup,
    kineGroup,
    dizzyGroup,
    mikanHat,
    eyeLeft,
    eyeRight,
    accentMat,
    baseAccentColor: accentColor,
    baseY: 0,
  };
}
