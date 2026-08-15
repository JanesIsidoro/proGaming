import type { LeaderboardEntry } from "../types";

const PODIUM_STYLES = [
  { order: "sm:order-2", height: "h-40", medal: "🥇", ring: "ring-4 ring-yellow-400" },
  { order: "sm:order-1", height: "h-28", medal: "🥈", ring: "ring-4 ring-slate-300" },
  { order: "sm:order-3", height: "h-20", medal: "🥉", ring: "ring-4 ring-amber-600" },
];

export default function Podium({ entries }: { entries: LeaderboardEntry[] }) {
  const top3 = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="w-full max-w-3xl">
      <div className="flex flex-col items-end justify-center gap-4 sm:flex-row">
        {top3.map((entry, i) => {
          const style = PODIUM_STYLES[i];
          return (
            <div key={entry.playerId} className={`flex flex-col items-center ${style.order}`}>
              <div className="mb-2 text-4xl">{style.medal}</div>
              <div className={`rounded-full bg-slate-800 p-2 ${style.ring}`}>
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-500 text-xl font-bold">
                  {entry.nickname.slice(0, 2).toUpperCase()}
                </div>
              </div>
              <p className="mt-2 max-w-[8rem] truncate text-center font-semibold">{entry.nickname}</p>
              <p className="font-mono text-sm text-slate-400">{entry.score} pts</p>
              <div className={`mt-2 w-24 rounded-t-lg bg-slate-700 ${style.height}`} />
            </div>
          );
        })}
      </div>

      {rest.length > 0 && (
        <ol className="mx-auto mt-8 w-full max-w-md space-y-1">
          {rest.map((entry) => (
            <li key={entry.playerId} className="flex justify-between rounded-lg bg-slate-800/60 px-4 py-2 text-sm">
              <span>
                #{entry.rank} {entry.nickname}
              </span>
              <span className="font-mono">{entry.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
