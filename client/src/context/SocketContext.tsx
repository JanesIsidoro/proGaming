import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ConnectionState, ServerToClientEvents } from "../types";

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

interface SocketContextValue {
  socket: GameSocket;
  connectionState: ConnectionState;
}

const SocketContext = createContext<SocketContextValue | null>(null);

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? "http://localhost:4000";

// Created once at module scope (not via useMemo) so the connection survives React 18
// StrictMode's dev-only double-invocation of render/effects — this socket lives for the
// whole app session, so there is nothing to recreate per SocketProvider mount.
const socket: GameSocket = io(BACKEND_URL, {
  autoConnect: true,
  reconnection: true,
});

export function SocketProvider({ children }: { children: ReactNode }) {
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    socket.connected ? "connected" : "connecting",
  );

  useEffect(() => {
    const handleConnect = () => setConnectionState("connected");
    const handleDisconnect = () => setConnectionState("disconnected");
    const handleReconnectAttempt = () => setConnectionState("reconnecting");

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.io.on("reconnect_attempt", handleReconnectAttempt);

    // The socket may have already connected between the initial render (which set the
    // starting state) and this effect subscribing — re-sync here so that race never leaves
    // connectionState stuck on "connecting" forever.
    if (socket.connected) setConnectionState("connected");

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.io.off("reconnect_attempt", handleReconnectAttempt);
    };
  }, []);

  return <SocketContext.Provider value={{ socket, connectionState }}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within a SocketProvider");
  return ctx;
}
