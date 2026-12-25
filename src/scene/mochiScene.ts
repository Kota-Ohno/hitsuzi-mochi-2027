import * as THREE from 'three';
import type { ActionType, GameSnapshot, HitEventPayload, MissEventPayload, RankInfo } from '../game/types';
import { ParticleSystem } from './particles';
import {
  createKagamiMochiShowcase,
  createMochi,
  createShrineEnvironment,
  createTimingRings,
  createUsu,
  type KagamiShowcaseRig,
  type ShrineEnvRig,
  type TimingRingsRig,
} from './propsFactory';
import { createSheepCharacter, type SheepRig } from './sheepFactory';
import { createSkyTexture } from './textures';

export class MochiScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private env: ShrineEnvRig;
  private particles: ParticleSystem;

  private mainStageGroup = new THREE.Group();
  private usu: THREE.Group;
  private mochiMesh: THREE.Mesh;
  private mochiMat: THREE.MeshStandardMaterial;
  private timingRings: TimingRingsRig;

  private pounder: SheepRig;
  private turner: SheepRig;
  private spectators: SheepRig[] = [];

  private resultRig: KagamiShowcaseRig | null = null;
  private resultSheepL: SheepRig;
  private resultSheepR: SheepRig;
  private activeRankKey: string | null = null;

  // Dynamic spring/animation state
  private elapsed = 0;
  private mochiScaleY = 0.54;
  private mochiVelY = 0;
  private mochiPosY = 1.08;
  private mochiPosVelY = 0;
  private mochiFlipAngle = 0;
  private mochiFlipTarget = 0;

  private poundStrikeAnim = 0; // 1 -> 0 after hitting
  private turnFlipAnim = 0; // 1 -> 0 after flipping
  private bonkAnim = 0; // >0 dizzy/bonked state
  private shakeStrength = 0;
  private ringFlash = 0;

  private readonly mochiOrigin = new THREE.Vector3(0, 1.18, 0);
  private readonly baseCamPos = new THREE.Vector3(0, 4.35, 8.6);
  private readonly baseLookAt = new THREE.Vector3(0, 1.5, -0.4);

  // Pre-allocated scratch objects to eliminate per-frame GC allocations
  private readonly _tmpCamPos = new THREE.Vector3();
  private readonly _tmpLookAt = new THREE.Vector3();
  private readonly _tmpSunNormal = new THREE.Color(0xfff4da);
  private readonly _tmpSunFever = new THREE.Color(0xffe9a8);
  private readonly _tmpMochiNormal = new THREE.Color(0xffffff);
  private readonly _tmpMochiFever = new THREE.Color(0xffe566);
  private readonly _tmpEmissiveNormal = new THREE.Color(0xfff8eb);
  private readonly _tmpEmissiveFever = new THREE.Color(0xffb703);
  private readonly _tmpGoldAccent = new THREE.Color(0xffc82c);
  private readonly _tmpPounderAccent = new THREE.Color(0xe8453c);
  private readonly _tmpTurnerAccent = new THREE.Color(0x17b0c4);
  private readonly _tmpConfettiOrigin = new THREE.Vector3(0, 1.63, -0.2);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const isMobile = Math.min(window.innerWidth, window.innerHeight) <= 768;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = createSkyTexture();
    this.scene.fog = new THREE.FogExp2(0xffe9cc, 0.014);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseLookAt);

    // Cheerful New Year Morning Lighting (crisp shadow map for grounded toy-diorama depth)
    this.hemiLight = new THREE.HemisphereLight(0xd9efff, 0xe8b97c, 0.86);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4da, 1.78);
    this.sunLight.position.set(6, 11, 7);
    this.sunLight.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 35;
    this.sunLight.shadow.camera.left = -8;
    this.sunLight.shadow.camera.right = 8;
    this.sunLight.shadow.camera.top = 8;
    this.sunLight.shadow.camera.bottom = -4;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0xffcb80, 0.55);
    rimLight.position.set(-5, 5, -6);
    this.scene.add(rimLight);

    // Environment
    this.env = createShrineEnvironment();
    this.scene.add(this.env.group);

    // Main Gameplay Stage
    this.scene.add(this.mainStageGroup);

    this.usu = createUsu();
    this.mainStageGroup.add(this.usu);

    const mochi = createMochi();
    this.mochiMesh = mochi.mesh;
    this.mochiMat = mochi.mat;
    this.mainStageGroup.add(this.mochiMesh);

    this.timingRings = createTimingRings();
    this.mainStageGroup.add(this.timingRings.group);

    // Left: Pounder Sheep (red hachimaki + wooden kine), angled 3/4 toward camera so BOTH eyes shine!
    this.pounder = createSheepCharacter('pounder', {
      woolColor: 0xfffaf0,
      accentColor: 0xe8453c,
      scale: 1.08,
    });
    this.pounder.root.position.set(-1.92, 0, 0.22);
    this.pounder.root.rotation.y = Math.PI / 2 - 0.52;
    this.mainStageGroup.add(this.pounder.root);

    // Mathematically aim Kine yaw pivot DEAD-CENTER at Usu (0, y, 0) regardless of sheep's 3/4 cute face angle!
    this.mainStageGroup.updateMatrixWorld(true);
    if (this.pounder.kineYawGroup && this.pounder.kineGroup) {
      const pivotWorld = new THREE.Vector3();
      this.pounder.kineYawGroup.getWorldPosition(pivotWorld);
      const dx = -pivotWorld.x;
      const dz = -pivotWorld.z;
      const targetWorldYaw = Math.atan2(dx, dz);
      this.pounder.kineYawGroup.rotation.y = targetWorldYaw - this.pounder.root.rotation.y;
      const distXZ = Math.hypot(dx, dz);
      const desiredLocalZ = distXZ / this.pounder.root.scale.x;
      // Scale Kine length slightly so mallet center (z=1.58) lands EXACTLY at world (0, y, 0)!
      this.pounder.kineGroup.scale.z = desiredLocalZ / 1.58;
    }

    // Right: Turner Sheep (teal hachimaki + water mittens + dizzy stars), 3/4 toward camera!
    this.turner = createSheepCharacter('turner', {
      woolColor: 0xfff7ee,
      accentColor: 0x17b0c4,
      scale: 1.08,
    });
    this.turner.root.position.set(1.98, 0, 0.22);
    this.turner.root.rotation.y = -Math.PI / 2 + 0.52;
    this.mainStageGroup.add(this.turner.root);

    // Cheering Spectator Lambs behind Usu
    const specConfigs = [
      { pos: [-1.45, 0, -2.55] as [number, number, number], rot: 0.35, color: 0xfff8ea, hasMikan: true },
      { pos: [0.05, 0, -3.0] as [number, number, number], rot: 0, color: 0xf7e3d4, hasMikan: false },
      { pos: [1.55, 0, -2.55] as [number, number, number], rot: -0.35, color: 0xffeaf0, hasMikan: false },
    ];
    for (const cfg of specConfigs) {
      const lamb = createSheepCharacter('spectator', {
        woolColor: cfg.color,
        scale: 0.72,
        hasMikan: cfg.hasMikan,
      });
      lamb.root.position.set(...cfg.pos);
      lamb.root.rotation.y = cfg.rot;
      this.mainStageGroup.add(lamb.root);
      this.spectators.push(lamb);
    }

    // Cheering hero sheep pair on Result screen so finale feels warm & celebratory!
    this.resultSheepL = createSheepCharacter('spectator', {
      woolColor: 0xfffaf0,
      accentColor: 0xe8453c,
      scale: 0.92,
      hasMikan: true,
    });
    this.resultSheepL.root.position.set(-2.35, 0.12, 0.55);
    this.resultSheepL.root.rotation.y = 0.48;
    this.resultSheepL.root.visible = false;
    this.scene.add(this.resultSheepL.root);

    this.resultSheepR = createSheepCharacter('spectator', {
      woolColor: 0xfff7ee,
      accentColor: 0x17b0c4,
      scale: 0.92,
    });
    this.resultSheepR.root.position.set(2.35, 0.12, 0.55);
    this.resultSheepR.root.rotation.y = -0.48;
    this.resultSheepR.root.visible = false;
    this.scene.add(this.resultSheepR.root);

    // Particles
    this.particles = new ParticleSystem(this.scene);

    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(h, 1);

    // Responsive camera framing so both sheep & Usu fill portrait mobile cleanly (~30%+ width!)
    if (this.camera.aspect < 0.78) {
      this.camera.fov = 50;
      this.baseCamPos.set(0, 3.3, 12.1);
      this.baseLookAt.set(0, 1.45, -0.35);
    } else if (this.camera.aspect < 1.15) {
      this.camera.fov = 45;
      this.baseCamPos.set(0, 4.35, 9.6);
      this.baseLookAt.set(0, 1.48, -0.35);
    } else {
      this.camera.fov = 41;
      this.baseCamPos.set(0, 4.05, 8.7);
      this.baseLookAt.set(0, 1.65, -0.5);
    }
    this.camera.updateProjectionMatrix();
  }

  resetAnimState(): void {
    this.bonkAnim = 0;
    this.poundStrikeAnim = 0;
    this.turnFlipAnim = 0;
    this.shakeStrength = 0;
    this.ringFlash = 0;
    if (this.turner.dizzyGroup) this.turner.dizzyGroup.visible = false;
  }

  onHit(payload: HitEventPayload): void {
    if (payload.action === 'pound') {
      this.poundStrikeAnim = 1.0;
      this.mochiScaleY = 0.22;
      this.mochiVelY = 5.4;
      this.mochiPosY = 0.96;
      this.shakeStrength = payload.judgment === 'perfect' || payload.judgment === 'fever' ? 0.21 : 0.11;
      this.particles.burstFlour(this.mochiOrigin, payload.judgment === 'good' ? 10 : 14);
      this.particles.burstImpactStar(this.mochiOrigin, payload.isGolden || payload.judgment === 'fever' ? 0xffd23f : 0xffdf7a);
    } else {
      this.turnFlipAnim = 1.0;
      this.mochiPosY = 1.32;
      this.mochiPosVelY = 2.6;
      this.mochiScaleY = 0.92;
      this.mochiFlipTarget += Math.PI;
      this.shakeStrength = payload.judgment === 'perfect' || payload.judgment === 'fever' ? 0.11 : 0.06;
      this.particles.burstWater(this.mochiOrigin, 12);
    }

    if (payload.isGolden || payload.judgment === 'fever') {
      this.particles.burstGoldConfetti(this._tmpConfettiOrigin, payload.judgment === 'fever' ? 16 : 26);
      // Keep shockwave tight around Usu rim (no muddy band crossing sheep torsos!)
      this.particles.spawnShockwave(this.mochiOrigin, 0xffd23f, 1.85);
      this.ringFlash = 1.0;
    } else if (payload.judgment === 'perfect') {
      this.particles.spawnShockwave(this.mochiOrigin, payload.action === 'pound' ? 0xff6d4a : 0x2fd2e6, 1.65);
      this.ringFlash = 0.7;
    }
  }

  onMiss(payload: MissEventPayload): void {
    if (payload.judgment === 'bonk') {
      this.bonkAnim = 0.65;
      this.shakeStrength = 0.25;
      if (payload.action === 'pound') {
        this.poundStrikeAnim = 1.0;
      } else {
        this.turnFlipAnim = 0.8;
      }
    } else {
      this.shakeStrength = 0.08;
    }
  }

  onFeverStart(): void {
    this.particles.burstGoldConfetti(new THREE.Vector3(0, 1.8, 0), 42);
    this.particles.spawnShockwave(this.mochiOrigin, 0xffd23f, 4.2);
    this.shakeStrength = 0.24;
  }

  onFeverEnd(): void {
    this.particles.burstGoldConfetti(new THREE.Vector3(0, 2.0, 0), 36);
    this.particles.spawnShockwave(this.mochiOrigin, 0xffffff, 3.6);
  }

  onWrongSideHint(expected: ActionType): void {
    if (expected === 'pound') {
      this.poundStrikeAnim = Math.max(this.poundStrikeAnim, 0.3);
    } else {
      this.turnFlipAnim = Math.max(this.turnFlipAnim, 0.3);
    }
  }

  private ensureResultShowcase(rank: RankInfo): void {
    const key = `${rank.rank}_${rank.isGold}`;
    if (this.activeRankKey === key && this.resultRig) return;
    if (this.resultRig) {
      this.scene.remove(this.resultRig.group);
    }
    this.resultRig = createKagamiMochiShowcase(rank);
    this.resultRig.group.position.set(0, 0.25, 0.35);
    this.scene.add(this.resultRig.group);
    this.activeRankKey = key;
  }

  update(dt: number, snapshot: GameSnapshot): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsed += clampedDt;

    const isFever = snapshot.phase === 'fever';
    const isPlaying = snapshot.phase === 'playing' || isFever;
    const isResult = snapshot.phase === 'result';

    // Show stage vs Result Kagami Mochi + celebrating sheep pair!
    this.mainStageGroup.visible = !isResult;
    this.resultSheepL.root.visible = isResult;
    this.resultSheepR.root.visible = isResult;
    if (isResult) {
      this.ensureResultShowcase(snapshot.rank);
      if (this.resultRig) {
        this.resultRig.group.visible = true;
        this.resultRig.spinGroup.rotation.y = Math.sin(this.elapsed * 1.15) * 0.2;
        this.resultRig.group.position.y = Math.sin(this.elapsed * 2.2) * 0.05 + 0.3;
      }
      const cheerL = Math.abs(Math.sin(this.elapsed * 5.0));
      const cheerR = Math.abs(Math.sin(this.elapsed * 5.0 + 0.8));
      this.resultSheepL.bodyGroup.position.y = cheerL * 0.24;
      this.resultSheepL.leftArm.rotation.x = -0.6 - cheerL * 0.7;
      this.resultSheepL.rightArm.rotation.x = -0.6 - cheerL * 0.7;
      this.resultSheepR.bodyGroup.position.y = cheerR * 0.24;
      this.resultSheepR.leftArm.rotation.x = -0.6 - cheerR * 0.7;
      this.resultSheepR.rightArm.rotation.x = -0.6 - cheerR * 0.7;
    } else if (this.resultRig) {
      this.resultRig.group.visible = false;
    }

    // ---- Environment idle motion ----
    this.env.sunRays.rotation.z += clampedDt * (isFever ? 0.55 : 0.14);
    for (let i = 0; i < this.env.clouds.length; i++) {
      this.env.clouds[i].position.x += clampedDt * (0.28 + i * 0.08);
      if (this.env.clouds[i].position.x > 16) this.env.clouds[i].position.x = -16;
    }
    for (let i = 0; i < this.env.lanterns.length; i++) {
      this.env.lanterns[i].rotation.z = Math.sin(this.elapsed * 2.1 + i * 1.1) * 0.08;
    }

    // Clean luminous lighting (zero allocations!)
    this.sunLight.color.lerp(isFever ? this._tmpSunFever : this._tmpSunNormal, clampedDt * 5);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, isFever ? 1.92 : 1.78, clampedDt * 5);

    // ---- Mochi spring physics ----
    const k = 270;
    const damp = 15;
    const targetScaleY = 0.54 + Math.sin(this.elapsed * 3.0) * 0.022;
    this.mochiVelY += ((targetScaleY - this.mochiScaleY) * k - this.mochiVelY * damp) * clampedDt;
    this.mochiScaleY = Math.max(0.2, Math.min(1.02, this.mochiScaleY + this.mochiVelY * clampedDt));

    const squashXZ = Math.sqrt(0.54 / Math.max(this.mochiScaleY, 0.22)) * 1.12;
    this.mochiMesh.scale.set(squashXZ, this.mochiScaleY, squashXZ);

    this.mochiPosVelY += ((1.08 - this.mochiPosY) * 200 - this.mochiPosVelY * 14) * clampedDt;
    this.mochiPosY += this.mochiPosVelY * clampedDt;
    this.mochiMesh.position.y = this.mochiPosY;

    this.mochiFlipAngle = THREE.MathUtils.lerp(this.mochiFlipAngle, this.mochiFlipTarget, clampedDt * 14);
    this.mochiMesh.rotation.z = this.mochiFlipAngle;

    // Golden mochi ONLY during Fever (clean luminous gold separated sharply from white sheep wool!)
    this.mochiMat.color.lerp(isFever ? this._tmpMochiFever : this._tmpMochiNormal, clampedDt * 8);
    this.mochiMat.emissive.lerp(isFever ? this._tmpEmissiveFever : this._tmpEmissiveNormal, clampedDt * 8);
    this.mochiMat.emissiveIntensity = isFever ? 0.28 + Math.sin(this.elapsed * 12) * 0.08 : 0.16;

    // Sheep headbands turn golden during Fever for dramatic state change!
    this.pounder.accentMat.color.lerp(
      isFever ? this._tmpGoldAccent : this._tmpPounderAccent,
      clampedDt * 8,
    );
    this.turner.accentMat.color.lerp(
      isFever ? this._tmpGoldAccent : this._tmpTurnerAccent,
      clampedDt * 8,
    );

    // ---- Decay animations ----
    this.poundStrikeAnim = Math.max(0, this.poundStrikeAnim - clampedDt * 5.2);
    this.turnFlipAnim = Math.max(0, this.turnFlipAnim - clampedDt * 5.2);
    this.bonkAnim = Math.max(0, this.bonkAnim - clampedDt);
    this.shakeStrength = Math.max(0, this.shakeStrength - clampedDt * 1.3);
    this.ringFlash = Math.max(0, this.ringFlash - clampedDt * 3.8);

    // ---- Pounder Sheep Animation ----
    const bpmFreq = (snapshot.speedTier.bpm / 60) * Math.PI * 2;
    const isNextPound = snapshot.activeAction === 'pound';
    const anticipation = isPlaying && isNextPound && !isFever ? Math.min(1, snapshot.beatProgress) : 0;

    if (this.pounder.kineGroup) {
      let kinePitch = -0.34 + Math.sin(this.elapsed * 2.2) * 0.05;
      if (snapshot.phase === 'title') {
        // Lively title demo pounding straight down onto the mochi center (pitch -0.72..+0.02, never hitting Usu front!)
        kinePitch = -0.35 + Math.sin(this.elapsed * 3.4) * 0.37;
      } else if (this.bonkAnim > 0) {
        // Comedic UPWARD recoil on bonk (never pierces ground!)
        kinePitch = -0.52 + Math.sin(this.elapsed * 44) * 0.14;
      } else if (this.poundStrikeAnim > 0) {
        // Snap cleanly to pitch=0.02 dead-center on top of squashed mochi!
        const hitPhase = 1 - Math.abs(this.poundStrikeAnim - 0.72) / 0.72;
        kinePitch = THREE.MathUtils.lerp(-0.42, 0.03, Math.max(0, Math.min(1, hitPhase)));
      } else if (isFever) {
        kinePitch = isNextPound ? -0.82 : -0.14;
      } else if (isPlaying && isNextPound) {
        kinePitch = THREE.MathUtils.lerp(-0.28, -0.95, anticipation);
      }
      this.pounder.kineGroup.rotation.x = THREE.MathUtils.lerp(
        this.pounder.kineGroup.rotation.x,
        kinePitch,
        this.poundStrikeAnim > 0.65 ? 1.0 : clampedDt * 22,
      );
    }

    const poundBounce =
      this.poundStrikeAnim > 0
        ? -Math.sin(this.poundStrikeAnim * Math.PI) * 0.16
        : Math.abs(Math.sin(this.elapsed * (isFever ? bpmFreq * 1.2 : 2.8))) * (isFever ? 0.16 : 0.05);
    this.pounder.bodyGroup.position.y = poundBounce;
    this.pounder.headGroup.rotation.x = this.poundStrikeAnim > 0 ? 0.22 : Math.sin(this.elapsed * 2.8) * 0.05;
    this.pounder.leftEar.rotation.z = Math.sin(this.elapsed * 5 + this.poundStrikeAnim * 8) * 0.12;
    this.pounder.rightEar.rotation.z = -Math.sin(this.elapsed * 5 + this.poundStrikeAnim * 8) * 0.12;

    // ---- Turner Sheep Animation ----
    const isNextTurn = snapshot.activeAction === 'turn';
    if (this.bonkAnim > 0) {
      this.turner.bodyGroup.position.y = Math.sin((this.bonkAnim / 0.65) * Math.PI) * 0.42;
      this.turner.bodyGroup.rotation.z = Math.sin(this.elapsed * 32) * 0.22;
      this.turner.headGroup.rotation.x = -0.25;
      if (this.turner.dizzyGroup) {
        this.turner.dizzyGroup.visible = true;
        this.turner.dizzyGroup.rotation.y += clampedDt * 9;
      }
    } else {
      this.turner.bodyGroup.rotation.z = 0;
      if (this.turner.dizzyGroup) this.turner.dizzyGroup.visible = false;

      const reach =
        this.turnFlipAnim > 0
          ? 0.56 * Math.sin(this.turnFlipAnim * Math.PI)
          : isPlaying && isNextTurn && !isFever
            ? snapshot.beatProgress * 0.22
            : 0;
      // Slide Turner along exact world vector straight toward Usu center (0, 0)!
      this.turner.root.position.set(1.98 - reach * 0.99, 0, 0.22 - reach * 0.11);
      this.turner.bodyGroup.position.z = 0;
      this.turner.bodyGroup.position.y =
        Math.abs(Math.sin(this.elapsed * (isFever ? bpmFreq * 1.2 : 2.8) + 1.0)) * (isFever ? 0.16 : 0.05);
      this.turner.leftArm.position.z = 0.18 + reach * 0.55;
      this.turner.rightArm.position.z = 0.18 + reach * 0.55;
      this.turner.leftArm.rotation.y = reach * 0.35;
      this.turner.rightArm.rotation.y = -reach * 0.35;
      this.turner.headGroup.rotation.x = this.turnFlipAnim > 0 ? 0.2 : Math.sin(this.elapsed * 2.8 + 1) * 0.05;
    }
    this.turner.leftEar.rotation.z = Math.sin(this.elapsed * 5 + 1.2) * 0.12;
    this.turner.rightEar.rotation.z = -Math.sin(this.elapsed * 5 + 1.2) * 0.12;

    // ---- Spectator Lambs bouncing joyfully to BPM ----
    for (let i = 0; i < this.spectators.length; i++) {
      const lamb = this.spectators[i];
      const jump = Math.abs(Math.sin(this.elapsed * (isFever ? 9.5 : 4.2) + i * 0.9));
      lamb.bodyGroup.position.y = jump * (isFever ? 0.36 : 0.14);
      lamb.headGroup.rotation.z = Math.sin(this.elapsed * 4.5 + i * 1.4) * 0.1;
      lamb.leftArm.rotation.x = -0.5 - jump * 0.65;
      lamb.rightArm.rotation.x = -0.5 - jump * 0.65;
    }

    // ---- 3D Timing Rings + Centered Floating Action Cue right over Usu ----
    if (snapshot.phase === 'playing' && !snapshot.recovering && this.bonkAnim <= 0) {
      this.timingRings.group.visible = true;
      const isPound = snapshot.currentBeat.action === 'pound';
      const isBonus = snapshot.currentBeat.isGolden;
      // Strict color parity with bottom buttons: Pound = Red, Turn = Teal!
      const ringColor = isPound ? 0xe8453c : 0x17b0c4;

      this.timingRings.targetMat.color.setHex(ringColor);
      this.timingRings.approachMat.color.setHex(isBonus ? 0xfff3a1 : ringColor);

      const p = THREE.MathUtils.clamp(snapshot.beatProgress, 0, 1.35);
      const scale = Math.max(0.75, 2.2 - p * 1.2);
      this.timingRings.approachRing.scale.setScalar(scale);

      const inSweetSpot = Math.abs(p - 1.0) < 0.22;
      this.timingRings.approachMat.opacity = p < 1.15 ? 0.92 : Math.max(0, 0.92 - (p - 1.15) * 4);
      this.timingRings.targetRing.scale.setScalar(inSweetSpot ? 1.09 : 1.0);
      this.timingRings.pulseMat.color.setHex(isBonus ? 0xfff08a : ringColor);
      this.timingRings.pulseMat.opacity = inSweetSpot ? 0.34 : this.ringFlash * 0.45;

      // Hide floating cue sprite during strike/flip impact so the Kine landing dead-center on mochi is 100% VISIBLE!
      const cueMat = this.timingRings.cueSprite.material as THREE.SpriteMaterial;
      const inStrikeMoment = this.poundStrikeAnim > 0.18 || this.turnFlipAnim > 0.18;
      this.timingRings.cueSprite.visible = !inStrikeMoment;
      if (!inStrikeMoment) {
        cueMat.map = isPound
          ? isBonus
            ? this.timingRings.goldPoundCueTex
            : this.timingRings.poundCueTex
          : isBonus
            ? this.timingRings.goldTurnCueTex
            : this.timingRings.turnCueTex;
        this.timingRings.cueSprite.position.y = 1.28 + Math.sin(this.elapsed * 8) * 0.07;
      }
    } else if (isFever) {
      this.timingRings.group.visible = true;
      this.timingRings.targetMat.color.setHex(0xffc82c);
      this.timingRings.approachMat.color.setHex(0xfff08a);
      this.timingRings.approachRing.scale.setScalar(1.0 + Math.sin(this.elapsed * 18) * 0.16);
      this.timingRings.pulseMat.color.setHex(0xffd23f);
      this.timingRings.pulseMat.opacity = 0.26 + Math.sin(this.elapsed * 16) * 0.12;
      this.timingRings.cueSprite.visible = false;
    } else {
      this.timingRings.group.visible = false;
    }

    // ---- Camera framing + dynamic juice (zero allocations!) ----
    this._tmpCamPos.copy(this.baseCamPos);
    this._tmpLookAt.copy(this.baseLookAt);

    if (snapshot.phase === 'title') {
      this._tmpCamPos.x = Math.sin(this.elapsed * 0.38) * 0.55;
      this._tmpCamPos.y = this.baseCamPos.y + 0.12;
      this._tmpCamPos.z = this.baseCamPos.z + 0.3;
      this._tmpLookAt.y = 1.8;
    } else if (isFever) {
      this._tmpCamPos.z -= 0.78;
      this._tmpCamPos.y -= 0.26;
    } else if (isResult) {
      const isPortrait = this.camera.aspect < 0.78;
      this._tmpCamPos.set(0, isPortrait ? 2.55 : 2.5, isPortrait ? 10.6 : 8.2);
      this._tmpLookAt.set(0, 1.05, 0.25);
    }

    if (this.shakeStrength > 0.001) {
      this._tmpCamPos.x += (Math.random() - 0.5) * this.shakeStrength;
      this._tmpCamPos.y += (Math.random() - 0.5) * this.shakeStrength;
    }

    this.camera.position.lerp(this._tmpCamPos, clampedDt * 6.5);
    this.camera.lookAt(this._tmpLookAt);

    // ---- Particles ----
    this.particles.update(clampedDt, this.elapsed, isFever);

    // ---- Render ----
    this.renderer.render(this.scene, this.camera);
  }
}
