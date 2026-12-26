import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView, type BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, memo, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type NavTab = 'home' | 'search' | 'liked' | 'explore' | 'downloads' | 'recent';

type TabConfig = {
  id: NavTab;
  label: string;
  labelWidth: number;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
};

const TABS: TabConfig[] = [
  { id: 'home', label: 'Home', labelWidth: 50, activeIcon: 'home', inactiveIcon: 'home-outline' },
  { id: 'search', label: 'Search', labelWidth: 56, activeIcon: 'search', inactiveIcon: 'search-outline' },
  { id: 'recent', label: 'Recent', labelWidth: 56, activeIcon: 'time', inactiveIcon: 'time-outline' },
  { id: 'liked', label: 'Liked', labelWidth: 46, activeIcon: 'heart', inactiveIcon: 'heart-outline' },
  { id: 'explore', label: 'Cached', labelWidth: 58, activeIcon: 'sync-circle', inactiveIcon: 'sync-circle-outline' },
  { id: 'downloads', label: 'Downloads', labelWidth: 80, activeIcon: 'arrow-down-circle', inactiveIcon: 'arrow-down-circle-outline' },
];

const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const BASE_PILL_W = 100;

const NavItem = memo(function NavItem({
  tab,
  active,
  narrow,
  compact,
  showDot = false,
  onPress,
  onMeasure,
}: {
  tab: TabConfig;
  active: boolean;
  narrow: boolean;
  compact: boolean;
  showDot?: boolean;
  onPress: () => void;
  onMeasure: (id: NavTab, x: number, width: number) => void;
}) {
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;
  const iconScale = useRef(new Animated.Value(1)).current;
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: 145,
      easing: SMOOTH_EASE,
      useNativeDriver: true,
    }).start();
    if (active) {
      iconScale.setValue(0.86);
      Animated.spring(iconScale, {
        toValue: 1,
        speed: 40,
        bounciness: 6,
        useNativeDriver: true,
      }).start();
    }
  }, [active, progress, iconScale]);

  const iconSize = narrow ? 22 : compact ? 24 : 26;
  const ionSize = narrow ? 19 : compact ? 20 : 21;
  const inactivePad = narrow ? 6 : compact ? 8 : 10;
  const activePad = narrow ? 10 : compact ? 12 : 15;
  const minSlotWidth = narrow ? 34 : compact ? 38 : 42;
  const labelGap = narrow ? 5 : compact ? 6 : 7;

  const labelOpacity = progress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 0, 1],
  });

  const labelShiftX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 0],
  });

  return (
    <View
      onLayout={e => onMeasure(tab.id, e.nativeEvent.layout.x, e.nativeEvent.layout.width)}
      style={[
        styles.item,
        { minWidth: minSlotWidth },
        active && styles.itemActive,
      ]}
    >
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={tab.label}
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        style={({ pressed }) => [
          styles.itemPress,
          !active && (hovered || pressed) && styles.itemHover,
          active && pressed && styles.itemActivePressed,
        ]}
      >
        <View
          style={[
            styles.itemInner,
            { paddingHorizontal: active ? activePad : inactivePad },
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
                    ? require('../../assets/nav-cached-filled.png')
                    : require('../../assets/nav-cached-outline.png')
                }
                contentFit="contain"
                tintColor={active ? '#0A0A0A' : 'rgba(247, 249, 249, 0.85)'}
                style={{ width: iconSize - 3, height: iconSize - 3 }}
              />
            ) : (
              <Ionicons
                name={active ? tab.activeIcon : tab.inactiveIcon}
                size={ionSize}
                color={active ? '#0A0A0A' : 'rgba(247, 249, 249, 0.85)'}
              />
            )}
            {showDot && (
              <View style={[styles.badgeDot, active && styles.badgeDotActive]} />
            )}
          </Animated.View>

          {active && (
            <Animated.View
              style={[
                styles.labelWrap,
                {
                  marginLeft: labelGap,
                  opacity: labelOpacity,
                  transform: [{ translateX: labelShiftX }],
                },
              ]}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1}
                style={[styles.label, compact && styles.compactLabel, narrow && styles.narrowLabel]}
              >
                {tab.label}
              </Text>
            </Animated.View>
          )}
        </View>
      </Pressable>
    </View>
  );
});

