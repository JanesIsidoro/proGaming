import type { LeaderboardEntry } from "../types";

export default function Leaderboard({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <ol className="mx-auto w-full max-w-2xl space-y-2">
      {entries.map((entry) => (
        <li
          key={entry.playerId}
          className="flex items-center justify-between rounded-xl bg-slate-800 px-5 py-3 shadow"
        >
          <div className="flex items-center gap-4">
            <span className="w-8 text-center font-mono text-lg font-bold text-slate-400">#{entry.rank}</span>
            <span className="text-lg font-semibold">{entry.nickname}</span>
          </div>
          <div className="flex items-center gap-3">
            {entry.scoreDelta > 0 && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-sm font-medium text-emerald-400">
                +{entry.scoreDelta}
              </span>
            )}
            <span className="font-mono text-xl font-bold">{entry.score}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
