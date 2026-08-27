import type { Question } from "@shared/types/question";
import type { DifficultyFilter, RoomPhase } from "@shared/types/room";

export interface PlayerAnswer {
  optionIndex: number;
  timeSpentMs: number;
  correct: boolean;
  pointsAwarded: number;
}

export interface Player {
  id: string;
  nickname: string;
  socketId: string | null;
  connected: boolean;
  totalScore: number;
  reconnectToken: string;
  /** Keyed by question index. */
  answers: Map<number, PlayerAnswer>;
}

export interface Room {
  code: string;
  hostSocketId: string;
  hostReconnectToken: string;
  createdAt: number;
  categoryIds: string[];
  difficulty: DifficultyFilter;
  questions: Question[];
  currentQuestionIndex: number;
  phase: RoomPhase;
  questionStartedAt: number | null;
  players: Map<string, Player>;
  timerHandle: NodeJS.Timeout | null;
  cleanupHandle: NodeJS.Timeout | null;
}

/** Grace window added to the server-side time-limit check to absorb network jitter. */
export const ANSWER_GRACE_MS = 250;
export const TIMER_TICK_INTERVAL_MS = 1000;
export const ROOM_CLEANUP_DELAY_MS = 5 * 60 * 1000;
