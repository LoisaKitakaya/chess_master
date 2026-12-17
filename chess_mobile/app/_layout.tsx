import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../src/context/AuthContext";
import { ThemeProvider, useTheme } from "../src/context/ThemeContext";
import { ToastProvider } from "../src/context/ToastContext";

const ThemedRootStack: React.FC = () => {
  const { theme } = useTheme();

  return (
    <>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/signin" options={{ title: "Sign In" }} />
        <Stack.Screen name="auth/signup" options={{ title: "Create Account" }} />
        <Stack.Screen name="player/[id]" options={{ title: "Player Profile" }} />
        <Stack.Screen name="game/pvp/[id]" options={{ title: "PvP Match" }} />
        <Stack.Screen name="game/ai/[id]" options={{ title: "vs Stockfish" }} />
        <Stack.Screen name="game/replay/[id]" options={{ title: "Game Replay" }} />
      </Stack>
    </>
  );
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <ThemedRootStack />
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
