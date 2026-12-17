import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../api/endpoints";
import { ApiError } from "../api/http";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";

interface GuestUpgradeModalProps {
  visible: boolean;
  onClose: () => void;
  onUpgraded?: () => void;
}

export const GuestUpgradeModal: React.FC<GuestUpgradeModalProps> = ({
  visible,
  onClose,
  onUpgraded,
}) => {
  const { signIn } = useAuth();
  const { theme } = useTheme();
  const toast = useToast();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmed = username.trim();
    if (!trimmed || !password || !confirmPassword) {
      toast.error("All fields are required.");
      return;
    }
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.upgradeGuest({
        username: trimmed,
        password,
        confirm_password: confirmPassword,
      });
      await signIn(res.access_token, res.user);
      toast.success(`Welcome, ${res.user.username}! Ranked play unlocked.`);
      setUsername("");
      setPassword("");
      setConfirmPassword("");
      onUpgraded?.();
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not upgrade account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.backdrop}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>
            Claim Permanent Account ⭐
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Keep your match history and unlock Ranked Elo matchmaking & the
            Leaderboard.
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
            placeholder="Choose username (3-32 chars)"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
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
            placeholder="Password (min 8 chars)"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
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
            placeholder="Confirm password"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              disabled={submitting}
              onPress={() => void handleSubmit()}
              style={[styles.saveBtn, { backgroundColor: theme.primary }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
                  Save Account
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    minWidth: 120,
    alignItems: "center",
  },
});
