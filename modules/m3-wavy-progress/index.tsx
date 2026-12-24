import { requireNativeView } from 'expo';
import type { ViewProps } from 'react-native';

type NativeProps = ViewProps & {
  progress: number;
  playing: boolean;
};

const NativeView = requireNativeView<NativeProps>('M3WavyProgress');

export default function M3WavyProgress(props: NativeProps) {
  return <NativeView {...props} />;
}
