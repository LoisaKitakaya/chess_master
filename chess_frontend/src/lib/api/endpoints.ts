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

export const api = {
  auth: {
    register: (payload: RegisterPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/register", {
        method: "POST",
        body: payload,
      }),
    guest: () =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/guest", {
        method: "POST",
      }),
    upgradeGuest: (payload: RegisterPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/upgrade", {
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    login: (payload: LoginPayload) =>
      apiRequest<AuthTokenResponse>("/api/v1/auth/login", {
        method: "POST",
        body: payload,
      }),
    me: () =>
      apiRequest<UserSummary>("/api/v1/auth/me", {
        requiresAuth: true,
      }),
  },

  users: {
    leaderboard: (limit = 50, offset = 0) =>
      apiRequest<UserSummary[]>(
        `/api/v1/users/leaderboard?limit=${limit}&offset=${offset}`
      ),
    profile: (userId: string) =>
      apiRequest<UserSummary>(`/api/v1/users/${encodeURIComponent(userId)}`),
    stats: (userId: string) =>
      apiRequest<UserStatsResponse>(
        `/api/v1/users/${encodeURIComponent(userId)}/stats`
      ),
  },

  games: {
    listActivePvp: () => apiRequest<GameSummary[]>("/api/v1/games/active"),
    listEndedGlobal: () => apiRequest<GameSummary[]>("/api/v1/games/ended"),
    listMyEndedPvp: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/pvp/ended", {
        requiresAuth: true,
      }),
    listMyActiveAi: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/ai/active", {
        requiresAuth: true,
      }),
    listMyEndedAi: () =>
      apiRequest<GameSummary[]>("/api/v1/games/me/ai/ended", {
        requiresAuth: true,
      }),
    createPvp: (payload: CreatePvpGamePayload) =>
      apiRequest<GameSummary>("/api/v1/games/pvp", {
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    createAi: (payload: CreateAiGamePayload) =>
      apiRequest<GameSummary>("/api/v1/games/ai", {
        method: "POST",
        body: payload,
        requiresAuth: true,
      }),
    joinPvp: (gameId: string) =>
      apiRequest<GameSummary>(
        `/api/v1/games/${encodeURIComponent(gameId)}/join`,
        {
          method: "POST",
          requiresAuth: true,
        }
      ),
    getById: (gameId: string) =>
      apiRequest<GameSummary>(`/api/v1/games/${encodeURIComponent(gameId)}`),
  },
};
