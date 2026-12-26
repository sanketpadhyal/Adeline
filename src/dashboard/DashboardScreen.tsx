import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurTargetView, BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, LayoutAnimation, Linking, Platform, Pressable, RefreshControl, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomNavbar, { type NavTab } from '../bottom-navbar/BottomNavbar';
import AmbientBackground from './AmbientBackground';
import {
  AlbumCarouselSection,
  ArtistCarouselSection,
  SongCarouselSection,
} from './FeedSections';
import MoodChips, { type MoodId } from './MoodChips';
import { loadMoodFeed, loadNewbieFeed, type FeedAlbum, type FeedSong, type MoodFeedData, type NewbieFeedData } from './newbieData';
import PopularAlbums from './PopularAlbums';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import SoundtrackCard from './SoundtrackCard';
import TrendingSongs from './TrendingSongs';
import AlertPanel from '../panel/AlertPanel';
import type { PanelName } from '../panel/config';
import { CacheRemovalModal, MoreOptionsModal } from '../player/PlayerModals';
import PlayerSheet, { type PlayerControls, type TrackItem } from '../player/PlayerSheet';
import AlbumDetailScreen from './AlbumDetailScreen';
import SearchScreen from './SearchScreen';
import { loadPlaybackState } from '../player/playbackPersistence';
import { useAppBackHandler } from '../navigation/backHandler';
import { needsNotificationPermission } from '../setup-pages/notifications';
import { needsBackgroundPlayPermission } from '../setup-pages/backgroundPlay';
import {
  deleteSingleCachedSong,
  deleteSongDownload,
  clearAudioCache,
  formatBytes,
  recordAlbumPlay,
  startSongDownload,
  toggleLikedSong,
  useHasActiveDownloads,
  useUserData,
} from '../config';
import CloudSyncPanel from './CloudSyncPanel';
import ProfilePanel from './ProfilePanel';
import UpdatePanel from '../panel/UpdatePanel';
import { checkForAppUpdate, useAppUpdate } from '../update/appUpdater';
import { CachedTab, DownloadsTab, LikedTab, RecentTab } from './LibraryTabs';
import { subscribeToYouTubeRateLimit } from '../youtube/notifications';

type CatalogMoodId = Exclude<MoodId, 'newbie'>;
type CacheConfirmation = { kind: 'song'; song: TrackItem } | { kind: 'all'; song: TrackItem; cachedCount: number; cachedBytes: number };
type MoodSectionId = 'songs' | 'albums' | 'artists' | 'moreSongs' | 'moreAlbums' | 'singles' | 'deepCuts' | 'artistMix' | 'albumMix';

function HeaderUpdateButton({
  compact,
  onPress,
  onAutoOpen,
}: {
  compact: boolean;
  onPress: () => void;
  onAutoOpen: () => void;
}) {
  const update = useAppUpdate();
  const autoOpenedRef = useRef(false);
  const hasUpdate = update.status === 'available' || update.status === 'readyToInstall' || update.status === 'permissionRequired';

  useEffect(() => {
    if (hasUpdate && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      onAutoOpen();
    }
  }, [hasUpdate, onAutoOpen]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hasUpdate ? 'Update available' : 'Check for app updates'}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255, 255, 255, 0.16)', borderless: false, foreground: true }}
      style={({ pressed }) => [
        styles.updateButton,
        compact && styles.compactActionButton,
        pressed && styles.pressed,
      ]}
    >
      <Image
        source={require('../../assets/update-icon.png')}
        contentFit="contain"
        tintColor={hasUpdate ? '#B8F22E' : '#F2F2F2'}
        style={compact ? styles.compactUpdateIcon : styles.updateIcon}
      />
      {hasUpdate && <View style={styles.updateDot} />}
    </Pressable>
  );
}
const MOOD_SECTION_ORDER: MoodSectionId[] = ['songs', 'albums', 'artists', 'moreSongs', 'moreAlbums', 'singles', 'deepCuts', 'artistMix', 'albumMix'];

