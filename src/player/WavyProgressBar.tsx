import { memo } from 'react';
import { StyleSheet } from 'react-native';
import M3WavyProgress from '../../modules/m3-wavy-progress';

function WavyProgressBar({
  progress,
  playing,
}: {
  progress: number;
  playing: boolean;
}) {
  return (
    <M3WavyProgress
      progress={Math.min(1, Math.max(0, progress))}
      playing={playing}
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
