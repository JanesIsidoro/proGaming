import type { Server, Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types/events";
import { getCategories, getRandomQuestions } from "../services/QuestionService";
import { GameStateManager } from "../game/GameStateManager";
import type { SocketData } from "../types/socket";

type GameServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const VALID_DIFFICULTIES = new Set(["EASY", "MEDIUM", "HARD", "MIXED"]);
const MIN_QUESTIONS = 1;
const MAX_QUESTIONS = 50;

export function registerSocketHandlers(io: GameServer, gameState: GameStateManager): void {
  io.on("connection", (socket: GameSocket) => {
    socket.on("get_categories", async (callback) => {
      const categories = await getCategories();
      callback(categories);
    });

    socket.on("create_room", async (payload, callback) => {
      const { categoryIds, difficulty, questionCount } = payload ?? {};
      const hasValidCategories =
        Array.isArray(categoryIds) && categoryIds.length > 0 && categoryIds.every((id) => typeof id === "string" && id);
      if (!hasValidCategories || !VALID_DIFFICULTIES.has(difficulty) || !Number.isInteger(questionCount)) {
        callback({ ok: false, error: "Invalid parameters for creating the room." });
        return;
      }
      const clampedCount = Math.min(MAX_QUESTIONS, Math.max(MIN_QUESTIONS, questionCount));
      const questions = await getRandomQuestions(categoryIds, difficulty, clampedCount);
      if (questions.length === 0) {
        callback({ ok: false, error: "No questions found for those categories/difficulty." });
        return;
      }

      const room = gameState.createRoom({ hostSocketId: socket.id, categoryIds, difficulty, questions });
      socket.data.roomCode = room.code;
      socket.data.role = "host";
      socket.join(room.code);

      callback({ ok: true, roomCode: room.code });
      socket.emit("room_created", { roomCode: room.code });
    });

    socket.on("join_room", (payload, callback) => {
      const room = gameState.getRoom(payload?.roomCode ?? "");
      if (!room) {
        callback({ ok: false, error: "Room not found." });
        return;
      }
      const result = gameState.joinRoom(room, payload.nickname ?? "", socket.id);
      if (!result.ok || !result.player) {
        callback({ ok: false, error: result.error });
        return;
      }

      socket.data.roomCode = room.code;
      socket.data.role = "player";
      socket.data.playerId = result.player.id;
      socket.join(room.code);

      callback({
        ok: true,
        playerId: result.player.id,
        reconnectToken: result.player.reconnectToken,
        phase: room.phase,
      });
      io.to(room.code).emit("player_joined", { players: gameState.getPublicPlayers(room) });
    });

    socket.on("rejoin_room", (payload, callback) => {
      const room = gameState.getRoom(payload?.roomCode ?? "");
      if (!room) {
        callback({ ok: false, error: "Room not found." });
        return;
      }
      const result = gameState.reconnectPlayer(room, payload.playerId, payload.reconnectToken, socket.id);
      if (!result.ok || !result.player) {
        callback({ ok: false, error: result.error });
        return;
      }

      socket.data.roomCode = room.code;
      socket.data.role = "player";
      socket.data.playerId = result.player.id;
      socket.join(room.code);

      callback({
        ok: true,
        playerId: result.player.id,
        reconnectToken: result.player.reconnectToken,
        phase: room.phase,
        ...gameState.getResyncSnapshot(room),
      });
      io.to(room.code).emit("player_joined", { players: gameState.getPublicPlayers(room) });
    });

    socket.on("start_game", (payload) => {
      const room = gameState.getRoom(payload?.roomCode ?? "");
      if (!room) {
        socket.emit("error", { message: "Room not found." });
        return;
      }
      const result = gameState.startGame(room, socket.id);
      if (!result.ok) {
        socket.emit("error", { message: result.error ?? "Could not start the game." });
      }
    });

    socket.on("submit_answer", (payload) => {
      const room = gameState.getRoom(payload?.roomCode ?? "");
      if (!room) {
        socket.emit("error", { message: "Room not found." });
        return;
      }
      const result = gameState.submitAnswer(room, socket.id, payload.optionIndex);
      if (!result.ok) {
        socket.emit("error", { message: result.error ?? "Could not record your answer." });
      }
    });

    socket.on("next_question", (payload) => {
      const room = gameState.getRoom(payload?.roomCode ?? "");
      if (!room) {
        socket.emit("error", { message: "Room not found." });
        return;
      }
      const result = gameState.nextQuestion(room, socket.id);
      if (!result.ok) {
        socket.emit("error", { message: result.error ?? "Could not advance the game." });
      }
    });

    socket.on("disconnect", () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = gameState.getRoom(roomCode);
      if (!room) return;

      if (socket.data.role === "player") {
        const player = gameState.markDisconnected(room, socket.id);
        if (player) {
          io.to(room.code).emit("player_joined", { players: gameState.getPublicPlayers(room) });
        }
      }
    });
  });
}
