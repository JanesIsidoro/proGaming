export type { Category, Difficulty, PublicQuestion, Question } from "@shared/types/question";
export type {
  AnswerDistribution,
  DifficultyFilter,
  LeaderboardEntry,
  PublicPlayer,
  RoomPhase,
} from "@shared/types/room";
export type {
  ClientToServerEvents,
  CreateRoomPayload,
  GameStartedPayload,
  JoinRoomPayload,
  JoinRoomResponse,
  QuestionEndedPayload,
  RejoinRoomPayload,
  ServerToClientEvents,
  SubmitAnswerPayload,
} from "@shared/types/events";

export type ConnectionState = "connecting" | "connected" | "disconnected" | "reconnecting";
