import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

type NativeProps = ViewProps & {
  progress: number;
  playing: boolean;
};

type LoaderProps = ViewProps & {
  color?: string;
  size?: number;
};

const NativeView = requireNativeView<NativeProps>('M3WavyProgress');
const NativeLoader = requireNativeView<LoaderProps>('M3WavyProgress', 'M3LoadingIndicatorView');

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
