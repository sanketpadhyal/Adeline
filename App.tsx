import { StatusBar } from 'expo-status-bar';
import { MD3LightTheme, PaperProvider, Surface, Text } from 'react-native-paper';

export default function App() {
  return (
    <PaperProvider theme={MD3LightTheme}>
      <Surface elevation={0} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="headlineMedium">Adeline</Text>
      </Surface>
      <StatusBar style="auto" />
    </PaperProvider>
  );
}
