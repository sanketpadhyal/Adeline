import { BlurTargetView, BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, type GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomNavbar, { type NavTab } from '../bottom-navbar/BottomNavbar';
import AmbientBackground from './AmbientBackground';
import MaterialMorphLoader from './MaterialMorphLoader';
import MoodChips, { type MoodId } from './MoodChips';
import PopularAlbums from './PopularAlbums';
import SoundtrackCard from './SoundtrackCard';
import TrendingSongs from './TrendingSongs';
import AlertPanel from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';

const PULL_THRESHOLD = 48;
const PULL_MAX = 96;

export default function DashboardScreen({
  profilePhoto,
  ready = true,
}: {
  profilePhoto: string | null;
  ready?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = height < 720 || width < 360;
  const headerHeight = compact ? 46 : 56;
  const chipsHeight = compact ? 52 : 60;
  const topBarHeight = insets.top + chipsHeight;
  const topFeatherHeight = 84;
  const topScrimHeight = topBarHeight + topFeatherHeight;
  const topBlurEnd = topBarHeight / topScrimHeight;
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const isNewbie = true;
  const [selectedMood, setSelectedMood] = useState<MoodId | null>(isNewbie ? 'newbie' : null);
  const [soundtrackArtUrls, setSoundtrackArtUrls] = useState<string[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const soundtrackProgress = useRef(new Animated.Value(0)).current;
  const headerProgress = useRef(new Animated.Value(0)).current;
  const searchProgress = useRef(new Animated.Value(0)).current;
  const navProgress = useRef(new Animated.Value(0)).current;
  const tabFade = useRef(new Animated.Value(1)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollOffsetRef = useRef(0);
  const pullY = useRef(new Animated.Value(0)).current;
  const currentPullRef = useRef(0);
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const touchCanPullRef = useRef(false);
  const refreshingRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTargetRef = useRef<ComponentRef<typeof BlurTargetView> | null>(null);

  useEffect(() => {
    refreshingRef.current = false;
    currentPullRef.current = 0;
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshingRef.current = false;
    };
  }, []);

  const pullProgress = useMemo(
    () =>
      pullY.interpolate({
        inputRange: [0, PULL_THRESHOLD],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    [pullY],
  );

  const loaderOpacity = useMemo(
    () =>
      pullY.interpolate({
        inputRange: [0, 6, 20],
        outputRange: [0, 0.9, 1],
        extrapolate: 'clamp',
      }),
    [pullY],
  );

  const loaderScale = useMemo(
    () =>
      pullY.interpolate({
        inputRange: [0, PULL_THRESHOLD * 0.6, PULL_THRESHOLD, PULL_MAX],
        outputRange: [0.7, 0.95, 1, 1.06],
        extrapolate: 'clamp',
      }),
    [pullY],
  );

  const loaderTranslateY = useMemo(
    () =>
      pullY.interpolate({
        inputRange: [0, PULL_THRESHOLD, PULL_MAX],
        outputRange: [-60, insets.top + headerHeight + 12, insets.top + headerHeight + 48],
        extrapolate: 'clamp',
      }),
    [pullY, insets.top, headerHeight],
  );

  function handleTouchStart(event: GestureResponderEvent) {
    touchStartYRef.current = event.nativeEvent.pageY;
    touchStartXRef.current = event.nativeEvent.pageX;
    touchCanPullRef.current = scrollOffsetRef.current <= 12 && !refreshingRef.current;
  }

  function handleTouchMove(event: GestureResponderEvent) {
    if (!touchCanPullRef.current || refreshingRef.current) return;
    if (scrollOffsetRef.current > 12) {
      touchCanPullRef.current = false;
      currentPullRef.current = 0;
      pullY.setValue(0);
      return;
    }
    const dy = event.nativeEvent.pageY - touchStartYRef.current;
    const dx = event.nativeEvent.pageX - touchStartXRef.current;
    if (dy <= 2 || Math.abs(dy) < Math.abs(dx)) return;
    const raw = dy - 2;
    const clamped = Math.min(PULL_MAX, raw * 0.65);
    currentPullRef.current = clamped;
    pullY.setValue(clamped);
  }

  function finishRefresh() {
    refreshTimerRef.current = null;
    Animated.timing(pullY, {
      toValue: 0,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start(() => {
      refreshingRef.current = false;
      setRefreshing(false);
    });
  }

  function handleTouchEnd() {
    if (refreshingRef.current) return;
    const dragged = currentPullRef.current;
    touchCanPullRef.current = false;
    currentPullRef.current = 0;
    if (dragged >= PULL_THRESHOLD) {
      refreshingRef.current = true;
      setRefreshing(true);
      setRefreshKey(prev => prev + 1);
      Animated.timing(pullY, {
        toValue: PULL_THRESHOLD,
        duration: 200,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start();
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(finishRefresh, 1200);
    } else if (dragged > 0) {
      Animated.timing(pullY, {
        toValue: 0,
        duration: 280,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start();
    }
  }

  const pinnedTranslateY = scrollY.interpolate({
    inputRange: [0, headerHeight],
    outputRange: [headerHeight, 0],
    extrapolate: 'clamp',
  });

  const blurOpacity = scrollY.interpolate({
    inputRange: [headerHeight * 0.4, headerHeight + 18],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  useEffect(() => {
    tabFade.setValue(0);
    Animated.timing(tabFade, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeTab, tabFade]);

  useEffect(() => {
    if (!ready) return;
    const animation = Animated.stagger(90, [
      Animated.timing(headerProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(searchProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(navProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [ready, headerProgress, searchProgress, navProgress]);

  const headerAnimStyle = {
    opacity: headerProgress,
    transform: [
      {
        translateY: headerProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [22, 0],
        }),
      },
    ],
  };

  const searchAnimStyle = {
    opacity: searchProgress,
    transform: [
      {
        translateY: searchProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [26, 0],
        }),
      },
    ],
  };

  const headerNode = (
    <Animated.View style={[styles.header, compact && styles.compactHeader, headerAnimStyle]}>
      <View style={styles.brand}>
        <Image source={require('../../assets/icon.png')} style={[styles.logo, compact && styles.compactLogo]} />
        <Text numberOfLines={1} style={[styles.wordmark, compact && styles.compactWordmark]}>the <Text style={styles.name}>adeline</Text></Text>
      </View>
      <View style={[styles.headerActions, compact && styles.compactHeaderActions]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Listening history"
          android_ripple={{ color: 'rgba(184, 242, 46, 0.18)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.updateButton,
            compact && styles.compactActionButton,
            pressed && styles.pressed,
          ]}
        >
          <Image
            source={require('../../assets/history-icon.png')}
            contentFit="contain"
            style={compact ? styles.compactHistoryIcon : styles.historyIcon}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Check for app updates"
          onPress={() => setPanel('updateUnavailable')}
          android_ripple={{ color: 'rgba(184, 242, 46, 0.18)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.updateButton,
            compact && styles.compactActionButton,
            pressed && styles.pressed,
          ]}
        >
          <Image
            source={require('../../assets/update-icon.png')}
            contentFit="contain"
            style={compact ? styles.compactUpdateIcon : styles.updateIcon}
          />
        </Pressable>
        {profilePhoto && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Account"
            android_ripple={{ color: 'rgba(184, 242, 46, 0.22)', borderless: false, foreground: true }}
            style={({ pressed }) => [
              styles.profileButton,
              compact && styles.compactProfilePhoto,
              pressed && styles.pressed,
            ]}
          >
            <Image source={{ uri: profilePhoto }} contentFit="cover" style={styles.profileImage} />
          </Pressable>
        )}
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.screen}>
      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <AmbientBackground
          scrollY={scrollY}
          progress={soundtrackProgress}
          artworkUrls={soundtrackArtUrls}
          syncEnabled={isNewbie && selectedMood === 'newbie'}
        />
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <View style={styles.container}>
            {activeTab !== 'home' && headerNode}
            <Animated.View style={[styles.tabContent, { opacity: tabFade, transform: [{ translateY: tabFade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
              {activeTab === 'home' ? (
                <View
                  style={styles.tabContent}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchEnd}
                >
                  <Animated.ScrollView
                    showsVerticalScrollIndicator={false}
                    overScrollMode="never"
                    bounces={false}
                    scrollEventThrottle={16}
                    onScroll={Animated.event(
                      [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                      {
                        useNativeDriver: true,
                        listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
                          scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
                        },
                      },
                    )}
                    contentContainerStyle={styles.homeScroll}
                  >
                    <View style={{ height: headerHeight }}>{headerNode}</View>
                    <View style={{ height: chipsHeight }} />
                    <Animated.View style={searchAnimStyle}>
                      <SoundtrackCard
                        compact={compact}
                        progress={soundtrackProgress}
                        refreshKey={refreshKey}
                        onSlidesLoaded={setSoundtrackArtUrls}
                      />
                      <TrendingSongs compact={compact} refreshKey={refreshKey} />
                      <PopularAlbums compact={compact} refreshKey={refreshKey} />
                    </Animated.View>
                  </Animated.ScrollView>
                </View>
              ) : (
                <View style={styles.emptyTab}>
                  <Text style={styles.emptyTabTitle}>
                    {activeTab === 'explore'
                      ? 'Explore'
                      : activeTab === 'liked'
                        ? 'Liked'
                        : activeTab === 'library'
                          ? 'Library'
                          : 'Downloads'}
                  </Text>
                </View>
              )}
            </Animated.View>
          </View>
        </SafeAreaView>
      </BlurTargetView>

      {activeTab === 'home' && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.continuousBlurWrap,
              { height: topScrimHeight, opacity: blurOpacity },
            ]}
          >
            <BlurView
              blurTarget={blurTargetRef}
              blurMethod="dimezisBlurView"
              intensity={24}
              blurReductionFactor={1}
              tint="systemChromeMaterialDark"
              style={[styles.continuousBlur, { height: topBarHeight }]}
            />
            <LinearGradient
              pointerEvents="none"
              colors={[
                'rgba(3, 3, 3, 0.97)',
                'rgba(3, 3, 3, 0.94)',
                'rgba(3, 3, 3, 0.84)',
                'rgba(3, 3, 3, 0.62)',
                'rgba(3, 3, 3, 0.36)',
                'rgba(3, 3, 3, 0.16)',
                'rgba(3, 3, 3, 0.04)',
                'rgba(3, 3, 3, 0)',
              ]}
              locations={[
                0,
                topBlurEnd,
                topBlurEnd + (1 - topBlurEnd) * 0.12,
                topBlurEnd + (1 - topBlurEnd) * 0.26,
                topBlurEnd + (1 - topBlurEnd) * 0.42,
                topBlurEnd + (1 - topBlurEnd) * 0.6,
                topBlurEnd + (1 - topBlurEnd) * 0.8,
                1,
              ]}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.floatingChips,
              {
                top: insets.top,
                transform: [{ translateY: pinnedTranslateY }],
              },
            ]}
          >
            <Animated.View style={searchAnimStyle}>
              <MoodChips
                compact={compact}
                isNewbie={isNewbie}
                selected={selectedMood}
                onSelect={setSelectedMood}
              />
            </Animated.View>
          </Animated.View>

          <Animated.View
            pointerEvents="none"
            style={[
              styles.loaderWrap,
              {
                top: 0,
                opacity: loaderOpacity,
                transform: [{ translateY: loaderTranslateY }, { scale: loaderScale }],
              },
            ]}
          >
            <MaterialMorphLoader active={refreshing} pullProgress={pullProgress} />
          </Animated.View>
        </>
      )}

      <Animated.View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          opacity: navProgress,
          transform: [{ translateY: navProgress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
        }}
      >
        <BottomNavbar
          activeTab={activeTab}
          onSelect={setActiveTab}
          blurTarget={blurTargetRef}
        />
      </Animated.View>
      {panel && <AlertPanel name={panel} onClose={() => setPanel(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#030303',
  },
  blurTarget: {
    flex: 1,
    backgroundColor: '#030303',
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  continuousBlurWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  continuousBlur: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  floatingChips: {
    position: 'absolute',
    left: 0,
    right: 0,
    maxWidth: 680,
    alignSelf: 'center',
    paddingBottom: 10,
  },
  header: {
    marginTop: 12,
    marginHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactHeader: {
    marginTop: 8,
    marginHorizontal: 16,
  },
  brand: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 10 },
  logo: { width: 40, height: 40, borderRadius: 11 },
  compactLogo: { width: 34, height: 34, borderRadius: 9 },
  profileButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#292929', overflow: 'hidden' },
  profileImage: { width: '100%', height: '100%' },
  compactProfilePhoto: { width: 36, height: 36, borderRadius: 18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactHeaderActions: { gap: 4 },
  updateButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  compactActionButton: { width: 34, height: 34, borderRadius: 17 },
  historyIcon: { width: 26, height: 26 },
  compactHistoryIcon: { width: 22, height: 22 },
  updateIcon: { width: 28, height: 28 },
  compactUpdateIcon: { width: 24, height: 24 },
  pressed: { opacity: 0.78 },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8, flexShrink: 1 },
  compactWordmark: { fontSize: 21 },
  name: { fontWeight: '800' },
  tabContent: { flex: 1 },
  loaderWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 24,
    elevation: 24,
  },
  homeScroll: { paddingBottom: 120 },
  emptyTab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  emptyTabTitle: { color: '#7A7A80', fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
});
