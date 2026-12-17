import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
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
import type {
  ColorPreference,
  GameSummary,
  GameVariant,
} from "../../src/types/api";
import { formatTimeControl } from "../../src/utils/formatting";

const LOBBY_TIME_CONTROLS = [
  { label: "3+2 Blitz", initialMs: 180_000, incrementMs: 2_000 },
  { label: "5+0 Blitz", initialMs: 300_000, incrementMs: 0 },
  { label: "10+0 Rapid", initialMs: 600_000, incrementMs: 0 },
  { label: "15+10 Rapid", initialMs: 900_000, incrementMs: 10_000 },
] as const;

export default function PvPLobbyTab() {
  const router = useRouter();
  const { auth, signIn } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [tab, setTab] = useState<"active" | "ended">("active");
  const [activeGames, setActiveGames] = useState<GameSummary[]>([]);
  const [endedGames, setEndedGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [variant, setVariant] = useState<GameVariant>("standard");
  const [colorPref, setColorPref] = useState<ColorPreference>("white");
  const [tcIdx, setTcIdx] = useState(2);
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [activeRes, endedRes] = await Promise.allSettled([
        api.games.listActivePvp(),
        auth.isAuthenticated
          ? api.games.listMyEndedPvp()
          : Promise.resolve([] as GameSummary[]),
      ]);
      if (activeRes.status === "fulfilled") setActiveGames(activeRes.value);
      if (endedRes.status === "fulfilled") setEndedGames(endedRes.value);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [auth.isAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const ensureAuthForGame = async (isRanked: boolean): Promise<boolean> => {
    if (auth.isAuthenticated) {
      if (isRanked && auth.isGuest) {
        toast.error("Claim a permanent account to play Ranked games.");
        return false;
      }
      return true;
    }
    if (isRanked) {
      toast.error("Sign in to play Ranked games.");
      router.push("/auth/signin");
      return false;
    }
    try {
      const guest = await api.auth.guest();
      await signIn(guest.access_token, guest.user);
      toast.success(`Playing as ${guest.user.username}`);
      return true;
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : "Guest sign-in failed.");
      return false;
    }
  };

  const handleCreateGame = async () => {
    const ok = await ensureAuthForGame(variant === "ranked");
    if (!ok) return;

    setCreating(true);
    try {
      const tc = LOBBY_TIME_CONTROLS[tcIdx] ?? LOBBY_TIME_CONTROLS[2];
      const game = await api.games.createPvp({
        variant,
        color_preference: colorPref,
        time_control_initial_ms: tc.initialMs,
        time_control_increment_ms: tc.incrementMs,
      });
      setModalOpen(false);
      toast.success("PvP table created!");
      router.push(`/game/pvp/${game.id}?move=play`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create PvP game."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleOpenGame = async (game: GameSummary, action: "join" | "play" | "spectate") => {
    if (action !== "spectate") {
      const ok = await ensureAuthForGame(game.variant === "ranked");
      if (!ok) return;
    }
    router.push(`/game/pvp/${game.id}?move=${action}`);
  };

  const isParticipant = (game: GameSummary): boolean => {
    if (!auth.userId) return false;
    return (
      game.white_player?.id === auth.userId ||
      game.black_player?.id === auth.userId
    );
  };

  const hasOpenSeat = (game: GameSummary): boolean =>
    game.status === "waiting" &&
    (game.white_player === null || game.black_player === null);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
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
        {/* Top Action Bar */}
        <View style={styles.topRow}>
          <View
            style={[
              styles.tabs,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Pressable
              onPress={() => setTab("active")}
              style={[
                styles.tabBtn,
                tab === "active" && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={{
                  color: tab === "active" ? "#FFFFFF" : theme.textMuted,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                Open & Active ({activeGames.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab("ended")}
              style={[
                styles.tabBtn,
                tab === "ended" && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={{
                  color: tab === "ended" ? "#FFFFFF" : theme.textMuted,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                My Ended ({endedGames.length})
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setModalOpen(true)}
            style={[styles.createBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
              + New
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color={theme.primary}
            style={{ marginTop: 40 }}
          />
        ) : tab === "active" ? (
          activeGames.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={{ color: theme.textMuted, textAlign: "center" }}>
                No open PvP tables right now. Tap "+ New" to host one!
              </Text>
            </View>
          ) : (
            activeGames.map((game) => {
              const mine = isParticipant(game);
              const open = hasOpenSeat(game);
              return (
                <View
                  key={game.id}
                  style={[
                    styles.gameCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.matchTitle, { color: theme.text }]}>
                      ⬜ {game.white_player?.username ?? "Open Seat"} vs ⬛{" "}
                      {game.black_player?.username ?? "Open Seat"}
                    </Text>
                    <Text style={[styles.matchMeta, { color: theme.textMuted }]}>
                      {game.variant.toUpperCase()} ·{" "}
                      {formatTimeControl(
                        game.time_control_initial_ms,
                        game.time_control_increment_ms
                      )}{" "}
                      · {game.status}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() =>
                      void handleOpenGame(
                        game,
                        mine ? "play" : open ? "join" : "spectate"
                      )
                    }
                    style={[
                      styles.rowAction,
                      {
                        backgroundColor: mine
                          ? theme.success
                          : open
                            ? theme.primary
                            : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: mine || open ? "#FFFFFF" : theme.text,
                        fontWeight: "700",
                        fontSize: 12,
                      }}
                    >
                      {mine ? "Resume" : open ? "Join ⚔️" : "Watch"}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )
        ) : endedGames.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: theme.textMuted, textAlign: "center" }}>
              {auth.isAuthenticated
                ? "You have not completed any PvP games yet."
                : "Sign in or play a match to view your ended PvP games."}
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
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.matchTitle, { color: theme.text }]}>
                  {game.white_player?.username ?? "White"} vs{" "}
                  {game.black_player?.username ?? "Black"}
                </Text>
                <Text style={[styles.matchMeta, { color: theme.textMuted }]}>
                  {game.variant.toUpperCase()} · Result: {game.result ?? "—"}
                </Text>
              </View>
              <Pressable
                onPress={() => router.push(`/game/replay/${game.id}`)}
                style={[
                  styles.rowAction,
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

      {/* Create PvP Game Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Create PvP Table ⚔️
            </Text>

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
              Game Mode
            </Text>
            <View style={styles.optionRow}>
              {(["standard", "ranked"] as const).map((v) => {
                const blocked = v === "ranked" && auth.isGuest;
                return (
                  <Pressable
                    key={v}
                    disabled={blocked}
                    onPress={() => setVariant(v)}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor:
                          variant === v ? theme.primary : theme.surfaceAlt,
                        opacity: blocked ? 0.45 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: variant === v ? "#FFFFFF" : theme.text,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                    >
                      {v === "standard" ? "Casual" : "Ranked (Elo)"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
              Time Control
            </Text>
            <View style={styles.optionWrap}>
              {LOBBY_TIME_CONTROLS.map((tc, idx) => (
                <Pressable
                  key={tc.label}
                  onPress={() => setTcIdx(idx)}
                  style={[
                    styles.optionChip,
                    {
                      backgroundColor:
                        tcIdx === idx ? theme.primary : theme.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: tcIdx === idx ? "#FFFFFF" : theme.text,
                      fontWeight: "700",
                      fontSize: 13,
                    }}
                  >
                    {tc.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
              Play As
            </Text>
            <View style={styles.optionRow}>
              {(["white", "black", "random"] as const).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColorPref(c)}
                  style={[
                    styles.optionChip,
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
                      fontSize: 13,
                      textTransform: "capitalize",
                    }}
                  >
                    {c}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setModalOpen(false)}
                style={styles.cancelBtn}
              >
                <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                disabled={creating}
                onPress={() => void handleCreateGame()}
                style={[styles.confirmBtn, { backgroundColor: theme.primary }]}
              >
                {creating ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                    Create Match
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 10,
    paddingBottom: 32,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  tabs: {
    flex: 1,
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
  createBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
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
  matchTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  matchMeta: {
    fontSize: 12,
  },
  rowAction: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 20,
    gap: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  optionRow: {
    flexDirection: "row",
    gap: 8,
  },
  optionWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  confirmBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    minWidth: 130,
    alignItems: "center",
  },
});
