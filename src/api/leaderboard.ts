// Hybrid Leaderboard client: Cloudflare Workers + D1 Free tier with automatic offline fallback

export const API_BASE = 'https://hitsuzi-mochi-api.shakebenn.workers.dev';
export const PUBLIC_GAME_URL = 'https://kota-ohno.github.io/hitsuzi-mochi-2027/';

const HISTORY_KEY = 'hitsuzi_mochi_2027_history_v1';
const NAME_KEY = 'hitsuzi_mochi_2027_player_name_v1';

export interface LeaderboardEntry {
  position: number;
  id?: number;
  name: string;
  score: number;
  rank: string;
  maxCombo: number;
  totalHits: number;
  perfectCount?: number;
  feverCount?: number;
  createdAt?: number;
}

export interface LocalHistoryEntry {
  score: number;
  rank: string;
  maxCombo: number;
  totalHits: number;
  at: number;
}

export interface LeaderboardResult {
  mode: 'online' | 'fallback';
  entries: LeaderboardEntry[];
  totalPlayers: number;
  yourRank: number | null;
  percentile: number | null;
  localHistory: LocalHistoryEntry[];
}

export interface SubmitScoreResult {
  mode: 'online' | 'fallback';
  ok: boolean;
  status?: number;
  error?: string;
  name?: string;
  score?: number;
  rank?: string;
  yourRank?: number;
  totalPlayers?: number;
  entries?: LeaderboardEntry[];
  percentile?: number;
  localHistory?: LocalHistoryEntry[];
}

function safeReadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getSavedPlayerName(): string {
  try {
    return (window.localStorage.getItem(NAME_KEY) || '').slice(0, 8);
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, String(name || '').slice(0, 8));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalHistory(): LocalHistoryEntry[] {
  const list = safeReadJSON<LocalHistoryEntry[]>(HISTORY_KEY, []);
  return Array.isArray(list) ? list.slice(0, 5) : [];
}

export function saveLocalRun(entry: {
  score: number;
  rank: string;
  maxCombo: number;
  totalHits: number;
}): LocalHistoryEntry[] {
  if (!entry || entry.score <= 0) return getLocalHistory();
  const list = getLocalHistory();
  list.push({
    score: Math.round(entry.score),
    rank: entry.rank || 'C',
    maxCombo: Math.round(entry.maxCombo || 0),
    totalHits: Math.round(entry.totalHits || 0),
    at: Date.now(),
  });
  list.sort((a, b) => b.score - a.score || a.at - b.at);
  const top5 = list.slice(0, 5);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(top5));
  } catch {
    // Ignore storage errors
  }
  return top5;
}

function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-a * a);
  return sign * y;
}

export function estimatePercentile(score: number): number {
  const mean = 9500;
  const std = 5500;
  const z = (score - mean) / std;
  const cdf = 0.5 * (1 + erf(z / Math.SQRT2));
  const topPct = Math.max(0.1, Math.min(99.9, (1 - cdf) * 100));
  return Number(topPct < 10 ? topPct.toFixed(1) : Math.round(topPct));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLeaderboard(
  score: number | null = null,
  limit = 10,
): Promise<LeaderboardResult> {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (typeof score === 'number' && Number.isFinite(score) && score >= 0) {
    qs.set('score', String(Math.round(score)));
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/scores?${qs.toString()}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      3500,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.entries)) throw new Error('Invalid payload');
    return {
      mode: 'online',
      entries: data.entries as LeaderboardEntry[],
      totalPlayers: Number(data.totalPlayers || 0),
      yourRank: data.yourRank != null ? Number(data.yourRank) : null,
      percentile: score != null ? estimatePercentile(score) : null,
      localHistory: getLocalHistory(),
    };
  } catch {
    return {
      mode: 'fallback',
      entries: [],
      totalPlayers: 0,
      yourRank: null,
      percentile: score != null ? estimatePercentile(score) : null,
      localHistory: getLocalHistory(),
    };
  }
}

export async function submitLeaderboardScore(input: {
  name: string;
  score: number;
  totalHits: number;
  maxCombo: number;
  perfectCount: number;
  feverCount: number;
}): Promise<SubmitScoreResult> {
  const cleanName = Array.from(String(input.name || '').trim()).slice(0, 8).join('') || '匿名ひつじ';
  savePlayerName(cleanName);

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/api/scores`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          score: Math.round(input.score),
          totalHits: Math.round(input.totalHits),
          maxCombo: Math.round(input.maxCombo),
          perfectCount: Math.round(input.perfectCount),
          feverCount: Math.round(input.feverCount),
        }),
      },
      5000,
    );

    let data: Record<string, unknown> | null = null;
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      // Ignore parse error
    }

    if (res.status === 201 && data && data.ok) {
      return {
        mode: 'online',
        ok: true,
        name: String(data.name || cleanName),
        score: Number(data.score || input.score),
        rank: String(data.rank || 'C'),
        yourRank: Number(data.yourRank || 1),
        totalPlayers: Number(data.totalPlayers || 1),
        entries: Array.isArray(data.entries) ? (data.entries as LeaderboardEntry[]) : [],
      };
    }

    if (res.status === 400 || res.status === 429 || res.status === 413) {
      return {
        mode: 'online',
        ok: false,
        status: res.status,
        error: String(data?.error || '登録できませんでした'),
      };
    }

    throw new Error(`HTTP ${res.status}`);
  } catch {
    return {
      mode: 'fallback',
      ok: false,
      error: '混雑中のためローカル保存のみに切り替えました',
      percentile: estimatePercentile(input.score),
      localHistory: getLocalHistory(),
    };
  }
}
