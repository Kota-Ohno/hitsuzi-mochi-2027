import { SoundEngine } from './audio/soundEngine';
import { GameEngine } from './game/gameEngine';
import type { ActionType } from './game/types';
import { MochiScene } from './scene/mochiScene';
import { UIController } from './ui/uiController';
import './style.css';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

const sound = new SoundEngine();
const scene = new MochiScene(canvas);
let ui: UIController;

const engine = new GameEngine({
  onPhaseChange(next) {
    if (next === 'result') {
      const snap = engine.getSnapshot();
      sound.playResultFanfare(snap.rank.rank);
    }
    if (next === 'playing' || next === 'fever' || next === 'countdown' || next === 'title') {
      const snap = engine.getSnapshot();
      sound.syncMusic(next, snap.speedTier.bpm);
    }
  },
  onCountdownTick(step) {
    sound.playCountdown(step);
  },
  onHit(payload) {
    scene.onHit(payload);
    ui.showHitJudgment(payload);
    if (payload.action === 'pound') {
      sound.playPound(payload.judgment, payload.combo, payload.isGolden);
    } else {
      sound.playTurn(payload.judgment, payload.combo, payload.isGolden);
    }
  },
  onMiss(payload) {
    scene.onMiss(payload);
    ui.showMissJudgment(payload);
    sound.playMiss(payload.judgment);
  },
  onFeverStart() {
    scene.onFeverStart();
    sound.playFeverStart();
    ui.triggerFlash();
  },
  onFeverEnd() {
    scene.onFeverEnd();
    sound.playFeverEnd();
  },
  onFeverWrongSide(expected) {
    scene.onWrongSideHint(expected);
  },
});

const triggerAction = (action: ActionType) => {
  sound.unlock();
  ui.flashPad(action);
  engine.handleAction(action);
};

ui = new UIController(
  hudRoot,
  {
    onStart: () => {
      sound.unlock();
      sound.playUiTap();
      engine.startGame();
    },
    onAction: (action) => triggerAction(action),
    onReturnTitle: () => {
      sound.unlock();
      sound.playUiTap();
      engine.returnToTitle();
    },
    onToggleMute: () => {
      sound.unlock();
      return sound.toggleMute();
    },
  },
  sound.isMuted(),
);

// Unlock audio smoothly on first user gesture anywhere on screen (even on Title!)
window.addEventListener('pointerdown', () => sound.unlock(), { once: true, passive: true });
window.addEventListener('keydown', () => sound.unlock(), { once: true, passive: true });

// Keyboard Controls (ignore repeat events and text inputs so name typing never triggers gameplay!)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
    return;
  }

  if (e.code === 'Escape' && ui.isModalOpen()) {
    ui.closeModal();
    return;
  }

  if (ui.isModalOpen()) return;

  if (e.code === 'KeyM') {
    const muted = sound.toggleMute();
    ui.setMuted(muted);
    return;
  }

  const snap = engine.getSnapshot();
  if (snap.phase === 'title' || snap.phase === 'result') {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      sound.unlock();
      sound.playUiTap();
      engine.startGame();
    }
    return;
  }

  if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyZ') {
    e.preventDefault();
    triggerAction('pound');
  } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'KeyX') {
    e.preventDefault();
    triggerAction('turn');
  }
});

// Canvas tap left/right half during gameplay also works naturally
canvas.addEventListener('pointerdown', (e) => {
  if (ui.isModalOpen()) return;
  const snap = engine.getSnapshot();
  if (snap.phase !== 'playing' && snap.phase !== 'fever') return;
  const action: ActionType = e.clientX < window.innerWidth / 2 ? 'pound' : 'turn';
  triggerAction(action);
});

window.addEventListener('resize', () => scene.resize());

// Pause rendering & audio cleanly while tab is hidden (saves battery/GPU)
let tabHidden = document.hidden;
document.addEventListener('visibilitychange', () => {
  tabHidden = document.hidden;
  sound.setTabHidden(tabHidden);
  if (!tabHidden) {
    lastTime = performance.now();
  }
});

// Main Animation Loop
let lastTime = performance.now();
function loop(now: number) {
  requestAnimationFrame(loop);
  if (tabHidden) return;

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  engine.update(dt);
  const snapshot = engine.getSnapshot();
  sound.syncMusic(snapshot.phase, snapshot.speedTier.bpm);
  scene.update(dt, snapshot);
  ui.render(snapshot);
}
requestAnimationFrame(loop);

// Deterministic state hook exclusively for automated visual verification script
(window as unknown as Record<string, unknown>).__MOCHI_DEBUG__ = {
  getSnapshot: () => engine.getSnapshot(),
  forceState: (opts: Parameters<GameEngine['forceDebugState']>[0]) => {
    scene.resetAnimState();
    ui.clearJudgment();
    engine.forceDebugState(opts);
    const snap = engine.getSnapshot();
    scene.update(0.016, snap);
    ui.render(snap);
  },
  simulateHit: (action: ActionType, isGolden = false) => {
    const snap = engine.getSnapshot();
    const payload = {
      action,
      judgment: (snap.phase === 'fever' ? 'fever' : 'perfect') as 'perfect' | 'good' | 'fever',
      points: isGolden ? 520 : 280,
      isGolden,
      combo: snap.stats.combo + 1,
      hitText: snap.phase === 'fever' ? '黄金ぺったん!!' : action === 'pound' ? 'ぺったん!!' : 'くるっ!!',
      tierUp: false,
    };
    scene.onHit(payload);
    ui.showHitJudgment(payload);
    ui.flashPad(action);
  },
  simulateBonk: () => {
    const payload = {
      action: 'pound' as ActionType,
      expectedAction: 'turn' as ActionType,
      judgment: 'bonk' as const,
      text: 'いてっ!!',
    };
    scene.onMiss(payload);
    ui.showMissJudgment(payload);
  },
  stepFrames: (count: number) => {
    for (let i = 0; i < count; i++) {
      const snap = engine.getSnapshot();
      scene.update(0.016, snap);
      ui.render(snap);
    }
  },
};
