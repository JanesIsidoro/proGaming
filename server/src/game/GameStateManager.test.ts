import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Question } from "@shared/types/question";
import { GameStateManager } from "./GameStateManager";
import type { Room } from "./types";

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: overrides.id ?? `q-${Math.random()}`,
    title: "What does this print?",
    codeSnippet: "console.log(1)",
    language: "javascript",
    difficulty: "EASY",
    options: ["A", "B", "C", "D"],
    correctOptionIndex: 0,
    timeLimitSeconds: 20,
    explanation: "Because.",
    categoryId: "cat-1",
    ...overrides,
  };
}

function makeFakeIo() {
  return { to: () => ({ emit: () => {} }) } as unknown as ConstructorParameters<typeof GameStateManager>[0];
}

describe("GameStateManager", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("generates unique room codes", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const codes = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const room = gameState.createRoom({
        hostSocketId: `host-${i}`,
        categoryIds: ["cat-1"],
        difficulty: "MIXED",
        questions: [makeQuestion()],
      });
      expect(room.code).toMatch(/^\d{6}$/);
      codes.add(room.code);
    }
    expect(codes.size).toBe(25);
  });

  it("rejects joins once the room has left LOBBY", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion()],
    });
    gameState.startGame(room, "host-1");

    const result = gameState.joinRoom(room, "Ana", "socket-late");
    expect(result.ok).toBe(false);
  });

  it("rejects duplicate nicknames (case-insensitive) in the same room", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion()],
    });
    expect(gameState.joinRoom(room, "Ana", "socket-1").ok).toBe(true);
    const dup = gameState.joinRoom(room, "ana", "socket-2");
    expect(dup.ok).toBe(false);
  });

  it("only allows the host to start or advance the game", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion(), makeQuestion()],
    });

    const startedByImpostor = gameState.startGame(room, "not-the-host");
    expect(startedByImpostor.ok).toBe(false);
    expect(room.phase).toBe("LOBBY");

    const started = gameState.startGame(room, "host-1");
    expect(started.ok).toBe(true);
    expect(room.phase).toBe("QUESTION");
  });

  it("scores a correct instant answer and moves to REVEAL once everyone has answered", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion({ timeLimitSeconds: 20, correctOptionIndex: 2 })],
    });
    gameState.joinRoom(room, "Ana", "socket-1");
    gameState.startGame(room, "host-1");

    const result = gameState.submitAnswer(room, "socket-1", 2);
    expect(result.ok).toBe(true);
    expect(room.phase).toBe("REVEAL");

    const player = [...room.players.values()][0];
    expect(player.totalScore).toBe(1000);
  });

  it("rejects a second answer from the same player for the same question", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion(), makeQuestion()],
    });
    gameState.joinRoom(room, "Ana", "socket-1");
    gameState.joinRoom(room, "Beto", "socket-2");
    gameState.startGame(room, "host-1");

    gameState.submitAnswer(room, "socket-1", 0);
    const secondAttempt = gameState.submitAnswer(room, "socket-1", 1);
    expect(secondAttempt.ok).toBe(false);
  });

  it("advances through all questions and ends the game on the last one, never looping back", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room: Room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion(), makeQuestion()],
    });
    gameState.joinRoom(room, "Ana", "socket-1");
    gameState.startGame(room, "host-1");
    gameState.submitAnswer(room, "socket-1", 0);
    expect(room.phase).toBe("REVEAL");

    const advance1 = gameState.nextQuestion(room, "host-1");
    expect(advance1.ok).toBe(true);
    expect(room.phase).toBe("QUESTION");
    expect(room.currentQuestionIndex).toBe(1);

    gameState.submitAnswer(room, "socket-1", 0);
    expect(room.phase).toBe("REVEAL");

    const advance2 = gameState.nextQuestion(room, "host-1");
    expect(advance2.ok).toBe(true);
    expect(room.phase).toBe("GAME_OVER");
  });

  it("keeps a disconnected player's score and marks them reconnectable", () => {
    const gameState = new GameStateManager(makeFakeIo());
    const room = gameState.createRoom({
      hostSocketId: "host-1",
      categoryIds: ["cat-1"],
      difficulty: "MIXED",
      questions: [makeQuestion()],
    });
    const { player } = gameState.joinRoom(room, "Ana", "socket-1");
    gameState.startGame(room, "host-1");
    gameState.submitAnswer(room, "socket-1", 0);

    gameState.markDisconnected(room, "socket-1");
    expect(player!.connected).toBe(false);
    expect(player!.totalScore).toBe(1000);

    const reconnect = gameState.reconnectPlayer(room, player!.id, player!.reconnectToken, "socket-1-new");
    expect(reconnect.ok).toBe(true);
    expect(player!.connected).toBe(true);
    expect(player!.totalScore).toBe(1000);
  });
});
