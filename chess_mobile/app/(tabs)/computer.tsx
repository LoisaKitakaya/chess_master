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
import { ApiError } from "../../src/api/http";
import { useAuth } from "../../src/context/AuthContext";
import { useTheme } from "../../src/context/ThemeContext";
import { useToast } from "../../src/context/ToastContext";
import type { ColorPreference, GameSummary } from "../../src/types/api";
import { AI_LEVELS } from "../../src/utils/chessHelpers";
import { formatTimeControl } from "../../src/utils/formatting";
import { CHESS_TUTORIAL_SECTIONS } from "../../src/utils/tutorial";

export default function ComputerTab() {
  const router = useRouter();
  const { auth, signIn } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [aiLevel, setAiLevel] = useState(3);
  const [colorPref, setColorPref] = useState<ColorPreference>("white");
  const [creating, setCreating] = useState(false);

  const [subTab, setSubTab] = useState<"active" | "ended" | "tutorial">(
    "active"
  );
  const [activeGames, setActiveGames] = useState<GameSummary[]>([]);
  const [endedGames, setEndedGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadGames = useCallback(async () => {
    if (!auth.isAuthenticated) {
      setActiveGames([]);
      setEndedGames([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const [activeRes, endedRes] = await Promise.allSettled([
        api.games.listMyActiveAi(),
        api.games.listMyEndedAi(),
      ]);
      if (activeRes.status === "fulfilled") setActiveGames(activeRes.value);
      if (endedRes.status === "fulfilled") setEndedGames(endedRes.value);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [auth.isAuthenticated]);

  useEffect(() => {
    void loadGames();
  }, [loadGames]);

  const handleStartAi = async () => {
    setCreating(true);
    try {
      if (!auth.isAuthenticated) {
        const guest = await api.auth.guest();
        await signIn(guest.access_token, guest.user);
        toast.success(`Playing as ${guest.user.username}`);
      }
      const game = await api.games.createAi({
        variant: "standard",
        ai_level: aiLevel,
        color_preference: colorPref,
      });
      router.push(`/game/ai/${game.id}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start AI game."
      );
    } finally {
      setCreating(false);
    }
  };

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
            void loadGames();
          }}
        />
      }
    >
      {/* AI Configuration Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Stockfish 17.1 Difficulty
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.levelScroll}
        >
          {AI_LEVELS.map((lvl) => {
            const selected = aiLevel === lvl.level;
            return (
              <Pressable
                key={lvl.level}
                onPress={() => setAiLevel(lvl.level)}
                style={[
                  styles.levelChip,
                  {
                    backgroundColor: selected ? theme.primary : theme.surfaceAlt,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? "#FFFFFF" : theme.text,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  L{lvl.level}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={[styles.levelDesc, { color: theme.textMuted }]}>
          {AI_LEVELS.find((l) => l.level === aiLevel)?.label}
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 4 }]}>
          Play As
        </Text>
        <View style={styles.colorRow}>
          {(["white", "black", "random"] as const).map((c) => (
            <Pressable
              key={c}
              onPress={() => setColorPref(c)}
              style={[
                styles.colorChip,
                {
                  backgroundColor:
                    colorPref === c ? theme.primary : theme.surfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: colorPref === c ? "#FFFFFF" : theme.text,
                  fontWeight: "700",
                  textTransform: "capitalize",
                }}
              >
                {c}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          disabled={creating}
          onPress={() => void handleStartAi()}
          style={[styles.startBtn, { backgroundColor: theme.primary }]}
        >
          {creating ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.startBtnText}>Start AI Match ♟️</Text>
          )}
        </Pressable>
      </View>

      {/* Sub-tabs */}
      <View
        style={[
          styles.tabs,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {(
          [
            { id: "active", label: `Active (${activeGames.length})` },
            { id: "ended", label: `Ended (${endedGames.length})` },
            { id: "tutorial", label: "Tutorial 📖" },
          ] as const
        ).map((item) => (
          <Pressable
            key={item.id}
            onPress={() => setSubTab(item.id)}
            style={[
              styles.tabBtn,
              subTab === item.id && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={{
                color: subTab === item.id ? "#FFFFFF" : theme.textMuted,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {subTab === "tutorial" ? (
        <View style={{ gap: 10 }}>
          {CHESS_TUTORIAL_SECTIONS.map((sec) => (
            <View
              key={sec.title}
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: theme.primary }]}>
                {sec.title}
              </Text>
              {sec.body.map((paragraph, idx) => (
                <Text
                  key={idx}
                  style={[styles.tutorialText, { color: theme.text }]}
                >
                  {paragraph}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : loading ? (
        <ActivityIndicator
          size="large"
          color={theme.primary}
          style={{ marginTop: 24 }}
        />
      ) : subTab === "active" ? (
        activeGames.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: theme.textMuted, textAlign: "center" }}>
              No active AI matches. Pick a level above to play!
            </Text>
          </View>
        ) : (
          activeGames.map((game) => (
            <View
              key={game.id}
              style={[
                styles.gameCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.gameTitle, { color: theme.text }]}>
                  {game.white_player?.username ??
                    `Stockfish L${game.ai_level ?? 3}`}{" "}
                  vs{" "}
                  {game.black_player?.username ??
                    `Stockfish L${game.ai_level ?? 3}`}
                </Text>
                <Text style={[styles.gameMeta, { color: theme.textMuted }]}>
                  Level {game.ai_level ?? 3} ·{" "}
                  {formatTimeControl(
                    game.time_control_initial_ms,
                    game.time_control_increment_ms
                  )}
                </Text>
              </View>
              <Pressable
                onPress={() => router.push(`/game/ai/${game.id}`)}
                style={[styles.rowBtn, { backgroundColor: theme.success }]}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 12 }}>
                  Resume
                </Text>
              </Pressable>
            </View>
          ))
        )
      ) : endedGames.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={{ color: theme.textMuted, textAlign: "center" }}>
            No completed AI matches yet.
          </Text>
        </View>
      ) : (
        endedGames.map((game) => (
          <View
            key={game.id}
            style={[
              styles.gameCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.gameTitle, { color: theme.text }]}>
                {game.white_player?.username ??
                  `Stockfish L${game.ai_level ?? 3}`}{" "}
                vs{" "}
                {game.black_player?.username ??
                  `Stockfish L${game.ai_level ?? 3}`}
              </Text>
              <Text style={[styles.gameMeta, { color: theme.textMuted }]}>
                Level {game.ai_level ?? 3} · Result: {game.result ?? "—"}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push(`/game/replay/${game.id}`)}
              style={[styles.rowBtn, { backgroundColor: theme.surfaceAlt }]}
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
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  levelScroll: {
    gap: 8,
  },
  levelChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  levelDesc: {
    fontSize: 12,
    fontWeight: "600",
  },
  colorRow: {
    flexDirection: "row",
    gap: 8,
  },
  colorChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
  },
  startBtn: {
    marginTop: 4,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
  },
  startBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
  tabs: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
  },
  gameCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  gameTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  gameMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  rowBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tutorialText: {
    fontSize: 13,
    lineHeight: 19,
  },
});