function shuffleItems<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const result = [...items];
  let value = seed || 1;
  for (let i = result.length - 1; i > 0; i -= 1) {
    value = (value * 1664525 + 1013904223) >>> 0;
    const j = value % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function isCatalogMood(mood: MoodId | null): mood is CatalogMoodId {
  return mood !== null && mood !== 'newbie';
}

function moodLabel(mood: CatalogMoodId) {
  return mood === 'feel_good' ? 'Feel good' : mood.charAt(0).toUpperCase() + mood.slice(1);
}

export default function DashboardScreen({
  profilePhoto,
  signedIn = false,
  ready = true,
  onRequirePermissions,
  onLogout,
}: {
  profilePhoto: string | null;
  signedIn?: boolean;
  ready?: boolean;
  onRequirePermissions?: (step: 'notifications' | 'backgroundPlay') => void;
  onLogout?: () => void;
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
  const userData = useUserData();
  const hasActiveDownloads = useHasActiveDownloads();
  const [cloudPanelOpen, setCloudPanelOpen] = useState(false);
  const [logoutSyncing, setLogoutSyncing] = useState(false);
  const [profilePanelOpen, setProfilePanelOpen] = useState(false);
  const [updatePanelOpen, setUpdatePanelOpen] = useState(false);
  const [networkNoticeVisible, setNetworkNoticeVisible] = useState(false);
  const networkNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [visitedTabs, setVisitedTabs] = useState<Partial<Record<NavTab, true>>>({ home: true });
  const tabHistoryRef = useRef<NavTab[]>(['home']);
  const isNewbie = true;
  const [selectedMood, setSelectedMood] = useState<MoodId | null>(isNewbie ? 'newbie' : null);

  useEffect(() => {
    void checkForAppUpdate({ silent: true });
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToYouTubeRateLimit(() => {
      setNetworkNoticeVisible(true);
      if (networkNoticeTimerRef.current) clearTimeout(networkNoticeTimerRef.current);
      networkNoticeTimerRef.current = setTimeout(() => setNetworkNoticeVisible(false), 5000);
    });
    return () => {
      unsubscribe();
      if (networkNoticeTimerRef.current) clearTimeout(networkNoticeTimerRef.current);
    };
  }, []);

  const continueSongs = useMemo(
    () =>
      userData.playedSongsHistory.slice(0, 12).map(s => ({
        id: s.id,
        videoId: s.videoId,
        name: s.title,
        artistName: s.artistName,
        artworkUrl: s.artworkUrl,
        externalUrl: '',
      })),
    [userData.playedSongsHistory],
  );

  const continueAlbums = useMemo<FeedAlbum[]>(
    () =>
      userData.playedAlbumsHistory.slice(0, 12).map(a => ({
        id: a.id,
        title: a.title,
        artistName: a.artistName,
        artworkUrl: a.artworkUrl,
        kindLabel: a.kindLabel === 'Single' ? 'Single' : 'Album',
        externalUrl: a.externalUrl ?? '',
      })),
    [userData.playedAlbumsHistory],
  );

  const mostPlayedSongs = useMemo(
    () =>
      [...userData.playedSongsHistory]
        .sort((a, b) => b.playCount - a.playCount)
        .slice(0, 12)
        .map(s => ({
          id: s.id,
          videoId: s.videoId,
          name: s.title,
          artistName: s.artistName,
          artworkUrl: s.artworkUrl,
          externalUrl: '',
        })),
    [userData.playedSongsHistory],
  );

  const likedHomeSongs = useMemo(
    () =>
      userData.likedSongs
        .filter(s => s.liked)
        .slice(0, 12)
        .map(s => ({
          id: s.id,
          videoId: s.videoId,
          name: s.title,
          artistName: s.artistName,
          artworkUrl: s.artworkUrl,
          externalUrl: '',
        })),
    [userData.likedSongs],
  );
  const [soundtrackArtUrls, setSoundtrackArtUrls] = useState<string[]>([]);
  const [searchArtworkUrl, setSearchArtworkUrl] = useState<string | null>(null);
  const [newbieFeed, setNewbieFeed] = useState<NewbieFeedData | null>(null);
  const [moodFeeds, setMoodFeeds] = useState<Partial<Record<CatalogMoodId, MoodFeedData>>>({});
  const [moodSectionOrder, setMoodSectionOrder] = useState(MOOD_SECTION_ORDER);
  const [moodShuffleVersion, setMoodShuffleVersion] = useState(0);
  const [loadingMood, setLoadingMood] = useState<CatalogMoodId | null>(null);
  const [showMoodSkeleton, setShowMoodSkeleton] = useState(false);
  const [moodRevealReady, setMoodRevealReady] = useState(false);
  const [activeAlbum, setActiveAlbum] = useState<FeedAlbum | null>(null);
  const [optionsSong, setOptionsSong] = useState<TrackItem | null>(null);
  const [optionsSongIsCached, setOptionsSongIsCached] = useState(false);
  const [optionsSongFromLiked, setOptionsSongFromLiked] = useState(false);
  const [pendingCacheConfirmation, setPendingCacheConfirmation] = useState<CacheConfirmation | null>(null);
  const pendingCacheConfirmationRef = useRef<CacheConfirmation | null>(null);
  const handleSelectOptions = useCallback((song: FeedSong) => {
    setOptionsSongIsCached(false);
    setOptionsSongFromLiked(false);
    setOptionsSong({
      id: song.id,
      videoId: song.videoId,
      title: song.name,
      artistName: song.artistName,
      artworkUrl: song.artworkUrl,
    });
  }, []);
  const handleSelectCachedOptions = useCallback((song: TrackItem) => {
    setOptionsSongIsCached(true);
    setOptionsSongFromLiked(false);
    setOptionsSong(song);
  }, []);
  const handleSelectLikedOptions = useCallback((song: TrackItem) => {
    setOptionsSongIsCached(false);
    setOptionsSongFromLiked(true);
    setOptionsSong(song);
  }, []);
  const hiddenGems = useMemo(() => newbieFeed?.globalHits.slice().reverse().slice(0, 12) ?? [], [newbieFeed]);
  const discoverAlbums = useMemo(
    () => [...(newbieFeed?.freshAlbums ?? []), ...(newbieFeed?.lateNight ?? [])].reverse().slice(0, 12),
    [newbieFeed],
  );
  const [isTrackPlaying, setIsTrackPlaying] = useState(false);
  const [isTrackBusy, setIsTrackBusy] = useState(false);
  const tabChipsAnim = useRef(new Animated.Value(1)).current;
  const keyboardLift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, e => {
      Animated.timing(keyboardLift, {
        toValue: -e.endCoordinates.height,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      Animated.timing(keyboardLift, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [keyboardLift]);

  useEffect(() => {
    if (activeTab !== 'home') return;
    tabChipsAnim.setValue(0);
    Animated.timing(tabChipsAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.bezier(0.05, 0.7, 0.1, 1),
      useNativeDriver: true,
    }).start();
  }, [activeTab, tabChipsAnim]);
  const [autoplayAlbumId, setAutoplayAlbumId] = useState<string | null>(null);
  const playerControls = useRef<PlayerControls>(null);
  const playbackRequest = useRef(0);
  const [playback, setPlayback] = useState<{
    track: TrackItem;
    queue: TrackItem[];
    library?: 'liked' | 'cached' | 'downloads';
    album?: FeedAlbum;
    restorePosition?: number;
  } | null>(null);
  const activeTrack = playback?.track;

  useEffect(() => {
    let active = true;
    void loadPlaybackState().then(saved => {
      if (active && saved && playbackRequest.current === 0) {
        setPlayback({ track: saved.track, queue: [saved.track], restorePosition: saved.positionSec });
      }
    });
    return () => { active = false; };
  }, []);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const soundtrackProgress = useRef(new Animated.Value(0)).current;
  const moodProgress = useRef(new Animated.Value(1)).current;
  const headerProgress = useRef(new Animated.Value(0)).current;
  const searchProgress = useRef(new Animated.Value(0)).current;
  const navProgress = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const tabScrollY = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef<ComponentRef<typeof Animated.ScrollView> | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moodRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moodTransitionRef = useRef(0);
  const blurTargetRef = useRef<ComponentRef<typeof BlurTargetView> | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (moodRevealTimerRef.current) clearTimeout(moodRevealTimerRef.current);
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

  useEffect(() => {
    if (!isCatalogMood(selectedMood) || moodFeeds[selectedMood]) return;
    const mood = selectedMood;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    loadMoodFeed(mood, controller.signal)
      .then(feed => {
        if (!controller.signal.aborted && (feed.songs.length > 0 || feed.albums.length > 0 || feed.artists.length > 0)) {
          setMoodFeeds(current => ({ ...current, [mood]: feed }));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timeout);
        setLoadingMood(current => current === mood ? null : current);
      });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [moodFeeds, selectedMood]);

  const triggerRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey(prev => prev + 1);
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      setRefreshing(false);
    }, 1050);
  }, []);

  const handleHomeDoubleTap = useCallback(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    triggerRefresh();
  }, [triggerRefresh]);

  const ensurePlaybackPermissions = useCallback(async () => {
    const [needsNotif, needsBg] = await Promise.all([
      needsNotificationPermission(),
      needsBackgroundPlayPermission(),
    ]);
    if (needsNotif) {
      onRequirePermissions?.('notifications');
      return false;
    }
    if (needsBg) {
      onRequirePermissions?.('backgroundPlay');
      return false;
    }
    return true;
  }, [onRequirePermissions]);

  const startPlayback = useCallback(async (
    track: TrackItem,
    queue: TrackItem[] = [track],
    library?: 'liked' | 'cached' | 'downloads',
    album?: FeedAlbum,
  ) => {
    const request = ++playbackRequest.current;
    if (!await ensurePlaybackPermissions() || request !== playbackRequest.current) return;
    setPlayback({ track, queue, library, album });
    if (album) recordAlbumPlay(album);
  }, [ensurePlaybackPermissions]);

  const changeTrack = useCallback((track: TrackItem) => {
    playbackRequest.current += 1;
    setPlayback(current => current && {
      ...current,
      track,
      restorePosition: undefined,
      album: current.queue.some(item => item.id === track.id) ? current.album : undefined,
    });
  }, []);

  const handleSelectSong = useCallback(
    (song: { id: string; videoId?: string; name: string; artistName: string; artworkUrl: string }, queue?: TrackItem[]) => {
      void startPlayback({
        id: song.id,
        videoId: song.videoId,
        title: song.name,
        artistName: song.artistName,
        artworkUrl: song.artworkUrl,
      }, queue);
    },
    [startPlayback],
  );
  const startLikedQueue = useCallback((songId?: string) => {
    const likedTracks = userData.likedSongs
      .filter(song => song.liked)
      .map(song => ({
        id: song.id,
        videoId: song.videoId,
        title: song.title,
        artistName: song.artistName,
        artworkUrl: song.artworkUrl,
      }));
    if (likedTracks.length === 0) return;
    const startIndex = songId ? Math.max(0, likedTracks.findIndex(song => song.id === songId)) : 0;
    const orderedQueue = [...likedTracks.slice(startIndex), ...likedTracks.slice(0, startIndex)];
    void startPlayback(orderedQueue[0], orderedQueue, 'liked');
  }, [startPlayback, userData.likedSongs]);
  const handleSelectLikedSong = useCallback((song: { id: string }) => {
    startLikedQueue(song.id);
  }, [startLikedQueue]);
  const handlePlayAllLiked = useCallback(() => {
    if (playback?.library === 'liked' && playerControls.current) playerControls.current.togglePlay();
    else startLikedQueue();
  }, [playback?.library, startLikedQueue]);
  const startCachedQueue = useCallback((songId?: string) => {
    const cachedTracks = userData.cachedSongs.map(song => ({
      id: song.id,
      videoId: song.videoId,
      title: song.title,
      artistName: song.artistName,
      artworkUrl: song.artworkUrl,
    }));
    if (cachedTracks.length === 0) return;
    const startIndex = songId ? Math.max(0, cachedTracks.findIndex(song => song.id === songId)) : 0;
    const orderedQueue = [...cachedTracks.slice(startIndex), ...cachedTracks.slice(0, startIndex)];
    void startPlayback(orderedQueue[0], orderedQueue, 'cached');
  }, [startPlayback, userData.cachedSongs]);
  const handleSelectCachedSong = useCallback((song: { id: string }) => {
    startCachedQueue(song.id);
  }, [startCachedQueue]);
  const handlePlayAllCached = useCallback(() => {
    if (playback?.library === 'cached' && playerControls.current) playerControls.current.togglePlay();
    else startCachedQueue();
  }, [playback?.library, startCachedQueue]);
  const startDownloadsQueue = useCallback((songId?: string) => {
    const downloadTracks = userData.downloads.map(song => ({
      id: song.id,
      videoId: song.videoId,
      title: song.title,
      artistName: song.artistName,
      artworkUrl: song.artworkUrl,
    }));
    if (downloadTracks.length === 0) return;
    const startIndex = songId ? Math.max(0, downloadTracks.findIndex(song => song.id === songId)) : 0;
    const orderedQueue = [...downloadTracks.slice(startIndex), ...downloadTracks.slice(0, startIndex)];
    void startPlayback(orderedQueue[0], orderedQueue, 'downloads');
  }, [startPlayback, userData.downloads]);
  const handleSelectDownloadedSong = useCallback((song: { id: string }) => {
    startDownloadsQueue(song.id);
  }, [startDownloadsQueue]);
  const handlePlayAllDownloads = useCallback(() => {
    if (playback?.library === 'downloads' && playerControls.current) playerControls.current.togglePlay();
    else startDownloadsQueue();
  }, [playback?.library, startDownloadsQueue]);

  const handleMoodSelect = useCallback((mood: MoodId | null) => {
    if (mood === selectedMood) return;
    const transition = ++moodTransitionRef.current;
    if (moodRevealTimerRef.current) clearTimeout(moodRevealTimerRef.current);
    setMoodSectionOrder(shuffleItems(MOOD_SECTION_ORDER));
    setMoodShuffleVersion(version => version + 1);
    setLoadingMood(isCatalogMood(mood) && !moodFeeds[mood] ? mood : null);
    setShowMoodSkeleton(true);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    scrollY.setValue(0);
    setMoodRevealReady(false);
    moodProgress.stopAnimation();
    moodProgress.setValue(0);
    setSelectedMood(mood);
    moodRevealTimerRef.current = setTimeout(() => {
      moodRevealTimerRef.current = null;
      if (moodTransitionRef.current === transition) setMoodRevealReady(true);
    }, 180);
    Animated.timing(moodProgress, {
      toValue: 1,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [moodFeeds, moodProgress, scrollY, selectedMood]);

  const moodFeed = useMemo(
    () => isCatalogMood(selectedMood) ? moodFeeds[selectedMood] ?? null : null,
    [moodFeeds, selectedMood],
  );
  const activeMoodName = isCatalogMood(selectedMood) ? moodLabel(selectedMood) : null;

  const visibleMoodFeed = useMemo(() => {
    if (!isCatalogMood(selectedMood) || !moodFeed) return null;
    if (moodFeed.songs.length === 0 && moodFeed.albums.length === 0 && moodFeed.artists.length === 0) return null;
    const moodSeed = selectedMood.split('').reduce((sum, char) => sum + char.charCodeAt(0), moodShuffleVersion + 1);
    return {
      songs: shuffleWithSeed(moodFeed.songs, moodSeed),
      albums: shuffleWithSeed(moodFeed.albums, moodSeed + 17),
      artists: shuffleWithSeed(moodFeed.artists, moodSeed + 37),
    };
  }, [moodFeed, moodShuffleVersion, selectedMood]);

  const handleSoundtrackPlay = useCallback((album: FeedAlbum) => {
    setActiveAlbum(album);
  }, []);

  const openCatalogItem = useCallback((url?: string) => {
    if (url) void Linking.openURL(url).catch(() => undefined);
  }, []);

  const handleSelectArtist = useCallback(
    (artist: { id: string; name: string; artworkUrl: string; externalUrl?: string }) => {
      setActiveAlbum({
        id: artist.id,
        title: artist.name,
        artistName: artist.name,
        artworkUrl: artist.artworkUrl,
        kindLabel: 'Album',
        externalUrl: artist.externalUrl ?? '',
      });
    },
    [],
  );

  useEffect(() => {
    const feedReady = selectedMood === 'newbie' ? newbieFeed !== null : visibleMoodFeed !== null || moodFeed !== null;
    if (!showMoodSkeleton || !moodRevealReady || !feedReady) return;
    const transition = moodTransitionRef.current;
    moodProgress.stopAnimation();
    Animated.timing(moodProgress, {
      toValue: 0,
      duration: 80,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished || moodTransitionRef.current !== transition) return;
      setShowMoodSkeleton(false);
      moodProgress.setValue(0);
      Animated.timing(moodProgress, {
        toValue: 1,
        duration: 170,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [moodFeed, moodProgress, moodRevealReady, newbieFeed, selectedMood, showMoodSkeleton, visibleMoodFeed]);

  const moodContentStyle = {
    opacity: moodProgress,
    transform: [
      {
        translateY: moodProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [5, 0],
        }),
      },
    ],
  };

  const handleTabSelect = useCallback((nextTab: NavTab) => {
    if (activeTab === nextTab) return;
    setVisitedTabs(previous => previous[nextTab] ? previous : { ...previous, [nextTab]: true });
    setActiveAlbum(null);
    setAutoplayAlbumId(null);
    tabScrollY.setValue(0);
    const history = tabHistoryRef.current;
    if (nextTab === 'home') {
      tabHistoryRef.current = ['home'];
    } else {
      tabHistoryRef.current = [...history.filter(t => t !== nextTab), nextTab];
    }
    setActiveTab(nextTab);
  }, [activeTab, tabScrollY]);

  useAppBackHandler(activeTab !== 'home', () => {
    const history = tabHistoryRef.current;
    if (history.length > 1) {
      history.pop();
      setActiveTab(history[history.length - 1] ?? 'home');
    } else {
      setActiveTab('home');
    }
  });

  useAppBackHandler(Boolean(activeAlbum), () => setActiveAlbum(null));
  useAppBackHandler(Boolean(panel), () => setPanel(null));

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
        {activeTab !== 'recent' && (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            maxFontSizeMultiplier={1.1}
            style={[styles.wordmark, compact && styles.compactWordmark]}
          >
            the <Text style={styles.name}>adeline</Text>
          </Text>
        )}
      </View>
      <View style={[styles.headerActions, compact && styles.compactHeaderActions]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cloud sync status"
          onPress={() => setCloudPanelOpen(true)}
          android_ripple={{ color: 'rgba(255, 255, 255, 0.16)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.updateButton,
            compact && styles.compactActionButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={!signedIn ? 'cloud-offline-outline' : userData.syncStatus === 'syncing' ? 'cloud-upload-outline' : 'cloud-outline'}
            size={compact ? 21 : 23}
            color={!signedIn ? 'rgba(242, 242, 242, 0.72)' : userData.syncPending ? '#F59E0B' : '#B8F22E'}
          />
          {signedIn && userData.syncPending && <View style={styles.cloudPendingDot} />}
        </Pressable>
        <HeaderUpdateButton
          compact={compact}
          onPress={() => setUpdatePanelOpen(true)}
          onAutoOpen={() => setUpdatePanelOpen(true)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={profilePhoto ? 'Account' : 'Guest account'}
          onPress={() => setProfilePanelOpen(true)}
          android_ripple={{ color: 'rgba(184, 242, 46, 0.22)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.profileButton,
            !profilePhoto && styles.guestProfileButton,
            compact && styles.compactProfilePhoto,
            pressed && styles.pressed,
          ]}
        >
          {profilePhoto ? (
            <Image source={{ uri: profilePhoto }} contentFit="cover" style={styles.profileImage} />
          ) : (
            <View style={[styles.guestAvatar, compact && styles.guestAvatarCompact]}>
              <View style={[styles.guestHead, compact && styles.guestHeadCompact]} />
              <View style={[styles.guestBody, compact && styles.guestBodyCompact]} />
            </View>
          )}
        </Pressable>
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.screen}>
      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <AmbientBackground
          scrollY={activeTab === 'recent' ? tabScrollY : scrollY}
          progress={soundtrackProgress}
          artworkUrls={activeTab === 'search' && searchArtworkUrl ? [searchArtworkUrl] : soundtrackArtUrls}
          syncEnabled={(activeTab === 'search' && Boolean(searchArtworkUrl)) || (isNewbie && activeTab === 'home' && selectedMood === 'newbie')}
          moodKey={activeTab === 'home' ? selectedMood : activeTab === 'recent' ? 'recent' : null}
        />
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <View style={styles.container}>
            {activeTab !== 'home' && activeTab !== 'search' && (
              <View style={styles.pinnedTabHeader}>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.pinnedTabScrim,
                    {
                      opacity: tabScrollY.interpolate({
                        inputRange: [0, 36],
                        outputRange: [0, 1],
                        extrapolate: 'clamp',
                      }),
                    },
                  ]}
                >
                  <LinearGradient
                    colors={['rgba(3, 3, 3, 0.96)', 'rgba(3, 3, 3, 0.88)', 'rgba(3, 3, 3, 0)']}
                    locations={[0, 0.72, 1]}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
                {headerNode}
              </View>
            )}
            <View style={styles.tabContent}>
              <View style={[styles.tabContent, activeTab !== 'home' && styles.hiddenTab]}>
                <Animated.ScrollView
                  ref={scrollViewRef}
                  showsVerticalScrollIndicator={false}
                  overScrollMode="never"
                  bounces={false}
                  removeClippedSubviews
                  scrollEventThrottle={16}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={triggerRefresh}
                      progressBackgroundColor="#212121"
                      colors={['#FFFFFF']}
                      tintColor="#FFFFFF"
                      progressViewOffset={insets.top + headerHeight + chipsHeight}
                    />
                  }
                  onScroll={Animated.event(
                    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                    { useNativeDriver: true },
                  )}
                  contentContainerStyle={[
                    styles.homeScroll,
                    activeTrack && styles.homeScrollWithPlayer,
                  ]}
                >
                  <View style={{ height: headerHeight }}>{headerNode}</View>
                  <View style={{ height: chipsHeight }} />
                  <Animated.View style={searchAnimStyle}>
                    <Animated.View style={moodContentStyle}>
                      {showMoodSkeleton ? (
                        <View style={styles.moodLoadingWrap}>
                          <M3LoadingIndicator size={46} color="#FFFFFF" />
                        </View>
                      ) : newbieFeed ? (
                        selectedMood === 'newbie' ? (
                          <>
                            <SoundtrackCard
                              compact={compact}
                              progress={soundtrackProgress}
                              refreshKey={refreshKey}
                              onSlidesLoaded={setSoundtrackArtUrls}
                              onPress={handleSoundtrackPlay}
                            />
                            {continueSongs.length > 0 && (
                              <SongCarouselSection
                                title="Continue listening"
                                songs={continueSongs}
                                compact={compact}
                                onSelectSong={handleSelectSong}
                                onSelectOptions={handleSelectOptions}
                              />
                            )}
                            {continueAlbums.length > 0 && (
                              <AlbumCarouselSection
                                title="Last played"
                                boldSuffix="albums"
                                albums={continueAlbums}
                                compact={compact}
                                onSelectAlbum={setActiveAlbum}
                              />
                            )}
                            <TrendingSongs
                              compact={compact}
                              refreshKey={refreshKey}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                        <PopularAlbums
                          compact={compact}
                          refreshKey={refreshKey}
                          onSelectAlbum={setActiveAlbum}
                        />
                            <SongCarouselSection
                              title="Quick picks"
                              songs={newbieFeed.quickPicks}
                              compact={compact}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                            <ArtistCarouselSection
                              title="Featured artists"
                              artists={newbieFeed.topArtists}
                              compact={compact}
                              onSelectArtist={handleSelectArtist}
                            />
                            <SongCarouselSection
                              title="Global top hits"
                              songs={newbieFeed.globalHits}
                              compact={compact}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                            <AlbumCarouselSection
                              title="Late night"
                              boldSuffix="chill"
                              albums={newbieFeed.lateNight}
                              compact={compact}
                          onSelectAlbum={setActiveAlbum}
                            />
                            <SongCarouselSection
                              title="Energy & party"
                              songs={newbieFeed.energyBoost}
                              compact={compact}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                            <AlbumCarouselSection
                              title="Fresh"
                              boldSuffix="releases"
                              albums={newbieFeed.freshAlbums}
                              compact={compact}
                          onSelectAlbum={setActiveAlbum}
                            />
                            <SongCarouselSection
                              title="All-time favorites"
                              songs={newbieFeed.classics}
                              compact={compact}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                            {mostPlayedSongs.length > 0 && (
                              <SongCarouselSection
                                title="Your most played"
                                songs={mostPlayedSongs}
                                compact={compact}
                                onSelectSong={handleSelectSong}
                                onSelectOptions={handleSelectOptions}
                              />
                            )}
                            {likedHomeSongs.length > 0 && (
                              <SongCarouselSection
                                title="From your likes"
                                songs={likedHomeSongs}
                                compact={compact}
                                onSelectSong={handleSelectSong}
                                onSelectOptions={handleSelectOptions}
                              />
                            )}
                            <SongCarouselSection
                              title="Hidden gems"
                              songs={hiddenGems}
                              compact={compact}
                              onSelectSong={handleSelectSong}
                              onSelectOptions={handleSelectOptions}
                            />
                            <AlbumCarouselSection
                              title="More to"
                              boldSuffix="discover"
                              albums={discoverAlbums}
                              compact={compact}
                              onSelectAlbum={setActiveAlbum}
                            />
                          </>
                        ) : visibleMoodFeed ? (
                          moodSectionOrder.map(section => {
                            switch (section) {
                              case 'songs':
                                return (
                                  <SongCarouselSection
                                    key={`${selectedMood}-songs`}
                                    title={`${activeMoodName} picks for you`}
                                    songs={visibleMoodFeed.songs.slice(0, 16)}
                                    compact={compact}
                                    onSelectSong={handleSelectSong}
                                    onSelectOptions={handleSelectOptions}
                                  />
                                );
                              case 'albums':
                                return (
                                  <AlbumCarouselSection
                                    key={`${selectedMood}-albums`}
                                    title="Albums picked for you"
                                    albums={visibleMoodFeed.albums.slice(0, 16)}
                                    compact={compact}
                                    onSelectAlbum={setActiveAlbum}
                                  />
                                );
                              case 'artists':
                                return (
                                  <ArtistCarouselSection
                                    key={`${selectedMood}-artists`}
                                    title="Artists for you"
                                    artists={visibleMoodFeed.artists}
                                    compact={compact}
                                    onSelectArtist={handleSelectArtist}
                                  />
                                );
                              case 'moreSongs':
                                return (
                                  <SongCarouselSection
                                    key={`${selectedMood}-more-songs`}
                                    title={`More ${activeMoodName?.toLowerCase()} music`}
                                    songs={visibleMoodFeed.songs.slice(16)}
                                    compact={compact}
                                    onSelectSong={handleSelectSong}
                                    onSelectOptions={handleSelectOptions}
                                  />
                                );
                              case 'moreAlbums':
                                return (
                                  <AlbumCarouselSection
                                    key={`${selectedMood}-more-albums`}
                                    title={`More ${activeMoodName?.toLowerCase()} albums`}
                                    albums={visibleMoodFeed.albums.slice(16)}
                                    compact={compact}
                                    onSelectAlbum={setActiveAlbum}
                                  />
                                );
                              case 'singles':
                                return (
                                  <AlbumCarouselSection
                                    key={`${selectedMood}-singles`}
                                    title="Singles & new releases"
                                    albums={visibleMoodFeed.albums.filter(album => album.kindLabel === 'Single').slice(0, 16)}
                                    compact={compact}
                                    onSelectAlbum={setActiveAlbum}
                                  />
                                );
                              case 'deepCuts':
                                return (
                                  <SongCarouselSection
                                    key={`${selectedMood}-deep-cuts`}
                                    title="Hidden gems"
                                    songs={visibleMoodFeed.songs.slice(32, 48)}
                                    compact={compact}
                                    onSelectSong={handleSelectSong}
                                    onSelectOptions={handleSelectOptions}
                                  />
                                );
                              case 'artistMix':
                                return (
                                  <ArtistCarouselSection
                                    key={`${selectedMood}-artist-mix`}
                                    title="More artists to explore"
                                    artists={visibleMoodFeed.artists.slice(8)}
                                    compact={compact}
                                    onSelectArtist={handleSelectArtist}
                                  />
                                );
                              case 'albumMix':
                                return (
                                  <AlbumCarouselSection
                                    key={`${selectedMood}-album-mix`}
                                    title="Albums you might love"
                                    albums={visibleMoodFeed.albums.slice(32, 48)}
                                    compact={compact}
                                    onSelectAlbum={setActiveAlbum}
                                  />
                                );
                            }
                          })
                        ) : loadingMood === selectedMood || moodFeed ? (
                          <View style={styles.moodLoadingWrap}>
                            <M3LoadingIndicator size={46} color="#FFFFFF" />
                          </View>
                        ) : activeMoodName ? (
                          <View style={styles.emptyMoodFeed}>
                            <Text style={styles.emptyMoodTitle}>No picks available right now</Text>
                            <Text style={styles.emptyMoodMessage}>Try another mood or check your connection.</Text>
                          </View>
                        ) : null
                      ) : (
                        <View style={styles.feedLoader}>
                          <M3LoadingIndicator size={42} color="#FFFFFF" />
                        </View>
                      )}
                    </Animated.View>
                  </Animated.View>
                </Animated.ScrollView>
              </View>
              {visitedTabs.recent && (
                <View style={[styles.tabContent, activeTab !== 'recent' && styles.hiddenTab]}>
                  <RecentTab
                    active={activeTab === 'recent'}
                    topPadding={12}
                    scrollY={tabScrollY}
                    onSelectSong={handleSelectSong}
                    onSelectOptions={handleSelectOptions}
                    onSelectAlbum={setActiveAlbum}
                  />
                </View>
              )}
              {visitedTabs.liked && (
                <View style={[styles.tabContent, activeTab !== 'liked' && styles.hiddenTab]}>
                  <LikedTab
                    busy={isTrackBusy && playback?.library === 'liked'}
                    playing={isTrackPlaying && playback?.library === 'liked'}
                    active={activeTab === 'liked'}
                    topPadding={12}
                    scrollY={tabScrollY}
                    onSelectSong={handleSelectLikedSong}
                    onSelectOptions={handleSelectLikedOptions}
                    onPlayAll={handlePlayAllLiked}
                    onSelectAlbum={setActiveAlbum}
                  />
                </View>
              )}
              {visitedTabs.explore && (
                <View style={[styles.tabContent, activeTab !== 'explore' && styles.hiddenTab]}>
                  <CachedTab
                    busy={isTrackBusy && playback?.library === 'cached'}
                    playing={isTrackPlaying && playback?.library === 'cached'}
                    active={activeTab === 'explore'}
                    topPadding={12}
                    scrollY={tabScrollY}
                    onSelectSong={handleSelectCachedSong}
                    onSelectOptions={handleSelectCachedOptions}
                    onPlayAll={handlePlayAllCached}
                    onClearAll={() => {
                      const firstSong = userData.cachedSongs[0];
                      if (!firstSong) return;
                      setPendingCacheConfirmation({
                        kind: 'all',
                        song: {
                          id: firstSong.id,
                          videoId: firstSong.videoId,
                          title: firstSong.title,
                          artistName: firstSong.artistName,
                          artworkUrl: firstSong.artworkUrl,
                        },
                        cachedCount: userData.cachedSongs.length,
                        cachedBytes: userData.cachedSongs.reduce((sum, song) => sum + (song.sizeBytes || 0), 0),
                      });
                    }}
                  />
                </View>
              )}
              {visitedTabs.downloads && (
                <View style={[styles.tabContent, activeTab !== 'downloads' && styles.hiddenTab]}>
                  <DownloadsTab
                    busy={isTrackBusy && playback?.library === 'downloads'}
                    playing={isTrackPlaying && playback?.library === 'downloads'}
                    active={activeTab === 'downloads'}
                    topPadding={12}
                    scrollY={tabScrollY}
                    onSelectSong={handleSelectDownloadedSong}
                    onSelectOptions={song => setOptionsSong(song)}
                    onPlayAll={handlePlayAllDownloads}
                  />
                </View>
              )}
            </View>
          </View>
        </SafeAreaView>
        {networkNoticeVisible && (
          <Pressable
            accessibilityRole="alert"
            onPress={() => setNetworkNoticeVisible(false)}
            style={[styles.networkNotice, { top: insets.top + 8 }]}
          >
            <Ionicons name="information-circle" size={22} color="#F2F2F2" />
            <Text style={styles.networkNoticeText}>Music service is limiting requests. Try again shortly.</Text>
            <Ionicons name="close" size={20} color="#A1A1AA" />
          </Pressable>
        )}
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
            {Platform.OS === 'ios' && (
              <BlurView
                blurTarget={blurTargetRef}
                blurMethod="dimezisBlurView"
                intensity={24}
                blurReductionFactor={8}
                tint="systemChromeMaterialDark"
                style={[styles.continuousBlur, { height: topBarHeight }]}
              />
            )}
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
              <Animated.View
                style={{
                  opacity: tabChipsAnim,
                  transform: [
                    {
                      translateY: tabChipsAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [18, 0],
                      }),
                    },
                  ],
                }}
              >
                <MoodChips
                  compact={compact}
                  isNewbie={isNewbie}
                  forYouUnlocked={userData.forYouUnlocked}
                  selected={selectedMood}
                  onSelect={handleMoodSelect}
                />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </>
      )}

      {visitedTabs.search && (
        <View
          pointerEvents={activeTab === 'search' ? 'auto' : 'none'}
          style={[
            StyleSheet.absoluteFill,
            { zIndex: 1 },
            activeTab !== 'search' && styles.hiddenTab,
          ]}
        >
          <SearchScreen
            onSelectAlbum={setActiveAlbum}
            onSelectSong={handleSelectSong}
            onSelectArtist={handleSelectArtist}
            headerNode={headerNode}
            topInset={insets.top}
            onArtworkChange={setSearchArtworkUrl}
          />
        </View>
      )}

      {optionsSong && (
        <MoreOptionsModal
          visible={Boolean(optionsSong)}
          onClose={() => {
            setOptionsSong(null);
            setOptionsSongIsCached(false);
            setOptionsSongFromLiked(false);
            if (pendingCacheConfirmationRef.current) {
              setPendingCacheConfirmation(pendingCacheConfirmationRef.current);
              pendingCacheConfirmationRef.current = null;
            }
          }}
          track={optionsSong}
          liked={userData.likedSongs.some(item => item.id === optionsSong.id && item.liked)}
          downloaded={userData.downloads.some(item => item.id === optionsSong.id)}
          onToggleLike={() => {
            if (optionsSongFromLiked && userData.likedSongs.some(item => item.id === optionsSong.id && item.liked)) {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            }
            toggleLikedSong(optionsSong);
          }}
          closeOnUnlike={optionsSongFromLiked && userData.likedSongs.some(item => item.id === optionsSong.id && item.liked)}
          onToggleDownload={() => {
            if (userData.downloads.some(item => item.id === optionsSong.id)) {
              deleteSongDownload(optionsSong.id);
            } else {
              void startSongDownload(optionsSong);
            }
          }}
          onRemoveFromDevice={optionsSongIsCached ? () => {
            pendingCacheConfirmationRef.current = { kind: 'song', song: optionsSong };
          } : undefined}
          onShare={() => {
            Share.share({
              message: `${optionsSong.title} - ${optionsSong.artistName}`,
            }).catch(() => {});
          }}
          onOpenLyrics={() => void startPlayback(optionsSong)}
          onOpenQueue={() => void startPlayback(optionsSong)}
        />
      )}

      {pendingCacheConfirmation && (
        <CacheRemovalModal
          visible
          song={pendingCacheConfirmation.song}
          clearAll={pendingCacheConfirmation.kind === 'all'}
          cachedCount={pendingCacheConfirmation.kind === 'all' ? pendingCacheConfirmation.cachedCount : 0}
          cachedSize={formatBytes(pendingCacheConfirmation.kind === 'all' ? pendingCacheConfirmation.cachedBytes : 0)}
          onClose={() => setPendingCacheConfirmation(null)}
          onConfirm={() => {
            if (pendingCacheConfirmation.kind === 'all') clearAudioCache();
            else deleteSingleCachedSong(pendingCacheConfirmation.song.id);
          }}
        />
      )}

      <AlbumDetailScreen
        album={activeAlbum}
        activeTrackId={activeTrack?.id}
        isPlaying={isTrackPlaying}
        isLoading={isTrackBusy}
        onPlayTrack={(track, queue) => void startPlayback(track, queue, undefined, activeAlbum ?? undefined)}
        onSelectOptions={handleSelectOptions}
        onClose={() => {
          setActiveAlbum(null);
          setAutoplayAlbumId(null);
        }}
        autoplayFirstTrack={Boolean(activeAlbum && autoplayAlbumId === activeAlbum.id)}
        onAutoplayHandled={() => setAutoplayAlbumId(null)}
      />

      <Animated.View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 50,
          elevation: 50,
          opacity: navProgress,
          transform: [
            { translateY: navProgress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
            { translateY: keyboardLift },
          ],
        }}
      >
        <BottomNavbar
          activeTab={activeTab}
          hasActiveDownloads={hasActiveDownloads}
          onSelect={handleTabSelect}
          onHomeDoubleTap={handleHomeDoubleTap}
          blurTarget={blurTargetRef}
        />
      </Animated.View>
      {ready && activeTrack && (
        <Animated.View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, { zIndex: 60, elevation: 60, transform: [{ translateY: keyboardLift }] }]}
        >
          <PlayerSheet
            ref={playerControls}
            track={activeTrack}
            queueOverride={playback.queue}
            restorePosition={playback.restorePosition}
            queueOfflineOnly={playback.library === 'cached' || playback.library === 'downloads'}
            bottomInsetOffset={(compact ? 54 : 58) + Math.max(insets.bottom, 10)}
            onBeforePlay={ensurePlaybackPermissions}
            onChangeTrack={changeTrack}
            onPlayingChange={setIsTrackPlaying}
            onBufferingChange={setIsTrackBusy}
            onOpenAlbum={() => {
              setActiveAlbum(
                playback.album ?? {
                  id: activeTrack.id,
                  title: activeTrack.title,
                  artistName: activeTrack.artistName,
                  artworkUrl: activeTrack.artworkUrl,
                  kindLabel: 'Album',
                  externalUrl: '',
                },
              );
            }}
          />
        </Animated.View>
      )}
      <CloudSyncPanel
        visible={cloudPanelOpen}
        onClose={() => {
          if (logoutSyncing) return;
          setCloudPanelOpen(false);
        }}
        signedIn={signedIn}
        logoutAfterSync={logoutSyncing}
        onLogoutComplete={() => {
          setLogoutSyncing(false);
          setCloudPanelOpen(false);
          onLogout?.();
        }}
      />
      <ProfilePanel
        visible={profilePanelOpen}
        onClose={() => setProfilePanelOpen(false)}
        profilePhoto={profilePhoto}
        signedIn={signedIn}
        onLogout={() => {
          if (signedIn) {
            setLogoutSyncing(true);
            setCloudPanelOpen(true);
          } else {
            onLogout?.();
          }
        }}
      />
      <UpdatePanel
        visible={updatePanelOpen}
        onClose={() => setUpdatePanelOpen(false)}
      />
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
  networkNotice: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 200,
    elevation: 200,
    minHeight: 54,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#303034',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  networkNoticeText: {
    flex: 1,
    color: '#F2F2F2',
    fontSize: 14,
    fontWeight: '600',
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
  profileButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#292929', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  guestProfileButton: { backgroundColor: '#9CA3AF' },
  guestAvatar: { width: 38, height: 38, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  guestAvatarCompact: { width: 34, height: 34 },
  guestHead: { width: 13, height: 13, borderRadius: 6.5, backgroundColor: '#FFFFFF', marginBottom: 3 },
  guestHeadCompact: { width: 11, height: 11, borderRadius: 5.5, marginBottom: 3 },
  guestBody: { width: 24, height: 16, borderRadius: 12, backgroundColor: '#FFFFFF', marginBottom: -7 },
  guestBodyCompact: { width: 22, height: 14, borderRadius: 11, marginBottom: -6 },
  profileImage: { width: '100%', height: '100%' },
  compactProfilePhoto: { width: 34, height: 34, borderRadius: 17 },
  headerActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 4 },
  compactHeaderActions: { gap: 2 },
  updateButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  updatePill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#1C1C1C', overflow: 'hidden' },
  cloudButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C1C1C', overflow: 'hidden' },
  cloudPendingDot: { position: 'absolute', top: 6, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: '#F59E0B' },
  updateDot: { position: 'absolute', top: 6, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: '#B8F22E' },
  compactCloudButton: { width: 32, height: 32, borderRadius: 11 },
  updatePillPressed: { borderRadius: 9, opacity: 0.9 },
  compactUpdatePill: { height: 32, paddingHorizontal: 12, borderRadius: 11, gap: 5 },
  updateLabel: { color: '#F2F2F2', fontSize: 13, fontWeight: '700' },
  compactUpdateLabel: { fontSize: 12 },
  compactActionButton: { width: 32, height: 32, borderRadius: 16 },
  historyIcon: { width: 24, height: 24 },
  compactHistoryIcon: { width: 21, height: 21 },
  updateIcon: { width: 25, height: 25 },
  compactUpdateIcon: { width: 22, height: 22 },
  pressed: { opacity: 0.78 },
  wordmark: { color: '#F2F2F2', fontSize: 23, fontWeight: '300', letterSpacing: -0.7, flex: 1 },
  compactWordmark: { fontSize: 20 },
  name: { fontWeight: '800' },
  pinnedTabHeader: {
    zIndex: 10,
  },
  pinnedTabScrim: {
    position: 'absolute',
    top: -60,
    left: 0,
    right: 0,
    bottom: -24,
  },
  tabContent: { flex: 1 },
  hiddenTab: { display: 'none' },
  homeScroll: { paddingBottom: 120 },
  homeScrollWithPlayer: { paddingBottom: 196 },
  searchTab: { flex: 1 },
  emptyTab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  emptyTabTitle: { color: '#7A7A80', fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  feedLoader: { paddingVertical: 56, alignItems: 'center', justifyContent: 'center' },
  moodLoadingWrap: { minHeight: 420, alignItems: 'center', justifyContent: 'center' },
  emptyMoodFeed: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 50 },
  emptyMoodTitle: { color: '#F4F4F5', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyMoodMessage: { color: '#A1A1AA', fontSize: 14, textAlign: 'center' },
});
