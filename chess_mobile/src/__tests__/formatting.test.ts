import { describe, expect, it } from "vitest";
import {
  avatarColorForName,
  formatClockMs,
  formatTermination,
  formatTimeControl,
  getInitials,
} from "../utils/formatting";

describe("formatting utilities", () => {
  it("formats time controls and clocks with sub-20s tenths", () => {
    expect(formatTimeControl(180_000, 2_000)).toBe("3+2");
    expect(formatClockMs(125_000)).toBe("02:05");
    expect(formatClockMs(9_450)).toBe("0:09.4");
    expect(formatClockMs(-500)).toBe("0:00.0");
  });

  it("formats termination reasons, initials, and deterministic avatar colors", () => {
    expect(formatTermination("draw_agreement")).toBe("Draw Agreement");
    expect(formatTermination(null)).toBe("Game Over");
    expect(getInitials("magnus_carlsen")).toBe("MC");
    expect(getInitials("hikaru")).toBe("HI");
    expect(avatarColorForName("alice")).toBe(avatarColorForName("alice"));
  });
});
