export function observeSession(update: (signedIn: boolean) => void, _onSyncError: () => void) {
  update(false);
}

export async function signInWithGoogle() {
  return 'unavailable' as const;
}
