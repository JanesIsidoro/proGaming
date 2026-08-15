import { OPTION_COLORS, OPTION_LABELS } from "../lib/optionStyles";

interface PlayerButtonsProps {
  optionCount: number;
  disabled: boolean;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
}

export default function PlayerButtons({ optionCount, disabled, selectedIndex, onSelect }: PlayerButtonsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {Array.from({ length: optionCount }).map((_, i) => (
        <button
          key={i}
          disabled={disabled}
          onClick={() => onSelect(i)}
          className={`flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-2xl text-3xl font-black text-white shadow-lg transition active:scale-95 disabled:opacity-40 ${OPTION_COLORS[i]} ${
            selectedIndex === i ? "ring-4 ring-white" : ""
          }`}
        >
          {OPTION_LABELS[i]}
        </button>
      ))}
    </div>
  );
}
