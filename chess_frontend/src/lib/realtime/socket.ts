import { io, type Socket } from "socket.io-client";
import { auth } from "../store/authStore";

const rawSocketUrl =
  import.meta.env.VITE_SOCKET_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000";

export const SOCKET_BASE_URL = rawSocketUrl.replace(/\/+$/, "");

/** Create an authenticated Socket.IO client bound to the current JWT token. */
export function createAuthenticatedSocket(): Socket {
  return io(SOCKET_BASE_URL, {
    transports: ["websocket", "polling"],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    auth: {
      token: auth.token ?? "",
    },
  });
}
