import { A, useNavigate } from "@solidjs/router";
import { createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import SEO from "../lib/components/seo";
import { login } from "../lib/store/authStore";

const Login: Component = () => {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [guestLoading, setGuestLoading] = createSignal(false);
  const navigate = useNavigate();

  const handleGuestPlay = async () => {
    setGuestLoading(true);
    try {
      const data = await api.auth.guest();
      login(data.access_token, data.user);
      toast.success(`Playing as ${data.user.username}`);
      navigate("/", { replace: true });
    } catch (error: unknown) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not start guest session."
      );
    } finally {
      setGuestLoading(false);
    }
  };

  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();

    const trimmedUsername = username().trim();
    if (!trimmedUsername || !password()) {
      toast.error("Please enter both username and password.");
      return;
    }

    setLoading(true);
    try {
      const data = await api.auth.login({
        username: trimmedUsername,
        password: password(),
      });
      login(data.access_token, data.user);
      toast.success(`Welcome back, ${data.user.username}!`);
      navigate("/auth/profile", { replace: true });
    } catch (error: unknown) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Could not sign in. Please try again.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SEO title="Sign In" />

      <div class="hero min-h-[85vh] px-4">
        <div class="card bg-base-200 w-full max-w-sm shrink-0 shadow-2xl">
          <div class="card-body">
            <h1 class="text-2xl font-bold mb-2">Sign In</h1>
            <form onSubmit={handleSubmit}>
              <fieldset class="fieldset gap-2">
                <label class="label" for="login-username">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  class="input w-full"
                  name="username"
                  autocomplete="username"
                  value={username()}
                  placeholder="Username"
                  onInput={(e) => setUsername(e.currentTarget.value)}
                />

                <label class="label" for="login-password">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  class="input w-full"
                  name="password"
                  autocomplete="current-password"
                  value={password()}
                  placeholder="Password"
                  onInput={(e) => setPassword(e.currentTarget.value)}
                />

                <div class="mt-1">
                  <A class="link link-hover text-sm" href="/auth/signup">
                    Create new account
                  </A>
                </div>

                <button
                  type="submit"
                  class="btn btn-success mt-4 w-full"
                  disabled={loading() || guestLoading()}
                >
                  <Show when={!loading()} fallback={<span class="loading loading-bars loading-md" />}>
                    Login
                  </Show>
                </button>
              </fieldset>
            </form>

            <div class="divider text-xs my-2">OR</div>

            <button
              type="button"
              class="btn btn-outline btn-sm w-full"
              disabled={loading() || guestLoading()}
              onClick={() => void handleGuestPlay()}
            >
              <Show
                when={!guestLoading()}
                fallback={<span class="loading loading-spinner loading-sm" />}
              >
                Continue as Guest (Instant Play)
              </Show>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default Login;
