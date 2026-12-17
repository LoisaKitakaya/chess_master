import * as SecureStore from "expo-secure-store";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";

export type ThemeId = "dark" | "light" | "emerald" | "dracula";

export interface AppTheme {
  id: ThemeId;
  label: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  secondary: string;
  success: string;
  warning: string;
  error: string;
  boardLight: string;
  boardDark: string;
  boardLastMove: string;
  boardSelected: string;
  boardCheck: string;
}

export const THEMES: Record<ThemeId, AppTheme> = {
  dark: {
    id: "dark",
    label: "Midnight Dark",
    isDark: true,
    bg: "#0B1120",
    surface: "#151F32",
    surfaceAlt: "#1E293B",
    border: "#2D3B55",
    text: "#F8FAFC",
    textMuted: "#94A3B8",
    primary: "#6366F1",
    primaryText: "#FFFFFF",
    secondary: "#0EA5E9",
    success: "#22C55E",
    warning: "#F59E0B",
    error: "#EF4444",
    boardLight: "#F0D9B5",
    boardDark: "#B58863",
    boardLastMove: "rgba(245, 196, 66, 0.45)",
    boardSelected: "rgba(99, 102, 241, 0.50)",
    boardCheck: "rgba(239, 68, 68, 0.65)",
  },
  light: {
    id: "light",
    label: "Classic Light",
    isDark: false,
    bg: "#F1F5F9",
    surface: "#FFFFFF",
    surfaceAlt: "#E2E8F0",
    border: "#CBD5E1",
    text: "#0F172A",
    textMuted: "#475569",
    primary: "#4F46E5",
    primaryText: "#FFFFFF",
    secondary: "#0284C7",
    success: "#16A34A",
    warning: "#D97706",
    error: "#DC2626",
    boardLight: "#F0D9B5",
    boardDark: "#B58863",
    boardLastMove: "rgba(245, 196, 66, 0.50)",
    boardSelected: "rgba(79, 70, 229, 0.42)",
    boardCheck: "rgba(220, 38, 38, 0.65)",
  },
  emerald: {
    id: "emerald",
    label: "Tournament Green",
    isDark: true,
    bg: "#071813",
    surface: "#0F2921",
    surfaceAlt: "#16382E",
    border: "#225444",
    text: "#ECFDF5",
    textMuted: "#86EFAC",
    primary: "#10B981",
    primaryText: "#042F2E",
    secondary: "#14B8A6",
    success: "#22C55E",
    warning: "#FBBF24",
    error: "#F87171",
    boardLight: "#EEEED2",
    boardDark: "#769656",
    boardLastMove: "rgba(246, 246, 105, 0.55)",
    boardSelected: "rgba(16, 185, 129, 0.45)",
    boardCheck: "rgba(239, 68, 68, 0.68)",
  },
  dracula: {
    id: "dracula",
    label: "Dracula",
    isDark: true,
    bg: "#191A21",
    surface: "#282A36",
    surfaceAlt: "#343746",
    border: "#44475A",
    text: "#F8F8F2",
    textMuted: "#BD93F9",
    primary: "#BD93F9",
    primaryText: "#191A21",
    secondary: "#8BE9FD",
    success: "#50FA7B",
    warning: "#FFB86C",
    error: "#FF5555",
    boardLight: "#E6E1F4",
    boardDark: "#6D5B97",
    boardLastMove: "rgba(241, 250, 140, 0.45)",
    boardSelected: "rgba(189, 147, 249, 0.55)",
    boardCheck: "rgba(255, 85, 85, 0.72)",
  },
};

const THEME_STORAGE_KEY = "chess_master_theme";

async function readSavedTheme(): Promise<ThemeId | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? window.localStorage.getItem(THEME_STORAGE_KEY)
        : await SecureStore.getItemAsync(THEME_STORAGE_KEY);
    if (raw && raw in THEMES) return raw as ThemeId;
  } catch {
    // ignore storage errors
  }
  return null;
}

async function saveTheme(id: ThemeId): Promise<void> {
  try {
    if (Platform.OS === "web") {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);
    } else {
      await SecureStore.setItemAsync(THEME_STORAGE_KEY, id);
    }
  } catch {
    // ignore storage errors
  }
}

interface ThemeContextValue {
  theme: AppTheme;
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [themeId, setThemeIdState] = useState<ThemeId>("dark");

  useEffect(() => {
    void readSavedTheme().then((saved) => {
      if (saved) setThemeIdState(saved);
    });
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    void saveTheme(id);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: THEMES[themeId],
      themeId,
      setThemeId,
    }),
    [themeId, setThemeId]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
