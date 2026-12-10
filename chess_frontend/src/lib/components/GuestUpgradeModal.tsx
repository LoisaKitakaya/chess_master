import { createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../api/endpoints";
import { ApiError } from "../api/http";
import { login } from "../store/authStore";

interface GuestUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  onUpgraded?: () => void;
}

const GuestUpgradeModal: Component<GuestUpgradeModalProps> = (props) => {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [confirmPassword, setConfirmPassword] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);

  const handleUpgrade = async (e: SubmitEvent) => {
    e.preventDefault();
    const trimmed = username().trim();
    if (!trimmed || !password() || !confirmPassword()) {
      toast.error("All fields are required.");
      return;
    }
    if (password().length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (password() !== confirmPassword()) {
      toast.error("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.upgradeGuest({
        username: trimmed,
        password: password(),
        confirm_password: confirmPassword(),
      });
      login(res.access_token, res.user);
      toast.success(`Welcome, ${res.user.username}! Ranked play unlocked.`);
      setUsername("");
      setPassword("");
      setConfirmPassword("");
      props.onUpgraded?.();
      props.onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not upgrade account."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={props.open}>
      <div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="upgrade-guest-title">
        <div class="modal-box">
          <h2 id="upgrade-guest-title" class="text-xl font-bold mb-1">
            Claim Your Permanent Account
          </h2>
          <p class="text-sm text-base-content/70 mb-4">
            Keep your current games and unlock Ranked Elo matchmaking and the
            Leaderboard.
          </p>

          <form onSubmit={handleUpgrade} class="flex flex-col gap-3">
            <div>
              <label class="label" for="upgrade-username">
                Choose Username
              </label>
              <input
                id="upgrade-username"
                type="text"
                class="input input-bordered w-full"
                placeholder="3-32 letters, numbers, _ . -"
                value={username()}
                onInput={(e) => setUsername(e.currentTarget.value)}
              />
            </div>

            <div>
              <label class="label" for="upgrade-password">
                Password
              </label>
              <input
                id="upgrade-password"
                type="password"
                class="input input-bordered w-full"
                placeholder="Minimum 8 characters"
                value={password()}
                onInput={(e) => setPassword(e.currentTarget.value)}
              />
            </div>

            <div>
              <label class="label" for="upgrade-confirm-password">
                Confirm Password
              </label>
              <input
                id="upgrade-confirm-password"
                type="password"
                class="input input-bordered w-full"
                placeholder="Repeat password"
                value={confirmPassword()}
                onInput={(e) => setConfirmPassword(e.currentTarget.value)}
              />
            </div>

            <div class="modal-action">
              <button
                type="button"
                class="btn btn-ghost"
                onClick={props.onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                disabled={submitting()}
              >
                <Show
                  when={!submitting()}
                  fallback={<span class="loading loading-spinner loading-sm" />}
                >
                  Save Account
                </Show>
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
};

export default GuestUpgradeModal;
