import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGame } from "../context/GameContext";
import { loadSession, saveSession } from "../lib/reconnect";

export default function PlayerJoin() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const game = useGame();

  const [roomCode, setRoomCode] = useState(searchParams.get("room") ?? "");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const room = searchParams.get("room");
    if (!room) {
      setCheckingSession(false);
      return;
    }
    const session = loadSession(room);
    if (!session) {
      setCheckingSession(false);
      return;
    }
    game
      .rejoinRoom({ roomCode: room, playerId: session.playerId, reconnectToken: session.reconnectToken })
      .then((response) => {
        if (response.ok) {
          navigate(`/play?room=${room}`);
        } else {
          setCheckingSession(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function handleJoin() {
    setError(null);
    const trimmedRoom = roomCode.trim();
    const trimmedNickname = nickname.trim();
    if (!trimmedRoom || !trimmedNickname) {
      setError("Enter the room PIN and your nickname.");
      return;
    }
    const response = await game.joinRoom({ roomCode: trimmedRoom, nickname: trimmedNickname });
    if (!response.ok || !response.playerId || !response.reconnectToken) {
      setError(response.error ?? "Could not join the room.");
      return;
    }
    saveSession(trimmedRoom, {
      playerId: response.playerId,
      reconnectToken: response.reconnectToken,
      nickname: trimmedNickname,
    });
    navigate(`/play?room=${trimmedRoom}`);
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-slate-400">Reconnecting...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-sm flex-col justify-center gap-6 px-6 py-8">
      <h1 className="text-center text-3xl font-extrabold">Join room</h1>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-slate-400">Room PIN</span>
        <input
          inputMode="numeric"
          maxLength={6}
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value)}
          className="rounded-xl bg-slate-800 px-4 py-4 text-center text-2xl font-mono tracking-widest"
          placeholder="000000"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-slate-400">Nickname</span>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={20}
          className="rounded-xl bg-slate-800 px-4 py-4 text-xl"
          placeholder="Your nickname"
        />
      </label>

      {error && <p className="text-center text-red-400">{error}</p>}

      <button
        onClick={handleJoin}
        className="rounded-xl bg-emerald-500 px-6 py-5 text-xl font-bold text-white shadow-lg transition hover:bg-emerald-400"
      >
        Join
      </button>
    </div>
  );
}
