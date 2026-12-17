import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { MobileGameRoom } from "../../../src/components/chess/MobileGameRoom";
import { useAuth } from "../../../src/context/AuthContext";
import { useTheme } from "../../../src/context/ThemeContext";

export default function AiGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { auth } = useAuth();
  const { theme } = useTheme();

  useEffect(() => {
    if (auth.hydrated && !auth.isAuthenticated) {
      router.replace("/auth/signin");
    }
  }, [auth.hydrated, auth.isAuthenticated, router]);

  if (!id || !auth.hydrated || !auth.isAuthenticated) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return <MobileGameRoom gameId={id} mode="ai" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
