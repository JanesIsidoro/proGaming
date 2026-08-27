import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSocket } from "./SocketContext";
import type {
  CreateRoomPayload,
  JoinRoomPayload,
  JoinRoomResponse,
  PublicPlayer,
  PublicQuestion,
  QuestionEndedPayload,
  LeaderboardEntry,
  RejoinRoomPayload,
  RoomPhase,
} from "../types";

interface GameState {
  roomCode: string | null;
  phase: RoomPhase;
  players: PublicPlayer[];
  currentQuestion: PublicQuestion | null;
  questionIndex: number;
  totalQuestions: number;
  remainingSeconds: number | null;
  reveal: QuestionEndedPayload | null;
  gameOverLeaderboard: LeaderboardEntry[] | null;
  errorMessage: string | null;
}

const initialState: GameState = {
  roomCode: null,
  phase: "LOBBY",
  players: [],
  currentQuestion: null,
  questionIndex: -1,
  totalQuestions: 0,
  remainingSeconds: null,
  reveal: null,
  gameOverLeaderboard: null,
  errorMessage: null,
};

interface GameContextValue extends GameState {
  createRoom: (payload: CreateRoomPayload) => Promise<{ ok: boolean; error?: string; roomCode?: string }>;
  joinRoom: (payload: JoinRoomPayload) => Promise<JoinRoomResponse>;
  rejoinRoom: (payload: RejoinRoomPayload) => Promise<JoinRoomResponse>;
  startGame: (roomCode: string) => void;
  submitAnswer: (roomCode: string, optionIndex: number, timeSpent: number) => void;
  nextQuestion: (roomCode: string) => void;
  clearError: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

// Present only when this tab was opened by gamepoolhub's party-vote handoff
// (window.open(gameUrl + '?hubOrigin=...')). Used to report the created
// room's join URL back to the hub so voters can be auto-redirected without
// scanning a new QR code. Absent on a normal, direct visit.
const hubOrigin = new URLSearchParams(window.location.search).get("hubOrigin");

export function GameProvider({ children }: { children: ReactNode }) {
  const { socket } = useSocket();
  const [state, setState] = useState<GameState>(initialState);
  // "room_created" and the create_room ack can both fire for the same room —
  // guard so the hub only ever gets notified once.
  const hasNotifiedHubRef = useRef(false);

  useEffect(() => {
    const onRoomCreated = ({ roomCode }: { roomCode: string }) => {
      setState((s) => ({ ...s, roomCode, phase: "LOBBY" }));
    };
    const onPlayerJoined = ({ players }: { players: PublicPlayer[] }) => {
      setState((s) => ({ ...s, players }));
    };
    const onGameStarted = (payload: { currentQuestion: PublicQuestion; questionIndex: number; totalQuestions: number }) => {
      setState((s) => ({
        ...s,
        phase: "QUESTION",
        currentQuestion: payload.currentQuestion,
        questionIndex: payload.questionIndex,
        totalQuestions: payload.totalQuestions,
        reveal: null,
        remainingSeconds: payload.currentQuestion ? null : s.remainingSeconds,
      }));
    };
    const onTimerTick = ({ remainingSeconds }: { remainingSeconds: number }) => {
      setState((s) => ({ ...s, remainingSeconds }));
    };
    const onQuestionEnded = (payload: QuestionEndedPayload) => {
      setState((s) => ({ ...s, phase: "REVEAL", reveal: payload, players: applyLeaderboard(s.players, payload.leaderboard) }));
    };
    const onGameOver = (payload: { leaderboard: LeaderboardEntry[] }) => {
      setState((s) => ({ ...s, phase: "GAME_OVER", gameOverLeaderboard: payload.leaderboard }));
    };
    const onError = ({ message }: { message: string }) => {
      setState((s) => ({ ...s, errorMessage: message }));
    };

    socket.on("room_created", onRoomCreated);
    socket.on("player_joined", onPlayerJoined);
    socket.on("game_started", onGameStarted);
    socket.on("timer_tick", onTimerTick);
    socket.on("question_ended", onQuestionEnded);
    socket.on("game_over", onGameOver);
    socket.on("error", onError);

    return () => {
      socket.off("room_created", onRoomCreated);
      socket.off("player_joined", onPlayerJoined);
      socket.off("game_started", onGameStarted);
      socket.off("timer_tick", onTimerTick);
      socket.off("question_ended", onQuestionEnded);
      socket.off("game_over", onGameOver);
      socket.off("error", onError);
    };
  }, [socket]);

  const createRoom = useCallback(
    (payload: CreateRoomPayload) =>
      new Promise<{ ok: boolean; error?: string; roomCode?: string }>((resolve) => {
        socket.emit("create_room", payload, (response) => {
          if (response.ok && response.roomCode) {
            setState((s) => ({ ...s, roomCode: response.roomCode!, phase: "LOBBY" }));
            if (hubOrigin && !hasNotifiedHubRef.current) {
              hasNotifiedHubRef.current = true;
              window.opener?.postMessage(
                {
                  type: "GAMEPOOLHUB_ROOM_CREATED",
                  roomCode: response.roomCode,
                  joinUrl: `${window.location.origin}/join?room=${response.roomCode}`,
                },
                hubOrigin,
              );
            }
          }
          resolve(response);
        });
      }),
    [socket],
  );

  const joinRoom = useCallback(
    (payload: JoinRoomPayload) =>
      new Promise<JoinRoomResponse>((resolve) => {
        socket.emit("join_room", payload, (response) => {
          if (response.ok) {
            setState((s) => ({ ...s, roomCode: payload.roomCode, phase: (response.phase as RoomPhase) ?? "LOBBY" }));
          }
          resolve(response);
        });
      }),
    [socket],
  );

  const rejoinRoom = useCallback(
    (payload: RejoinRoomPayload) =>
      new Promise<JoinRoomResponse>((resolve) => {
        socket.emit("rejoin_room", payload, (response) => {
          if (response.ok) {
            setState((s) => ({
              ...s,
              roomCode: payload.roomCode,
              phase: (response.phase as RoomPhase) ?? s.phase,
              players: response.players ?? s.players,
              questionIndex: response.questionIndex ?? s.questionIndex,
              totalQuestions: response.totalQuestions ?? s.totalQuestions,
              currentQuestion: response.currentQuestion ?? s.currentQuestion,
              reveal: response.reveal ?? s.reveal,
              gameOverLeaderboard: response.gameOverLeaderboard ?? s.gameOverLeaderboard,
            }));
          }
          resolve(response);
        });
      }),
    [socket],
  );

  const startGame = useCallback((roomCode: string) => socket.emit("start_game", { roomCode }), [socket]);

  const submitAnswer = useCallback(
    (roomCode: string, optionIndex: number, timeSpent: number) =>
      socket.emit("submit_answer", { roomCode, optionIndex, timeSpent }),
    [socket],
  );

  const nextQuestion = useCallback((roomCode: string) => socket.emit("next_question", { roomCode }), [socket]);

  const clearError = useCallback(() => setState((s) => ({ ...s, errorMessage: null })), []);

  return (
    <GameContext.Provider
      value={{ ...state, createRoom, joinRoom, rejoinRoom, startGame, submitAnswer, nextQuestion, clearError }}
    >
      {children}
    </GameContext.Provider>
  );
}

function applyLeaderboard(players: PublicPlayer[], leaderboard: LeaderboardEntry[]): PublicPlayer[] {
  const scoreByPlayerId = new Map(leaderboard.map((entry) => [entry.playerId, entry.score]));
  return players.map((player) => ({
    ...player,
    score: scoreByPlayerId.get(player.id) ?? player.score,
  }));
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used within a GameProvider");
  return ctx;
}
