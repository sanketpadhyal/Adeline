type RateLimitListener = () => void;

const listeners = new Set<RateLimitListener>();
let lastNotificationAt = 0;

export function notifyYouTubeRateLimit() {
  if (Date.now() - lastNotificationAt < 30_000) return;
  lastNotificationAt = Date.now();
  listeners.forEach(listener => listener());
}

export function subscribeToYouTubeRateLimit(listener: RateLimitListener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
