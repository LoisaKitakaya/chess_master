import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import type { PieceColor } from "../../types/realtime";
import { computeCapturedPieces } from "../../utils/chessHelpers";

interface CapturedPiecesBarProps {
  fen: string;
  perspective: PieceColor;
}

export const CapturedPiecesBar: React.FC<CapturedPiecesBarProps> = ({
  fen,
  perspective,
}) => {
  const { theme } = useTheme();
  const { glyphs, diff } = useMemo(
    () => computeCapturedPieces(fen, perspective),
    [fen, perspective]
  );

  return (
    <View style={styles.row}>
      <Text
        style={[styles.glyphs, { color: theme.textMuted }]}
        numberOfLines={1}
      >
        {glyphs.join("")}
      </Text>
      {diff > 0 ? (
        <Text style={[styles.diff, { color: theme.textMuted }]}>+{diff}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 16,
    gap: 4,
  },
  glyphs: {
    fontSize: 12,
    letterSpacing: -1,
  },
  diff: {
    fontSize: 11,
    fontWeight: "700",
  },
});
