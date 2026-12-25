import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function configureSRGB(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodTexture(baseColor = '#C98A4B', grainColor = '#9B602B'): THREE.CanvasTexture {
  const key = `wood:${baseColor}:${grainColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 3) {
    const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.021) * 28;
    ctx.strokeStyle = grainColor;
    ctx.globalAlpha = 0.08 + ((Math.sin(y * 0.37) + 1) * 0.08);
    ctx.lineWidth = 1.5 + (Math.cos(y * 0.19) + 1);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + wave * 0.4, 340, y - wave * 0.3, 512, y);
    ctx.stroke();
  }

  ctx.globalAlpha = 0.07;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.5, '#000000');
  grad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  configureSRGB(tex);
  textureCache.set(key, tex);
  return tex;
}

export function createGroundTexture(): THREE.CanvasTexture {
  const key = 'ground';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const radial = ctx.createRadialGradient(256, 256, 20, 256, 256, 260);
  radial.addColorStop(0, '#F6E7CB');
  radial.addColorStop(0.58, '#EBD6B1');
  radial.addColorStop(0.75, '#D7BF98');
  radial.addColorStop(0.86, '#C5AF8D');
  radial.addColorStop(1, '#B39E7D');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#C9B18A';
  ctx.lineWidth = 2;
  for (let r = 64; r <= 230; r += 22) {
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 650; i++) {
    const a = (i * 137.5 * Math.PI) / 180;
    const rad = Math.sqrt(i / 650) * 248;
    const x = 256 + Math.cos(a) * rad;
    const y = 256 + Math.sin(a) * rad;
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#9C8159';
    ctx.beginPath();
    ctx.arc(x, y, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  const tex = configureSRGB(new THREE.CanvasTexture(canvas));
  textureCache.set(key, tex);
  return tex;
}

export function createSkyTexture(): THREE.CanvasTexture {
  const key = 'sky';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#449BF5');
  grad.addColorStop(0.32, '#86C9FF');
  grad.addColorStop(0.55, '#C8E8FF');
  grad.addColorStop(0.72, '#FFE8C2');
  grad.addColorStop(0.86, '#FFD29D');
  grad.addColorStop(1.0, '#FFF1CC');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const sunGlow = ctx.createRadialGradient(256, 360, 12, 256, 360, 210);
  sunGlow.addColorStop(0, 'rgba(255, 250, 210, 0.85)');
  sunGlow.addColorStop(0.4, 'rgba(255, 224, 150, 0.35)');
  sunGlow.addColorStop(1, 'rgba(255, 210, 140, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 512, 512);

  const tex = configureSRGB(new THREE.CanvasTexture(canvas));
  textureCache.set(key, tex);
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const key = 'softParticle';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = configureSRGB(new THREE.CanvasTexture(canvas));
  textureCache.set(key, tex);
  return tex;
}

export function createRedWhiteStripeTexture(): THREE.CanvasTexture {
  const key = 'redWhiteStripe';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 32;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#E8453C' : '#FFFBF2';
    ctx.fillRect(x, 0, stripeW, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  configureSRGB(tex);
  textureCache.set(key, tex);
  return tex;
}

export function createHappiPatternTexture(mainColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `happi:${mainColor}:${trimColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mainColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = trimColor;
  ctx.globalAlpha = 0.25;
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 16, y + 4);
      ctx.lineTo(x + 28, y + 16);
      ctx.lineTo(x + 16, y + 28);
      ctx.lineTo(x + 4, y + 16);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const tex = configureSRGB(new THREE.CanvasTexture(canvas));
  textureCache.set(key, tex);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contactShadow';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(58, 34, 16, 0.36)');
  grad.addColorStop(0.55, 'rgba(58, 34, 16, 0.16)');
  grad.addColorStop(1, 'rgba(58, 34, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = configureSRGB(new THREE.CanvasTexture(canvas));
  textureCache.set(key, tex);
  return tex;
}
