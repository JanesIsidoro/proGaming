import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 text-center">
      <div>
        <h1 className="text-5xl font-extrabold tracking-tight">CodeQuiz</h1>
        <p className="mt-2 text-slate-400">Real-time coding challenges, Kahoot-style.</p>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row">
        <Link
          to="/host"
          className="rounded-xl bg-indigo-500 px-8 py-4 text-lg font-semibold text-white shadow-lg transition hover:bg-indigo-400"
        >
          I'm the Host (projector)
        </Link>
        <Link
          to="/join"
          className="rounded-xl bg-emerald-500 px-8 py-4 text-lg font-semibold text-white shadow-lg transition hover:bg-emerald-400"
        >
          Join as a Player
        </Link>
      </div>
    </div>
  );
}
