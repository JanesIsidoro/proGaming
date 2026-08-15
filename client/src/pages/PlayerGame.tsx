import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGame } from "../context/GameContext";
import PlayerButtons from "../components/PlayerButtons";
import { loadSession } from "../lib/reconnect";
import { OPTION_LABELS } from "../lib/optionStyles";

export default function PlayerGame() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const game = useGame();

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  const questionStartedAtRef = useRef<number>(Date.now());

  const roomCode = game.roomCode;
  const playerId = roomCode ? loadSession(roomCode)?.playerId : null;

  // A hard refresh resets in-memory context state (roomCode becomes null) even though the
  // socket/session may still be valid — recover via rejoin_room using the room in the URL
  // (spec §10.3) before giving up and sending the player back to the manual join form.
  useEffect(() => {
    if (roomCode) return;
    const urlRoom = searchParams.get("room");
    if (!urlRoom) {
      navigate("/join");
      return;
    }
    const session = loadSession(urlRoom);
    if (!session) {
      navigate(`/join?room=${urlRoom}`);
      return;
    }
    setRejoining(true);
    game
      .rejoinRoom({ roomCode: urlRoom, playerId: session.playerId, reconnectToken: session.reconnectToken })
      .then((response) => {
        if (!response.ok) navigate(`/join?room=${urlRoom}`);
        setRejoining(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode]);

  useEffect(() => {
    setSelectedIndex(null);
    setHasAnswered(false);
    questionStartedAtRef.current = Date.now();
  }, [game.questionIndex]);

  if (!roomCode) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <p className="text-slate-400">{rejoining ? "Reconnecting..." : "Loading..."}</p>
      </div>
    );
  }

  function handleSelect(index: number) {
    if (hasAnswered || !roomCode) return;
    const timeSpent = Date.now() - questionStartedAtRef.current;
    setSelectedIndex(index);
    setHasAnswered(true);
    game.submitAnswer(roomCode, index, timeSpent);
  }

  if (game.phase === "LOBBY") {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-2xl font-bold">You're in the room!</p>
        <p className="text-slate-400">Waiting for the host to start the game...</p>
      </div>
    );
  }

  if (game.phase === "QUESTION" && game.currentQuestion) {
    return (
      <div className="flex min-h-[100dvh] flex-col justify-between gap-4 px-4 py-6">
        <div className="text-center text-sm text-slate-400">
          Question {game.questionIndex + 1} of {game.totalQuestions}
        </div>

        {hasAnswered ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="text-5xl">✅</div>
            <p className="text-xl font-semibold">Answer submitted!</p>
            <p className="text-slate-400">Waiting for the round to end...</p>
          </div>
        ) : (
          <div className="flex w-full flex-1 flex-col items-stretch justify-end pb-4">
            <PlayerButtons
              optionCount={game.currentQuestion.options.length}
              disabled={hasAnswered}
              selectedIndex={selectedIndex}
              onSelect={handleSelect}
            />
          </div>
        )}
      </div>
    );
  }

  if (game.phase === "REVEAL" && game.reveal) {
    const myEntry = game.reveal.leaderboard.find((e) => e.playerId === playerId);
    const wasCorrect = myEntry?.correct ?? false;
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="text-6xl">{wasCorrect ? "🎉" : "❌"}</div>
        <p className="text-2xl font-bold">{wasCorrect ? "Correct!" : "Incorrect"}</p>
        {!wasCorrect && (
          <p className="text-slate-400">
            Correct answer: {OPTION_LABELS[game.reveal.correctAnswerIndex]}
          </p>
        )}
        {myEntry && <p className="text-lg text-emerald-400">+{myEntry.scoreDelta} points</p>}
        {myEntry && (
          <p className="text-slate-400">
            Total: <span className="font-mono font-bold text-white">{myEntry.score}</span> · #{myEntry.rank} place
          </p>
        )}
      </div>
    );
  }

  if (game.phase === "GAME_OVER" && game.gameOverLeaderboard) {
    const myEntry = game.gameOverLeaderboard.find((e) => e.playerId === playerId);
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="text-6xl">🏆</div>
        <p className="text-2xl font-bold">Game over!</p>
        {myEntry && (
          <>
            <p className="text-lg">
              You finished in <span className="font-bold">#{myEntry.rank}</span>
            </p>
            <p className="font-mono text-3xl font-black">{myEntry.score} pts</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center">
      <p className="text-slate-400">Loading...</p>
    </div>
  );
}
