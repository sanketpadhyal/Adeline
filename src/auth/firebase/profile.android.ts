import type { User } from '@react-native-firebase/auth';
import { doc, getFirestore, runTransaction, Timestamp } from '@react-native-firebase/firestore';

export async function syncGoogleProfile(user: User) {
  const google = user.providerData.find(provider => provider.providerId === 'google.com');
  if (!google) return;

  const { creationTime, lastSignInTime } = user.metadata;
  if (!creationTime || !lastSignInTime) throw new Error('Missing account timestamps');

  const database = getFirestore();
  const reference = doc(database, 'users', user.uid);
  const lastLoginAt = Timestamp.fromDate(new Date(lastSignInTime));

  await runTransaction(database, async transaction => {
    const snapshot = await transaction.get(reference);
    const previous = snapshot.data();
    if (previous?.lastLoginAt instanceof Timestamp && previous.lastLoginAt.toMillis() >= lastLoginAt.toMillis()) return;

    if (snapshot.exists()) {
      transaction.update(reference, { lastLoginAt });
      return;
    }

    transaction.set(reference, {
      name: google.displayName ?? user.displayName,
      photoURL: google.photoURL ?? user.photoURL,
      createdAt: Timestamp.fromDate(new Date(creationTime)),
      lastLoginAt,
    });
  });
}
