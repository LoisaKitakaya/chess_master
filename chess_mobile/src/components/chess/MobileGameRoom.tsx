import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Socket } from "socket.io-client";
import { PUBLIC_WEB_URL } from "../../api/config";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { createAuthenticatedSocket } from "../../realtime/socket";
import type {
  ActionAck,
  ChatMessagePayload,
  JoinGameAck,
  LiveGameState,
  OpponentStatusPayload,
  PieceColor,
} from "../../types/realtime";
import { computePositionAtPly, INITIAL_FEN } from "../../utils/chessHelpers";
import {
  avatarColorForName,
  formatTermination,
  formatTimeControl,
  getInitials,
} from "../../utils/formatting";
import { CapturedPiecesBar } from "./CapturedPiecesBar";
import { GameChatModal } from "./GameChatModal";
import { MobileChessBoard } from "./MobileChessBoard";
import { MobileChessClock } from "./MobileChessClock";
import { MoveHistoryRibbon } from "./MoveHistoryRibbon";

interface MobileGameRoomProps {
  gameId: string;
  mode: "pvp" | "ai";
}

export const MobileGameRoom: React.FC<MobileGameRoomProps> = ({
  gameId,
  mode,
}) => {
  const router = useRouter();
  const { auth } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [state, setState] = useState<LiveGameState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessagePayload[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [flipped, setFlipped] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [viewPly, setViewPly] = useState(0);
  const [confirmResign, setConfirmResign] = useState(false);
  const [showGameOverModal, setShowGameOverModal] = useState(false);
  const [opponentOffline, setOpponentOffline] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const viewPlyRef = useRef(0);
  const chatOpenRef = useRef(false);
  const hapticsRef = useRef(true);

  useEffect(() => {
    viewPlyRef.current = viewPly;
  }, [viewPly]);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadChat(0);
  }, [chatOpen]);

  useEffect(() => {
    hapticsRef.current = hapticsEnabled;
  }, [hapticsEnabled]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setShowGameOverModal(false);
    setConfirmResign(false);
    setOpponentOffline(false);
    setChatMessages([]);
    setUnreadChat(0);
    setState(null);

    const sock = createAuthenticatedSocket();
    socketRef.current = sock;

    const applyUpdate = (next: LiveGameState) => {
      setState((prev) => {
        const wasAtLive = !prev || viewPlyRef.current >= prev.moves_uci.length;
        if (wasAtLive) {
          setViewPly(next.moves_uci.length);
        }
        return next;
      });
    };

    const joinRoom = () => {
      sock.emit("join_game", { game_id: gameId }, (ack: JoinGameAck) => {
        setLoading(false);
        if (!ack?.ok || !ack.state) {
          const msg = ack?.error ?? "Could not join game room";
          setError(msg);
          toast.error(msg);
          return;
        }
        setState(ack.state);
        setViewPly(ack.state.moves_uci.length);
        setChatMessages(ack.chat_messages ?? []);
        if (ack.state.status === "completed" || ack.state.status === "aborted") {
          setShowGameOverModal(true);
        }
      });
    };

    sock.on("connect", () => {
      setConnected(true);
      joinRoom();
    });

    sock.on("disconnect", () => setConnected(false));

    sock.on("connect_error", () => {
      setConnected(false);
      setLoading(false);
      setError("Unable to connect to real-time game server.");
    });

    sock.on("game_state", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      applyUpdate(next);
    });

    sock.on("move_made", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      setConfirmResign(false);
      applyUpdate(next);
      if (hapticsRef.current && Platform.OS !== "web") {
        const latestSan = next.moves_san[next.moves_san.length - 1] ?? "";
        if (latestSan.includes("+") || latestSan.includes("#")) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      }
    });

    sock.on("game_over", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      applyUpdate(next);
      setShowGameOverModal(true);
      if (hapticsRef.current && Platform.OS !== "web") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    });

    sock.on(
      "draw_offered",
      (payload: { game_id: string; offered_by: string; username: string }) => {
        if (payload.game_id !== gameId) return;
        setState((prev) =>
          prev ? { ...prev, draw_offer_by: payload.offered_by } : prev
        );
        if (payload.offered_by !== auth.userId) {
          toast.show(`${payload.username} offered a draw.`);
        }
      }
    );

    sock.on("draw_declined", (payload: { game_id: string }) => {
      if (payload.game_id !== gameId) return;
      setState((prev) => (prev ? { ...prev, draw_offer_by: null } : prev));
      toast.show("Draw offer declined.");
    });

    sock.on(
      "rematch_offered",
      (payload: { game_id: string; offered_by: string; username: string }) => {
        if (payload.game_id !== gameId) return;
        setState((prev) =>
          prev ? { ...prev, rematch_offer_by: payload.offered_by } : prev
        );
        if (payload.offered_by !== auth.userId) {
          toast.show(`${payload.username} wants a rematch!`);
        }
      }
    );

    sock.on(
      "rematch_accepted",
      (payload: { game_id: string; new_game_id: string; is_ai: boolean }) => {
        if (payload.game_id !== gameId) return;
        toast.success("Rematch starting with swapped colors!");
        const target = payload.is_ai
          ? `/game/ai/${payload.new_game_id}`
          : `/game/pvp/${payload.new_game_id}?move=play`;
        router.replace(target);
      }
    );

    sock.on("chat_message", (msg: ChatMessagePayload) => {
      if (msg.game_id !== gameId) return;
      setChatMessages((prev) => [...prev, msg]);
      if (!chatOpenRef.current && msg.user_id !== auth.userId) {
        setUnreadChat((c) => c + 1);
      }
    });

    sock.on("opponent_status", (payload: OpponentStatusPayload) => {
      if (payload.game_id !== gameId || payload.user_id === auth.userId) return;
      setOpponentOffline(!payload.connected);
      if (!payload.connected) {
        toast.error("Opponent disconnected (45s grace period).");
      } else {
        toast.success("Opponent reconnected!");
      }
    });

    sock.on("game_error", (payload: { game_id: string; error: string }) => {
      if (payload.game_id !== gameId) return;
      toast.error(payload.error);
    });

    return () => {
      sock.emit("leave_game", { game_id: gameId });
      sock.disconnect();
      socketRef.current = null;
    };
  }, [gameId, auth.userId, router, toast]);

  const playerColor = useMemo<PieceColor | null>(() => {
    if (!state || !auth.userId) return null;
    if (state.white_player?.id === auth.userId) return "white";
    if (state.black_player?.id === auth.userId) return "black";
    return null;
  }, [state, auth.userId]);

  const orientation: PieceColor = useMemo(() => {
    const base: PieceColor = playerColor === "black" ? "black" : "white";
    if (!flipped) return base;
    return base === "white" ? "black" : "white";
  }, [playerColor, flipped]);

  const topColor: PieceColor = orientation === "white" ? "black" : "white";
  const bottomColor: PieceColor = orientation;

  const displayedPos = useMemo(() => {
    if (!state) return { fen: INITIAL_FEN, lastMove: null };
    return computePositionAtPly(state.moves_uci, viewPly, state.fen);
  }, [state, viewPly]);

  const isViewingLive = state ? viewPly >= state.moves_uci.length : true;

  const handleMove = (
    from: string,
    to: string,
    promotion?: "q" | "r" | "b" | "n"
  ) => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    sock.emit(
      "make_move",
      { game_id: state.game_id, from, to, promotion },
      (ack: ActionAck) => {
        if (!ack?.ok) {
          toast.error(ack?.error ?? "Illegal move");
        }
      }
    );
  };

  const handleResign = () => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    if (!confirmResign) {
      setConfirmResign(true);
      return;
    }
    setConfirmResign(false);
    sock.emit("resign", { game_id: state.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not resign");
    });
  };

  const handleAbort = () => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    sock.emit("abort_game", { game_id: state.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not abort");
    });
  };

  const handleOfferDraw = () => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    sock.emit("offer_draw", { game_id: state.game_id }, (ack: ActionAck) => {
      if (ack?.ok) toast.success("Draw offer sent.");
      else toast.error(ack?.error ?? "Could not offer draw");
    });
  };

  const handleRespondDraw = (accept: boolean) => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    sock.emit(
      "respond_draw",
      { game_id: state.game_id, accept },
      (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Could not respond to draw");
      }
    );
  };

  const handleRematch = () => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    if (state.rematch_offer_by && state.rematch_offer_by !== auth.userId) {
      sock.emit("accept_rematch", { game_id: state.game_id }, (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Could not accept rematch");
      });
      return;
    }
    sock.emit("offer_rematch", { game_id: state.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not request rematch");
      else if (!ack.new_game_id) toast.success("Rematch offer sent!");
    });
  };

  const handleClaimTimeout = () => {
    const sock = socketRef.current;
    if (!sock || !state || state.status !== "active") return;
    sock.emit("claim_timeout", { game_id: state.game_id });
  };

  const handleSendChat = (message: string) => {
    const sock = socketRef.current;
    if (!sock || !state) return;
    sock.emit(
      "chat_message",
      { game_id: state.game_id, message },
      (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Could not send message");
      }
    );
  };

  const shareInviteLink = async () => {
    const webLink = `${PUBLIC_WEB_URL}/game/pvp/${gameId}?move=join`;
    try {
      await Share.share({
        message: `Join my Chess Master game: ${webLink}`,
        url: webLink,
      });
    } catch {
      await Clipboard.setStringAsync(webLink);
      toast.success("Invite link copied!");
    }
  };

  const copyInviteLink = async () => {
    const webLink = `${PUBLIC_WEB_URL}/game/pvp/${gameId}?move=join`;
    await Clipboard.setStringAsync(webLink);
    toast.success("Invite link copied!");
  };

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textMuted }]}>
          Connecting to match...
        </Text>
      </View>
    );
  }

  if (!state) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <Text style={[styles.errorText, { color: theme.error }]}>
          {error ?? "Game not found."}
        </Text>
        <Pressable
          onPress={() =>
            router.replace(mode === "ai" ? "/(tabs)/computer" : "/(tabs)/pvp")
          }
          style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.primaryBtnText}>Back to Lobby</Text>
        </Pressable>
      </View>
    );
  }

  const playerMeta = (color: PieceColor) => {
    const p = color === "white" ? state.white_player : state.black_player;
    if (p) return { name: p.username, elo: `${p.elo}` };
    if (state.is_ai) {
      return { name: `Stockfish L${state.ai_level ?? 3}`, elo: "AI" };
    }
    return { name: "Waiting for opponent...", elo: "—" };
  };

  const topMeta = playerMeta(topColor);
  const bottomMeta = playerMeta(bottomColor);

  const canAbort =
    playerColor !== null &&
    (state.status === "waiting" ||
      (state.status === "active" && state.moves_uci.length < 2));

  const hasIncomingDraw =
    state.status === "active" &&
    Boolean(state.draw_offer_by) &&
    state.draw_offer_by !== auth.userId &&
    playerColor !== null;

  const hasIncomingRematch =
    (state.status === "completed" || state.status === "aborted") &&
    Boolean(state.rematch_offer_by) &&
    state.rematch_offer_by !== auth.userId &&
    playerColor !== null;

  const resultHeadline =
    state.status === "aborted"
      ? "Game Aborted"
      : state.result === "1-0"
        ? "White Wins (1-0)"
        : state.result === "0-1"
          ? "Black Wins (0-1)"
          : state.result === "1/2-1/2"
            ? "Draw (½-½)"
            : "Game Finished";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
    >
      {/* Top Compact Status Header */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.topLeft}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: connected ? theme.success : theme.warning },
            ]}
          />
          <Text style={[styles.modeLabel, { color: theme.text }]}>
            {state.is_ai ? "vs Stockfish" : "PvP"} ·{" "}
            {formatTimeControl(
              state.time_control_initial_ms,
              state.time_control_increment_ms
            )}
          </Text>
          <View style={[styles.pill, { backgroundColor: theme.surfaceAlt }]}>
            <Text style={[styles.pillText, { color: theme.textMuted }]}>
              {state.variant.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => setHapticsEnabled((v) => !v)}
            style={[styles.iconBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={{ fontSize: 13 }}>{hapticsEnabled ? "📳" : "🔕"}</Text>
          </Pressable>
          <Pressable
            onPress={() => setFlipped((v) => !v)}
            style={[styles.iconBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={{ color: theme.text, fontWeight: "700", fontSize: 13 }}>
              ⇅
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Waiting for Friend Banner */}
      {state.status === "waiting" && !state.is_ai ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.surface, borderColor: theme.secondary },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: theme.text }]}>
              Waiting for Opponent
            </Text>
            <Text style={[styles.bannerSub, { color: theme.textMuted }]}>
              Share the link with a friend to start immediately.
            </Text>
          </View>
          <View style={styles.bannerActions}>
            <Pressable
              onPress={() => void copyInviteLink()}
              style={[styles.smallBtn, { backgroundColor: theme.surfaceAlt }]}
            >
              <Text style={{ color: theme.text, fontWeight: "700", fontSize: 12 }}>
                Copy
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void shareInviteLink()}
              style={[styles.smallBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
                Share 🔗
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Opponent Offline Warning */}
      {opponentOffline && state.status === "active" ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.surface, borderColor: theme.warning },
          ]}
        >
          <Text style={{ color: theme.warning, fontWeight: "600", fontSize: 13 }}>
            Opponent disconnected — 45s grace period to reconnect.
          </Text>
        </View>
      ) : null}

      {/* Incoming Draw Offer */}
      {hasIncomingDraw ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.surface, borderColor: theme.primary },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: theme.text, flex: 1 }]}>
            Opponent offered a draw
          </Text>
          <View style={styles.bannerActions}>
            <Pressable
              onPress={() => handleRespondDraw(true)}
              style={[styles.smallBtn, { backgroundColor: theme.success }]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
                Accept
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleRespondDraw(false)}
              style={[styles.smallBtn, { backgroundColor: theme.error }]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
                Decline
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Top Player Bar */}
      <View
        style={[
          styles.playerBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.playerLeft}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: avatarColorForName(topMeta.name) },
            ]}
          >
            <Text style={styles.avatarText}>{getInitials(topMeta.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text
                style={[styles.playerName, { color: theme.text }]}
                numberOfLines={1}
              >
                {topMeta.name}
              </Text>
              <Text style={[styles.eloBadge, { color: theme.textMuted }]}>
                ({topMeta.elo})
              </Text>
            </View>
            <CapturedPiecesBar fen={displayedPos.fen} perspective={topColor} />
          </View>
        </View>
        <MobileChessClock
          remainingMs={
            topColor === "white" ? state.white_time_ms : state.black_time_ms
          }
          serverTsMs={state.server_ts_ms}
          active={state.clocks_running && state.turn === topColor}
          onFlagged={handleClaimTimeout}
        />
      </View>

      {/* Touch Chessboard */}
      <MobileChessBoard
        fen={displayedPos.fen}
        orientation={orientation}
        turnColor={state.turn}
        playerColor={playerColor}
        interactive={state.status === "active" && isViewingLive}
        hapticsEnabled={hapticsEnabled}
        lastMove={displayedPos.lastMove}
        onMove={handleMove}
      />

      {/* Bottom Player Bar */}
      <View
        style={[
          styles.playerBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.playerLeft}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: avatarColorForName(bottomMeta.name) },
            ]}
          >
            <Text style={styles.avatarText}>{getInitials(bottomMeta.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text
                style={[styles.playerName, { color: theme.text }]}
                numberOfLines={1}
              >
                {bottomMeta.name}
              </Text>
              <Text style={[styles.eloBadge, { color: theme.textMuted }]}>
                ({bottomMeta.elo})
              </Text>
            </View>
            <CapturedPiecesBar
              fen={displayedPos.fen}
              perspective={bottomColor}
            />
          </View>
        </View>
        <MobileChessClock
          remainingMs={
            bottomColor === "white" ? state.white_time_ms : state.black_time_ms
          }
          serverTsMs={state.server_ts_ms}
          active={state.clocks_running && state.turn === bottomColor}
          onFlagged={handleClaimTimeout}
        />
      </View>

      {/* Move History Ribbon */}
      <MoveHistoryRibbon
        movesSan={state.moves_san}
        viewPly={viewPly}
        fen={displayedPos.fen}
        onSelectPly={setViewPly}
      />

      {/* Action Controls */}
      <View
        style={[
          styles.controlsCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.controlsHeader}>
          <Text style={[styles.turnLabel, { color: theme.text }]}>
            {state.status === "active"
              ? state.turn === "white"
                ? "⬜ White to move"
                : "⬛ Black to move"
              : state.status === "waiting"
                ? "Waiting for opponent..."
                : `${resultHeadline} · ${formatTermination(state.termination_reason)}`}
          </Text>
          {playerColor === null ? (
            <Text style={[styles.spectateTag, { color: theme.textMuted }]}>
              Spectating
            </Text>
          ) : null}
        </View>

        <View style={styles.actionRow}>
          {!state.is_ai ? (
            <Pressable
              onPress={() => setChatOpen(true)}
              style={[
                styles.actionBtn,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
            >
              <Text style={{ color: theme.text, fontWeight: "700", fontSize: 13 }}>
                💬 Chat{unreadChat > 0 ? ` (${unreadChat})` : ""}
              </Text>
            </Pressable>
          ) : null}

          {canAbort ? (
            <Pressable
              onPress={handleAbort}
              style={[
                styles.actionBtn,
                { borderColor: theme.warning, backgroundColor: theme.surfaceAlt },
              ]}
            >
              <Text
                style={{ color: theme.warning, fontWeight: "700", fontSize: 13 }}
              >
                Abort
              </Text>
            </Pressable>
          ) : null}

          {playerColor !== null &&
          state.status === "active" &&
          !state.is_ai &&
          !hasIncomingDraw ? (
            <Pressable
              disabled={state.draw_offer_by === auth.userId}
              onPress={handleOfferDraw}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  opacity: state.draw_offer_by === auth.userId ? 0.5 : 1,
                },
              ]}
            >
              <Text style={{ color: theme.text, fontWeight: "700", fontSize: 13 }}>
                {state.draw_offer_by === auth.userId ? "Draw Sent" : "Draw ½"}
              </Text>
            </Pressable>
          ) : null}

          {playerColor !== null && state.status === "active" ? (
            <>
              <Pressable
                onPress={handleResign}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: confirmResign
                      ? theme.error
                      : theme.surfaceAlt,
                    borderColor: theme.error,
                  },
                ]}
              >
                <Text
                  style={{
                    color: confirmResign ? "#FFFFFF" : theme.error,
                    fontWeight: "700",
                    fontSize: 13,
                  }}
                >
                  {confirmResign ? "Confirm Resign?" : "Resign 🏳️"}
                </Text>
              </Pressable>
              {confirmResign ? (
                <Pressable
                  onPress={() => setConfirmResign(false)}
                  style={[styles.actionBtn, { borderColor: theme.border }]}
                >
                  <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                    Cancel
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : null}

          {playerColor !== null &&
          (state.status === "completed" || state.status === "aborted") ? (
            <Pressable
              disabled={!state.is_ai && state.rematch_offer_by === auth.userId}
              onPress={handleRematch}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.primary,
                  borderColor: theme.primary,
                  opacity:
                    !state.is_ai && state.rematch_offer_by === auth.userId
                      ? 0.6
                      : 1,
                },
              ]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>
                {hasIncomingRematch
                  ? "Accept Rematch ⚔️"
                  : state.rematch_offer_by === auth.userId
                    ? "Rematch Sent..."
                    : "Rematch 🔄"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* PvP Chat Modal */}
      {!state.is_ai ? (
        <GameChatModal
          visible={chatOpen}
          messages={chatMessages}
          currentUserId={auth.userId}
          disabled={!connected}
          onClose={() => setChatOpen(false)}
          onSendMessage={handleSendChat}
        />
      ) : null}

      {/* Game Over Modal */}
      <Modal
        visible={showGameOverModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowGameOverModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.gameOverCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.gameOverTitle, { color: theme.text }]}>
              {resultHeadline}
            </Text>
            <Text style={[styles.gameOverSub, { color: theme.textMuted }]}>
              {formatTermination(state.termination_reason)}
            </Text>

            {state.rating_changes ? (
              <View
                style={[
                  styles.eloBox,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                ]}
              >
                <View style={styles.eloCol}>
                  <Text style={[styles.eloName, { color: theme.text }]}>
                    {state.white_player?.username ?? "White"}
                  </Text>
                  <Text style={[styles.eloDelta, { color: theme.textMuted }]}>
                    {state.rating_changes.white_before} →{" "}
                    {state.rating_changes.white_after} (
                    {state.rating_changes.white_after -
                      state.rating_changes.white_before >=
                    0
                      ? `+${state.rating_changes.white_after - state.rating_changes.white_before}`
                      : state.rating_changes.white_after -
                        state.rating_changes.white_before}
                    )
                  </Text>
                </View>
                <View style={styles.eloCol}>
                  <Text style={[styles.eloName, { color: theme.text }]}>
                    {state.black_player?.username ?? "Black"}
                  </Text>
                  <Text style={[styles.eloDelta, { color: theme.textMuted }]}>
                    {state.rating_changes.black_before} →{" "}
                    {state.rating_changes.black_after} (
                    {state.rating_changes.black_after -
                      state.rating_changes.black_before >=
                    0
                      ? `+${state.rating_changes.black_after - state.rating_changes.black_before}`
                      : state.rating_changes.black_after -
                        state.rating_changes.black_before}
                    )
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.gameOverActions}>
              {playerColor !== null ? (
                <Pressable
                  onPress={handleRematch}
                  style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
                >
                  <Text style={styles.primaryBtnText}>
                    {hasIncomingRematch ? "Accept Rematch" : "Rematch 🔄"}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setShowGameOverModal(false)}
                style={[
                  styles.secondaryBtn,
                  { borderColor: theme.border, backgroundColor: theme.surfaceAlt },
                ]}
              >
                <Text style={{ color: theme.text, fontWeight: "700" }}>
                  Review Board
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  router.replace(
                    state.is_ai ? "/(tabs)/computer" : "/(tabs)/pvp"
                  )
                }
                style={styles.ghostBtn}
              >
                <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                  Back to Lobby
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: "600",
  },
  errorText: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  container: {
    padding: 8,
    gap: 8,
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  topLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  modeLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  pill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  topActions: {
    flexDirection: "row",
    gap: 6,
  },
  iconBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  bannerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  bannerActions: {
    flexDirection: "row",
    gap: 6,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  playerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  playerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  playerName: {
    fontSize: 14,
    fontWeight: "700",
    maxWidth: 155,
  },
  eloBadge: {
    fontSize: 12,
    fontWeight: "600",
  },
  controlsCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  controlsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  turnLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  spectateTag: {
    fontSize: 12,
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  gameOverCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  gameOverTitle: {
    fontSize: 22,
    fontWeight: "800",
  },
  gameOverSub: {
    fontSize: 14,
  },
  eloBox: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 6,
    gap: 8,
  },
  eloCol: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  eloName: {
    fontWeight: "700",
    fontSize: 13,
  },
  eloDelta: {
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  gameOverActions: {
    width: "100%",
    gap: 8,
    marginTop: 10,
  },
  primaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  secondaryBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  ghostBtn: {
    paddingVertical: 8,
    alignItems: "center",
  },
});
