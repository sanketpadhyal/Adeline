import { StatusBar } from 'expo-status-bar';
import { MD3DarkTheme, PaperProvider } from 'react-native-paper';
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
      <AuthScreen />
      <LaunchAnimation />
      <StatusBar style="light" />
    </PaperProvider>
  );
}
