import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../../src/api/endpoints";
import { ApiError } from "../../../src/api/http";
import { CapturedPiecesBar } from "../../../src/components/chess/CapturedPiecesBar";
import { MobileChessBoard } from "../../../src/components/chess/MobileChessBoard";
import { MoveHistoryRibbon } from "../../../src/components/chess/MoveHistoryRibbon";
import { useTheme } from "../../../src/context/ThemeContext";
import type { GameSummary } from "../../../src/types/api";
import type { PieceColor } from "../../../src/types/realtime";
import { INITIAL_FEN } from "../../../src/utils/chessHelpers";
import {
  avatarColorForName,
  formatTermination,
  formatTimeControl,
  getInitials,
} from "../../../src/utils/formatting";
import { parsePgnTimeline } from "../../../src/utils/pgnReplay";

export default function GameReplayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();

  const [game, setGame] = useState<GameSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewPly, setViewPly] = useState(0);
  const [orientation, setOrientation] = useState<PieceColor>("white");
  const [autoPlay, setAutoPlay] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    setAutoPlay(false);

    void api.games
      .getById(id)
      .then((fetched) => {
        if (!active) return;
        setGame(fetched);
        const parsed = parsePgnTimeline(fetched.pgn, fetched.fen);
        setViewPly(parsed.movesSan.length);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Could not load replay."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const timeline = useMemo(() => {
    if (!game) {
      return { fens: [INITIAL_FEN], movesSan: [], lastMoves: [null] };
    }
    return parsePgnTimeline(game.pgn, game.fen);
  }, [game]);

  useEffect(() => {
    if (!autoPlay) return;
    const maxPly = timeline.movesSan.length;
    if (viewPly >= maxPly) {
      setViewPly(0);
    }

    const timer = setInterval(() => {
      setViewPly((prev) => {
        if (prev >= maxPly) {
          setAutoPlay(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);

    return () => clearInterval(timer);
  }, [autoPlay, timeline.movesSan.length, viewPly]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!game) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text style={{ color: theme.error, fontWeight: "700" }}>
          {error ?? "Game replay not found."}
        </Text>
      </View>
    );
  }

  const currentFen = timeline.fens[viewPly] ?? INITIAL_FEN;
  const currentLastMove = timeline.lastMoves[viewPly] ?? null;
  const turnColor: PieceColor = currentFen.split(" ")[1] === "b" ? "black" : "white";
  const topColor: PieceColor = orientation === "white" ? "black" : "white";
  const bottomColor: PieceColor = orientation;

  const playerInfo = (color: PieceColor) => {
    const p = color === "white" ? game.white_player : game.black_player;
    if (p) return { name: p.username, elo: `${p.elo}` };
    return {
      name: game.is_ai ? `Stockfish L${game.ai_level ?? 3}` : "Unknown",
      elo: game.is_ai ? "AI" : "—",
    };
  };

  const top = playerInfo(topColor);
  const bottom = playerInfo(bottomColor);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
    >
      {/* Replay Top Bar */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.metaGroup}>
          <Text style={[styles.resultBadge, { color: theme.primary }]}>
            {game.result ?? game.status}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {game.variant.toUpperCase()} ·{" "}
            {formatTimeControl(
              game.time_control_initial_ms,
              game.time_control_increment_ms
            )}
          </Text>
        </View>
        <View style={styles.topBtns}>
          <Pressable
            disabled={timeline.movesSan.length === 0}
            onPress={() => setAutoPlay((v) => !v)}
            style={[
              styles.smallBtn,
              {
                backgroundColor: autoPlay ? theme.warning : theme.primary,
                opacity: timeline.movesSan.length === 0 ? 0.5 : 1,
              },
            ]}
          >
            <Text
              style={{
                color: autoPlay ? "#000" : "#FFFFFF",
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {autoPlay ? "⏸ Pause" : "▶ Play"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() =>
              setOrientation((o) => (o === "white" ? "black" : "white"))
            }
            style={[styles.smallBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={{ color: theme.text, fontWeight: "700", fontSize: 12 }}>
              ⇅ Flip
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Top Player */}
      <View
        style={[
          styles.playerBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View
          style={[styles.avatar, { backgroundColor: avatarColorForName(top.name) }]}
        >
          <Text style={styles.avatarText}>{getInitials(top.name)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.playerName, { color: theme.text }]}>
            {top.name} ({top.elo})
          </Text>
          <CapturedPiecesBar fen={currentFen} perspective={topColor} />
        </View>
      </View>

      {/* Read-only Board */}
      <MobileChessBoard
        fen={currentFen}
        orientation={orientation}
        turnColor={turnColor}
        playerColor={null}
        interactive={false}
        lastMove={currentLastMove}
        onMove={() => {}}
      />

      {/* Bottom Player */}
      <View
        style={[
          styles.playerBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View
          style={[
            styles.avatar,
            { backgroundColor: avatarColorForName(bottom.name) },
          ]}
        >
          <Text style={styles.avatarText}>{getInitials(bottom.name)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.playerName, { color: theme.text }]}>
            {bottom.name} ({bottom.elo})
          </Text>
          <CapturedPiecesBar fen={currentFen} perspective={bottomColor} />
        </View>
      </View>

      {/* Scrubber Ribbon */}
      <MoveHistoryRibbon
        movesSan={timeline.movesSan}
        viewPly={viewPly}
        fen={currentFen}
        onSelectPly={(ply) => {
          setAutoPlay(false);
          setViewPly(ply);
        }}
      />

      {/* Summary & Elo Snapshot */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.summaryTitle, { color: theme.text }]}>
          {formatTermination(game.termination_reason)}
        </Text>
        {game.white_elo_before !== null &&
        game.white_elo_after !== null &&
        game.black_elo_before !== null &&
        game.black_elo_after !== null ? (
          <View style={styles.eloRow}>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              White: {game.white_elo_before} → {game.white_elo_after}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              Black: {game.black_elo_before} → {game.black_elo_after}
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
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
  metaGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  resultBadge: {
    fontWeight: "800",
    fontSize: 15,
  },
  topBtns: {
    flexDirection: "row",
    gap: 6,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  playerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 12,
  },
  playerName: {
    fontSize: 14,
    fontWeight: "700",
  },
  summaryCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  eloRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
