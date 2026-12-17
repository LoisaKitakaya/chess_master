import { Chess, type Square } from "chess.js";

export interface ParsedReplay {
  fens: string[];
  movesSan: string[];
  lastMoves: ([Square, Square] | null)[];
}

/** Parse a PGN string into a scrubbable array of FENs, SAN moves, and last-move highlights. */
export function parsePgnTimeline(pgn: string, fallbackFen: string): ParsedReplay {
  const startBoard = new Chess();
  const fens: string[] = [startBoard.fen()];
  const movesSan: string[] = [];
  const lastMoves: ([Square, Square] | null)[] = [null];

  if (!pgn.trim()) {
    if (fallbackFen && fallbackFen !== startBoard.fen()) {
      fens[0] = fallbackFen;
    }
    return { fens, movesSan, lastMoves };
  }

  try {
    const loader = new Chess();
    loader.loadPgn(pgn);
    const verboseMoves = loader.history({ verbose: true });

    const replay = new Chess();
    for (const move of verboseMoves) {
      replay.move(move);
      fens.push(replay.fen());
      movesSan.push(move.san);
      lastMoves.push([move.from as Square, move.to as Square]);
    }
  } catch {
    if (fallbackFen) {
      fens[0] = fallbackFen;
    }
  }

  return { fens, movesSan, lastMoves };
}
