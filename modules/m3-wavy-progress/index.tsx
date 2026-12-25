import { requireNativeModule, requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

export type ArtworkPalette = {
  accent: string;
  onAccent: string;
  tonal: string;
};

type NativeProps = ViewProps & {
  progress: number;
  playing: boolean;
  indicatorColor?: string;
};

type LoaderProps = ViewProps & {
  color?: string;
  size?: number;
};

const NativeView = requireNativeView<NativeProps>('M3WavyProgress');
const NativeLoader = requireNativeView<LoaderProps>('M3WavyProgress', 'M3LoadingIndicatorView');
const NativeModule = requireNativeModule<{
  getArtworkPalette?: (url: string) => Promise<ArtworkPalette>;
}>('M3WavyProgress');

export async function getArtworkPalette(url: string): Promise<ArtworkPalette> {
  const fallback: ArtworkPalette = {
    accent: '#FFFFFF',
    onAccent: '#0A0A0A',
    tonal: 'rgba(255, 255, 255, 0.1)',
  };
  if (!url || !NativeModule?.getArtworkPalette) return fallback;
  try {
    return await NativeModule.getArtworkPalette(url);
  } catch {
    return fallback;
  }
}

export default function M3WavyProgress(props: NativeProps) {
  return <NativeView {...props} />;
}

export function M3LoadingIndicator({ color = '#FFFFFF', size = 24, style, ...rest }: LoaderProps) {
  return (
    <NativeLoader
      color={color}
      size={size}
      style={[{ width: size + 4, height: size + 4 }, style]}
      {...rest}
    />
  );
}
