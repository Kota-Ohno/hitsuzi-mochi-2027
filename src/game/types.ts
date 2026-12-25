export type ActionType = 'pound' | 'turn';

export type GamePhase = 'title' | 'countdown' | 'playing' | 'fever' | 'result';

export type JudgmentType = 'perfect' | 'good' | 'fever' | 'early' | 'late' | 'bonk';

export interface BeatItem {
  id: number;
  action: ActionType;
  isGolden: boolean;
}

export interface SpeedTier {
  level: number;
  name: string;
  bpm: number;
  minCombo: number;
  perfectWindow: number;
  goodWindow: number;
  color: string;
}

export interface GameStats {
  score: number;
  highScore: number;
  isNewRecord: boolean;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  missCount: number;
  feverHits: number;
  feverCount: number;
  totalHits: number;
}

export interface RankInfo {
  rank: 'S' | 'A' | 'B' | 'C';
  title: string;
  omikuji: string;
  message: string;
  minScore: number;
  tiers: number;
  isGold: boolean;
  accentColor: string;
}

export interface HitEventPayload {
  action: ActionType;
  judgment: 'perfect' | 'good' | 'fever';
  points: number;
  isGolden: boolean;
  combo: number;
  hitText: string;
  tierUp: boolean;
}

export interface MissEventPayload {
  action: ActionType;
  expectedAction: ActionType;
  judgment: 'early' | 'late' | 'bonk';
  text: string;
}

export interface GameSnapshot {
  phase: GamePhase;
  timeLeft: number;
  countdownStep: number; // 3, 2, 1, 0 (GO)
  countdownProgress: number; // 0..1 within current step
  currentBeat: BeatItem;
  queue: BeatItem[];
  beatProgress: number; // 0..1+ (1.0 is exact beat)
  beatDuration: number;
  feverGauge: number; // 0..100
  feverTimeLeft: number;
  feverDuration: number;
  currentFeverAction: ActionType;
  activeAction: ActionType;
  speedTier: SpeedTier;
  stats: GameStats;
  rank: RankInfo;
  nextRank: RankInfo | null;
  pointsToNextRank: number;
  recovering: boolean;
  timeBonusFlash: number; // >0 while showing +3.0s
}

export interface GameEventCallbacks {
  onPhaseChange?: (phase: GamePhase, prevPhase: GamePhase) => void;
  onCountdownTick?: (step: number) => void;
  onHit?: (payload: HitEventPayload) => void;
  onMiss?: (payload: MissEventPayload) => void;
  onFeverStart?: (timeBonus: number) => void;
  onFeverEnd?: (bonusPoints: number) => void;
  onFeverWrongSide?: (expected: ActionType) => void;
}
