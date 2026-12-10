import { createEffect, createSignal, For, Show, type Component } from "solid-js";
import type { ChatMessagePayload } from "../../types/realtime";

interface GameChatProps {
  messages: ChatMessagePayload[];
  currentUserId: string | null;
  disabled?: boolean;
  onSendMessage: (message: string) => void;
}

const GameChat: Component<GameChatProps> = (props) => {
  const [draft, setDraft] = createSignal("");
  let listRef: HTMLDivElement | undefined;

  createEffect(() => {
    const _len = props.messages.length;
    if (listRef) {
      listRef.scrollTop = listRef.scrollHeight;
    }
  });

  const handleSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    const cleaned = draft().trim();
    if (!cleaned || props.disabled) return;
    props.onSendMessage(cleaned);
    setDraft("");
  };

  return (
    <div class="card bg-base-200 shadow-md flex flex-col">
      <div class="px-3 py-2 border-b border-base-300 font-semibold text-sm">
        Game Chat 💬
      </div>

      <div ref={listRef} class="h-44 overflow-y-auto p-3 flex flex-col gap-2 text-sm">
        <Show
          when={props.messages.length > 0}
          fallback={
            <p class="text-xs text-base-content/50 text-center py-6">
              Say hello to your opponent!
            </p>
          }
        >
          <For each={props.messages}>
            {(msg) => {
              const isMine = msg.user_id === props.currentUserId;
              return (
                <div class={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                  <span class="text-[11px] text-base-content/60 px-1">
                    {msg.username}
                  </span>
                  <div
                    class={`px-2.5 py-1.5 rounded-xl max-w-[85%] break-words ${
                      isMine
                        ? "bg-primary text-primary-content"
                        : "bg-base-300 text-base-content"
                    }`}
                  >
                    {msg.message}
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>

      <form
        onSubmit={handleSubmit}
        class="p-2 border-t border-base-300 flex gap-2"
      >
        <input
          type="text"
          class="input input-sm input-bordered flex-1"
          placeholder="Type a message..."
          maxLength={500}
          value={draft()}
          disabled={props.disabled}
          onInput={(e) => setDraft(e.currentTarget.value)}
        />
        <button
          type="submit"
          class="btn btn-sm btn-primary"
          disabled={props.disabled || !draft().trim()}
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default GameChat;
