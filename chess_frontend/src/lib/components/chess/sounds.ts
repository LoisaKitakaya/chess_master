/** Lightweight Web Audio synthesizer for crisp chess sound effects (zero asset bloat). */

export type ChessSoundKind =
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "gameStart"
  | "gameOver";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
): void {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playChessSound(kind: ChessSoundKind, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (kind) {
      case "move":
        playTone(ctx, 260, 0.065, "triangle", 0.14);
        break;
      case "capture":
        playTone(ctx, 180, 0.08, "sawtooth", 0.16);
        playTone(ctx, 120, 0.06, "triangle", 0.14, 0.02);
        break;
      case "castle":
        playTone(ctx, 260, 0.05, "triangle", 0.12, 0);
        playTone(ctx, 320, 0.06, "triangle", 0.13, 0.065);
        break;
      case "check":
        playTone(ctx, 520, 0.11, "sine", 0.16, 0);
        playTone(ctx, 660, 0.12, "sine", 0.14, 0.06);
        break;
      case "gameStart":
        playTone(ctx, 392, 0.09, "sine", 0.12, 0);
        playTone(ctx, 523, 0.14, "sine", 0.13, 0.09);
        break;
      case "gameOver":
        playTone(ctx, 440, 0.12, "sine", 0.14, 0);
        playTone(ctx, 349, 0.14, "sine", 0.13, 0.12);
        playTone(ctx, 294, 0.22, "sine", 0.12, 0.24);
        break;
    }
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

export function soundKindFromSan(san: string | undefined): ChessSoundKind {
  if (!san) return "move";
  if (san.includes("+") || san.includes("#")) return "check";
  if (san.startsWith("O-O")) return "castle";
  if (san.includes("x")) return "capture";
  return "move";
}
