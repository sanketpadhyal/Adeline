export function observeSession(update: (signedIn: boolean) => void, _onSyncError: () => void) {
  update(false);
}

export function getProfilePhoto() {
  return null;
}

export async function signInWithGoogle(_onStage: (stage: string) => void) {
  return 'unavailable' as const;
}

export async function signOutSession() {
  return;
}
