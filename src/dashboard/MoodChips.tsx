import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

export type MoodId =
  | 'for_you'
  | 'newbie'
  | 'workout'
  | 'feel_good'
  | 'romance'
  | 'energize'
  | 'focus'
  | 'party'
  | 'chill'
  | 'sad'
  | 'sleep'
  | 'commute'
  | 'indie'
  | 'retro'
  | 'hip_hop'
  | 'lofi'
  | 'rock'
  | 'devotional'
  | 'travel';

type MoodItem = {
  id: MoodId;
  label: string;
};

const FOR_YOU_CHIP: MoodItem = { id: 'for_you', label: 'For you' };
const NEWBIE_CHIP: MoodItem = { id: 'newbie', label: 'Newbie' };

const MOODS: MoodItem[] = [
  { id: 'workout', label: 'Workout' },
  { id: 'feel_good', label: 'Feel good' },
  { id: 'romance', label: 'Romance' },
  { id: 'energize', label: 'Energize' },
  { id: 'focus', label: 'Focus' },
  { id: 'party', label: 'Party' },
  { id: 'chill', label: 'Chill' },
  { id: 'sad', label: 'Sad' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'commute', label: 'Commute' },
  { id: 'indie', label: 'Indie' },
  { id: 'retro', label: 'Retro' },
  { id: 'hip_hop', label: 'Hip-hop' },
  { id: 'lofi', label: 'Lo-fi' },
  { id: 'rock', label: 'Rock' },
  { id: 'devotional', label: 'Devotional' },
  { id: 'travel', label: 'Travel' },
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
  return (
    <View
      style={[
        styles.chipOuter,
        compact && styles.compactChipOuter,
        selected && styles.selectedChipOuter,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={mood.label}
        onPress={onPress}
        android_ripple={{
          color: selected ? 'rgba(10, 10, 10, 0.16)' : 'rgba(255, 255, 255, 0.16)',
          borderless: false,
          foreground: true,
        }}
        style={[
          styles.chip,
          compact && styles.compactChip,
          selected && styles.selectedChip,
        ]}
      >
        {mood.id === 'for_you' && (
          <Image
            source={require('../../assets/for-you-icon.png')}
            contentFit="contain"
            tintColor={selected ? '#0A0A0A' : '#B8F22E'}
            style={styles.forYouIcon}
          />
        )}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          style={[
            styles.label,
            compact && styles.compactLabel,
            selected && styles.selectedLabel,
          ]}
        >
          {mood.label}
        </Text>
      </Pressable>
    </View>
  );
}

export default function MoodChips({
  compact = false,
  isNewbie = true,
  forYouUnlocked = false,
  selected: controlledSelected,
  onSelect,
}: {
  compact?: boolean;
  isNewbie?: boolean;
  forYouUnlocked?: boolean;
  selected?: MoodId | null;
  onSelect?: (mood: MoodId | null) => void;
}) {
  const defaultMood: MoodId | null = forYouUnlocked ? 'for_you' : isNewbie ? 'newbie' : null;
  const [internalSelected, setInternalSelected] = useState<MoodId | null>(defaultMood);
  const selected = controlledSelected !== undefined ? controlledSelected : internalSelected;
  const lead: MoodItem[] = [
    ...(forYouUnlocked ? [FOR_YOU_CHIP] : []),
    ...(isNewbie ? [NEWBIE_CHIP] : []),
  ];
  const chips = [...lead, ...MOODS];

  function toggle(id: MoodId) {
    const fallback: MoodId | null = forYouUnlocked ? 'for_you' : isNewbie ? 'newbie' : null;
    const next = id === 'newbie' || id === 'for_you' ? id : selected === id ? fallback : id;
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
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  compactRow: {
    paddingHorizontal: 14,
    gap: 7,
  },
  chipOuter: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  compactChipOuter: {
    borderRadius: 17,
  },
  selectedChipOuter: {
    borderRadius: 11,
    borderColor: '#FFFFFF',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  compactChip: {
    height: 30,
    paddingHorizontal: 12,
  },
  selectedChip: {
    backgroundColor: '#FFFFFF',
  },
  label: {
    color: '#F2F2F2',
    fontSize: 12.5,
    fontWeight: '500',
    letterSpacing: 0,
  },
  forYouIcon: {
    width: 15,
    height: 15,
    marginRight: 5,
  },
  compactLabel: {
    fontSize: 12,
  },
  selectedLabel: {
    color: '#0A0A0A',
    fontWeight: '700',
  },
});
