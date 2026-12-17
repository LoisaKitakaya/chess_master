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
import { registerUnauthorizedHandler, setAuthToken } from "../api/tokenBridge";
import type { UserSummary } from "../types/api";

interface StoredAuth {
  token: string;
  userId: string;
  username: string;
  isGuest: boolean;
}

export interface AuthState {
  token: string | null;
  userId: string | null;
  username: string | null;
  isGuest: boolean;
  isAuthenticated: boolean;
  hydrated: boolean;
}

interface AuthContextValue {
  auth: AuthState;
  signIn: (
    token: string,
    user: Pick<UserSummary, "id" | "username" | "is_guest">
  ) => Promise<void>;
  signOut: () => Promise<void>;
}

const AUTH_STORAGE_KEY = "chess_master_auth_v1";

async function loadStoredAuth(): Promise<StoredAuth | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? window.localStorage.getItem(AUTH_STORAGE_KEY)
        : await SecureStore.getItemAsync(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof parsed.token === "string" &&
      typeof parsed.userId === "string" &&
      typeof parsed.username === "string"
    ) {
      return {
        token: parsed.token,
        userId: parsed.userId,
        username: parsed.username,
        isGuest: Boolean(parsed.isGuest),
      };
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

async function persistAuth(value: StoredAuth | null): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (value) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(value));
      } else {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
      return;
    }

    if (value) {
      await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(value));
    } else {
      await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [auth, setAuth] = useState<AuthState>({
    token: null,
    userId: null,
    username: null,
    isGuest: false,
    isAuthenticated: false,
    hydrated: false,
  });

  const signOut = useCallback(async () => {
    setAuthToken(null);
    setAuth({
      token: null,
      userId: null,
      username: null,
      isGuest: false,
      isAuthenticated: false,
      hydrated: true,
    });
    await persistAuth(null);
  }, []);

  const signIn = useCallback(
    async (
      token: string,
      user: Pick<UserSummary, "id" | "username" | "is_guest">
    ) => {
      const next: StoredAuth = {
        token,
        userId: user.id,
        username: user.username,
        isGuest: Boolean(user.is_guest),
      };
      setAuthToken(token);
      setAuth({
        ...next,
        isAuthenticated: true,
        hydrated: true,
      });
      await persistAuth(next);
    },
    []
  );

  useEffect(() => {
    let active = true;
    void loadStoredAuth().then((stored) => {
      if (!active) return;
      if (stored) {
        setAuthToken(stored.token);
        setAuth({
          ...stored,
          isAuthenticated: true,
          hydrated: true,
        });
      } else {
        setAuthToken(null);
        setAuth((prev) => ({ ...prev, hydrated: true }));
      }
    });

    registerUnauthorizedHandler(() => {
      void signOut();
    });

    return () => {
      active = false;
      registerUnauthorizedHandler(null);
    };
  }, [signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({ auth, signIn, signOut }),
    [auth, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
