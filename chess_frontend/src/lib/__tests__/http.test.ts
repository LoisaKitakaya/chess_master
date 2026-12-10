import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "../api/http";
import { auth, login, logout } from "../store/authStore";

describe("apiRequest", () => {
  afterEach(() => {
    logout();
    vi.restoreAllMocks();
  });

  it("rejects immediately when requiresAuth is true and no token exists", async () => {
    await expect(
      apiRequest("/api/v1/auth/me", { requiresAuth: true })
    ).rejects.toThrow(ApiError);
  });

  it("dynamically attaches Bearer token from authStore and parses JSON", async () => {
    login("jwt-test-token", {
      id: "user-1",
      username: "magnus",
      is_guest: false,
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "user-1", username: "magnus" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const data = await apiRequest<{ id: string }>("/api/v1/auth/me", {
      requiresAuth: true,
    });
    expect(data.id).toBe("user-1");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer jwt-test-token");
  });

  it("logs out on 401 and surfaces Pydantic validation messages", async () => {
    login("expired-token", {
      id: "user-2",
      username: "hikaru",
      is_guest: false,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "Invalid or expired token" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        })
      )
    );

    await expect(
      apiRequest("/api/v1/auth/me", { requiresAuth: true })
    ).rejects.toThrow("Invalid or expired token");
    expect(auth.isAuthenticated).toBe(false);
    expect(auth.token).toBeNull();
  });
});
