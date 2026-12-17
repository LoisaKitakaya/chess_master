import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../../src/api/endpoints";
import { useTheme } from "../../src/context/ThemeContext";
import type { GameSummary, UserSummary } from "../../src/types/api";
import {
  avatarColorForName,
  formatTimeControl,
  getInitials,
} from "../../src/utils/formatting";

export default function CommunityTab() {
  const router = useRouter();
  const { theme } = useTheme();

  const [section, setSection] = useState<"leaderboard" | "history">(
    "leaderboard"
  );
  const [players, setPlayers] = useState<UserSummary[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [lbRes, histRes] = await Promise.allSettled([
        api.users.leaderboard(50, 0),
        api.games.listEndedGlobal(),
      ]);
      if (lbRes.status === "fulfilled") setPlayers(lbRes.value);
      if (histRes.status === "fulfilled") setGames(histRes.value);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={theme.primary}
          onRefresh={() => {
            setRefreshing(true);
            void loadData();
          }}
        />
      }
    >
      <View
        style={[
          styles.tabs,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setSection("leaderboard")}
          style={[
            styles.tabBtn,
            section === "leaderboard" && { backgroundColor: theme.primary },
          ]}
        >
          <Text
            style={{
              color: section === "leaderboard" ? "#FFFFFF" : theme.textMuted,
              fontWeight: "700",
            }}
          >
            Leaderboard 🏆
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSection("history")}
          style={[
            styles.tabBtn,
            section === "history" && { backgroundColor: theme.primary },
          ]}
        >
          <Text
            style={{
              color: section === "history" ? "#FFFFFF" : theme.textMuted,
              fontWeight: "700",
            }}
          >
            Match History 📜
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={theme.primary}
          style={{ marginTop: 40 }}
        />
      ) : section === "leaderboard" ? (
        players.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: theme.textMuted, textAlign: "center" }}>
              No registered players on the leaderboard yet.
            </Text>
          </View>
        ) : (
          players.map((p, idx) => (
            <Pressable
              key={p.id}
              onPress={() => router.push(`/player/${p.id}`)}
              style={[
                styles.rowCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.rankNum, { color: theme.textMuted }]}>
                #{idx + 1}
              </Text>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: avatarColorForName(p.username) },
                ]}
              >
                <Text style={styles.avatarText}>{getInitials(p.username)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: theme.text }]}>
                  {p.username}
                </Text>
                <Text style={[styles.meta, { color: theme.textMuted }]}>
                  {p.rank} · {p.wins}W / {p.draws}D / {p.losses}L
                </Text>
              </View>
              <Text style={[styles.elo, { color: theme.primary }]}>
                {p.elo}
              </Text>
            </Pressable>
          ))
        )
      ) : games.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={{ color: theme.textMuted, textAlign: "center" }}>
            No completed games recorded yet.
          </Text>
        </View>
      ) : (
        games.map((game) => (
          <View
            key={game.id}
            style={[
              styles.rowCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.name, { color: theme.text }]}>
                {game.white_player?.username ??
                  (game.is_ai ? `Stockfish L${game.ai_level ?? 3}` : "White")}{" "}
                vs{" "}
                {game.black_player?.username ??
                  (game.is_ai ? `Stockfish L${game.ai_level ?? 3}` : "Black")}
              </Text>
              <Text style={[styles.meta, { color: theme.textMuted }]}>
                {game.variant.toUpperCase()} ·{" "}
                {formatTimeControl(
                  game.time_control_initial_ms,
                  game.time_control_increment_ms
                )}{" "}
                · {game.result ?? "—"}
                {game.termination_reason
                  ? ` (${game.termination_reason.replace(/_/g, " ")})`
                  : ""}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push(`/game/replay/${game.id}`)}
              style={[
                styles.replayBtn,
                { backgroundColor: theme.surfaceAlt },
              ]}
            >
              <Text
                style={{ color: theme.primary, fontWeight: "700", fontSize: 12 }}
              >
                Replay 🎞️
              </Text>
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 10,
    paddingBottom: 32,
  },
  tabs: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    marginBottom: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: "center",
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  rankNum: {
    width: 30,
    fontWeight: "800",
    fontSize: 14,
    textAlign: "center",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  name: {
    fontSize: 15,
    fontWeight: "700",
  },
  meta: {
    fontSize: 12,
    marginTop: 2,
  },
  elo: {
    fontSize: 17,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  replayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
});
