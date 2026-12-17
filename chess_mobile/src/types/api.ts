/** Domain & REST API types matching FastAPI Pydantic v2 schemas in chess_game_backend. */

export interface UserSummary {
  id: string;
  username: string;
  is_guest: boolean;
  elo: number;
  rank: string;
  wins: number;
  draws: number;
  losses: number;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
  user: UserSummary;
}

export interface UserStatsResponse {
  user: UserSummary;
  total_games_played: number;
  total_standard_games_played: number;
  total_ranked_games_played: number;
  general_win_rate: number;
  standard_win_rate: number;
  ranked_win_rate: number;
}

export interface PlayerRef {
  id: string;
  username: string;
  elo: number;
  rank: string;
}

export type GameVariant = "standard" | "ranked";
export type GameStatus = "waiting" | "active" | "completed" | "aborted";
export type ColorPreference = "white" | "black" | "random";

export interface GameSummary {
  id: string;
  white_player: PlayerRef | null;
  black_player: PlayerRef | null;
  is_ai: boolean;
  ai_level: number | null;
  variant: GameVariant;
  time_control_initial_ms: number;
  time_control_increment_ms: number;
  status: GameStatus;
  result: string | null;
  termination_reason: string | null;
  fen: string;
  pgn: string;
  white_elo_before: number | null;
  white_elo_after: number | null;
  black_elo_before: number | null;
  black_elo_after: number | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
}

export interface RegisterPayload {
  username: string;
  password: string;
  confirm_password: string;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface CreatePvpGamePayload {
  variant: GameVariant;
  time_control_initial_ms?: number;
  time_control_increment_ms?: number;
  color_preference?: ColorPreference;
}

export interface CreateAiGamePayload {
  variant?: "standard";
  ai_level?: number;
  time_control_initial_ms?: number;
  time_control_increment_ms?: number;
  color_preference?: ColorPreference;
}
