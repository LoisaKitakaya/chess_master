import { describe, expect, it } from "vitest";
import {
  buildBoardGrid,
  buildSimplePgn,
  computeCapturedPieces,
  computePositionAtPly,
  findCheckedKingSquare,
  getLegalDestinations,
  INITIAL_FEN,
  isPromotionMove,
} from "../utils/chessHelpers";

describe("chessHelpers", () => {
  it("orients 8x8 board correctly for white and black", () => {
    const whiteGrid = buildBoardGrid(INITIAL_FEN, "white");
    expect(whiteGrid[0][0].square).toBe("a8");
    expect(whiteGrid[7][7].square).toBe("h1");

    const blackGrid = buildBoardGrid(INITIAL_FEN, "black");
    expect(blackGrid[0][0].square).toBe("h1");
    expect(blackGrid[7][7].square).toBe("a8");
  });

  it("computes legal destinations, promotions, and check king squares", () => {
    const e2Dests = getLegalDestinations(INITIAL_FEN, "e2");
    expect(e2Dests.sort()).toEqual(["e3", "e4"]);

    const promoFen = "4k3/P7/8/8/8/8/8/4K3 w - - 0 1";
    expect(isPromotionMove(promoFen, "a7", "a8")).toBe(true);
    expect(isPromotionMove(INITIAL_FEN, "e2", "e4")).toBe(false);

    const checkFen = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
    expect(findCheckedKingSquare(checkFen)).toBe("e1");
    expect(findCheckedKingSquare(INITIAL_FEN)).toBeNull();
  });

  it("tracks captured pieces, material advantage, ply scrubbing, and PGN formatting", () => {
    const afterCaptureFen = "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2";
    const whiteCaptured = computeCapturedPieces(afterCaptureFen, "white");
    expect(whiteCaptured.glyphs).toEqual(["♟"]);
    expect(whiteCaptured.diff).toBe(1);

    const scrubbed = computePositionAtPly(["e2e4", "e7e5"], 1, INITIAL_FEN);
    expect(scrubbed.lastMove).toEqual(["e2", "e4"]);
    expect(scrubbed.fen).toContain("4P3");

    expect(buildSimplePgn(["e4", "e5", "Nf3"])).toBe("1. e4 e5 2. Nf3");
  });
});
