import * as Clipboard from "expo-clipboard";
import React, { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { buildSimplePgn } from "../../utils/chessHelpers";

interface MoveHistoryRibbonProps {
  movesSan: string[];
  viewPly: number;
  fen: string;
  onSelectPly: (ply: number) => void;
}

export const MoveHistoryRibbon: React.FC<MoveHistoryRibbonProps> = ({
  movesSan,
  viewPly,
  fen,
  onSelectPly,
}) => {
  const { theme } = useTheme();
  const toast = useToast();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (viewPly === movesSan.length && movesSan.length > 0) {
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  }, [movesSan.length, viewPly]);

  const copyValue = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    toast.success(`${label} copied`);
  };

  const isViewingHistory = viewPly < movesSan.length;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.topRow}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.movesContent}
          style={styles.movesScroll}
        >
          {movesSan.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>
              No moves yet
            </Text>
          ) : (
            movesSan.map((san, idx) => {
              const ply = idx + 1;
              const isWhite = idx % 2 === 0;
              const moveNum = Math.floor(idx / 2) + 1;
              const selected = viewPly === ply;
              return (
                <View key={ply} style={styles.moveTokenWrap}>
                  {isWhite ? (
                    <Text style={[styles.moveNum, { color: theme.textMuted }]}>
                      {moveNum}.
                    </Text>
                  ) : null}
                  <Pressable
                    onPress={() => onSelectPly(ply)}
                    style={[
                      styles.moveChip,
                      selected
                        ? { backgroundColor: theme.primary }
                        : { backgroundColor: theme.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.moveSan,
                        { color: selected ? "#FFFFFF" : theme.text },
                      ]}
                    >
                      {san}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <View
        style={[
          styles.controlsRow,
          { borderTopColor: theme.border },
        ]}
      >
        <View style={styles.navGroup}>
          <Pressable
            disabled={viewPly === 0}
            onPress={() => onSelectPly(0)}
            style={[
              styles.navBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: viewPly === 0 ? 0.4 : 1,
              },
            ]}
          >
            <Text style={{ color: theme.text, fontSize: 12 }}>⏮</Text>
          </Pressable>
          <Pressable
            disabled={viewPly === 0}
            onPress={() => onSelectPly(Math.max(0, viewPly - 1))}
            style={[
              styles.navBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: viewPly === 0 ? 0.4 : 1,
              },
            ]}
          >
            <Text style={{ color: theme.text, fontSize: 12 }}>◀</Text>
          </Pressable>
          <Pressable
            disabled={viewPly >= movesSan.length}
            onPress={() => onSelectPly(Math.min(movesSan.length, viewPly + 1))}
            style={[
              styles.navBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: viewPly >= movesSan.length ? 0.4 : 1,
              },
            ]}
          >
            <Text style={{ color: theme.text, fontSize: 12 }}>▶</Text>
          </Pressable>
          <Pressable
            disabled={!isViewingHistory}
            onPress={() => onSelectPly(movesSan.length)}
            style={[
              styles.navBtn,
              {
                backgroundColor: isViewingHistory
                  ? theme.warning
                  : theme.surfaceAlt,
                opacity: !isViewingHistory ? 0.4 : 1,
              },
            ]}
          >
            <Text style={{ color: isViewingHistory ? "#000" : theme.text, fontSize: 12 }}>
              ⏭
            </Text>
          </Pressable>
        </View>

        <View style={styles.copyGroup}>
          <Pressable
            onPress={() => void copyValue("FEN", fen)}
            style={[styles.copyBtn, { backgroundColor: theme.surfaceAlt }]}
          >
            <Text style={[styles.copyText, { color: theme.textMuted }]}>
              FEN
            </Text>
          </Pressable>
          <Pressable
            disabled={movesSan.length === 0}
            onPress={() => void copyValue("PGN", buildSimplePgn(movesSan))}
            style={[
              styles.copyBtn,
              {
                backgroundColor: theme.surfaceAlt,
                opacity: movesSan.length === 0 ? 0.4 : 1,
              },
            ]}
          >
            <Text style={[styles.copyText, { color: theme.textMuted }]}>
              PGN
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  topRow: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  movesScroll: {
    maxHeight: 34,
  },
  movesContent: {
    alignItems: "center",
    gap: 5,
  },
  moveTokenWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  moveNum: {
    fontSize: 12,
    fontWeight: "600",
  },
  moveChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  moveSan: {
    fontSize: 13,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 12,
    fontStyle: "italic",
  },
  controlsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  navGroup: {
    flexDirection: "row",
    gap: 6,
  },
  navBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  copyGroup: {
    flexDirection: "row",
    gap: 6,
  },
  copyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  copyText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
