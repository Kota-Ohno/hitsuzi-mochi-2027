import * as THREE from 'three';

interface PooledParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
}

interface PooledShockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface AmbientPetal {
  mesh: THREE.Mesh;
  speedY: number;
  driftX: number;
  phase: number;
  rotSpeed: number;
}

const CONFETTI_COLORS = [0xffd23f, 0xe8453c, 0xfffaf0, 0xff8fa3, 0x1fb6c9];

export class ParticleSystem {
  readonly group = new THREE.Group();

  private readonly puffPool: PooledParticle[] = [];
  private readonly dropPool: PooledParticle[] = [];
  private readonly confettiPool: PooledParticle[] = [];
  private readonly streakPool: PooledParticle[] = [];
  private readonly shockPool: PooledShockwave[] = [];
  private readonly petals: AmbientPetal[] = [];

  private readonly puffGeo = new THREE.SphereGeometry(0.11, 8, 6);
  private readonly dropGeo = new THREE.SphereGeometry(0.068, 8, 6);
  private readonly confettiGeo = new THREE.PlaneGeometry(0.16, 0.1);
  private readonly streakGeo = new THREE.ConeGeometry(0.08, 0.52, 4);
  private readonly shockGeo = new THREE.RingGeometry(0.84, 1.0, 42);

  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private readonly _tmpDir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    this.initPool(this.puffPool, 52, this.puffGeo, false);
    this.initPool(this.dropPool, 36, this.dropGeo, false);
    this.initPool(this.confettiPool, 64, this.confettiGeo, true);
    this.initPool(this.streakPool, 24, this.streakGeo, false);

    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.shockGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.shockPool.push({ mesh, mat, active: false, life: 0, maxLife: 0.36, maxScale: 1.8 });
    }

    // Pre-allocate ambient sakura & gold petals gently drifting across the courtyard
    const petalColors = [0xffc8d6, 0xffe48f, 0xffffff];
    const petalMats = petalColors.map(
      (color) =>
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        }),
    );
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(this.confettiGeo, petalMats[i % petalMats.length]);
      mesh.position.set(
        (Math.random() - 0.5) * 16,
        Math.random() * 8 + 0.5,
        (Math.random() - 0.5) * 10 - 2,
      );
      mesh.scale.setScalar(0.75 + Math.random() * 0.6);
      this.group.add(mesh);
      this.petals.push({
        mesh,
        speedY: 0.45 + Math.random() * 0.45,
        driftX: 0.35 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        rotSpeed: 1.2 + Math.random() * 2.0,
      });
    }
  }

  private initPool(
    target: PooledParticle[],
    size: number,
    geo: THREE.BufferGeometry,
    doubleSide: boolean,
  ): void {
    for (let i = 0; i < size; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      target.push({
        mesh,
        mat,
        active: false,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.3,
        gravity: 0,
        startScale: 1,
        endScale: 0.1,
        startOpacity: 1,
      });
    }
  }

  private acquire(pool: PooledParticle[]): PooledParticle | null {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    return null;
  }

  burstFlour(origin: THREE.Vector3, count = 14): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquire(this.puffPool);
      if (!p) break;
      const a = Math.PI * 0.08 + Math.random() * Math.PI * 0.84;
      const spd = 1.8 + Math.random() * 2.6;
      const sx = Math.cos(a) * (i % 2 === 0 ? 1 : -1);
      const sz = -Math.abs(Math.sin(a)) * 0.85;

      p.active = true;
      p.mat.color.setHex(0xfffdf8);
      p.startOpacity = 0.88;
      p.mat.opacity = p.startOpacity;
      p.mesh.position.set(origin.x + sx * 0.55, origin.y + 0.34, origin.z + sz * 0.45);
      p.vel.set(sx * spd, 2.1 + Math.random() * 2.4, sz * spd * 0.7);
      p.rotVel.set(0, 0, 0);
      p.life = 0.38 + Math.random() * 0.24;
      p.maxLife = p.life;
      p.gravity = 3.8;
      p.startScale = 0.65 + Math.random() * 0.5;
      p.endScale = 0.05;
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
    }
  }

  burstWater(origin: THREE.Vector3, count = 12): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquire(this.dropPool);
      if (!p) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.4;

      p.active = true;
      p.mat.color.setHex(i % 2 === 0 ? 0x5ee0f5 : 0xdff9ff);
      p.startOpacity = 0.92;
      p.mat.opacity = p.startOpacity;
      p.mesh.position.set(
        origin.x + Math.cos(a) * 0.28,
        origin.y + 0.14,
        origin.z + Math.sin(a) * 0.28,
      );
      p.vel.set(Math.cos(a) * spd, 2.2 + Math.random() * 2.0, Math.sin(a) * spd);
      p.rotVel.set(0, 0, 0);
      p.life = 0.38 + Math.random() * 0.22;
      p.maxLife = p.life;
      p.gravity = 8.5;
      p.startScale = 0.95;
      p.endScale = 0.2;
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
    }
  }

  burstGoldConfetti(origin: THREE.Vector3, count = 22): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquire(this.confettiPool);
      if (!p) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.8;

      p.active = true;
      p.mat.color.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      p.startOpacity = 1;
      p.mat.opacity = 1;
      p.mesh.position.set(origin.x, origin.y + 0.25, origin.z);
      p.vel.set(Math.cos(a) * spd, 3.0 + Math.random() * 3.6, Math.sin(a) * spd);
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );
      p.life = 0.78 + Math.random() * 0.45;
      p.maxLife = p.life;
      p.gravity = 5.5;
      p.startScale = 1.1 + Math.random() * 0.55;
      p.endScale = 0.4;
      p.mesh.scale.setScalar(p.startScale);
      p.mesh.visible = true;
    }
  }

  burstImpactStar(origin: THREE.Vector3, color = 0xfff08a): void {
    const count = 10;
    for (let i = 0; i < count; i++) {
      const p = this.acquire(this.streakPool);
      if (!p) break;
      const a = (i / count) * Math.PI * 2;
      this._tmpDir
        .set(Math.cos(a), Math.abs(Math.sin(a)) * 0.85 + 0.15, Math.sin(a) * 0.35)
        .normalize();

      p.active = true;
      p.mat.color.setHex(i % 2 === 0 ? color : 0xffffff);
      p.startOpacity = 1;
      p.mat.opacity = 1;
      p.mesh.position.set(
        origin.x + this._tmpDir.x * 0.38,
        origin.y + this._tmpDir.y * 0.38,
        origin.z + this._tmpDir.z * 0.38,
      );
      p.mesh.quaternion.setFromUnitVectors(this._upVec, this._tmpDir);
      p.vel.copy(this._tmpDir).multiplyScalar(3.6);
      p.rotVel.set(0, 0, 0);
      p.life = 0.24;
      p.maxLife = 0.24;
      p.gravity = 1.5;
      p.startScale = 1.0;
      p.endScale = 0.15;
      p.mesh.scale.setScalar(1.0);
      p.mesh.visible = true;
    }
  }

  spawnShockwave(origin: THREE.Vector3, color: number, maxScale = 2.8): void {
    for (let i = 0; i < this.shockPool.length; i++) {
      const s = this.shockPool[i];
      if (!s.active) {
        s.active = true;
        s.mat.color.setHex(color);
        s.mat.opacity = 0.92;
        s.mesh.position.set(origin.x, origin.y + 0.08, origin.z);
        s.mesh.scale.setScalar(0.5);
        s.life = 0.36;
        s.maxLife = 0.36;
        s.maxScale = maxScale;
        s.mesh.visible = true;
        break;
      }
    }
  }

  private updatePool(pool: PooledParticle[], dt: number): void {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.rotVel.x !== 0 || p.rotVel.y !== 0 || p.rotVel.z !== 0) {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
      }
      const t = 1 - p.life / p.maxLife;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = p.startOpacity * (1 - t);
    }
  }

  update(dt: number, elapsed: number, isFever: boolean): void {
    this.updatePool(this.puffPool, dt);
    this.updatePool(this.dropPool, dt);
    this.updatePool(this.confettiPool, dt);
    this.updatePool(this.streakPool, dt);

    for (let i = 0; i < this.shockPool.length; i++) {
      const s = this.shockPool[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      s.mesh.scale.setScalar(0.65 + (s.maxScale - 0.65) * ease);
      s.mat.opacity = 0.9 * (1 - t);
    }

    const speedMult = isFever ? 2.4 : 1.0;
    for (let i = 0; i < this.petals.length; i++) {
      const petal = this.petals[i];
      petal.mesh.position.y -= petal.speedY * speedMult * dt;
      petal.mesh.position.x += Math.sin(elapsed * 0.9 + petal.phase) * petal.driftX * dt;
      petal.mesh.rotation.x += petal.rotSpeed * speedMult * dt;
      petal.mesh.rotation.y += petal.rotSpeed * 0.7 * speedMult * dt;
      if (petal.mesh.position.y < -0.2) {
        petal.mesh.position.y = 8.5 + Math.random() * 1.5;
        petal.mesh.position.x = (Math.random() - 0.5) * 16;
      }
    }
  }
}
