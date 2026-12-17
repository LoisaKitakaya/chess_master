import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { api } from "../../../src/api/endpoints";
import { ApiError } from "../../../src/api/http";
import { MobileGameRoom } from "../../../src/components/chess/MobileGameRoom";
import { useAuth } from "../../../src/context/AuthContext";
import { useTheme } from "../../../src/context/ThemeContext";
import { useToast } from "../../../src/context/ToastContext";

export default function PvPGameScreen() {
  const { id, move } = useLocalSearchParams<{ id: string; move?: string }>();
  const router = useRouter();
  const { auth } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();
  const [ready, setReady] = useState(move !== "join");

  useEffect(() => {
    if (!auth.hydrated) return;
    if (!auth.isAuthenticated) {
      router.replace("/auth/signin");
      return;
    }
    if (!id || move !== "join") {
      setReady(true);
      return;
    }

    let active = true;
    setReady(false);
    void api.games
      .joinPvp(id)
      .then(() => {
        if (active) toast.success("Joined PvP match!");
      })
      .catch((err: unknown) => {
        if (active) {
          toast.error(
            err instanceof ApiError ? err.message : "Could not join game."
          );
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [id, move, auth.hydrated, auth.isAuthenticated, router, toast]);

  if (!id || !auth.hydrated || !ready) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.textMuted, marginTop: 10 }}>
          Joining match...
        </Text>
      </View>
    );
  }

  return <MobileGameRoom gameId={id} mode="pvp" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
