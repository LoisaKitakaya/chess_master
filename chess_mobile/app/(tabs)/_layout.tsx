import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";
import { useTheme } from "../../src/context/ThemeContext";

export default function TabsLayout() {
  const { theme } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Play",
          headerTitle: "Chess Master ♟️",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="flash-outline"
              size={size}
              color={typeof color === "string" ? color : theme.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="pvp"
        options={{
          title: "PvP",
          headerTitle: "PvP Lobby ⚔️",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="people-outline"
              size={size}
              color={typeof color === "string" ? color : theme.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="computer"
        options={{
          title: "Stockfish",
          headerTitle: "Play vs Computer 🤖",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="hardware-chip-outline"
              size={size}
              color={typeof color === "string" ? color : theme.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "History",
          headerTitle: "Leaderboard & History 🏆",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="trophy-outline"
              size={size}
              color={typeof color === "string" ? color : theme.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: "Profile & Settings",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="person-circle-outline"
              size={size}
              color={typeof color === "string" ? color : theme.primary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
