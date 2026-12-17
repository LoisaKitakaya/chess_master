/** Structured chess tutorial content rendered natively in ComputerLobby. */

export interface TutorialSection {
  title: string;
  body: string[];
}

export const CHESS_TUTORIAL_SECTIONS: readonly TutorialSection[] = [
  {
    title: "1. Getting Started",
    body: [
      "Chess is played on an 8×8 board between White and Black. White moves first, and players alternate turns trying to checkmate the opponent's King.",
      "Tap any of your pieces to reveal its legal destination dots, then tap a highlighted square to make your move.",
    ],
  },
  {
    title: "2. Piece Values & Movement",
    body: [
      "Pawn (1 pt): Moves forward 1 square (or 2 from its starting rank) and captures diagonally. Promotes to Q/R/B/N on the final rank.",
      "Knight (3 pts): Jumps in an L-shape (2 + 1 squares) and is the only piece that can leap over other pieces.",
      "Bishop (3 pts): Slides diagonally any distance on its square color.",
      "Rook (5 pts): Slides horizontally or vertically along ranks and files.",
      "Queen (9 pts): Combines the movement of a Rook and Bishop.",
      "King: Moves 1 square in any direction and may Castle with an unmoved Rook when safe.",
    ],
  },
  {
    title: "3. Special Rules",
    body: [
      "Castling: Move your King two squares toward an unmoved Rook (when neither has moved, no pieces sit between them, and the King is not in or passing through check).",
      "En Passant: If an enemy pawn advances two squares next to your pawn, you may capture it diagonally on the very next turn.",
      "Draws: Games end in a draw by stalemate, insufficient material, threefold repetition, 50-move rule, or mutual agreement.",
    ],
  },
  {
    title: "4. Opening Principles",
    body: [
      "Control the center squares (e4, d4, e5, d5) early.",
      "Develop Knights and Bishops before moving the same piece twice.",
      "Castle early to tuck your King safely behind pawns and connect your Rooks.",
    ],
  },
  {
    title: "5. Middlegame & Endgame Tips",
    body: [
      "Look for tactical motifs: forks, pins, skewers, and discovered attacks.",
      "In the endgame, activate your King as a fighting piece and push passed pawns toward promotion.",
    ],
  },
];
