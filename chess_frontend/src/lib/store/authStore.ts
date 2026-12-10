import { createStore } from "solid-js/store";
import type { UserSummary } from "../types/api";

interface AuthState {
  token: string | null;
  userId: string | null;
  username: string | null;
  isGuest: boolean;
  isAuthenticated: boolean;
}

const initialToken = localStorage.getItem("token");

const [auth, setAuth] = createStore<AuthState>({
  token: initialToken,
  userId: localStorage.getItem("user_id"),
  username: localStorage.getItem("username"),
  isGuest: localStorage.getItem("is_guest") === "true",
  isAuthenticated: Boolean(initialToken),
});

export function login(
  token: string,
  user: Pick<UserSummary, "id" | "username" | "is_guest">
): void {
  localStorage.setItem("token", token);
  localStorage.setItem("user_id", user.id);
  localStorage.setItem("username", user.username);
  localStorage.setItem("is_guest", String(Boolean(user.is_guest)));

  setAuth({
    token,
    userId: user.id,
    username: user.username,
    isGuest: Boolean(user.is_guest),
    isAuthenticated: true,
  });
}

export function logout(): void {
  localStorage.removeItem("token");
  localStorage.removeItem("user_id");
  localStorage.removeItem("username");
  localStorage.removeItem("is_guest");

  setAuth({
    token: null,
    userId: null,
    username: null,
    isGuest: false,
    isAuthenticated: false,
  });
}

export { auth };
