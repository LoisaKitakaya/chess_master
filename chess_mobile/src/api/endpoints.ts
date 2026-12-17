import { API_BASE_URL } from "./config";
import { apiRequest } from "./http";
import type {
  AuthTokenResponse,
  CreateAiGamePayload,
  CreatePvpGamePayload,
  GameSummary,
  LoginPayload,
  RegisterPayload,
  UserStatsResponse,
  UserSummary,
} from "../types/api";

const opts = { baseUrl: API_BASE_URL };

export const api = {
  auth: {
    register: (payload: RegisterPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/register", {
        ...opts,
        method: "POST",
        body: payload,
      }),
    guest: () =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/guest", {
        ...opts,
        method: "POST",
      }),
    upgradeGuest: (payload: RegisterPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/upgrade", {
        ...opts,
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    login: (payload: LoginPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/login", {
        ...opts,
        method: "POST",
        body: payload,
      }),
    me: () =>
      apiRequest<UserSummary>("/api/v1/auth/me", {
        ...opts,
        requiresAuth: true,
      }),
  },

  users: {
    leaderboard: (limit = 50, offset = 0) =>
      apiRequest<UserSummary[]>(
        `/api/v1/users/leaderboard?limit=${limit}&offset=${offset}`,
        opts
      ),
    profile: (userId: string) =>
      apiRequest<UserSummary>(`/api/v1/users/${encodeURIComponent(userId)}`, opts),
    stats: (userId: string) =>
      apiRequest<UserStatsResponse>(
        `/api/v1/users/${encodeURIComponent(userId)}/stats`,
        opts
      ),
  },

  games: {
    listActivePvp: () => apiRequest<GameSummary[]>("/api/v1/games/active", opts),
    listEndedGlobal: () => apiRequest<GameSummary[]>("/api/v1/games/ended", opts),
    listMyEndedPvp: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/pvp/ended", {
        ...opts,
        requiresAuth: true,
      }),
    listMyActiveAi: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/ai/active", {
        ...opts,
        requiresAuth: true,
      }),
    listMyEndedAi: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/ai/ended", {
        ...opts,
        requiresAuth: true,
      }),
    createPvp: (payload: CreatePvpGamePayload) =>
      apiRequest<GameSummary>("/api/v1/games/pvp", {
        ...opts,
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    createAi: (payload: CreateAiGamePayload) =>
      apiRequest<GameSummary>("/api/v1/games/ai", {
        ...opts,
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    joinPvp: (gameId: string) =>
      apiRequest<GameSummary>(
        `/api/v1/games/${encodeURIComponent(gameId)}/join`,
        {
          ...opts,
          method: "POST",
          requiresAuth: true,
        }
      ),
    getById: (gameId: string) =>
      apiRequest<GameSummary>(`/api/v1/games/${encodeURIComponent(gameId)}`, opts),
  },
};
