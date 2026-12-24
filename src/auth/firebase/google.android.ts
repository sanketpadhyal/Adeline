import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential } from '@react-native-firebase/auth';
import { requireNativeModule } from 'expo';
import { syncGoogleProfile } from './profile.android';

const config: {
  client: {
    client_info: { android_client_info: { package_name: string } };
    oauth_client?: { client_type: number; client_id: string }[];
  }[];
} = require('./google-services.json');

const client = config.client.find(item => item.client_info.android_client_info.package_name === 'com.adeline.app');
const webClientId = client?.oauth_client?.find(item => item.client_type === 3)?.client_id;

export function observeSession(update: (signedIn: boolean) => void, onSyncError: () => void) {
  const auth = getAuth();
  return onAuthStateChanged(auth, user => {
    update(user !== null);
    if (user) {
      void syncGoogleProfile(user).catch(() => {
        if (auth.currentUser?.uid === user.uid) onSyncError();
      });
    }
  });
}

export async function signInWithGoogle() {
  if (!webClientId) return 'unavailable' as const;

  const picker = requireNativeModule<{ choose(clientId: string): Promise<string | null> }>('AdelineAccountPicker');
  const token = await picker.choose(webClientId);
  if (token) await signInWithCredential(getAuth(), GoogleAuthProvider.credential(token));
}
