import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../src/api/endpoints";
import { ApiError } from "../../src/api/http";
import { useAuth } from "../../src/context/AuthContext";
import { useTheme } from "../../src/context/ThemeContext";
import { useToast } from "../../src/context/ToastContext";

export default function SignInScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  const handleLogin = async () => {
    const trimmed = username.trim();
    if (!trimmed || !password) {
      toast.error("Please enter both username and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await api.auth.login({ username: trimmed, password });
      await signIn(res.access_token, res.user);
      toast.success(`Welcome back, ${res.user.username}!`);
      router.replace("/(tabs)");
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not sign in."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    setGuestLoading(true);
    try {
      const res = await api.auth.guest();
      await signIn(res.access_token, res.user);
      toast.success(`Playing as ${res.user.username}`);
      router.replace("/(tabs)");
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start guest session."
      );
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[styles.screen, { backgroundColor: theme.bg }]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.title, { color: theme.text }]}>
          Sign In ♟️
        </Text>

        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.surfaceAlt,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="Username"
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={username}
          onChangeText={setUsername}
        />

        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.surfaceAlt,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="Password"
          placeholderTextColor={theme.textMuted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => void handleLogin()}
        />

        <Pressable
          disabled={loading || guestLoading}
          onPress={() => void handleLogin()}
          style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Sign In</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.replace("/auth/signup")}
          style={styles.linkBtn}
        >
          <Text style={{ color: theme.secondary, fontWeight: "600" }}>
            Need an account? Create one
          </Text>
        </Pressable>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <Pressable
          disabled={loading || guestLoading}
          onPress={() => void handleGuest()}
          style={[styles.outlineBtn, { borderColor: theme.border }]}
        >
          {guestLoading ? (
            <ActivityIndicator color={theme.text} />
          ) : (
            <Text style={{ color: theme.text, fontWeight: "700" }}>
              Continue as Guest (Instant Play)
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    padding: 18,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  primaryBtn: {
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  linkBtn: {
    alignItems: "center",
    paddingVertical: 4,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  outlineBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
});
