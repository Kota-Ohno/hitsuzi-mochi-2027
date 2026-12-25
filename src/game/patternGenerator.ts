import type { ActionType, BeatItem } from './types';

const LOOKAHEAD_SIZE = 7;

export class PatternGenerator {
  private nextId = 1;
  private queue: BeatItem[] = [];
  private patternBuffer: ActionType[] = [];
  private lastAction: ActionType = 'turn';
  private consecutiveCount = 0;
  private beatsUntilGolden = 6;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.nextId = 1;
    this.queue = [];
    this.patternBuffer = [];
    this.lastAction = 'turn';
    this.consecutiveCount = 0;
    this.beatsUntilGolden = 6;
    // Always start with an inviting pound -> turn -> pound -> turn
    this.patternBuffer = ['pound', 'turn', 'pound', 'turn'];
    this.refill(0);
  }

  refill(combo: number): void {
    while (this.queue.length < LOOKAHEAD_SIZE) {
      if (this.patternBuffer.length === 0) {
        this.enqueueMotif(combo);
      }
      let action = this.patternBuffer.shift() ?? 'pound';

      // Hard safety guard: never >2 consecutive turns or >3 consecutive pounds
      if (action === this.lastAction) {
        if (
          (action === 'turn' && this.consecutiveCount >= 2) ||
          (action === 'pound' && this.consecutiveCount >= 3)
        ) {
          action = action === 'pound' ? 'turn' : 'pound';
        }
      }

      if (action === this.lastAction) {
        this.consecutiveCount++;
      } else {
        this.lastAction = action;
        this.consecutiveCount = 1;
      }

      this.beatsUntilGolden--;
      let isGolden = false;
      if (this.beatsUntilGolden <= 0) {
        isGolden = true;
        this.beatsUntilGolden = combo >= 24 ? 7 + Math.floor(Math.random() * 3) : 8 + Math.floor(Math.random() * 3);
      }

      this.queue.push({
        id: this.nextId++,
        action,
        isGolden,
      });
    }
  }

  peekQueue(): BeatItem[] {
    return this.queue;
  }

  current(): BeatItem {
    if (this.queue.length === 0) {
      this.refill(0);
    }
    return this.queue[0];
  }

  consume(combo: number): BeatItem {
    const item = this.queue.shift() ?? {
      id: this.nextId++,
      action: 'pound',
      isGolden: false,
    };
    this.refill(combo);
    return item;
  }

  private enqueueMotif(combo: number): void {
    const r = Math.random();
    if (combo < 10) {
      // Friendly alternating rhythm
      this.patternBuffer.push('pound', 'turn', 'pound', 'turn');
      return;
    }

    if (combo < 24) {
      if (r < 0.45) {
        this.patternBuffer.push('pound', 'turn', 'pound', 'turn');
      } else if (r < 0.78) {
        this.patternBuffer.push('pound', 'pound', 'turn');
      } else {
        this.patternBuffer.push('pound', 'turn', 'pound', 'pound', 'turn');
      }
      return;
    }

    // High speed exciting motifs (tier 3-4)
    if (r < 0.35) {
      this.patternBuffer.push('pound', 'turn', 'pound', 'turn', 'pound', 'turn');
    } else if (r < 0.65) {
      this.patternBuffer.push('pound', 'pound', 'turn', 'pound', 'turn');
    } else if (r < 0.85) {
      this.patternBuffer.push('pound', 'pound', 'pound', 'turn');
    } else {
      this.patternBuffer.push('pound', 'turn', 'turn', 'pound', 'turn');
    }
  }

  forceFrontForDebug(actions: Array<{ action: ActionType; isGolden?: boolean }>): void {
    this.queue = actions.map((item) => ({
      id: this.nextId++,
      action: item.action,
      isGolden: Boolean(item.isGolden),
    }));
    this.refill(12);
  }
}
