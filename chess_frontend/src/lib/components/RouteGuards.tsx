import { Navigate } from "@solidjs/router";
import { Show, type Component, type JSX } from "solid-js";
import { auth } from "../store/authStore";

/** Prevents unauthenticated access and blocks child queries before redirecting. */
export const ProtectedRoute: Component<{ children: JSX.Element }> = (props) => {
  return (
    <Show when={auth.isAuthenticated} fallback={<Navigate href="/auth/signin" />}>
      {props.children}
    </Show>
  );
};

/** Redirects already-authenticated players away from sign-in / sign-up routes. */
export const GuestOnlyRoute: Component<{ children: JSX.Element }> = (props) => {
  return (
    <Show when={!auth.isAuthenticated} fallback={<Navigate href="/auth/profile" />}>
      {props.children}
    </Show>
  );
};
