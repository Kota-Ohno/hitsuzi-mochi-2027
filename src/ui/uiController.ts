import {
  PUBLIC_GAME_URL,
  fetchLeaderboard,
  getLocalHistory,
  getSavedPlayerName,
  saveLocalRun,
  submitLeaderboardScore,
  type LeaderboardEntry,
  type LeaderboardResult,
} from '../api/leaderboard';
import type { ActionType, GamePhase, GameSnapshot, HitEventPayload, MissEventPayload } from '../game/types';

export interface UIHandlers {
  onStart: () => void;
  onAction: (action: ActionType) => void;
  onReturnTitle: () => void;
  onToggleMute: () => boolean;
}

export class UIController {
  private root: HTMLElement;
  private screenFlash: HTMLElement;
  private feverVignette: HTMLElement;
  private handlers: UIHandlers;
  private renderedPhase: GamePhase | null = null;
  private isMuted: boolean;

  // Cached DOM refs for fast 60fps updates without rebuilding DOM
  private scoreEl: HTMLElement | null = null;
  private comboEl: HTMLElement | null = null;
  private tierEl: HTMLElement | null = null;
  private queueEl: HTMLElement | null = null;
  private feverWrapEl: HTMLElement | null = null;
  private feverFillEl: HTMLElement | null = null;
  private feverLabelEl: HTMLElement | null = null;
  private timeEl: HTMLElement | null = null;
  private timeBonusEl: HTMLElement | null = null;
  private goalPillEl: HTMLElement | null = null;
  private padLeftEl: HTMLButtonElement | null = null;
  private padRightEl: HTMLButtonElement | null = null;
  private judgeLayerEl: HTMLElement | null = null;
  private countdownTextEl: HTMLElement | null = null;
  private lastQueueSignature = '';
  private lastCountdownStep = -1;
  private lastComboValue = 0;
  private modalEl: HTMLElement | null = null;
  private latestLeaderboard: LeaderboardResult | null = null;
  private resultSubmitted = false;
  private resultSnapshot: GameSnapshot | null = null;

  constructor(root: HTMLElement, handlers: UIHandlers, initialMuted: boolean) {
    this.root = root;
    this.handlers = handlers;
    this.isMuted = initialMuted;
    this.screenFlash = document.getElementById('screen-flash')!;
    this.feverVignette = document.getElementById('fever-vignette')!;
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.root.querySelectorAll('.mute-btn').forEach((btn) => {
      btn.textContent = muted ? '🔇' : '🔊';
      btn.setAttribute('aria-label', muted ? 'サウンドON' : 'サウンドOFF');
    });
  }

  triggerFlash(): void {
    this.screenFlash.classList.add('active');
    window.setTimeout(() => this.screenFlash.classList.remove('active'), 110);
  }

  flashPad(action: ActionType): void {
    const el = action === 'pound' ? this.padLeftEl : this.padRightEl;
    if (!el) return;
    el.classList.add('pressed');
    window.setTimeout(() => el.classList.remove('pressed'), 90);
  }

  showHitJudgment(payload: HitEventPayload): void {
    this.spawnJudgment(
      payload.hitText,
      payload.isGolden ? (payload.judgment === 'fever' ? 'fever' : 'golden') : payload.judgment,
      `+${payload.points}`,
    );
    if (payload.judgment === 'perfect' || payload.isGolden) {
      this.triggerFlash();
    }
  }

  showMissJudgment(payload: MissEventPayload): void {
    const sub = payload.judgment === 'bonk' ? 'コンボ途切れ！' : undefined;
    this.spawnJudgment(payload.text, 'miss', sub, true);
    const wrongPad = payload.action === 'pound' ? this.padLeftEl : this.padRightEl;
    if (wrongPad) {
      wrongPad.classList.remove('miss-shake');
      void wrongPad.offsetWidth;
      wrongPad.classList.add('miss-shake');
      window.setTimeout(() => wrongPad.classList.remove('miss-shake'), 380);
    }
  }

  private judgeTimerId: number | null = null;

