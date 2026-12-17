import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "../api/http";
import { registerUnauthorizedHandler, setAuthToken } from "../api/tokenBridge";

describe("mobile apiRequest", () => {
  afterEach(() => {
    setAuthToken(null);
    registerUnauthorizedHandler(null);
    vi.restoreAllMocks();
  });

  it("rejects immediately when requiresAuth is true without a token", async () => {
    await expect(
      apiRequest("/api/v1/auth/me", { requiresAuth: true })
    ).rejects.toThrow(ApiError);
  });

  it("attaches dynamic Bearer header and triggers unauthorized callback on 401", async () => {
    setAuthToken("mobile-jwt-123");
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Token expired" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiRequest("/api/v1/auth/me", { requiresAuth: true })
    ).rejects.toThrow("Token expired");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer mobile-jwt-123"
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
