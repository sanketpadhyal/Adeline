import { memo } from 'react';
import { StyleSheet } from 'react-native';
import M3WavyProgress from '../../modules/m3-wavy-progress';

function WavyProgressBar({
  progress,
  playing,
  indicatorColor,
}: {
  progress: number;
  playing: boolean;
  indicatorColor?: string;
}) {
  return (
    <M3WavyProgress
      progress={Math.min(1, Math.max(0, progress))}
      playing={playing}
      indicatorColor={indicatorColor}
      style={styles.bar}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    height: 14,
  },
});

export default memo(WavyProgressBar);
