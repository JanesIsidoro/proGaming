const BASE_SCORE = 1000;
const SPEED_BONUS_WEIGHT = 0.5;

export interface ScoreInput {
  correct: boolean;
  timeSpentMs: number;
  timeLimitSeconds: number;
}

/** Spec §5.3: Score = Base × (1 − (TimeElapsed / TimeTotal) × 0.5). 0 for wrong/timeout. */
export function calculateScore({ correct, timeSpentMs, timeLimitSeconds }: ScoreInput): number {
  if (!correct) return 0;

  const timeLimitMs = timeLimitSeconds * 1000;
  const ratio = timeLimitMs <= 0 ? 0 : timeSpentMs / timeLimitMs;
  const clampedRatio = Math.min(1, Math.max(0, ratio));

  return Math.round(BASE_SCORE * (1 - clampedRatio * SPEED_BONUS_WEIGHT));
}
