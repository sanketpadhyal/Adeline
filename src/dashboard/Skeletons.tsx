import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

function usePulse() {
  const pulse = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.72,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return pulse;
}

export const SoundtrackSkeleton = memo(function SoundtrackSkeleton({
  compact = false,
}: {
  compact?: boolean;
}) {
  const pulse = usePulse();
  return (
    <View style={[styles.heroWrap, compact && styles.compactHeroWrap]}>
      <Animated.View
        style={[
          styles.heroCard,
          compact && styles.compactHeroCard,
          { opacity: pulse },
        ]}
      >
        <View style={styles.heroTitle} />
        <View style={styles.heroSubtitle} />
      </Animated.View>
    </View>
  );
});

export const SongCarouselSkeleton = memo(function SongCarouselSkeleton({
  compact = false,
}: {
  compact?: boolean;
}) {
  const pulse = usePulse();
  const { width } = useWindowDimensions();
  const sidePad = compact ? 16 : 20;
  const colWidth = Math.min(Math.round(Math.min(width, 680) - sidePad - 36), 348);

  return (
    <View style={[styles.section, compact && styles.compactSection, { paddingHorizontal: sidePad }]}>
      <View style={styles.headerRow}>
        <Animated.View style={[styles.headingBar, { opacity: pulse }]} />
        <Animated.View style={[styles.pillBar, { opacity: pulse }]} />
      </View>
      <Animated.View style={[styles.songCol, { width: colWidth, opacity: pulse }]}>
        {[0, 1, 2, 3].map(idx => (
          <View key={idx} style={styles.songRow}>
            <View style={[styles.songCover, compact && styles.compactSongCover]} />
            <View style={styles.songMeta}>
              <View style={styles.songLineTop} />
              <View style={styles.songLineBottom} />
            </View>
          </View>
        ))}
      </Animated.View>
    </View>
  );
});

export const AlbumCarouselSkeleton = memo(function AlbumCarouselSkeleton({
  compact = false,
}: {
  compact?: boolean;
}) {
  const pulse = usePulse();
  const sidePad = compact ? 16 : 20;
  const coverSize = compact ? 136 : 156;

  return (
    <View style={[styles.section, compact && styles.compactSection, { paddingHorizontal: sidePad }]}>
      <View style={styles.headerRow}>
        <Animated.View style={[styles.headingBarWide, { opacity: pulse }]} />
      </View>
      <Animated.View style={[styles.albumRow, { opacity: pulse }]}>
        {[0, 1, 2].map(idx => (
          <View key={idx} style={[styles.albumCard, { width: coverSize + 12 }]}>
            <View style={[styles.albumCover, { width: coverSize, height: coverSize }]} />
            <View style={styles.albumLineSmall} />
            <View style={styles.albumLineTop} />
          </View>
        ))}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  heroWrap: {
    marginTop: 16,
    marginHorizontal: 14,
    paddingTop: 22,
  },
  compactHeroWrap: {
    marginTop: 12,
    marginHorizontal: 12,
    paddingTop: 18,
  },
  heroCard: {
    height: 228,
    borderRadius: 24,
    backgroundColor: '#1E1E22',
    justifyContent: 'flex-end',
    padding: 20,
    gap: 10,
  },
  compactHeroCard: {
    height: 198,
    borderRadius: 20,
  },
  heroTitle: {
    width: '52%',
    height: 24,
    borderRadius: 6,
    backgroundColor: '#2E2E34',
  },
  heroSubtitle: {
    width: '68%',
    height: 14,
    borderRadius: 5,
    backgroundColor: '#28282E',
  },
  section: {
    marginTop: 26,
  },
  compactSection: {
    marginTop: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headingBar: {
    width: 150,
    height: 20,
    borderRadius: 6,
    backgroundColor: '#232328',
  },
  headingBarWide: {
    width: 210,
    height: 20,
    borderRadius: 6,
    backgroundColor: '#232328',
  },
  pillBar: {
    width: 68,
    height: 26,
    borderRadius: 999,
    backgroundColor: '#232328',
  },
  songCol: {
    gap: 12,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  songCover: {
    width: 58,
    height: 58,
    borderRadius: 6,
    backgroundColor: '#232328',
  },
  compactSongCover: {
    width: 52,
    height: 52,
    borderRadius: 5,
  },
  songMeta: {
    flex: 1,
    gap: 7,
  },
  songLineTop: {
    width: '66%',
    height: 14,
    borderRadius: 5,
    backgroundColor: '#28282E',
  },
  songLineBottom: {
    width: '44%',
    height: 12,
    borderRadius: 4,
    backgroundColor: '#1E1E22',
  },
  albumRow: {
    flexDirection: 'row',
    gap: 10,
    overflow: 'hidden',
  },
  albumCard: {
    padding: 6,
    paddingBottom: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    gap: 8,
  },
  albumCover: {
    borderRadius: 12,
    backgroundColor: '#232328',
  },
  albumLineSmall: {
    width: '34%',
    height: 10,
    borderRadius: 4,
    backgroundColor: '#1E1E22',
  },
  albumLineTop: {
    width: '78%',
    height: 13,
    borderRadius: 4,
    backgroundColor: '#28282E',
  },
});
