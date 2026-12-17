import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import type { ChatMessagePayload } from "../../types/realtime";

interface GameChatModalProps {
  visible: boolean;
  messages: ChatMessagePayload[];
  currentUserId: string | null;
  disabled?: boolean;
  onClose: () => void;
  onSendMessage: (text: string) => void;
}

export const GameChatModal: React.FC<GameChatModalProps> = ({
  visible,
  messages,
  currentUserId,
  disabled = false,
  onClose,
  onSendMessage,
}) => {
  const { theme } = useTheme();
  const [draft, setDraft] = useState("");
  const listRef = useRef<FlatList<ChatMessagePayload>>(null);

  useEffect(() => {
    if (visible && messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [visible, messages.length]);

  const handleSend = () => {
    const cleaned = draft.trim();
    if (!cleaned || disabled) return;
    onSendMessage(cleaned);
    setDraft("");
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.backdrop}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <Text style={[styles.title, { color: theme.text }]}>
              Game Chat 💬
            </Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={{ color: theme.primary, fontWeight: "700" }}>
                Done
              </Text>
            </Pressable>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.textMuted }]}>
                Say hello to your opponent!
              </Text>
            }
            renderItem={({ item }) => {
              const isMine = item.user_id === currentUserId;
              return (
                <View
                  style={[
                    styles.msgWrap,
                    isMine ? styles.msgMine : styles.msgTheirs,
                  ]}
                >
                  <Text style={[styles.sender, { color: theme.textMuted }]}>
                    {item.username}
                  </Text>
                  <View
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: isMine
                          ? theme.primary
                          : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isMine ? "#FFFFFF" : theme.text,
                        fontSize: 14,
                      }}
                    >
                      {item.message}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          <View style={[styles.inputRow, { borderTopColor: theme.border }]}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surfaceAlt,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
              placeholder="Type a message..."
              placeholderTextColor={theme.textMuted}
              value={draft}
              onChangeText={setDraft}
              maxLength={500}
              editable={!disabled}
              onSubmitEditing={handleSend}
              returnKeyType="send"
            />
            <Pressable
              onPress={handleSend}
              disabled={disabled || !draft.trim()}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: theme.primary,
                  opacity: disabled || !draft.trim() ? 0.5 : 1,
                },
              ]}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Send</Text>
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
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    height: "65%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
  },
  closeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  listContent: {
    padding: 14,
    gap: 10,
    flexGrow: 1,
  },
  empty: {
    textAlign: "center",
    marginTop: 40,
    fontSize: 13,
  },
  msgWrap: {
    maxWidth: "82%",
  },
  msgMine: {
    alignSelf: "flex-end",
    alignItems: "flex-end",
  },
  msgTheirs: {
    alignSelf: "flex-start",
    alignItems: "flex-start",
  },
  sender: {
    fontSize: 11,
    marginBottom: 2,
    marginHorizontal: 4,
  },
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
