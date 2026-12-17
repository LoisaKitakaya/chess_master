import { Platform } from "react-native";

function defaultHostUrl(): string {
  // Android emulator maps host loopback to 10.0.2.2
  if (Platform.OS === "android") {
    return "http://10.0.2.2:8000";
  }
  return "http://localhost:8000";
}

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || defaultHostUrl()
).replace(/\/+$/, "");

export const SOCKET_BASE_URL = (
  process.env.EXPO_PUBLIC_SOCKET_URL?.trim() || API_BASE_URL
).replace(/\/+$/, "");

export const PUBLIC_WEB_URL = (
  process.env.EXPO_PUBLIC_WEB_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");
