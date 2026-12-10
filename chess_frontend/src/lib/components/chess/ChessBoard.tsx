import { Chess, type Square } from "chess.js";
import { Chessground } from "chessground";
import type { Api as ChessgroundApi } from "chessground/api";
import type { Dests, Key } from "chessground/types";
import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import "chessground/assets/chessground.cburnett.css";
import {
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import type { PieceColor } from "../../types/realtime";

interface PendingPromotion {
  from: Key;
  to: Key;
  color: PieceColor;
}

interface ChessBoardProps {
  fen: string;
  orientation: PieceColor;
  turnColor: PieceColor;
  playerColor: PieceColor | null;
  interactive: boolean;
  lastMove?: [Key, Key];
  onMove: (from: string, to: string, promotion?: "q" | "r" | "b" | "n") => void;
}

function computeLegalDests(fen: string): { dests: Dests; inCheck: boolean } {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return { dests: new Map(), inCheck: false };
  }

  const dests: Dests = new Map();
  const moves = chess.moves({ verbose: true });
  for (const move of moves) {
    const from = move.from as Key;
    const to = move.to as Key;
    const existing = dests.get(from);
    if (existing) {
      if (!existing.includes(to)) existing.push(to);
    } else {
      dests.set(from, [to]);
    }
  }
  return { dests, inCheck: chess.isCheck() };
}

function isPromotionMove(fen: string, from: Key, to: Key): boolean {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(from as Square);
    if (!piece || piece.type !== "p") return false;
    return (
      (piece.color === "w" && to.endsWith("8")) ||
      (piece.color === "b" && to.endsWith("1"))
    );
  } catch {
    return false;
  }
}

const PROMOTION_PIECES = [
  { code: "q", label: "Queen", white: "♕", black: "♛" },
  { code: "r", label: "Rook", white: "♖", black: "♜" },
  { code: "b", label: "Bishop", white: "♗", black: "♝" },
  { code: "n", label: "Knight", white: "♘", black: "♞" },
] as const;

const ChessBoard: Component<ChessBoardProps> = (props) => {
  let boardEl: HTMLDivElement | undefined;
  let cg: ChessgroundApi | undefined;
  const [pendingPromo, setPendingPromo] = createSignal<PendingPromotion | null>(
    null
  );

  const handleUserMove = (orig: Key, dest: Key) => {
    if (isPromotionMove(props.fen, orig, dest)) {
      setPendingPromo({
        from: orig,
        to: dest,
        color: props.turnColor,
      });
      return;
    }
    props.onMove(orig, dest);
  };

  onMount(() => {
    if (!boardEl) return;
    cg = Chessground(boardEl, {
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turnColor,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      movable: {
        free: false,
        color: undefined,
        showDests: true,
        events: {
          after: handleUserMove,
        },
      },
      draggable: {
        enabled: true,
        showGhost: true,
      },
      selectable: {
        enabled: true,
      },
    });
  });

  onCleanup(() => {
    cg?.destroy();
  });

  createEffect(() => {
    if (!cg) return;
    const { dests, inCheck } = computeLegalDests(props.fen);
    const canMove =
      props.interactive &&
      props.playerColor !== null &&
      props.playerColor === props.turnColor;

    cg.set({
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turnColor,
      lastMove: props.lastMove,
      check: inCheck ? props.turnColor : false,
      viewOnly: !canMove,
      movable: {
        free: false,
        color: canMove ? props.playerColor ?? undefined : undefined,
        dests: canMove ? dests : new Map(),
        showDests: true,
        events: {
          after: handleUserMove,
        },
      },
    });
  });

  const choosePromotion = (piece: "q" | "r" | "b" | "n") => {
    const pending = pendingPromo();
    if (!pending) return;
    setPendingPromo(null);
    props.onMove(pending.from, pending.to, piece);
  };

  const cancelPromotion = () => {
    setPendingPromo(null);
    // Reset visual board back to authoritative FEN
    cg?.set({ fen: props.fen });
  };

  return (
    <div class="relative w-full max-w-[560px] aspect-square mx-auto select-none">
      <div
        ref={boardEl}
        class="w-full h-full rounded-xl overflow-hidden shadow-2xl border border-base-300"
      />

      <Show when={pendingPromo()}>
        {(promo) => (
          <div class="absolute inset-0 z-20 bg-black/60 rounded-xl flex items-center justify-center p-4">
            <div class="card bg-base-100 shadow-2xl p-4 max-w-xs w-full text-center">
              <h3 class="font-bold text-base mb-3">Choose Promotion Piece</h3>
              <div class="grid grid-cols-4 gap-2">
                {PROMOTION_PIECES.map((piece) => (
                  <button
                    type="button"
                    class="btn btn-lg btn-ghost bg-base-200 hover:btn-primary text-3xl h-16"
                    aria-label={piece.label}
                    onClick={() => choosePromotion(piece.code)}
                  >
                    {promo().color === "white" ? piece.white : piece.black}
                  </button>
                ))}
              </div>
              <button
                type="button"
                class="btn btn-xs btn-ghost mt-3"
                onClick={cancelPromotion}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
};

export default ChessBoard;
