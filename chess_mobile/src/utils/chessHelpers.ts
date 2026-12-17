import { Chess, type Square } from "chess.js";
import type { PieceColor } from "../types/realtime";

export const INITIAL_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export interface BoardCell {
  square: Square;
  piece: { type: "p" | "n" | "b" | "r" | "q" | "k"; color: "w" | "b" } | null;
  isLight: boolean;
  rankLabel?: string;
  fileLabel?: string;
}

export interface TimeControlPreset {
  label: string;
  category: "Bullet" | "Blitz" | "Rapid";
  initialMs: number;
  incrementMs: number;
}

export const QUICK_PLAY_POOLS: readonly TimeControlPreset[] = [
  { label: "1+0", category: "Bullet", initialMs: 60_000, incrementMs: 0 },
  { label: "2+1", category: "Bullet", initialMs: 120_000, incrementMs: 1_000 },
  { label: "3+0", category: "Blitz", initialMs: 180_000, incrementMs: 0 },
  { label: "3+2", category: "Blitz", initialMs: 180_000, incrementMs: 2_000 },
  { label: "5+0", category: "Blitz", initialMs: 300_000, incrementMs: 0 },
  { label: "10+0", category: "Rapid", initialMs: 600_000, incrementMs: 0 },
  { label: "15+10", category: "Rapid", initialMs: 900_000, incrementMs: 10_000 },
];

export const AI_LEVELS = [
  { level: 1, label: "Level 1 — Beginner (~800)" },
  { level: 2, label: "Level 2 — Novice (~1000)" },
  { level: 3, label: "Level 3 — Casual (~1200)" },
  { level: 4, label: "Level 4 — Club (~1450)" },
  { level: 5, label: "Level 5 — Strong Club (~1700)" },
  { level: 6, label: "Level 6 — Candidate (~1950)" },
  { level: 7, label: "Level 7 — Master (~2200)" },
  { level: 8, label: "Level 8 — Grandmaster (Max)" },
] as const;

export const PIECE_GLYPHS: Record<"w" | "b", Record<string, string>> = {
  w: {
    k: "♔",
    q: "♕",
    r: "♖",
    b: "♗",
    n: "♘",
    p: "♙",
  },
  b: {
    k: "♚",
    q: "♛",
    r: "♜",
    b: "♝",
    n: "♞",
    p: "♟",
  },
};

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"] as const;

/** Build an 8x8 renderable matrix oriented for either White or Black at the bottom. */
export function buildBoardGrid(fen: string, orientation: PieceColor): BoardCell[][] {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    // fallback to starting position
  }

  const rawBoard = chess.board();
  const rows: BoardCell[][] = [];

  for (let visualRow = 0; visualRow < 8; visualRow += 1) {
    const rowCells: BoardCell[] = [];
    const boardRow = orientation === "white" ? visualRow : 7 - visualRow;

    for (let visualCol = 0; visualCol < 8; visualCol += 1) {
      const boardCol = orientation === "white" ? visualCol : 7 - visualCol;
      const cell = rawBoard[boardRow]?.[boardCol] ?? null;
      const file = FILES[boardCol];
      const rank = RANKS[boardRow];
      const square = `${file}${rank}` as Square;

      rowCells.push({
        square,
        piece: cell ? { type: cell.type, color: cell.color } : null,
        isLight: (boardRow + boardCol) % 2 === 0,
        rankLabel: visualCol === 0 ? rank : undefined,
        fileLabel: visualRow === 7 ? file : undefined,
      });
    }
    rows.push(rowCells);
  }

  return rows;
}

/** Return legal destination squares for a selected origin square. */
export function getLegalDestinations(fen: string, from: Square): Square[] {
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ square: from, verbose: true });
    const seen = new Set<Square>();
    for (const move of moves) {
      seen.add(move.to as Square);
    }
    return Array.from(seen);
  } catch {
    return [];
  }
}

/** Return True if moving from -> to is a legal pawn promotion move. */
export function isPromotionMove(fen: string, from: Square, to: Square): boolean {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(from);
    if (!piece || piece.type !== "p") return false;
    return (
      (piece.color === "w" && to.endsWith("8")) ||
      (piece.color === "b" && to.endsWith("1"))
    );
  } catch {
    return false;
  }
}

/** Return the checked king's square if the side to move is in check. */
export function findCheckedKingSquare(fen: string): Square | null {
  try {
    const chess = new Chess(fen);
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    const grid = chess.board();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = grid[r]?.[c];
        if (piece && piece.type === "k" && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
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

const CAPTURE_ORDER = ["q", "r", "b", "n", "p"] as const;

export function computeCapturedPieces(
  fen: string,
  perspective: PieceColor
): { glyphs: string[]; diff: number } {
  const boardPart = fen.split(" ")[0] ?? "";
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

  let whiteMat = 0;
  let blackMat = 0;
  for (const piece of CAPTURE_ORDER) {
    whiteMat += (whitePresent[piece] ?? 0) * PIECE_VALUES[piece];
    blackMat += (blackPresent[piece] ?? 0) * PIECE_VALUES[piece];
  }

  const opponentPresent = perspective === "white" ? blackPresent : whitePresent;
  const glyphSet = perspective === "white" ? PIECE_GLYPHS.b : PIECE_GLYPHS.w;
  const glyphs: string[] = [];

  for (const piece of CAPTURE_ORDER) {
    const missing = Math.max(
      0,
      (STARTING_COUNTS[piece] ?? 0) - (opponentPresent[piece] ?? 0)
    );
    for (let i = 0; i < missing; i += 1) {
      glyphs.push(glyphSet[piece] ?? "");
    }
  }

  const diff = perspective === "white" ? whiteMat - blackMat : blackMat - whiteMat;
  return { glyphs, diff };
}

export function uciToPair(uci: string | null | undefined): [Square, Square] | null {
  if (!uci || uci.length < 4) return null;
  return [uci.slice(0, 2) as Square, uci.slice(2, 4) as Square];
}

export function computePositionAtPly(
  movesUci: string[],
  ply: number,
  liveFen: string
): { fen: string; lastMove: [Square, Square] | null } {
  if (ply >= movesUci.length) {
    return {
      fen: liveFen,
      lastMove: uciToPair(movesUci[movesUci.length - 1]),
    };
  }
  const chess = new Chess();
  for (let i = 0; i < ply; i += 1) {
    const uci = movesUci[i];
    if (!uci || uci.length < 4) break;
    try {
      chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
    } catch {
      break;
    }
  }
  return {
    fen: chess.fen(),
    lastMove: ply > 0 ? uciToPair(movesUci[ply - 1]) : null,
  };
}

export function buildSimplePgn(movesSan: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < movesSan.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const white = movesSan[i];
    const black = movesSan[i + 1];
    parts.push(black ? `${moveNum}. ${white} ${black}` : `${moveNum}. ${white}`);
  }
  return parts.join(" ");
}
