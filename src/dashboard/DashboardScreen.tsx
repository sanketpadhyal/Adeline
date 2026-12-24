import { BlurTargetView, BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Animated, Easing, type GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomNavbar, { type NavTab } from '../bottom-navbar/BottomNavbar';
import AmbientBackground from './AmbientBackground';
import {
  AlbumCarouselSection,
  ArtistCarouselSection,
  SongCarouselSection,
} from './FeedSections';
import MaterialMorphLoader from './MaterialMorphLoader';
import MoodChips, { type MoodId } from './MoodChips';
import { loadNewbieFeed, type NewbieFeedData } from './newbieData';
import PopularAlbums from './PopularAlbums';
import { SongCarouselSkeleton } from './Skeletons';
import SoundtrackCard from './SoundtrackCard';
import TrendingSongs from './TrendingSongs';
import AlertPanel from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';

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
  const headerHeight = compact ? 44 : 50;
  const chipsHeight = compact ? 46 : 52;
  const topBarHeight = insets.top + chipsHeight;
  const topFeatherHeight = 84;
  const topScrimHeight = topBarHeight + topFeatherHeight;
  const topBlurEnd = topBarHeight / topScrimHeight;
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const isNewbie = true;
  const [selectedMood, setSelectedMood] = useState<MoodId | null>(isNewbie ? 'newbie' : null);
  const [soundtrackArtUrls, setSoundtrackArtUrls] = useState<string[]>([]);
  const [newbieFeed, setNewbieFeed] = useState<NewbieFeedData | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const soundtrackProgress = useRef(new Animated.Value(0)).current;
  const headerProgress = useRef(new Animated.Value(0)).current;
  const searchProgress = useRef(new Animated.Value(0)).current;
  const navProgress = useRef(new Animated.Value(0)).current;
  const tabFade = useRef(new Animated.Value(1)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ComponentRef<typeof Animated.ScrollView> | null>(null);
  const scrollOffsetRef = useRef(0);
  const loaderAnim = useRef(new Animated.Value(0)).current;
  const touchStartYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const canDragLoaderRef = useRef(false);
  const dragProgressRef = useRef(0);
  const refreshingRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTargetRef = useRef<ComponentRef<typeof BlurTargetView> | null>(null);

  useEffect(() => {
    refreshingRef.current = false;
    dragProgressRef.current = 0;
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshingRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const defer = setTimeout(() => {
      timeout = setTimeout(() => controller.abort(), 12000);
      loadNewbieFeed(controller.signal, refreshKey > 0)
        .then(data => {
          if (!controller.signal.aborted) setNewbieFeed(data);
        })
        .catch(() => undefined)
        .finally(() => {
          if (timeout) clearTimeout(timeout);
        });
    }, refreshKey === 0 ? 450 : 0);
    return () => {
      clearTimeout(defer);
      if (timeout) clearTimeout(timeout);
      controller.abort();
    };
  }, [refreshKey]);

  const loaderTranslateY = loaderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-56, insets.top + headerHeight + chipsHeight + 54],
    extrapolate: 'clamp',
  });

  const loaderScale = loaderAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.6, 0.92, 1],
    extrapolate: 'clamp',
  });

  const loaderOpacity = loaderAnim.interpolate({
    inputRange: [0, 0.18, 0.85, 1],
    outputRange: [0, 0.75, 1, 1],
    extrapolate: 'clamp',
  });

  function handleTouchStart(event: GestureResponderEvent) {
    touchStartYRef.current = event.nativeEvent.pageY;
    touchStartXRef.current = event.nativeEvent.pageX;
    dragProgressRef.current = 0;
    canDragLoaderRef.current = scrollOffsetRef.current <= 24 && !refreshingRef.current;
  }

  function handleTouchMove(event: GestureResponderEvent) {
    if (refreshingRef.current) return;
    if (touchStartYRef.current === 0) {
      touchStartYRef.current = event.nativeEvent.pageY;
      touchStartXRef.current = event.nativeEvent.pageX;
      canDragLoaderRef.current = scrollOffsetRef.current <= 24;
      return;
    }
    if (!canDragLoaderRef.current) return;
    if (scrollOffsetRef.current > 24) {
      canDragLoaderRef.current = false;
      dragProgressRef.current = 0;
      loaderAnim.setValue(0);
      return;
    }
    const dy = event.nativeEvent.pageY - touchStartYRef.current;
    const dx = event.nativeEvent.pageX - touchStartXRef.current;
    if (Math.abs(dx) > Math.abs(dy) * 1.8 && Math.abs(dx) > 14) {
      canDragLoaderRef.current = false;
      if (dragProgressRef.current !== 0) {
        dragProgressRef.current = 0;
        loaderAnim.setValue(0);
      }
      return;
    }
    if (dy <= 0) {
      if (dragProgressRef.current !== 0) {
        dragProgressRef.current = 0;
        loaderAnim.setValue(0);
      }
      return;
    }
    const progress = Math.min(1, dy / 115);
    dragProgressRef.current = progress;
    loaderAnim.setValue(progress);
  }

  function triggerRefresh() {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    canDragLoaderRef.current = false;
    touchStartYRef.current = 0;
    dragProgressRef.current = 0;
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
    loaderAnim.stopAnimation();
    Animated.timing(loaderAnim, {
      toValue: 1,
      duration: 200,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      Animated.timing(loaderAnim, {
        toValue: 0,
        duration: 360,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }).start(() => {
        refreshingRef.current = false;
        setRefreshing(false);
      });
    }, 1150);
  }

  function handleHomeDoubleTap() {
    if (scrollOffsetRef.current > 4) {
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    }
    triggerRefresh();
  }

  function handleTouchEnd() {
    const reached = dragProgressRef.current;
    canDragLoaderRef.current = false;
    touchStartYRef.current = 0;
    dragProgressRef.current = 0;
    if (refreshingRef.current) return;

    if (reached >= 0.52) {
      triggerRefresh();
    } else if (reached > 0) {
      Animated.timing(loaderAnim, {
        toValue: 0,
        duration: 220,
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
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          maxFontSizeMultiplier={1.1}
          style={[styles.wordmark, compact && styles.compactWordmark]}
        >
          the <Text style={styles.name}>adeline</Text>
        </Text>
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
                    ref={scrollViewRef}
                    showsVerticalScrollIndicator={false}
                    overScrollMode="never"
                    bounces={false}
                    removeClippedSubviews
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
                    {newbieFeed ? (
                      <>
                        <SongCarouselSection
                          title="Quick picks"
                          songs={newbieFeed.quickPicks}
                          compact={compact}
                        />
                        <ArtistCarouselSection
                          title="Featured artists"
                          artists={newbieFeed.topArtists}
                          compact={compact}
                        />
                        <SongCarouselSection
                          title="Global top hits"
                          songs={newbieFeed.globalHits}
                          compact={compact}
                        />
                        <AlbumCarouselSection
                          title="Late night"
                          boldSuffix="chill"
                          albums={newbieFeed.lateNight}
                          compact={compact}
                        />
                        <SongCarouselSection
                          title="Energy & party"
                          songs={newbieFeed.energyBoost}
                          compact={compact}
                        />
                        <AlbumCarouselSection
                          title="Fresh"
                          boldSuffix="releases"
                          albums={newbieFeed.freshAlbums}
                          compact={compact}
                        />
                        <SongCarouselSection
                          title="All-time favorites"
                          songs={newbieFeed.classics}
                          compact={compact}
                        />
                      </>
                    ) : (
                      <SongCarouselSkeleton compact={compact} />
                    )}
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
              intensity={28}
              blurReductionFactor={4}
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
            <MaterialMorphLoader active={refreshing} dragProgress={loaderAnim} />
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
          onHomeDoubleTap={handleHomeDoubleTap}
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
    marginHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactHeader: {
    marginTop: 8,
    marginHorizontal: 14,
  },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 36, height: 36, borderRadius: 10 },
  compactLogo: { width: 32, height: 32, borderRadius: 9 },
  profileButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#292929', overflow: 'hidden' },
  profileImage: { width: '100%', height: '100%' },
  compactProfilePhoto: { width: 34, height: 34, borderRadius: 17 },
  headerActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 4 },
  compactHeaderActions: { gap: 2 },
  updateButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  compactActionButton: { width: 32, height: 32, borderRadius: 16 },
  historyIcon: { width: 24, height: 24 },
  compactHistoryIcon: { width: 21, height: 21 },
  updateIcon: { width: 26, height: 26 },
  compactUpdateIcon: { width: 22, height: 22 },
  pressed: { opacity: 0.78 },
  wordmark: { color: '#F2F2F2', fontSize: 23, fontWeight: '300', letterSpacing: -0.7, flex: 1 },
  compactWordmark: { fontSize: 20 },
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
