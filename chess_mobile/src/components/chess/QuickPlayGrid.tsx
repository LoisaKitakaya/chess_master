import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Socket } from "socket.io-client";
import { api } from "../../api/endpoints";
import { ApiError } from "../../api/http";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { createAuthenticatedSocket } from "../../realtime/socket";
import type { GameVariant } from "../../types/api";
import type { MatchFoundPayload, QueueAck } from "../../types/realtime";
import { QUICK_PLAY_POOLS, type TimeControlPreset } from "../../utils/chessHelpers";

export const QuickPlayGrid: React.FC = () => {
  const router = useRouter();
  const { auth, signIn } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [variant, setVariant] = useState<GameVariant>(
    auth.isAuthenticated && !auth.isGuest ? "ranked" : "standard"
  );
  const [searchingPool, setSearchingPool] = useState<TimeControlPreset | null>(
    null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [busy, setBusy] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupQueue = (emitCancel: boolean) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (socketRef.current) {
      if (emitCancel && socketRef.current.connected) {
        socketRef.current.emit("cancel_matchmaking");
      }
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSearchingPool(null);
    setElapsedSeconds(0);
  };

  useEffect(() => {
    return () => cleanupQueue(true);
  }, []);

  const ensureSession = async (allowGuest: boolean): Promise<boolean> => {
    if (auth.isAuthenticated) return true;
    if (!allowGuest) {
      toast.error("Sign in to play Ranked matchmaking.");
      router.push("/auth/signin");
      return false;
    }
    try {
      const guest = await api.auth.guest();
      await signIn(guest.access_token, guest.user);
      toast.success(`Playing as ${guest.user.username}`);
      return true;
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start guest session."
      );
      return false;
    }
  };

  const startMatchmaking = async (pool: TimeControlPreset) => {
    if (variant === "ranked" && (!auth.isAuthenticated || auth.isGuest)) {
      toast.error("Create a free account to play Ranked matchmaking.");
      router.push(auth.isGuest ? "/(tabs)/profile" : "/auth/signin");
      return;
    }

    const ok = await ensureSession(variant === "standard");
    if (!ok) return;

    cleanupQueue(true);
    setSearchingPool(pool);
    setElapsedSeconds(0);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const sock = createAuthenticatedSocket();
    socketRef.current = sock;

    sock.on("connect", () => {
      sock.emit(
        "queue_matchmaking",
        {
          variant,
          time_control_initial_ms: pool.initialMs,
          time_control_increment_ms: pool.incrementMs,
        },
        (ack: QueueAck) => {
          if (!ack?.ok) {
            toast.error(ack?.error ?? "Matchmaking failed");
            cleanupQueue(false);
            return;
          }
          if (ack.status === "matched" && ack.game_id) {
            const gid = ack.game_id;
            cleanupQueue(false);
            toast.success("Opponent found!");
            router.push(`/game/pvp/${gid}?move=play`);
          }
        }
      );
    });

    sock.on("match_found", (payload: MatchFoundPayload) => {
      cleanupQueue(false);
      toast.success(`Matched vs ${payload.opponent}!`);
      router.push(`/game/pvp/${payload.game_id}?move=play`);
    });

    sock.on("connect_error", () => {
      toast.error("Unable to reach matchmaking server.");
      cleanupQueue(false);
    });
  };

  const handleInstantAi = async () => {
    setBusy(true);
    try {
      const ok = await ensureSession(true);
      if (!ok) return;
      const game = await api.games.createAi({
        variant: "standard",
        ai_level: 3,
        color_preference: "white",
      });
      router.push(`/game/ai/${game.id}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start AI match."
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePlayFriend = async () => {
    setBusy(true);
    try {
      const ok = await ensureSession(true);
      if (!ok) return;
      const game = await api.games.createPvp({
        variant: "standard",
        time_control_initial_ms: 600_000,
        time_control_increment_ms: 0,
        color_preference: "random",
      });
      toast.success("Private match ready — share invite link inside!");
      router.push(`/game/pvp/${game.id}?move=play`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create game."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>
          Quick Pairing ⚡
        </Text>
        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
          ]}
        >
          <Pressable
            disabled={searchingPool !== null}
            onPress={() => setVariant("standard")}
            style={[
              styles.segmentBtn,
              variant === "standard" && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: variant === "standard" ? "#FFFFFF" : theme.textMuted },
              ]}
            >
              Casual
            </Text>
          </Pressable>
          <Pressable
            disabled={searchingPool !== null}
            onPress={() => setVariant("ranked")}
            style={[
              styles.segmentBtn,
              variant === "ranked" && { backgroundColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: variant === "ranked" ? "#FFFFFF" : theme.textMuted },
              ]}
            >
              Ranked
            </Text>
          </Pressable>
        </View>
      </View>

      {searchingPool ? (
        <View style={styles.searchingBox}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.searchTitle, { color: theme.text }]}>
            Searching {variant === "ranked" ? "Ranked" : "Casual"}{" "}
            {searchingPool.label} {searchingPool.category}...
          </Text>
          <Text style={[styles.elapsed, { color: theme.textMuted }]}>
            Elapsed: {elapsedSeconds}s
          </Text>
          <Pressable
            onPress={() => cleanupQueue(true)}
            style={[styles.cancelBtn, { borderColor: theme.error }]}
          >
            <Text style={{ color: theme.error, fontWeight: "700" }}>
              Cancel Search
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.grid}>
          {QUICK_PLAY_POOLS.map((pool) => (
            <Pressable
              key={pool.label}
              disabled={busy}
              onPress={() => void startMatchmaking(pool)}
              style={[
                styles.tile,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.tilePrimary, { color: theme.text }]}>
                {pool.label}
              </Text>
              <Text style={[styles.tileSub, { color: theme.textMuted }]}>
                {pool.category}
              </Text>
            </Pressable>
          ))}

          <Pressable
            disabled={busy}
            onPress={() => void handleInstantAi()}
            style={[
              styles.tile,
              {
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.secondary,
              },
            ]}
          >
            <Text style={[styles.tileSpecial, { color: theme.secondary }]}>
              🤖 AI
            </Text>
            <Text style={[styles.tileSub, { color: theme.textMuted }]}>
              Stockfish
            </Text>
          </Pressable>

          <Pressable
            disabled={busy}
            onPress={() => void handlePlayFriend()}
            style={[
              styles.tile,
              {
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.success,
              },
            ]}
          >
            <Text style={[styles.tileSpecial, { color: theme.success }]}>
              🔗 Friend
            </Text>
            <Text style={[styles.tileSub, { color: theme.textMuted }]}>
              Invite Link
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  segmentWrap: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 1,
    padding: 2,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: "700",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tile: {
    width: "31.5%",
    aspectRatio: 1.25,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  tilePrimary: {
    fontSize: 20,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  tileSpecial: {
    fontSize: 16,
    fontWeight: "800",
  },
  tileSub: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: "600",
  },
  searchingBox: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 10,
  },
  searchTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  elapsed: {
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  cancelBtn: {
    marginTop: 6,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
});
