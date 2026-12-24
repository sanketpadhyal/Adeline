import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { MD3DarkTheme, PaperProvider, Surface, Text } from 'react-native-paper';
import AuthScreen from './src/auth/AuthScreen';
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

  return (
    <PaperProvider theme={theme}>
      {isGuest ? (
        <Surface elevation={0} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="headlineMedium">Adeline</Text>
        </Surface>
      ) : (
        <AuthScreen onContinueAsGuest={() => setIsGuest(true)} />
      )}
      <LaunchAnimation />
      <StatusBar style="light" />
    </PaperProvider>
  );
}
