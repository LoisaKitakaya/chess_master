import type { Square } from "chess.js";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import type { PieceColor } from "../../types/realtime";
import {
  buildBoardGrid,
  findCheckedKingSquare,
  getLegalDestinations,
  isPromotionMove,
  PIECE_GLYPHS,
} from "../../utils/chessHelpers";

interface PendingPromotion {
  from: Square;
  to: Square;
  color: PieceColor;
}

interface MobileChessBoardProps {
  fen: string;
  orientation: PieceColor;
  turnColor: PieceColor;
  playerColor: PieceColor | null;
  interactive: boolean;
  hapticsEnabled?: boolean;
  lastMove?: [Square, Square] | null;
  onMove: (from: string, to: string, promotion?: "q" | "r" | "b" | "n") => void;
}

const PROMOTION_OPTIONS = [
  { code: "q", label: "Queen", w: "♕", b: "♛" },
  { code: "r", label: "Rook", w: "♖", b: "♜" },
  { code: "b", label: "Bishop", w: "♗", b: "♝" },
  { code: "n", label: "Knight", w: "♘", b: "♞" },
] as const;

export const MobileChessBoard: React.FC<MobileChessBoardProps> = ({
  fen,
  orientation,
  turnColor,
  playerColor,
  interactive,
  hapticsEnabled = true,
  lastMove = null,
  onMove,
}) => {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();

  const boardSize = Math.min(Math.floor(width - 16), 480);
  const squareSize = boardSize / 8;

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromo, setPendingPromo] = useState<PendingPromotion | null>(null);

  // Clear selection whenever position or turn updates
  useEffect(() => {
    setSelectedSquare(null);
  }, [fen, interactive]);

  const canMove =
    interactive && playerColor !== null && playerColor === turnColor;

  const grid = useMemo(
    () => buildBoardGrid(fen, orientation),
    [fen, orientation]
  );

  const legalDests = useMemo(() => {
    if (!selectedSquare || !canMove) return new Set<Square>();
    return new Set(getLegalDestinations(fen, selectedSquare));
  }, [fen, selectedSquare, canMove]);

  const checkedSquare = useMemo(() => findCheckedKingSquare(fen), [fen]);

  const triggerSelectionHaptic = () => {
    if (!hapticsEnabled || Platform.OS === "web") return;
    void Haptics.selectionAsync();
  };

  const triggerMoveHaptic = (isCapture: boolean) => {
    if (!hapticsEnabled || Platform.OS === "web") return;
    void Haptics.impactAsync(
      isCapture
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light
    );
  };

  const handleSquarePress = (
    square: Square,
    piece: { type: string; color: "w" | "b" } | null
  ) => {
    if (!canMove) return;

    const myShortColor = playerColor === "white" ? "w" : "b";

    // Attempt move if tapping a legal destination square
    if (selectedSquare && legalDests.has(square)) {
      if (isPromotionMove(fen, selectedSquare, square)) {
        setPendingPromo({
          from: selectedSquare,
          to: square,
          color: turnColor,
        });
        setSelectedSquare(null);
        return;
      }

      triggerMoveHaptic(piece !== null);
      const fromSq = selectedSquare;
      setSelectedSquare(null);
      onMove(fromSq, square);
      return;
    }

    // Deselect if tapping the same square
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    // Select own piece
    if (piece && piece.color === myShortColor) {
      triggerSelectionHaptic();
      setSelectedSquare(square);
      return;
    }

    setSelectedSquare(null);
  };

  const choosePromotion = (pieceCode: "q" | "r" | "b" | "n") => {
    if (!pendingPromo) return;
    const { from, to } = pendingPromo;
    setPendingPromo(null);
    triggerMoveHaptic(true);
    onMove(from, to, pieceCode);
  };

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.board,
          {
            width: boardSize,
            height: boardSize,
            borderColor: theme.border,
          },
        ]}
      >
        {grid.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.row}>
            {row.map((cell) => {
              const isSelected = selectedSquare === cell.square;
              const isLast =
                lastMove !== null &&
                (lastMove[0] === cell.square || lastMove[1] === cell.square);
              const isChecked = checkedSquare === cell.square;
              const isLegalTarget = legalDests.has(cell.square);
              const baseBg = cell.isLight ? theme.boardLight : theme.boardDark;
              const coordColor = cell.isLight ? theme.boardDark : theme.boardLight;

              return (
                <Pressable
                  key={cell.square}
                  accessibilityRole="button"
                  accessibilityLabel={`Square ${cell.square}${
                    cell.piece ? ` with ${cell.piece.color === "w" ? "white" : "black"} ${cell.piece.type}` : ""
                  }`}
                  onPress={() => handleSquarePress(cell.square, cell.piece)}
                  style={[
                    styles.square,
                    {
                      width: squareSize,
                      height: squareSize,
                      backgroundColor: baseBg,
                    },
                  ]}
                >
                  {isLast ? (
                    <View
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: theme.boardLastMove },
                      ]}
                    />
                  ) : null}

                  {isSelected ? (
                    <View
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: theme.boardSelected },
                      ]}
                    />
                  ) : null}

                  {isChecked ? (
                    <View
                      pointerEvents="none"
                      style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: theme.boardCheck },
                      ]}
                    />
                  ) : null}

                  {cell.rankLabel ? (
                    <Text
                      style={[
                        styles.rankLabel,
                        { color: coordColor, fontSize: Math.max(9, squareSize * 0.2) },
                      ]}
                    >
                      {cell.rankLabel}
                    </Text>
                  ) : null}

                  {cell.fileLabel ? (
                    <Text
                      style={[
                        styles.fileLabel,
                        { color: coordColor, fontSize: Math.max(9, squareSize * 0.2) },
                      ]}
                    >
                      {cell.fileLabel}
                    </Text>
                  ) : null}

                  {cell.piece ? (
                    <Text
                      style={[
                        styles.pieceText,
                        {
                          fontSize: squareSize * 0.72,
                          color: cell.piece.color === "w" ? "#FFFFFF" : "#111827",
                          textShadowColor:
                            cell.piece.color === "w"
                              ? "rgba(0, 0, 0, 0.75)"
                              : "rgba(255, 255, 255, 0.35)",
                          textShadowOffset: { width: 0, height: 1 },
                          textShadowRadius: 2,
                        },
                      ]}
                    >
                      {PIECE_GLYPHS[cell.piece.color][cell.piece.type]}
                    </Text>
                  ) : null}

                  {isLegalTarget ? (
                    cell.piece ? (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.captureRing,
                          {
                            width: squareSize * 0.88,
                            height: squareSize * 0.88,
                            borderRadius: squareSize * 0.44,
                            borderWidth: Math.max(3, squareSize * 0.09),
                          },
                        ]}
                      />
                    ) : (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.moveDot,
                          {
                            width: squareSize * 0.3,
                            height: squareSize * 0.3,
                            borderRadius: squareSize * 0.15,
                          },
                        ]}
                      />
                    )
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Pawn Promotion Picker Modal */}
      <Modal
        visible={pendingPromo !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingPromo(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.promoCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.promoTitle, { color: theme.text }]}>
              Choose Promotion Piece
            </Text>
            <View style={styles.promoRow}>
              {PROMOTION_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.code}
                  accessibilityLabel={opt.label}
                  onPress={() => choosePromotion(opt.code)}
                  style={[
                    styles.promoBtn,
                    { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.promoGlyph, { color: theme.text }]}>
                    {pendingPromo?.color === "white" ? opt.w : opt.b}
                  </Text>
                  <Text style={[styles.promoLabel, { color: theme.textMuted }]}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={() => setPendingPromo(null)}
              style={styles.cancelPromo}
            >
              <Text style={{ color: theme.textMuted, fontWeight: "600" }}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  board: {
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  row: {
    flexDirection: "row",
  },
  square: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  pieceText: {
    includeFontPadding: false,
    textAlign: "center",
  },
  rankLabel: {
    position: "absolute",
    top: 2,
    left: 3,
    fontWeight: "700",
  },
  fileLabel: {
    position: "absolute",
    bottom: 1,
    right: 3,
    fontWeight: "700",
  },
  moveDot: {
    position: "absolute",
    backgroundColor: "rgba(15, 23, 42, 0.30)",
  },
  captureRing: {
    position: "absolute",
    borderColor: "rgba(15, 23, 42, 0.32)",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  promoCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    alignItems: "center",
  },
  promoTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 14,
  },
  promoRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    justifyContent: "space-between",
  },
  promoBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  promoGlyph: {
    fontSize: 32,
  },
  promoLabel: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: "600",
  },
  cancelPromo: {
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
});
