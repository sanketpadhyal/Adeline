import { useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

export type MoodId =
  | 'newbie'
  | 'podcasts'
  | 'workout'
  | 'feel_good'
  | 'romance'
  | 'energize'
  | 'focus'
  | 'party'
  | 'chill';

type MoodItem = {
  id: MoodId;
  label: string;
};

const NEWBIE_CHIP: MoodItem = { id: 'newbie', label: 'Newbie' };

const MOODS: MoodItem[] = [
  { id: 'podcasts', label: 'Podcasts' },
  { id: 'workout', label: 'Workout' },
  { id: 'feel_good', label: 'Feel good' },
  { id: 'romance', label: 'Romance' },
  { id: 'energize', label: 'Energize' },
  { id: 'focus', label: 'Focus' },
  { id: 'party', label: 'Party' },
  { id: 'chill', label: 'Chill' },
];

function MoodChip({
  mood,
  selected,
  compact,
  onPress,
}: {
  mood: MoodItem;
  selected: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const morph = useRef(new Animated.Value(0)).current;

  function handlePressIn() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 0.94,
        speed: 32,
        bounciness: 0,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 1,
        speed: 28,
        bounciness: 4,
        useNativeDriver: false,
      }),
    ]).start();
  }

  function handlePressOut() {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        speed: 22,
        bounciness: 6,
        useNativeDriver: false,
      }),
      Animated.spring(morph, {
        toValue: 0,
        speed: 18,
        bounciness: 5,
        useNativeDriver: false,
      }),
    ]).start();
  }

  const chipRadius = morph.interpolate({
    inputRange: [0, 1],
    outputRange: selected ? [11, 8] : [compact ? 17 : 18, 9],
  });

  return (
    <Animated.View
      style={[
        styles.chipOuter,
        selected && styles.selectedChipOuter,
        {
          borderRadius: chipRadius,
          transform: [{ scale }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={mood.label}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        android_ripple={{
          color: selected ? 'rgba(19, 19, 19, 0.20)' : 'rgba(184, 242, 46, 0.16)',
          borderless: false,
          foreground: true,
        }}
        style={({ pressed }) => [
          styles.chip,
          compact && styles.compactChip,
          pressed && !selected && styles.hoveredChip,
          selected && styles.selectedChip,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            compact && styles.compactLabel,
            selected && styles.selectedLabel,
          ]}
        >
          {mood.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export default function MoodChips({
  compact = false,
  isNewbie = true,
  selected: controlledSelected,
  onSelect,
}: {
  compact?: boolean;
  isNewbie?: boolean;
  selected?: MoodId | null;
  onSelect?: (mood: MoodId | null) => void;
}) {
  const [internalSelected, setInternalSelected] = useState<MoodId | null>(isNewbie ? 'newbie' : null);
  const selected = controlledSelected !== undefined ? controlledSelected : internalSelected;
  const chips = isNewbie ? [NEWBIE_CHIP, ...MOODS] : MOODS;

  function toggle(id: MoodId) {
    const next = id === 'newbie' ? 'newbie' : selected === id ? (isNewbie ? 'newbie' : null) : id;
    if (controlledSelected === undefined) setInternalSelected(next);
    onSelect?.(next);
  }

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, compact && styles.compactRow]}
      >
        {chips.map(mood => (
          <MoodChip
            key={mood.id}
            mood={mood}
            selected={selected === mood.id}
            compact={compact}
            onPress={() => toggle(mood.id)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 14,
  },
  compactWrap: {
    marginTop: 10,
  },
  row: {
    paddingHorizontal: 22,
    gap: 10,
    alignItems: 'center',
  },
  compactRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chipOuter: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  selectedChipOuter: {
    borderColor: '#FFFFFF',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  hoveredChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  compactChip: {
    height: 33,
    paddingHorizontal: 15,
  },
  selectedChip: {
    backgroundColor: '#FFFFFF',
  },
  label: {
    color: '#F2F2F2',
    fontSize: 13.5,
    fontWeight: '500',
    letterSpacing: 0,
  },
  compactLabel: {
    fontSize: 12.5,
  },
  selectedLabel: {
    color: '#0A0A0A',
    fontWeight: '700',
  },
});
