import {
  BONK_RECOVERY_DURATION,
  COUNTDOWN_GO_DURATION,
  COUNTDOWN_STEP_DURATION,
  FEVER_DURATION,
  FEVER_FINISH_BONUS,
  FEVER_GAUGE_CONFIG,
  FEVER_HIT_COOLDOWN,
  FEVER_TIME_BONUS,
  GAME_DURATION,
  HIGH_SCORE_KEY,
  POST_HIT_GRACE,
  SCORE_CONFIG,
  getRankForScore,
  getSpeedTierForCombo,
} from './constants';
import { PatternGenerator } from './patternGenerator';
import type {
  ActionType,
  GameEventCallbacks,
  GamePhase,
  GameSnapshot,
  GameStats,
} from './types';

function loadHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota/privacy failures
  }
}

const POUND_PERFECT_WORDS = ['ぺったん!!', 'どっしん!!', 'もちもち!!', '最高!!'];
const TURN_PERFECT_WORDS = ['くるっ!!', 'ナイス!!', 'しゃん!!', 'おみごと!!'];

export class GameEngine {
  private phase: GamePhase = 'title';
  private timeLeft = GAME_DURATION;
  private countdownStep = 3;
  private countdownTimer = 0;
  private beatElapsed = 0;
  private beatDuration = 60 / 98;
  private feverGauge = 0;
  private feverTimeLeft = 0;
  private feverHitCooldown = 0;
  private currentFeverAction: ActionType = 'pound';
  private recoveryTimer = 0;
  private postHitGrace = 0;
  private lastHitAction: ActionType | null = null;
  private timeBonusFlash = 0;
  private firstBeatGraceScale = 1.0;

  private pattern = new PatternGenerator();
  private stats: GameStats;
  private callbacks: GameEventCallbacks;

  constructor(callbacks: GameEventCallbacks = {}) {
    this.callbacks = callbacks;
    this.stats = this.createInitialStats(loadHighScore());
  }

  private createInitialStats(highScore: number): GameStats {
    return {
      score: 0,
      highScore,
      isNewRecord: false,
      combo: 0,
      maxCombo: 0,
      perfectCount: 0,
      goodCount: 0,
      missCount: 0,
      feverHits: 0,
      feverCount: 0,
      totalHits: 0,
    };
  }

  private setPhase(next: GamePhase): void {
    if (this.phase === next) return;
    const prev = this.phase;
    this.phase = next;
    this.callbacks.onPhaseChange?.(next, prev);
  }

  startGame(): void {
    const highScore = Math.max(this.stats.highScore, loadHighScore());
    this.stats = this.createInitialStats(highScore);
    this.timeLeft = GAME_DURATION;
    this.feverGauge = 0;
    this.feverTimeLeft = 0;
    this.feverHitCooldown = 0;
    this.currentFeverAction = 'pound';
    this.recoveryTimer = 0;
    this.postHitGrace = 0;
    this.lastHitAction = null;
    this.timeBonusFlash = 0;
    this.firstBeatGraceScale = 1.15;
    this.pattern.reset();
    this.updateBeatDuration();
    this.beatElapsed = 0;

    this.countdownStep = 3;
    this.countdownTimer = 0;
    this.setPhase('countdown');
    this.callbacks.onCountdownTick?.(3);
  }

  returnToTitle(): void {
    this.recoveryTimer = 0;
    this.timeBonusFlash = 0;
    this.feverTimeLeft = 0;
    this.setPhase('title');
  }

  update(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (this.timeBonusFlash > 0) {
      this.timeBonusFlash = Math.max(0, this.timeBonusFlash - dt);
    }

    if (this.postHitGrace > 0) {
      this.postHitGrace = Math.max(0, this.postHitGrace - dt);
    }

    if (this.phase === 'countdown') {
      this.countdownTimer += dt;
      const stepDuration = this.countdownStep === 0 ? COUNTDOWN_GO_DURATION : COUNTDOWN_STEP_DURATION;
      if (this.countdownTimer >= stepDuration) {
        this.countdownTimer = 0;
        if (this.countdownStep > 0) {
          this.countdownStep--;
          this.callbacks.onCountdownTick?.(this.countdownStep);
        } else {
          this.beatElapsed = 0;
          this.updateBeatDuration();
          this.setPhase('playing');
        }
      }
      return;
    }

    if (this.phase === 'fever') {
      if (this.feverHitCooldown > 0) {
        this.feverHitCooldown = Math.max(0, this.feverHitCooldown - dt);
      }
      this.feverTimeLeft -= dt;
      if (this.feverTimeLeft <= 0) {
        this.endFever();
      }
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Main game countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finishGame();
      return;
    }

    // Recovery after comedic bonk
    if (this.recoveryTimer > 0) {
      this.recoveryTimer = Math.max(0, this.recoveryTimer - dt);
      if (this.recoveryTimer === 0) {
        this.beatElapsed = 0;
        this.firstBeatGraceScale = 1.1;
        this.updateBeatDuration();
      }
      return;
    }

    // Regular beat progression
    const tier = getSpeedTierForCombo(this.stats.combo);
    this.beatElapsed += dt;
    if (this.beatElapsed > this.beatDuration + tier.goodWindow) {
      this.registerMiss(this.pattern.current().action, 'late', 'おそい！');
      this.pattern.consume(this.stats.combo);
      this.beatElapsed = 0;
      this.firstBeatGraceScale = 1.0;
      this.updateBeatDuration();
    }
  }

