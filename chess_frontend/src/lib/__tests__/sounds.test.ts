import { describe, expect, it } from "vitest";
import { soundKindFromSan } from "../components/chess/sounds";

describe("soundKindFromSan", () => {
  it("classifies check, checkmate, castle, capture, and quiet moves", () => {
    expect(soundKindFromSan("Qh4#")).toBe("check");
    expect(soundKindFromSan("Bb5+")).toBe("check");
    expect(soundKindFromSan("O-O")).toBe("castle");
    expect(soundKindFromSan("O-O-O")).toBe("castle");
    expect(soundKindFromSan("exd5")).toBe("capture");
    expect(soundKindFromSan("Nf3")).toBe("move");
    expect(soundKindFromSan(undefined)).toBe("move");
  });
});
