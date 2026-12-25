import type { RankInfo, SpeedTier } from './types';

export const GAME_DURATION = 45.0;
export const FEVER_DURATION = 5.5;
export const FEVER_TIME_BONUS = 3.0;
export const FEVER_FINISH_BONUS = 1000;
export const FEVER_HIT_COOLDOWN = 0.065;
export const POST_HIT_GRACE = 0.105;
export const BONK_RECOVERY_DURATION = 0.48;
export const COUNTDOWN_STEP_DURATION = 0.42; // 3,2,1,GO = ~1.68s snappy start
export const COUNTDOWN_GO_DURATION = 0.36;

export const HIGH_SCORE_KEY = 'hitsuzi_mochi_2027_highscore';

export const SPEED_TIERS: SpeedTier[] = [
  {
    level: 1,
    name: 'まったり',
    bpm: 98,
    minCombo: 0,
    perfectWindow: 0.135,
    goodWindow: 0.24,
    color: '#FF7B54',
  },
  {
    level: 2,
    name: 'ノリノリ',
    bpm: 120,
    minCombo: 10,
    perfectWindow: 0.12,
    goodWindow: 0.215,
    color: '#FFB20F',
  },
  {
    level: 3,
    name: '高速もちつき！',
    bpm: 144,
    minCombo: 24,
    perfectWindow: 0.108,
    goodWindow: 0.195,
    color: '#E8453C',
  },
  {
    level: 4,
    name: '神速めぇ〜！',
    bpm: 164,
    minCombo: 42,
    perfectWindow: 0.098,
    goodWindow: 0.18,
    color: '#FFD23F',
  },
];

export const SCORE_CONFIG = {
  perfectBase: 150,
  perfectComboStep: 8,
  goodBase: 80,
  goodComboStep: 4,
  maxComboBonusCount: 50,
  goldenMultiplier: 2,
  feverBase: 160,
  feverComboStep: 6,
};

export const FEVER_GAUGE_CONFIG = {
  perfect: 8.5,
  good: 4.5,
  goldenBonus: 6.0,
  missPenalty: 6.0,
};

export const RANKS: RankInfo[] = [
  {
    rank: 'S',
    title: '黄金めぇ〜大明神',
    omikuji: '超めぇ〜大吉！',
    message: '2027年はめぇ〜っと黄金の一年！',
    minScore: 18000,
    tiers: 2,
    isGold: true,
    accentColor: '#F59E0B',
  },
  {
    rank: 'A',
    title: '伝説のもちつき職人',
    omikuji: '大吉',
    message: 'つきたて最高！福がどっさり！',
    minScore: 11000,
    tiers: 2,
    isGold: false,
    accentColor: '#E8453C',
  },
  {
    rank: 'B',
    title: '町一番のもち名人',
    omikuji: '中吉',
    message: 'もっちり絶好調！いい一年！',
    minScore: 5500,
    tiers: 2,
    isGold: false,
    accentColor: '#16A3B8',
  },
  {
    rank: 'C',
    title: '見習いひつじ',
    omikuji: '吉',
    message: 'のびしろたっぷり！もう一回！',
    minScore: 0,
    tiers: 2,
    isGold: false,
    accentColor: '#E57A44',
  },
];

export function getSpeedTierForCombo(combo: number): SpeedTier {
  for (let i = SPEED_TIERS.length - 1; i >= 0; i--) {
    if (combo >= SPEED_TIERS[i].minCombo) {
      return SPEED_TIERS[i];
    }
  }
  return SPEED_TIERS[0];
}

export function getRankForScore(score: number): {
  rank: RankInfo;
  nextRank: RankInfo | null;
  pointsToNextRank: number;
} {
  for (let i = 0; i < RANKS.length; i++) {
    if (score >= RANKS[i].minScore) {
      const nextRank = i > 0 ? RANKS[i - 1] : null;
      return {
        rank: RANKS[i],
        nextRank,
        pointsToNextRank: nextRank ? Math.max(0, nextRank.minScore - score) : 0,
      };
    }
  }
  const fallback = RANKS[RANKS.length - 1];
  const nextRank = RANKS[RANKS.length - 2];
  return {
    rank: fallback,
    nextRank,
    pointsToNextRank: Math.max(0, nextRank.minScore - score),
  };
}
