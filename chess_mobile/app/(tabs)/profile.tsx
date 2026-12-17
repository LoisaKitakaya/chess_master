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
import { GuestUpgradeModal } from "../../src/components/GuestUpgradeModal";
import { PlayerStatsCard } from "../../src/components/PlayerStatsCard";
import { useAuth } from "../../src/context/AuthContext";
import { THEMES, useTheme, type ThemeId } from "../../src/context/ThemeContext";
import { useToast } from "../../src/context/ToastContext";
import type { UserStatsResponse } from "../../src/types/api";

export default function ProfileTab() {
  const router = useRouter();
  const { auth, signIn, signOut } = useAuth();
  const { theme, themeId, setThemeId } = useTheme();
  const toast = useToast();

  const [stats, setStats] = useState<UserStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const loadStats = useCallback(async () => {
    if (!auth.isAuthenticated) {
      setStats(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setLoading(true);
    try {
      const me = await api.auth.me();
      const userStats = await api.users.stats(me.id);
      setStats(userStats);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to load profile."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [auth.isAuthenticated, toast]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleGuestStart = async () => {
    setGuestLoading(true);
    try {
      const res = await api.auth.guest();
      await signIn(res.access_token, res.user);
      toast.success(`Playing as ${res.user.username}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start guest session."
      );
    } finally {
      setGuestLoading(false);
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
            void loadStats();
          }}
        />
      }
    >
      {!auth.isAuthenticated ? (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.heading, { color: theme.text }]}>
            Join Chess Master ♟️
          </Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Sign in to track your Elo rating, win rates, and ranked matches, or
            jump right in as a guest.
          </Text>
          <Pressable
            onPress={() => router.push("/auth/signin")}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.primaryBtnText}>Sign In</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/auth/signup")}
            style={[
              styles.outlineBtn,
              { borderColor: theme.primary, backgroundColor: theme.surfaceAlt },
            ]}
          >
            <Text style={{ color: theme.primary, fontWeight: "700" }}>
              Create Free Account
            </Text>
          </Pressable>
          <Pressable
            disabled={guestLoading}
            onPress={() => void handleGuestStart()}
            style={[styles.outlineBtn, { borderColor: theme.border }]}
          >
            {guestLoading ? (
              <ActivityIndicator size="small" color={theme.text} />
            ) : (
              <Text style={{ color: theme.text, fontWeight: "600" }}>
                Continue as Guest
              </Text>
            )}
          </Pressable>
        </View>
      ) : (
        <>
          {auth.isGuest ? (
            <View
              style={[
                styles.guestBanner,
                { backgroundColor: theme.surface, borderColor: theme.warning },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.guestTitle, { color: theme.warning }]}>
                  Guest Session
                </Text>
                <Text style={[styles.guestSub, { color: theme.textMuted }]}>
                  Claim a permanent username to unlock Ranked Elo & Leaderboard.
                </Text>
              </View>
              <Pressable
                onPress={() => setUpgradeOpen(true)}
                style={[styles.claimBtn, { backgroundColor: theme.warning }]}
              >
                <Text style={{ color: "#000", fontWeight: "800", fontSize: 12 }}>
                  Claim ⭐
                </Text>
              </Pressable>
            </View>
          ) : null}

          {loading && !stats ? (
            <ActivityIndicator
              size="large"
              color={theme.primary}
              style={{ marginVertical: 32 }}
            />
          ) : stats ? (
            <PlayerStatsCard stats={stats} />
          ) : null}
        </>
      )}

      {/* Theme Selector */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Board & App Theme 🎨
        </Text>
        <View style={styles.themeGrid}>
          {(Object.keys(THEMES) as ThemeId[]).map((id) => {
            const t = THEMES[id];
            const selected = themeId === id;
            return (
              <Pressable
                key={id}
                onPress={() => setThemeId(id)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: t.surfaceAlt,
                    borderColor: selected ? theme.primary : t.border,
                    borderWidth: selected ? 2 : 1,
                  },
                ]}
              >
                <View style={styles.swatchRow}>
                  <View
                    style={[styles.swatch, { backgroundColor: t.boardLight }]}
                  />
                  <View
                    style={[styles.swatch, { backgroundColor: t.boardDark }]}
                  />
                  <View
                    style={[styles.swatch, { backgroundColor: t.primary }]}
                  />
                </View>
                <Text style={[styles.themeLabel, { color: t.text }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {auth.isAuthenticated ? (
        <Pressable
          onPress={() => {
            void signOut();
            toast.show("Signed out.");
          }}
          style={[styles.logoutBtn, { borderColor: theme.error }]}
        >
          <Text style={{ color: theme.error, fontWeight: "700", fontSize: 15 }}>
            Log Out
          </Text>
        </Pressable>
      ) : null}

      <GuestUpgradeModal
        visible={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        onUpgraded={() => void loadStats()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 14,
    paddingBottom: 36,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  heading: {
    fontSize: 22,
    fontWeight: "800",
  },
  sub: {
    fontSize: 13,
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  outlineBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
  guestBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  guestTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  guestSub: {
    fontSize: 12,
    marginTop: 2,
  },
  claimBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  themeChip: {
    width: "48%",
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  swatchRow: {
    flexDirection: "row",
    gap: 4,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  themeLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  logoutBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
});
