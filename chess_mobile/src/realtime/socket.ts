import { io, type Socket } from "socket.io-client";
import { SOCKET_BASE_URL } from "../api/config";
import { getAuthToken } from "../api/tokenBridge";

/** Create an authenticated Socket.IO client configured for mobile WebSocket-first transport. */
export function createAuthenticatedSocket(): Socket {
  return io(SOCKET_BASE_URL, {
    transports: ["websocket", "polling"],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    auth: {
      token: getAuthToken() ?? "",
    },
  });
}
