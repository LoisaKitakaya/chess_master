export function capitalizeFirstLetter(value: string | null | undefined): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function buildAvatarUrl(username: string | null | undefined): string {
  const safeName = encodeURIComponent(username?.trim() || "Player");
  return `https://ui-avatars.com/api/?name=${safeName}&background=random`;
}

export function formatTimeControl(initialMs: number, incrementMs: number): string {
  const mins = Math.round(initialMs / 60_000);
  const incSec = Math.round(incrementMs / 1000);
  return `${mins}+${incSec}`;
}
