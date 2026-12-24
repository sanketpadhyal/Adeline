import { StatusBar } from 'expo-status-bar';
import { MD3DarkTheme, PaperProvider, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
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
        <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="headlineMedium">Adeline</Text>
        </SafeAreaView>
      </Surface>
      <LaunchAnimation />
      <StatusBar style="light" />
    </PaperProvider>
  );
}
