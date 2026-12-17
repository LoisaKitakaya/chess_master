/** Real-time Socket.IO payloads matching chess_game_backend/app/realtime/server.py. */

export interface LivePlayerInfo {
  id: string;
  username: string;
  elo: number;
  rank: string;
}

export interface RatingChanges {
  white_before: number;
  white_after: number;
  black_before: number;
  black_after: number;
}

export type PieceColor = "white" | "black";

export interface LiveGameState {
  game_id: string;
  fen: string;
  moves_uci: string[];
  moves_san: string[];
  turn: PieceColor;
  status: "waiting" | "active" | "completed" | "aborted";
  result: string | null;
  termination_reason: string | null;
  variant: "standard" | "ranked";
  is_ai: boolean;
  ai_level: number | null;

  white_player: LivePlayerInfo | null;
  black_player: LivePlayerInfo | null;

  time_control_initial_ms: number;
  time_control_increment_ms: number;
  white_time_ms: number;
  black_time_ms: number;
  clocks_running: boolean;
  last_move_ts_ms: number | null;
  server_ts_ms: number;
  last_move: string | null;

  draw_offer_by: string | null;
  rematch_offer_by: string | null;
  rating_changes: RatingChanges | null;
}

export interface ChatMessagePayload {
  id: string;
  game_id: string;
  user_id: string;
  username: string;
  message: string;
  created_at: string;
}

export interface OpponentStatusPayload {
  game_id: string;
  user_id: string;
  connected: boolean;
  reconnect_deadline_ms: number | null;
}

export interface JoinGameAck {
  ok: boolean;
  error?: string;
  state?: LiveGameState;
  chat_messages?: ChatMessagePayload[];
}

export interface ActionAck {
  ok: boolean;
  error?: string;
  state?: LiveGameState;
  new_game_id?: string;
  ended?: boolean;
}

export interface QueueAck {
  ok: boolean;
  status?: "queued" | "matched";
  game_id?: string;
  error?: string;
}

export interface MatchFoundPayload {
  game_id: string;
  color: PieceColor;
  opponent: string;
}
