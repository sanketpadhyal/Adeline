import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

const WAVE_LENGTH = 20;
const STEPS_PER_WAVE = 10;
const STEP_WIDTH = WAVE_LENGTH / STEPS_PER_WAVE;
const DOT_SIZE = 2.6;
const AMPLITUDE = 2.1;
const TRACK_HEIGHT = 8;

const WaveStrip = memo(function WaveStrip({ totalWidth }: { totalWidth: number }) {
  const waves = Math.ceil(totalWidth / WAVE_LENGTH) + 2;
  const totalDots = waves * STEPS_PER_WAVE;

  const dots = useMemo(() => {
    const out: { left: number; top: number }[] = [];
    for (let i = 0; i < totalDots; i += 1) {
      const angle = (i / STEPS_PER_WAVE) * Math.PI * 2;
      const top = TRACK_HEIGHT / 2 - DOT_SIZE / 2 + Math.sin(angle) * AMPLITUDE;
      out.push({ left: i * STEP_WIDTH, top });
    }
    return out;
  }, [totalDots]);

  return (
    <View style={[styles.strip, { width: totalDots * STEP_WIDTH }]}>
      {dots.map((d, idx) => (
        <View
          key={idx}
          style={[
            styles.dot,
            {
              left: d.left,
              top: d.top,
            },
          ]}
        />
      ))}
    </View>
  );
});

function WavyProgressBar({
  progress,
  playing,
}: {
  progress: number;
  playing: boolean;
}) {
  const { width } = useWindowDimensions();
  const phase = useRef(new Animated.Value(0)).current;
  const clamped = Math.min(1, Math.max(0, progress));

  useEffect(() => {
    if (!playing) {
      phase.stopAnimation();
      return;
    }
    phase.setValue(0);
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: -WAVE_LENGTH,
        duration: 850,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [playing, phase]);

  return (
    <View style={styles.track}>
      {clamped > 0 && (
        <View style={[styles.activeClip, { width: `${clamped * 100}%` }]}>
          <Animated.View
            renderToHardwareTextureAndroid
            style={[
              styles.waveMover,
              {
                transform: [{ translateX: phase }],
              },
            ]}
          >
            <WaveStrip totalWidth={width} />
          </Animated.View>
        </View>
      )}
      <View style={styles.remainder} />
      <View style={styles.stopDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TRACK_HEIGHT,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 2,
    position: 'relative',
  },
  activeClip: {
    height: TRACK_HEIGHT,
    maxWidth: '98%',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  waveMover: {
    height: TRACK_HEIGHT,
  },
  strip: {
    height: TRACK_HEIGHT,
    position: 'relative',
  },
  dot: {
    position: 'absolute',
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: '#FFFFFF',
  },
  remainder: {
    flex: 1,
    height: 3.2,
    borderRadius: 1.6,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  stopDot: {
    position: 'absolute',
    right: 2,
    top: (TRACK_HEIGHT - 3.2) / 2,
    width: 3.2,
    height: 3.2,
    borderRadius: 1.6,
    backgroundColor: '#FFFFFF',
  },
});

export default memo(WavyProgressBar);
