import { createEffect, createSignal, onCleanup, type Component } from "solid-js";

interface ChessClockProps {
  remainingMs: number;
  serverTsMs: number;
  active: boolean;
  onFlagged?: () => void;
}

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (clamped < 20_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const ChessClock: Component<ChessClockProps> = (props) => {
  const [displayMs, setDisplayMs] = createSignal(props.remainingMs);
  let flaggedEmitted = false;

  createEffect(() => {
    const baseMs = props.remainingMs;
    const isActive = props.active;
    const receivedAt = Date.now();
    flaggedEmitted = false;
    setDisplayMs(baseMs);

    if (!isActive) return;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - receivedAt;
      const next = Math.max(0, baseMs - elapsed);
      setDisplayMs(next);
      if (next <= 0 && !flaggedEmitted) {
        flaggedEmitted = true;
        props.onFlagged?.();
      }
    }, 100);

    onCleanup(() => window.clearInterval(timer));
  });

  const isLow = () => displayMs() < 20_000;

  return (
    <div
      class={`font-mono text-lg sm:text-xl font-bold px-3 py-1.5 rounded-lg min-w-[5.5rem] text-center transition-colors ${
        props.active
          ? isLow()
            ? "bg-error text-error-content animate-pulse"
            : "bg-primary text-primary-content shadow-md"
          : "bg-base-300 text-base-content/70"
      }`}
    >
      {formatClock(displayMs())}
    </div>
  );
};

export default ChessClock;
