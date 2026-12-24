import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Searchbar } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import BottomNavbar, { type NavTab } from '../bottom-navbar/BottomNavbar';
import AmbientBackground from './AmbientBackground';
import MoodChips, { type MoodId } from './MoodChips';
import PopularAlbums from './PopularAlbums';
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
  const compact = height < 720 || width < 360;
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const isNewbie = true;
  const [selectedMood, setSelectedMood] = useState<MoodId | null>(isNewbie ? 'newbie' : null);
  const headerProgress = useRef(new Animated.Value(0)).current;
  const searchProgress = useRef(new Animated.Value(0)).current;
  const navProgress = useRef(new Animated.Value(0)).current;
  const tabFade = useRef(new Animated.Value(1)).current;
  const scrollY = useRef(new Animated.Value(0)).current;

  const headerScrimOpacity = scrollY.interpolate({
    inputRange: [0, 90],
    outputRange: [0, 0.9],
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

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <AmbientBackground scrollY={scrollY} />
      <Animated.View
        pointerEvents="none"
        style={[styles.headerScrim, { opacity: headerScrimOpacity }]}
      />
      <View style={styles.container}>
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
      <Animated.View style={[styles.tabContent, { opacity: tabFade, transform: [{ translateY: tabFade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
        {activeTab === 'home' ? (
          <Animated.ScrollView
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { y: scrollY } } }],
              { useNativeDriver: true },
            )}
            contentContainerStyle={styles.homeScroll}
          >
            <Animated.View style={[styles.searchRow, compact && styles.compactSearchRow, searchAnimStyle]}>
              <Searchbar
                accessibilityLabel="Search songs and artists"
                placeholder="Search songs, artists, albums"
                value={query}
                onChangeText={setQuery}
                style={[styles.search, compact && styles.compactSearch]}
                inputStyle={styles.searchInput}
                iconColor="#A8A8A8"
                placeholderTextColor="#878787"
                elevation={0}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Surprise me"
                android_ripple={{ color: 'rgba(184, 242, 46, 0.18)', borderless: false, foreground: true }}
                style={({ pressed }) => [
                  styles.diceButton,
                  compact && styles.compactDiceButton,
                  pressed && styles.diceHovered,
                  pressed && styles.pressed,
                ]}
              >
                <Image
                  source={require('../../assets/dice-icon.png')}
                  contentFit="contain"
                  style={compact ? styles.compactDiceIcon : styles.diceIcon}
                />
              </Pressable>
            </Animated.View>
            <Animated.View style={searchAnimStyle}>
              <MoodChips
                compact={compact}
                isNewbie={isNewbie}
                selected={selectedMood}
                onSelect={setSelectedMood}
              />
              <SoundtrackCard compact={compact} />
              <TrendingSongs compact={compact} />
              <PopularAlbums compact={compact} />
            </Animated.View>
          </Animated.ScrollView>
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
        <BottomNavbar activeTab={activeTab} onSelect={setActiveTab} />
      </Animated.View>
      {panel && <AlertPanel name={panel} onClose={() => setPanel(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#030303',
  },
  headerScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
    backgroundColor: '#030303',
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    overflow: 'hidden',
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
  profileHovered: { opacity: 0.9 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactHeaderActions: { gap: 4 },
  updateButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  actionHovered: { backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  compactActionButton: { width: 34, height: 34, borderRadius: 17 },
  historyIcon: { width: 26, height: 26 },
  compactHistoryIcon: { width: 22, height: 22 },
  updateIcon: { width: 28, height: 28 },
  compactUpdateIcon: { width: 24, height: 24 },
  pressed: { opacity: 0.78 },
  wordmark: { color: '#F2F2F2', fontSize: 25, fontWeight: '300', letterSpacing: -0.8, flexShrink: 1 },
  compactWordmark: { fontSize: 21 },
  name: { fontWeight: '800' },
  searchRow: { marginTop: 20, marginHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabContent: { flex: 1 },
  homeScroll: { paddingBottom: 120 },
  emptyTab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  emptyTabTitle: { color: '#7A7A80', fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  compactSearchRow: { marginTop: 14, marginHorizontal: 16, gap: 8 },
  search: {
    flex: 1,
    height: 52,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
  },
  compactSearch: { height: 46, minHeight: 46, borderRadius: 14 },
  searchInput: { color: '#F3F3F3', fontSize: 15, minHeight: 0, paddingVertical: 0, includeFontPadding: false },
  diceButton: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  diceHovered: { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  compactDiceButton: { width: 46, height: 46, borderRadius: 14 },
  diceIcon: { width: 28, height: 28 },
  compactDiceIcon: { width: 24, height: 24 },
});
