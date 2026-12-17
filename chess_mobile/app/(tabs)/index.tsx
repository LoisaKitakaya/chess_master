import { useRouter } from "expo-router";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { QuickPlayGrid } from "../../src/components/chess/QuickPlayGrid";
import { useAuth } from "../../src/context/AuthContext";
import { useTheme } from "../../src/context/ThemeContext";

export default function HomeTab() {
  const router = useRouter();
  const { auth } = useAuth();
  const { theme } = useTheme();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
    >
      {/* Hero Banner */}
      <View
        style={[
          styles.hero,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.heroTitle, { color: theme.text }]}>
          Chess Master ♟️
        </Text>
        <Text style={[styles.heroSubtitle, { color: theme.textMuted }]}>
          Real-time Bullet, Blitz & Rapid matchmaking, 1-tap friend invites, or
          Stockfish 17.1 AI — no signup required for casual play.
        </Text>

        <View style={styles.heroButtons}>
          {auth.isAuthenticated ? (
            <Pressable
              onPress={() => router.push("/(tabs)/profile")}
              style={[
                styles.statusPill,
                { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.statusText, { color: theme.text }]}>
                Signed in as {auth.username}
                {auth.isGuest ? " (Guest)" : ""}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push("/auth/signin")}
              style={[styles.authBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.authBtnText}>Sign In / Register</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Quick-Play Matchmaking Grid */}
      <QuickPlayGrid />

      {/* Quick Shortcuts */}
      <View style={styles.shortcutRow}>
        <Pressable
          onPress={() => router.push("/(tabs)/pvp")}
          style={[
            styles.shortcutCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={styles.shortcutIcon}>⚔️</Text>
          <Text style={[styles.shortcutTitle, { color: theme.text }]}>
            Open PvP Lobby
          </Text>
          <Text style={[styles.shortcutSub, { color: theme.textMuted }]}>
            Browse or host custom tables
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push("/(tabs)/computer")}
          style={[
            styles.shortcutCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={styles.shortcutIcon}>🤖</Text>
          <Text style={[styles.shortcutTitle, { color: theme.text }]}>
            Custom Stockfish
          </Text>
          <Text style={[styles.shortcutSub, { color: theme.textMuted }]}>
            Pick levels 1–8 & tutorial
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 14,
    paddingBottom: 32,
  },
  hero: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 8,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "900",
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  heroButtons: {
    flexDirection: "row",
    marginTop: 6,
  },
  authBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  authBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  shortcutRow: {
    flexDirection: "row",
    gap: 10,
  },
  shortcutCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  shortcutIcon: {
    fontSize: 22,
  },
  shortcutTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  shortcutSub: {
    fontSize: 12,
  },
});
