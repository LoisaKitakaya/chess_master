import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";
import { formatClockMs } from "../../utils/formatting";

interface MobileChessClockProps {
  remainingMs: number;
  serverTsMs: number;
  active: boolean;
  onFlagged?: () => void;
}

export const MobileChessClock: React.FC<MobileChessClockProps> = ({
  remainingMs,
  serverTsMs,
  active,
  onFlagged,
}) => {
  const { theme } = useTheme();
  const [displayMs, setDisplayMs] = useState(remainingMs);
  const flaggedRef = useRef(false);

  useEffect(() => {
    const receivedAt = Date.now();
    flaggedRef.current = false;
    setDisplayMs(remainingMs);

    if (!active) return;

    const timer = setInterval(() => {
      const elapsed = Date.now() - receivedAt;
      const next = Math.max(0, remainingMs - elapsed);
      setDisplayMs(next);
      if (next <= 0 && !flaggedRef.current) {
        flaggedRef.current = true;
        onFlagged?.();
      }
    }, 100);

    return () => clearInterval(timer);
  }, [remainingMs, serverTsMs, active, onFlagged]);

  const isLow = displayMs < 20_000;
  const bg = active
    ? isLow
      ? theme.error
      : theme.primary
    : theme.surfaceAlt;
  const textColor = active ? "#FFFFFF" : theme.textMuted;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.clockText, { color: textColor }]}>
        {formatClockMs(displayMs)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    minWidth: 82,
    alignItems: "center",
  },
  clockText: {
    fontVariant: ["tabular-nums"],
    fontSize: 17,
    fontWeight: "700",
  },
});
