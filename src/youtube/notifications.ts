export type RateLimitNotice = { operation: string };
type RateLimitListener = (notice: RateLimitNotice) => void;

const listeners = new Set<RateLimitListener>();
let lastNotificationAt = 0;

export function notifyYouTubeRateLimit(operation: string) {
  if (Date.now() - lastNotificationAt < 30_000) return;
  lastNotificationAt = Date.now();
  listeners.forEach(listener => listener({ operation }));
}

export function subscribeToYouTubeRateLimit(listener: RateLimitListener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
