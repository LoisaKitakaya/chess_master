import { createEffect, createMemo, For, Show, type Component } from "solid-js";
import toast from "solid-toast";

interface MoveListProps {
  movesSan: string[];
  viewPly: number;
  fen: string;
  onSelectPly: (ply: number) => void;
}

interface MoveRow {
  moveNumber: number;
  whiteSan: string;
  whitePly: number;
  blackSan: string | null;
  blackPly: number | null;
}

const MoveList: Component<MoveListProps> = (props) => {
  let scrollRef: HTMLDivElement | undefined;

  const rows = createMemo<MoveRow[]>(() => {
    const out: MoveRow[] = [];
    const list = props.movesSan;
    for (let i = 0; i < list.length; i += 2) {
      out.push({
        moveNumber: Math.floor(i / 2) + 1,
        whiteSan: list[i] ?? "",
        whitePly: i + 1,
        blackSan: list[i + 1] ?? null,
        blackPly: list[i + 1] ? i + 2 : null,
      });
    }
    return out;
  });

  createEffect(() => {
    const count = props.movesSan.length;
    if (count > 0 && props.viewPly === count && scrollRef) {
      scrollRef.scrollTop = scrollRef.scrollHeight;
    }
  });

  const buildSimplePgn = (): string => {
    return rows()
      .map((r) =>
        r.blackSan
          ? `${r.moveNumber}. ${r.whiteSan} ${r.blackSan}`
          : `${r.moveNumber}. ${r.whiteSan}`
      )
      .join(" ");
  };

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.error(`Could not copy ${label}`);
    }
  };

  const isViewingHistory = () => props.viewPly < props.movesSan.length;

  return (
    <div class="card bg-base-200 shadow-md flex flex-col">
      <div class="px-3 py-2 border-b border-base-300 flex items-center justify-between gap-2">
        <span class="font-semibold text-sm">Moves ({props.movesSan.length})</span>
        <div class="join">
          <button
            type="button"
            class="btn btn-xs join-item"
            title="Start position"
            onClick={() => props.onSelectPly(0)}
            disabled={props.viewPly === 0}
          >
            ⏮
          </button>
          <button
            type="button"
            class="btn btn-xs join-item"
            title="Previous move (←)"
            onClick={() => props.onSelectPly(Math.max(0, props.viewPly - 1))}
            disabled={props.viewPly === 0}
          >
            ◀
          </button>
          <button
            type="button"
            class="btn btn-xs join-item"
            title="Next move (→)"
            onClick={() =>
              props.onSelectPly(
                Math.min(props.movesSan.length, props.viewPly + 1)
              )
            }
            disabled={props.viewPly >= props.movesSan.length}
          >
            ▶
          </button>
          <button
            type="button"
            class="btn btn-xs join-item"
            title="Live position"
            onClick={() => props.onSelectPly(props.movesSan.length)}
            disabled={!isViewingHistory()}
          >
            ⏭
          </button>
        </div>
      </div>

      <Show when={isViewingHistory()}>
        <div class="bg-warning/20 text-warning-content px-3 py-1 text-xs flex items-center justify-between">
          <span>Viewing move {props.viewPly}</span>
          <button
            type="button"
            class="link font-semibold"
            onClick={() => props.onSelectPly(props.movesSan.length)}
          >
            Return to live
          </button>
        </div>
      </Show>

      <div ref={scrollRef} class="h-52 overflow-y-auto p-2 font-mono text-sm">
        <Show
          when={rows().length > 0}
          fallback={
            <p class="text-xs text-base-content/50 text-center py-6 font-sans">
              No moves played yet.
            </p>
          }
        >
          <div class="flex flex-col gap-0.5">
            <For each={rows()}>
              {(row) => (
                <div class="grid grid-cols-[2.2rem_1fr_1fr] items-center gap-1 rounded hover:bg-base-300/50 px-1 py-0.5">
                  <span class="text-xs text-base-content/50">
                    {row.moveNumber}.
                  </span>
                  <button
                    type="button"
                    class={`text-left px-1.5 py-0.5 rounded ${
                      props.viewPly === row.whitePly
                        ? "bg-primary text-primary-content font-bold"
                        : "hover:bg-base-300"
                    }`}
                    onClick={() => props.onSelectPly(row.whitePly)}
                  >
                    {row.whiteSan}
                  </button>
                  <Show when={row.blackSan && row.blackPly !== null} fallback={<span />}>
                    <button
                      type="button"
                      class={`text-left px-1.5 py-0.5 rounded ${
                        props.viewPly === row.blackPly
                          ? "bg-primary text-primary-content font-bold"
                          : "hover:bg-base-300"
                      }`}
                      onClick={() => props.onSelectPly(row.blackPly!)}
                    >
                      {row.blackSan}
                    </button>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>

      <div class="px-3 py-2 border-t border-base-300 flex gap-2 justify-end">
        <button
          type="button"
          class="btn btn-xs btn-ghost"
          onClick={() => void copyText("FEN", props.fen)}
        >
          Copy FEN
        </button>
        <button
          type="button"
          class="btn btn-xs btn-ghost"
          onClick={() => void copyText("PGN", buildSimplePgn())}
          disabled={props.movesSan.length === 0}
        >
          Copy PGN
        </button>
      </div>
    </div>
  );
};

export default MoveList;