  handleAction(action: ActionType): void {
    if (this.phase === 'fever') {
      if (this.feverHitCooldown > 0) return;
      if (action !== this.currentFeverAction) {
        // Gentle nudge without punishing combo during fever
        this.callbacks.onFeverWrongSide?.(this.currentFeverAction);
        return;
      }

      const prevTier = getSpeedTierForCombo(this.stats.combo);
      this.stats.combo++;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
      this.stats.feverHits++;
      this.stats.totalHits++;
      const nextTier = getSpeedTierForCombo(this.stats.combo);

      const points =
        SCORE_CONFIG.feverBase +
        Math.min(this.stats.combo, 80) * SCORE_CONFIG.feverComboStep;
      this.stats.score += points;

      this.currentFeverAction = action === 'pound' ? 'turn' : 'pound';
      this.feverHitCooldown = FEVER_HIT_COOLDOWN;

      this.callbacks.onHit?.({
        action,
        judgment: 'fever',
        points,
        isGolden: true,
        combo: this.stats.combo,
        hitText: action === 'pound' ? '黄金ぺったん!' : '黄金くるっ!',
        tierUp: nextTier.level > prevTier.level,
      });
      return;
    }

    if (this.phase !== 'playing' || this.recoveryTimer > 0) {
      return;
    }

    // Prevent accidental double-bounce on the same key/pad
    if (this.postHitGrace > 0 && action === this.lastHitAction) {
      return;
    }

    const currentBeat = this.pattern.current();
    const tier = getSpeedTierForCombo(this.stats.combo);

    // Wrong side = comedic bonk!
    if (action !== currentBeat.action) {
      this.registerMiss(action, 'bonk', 'いてっ!!');
      this.recoveryTimer = BONK_RECOVERY_DURATION;
      this.pattern.consume(this.stats.combo);
      this.beatElapsed = 0;
      this.firstBeatGraceScale = 1.1;
      this.updateBeatDuration();
      return;
    }

    const diff = Math.abs(this.beatElapsed - this.beatDuration);
    if (diff <= tier.perfectWindow) {
      this.registerHit(currentBeat.action, 'perfect', currentBeat.isGolden);
      return;
    }

    if (diff <= tier.goodWindow) {
      this.registerHit(currentBeat.action, 'good', currentBeat.isGolden);
      return;
    }

    // If hit very early (past the initial 20% window), count as early miss
    if (this.beatElapsed < this.beatDuration - tier.goodWindow && this.beatElapsed > this.beatDuration * 0.2) {
      this.registerMiss(action, 'early', 'はやい！');
      this.pattern.consume(this.stats.combo);
      this.beatElapsed = 0;
      this.firstBeatGraceScale = 1.0;
      this.updateBeatDuration();
    }
  }

  private registerHit(action: ActionType, judgment: 'perfect' | 'good', isGolden: boolean): void {
    const prevTier = getSpeedTierForCombo(this.stats.combo);
    this.stats.combo++;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
    this.stats.totalHits++;
    if (judgment === 'perfect') {
      this.stats.perfectCount++;
    } else {
      this.stats.goodCount++;
    }
    const nextTier = getSpeedTierForCombo(this.stats.combo);

    const cappedCombo = Math.min(this.stats.combo, SCORE_CONFIG.maxComboBonusCount);
    let points =
      judgment === 'perfect'
        ? SCORE_CONFIG.perfectBase + cappedCombo * SCORE_CONFIG.perfectComboStep
        : SCORE_CONFIG.goodBase + cappedCombo * SCORE_CONFIG.goodComboStep;

    if (isGolden) {
      points *= SCORE_CONFIG.goldenMultiplier;
    }
    this.stats.score += points;

    const gaugeGain =
      (judgment === 'perfect' ? FEVER_GAUGE_CONFIG.perfect : FEVER_GAUGE_CONFIG.good) +
      (isGolden ? FEVER_GAUGE_CONFIG.goldenBonus : 0);
    this.feverGauge = Math.min(100, this.feverGauge + gaugeGain);

    this.lastHitAction = action;
    this.postHitGrace = POST_HIT_GRACE;

    const wordList = action === 'pound' ? POUND_PERFECT_WORDS : TURN_PERFECT_WORDS;
    const hitText = isGolden
      ? '黄金めぇ〜!!'
      : judgment === 'perfect'
        ? wordList[this.stats.combo % wordList.length]
        : 'よいしょ!';

    this.pattern.consume(this.stats.combo);
    this.beatElapsed = 0;
    this.firstBeatGraceScale = 1.0;
    this.updateBeatDuration();

    this.callbacks.onHit?.({
      action,
      judgment,
      points,
      isGolden,
      combo: this.stats.combo,
      hitText,
      tierUp: nextTier.level > prevTier.level,
    });

    if (this.feverGauge >= 100) {
      this.startFever();
    }
  }

