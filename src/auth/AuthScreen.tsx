import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

export default function AuthScreen() {
  const { colors } = useTheme();

  return <View style={[styles.screen, { backgroundColor: colors.background }]} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
