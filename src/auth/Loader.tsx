import { Image } from 'expo-image';
import { useTheme } from 'react-native-paper';

export default function Loader({ size, light }: { size: number; light?: boolean }) {
  const { dark } = useTheme();
  const source = (light ?? !dark)
    ? require('../../assets/skeleton-for-light-bg.gif')
    : require('../../assets/skeleton-for-dark-bg.gif');

  return <Image source={source} autoplay contentFit="contain" style={{ width: size, height: size }} />;
}
