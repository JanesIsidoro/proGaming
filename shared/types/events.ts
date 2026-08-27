import type { Category, PublicQuestion } from "./question";
import type { AnswerDistribution, DifficultyFilter, LeaderboardEntry, PublicPlayer } from "./room";

export interface CreateRoomPayload {
  categoryIds: string[];
  difficulty: DifficultyFilter;
  questionCount: number;
}

export interface JoinRoomPayload {
  roomCode: string;
  nickname: string;
}

/** Extension beyond spec §8: lets a player resume an in-progress room after a dropped
 * connection (required by spec §10.3) without repeating join_room's nickname-collision flow. */
export interface RejoinRoomPayload {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export interface JoinRoomResponse {
  ok: boolean;
  error?: string;
  playerId?: string;
  reconnectToken?: string;
  phase?: string;
  /** Resync snapshot so a client that lost all in-memory state (e.g. a hard refresh) can
   * redraw the current phase instead of just knowing its name — game_started/question_ended
   * are one-shot events the rejoining socket never received (spec §10.3). */
  players?: PublicPlayer[];
  questionIndex?: number;
  totalQuestions?: number;
  currentQuestion?: PublicQuestion;
  reveal?: QuestionEndedPayload;
  gameOverLeaderboard?: LeaderboardEntry[];
}

export interface SubmitAnswerPayload {
  roomCode: string;
  optionIndex: number;
  /** Client-measured elapsed time, advisory only — the server measures elapsed time itself
   * from questionStartedAt and never trusts this value for scoring (spec §10.4). */
  timeSpent: number;
}

export interface GameStartedPayload {
  currentQuestion: PublicQuestion;
  questionIndex: number;
  totalQuestions: number;
}

export interface QuestionEndedPayload {
  correctAnswerIndex: number;
  explanation: string | null;
  leaderboard: LeaderboardEntry[];
  distribution: AnswerDistribution;
  isLastQuestion: boolean;
}

export interface ClientToServerEvents {
  get_categories: (callback: (categories: Category[]) => void) => void;
  create_room: (payload: CreateRoomPayload, callback: (response: { ok: boolean; error?: string; roomCode?: string }) => void) => void;
  join_room: (payload: JoinRoomPayload, callback: (response: JoinRoomResponse) => void) => void;
  rejoin_room: (payload: RejoinRoomPayload, callback: (response: JoinRoomResponse) => void) => void;
  start_game: (payload: { roomCode: string }) => void;
  submit_answer: (payload: SubmitAnswerPayload) => void;
  next_question: (payload: { roomCode: string }) => void;
}

export interface ServerToClientEvents {
  room_created: (payload: { roomCode: string }) => void;
  player_joined: (payload: { players: PublicPlayer[] }) => void;
  game_started: (payload: GameStartedPayload) => void;
  timer_tick: (payload: { remainingSeconds: number }) => void;
  question_ended: (payload: QuestionEndedPayload) => void;
  /** Extension beyond spec §8: the spec's Game Over phase (§4.5) needs a terminal event once
   * the host advances past the final question; question_ended alone can't distinguish "next
   * round coming" from "podium time" without this. */
  game_over: (payload: { leaderboard: LeaderboardEntry[] }) => void;
  error: (payload: { message: string }) => void;
}
