import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import { Alert } from 'react-native';

const config: {
  client: {
    client_info: { android_client_info: { package_name: string } };
    oauth_client?: { client_type: number; client_id: string }[];
  }[];
} = require('./google-services.json');

const client = config.client.find(item => item.client_info.android_client_info.package_name === 'com.adeline.app');
const webClientId = client?.oauth_client?.find(item => item.client_type === 3)?.client_id;

export function observeSession(update: (signedIn: boolean) => void) {
  return onAuthStateChanged(getAuth(), user => update(user !== null));
}

export async function signInWithGoogle() {
  if (!webClientId) {
    Alert.alert('Google sign-in is unavailable', 'You can continue as a guest.');
    return;
  }

  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return;
  if (!result.data.idToken) throw new Error('Missing Google ID token');
  await signInWithCredential(getAuth(), GoogleAuthProvider.credential(result.data.idToken));
}
