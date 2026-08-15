import type { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types/events";
import type { SocketData } from "../types/socket";
import { GameStateManager } from "../game/GameStateManager";
import { registerSocketHandlers } from "./handlers";

export function setupSockets(
  io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>,
): GameStateManager {
  const gameState = new GameStateManager(io);
  registerSocketHandlers(io, gameState);
  return gameState;
}
