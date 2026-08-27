import { randomUUID } from "node:crypto";
import type { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types/events";
import type { Question, PublicQuestion } from "@shared/types/question";
import { toPublicQuestion } from "@shared/types/question";
import type { AnswerDistribution, DifficultyFilter, LeaderboardEntry, PublicPlayer } from "@shared/types/room";
import { calculateScore } from "./scoring";
import { ANSWER_GRACE_MS, ROOM_CLEANUP_DELAY_MS, TIMER_TICK_INTERVAL_MS } from "./types";
import type { Player, Room } from "./types";
import type { SocketData } from "../types/socket";

type GameServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface CreateRoomInput {
  hostSocketId: string;
  categoryIds: string[];
  difficulty: DifficultyFilter;
  questions: Question[];
}

export interface JoinResult {
  ok: boolean;
  error?: string;
  player?: Player;
}

export class GameStateManager {
  private rooms = new Map<string, Room>();

  constructor(private io: GameServer) {}

  private generateRoomCode(): string {
    let code: string;
    do {
      code = String(Math.floor(100000 + Math.random() * 900000));
    } while (this.rooms.has(code));
    return code;
  }

  createRoom({ hostSocketId, categoryIds, difficulty, questions }: CreateRoomInput): Room {
    const room: Room = {
      code: this.generateRoomCode(),
      hostSocketId,
      hostReconnectToken: randomUUID(),
      createdAt: Date.now(),
      categoryIds,
      difficulty,
      questions,
      currentQuestionIndex: -1,
      phase: "LOBBY",
      questionStartedAt: null,
      players: new Map(),
      timerHandle: null,
      cleanupHandle: null,
    };
    this.rooms.set(room.code, room);
    return room;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  removeRoom(code: string): void {
    const room = this.rooms.get(code);
    if (room?.timerHandle) clearInterval(room.timerHandle);
    if (room?.cleanupHandle) clearTimeout(room.cleanupHandle);
    this.rooms.delete(code);
  }

  scheduleCleanup(room: Room): void {
    if (room.cleanupHandle) clearTimeout(room.cleanupHandle);
    room.cleanupHandle = setTimeout(() => this.removeRoom(room.code), ROOM_CLEANUP_DELAY_MS);
  }

  findPlayerBySocketId(room: Room, socketId: string): Player | undefined {
    for (const player of room.players.values()) {
      if (player.socketId === socketId) return player;
    }
    return undefined;
  }

  isHost(room: Room, socketId: string): boolean {
    return room.hostSocketId === socketId;
  }

  joinRoom(room: Room, nickname: string, socketId: string): JoinResult {
    const trimmed = nickname.trim();
    if (!trimmed) return { ok: false, error: "Nickname cannot be empty." };
    if (room.phase !== "LOBBY") {
      return { ok: false, error: "The game has already started. You can't join now." };
    }
    const nicknameTaken = [...room.players.values()].some(
      (p) => p.nickname.toLowerCase() === trimmed.toLowerCase(),
    );
    if (nicknameTaken) return { ok: false, error: "That nickname is already taken in this room." };

    const player: Player = {
      id: randomUUID(),
      nickname: trimmed,
      socketId,
      connected: true,
      totalScore: 0,
      reconnectToken: randomUUID(),
      answers: new Map(),
    };
    room.players.set(player.id, player);
    return { ok: true, player };
  }

  reconnectPlayer(room: Room, playerId: string, reconnectToken: string, socketId: string): JoinResult {
    const player = room.players.get(playerId);
    if (!player || player.reconnectToken !== reconnectToken) {
      return { ok: false, error: "Invalid or expired session. Please join again." };
    }
    player.socketId = socketId;
    player.connected = true;
    return { ok: true, player };
  }

  markDisconnected(room: Room, socketId: string): Player | undefined {
    const player = this.findPlayerBySocketId(room, socketId);
    if (player) {
      player.connected = false;
      player.socketId = null;
    }
    return player;
  }

  getPublicPlayers(room: Room): PublicPlayer[] {
    return [...room.players.values()].map((p) => ({
      id: p.id,
      nickname: p.nickname,
      connected: p.connected,
      score: p.totalScore,
    }));
  }

  private currentQuestion(room: Room): Question {
    return room.questions[room.currentQuestionIndex];
  }

  getPublicCurrentQuestion(room: Room): PublicQuestion {
    return toPublicQuestion(this.currentQuestion(room));
  }

  /** Snapshot of whatever the current phase needs to render, for a client resyncing after
   * losing in-memory state (e.g. rejoin_room after a hard refresh) — see spec §10.3. */
  getResyncSnapshot(room: Room) {
    const base = {
      players: this.getPublicPlayers(room),
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.questions.length,
    };

    if (room.phase === "QUESTION") {
      return { ...base, currentQuestion: this.getPublicCurrentQuestion(room) };
    }
    if (room.phase === "REVEAL" || room.phase === "LEADERBOARD") {
      const question = this.currentQuestion(room);
      return {
        ...base,
        currentQuestion: this.getPublicCurrentQuestion(room),
        reveal: {
          correctAnswerIndex: question.correctOptionIndex,
          explanation: question.explanation,
          leaderboard: this.computeLeaderboard(room),
          distribution: this.computeDistribution(room),
          isLastQuestion: room.currentQuestionIndex === room.questions.length - 1,
        },
      };
    }
    if (room.phase === "GAME_OVER") {
      return { ...base, gameOverLeaderboard: this.computeLeaderboard(room) };
    }
    return base;
  }

  startGame(room: Room, requesterSocketId: string): { ok: boolean; error?: string } {
    if (!this.isHost(room, requesterSocketId)) return { ok: false, error: "Only the host can start the game." };
    if (room.phase !== "LOBBY") return { ok: false, error: "The game has already started." };
    if (room.questions.length === 0) return { ok: false, error: "No questions available for this room." };

    room.currentQuestionIndex = 0;
    this.beginQuestion(room);
    return { ok: true };
  }

  private beginQuestion(room: Room): void {
    room.phase = "QUESTION";
    room.questionStartedAt = Date.now();
    this.startTimer(room);

    this.io.to(room.code).emit("game_started", {
      currentQuestion: this.getPublicCurrentQuestion(room),
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.questions.length,
    });
  }

  private startTimer(room: Room): void {
    if (room.timerHandle) clearInterval(room.timerHandle);
    const question = this.currentQuestion(room);
    const endsAt = (room.questionStartedAt ?? Date.now()) + question.timeLimitSeconds * 1000;

    room.timerHandle = setInterval(() => {
      const remainingSeconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      this.io.to(room.code).emit("timer_tick", { remainingSeconds });

      if (remainingSeconds <= 0 || this.allConnectedPlayersAnswered(room)) {
        this.endQuestion(room);
      }
    }, TIMER_TICK_INTERVAL_MS);
  }

  private allConnectedPlayersAnswered(room: Room): boolean {
    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) return false;
    return connectedPlayers.every((p) => p.answers.has(room.currentQuestionIndex));
  }

  submitAnswer(
    room: Room,
    socketId: string,
    optionIndex: number,
  ): { ok: boolean; error?: string } {
    if (room.phase !== "QUESTION") return { ok: false, error: "It's not time to answer right now." };
    const player = this.findPlayerBySocketId(room, socketId);
    if (!player) return { ok: false, error: "Player not found in this room." };
    if (player.answers.has(room.currentQuestionIndex)) {
      return { ok: false, error: "You've already answered this question." };
    }

    const question = this.currentQuestion(room);
    const timeSpentMs = Date.now() - (room.questionStartedAt ?? Date.now());
    const withinTimeLimit = timeSpentMs <= question.timeLimitSeconds * 1000 + ANSWER_GRACE_MS;
    const correct = withinTimeLimit && optionIndex === question.correctOptionIndex;
    const pointsAwarded = calculateScore({
      correct,
      timeSpentMs,
      timeLimitSeconds: question.timeLimitSeconds,
    });

    player.answers.set(room.currentQuestionIndex, { optionIndex, timeSpentMs, correct, pointsAwarded });
    player.totalScore += pointsAwarded;

    if (this.allConnectedPlayersAnswered(room)) {
      this.endQuestion(room);
    }
    return { ok: true };
  }

  private computeDistribution(room: Room): AnswerDistribution {
    const question = this.currentQuestion(room);
    const counts = new Array(question.options.length).fill(0) as number[];
    let totalAnswers = 0;
    for (const player of room.players.values()) {
      const answer = player.answers.get(room.currentQuestionIndex);
      if (answer) {
        counts[answer.optionIndex] = (counts[answer.optionIndex] ?? 0) + 1;
        totalAnswers += 1;
      }
    }
    return { counts, totalAnswers };
  }

  private computeLeaderboard(room: Room): LeaderboardEntry[] {
    const entries = [...room.players.values()].map((player) => {
      const answer = player.answers.get(room.currentQuestionIndex);
      return {
        playerId: player.id,
        nickname: player.nickname,
        score: player.totalScore,
        scoreDelta: answer?.pointsAwarded ?? 0,
        correct: answer?.correct ?? false,
        rank: 0,
      };
    });
    entries.sort((a, b) => b.score - a.score);
    entries.forEach((entry, index) => {
      entry.rank = index + 1;
    });
    return entries;
  }

  private endQuestion(room: Room): void {
    if (room.timerHandle) {
      clearInterval(room.timerHandle);
      room.timerHandle = null;
    }
    room.phase = "REVEAL";

    const question = this.currentQuestion(room);
    const isLastQuestion = room.currentQuestionIndex === room.questions.length - 1;

    this.io.to(room.code).emit("question_ended", {
      correctAnswerIndex: question.correctOptionIndex,
      explanation: question.explanation,
      leaderboard: this.computeLeaderboard(room),
      distribution: this.computeDistribution(room),
      isLastQuestion,
    });
  }

  nextQuestion(room: Room, requesterSocketId: string): { ok: boolean; error?: string } {
    if (!this.isHost(room, requesterSocketId)) return { ok: false, error: "Only the host can advance the game." };
    if (room.phase !== "REVEAL" && room.phase !== "LEADERBOARD") {
      return { ok: false, error: "Can't advance right now." };
    }

    const isLastQuestion = room.currentQuestionIndex >= room.questions.length - 1;
    if (isLastQuestion) {
      room.phase = "GAME_OVER";
      this.io.to(room.code).emit("game_over", { leaderboard: this.computeLeaderboard(room) });
      this.scheduleCleanup(room);
      return { ok: true };
    }

    room.currentQuestionIndex += 1;
    this.beginQuestion(room);
    return { ok: true };
  }
}