export default memo(function BottomNavbar({
  activeTab,
  hasActiveDownloads = false,
  onSelect,
  onHomeDoubleTap,
  blurTarget,
}: {
  activeTab: NavTab;
  hasActiveDownloads?: boolean;
  onSelect: (tab: NavTab) => void;
  onHomeDoubleTap?: () => void;
  blurTarget?: RefObject<ComponentRef<typeof BlurTargetView> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const compact = width < 400;
  const outerPad = narrow ? 6 : compact ? 10 : 14;
  const lastHomeTapRef = useRef(0);
  const layoutsRef = useRef<Partial<Record<NavTab, { x: number; width: number }>>>({});
  const pillCenterX = useRef(new Animated.Value(0)).current;
  const pillScaleX = useRef(new Animated.Value(1)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const pillReadyRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const animatePillTo = useCallback(
    (tabId: NavTab, immediate: boolean) => {
      const box = layoutsRef.current[tabId];
      if (!box || box.width <= 0) return;
      const targetCenter = box.x + box.width / 2 - BASE_PILL_W / 2;
      const targetScale = box.width / BASE_PILL_W;
      if (immediate) {
        pillCenterX.setValue(targetCenter);
        pillScaleX.setValue(targetScale);
        pillOpacity.setValue(1);
        pillReadyRef.current = true;
        return;
      }
      Animated.parallel([
        Animated.spring(pillCenterX, {
          toValue: targetCenter,
          stiffness: 340,
          damping: 26,
          mass: 0.75,
          useNativeDriver: true,
        }),
        Animated.spring(pillScaleX, {
          toValue: targetScale,
          stiffness: 340,
          damping: 26,
          mass: 0.75,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [pillCenterX, pillScaleX, pillOpacity],
  );

  const handleMeasure = useCallback(
    (id: NavTab, x: number, w: number) => {
      layoutsRef.current[id] = { x, width: w };
      if (id === activeTabRef.current) {
        animatePillTo(id, !pillReadyRef.current);
      }
    },
    [animatePillTo],
  );

  useEffect(() => {
    if (pillReadyRef.current) {
      animatePillTo(activeTab, false);
    }
  }, [activeTab, width, animatePillTo]);

  const bottomPadding = Math.max(insets.bottom, 10);
  const featherHeight = 84;
  const barHeight = (narrow ? 54 : 58) + bottomPadding;
  const totalHeight = featherHeight + barHeight;
  const blurStart = featherHeight / totalHeight;

  return (
    <View style={[styles.wrapper, { height: totalHeight }]} pointerEvents="box-none">
      {Platform.OS === 'ios' && (
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurView"
          intensity={22}
          blurReductionFactor={8}
          tint="systemChromeMaterialDark"
          style={[styles.outer, { height: barHeight }]}
        />
      )}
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
          { paddingBottom: bottomPadding, paddingHorizontal: outerPad },
        ]}
      >
        <View style={[styles.bar, narrow && styles.compactBar]}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingPill,
              {
                top: narrow ? 2 : 4,
                opacity: pillOpacity,
                transform: [{ translateX: pillCenterX }, { scaleX: pillScaleX }],
              },
            ]}
          />
          {TABS.map(tab => (
            <NavItem
              key={tab.id}
              tab={tab}
              active={tab.id === activeTab}
              showDot={tab.id === 'downloads' && hasActiveDownloads}
              narrow={narrow}
              compact={compact}
              onMeasure={handleMeasure}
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
                if (tab.id !== activeTab) {
                  Vibration.vibrate(8);
                  onSelect(tab.id);
                }
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
});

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
    position: 'relative',
    overflow: 'hidden',
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    width: BASE_PILL_W,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  compactBar: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  item: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  itemActive: {
    flexShrink: 1,
  },
  activePillFill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
  },
  itemPress: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    overflow: 'hidden',
  },
  itemHover: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  itemActivePressed: {
    opacity: 0.88,
  },
  itemInner: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: {
    overflow: 'hidden',
    justifyContent: 'center',
    flexShrink: 1,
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
  narrowLabel: {
    fontSize: 11.5,
  },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#F59E0B',
  },
  badgeDotActive: {
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
});
