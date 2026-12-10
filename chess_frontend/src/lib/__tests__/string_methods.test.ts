import { describe, expect, it } from "vitest";
import {
  buildAvatarUrl,
  capitalizeFirstLetter,
  formatTimeControl,
} from "../utils/string_methods";

describe("string_methods", () => {
  it("capitalizes strings safely and handles nullish inputs", () => {
    expect(capitalizeFirstLetter("ranked")).toBe("Ranked");
    expect(capitalizeFirstLetter("")).toBe("");
    expect(capitalizeFirstLetter(null)).toBe("");
    expect(capitalizeFirstLetter(undefined)).toBe("");
  });

  it("URL-encodes usernames to prevent query-string injection", () => {
    const url = buildAvatarUrl("alice&admin=true#x");
    expect(url).toContain("name=alice%26admin%3Dtrue%23x");
    expect(url).not.toContain("&admin=true");
  });

  it("formats time controls into minutes+seconds notation", () => {
    expect(formatTimeControl(180_000, 2_000)).toBe("3+2");
    expect(formatTimeControl(600_000, 0)).toBe("10+0");
    expect(formatTimeControl(60_000, 0)).toBe("1+0");
  });
});
