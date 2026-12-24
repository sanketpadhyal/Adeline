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
    outputRange: ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 1)'],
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
          android_ripple={{ color: active ? 'rgba(10, 10, 10, 0.16)' : 'rgba(255, 255, 255, 0.16)', borderless: false, foreground: true }}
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
                tintColor={active ? '#0A0A0A' : 'rgba(247, 249, 249, 0.85)'}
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
                tintColor={active ? '#0A0A0A' : 'rgba(247, 249, 249, 0.85)'}
                style={{ width: iconSize, height: iconSize }}
              />
            ) : (
              <Ionicons
                name={active ? tab.activeIcon : tab.inactiveIcon}
                size={ionSize}
                color={active ? '#0A0A0A' : 'rgba(247, 249, 249, 0.85)'}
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
  onHomeDoubleTap,
  blurTarget,
}: {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  onHomeDoubleTap?: () => void;
  blurTarget?: RefObject<ComponentRef<typeof BlurTargetView> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const lastHomeTapRef = useRef(0);
  const bottomPadding = Math.max(insets.bottom, 10);
  const featherHeight = 84;
  const barHeight = (compact ? 54 : 58) + bottomPadding;
  const totalHeight = featherHeight + barHeight;
  const blurStart = featherHeight / totalHeight;

  return (
    <View style={[styles.wrapper, { height: totalHeight }]} pointerEvents="box-none">
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurView"
        intensity={28}
        blurReductionFactor={4}
        tint="systemChromeMaterialDark"
        style={[styles.outer, { height: barHeight }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(3, 3, 3, 0)',
          'rgba(3, 3, 3, 0.04)',
          'rgba(3, 3, 3, 0.16)',
          'rgba(3, 3, 3, 0.36)',
          'rgba(3, 3, 3, 0.62)',
          'rgba(3, 3, 3, 0.84)',
          'rgba(3, 3, 3, 0.94)',
          'rgba(3, 3, 3, 0.97)',
        ]}
        locations={[
          0,
          blurStart * 0.2,
          blurStart * 0.4,
          blurStart * 0.58,
          blurStart * 0.74,
          blurStart * 0.88,
          blurStart,
          1,
        ]}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.barWrap,
          { paddingBottom: bottomPadding },
        ]}
      >
        <View style={[styles.bar, compact && styles.compactBar]}>
          {TABS.map(tab => (
            <NavItem
              key={tab.id}
              tab={tab}
              active={tab.id === activeTab}
              compact={compact}
              onPress={() => {
                if (tab.id === 'home' && activeTab === 'home') {
                  const now = Date.now();
                  if (now - lastHomeTapRef.current < 320) {
                    lastHomeTapRef.current = 0;
                    onHomeDoubleTap?.();
                  } else {
                    lastHomeTapRef.current = now;
                  }
                  return;
                }
                if (tab.id !== activeTab) onSelect(tab.id);
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  barWrap: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 6,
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
    color: '#0A0A0A',
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  compactLabel: {
    fontSize: 12.5,
  },
});