  clearJudgment(): void {
    if (this.judgeTimerId !== null) {
      window.clearTimeout(this.judgeTimerId);
      this.judgeTimerId = null;
    }
    if (this.judgeLayerEl) this.judgeLayerEl.innerHTML = '';
  }

  private spawnJudgment(text: string, variant: string, points?: string, isMissSub = false): void {
    if (!this.judgeLayerEl) return;
    this.clearJudgment();
    const el = document.createElement('div');
    el.className = `judgment-text ${variant}`;
    el.textContent = text;
    this.judgeLayerEl.appendChild(el);
    if (points) {
      const pts = document.createElement('div');
      pts.className = isMissSub ? 'judgment-pts miss-sub' : 'judgment-pts';
      pts.textContent = points;
      this.judgeLayerEl.appendChild(pts);
    }
    this.judgeTimerId = window.setTimeout(() => {
      if (this.judgeLayerEl) this.judgeLayerEl.innerHTML = '';
      this.judgeTimerId = null;
    }, 920);
  }

  render(snapshot: GameSnapshot): void {
    const isFever = snapshot.phase === 'fever';
    this.feverVignette.classList.toggle('active', isFever);

    const viewPhase: GamePhase =
      snapshot.phase === 'fever' ? 'playing' : snapshot.phase;

    if (this.renderedPhase !== viewPhase) {
      this.renderedPhase = viewPhase;
      this.lastQueueSignature = '';
      this.lastCountdownStep = -1;
      this.buildPhaseDOM(viewPhase, snapshot);
    }

    if (viewPhase === 'countdown') {
      this.updateCountdown(snapshot);
    } else if (viewPhase === 'playing') {
      this.updatePlayingHUD(snapshot);
    }
  }

  isModalOpen(): boolean {
    return this.modalEl !== null;
  }

  closeModal(): void {
    if (this.modalEl) {
      this.modalEl.remove();
      this.modalEl = null;
    }
  }

  async openRankingModal(scoreForRank: number | null = null): Promise<void> {
    this.closeModal();
    const backdrop = document.createElement('div');
    backdrop.className = 'ranking-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const card = document.createElement('div');
    card.className = 'ranking-modal';

    const header = document.createElement('div');
    header.className = 'ranking-modal-header';
    const title = document.createElement('h2');
    title.className = 'ranking-modal-title';
    title.textContent = '🏆 全国もちつきランキング';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ranking-close-btn';
    closeBtn.setAttribute('aria-label', '閉じる');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeModal());
    header.append(title, closeBtn);

    const statusEl = document.createElement('div');
    statusEl.className = 'ranking-status';
    statusEl.textContent = '読み込み中...';

    const listEl = document.createElement('div');
    listEl.className = 'ranking-list';

    const footer = document.createElement('div');
    footer.className = 'ranking-modal-footer';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn-secondary';
    okBtn.textContent = '閉じる';
    okBtn.addEventListener('click', () => this.closeModal());
    footer.appendChild(okBtn);

    card.append(header, statusEl, listEl, footer);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    this.modalEl = backdrop;

    const data = await fetchLeaderboard(scoreForRank, 10);
    this.latestLeaderboard = data;
    if (this.modalEl !== backdrop) return;

