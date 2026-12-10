import { A, useNavigate } from "@solidjs/router";
import { createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import SEO from "../lib/components/seo";
import { login } from "../lib/store/authStore";

const SignUp: Component = () => {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [confirmPassword, setConfirmPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();

    const trimmedUsername = username().trim();
    if (!trimmedUsername || !password() || !confirmPassword()) {
      toast.error("All fields are required.");
      return;
    }
    if (password().length < 8) {
      toast.error("Password must be at least 8 characters long.");
      return;
    }
    if (password() !== confirmPassword()) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const data = await api.auth.register({
        username: trimmedUsername,
        password: password(),
        confirm_password: confirmPassword(),
      });
      login(data.access_token, data.user);
      toast.success(`Account created! Welcome, ${data.user.username}.`);
      navigate("/auth/profile", { replace: true });
    } catch (error: unknown) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Could not create account. Please try again.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO title="Sign Up" />

      <div class="hero min-h-[85vh] px-4">
        <div class="card bg-base-200 w-full max-w-sm shrink-0 shadow-2xl">
          <div class="card-body">
            <h1 class="text-2xl font-bold mb-2">Create Account</h1>
            <form onSubmit={handleSubmit}>
              <fieldset class="fieldset gap-2">
                <label class="label" for="signup-username">
                  Username
                </label>
                <input
                  id="signup-username"
                  type="text"
                  class="input w-full"
                  name="username"
                  autocomplete="username"
                  value={username()}
                  placeholder="3-32 letters, numbers, _ . -"
                  onInput={(e) => setUsername(e.currentTarget.value)}
                />

                <label class="label" for="signup-password">
                  Password
                </label>
                <input
                  id="signup-password"
                  type="password"
                  class="input w-full"
                  name="password"
                  autocomplete="new-password"
                  value={password()}
                  placeholder="Minimum 8 characters"
                  onInput={(e) => setPassword(e.currentTarget.value)}
                />

                <label class="label" for="signup-confirm-password">
                  Confirm Password
                </label>
                <input
                  id="signup-confirm-password"
                  type="password"
                  class="input w-full"
                  name="confirmPassword"
                  autocomplete="new-password"
                  value={confirmPassword()}
                  placeholder="Repeat password"
                  onInput={(e) => setConfirmPassword(e.currentTarget.value)}
                />

                <div class="mt-1">
                  <A class="link link-hover text-sm" href="/auth/signin">
                    Sign in to existing account
                  </A>
                </div>

                <button
                  type="submit"
                  class="btn btn-success mt-4 w-full"
                  disabled={loading()}
                >
                  <Show when={!loading()} fallback={<span class="loading loading-bars loading-md" />}>
                    Create New Account
                  </Show>
                </button>
              </fieldset>
            </form>
          </div>
        </div>
      </div>
    </>
  );
};

export default SignUp;
