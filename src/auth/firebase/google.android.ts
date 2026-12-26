import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signOut } from '@react-native-firebase/auth';
import { requireNativeModule } from 'expo';
import { syncGoogleProfile } from './profile.android';
import { hydrateLocalStore, initializeUserStore } from '../../config';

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
      void hydrateLocalStore(user.uid);
      void syncGoogleProfile(user)
        .catch(() => {
          if (auth.currentUser?.uid === user.uid) onSyncError();
        })
        .finally(() => {
          if (auth.currentUser?.uid === user.uid) void initializeUserStore(user.uid);
        });
    } else {
      void initializeUserStore(null);
    }
  });
}

export function getProfilePhoto() {
  return getAuth().currentUser?.photoURL ?? null;
}

export async function signInWithGoogle(onStage: (stage: string) => void) {
  if (!webClientId) return 'unavailable' as const;

  const picker = requireNativeModule<{ choose(clientId: string): Promise<{ idToken: string; accessToken: string } | null> }>('AdelineAccountPicker');
  const tokens = await picker.choose(webClientId);
  if (!tokens) return;
  onStage('Google token');
  const credential = GoogleAuthProvider.credential(tokens.idToken, tokens.accessToken);
  onStage('Firebase Auth');
  await signInWithCredential(getAuth(), credential);
}

export async function signOutSession() {
  await signOut(getAuth());
}
