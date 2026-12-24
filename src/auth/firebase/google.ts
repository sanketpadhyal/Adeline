import { Alert } from 'react-native';

export function observeSession(update: (signedIn: boolean) => void) {
  update(false);
}

export async function signInWithGoogle() {
  Alert.alert('Google sign-in is unavailable', 'You can continue as a guest.');
}
