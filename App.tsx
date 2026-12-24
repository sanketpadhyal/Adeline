import { StatusBar } from 'expo-status-bar';
import { MD3DarkTheme, PaperProvider, Surface } from 'react-native-paper';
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
  return (
    <PaperProvider theme={theme}>
      <Surface elevation={0} style={{ flex: 1 }}>
        <AuthScreen />
      </Surface>
      <LaunchAnimation />
      <StatusBar style="light" />
    </PaperProvider>
  );
}
