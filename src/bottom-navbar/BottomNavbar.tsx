import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView, type BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, type RefObject, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type NavTab = 'home' | 'explore' | 'liked' | 'library' | 'downloads';

type TabConfig = {
  id: NavTab;
  label: string;
  labelWidth: number;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
};

const TABS: TabConfig[] = [
  { id: 'home', label: 'Home', labelWidth: 50, activeIcon: 'home', inactiveIcon: 'home-outline' },
  { id: 'explore', label: 'Explore', labelWidth: 58, activeIcon: 'compass', inactiveIcon: 'compass-outline' },
  { id: 'liked', label: 'Liked', labelWidth: 46, activeIcon: 'heart', inactiveIcon: 'heart-outline' },
  { id: 'library', label: 'Library', labelWidth: 54, activeIcon: 'albums', inactiveIcon: 'albums-outline' },
  { id: 'downloads', label: 'Downloads', labelWidth: 80, activeIcon: 'arrow-down-circle', inactiveIcon: 'arrow-down-circle-outline' },
];

const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);

function NavItem({
  tab,
  active,
  compact,
  onPress,
}: {
  tab: TabConfig;
  active: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: 300,
      easing: SMOOTH_EASE,
      useNativeDriver: false,
    }).start();
  }, [active, progress]);

  function onPressIn() {
    Animated.spring(pressScale, {
      toValue: 0.92,
      speed: 35,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  }

  function onPressOut() {
    Animated.spring(pressScale, {
      toValue: 1,
      speed: 24,
      bounciness: 6,
      useNativeDriver: true,
    }).start();
  }

  const iconSize = compact ? 24 : 26;
  const ionSize = compact ? 20 : 21;

  const pillBg = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(52, 52, 52, 0)', 'rgba(52, 52, 52, 0.96)'],
  });

  const padH = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [10, compact ? 13 : 16],
  });

  const labelMaxW = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, tab.labelWidth],
  });

  const labelMarginL = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, compact ? 6 : 8],
  });

  const labelOpacity = progress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0, 1],
  });

  const labelShiftX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

  const iconScale = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.08, 1],
  });

  return (
    <Animated.View style={{ transform: [{ scale: pressScale }] }}>
      <Animated.View
        style={[
          styles.item,
          {
            backgroundColor: pillBg,
            paddingHorizontal: padH,
          },
        ]}
      >
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          accessibilityLabel={tab.label}
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          android_ripple={{ color: 'rgba(184, 242, 46, 0.16)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.itemPress,
            pressed && !active && styles.itemHovered,
          ]}
        >
          <Animated.View style={{ transform: [{ scale: iconScale }] }}>
            {tab.id === 'home' ? (
              <Image
                source={
                  active
                    ? require('../../assets/nav-home-filled.png')
                    : require('../../assets/nav-home-outline.png')
                }
                contentFit="contain"
                tintColor={active ? '#B8F22E' : 'rgba(247, 249, 249, 0.85)'}
                style={{ width: iconSize, height: iconSize }}
              />
            ) : tab.id === 'explore' ? (
              <Image
                source={
                  active
                    ? require('../../assets/nav-explore-filled.png')
                    : require('../../assets/nav-explore-outline.png')
                }
                contentFit="contain"
                tintColor={active ? '#B8F22E' : 'rgba(247, 249, 249, 0.85)'}
                style={{ width: iconSize, height: iconSize }}
              />
            ) : (
              <Ionicons
                name={active ? tab.activeIcon : tab.inactiveIcon}
                size={ionSize}
                color={active ? '#B8F22E' : 'rgba(247, 249, 249, 0.85)'}
              />
            )}
          </Animated.View>

          <Animated.View
            style={[
              styles.labelWrap,
              {
                maxWidth: labelMaxW,
                marginLeft: labelMarginL,
                opacity: labelOpacity,
                transform: [{ translateX: labelShiftX }],
              },
            ]}
          >
            <Animated.Text
              numberOfLines={1}
              style={[styles.label, compact && styles.compactLabel]}
            >
              {tab.label}
            </Animated.Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

export default function BottomNavbar({
  activeTab,
  onSelect,
  blurTarget,
}: {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  blurTarget?: RefObject<ComponentRef<typeof BlurTargetView> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const bottomPadding = Math.max(insets.bottom, 10);

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(19, 19, 19, 0)', 'rgba(19, 19, 19, 0.58)']}
        style={styles.topFeather}
      />
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurView"
        intensity={95}
        blurReductionFactor={2}
        tint="dark"
        style={[styles.outer, { paddingBottom: bottomPadding }]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(24, 24, 26, 0.52)', 'rgba(19, 19, 19, 0.78)', 'rgba(15, 15, 17, 0.90)']}
          locations={[0, 0.5, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.bar, compact && styles.compactBar]}>
          {TABS.map(tab => (
            <NavItem
              key={tab.id}
              tab={tab}
              active={tab.id === activeTab}
              compact={compact}
              onPress={() => {
                if (tab.id !== activeTab) onSelect(tab.id);
              }}
            />
          ))}
        </View>
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  topFeather: {
    width: '100%',
    height: 26,
    marginBottom: -8,
  },
  outer: {
    width: '100%',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: 'rgba(20, 20, 22, 0.58)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  bar: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  compactBar: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  item: {
    height: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    overflow: 'hidden',
  },
  itemPress: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemHovered: {
    opacity: 0.9,
  },
  labelWrap: {
    overflow: 'hidden',
    justifyContent: 'center',
  },
  label: {
    color: '#F7F9F9',
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  compactLabel: {
    fontSize: 12.5,
  },
});
