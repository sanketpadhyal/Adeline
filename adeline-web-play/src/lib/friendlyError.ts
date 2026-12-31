export function toUserErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const code = String((error as { code?: unknown })?.code ?? '').toLowerCase();
  const message = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();

  if (code.includes('quota-exceeded') || message.includes('quota')) {
    return 'Too many sign-in emails sent today. Please try again later or sign in with Google.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'Sign-in was cancelled. Please try again.';
  }
  if (code.includes('popup-blocked')) {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code.includes('invalid-action-code') || code.includes('expired-action-code')) {
    return 'This sign-in link has expired. Please request a new one.';
  }
  if (
    code.includes('network-request-failed') ||
    code.includes('unavailable') ||
    message.includes('network') ||
    message.includes('offline')
  ) {
    return 'You appear to be offline. Check your connection and try again.';
  }
  if (code.includes('permission-denied') || message.includes('permission')) {
    return 'Cloud sync is not available for this sign-in method. Try signing in with Google.';
  }
  if (code.includes('resource-exhausted')) {
    return 'Cloud sync is temporarily busy. Your data is safe on this device.';
  }

  return fallback;
}