    this.renderRankingList(statusEl, listEl, data, scoreForRank);
  }

  private renderRankingList(
    statusEl: HTMLElement,
    listEl: HTMLElement,
    data: LeaderboardResult,
    highlightScore: number | null,
  ): void {
    listEl.textContent = '';

    if (data.mode === 'online') {
      const rankHint =
        data.yourRank != null && highlightScore != null
          ? ` ／ 今回 ${data.yourRank}位`
          : '';
      statusEl.textContent = `全国 ${data.totalPlayers.toLocaleString()} 人参加中${rankHint}`;

      if (data.entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ranking-empty';
        empty.textContent = 'まだ登録がありません。一番乗りを目指そう！🐑';
        listEl.appendChild(empty);
        return;
      }

      data.entries.forEach((entry: LeaderboardEntry, idx: number) => {
        const row = this.createRankingRow(
          idx + 1,
          entry.name,
          entry.rank,
          entry.score,
          entry.maxCombo,
          highlightScore != null && entry.score === highlightScore,
        );
        listEl.appendChild(row);
      });
      return;
    }

    // Offline fallback: local Top 5
    const pctText =
      data.percentile != null ? `推定 全国上位 ${data.percentile}% ／ ` : '';
    statusEl.textContent = `${pctText}オフラインのため自己ベストTOP5を表示中`;
    const hist = data.localHistory.length > 0 ? data.localHistory : getLocalHistory();
    if (hist.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ranking-empty';
      empty.textContent = 'まだ記録がありません。まずは1回ついてみよう！';
      listEl.appendChild(empty);
      return;
    }
    hist.forEach((entry, idx) => {
      const row = this.createRankingRow(
        idx + 1,
        'あなた',
        entry.rank,
        entry.score,
        entry.maxCombo,
        highlightScore != null && entry.score === highlightScore,
      );
      listEl.appendChild(row);
    });
  }

  private createRankingRow(
    pos: number,
    name: string,
    rankLetter: string,
    score: number,
    maxCombo: number,
    isSelf: boolean,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = isSelf ? 'ranking-row highlight' : 'ranking-row';

    const posEl = document.createElement('span');
    posEl.className = pos <= 3 ? `ranking-pos top-${pos}` : 'ranking-pos';
    posEl.textContent = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : String(pos);

    const nameEl = document.createElement('span');
    nameEl.className = 'ranking-name';
    nameEl.textContent = name; // Strict XSS-safe textContent!

    const rankEl = document.createElement('span');
    rankEl.className = `ranking-rank rank-${rankLetter.toLowerCase()}`;
    rankEl.textContent = rankLetter;

    const scoreEl = document.createElement('span');
    scoreEl.className = 'ranking-score';
    scoreEl.textContent = `${score.toLocaleString()} pt`;

    const comboEl = document.createElement('span');
    comboEl.className = 'ranking-combo';
    comboEl.textContent = `${maxCombo}コンボ`;

    row.append(posEl, nameEl, rankEl, scoreEl, comboEl);
    return row;
  }

  private buildPhaseDOM(phase: GamePhase, snapshot: GameSnapshot): void {
    this.root.innerHTML = '';
    this.scoreEl = null;
    this.comboEl = null;
    this.tierEl = null;
    this.queueEl = null;
    this.feverWrapEl = null;
    this.feverFillEl = null;
    this.feverLabelEl = null;
    this.timeEl = null;
    this.timeBonusEl = null;
    this.padLeftEl = null;
    this.padRightEl = null;
    this.judgeLayerEl = null;
    this.countdownTextEl = null;

    if (phase === 'title') {
      const screen = document.createElement('div');
      screen.className = 'title-screen';
      screen.innerHTML = `
        <div class="title-top-row">
          <div style="width:48px"></div>
          <div class="title-header">
            <div class="year-badge">🎍 2027 未年・公式クソゲー宣言 🐑</div>
            <h1 class="title-logo">めぇ〜ったん！</h1>
            <div class="title-sub">ひつじのもちつき</div>
          </div>
          <button type="button" class="mute-btn" aria-label="サウンド切替">${this.isMuted ? '🔇' : '🔊'}</button>
        </div>
        <div class="title-footer">
          ${snapshot.stats.highScore > 0 ? `<div class="high-score-pill">🏆 ハイスコア ${snapshot.stats.highScore.toLocaleString()}</div>` : ''}
          <button type="button" class="btn-primary" id="btn-start">もちつきスタート！</button>
          <div class="title-controls-row">
            <span class="key-chip pound">🔨 つく <kbd>A / ←</kbd></span>
            <span class="key-chip turn">👐 かえす <kbd>D / →</kbd></span>
            <button type="button" class="ranking-pill-btn" id="btn-title-ranking">🏆 全国ランキング</button>
          </div>
        </div>
      `;
      this.root.appendChild(screen);
      screen.querySelector('#btn-start')?.addEventListener('click', () => this.handlers.onStart());
      screen.querySelector('#btn-title-ranking')?.addEventListener('click', () => {
        void this.openRankingModal(null);
      });
      screen.querySelector('.mute-btn')?.addEventListener('click', () => {
        this.setMuted(this.handlers.onToggleMute());
      });
      return;
    }

    if (phase === 'countdown') {
      const ov = document.createElement('div');
      ov.className = 'countdown-overlay';
      const txt = document.createElement('div');
      txt.className = 'countdown-text';
      ov.appendChild(txt);
      this.root.appendChild(ov);
      this.countdownTextEl = txt;
      return;
    }

    if (phase === 'playing') {
      const hud = document.createElement('div');
      hud.className = 'game-hud';
      hud.innerHTML = `
        <div class="hud-top">
          <div class="hud-panel hud-left">
            <div class="score-box">
              <span class="score-label">SCORE</span>
              <span class="score-value" id="hud-score">0</span>
            </div>
            <div class="combo-row">
              <span class="combo-badge" id="hud-combo" style="display:none">0 COMBO</span>
              <span class="tier-pill" id="hud-tier">まったり</span>
            </div>
          </div>

          <div class="hud-center">
            <div id="hud-queue"></div>
            <div class="fever-bar-wrap" id="hud-fever-wrap">
              <div class="fever-bar-fill" id="hud-fever-fill" style="width:0%"></div>
              <div class="fever-bar-label" id="hud-fever-label">FEVER 0%</div>
            </div>
            <div class="hud-goal-pill mobile-goal" id="hud-goal-pill-m"></div>
          </div>

          <div class="hud-right">
            <div class="hud-right-row">
              <div class="hud-panel time-box">
                <span class="time-icon">⏱</span>
                <span class="time-value" id="hud-time">45.0</span>
                <span class="time-bonus-pop" id="hud-time-bonus" style="display:none">+3.0s!</span>
              </div>
              <button type="button" class="mute-btn" aria-label="サウンド切替">${this.isMuted ? '🔇' : '🔊'}</button>
            </div>
            <div class="hud-goal-pill desktop-goal" id="hud-goal-pill"></div>
          </div>
        </div>

        <div class="judgment-layer" id="hud-judge"></div>

        <div class="hud-bottom">
          <button type="button" class="action-pad pound" id="pad-left">
            <span class="pad-icon">🔨</span>
            <span class="pad-texts">
              <span class="pad-label">つく！</span>
              <span class="pad-key">A / ←</span>
            </span>
          </button>
          <button type="button" class="action-pad turn" id="pad-right">
            <span class="pad-icon">👐</span>
            <span class="pad-texts">
              <span class="pad-label">かえす！</span>
              <span class="pad-key">D / →</span>
            </span>
          </button>
        </div>
      `;
      this.root.appendChild(hud);

      this.scoreEl = hud.querySelector('#hud-score');
      this.comboEl = hud.querySelector('#hud-combo');
      this.tierEl = hud.querySelector('#hud-tier');
      this.queueEl = hud.querySelector('#hud-queue');
      this.feverWrapEl = hud.querySelector('#hud-fever-wrap');
      this.feverFillEl = hud.querySelector('#hud-fever-fill');
      this.feverLabelEl = hud.querySelector('#hud-fever-label');
      this.timeEl = hud.querySelector('#hud-time');
      this.timeBonusEl = hud.querySelector('#hud-time-bonus');
      this.goalPillEl = hud.querySelector('#hud-goal-pill');
      this.judgeLayerEl = hud.querySelector('#hud-judge');
      this.padLeftEl = hud.querySelector('#pad-left');
      this.padRightEl = hud.querySelector('#pad-right');

      const bindPad = (btn: HTMLButtonElement | null, action: ActionType) => {
        btn?.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.flashPad(action);
          this.handlers.onAction(action);
        });
      };
      bindPad(this.padLeftEl, 'pound');
      bindPad(this.padRightEl, 'turn');

      hud.querySelector('.mute-btn')?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setMuted(this.handlers.onToggleMute());
      });
      return;
    }

    if (phase === 'result') {
      const { rank, stats, nextRank, pointsToNextRank } = snapshot;
      this.resultSubmitted = false;
      this.resultSnapshot = snapshot;

      saveLocalRun({
        score: stats.score,
        rank: rank.rank,
        maxCombo: stats.maxCombo,
        totalHits: stats.totalHits,
      });

      const savedName = getSavedPlayerName();
      const canSubmit = stats.score >= 100 && stats.totalHits >= 1;

      const screen = document.createElement('div');
      screen.className = 'result-screen';
      screen.innerHTML = `
        <div class="result-top-badge">
          <div class="rank-texts" style="align-items:center;text-align:center">
            <span class="rank-omikuji">🎍 2027 おみくじ：${rank.omikuji}</span>
            <span class="rank-title">${rank.title}</span>
          </div>
        </div>

        <div class="result-card">
          <div class="result-header-row">
            <div class="rank-medal" style="background:${rank.accentColor}">
              <span class="rank-medal-sub">RANK</span>
              <span class="rank-medal-letter">${rank.rank}</span>
            </div>
            <div class="result-score-row">
              <span class="result-score-num">${stats.score.toLocaleString()} <small style="font-size:1rem">pt</small></span>
              <div class="result-badges-inline">
                ${stats.isNewRecord ? '<span class="new-record-badge">🎉 NEW RECORD!</span>' : ''}
                <span class="online-rank-pill" id="result-online-rank">順位を確認中...</span>
              </div>
            </div>
          </div>
          <div class="result-stats-grid">
            <div class="stat-cell">
              <div class="stat-label">最大コンボ</div>
              <div class="stat-val">${stats.maxCombo}</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">PERFECT</div>
              <div class="stat-val">${stats.perfectCount}</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">ついた数</div>
              <div class="stat-val">${stats.totalHits}</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">ハイスコア</div>
              <div class="stat-val">${stats.highScore.toLocaleString()}</div>
            </div>
          </div>
          ${
            canSubmit
              ? `<div class="ranking-submit-row" id="ranking-submit-row">
                   <input type="text" class="ranking-name-input" id="ranking-name-input" maxlength="8" placeholder="名前(8文字まで)" aria-label="ランキング登録名" />
                   <button type="button" class="btn-register" id="btn-register-score">🏆 登録</button>
                 </div>
                 <div class="ranking-feedback" id="ranking-feedback"></div>`
              : ''
          }
          <div class="result-message">${rank.message}</div>
          ${nextRank ? `<div class="next-rank-nudge">✨ あと ${pointsToNextRank.toLocaleString()} pt で ${nextRank.rank}ランク！</div>` : ''}
          <div class="result-actions">
            <button type="button" class="btn-primary" id="btn-replay">もう一回つく！</button>
            <button type="button" class="btn-secondary" id="btn-result-ranking">🏆 TOP10</button>
            <button type="button" class="btn-x-share" id="btn-x-share">𝕏 シェア</button>
            <button type="button" class="btn-secondary" id="btn-title">タイトルへ</button>
          </div>
        </div>
      `;
      this.root.appendChild(screen);

      const nameInput = screen.querySelector('#ranking-name-input') as HTMLInputElement | null;
      if (nameInput) nameInput.value = savedName;

      const onlineRankEl = screen.querySelector('#result-online-rank') as HTMLElement | null;
      const feedbackEl = screen.querySelector('#ranking-feedback') as HTMLElement | null;
      const submitBtn = screen.querySelector('#btn-register-score') as HTMLButtonElement | null;
      const submitRow = screen.querySelector('#ranking-submit-row') as HTMLElement | null;

      // Async fetch current national rank without blocking result display
      void fetchLeaderboard(stats.score, 10).then((data) => {
        this.latestLeaderboard = data;
        if (!onlineRankEl || !onlineRankEl.isConnected) return;
        if (data.mode === 'online' && data.yourRank != null) {
          onlineRankEl.textContent = `全国 ${data.yourRank}位 / ${data.totalPlayers + 1}人`;
        } else if (data.percentile != null) {
          onlineRankEl.textContent = `推定 全国上位 ${data.percentile}%`;
        } else {
          onlineRankEl.textContent = '自己ベスト記録済み';
        }
      });

      submitBtn?.addEventListener('click', () => {
        if (this.resultSubmitted || !this.resultSnapshot) return;
        const curr = this.resultSnapshot.stats;
        submitBtn.disabled = true;
        submitBtn.textContent = '送信中...';
        if (feedbackEl) {
          feedbackEl.textContent = '';
          feedbackEl.className = 'ranking-feedback';
        }
        void submitLeaderboardScore({
          name: nameInput?.value || '',
          score: curr.score,
          totalHits: curr.totalHits,
          maxCombo: curr.maxCombo,
          perfectCount: curr.perfectCount,
          feverCount: curr.feverCount,
        }).then((res) => {
          if (res.ok && res.yourRank != null) {
            this.resultSubmitted = true;
            if (submitRow) submitRow.style.display = 'none';
            if (onlineRankEl) {
              onlineRankEl.textContent = `全国 ${res.yourRank}位 / ${res.totalPlayers}人`;
            }
            if (feedbackEl) {
              feedbackEl.textContent = `✅ 「${res.name}」で全国 ${res.yourRank}位 にランクイン！`;
              feedbackEl.className = 'ranking-feedback ok';
            }
            if (res.entries) {
              this.latestLeaderboard = {
                mode: 'online',
                entries: res.entries,
                totalPlayers: Number(res.totalPlayers || res.entries.length),
                yourRank: res.yourRank,
                percentile: this.latestLeaderboard?.percentile ?? null,
                localHistory: getLocalHistory(),
              };
            }
            return;
          }
          submitBtn.disabled = false;
          submitBtn.textContent = '🏆 登録';
          if (feedbackEl) {
            feedbackEl.textContent = res.error || '登録できませんでした';
            feedbackEl.className = 'ranking-feedback err';
          }
        });
      });

      screen.querySelector('#btn-result-ranking')?.addEventListener('click', () => {
        void this.openRankingModal(stats.score);
      });

      screen.querySelector('#btn-x-share')?.addEventListener('click', () => {
        const text = `🐑『めぇ〜ったん！2027 ひつじのもちつき』で ${stats.score.toLocaleString()} pt（${rank.rank}ランク／${rank.omikuji}）！\n最大${stats.maxCombo}コンボ💥\n#めぇったん2027 #クソゲー宣言\n`;
        const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(PUBLIC_GAME_URL)}`;
        window.open(shareUrl, '_blank', 'noopener,noreferrer');
      });

      screen.querySelector('#btn-replay')?.addEventListener('click', () => {
        this.closeModal();
        this.handlers.onStart();
      });
      screen.querySelector('#btn-title')?.addEventListener('click', () => {
        this.closeModal();
        this.handlers.onReturnTitle();
      });
    }
  }

  private updateCountdown(snapshot: GameSnapshot): void {
    if (!this.countdownTextEl) return;
    if (snapshot.countdownStep === this.lastCountdownStep) return;
    this.lastCountdownStep = snapshot.countdownStep;
    const isGo = snapshot.countdownStep === 0;
    this.countdownTextEl.textContent = isGo ? 'めぇ〜ったん！' : String(snapshot.countdownStep);
    this.countdownTextEl.className = isGo ? 'countdown-text go' : 'countdown-text';
    // Restart bounce animation cleanly
    void this.countdownTextEl.offsetWidth;
  }

  private updatePlayingHUD(snapshot: GameSnapshot): void {
    if (this.scoreEl) {
      this.scoreEl.textContent = snapshot.stats.score.toLocaleString();
    }

    if (this.comboEl) {
      const c = snapshot.stats.combo;
      if (c >= 2) {
        this.comboEl.style.display = 'inline-flex';
        this.comboEl.textContent = `🔥 ${c} COMBO`;
        if (c !== this.lastComboValue) {
          this.comboEl.classList.remove('pop');
          void this.comboEl.offsetWidth;
          this.comboEl.classList.add('pop');
        }
      } else {
        this.comboEl.style.display = 'none';
      }
      this.lastComboValue = c;
    }

    if (this.tierEl) {
      this.tierEl.textContent = snapshot.phase === 'fever' ? '黄金フィーバー' : snapshot.speedTier.name;
      this.tierEl.style.background = snapshot.phase === 'fever' ? '#F59E0B' : snapshot.speedTier.color;
    }

    if (this.timeEl) {
      this.timeEl.textContent = snapshot.timeLeft.toFixed(1);
      this.timeEl.classList.toggle('urgent', snapshot.timeLeft <= 10 && snapshot.phase !== 'fever');
    }

    if (this.timeBonusEl) {
      this.timeBonusEl.style.display = snapshot.timeBonusFlash > 0 ? 'inline-block' : 'none';
    }

    const goalText = snapshot.nextRank
      ? `🎯 ${snapshot.nextRank.rank}ランクまで あと${snapshot.pointsToNextRank.toLocaleString()}`
      : '👑 Sランク達成！';
    if (this.goalPillEl) {
      this.goalPillEl.textContent = goalText;
    }
    const mobileGoal = this.root.querySelector('#hud-goal-pill-m');
    if (mobileGoal) {
      mobileGoal.textContent = goalText;
    }

    // Queue or Fever Banner
    const isFever = snapshot.phase === 'fever';
    const queueSig = isFever
      ? 'FEVER_ALT'
      : snapshot.queue.slice(0, 3).map((b) => `${b.id}:${b.action}:${b.isGolden}`).join('|');

    if (this.queueEl && queueSig !== this.lastQueueSignature) {
      this.lastQueueSignature = queueSig;
      if (isFever) {
        this.queueEl.innerHTML = `<div class="fever-banner">✨ 左右こうごに連打！</div>`;
      } else {
        const chips = snapshot.queue
          .slice(0, 3)
          .map((item, idx) => {
            const cls = [
              'beat-chip',
              item.action,
              item.isGolden ? 'golden' : '',
              idx === 0 ? 'now' : 'next',
            ].join(' ');
            const icon = item.action === 'pound' ? '🔨' : '👐';
            const label = idx === 0 ? (item.action === 'pound' ? ' つく' : ' かえす') : '';
            const star = item.isGolden ? '★' : '';
            return `<span class="${cls}">${star}${icon}${label}</span>`;
          })
          .join('');
        this.queueEl.innerHTML = `<div class="beat-queue">${chips}</div>`;
      }
    }

    // Fever gauge bar
    if (this.feverWrapEl && this.feverFillEl && this.feverLabelEl) {
      this.feverWrapEl.classList.toggle('fever', isFever);
      if (isFever) {
        const pct = Math.max(0, (snapshot.feverTimeLeft / snapshot.feverDuration) * 100);
        this.feverFillEl.style.width = `${pct.toFixed(1)}%`;
        this.feverLabelEl.textContent = `FEVER ${snapshot.feverTimeLeft.toFixed(1)}s`;
      } else {
        const pct = Math.max(0, Math.min(100, snapshot.feverGauge));
        this.feverFillEl.style.width = `${pct.toFixed(1)}%`;
        this.feverLabelEl.textContent = pct >= 85 ? `もうすぐFEVER! ${Math.floor(pct)}%` : `FEVER ${Math.floor(pct)}%`;
      }
    }

    // Bottom button highlight cue (alternating glow pulse in Fever!)
    if (this.padLeftEl && this.padRightEl) {
      const leftActive = snapshot.activeAction === 'pound';
      this.padLeftEl.classList.toggle('active-cue', !isFever && leftActive);
      this.padLeftEl.classList.toggle('dim', !isFever && !leftActive);
      this.padRightEl.classList.toggle('active-cue', !isFever && !leftActive);
      this.padRightEl.classList.toggle('dim', !isFever && leftActive);
      this.padLeftEl.classList.toggle('fever-pulse-left', isFever);
      this.padRightEl.classList.toggle('fever-pulse-right', isFever);
    }
  }
}
