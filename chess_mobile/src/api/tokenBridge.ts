/** Decoupled auth token bridge so HTTP & Socket clients read fresh JWTs without circular imports. */

let currentToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  return currentToken;
}

export function setAuthToken(token: string | null): void {
  currentToken = token;
}

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

export function notifyUnauthorized(): void {
  onUnauthorizedHandler?.();
}
