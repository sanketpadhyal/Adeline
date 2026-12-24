export function observeSession(update: (signedIn: boolean) => void) {
  update(false);
}

export async function signInWithGoogle() {
  return 'unavailable' as const;
}
