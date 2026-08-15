export default function Timer({ remainingSeconds, totalSeconds }: { remainingSeconds: number | null; totalSeconds: number }) {
  const seconds = remainingSeconds ?? totalSeconds;
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (seconds / totalSeconds) * 100)) : 0;
  const isUrgent = seconds <= 5;

  return (
    <div className="w-full max-w-2xl">
      <div className="flex items-center justify-between text-sm font-medium text-slate-400">
        <span>Time remaining</span>
        <span className={isUrgent ? "text-red-400" : "text-slate-200"}>{seconds}s</span>
      </div>
      <div className="mt-1 h-4 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${
            isUrgent ? "bg-red-500" : "bg-indigo-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