  private registerMiss(
    action: ActionType,
    judgment: 'early' | 'late' | 'bonk',
    text: string,
  ): void {
    const expectedAction = this.pattern.current().action;
    this.stats.combo = 0;
    this.stats.missCount++;
    this.feverGauge = Math.max(0, this.feverGauge - FEVER_GAUGE_CONFIG.missPenalty);
    this.callbacks.onMiss?.({
      action,
      expectedAction,
      judgment,
      text,
    });
  }

  private startFever(): void {
    this.feverTimeLeft = FEVER_DURATION;
    this.feverHitCooldown = 0;
    this.currentFeverAction = 'pound';
    this.stats.feverCount++;
    this.timeLeft += FEVER_TIME_BONUS;
    this.timeBonusFlash = 1.8;
    this.setPhase('fever');
    this.callbacks.onFeverStart?.(FEVER_TIME_BONUS);
  }

  private endFever(): void {
    this.feverGauge = 0;
    this.feverTimeLeft = 0;
    this.stats.score += FEVER_FINISH_BONUS;
    this.beatElapsed = 0;
    this.firstBeatGraceScale = 1.25;
    this.updateBeatDuration();
    this.setPhase('playing');
    this.callbacks.onFeverEnd?.(FEVER_FINISH_BONUS);
  }

  private finishGame(): void {
    if (this.stats.score > this.stats.highScore) {
      this.stats.highScore = this.stats.score;
      this.stats.isNewRecord = true;
      saveHighScore(this.stats.score);
    }
    this.setPhase('result');
  }

  private updateBeatDuration(): void {
    const tier = getSpeedTierForCombo(this.stats.combo);
    this.beatDuration = (60 / tier.bpm) * this.firstBeatGraceScale;
  }

  getSnapshot(): GameSnapshot {
    const currentBeat = this.pattern.current();
    const speedTier = getSpeedTierForCombo(this.stats.combo);
    const { rank, nextRank, pointsToNextRank } = getRankForScore(this.stats.score);
    const stepDuration = this.countdownStep === 0 ? COUNTDOWN_GO_DURATION : COUNTDOWN_STEP_DURATION;

    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      countdownStep: this.countdownStep,
      countdownProgress: Math.min(1, this.countdownTimer / stepDuration),
      currentBeat,
      queue: this.pattern.peekQueue().slice(0, 4),
      beatProgress: this.beatDuration > 0 ? this.beatElapsed / this.beatDuration : 0,
      beatDuration: this.beatDuration,
      feverGauge: this.feverGauge,
      feverTimeLeft: Math.max(0, this.feverTimeLeft),
      feverDuration: FEVER_DURATION,
      currentFeverAction: this.currentFeverAction,
      activeAction: this.phase === 'fever' ? this.currentFeverAction : currentBeat.action,
      speedTier,
      stats: { ...this.stats },
      rank,
      nextRank,
      pointsToNextRank,
      recovering: this.recoveryTimer > 0,
      timeBonusFlash: this.timeBonusFlash,
    };
  }

  /**
   * Debug helper used exclusively by automated screenshot verification scripts.
   */
  forceDebugState(opts: {
    phase: GamePhase;
    timeLeft?: number;
    score?: number;
    combo?: number;
    maxCombo?: number;
    perfectCount?: number;
    goodCount?: number;
    totalHits?: number;
    feverGauge?: number;
    feverTimeLeft?: number;
    beatProgress?: number;
    actions?: Array<{ action: ActionType; isGolden?: boolean }>;
    currentFeverAction?: ActionType;
    isNewRecord?: boolean;
  }): void {
    if (opts.score !== undefined) this.stats.score = opts.score;
    if (opts.combo !== undefined) this.stats.combo = opts.combo;
    if (opts.maxCombo !== undefined) this.stats.maxCombo = opts.maxCombo;
    if (opts.perfectCount !== undefined) this.stats.perfectCount = opts.perfectCount;
    if (opts.goodCount !== undefined) this.stats.goodCount = opts.goodCount;
    if (opts.totalHits !== undefined) this.stats.totalHits = opts.totalHits;
    if (opts.isNewRecord !== undefined) {
      this.stats.isNewRecord = opts.isNewRecord;
      if (opts.isNewRecord && this.stats.score > this.stats.highScore) {
        this.stats.highScore = this.stats.score;
      }
    }
    if (opts.timeLeft !== undefined) this.timeLeft = opts.timeLeft;
    if (opts.feverGauge !== undefined) this.feverGauge = opts.feverGauge;
    if (opts.feverTimeLeft !== undefined) this.feverTimeLeft = opts.feverTimeLeft;
    if (opts.currentFeverAction !== undefined) this.currentFeverAction = opts.currentFeverAction;
    if (opts.actions && opts.actions.length > 0) {
      this.pattern.forceFrontForDebug(opts.actions);
    }
    this.recoveryTimer = 0;
    this.updateBeatDuration();
    if (opts.beatProgress !== undefined) {
      this.beatElapsed = this.beatDuration * opts.beatProgress;
    }
    this.setPhase(opts.phase);
  }
}
