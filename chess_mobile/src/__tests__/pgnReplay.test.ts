import { describe, expect, it } from "vitest";
import { INITIAL_FEN } from "../utils/chessHelpers";
import { parsePgnTimeline } from "../utils/pgnReplay";

describe("parsePgnTimeline", () => {
  it("parses Fool's Mate PGN into a scrubbable FEN timeline", () => {
    const pgn = '[Event "Test"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
    const parsed = parsePgnTimeline(pgn, INITIAL_FEN);

    expect(parsed.movesSan).toEqual(["f3", "e5", "g4", "Qh4#"]);
    expect(parsed.fens.length).toBe(5);
    expect(parsed.lastMoves[4]).toEqual(["d8", "h4"]);
  });

  it("falls back gracefully on empty PGN", () => {
    const parsed = parsePgnTimeline("", INITIAL_FEN);
    expect(parsed.movesSan).toEqual([]);
    expect(parsed.fens).toEqual([INITIAL_FEN]);
  });
});
