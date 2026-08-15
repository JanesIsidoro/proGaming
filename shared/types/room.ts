import type { Difficulty } from "./question";

export type RoomPhase = "LOBBY" | "QUESTION" | "REVEAL" | "LEADERBOARD" | "GAME_OVER";

export type DifficultyFilter = Difficulty | "MIXED";

/** Player shape sent to clients — never includes the reconnect token. */
export interface PublicPlayer {
  id: string;
  nickname: string;
  connected: boolean;
  score: number;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  score: number;
  scoreDelta: number;
  correct: boolean;
  rank: number;
}

export interface AnswerDistribution {
  /** Count of submitted answers per option index, e.g. [3, 1, 0, 2]. */
  counts: number[];
  totalAnswers: number;
}
