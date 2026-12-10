import { createMemo, For, Show, type Component } from "solid-js";
import type { PieceColor } from "../../types/realtime";

interface CapturedPiecesProps {
  fen: string;
  perspective: PieceColor;
}

const STARTING_COUNTS: Record<string, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

const WHITE_GLYPHS: Record<string, string> = {
  q: "♕",
  r: "♖",
  b: "♗",
  n: "♘",
  p: "♙",
};

const BLACK_GLYPHS: Record<string, string> = {
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
};

const ORDER = ["q", "r", "b", "n", "p"] as const;

const CapturedPieces: Component<CapturedPiecesProps> = (props) => {
  const analysis = createMemo(() => {
    const boardPart = props.fen.split(" ")[0] ?? "";
    const whitePresent: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    const blackPresent: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

    for (const ch of boardPart) {
      const lower = ch.toLowerCase();
      if (!(lower in STARTING_COUNTS)) continue;
      if (ch === lower) {
        blackPresent[lower] = (blackPresent[lower] ?? 0) + 1;
      } else {
        whitePresent[lower] = (whitePresent[lower] ?? 0) + 1;
      }
    }

    let whiteMaterial = 0;
    let blackMaterial = 0;
    for (const piece of ORDER) {
      whiteMaterial += (whitePresent[piece] ?? 0) * PIECE_VALUES[piece];
      blackMaterial += (blackPresent[piece] ?? 0) * PIECE_VALUES[piece];
    }

    // Pieces captured BY `perspective` are missing opponent pieces
    const capturedGlyphs: string[] = [];
    const opponentPresent =
      props.perspective === "white" ? blackPresent : whitePresent;
    const glyphMap = props.perspective === "white" ? BLACK_GLYPHS : WHITE_GLYPHS;

    for (const piece of ORDER) {
      const missing = Math.max(
        0,
        (STARTING_COUNTS[piece] ?? 0) - (opponentPresent[piece] ?? 0)
      );
      for (let i = 0; i < missing; i += 1) {
        capturedGlyphs.push(glyphMap[piece] ?? "");
      }
    }

    const diff =
      props.perspective === "white"
        ? whiteMaterial - blackMaterial
        : blackMaterial - whiteMaterial;

    return { capturedGlyphs, diff };
  });

  return (
    <div class="flex items-center gap-1 min-h-5 text-sm leading-none select-none">
      <div class="flex items-center -space-x-1 text-base-content/80">
        <For each={analysis().capturedGlyphs}>
          {(glyph) => <span>{glyph}</span>}
        </For>
      </div>
      <Show when={analysis().diff > 0}>
        <span class="text-xs font-semibold text-base-content/70 ml-1">
          +{analysis().diff}
        </span>
      </Show>
    </div>
  );
};

export default CapturedPieces;
