import { useEffect, useState } from "react";
import { useSocket } from "../context/SocketContext";
import { useGame } from "../context/GameContext";
import QRViewer from "../components/QRViewer";
import CodeBlock from "../components/CodeBlock";
import Timer from "../components/Timer";
import Leaderboard from "../components/Leaderboard";
import Podium from "../components/Podium";
import type { Category, DifficultyFilter } from "../types";
import { OPTION_COLORS, OPTION_LABELS } from "../lib/optionStyles";

export default function HostPage() {
  const { socket } = useSocket();
  const game = useGame();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("MIXED");
  const [questionCount, setQuestionCount] = useState(10);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    socket.emit("get_categories", (list) => {
      setCategories(list);
      setCategoryIds((current) => (current.length > 0 ? current : list.length > 0 ? [list[0].id] : []));
    });
  }, [socket]);

  function toggleCategory(id: string) {
    setCategoryIds((current) =>
      current.includes(id) ? current.filter((c) => c !== id) : [...current, id],
    );
  }

  async function handleCreateRoom() {
    setSetupError(null);
    const response = await game.createRoom({ categoryIds, difficulty, questionCount });
    if (!response.ok) setSetupError(response.error ?? "Could not create the room.");
  }

  // Setup screen — before a room exists.
  if (!game.roomCode) {
    return (
      <div className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4">
        <h1 className="text-3xl font-bold">Create a new room</h1>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">Categories</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const selected = categoryIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCategory(c.id)}
                  aria-pressed={selected}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    selected
                      ? "bg-indigo-500 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">Difficulty</span>
          <select
            className="rounded-lg bg-slate-800 px-4 py-3 text-lg"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as DifficultyFilter)}
          >
            <option value="MIXED">Mixed</option>
            <option value="EASY">Beginner</option>
            <option value="MEDIUM">Intermediate</option>
            <option value="HARD">Advanced</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-slate-400">Number of questions</span>
          <select
            className="rounded-lg bg-slate-800 px-4 py-3 text-lg"
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
          >
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        {setupError && <p className="text-red-400">{setupError}</p>}

        <button
          onClick={handleCreateRoom}
          disabled={categoryIds.length === 0}
          className="rounded-xl bg-indigo-500 px-6 py-4 text-lg font-semibold text-white shadow-lg transition hover:bg-indigo-400 disabled:opacity-50"
        >
          Create room
        </button>
      </div>
    );
  }

  // Lobby — room exists, waiting for players.
  if (game.phase === "LOBBY") {
    return (
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-8 px-4 py-8">
        <QRViewer roomCode={game.roomCode} />
        <p className="text-xl text-slate-300">
          <span className="font-bold text-white">{game.players.length}</span> player(s) connected
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {game.players.map((p) => (
            <span key={p.id} className="rounded-full bg-slate-800 px-4 py-2 text-lg">
              {p.nickname}
            </span>
          ))}
        </div>
        <button
          onClick={() => game.startGame(game.roomCode!)}
          disabled={game.players.length === 0}
          className="rounded-xl bg-emerald-500 px-10 py-5 text-xl font-bold text-white shadow-lg transition hover:bg-emerald-400 disabled:opacity-50"
        >
          Start Game
        </button>
      </div>
    );
  }

  // Question phase.
  if (game.phase === "QUESTION" && game.currentQuestion) {
    const q = game.currentQuestion;
    return (
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-4 py-8">
        <div className="flex items-center justify-between text-slate-400">
          <span>
            Question {game.questionIndex + 1} of {game.totalQuestions}
          </span>
          <span className="uppercase tracking-widest">{q.difficulty}</span>
        </div>
        <h2 className="text-3xl font-bold">{q.title}</h2>
        {q.codeSnippet && <CodeBlock code={q.codeSnippet} language={q.language} />}
        <Timer remainingSeconds={game.remainingSeconds} totalSeconds={q.timeLimitSeconds} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {q.options.map((option, i) => (
            <div
              key={i}
              className={`flex items-center gap-4 rounded-xl px-6 py-5 text-xl font-semibold text-white shadow-lg ${OPTION_COLORS[i]}`}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-lg font-bold">
                {OPTION_LABELS[i]}
              </span>
              {option}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Answer reveal.
  if (game.phase === "REVEAL" && game.reveal && game.currentQuestion) {
    const { reveal } = game;
    const q = game.currentQuestion;
    const maxCount = Math.max(1, ...reveal.distribution.counts);
    return (
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-8">
        <h2 className="text-2xl font-bold">Correct answer</h2>
        <div
          className={`flex items-center gap-4 rounded-xl px-6 py-5 text-xl font-semibold text-white shadow-lg ${OPTION_COLORS[reveal.correctAnswerIndex]}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-lg font-bold">
            {OPTION_LABELS[reveal.correctAnswerIndex]}
          </span>
          {q.options[reveal.correctAnswerIndex]}
        </div>
        {reveal.explanation && <p className="rounded-lg bg-slate-800 p-4 text-slate-300">{reveal.explanation}</p>}

        <div className="space-y-2">
          {reveal.distribution.counts.map((count, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-6 font-mono">{OPTION_LABELS[i]}</span>
              <div className="h-6 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full ${OPTION_COLORS[i]}`}
                  style={{ width: `${(count / maxCount) * 100}%` }}
                />
              </div>
              <span className="w-8 text-right font-mono">{count}</span>
            </div>
          ))}
        </div>

        <h3 className="mt-4 text-xl font-bold">Leaderboard</h3>
        <Leaderboard entries={reveal.leaderboard} />

        <button
          onClick={() => game.nextQuestion(game.roomCode!)}
          className="mt-4 rounded-xl bg-indigo-500 px-8 py-4 text-lg font-bold text-white shadow-lg transition hover:bg-indigo-400"
        >
          {reveal.isLastQuestion ? "See final results" : "Next question"}
        </button>
      </div>
    );
  }

  // Game over.
  if (game.phase === "GAME_OVER" && game.gameOverLeaderboard) {
    return (
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-8 px-4 py-8">
        <h1 className="text-4xl font-extrabold">🏆 Game over!</h1>
        <Podium entries={game.gameOverLeaderboard} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-slate-400">Loading...</p>
    </div>
  );
}
