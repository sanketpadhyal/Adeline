import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { observeSession } from './src/auth/firebase/google';
import { MD3DarkTheme, PaperProvider, Surface, Text } from 'react-native-paper';
import AuthScreen from './src/auth/AuthScreen';
import AlertPanel from './src/panel/AlertPanel';
import LaunchAnimation from './src/LaunchAnimation';

const theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    background: '#131313',
    surface: '#131313',
  },
};

export default function App() {
  const [isGuest, setIsGuest] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const [syncFailed, setSyncFailed] = useState(false);

  useEffect(() => observeSession(setSignedIn, () => setSyncFailed(true)), []);

  return (
    <PaperProvider theme={theme}>
      {isGuest || signedIn ? (
        <Surface elevation={0} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="headlineMedium">Adeline</Text>
        </Surface>
      ) : (
        <AuthScreen onContinueAsGuest={() => setIsGuest(true)} />
      )}
      {signedIn && syncFailed && <AlertPanel name="profileSyncFailed" onClose={() => setSyncFailed(false)} />}
      <LaunchAnimation />
      <StatusBar style="light" />
    </PaperProvider>
  );
}
