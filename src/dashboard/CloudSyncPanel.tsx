import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, UIManager, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { formatDurationCompact, syncWithCloud, useTimeSpentSec, useUserData } from '../config';
import { UniversalPanel } from '../panel/AlertPanel';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const HistoryEntryRow = memo(function HistoryEntryRow({
  iconName,
  iconColor,
  summary,
  timeText,
}: {
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  summary: string;
  timeText: string;
}) {
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 280,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [enter]);

  return (
    <Animated.View
      style={[
        styles.historyRow,
        {
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
            { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
          ],
        },
      ]}
    >
      <Ionicons name={iconName} size={18} color={iconColor} />
      <View style={styles.historyMeta}>
        <Text numberOfLines={1} style={styles.historySummary}>{summary}</Text>
        <Text style={styles.historyTime}>{timeText}</Text>
      </View>
    </Animated.View>
  );
});

function formatSyncTime(ts: number | null): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const d = new Date(ts);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffSec < 10) return `Just now · ${time}`;
  if (diffSec < 60) return `${diffSec}s ago · ${time}`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'min' : 'mins'} ago · ${time}`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hr' : 'hrs'} ago · ${time}`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago · ${time}`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  const months = Math.floor(days / 30);
  return `${months} ${months === 1 ? 'month' : 'months'} ago`;
}

function CloudSyncPanel({
  visible,
  onClose,
  signedIn,
  logoutAfterSync = false,
  onLogoutComplete,
}: {
  visible: boolean;
  onClose: () => void;
  signedIn: boolean;
  logoutAfterSync?: boolean;
  onLogoutComplete?: () => void;
}) {
  const data = useUserData();
  const timeSpentSec = useTimeSpentSec();
  const prevHistoryLenRef = useRef(data.syncHistory.length);
  const logoutStartedRef = useRef(false);

  useEffect(() => {
    if (!visible || !logoutAfterSync || !signedIn) {
      logoutStartedRef.current = false;
      return;
    }
    if (logoutStartedRef.current) return;
    logoutStartedRef.current = true;
    let active = true;
    void (async () => {
      try {
        await syncWithCloud({ reason: 'manual' });
      } catch {
      }
      if (!active) return;
      await new Promise<void>(resolve => setTimeout(resolve, 650));
      if (active) onLogoutComplete?.();
    })();
    return () => {
      active = false;
    };
  }, [visible, logoutAfterSync, signedIn, onLogoutComplete]);

  useEffect(() => {
    if (visible && data.syncHistory.length !== prevHistoryLenRef.current) {
      LayoutAnimation.configureNext(
        LayoutAnimation.create(280, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity),
      );
    }
    prevHistoryLenRef.current = data.syncHistory.length;
  }, [visible, data.syncHistory.length]);
  const isSyncing = data.syncStatus === 'syncing';
  const isPending = !signedIn || data.syncPending || data.syncStatus === 'pending' || data.syncStatus === 'failed';
  const totalSongs = data.playedSongsHistory.length;
  const totalLikes = data.likedSongs.filter(i => i.liked).length + data.likedAlbums.filter(i => i.liked).length;

  return (
    <UniversalPanel visible={visible} onClose={onClose}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <Image
            source={
              isPending
                ? require('../../assets/cloud-pending.jpg')
                : require('../../assets/cloud-synced.jpg')
            }
            contentFit="cover"
            style={styles.heroArt}
          />
          <Text style={styles.heroTitle}>
            {!signedIn
              ? 'Local mode only'
              : isSyncing
                ? 'Syncing with cloud...'
                : isPending
                  ? 'Sync pending'
                  : 'All synced'}
          </Text>
          <Text style={styles.heroSubtitle}>
            {!signedIn
              ? 'Sign in with Google to back up your music across devices.'
              : data.lastError
                ? data.lastError
                : `Last synced: ${formatSyncTime(data.lastSyncedAt)}`}
          </Text>
          {signedIn && (
            <Text style={styles.heroNote}>
              All syncing happens automatically — just enjoy listening.
            </Text>
          )}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalSongs}</Text>
            <Text style={styles.statLabel}>Played</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalLikes}</Text>
            <Text style={styles.statLabel}>Liked</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{formatDurationCompact(timeSpentSec)}</Text>
            <Text style={styles.statLabel}>Time spent</Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sync now"
          disabled={isSyncing || !signedIn}
          onPress={() => void syncWithCloud({ reason: 'manual', notify: true })}
          android_ripple={{ color: 'rgba(10, 10, 10, 0.16)', borderless: false, foreground: true }}
          style={({ pressed }) => [
            styles.syncButton,
            (!signedIn || isSyncing) && styles.syncButtonDisabled,
            pressed && styles.syncButtonPressed,
          ]}
        >
          {isSyncing ? (
            <M3LoadingIndicator size={22} color="#0A0A0A" />
          ) : (
            <>
              <Ionicons name="cloud-upload-outline" size={18} color="#0A0A0A" />
              <Text style={styles.syncButtonText}>Sync now</Text>
            </>
          )}
        </Pressable>

        <View style={styles.historySection}>
          <Text style={styles.historyHeader}>Recent sync activity</Text>
          {data.syncHistory.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Text style={styles.emptyHistoryText}>No sync history yet. Auto-sync runs every 2–3 hours.</Text>
            </View>
          ) : (
            data.syncHistory.slice(0, 2).map(entry => {
              const iconName =
                entry.status === 'synced'
                  ? 'checkmark-circle'
                  : entry.status === 'pending'
                    ? 'time'
                    : 'alert-circle';
              const iconColor =
                entry.status === 'synced'
                  ? '#B8F22E'
                  : entry.status === 'pending'
                    ? '#F59E0B'
                    : '#F87171';
              return (
                <HistoryEntryRow
                  key={entry.id}
                  iconName={iconName}
                  iconColor={iconColor}
                  summary={entry.summary}
                  timeText={formatSyncTime(entry.at)}
                />
              );
            })
          )}
        </View>
      </ScrollView>
    </UniversalPanel>
  );
}

export default memo(CloudSyncPanel);

const styles = StyleSheet.create({
  content: { paddingBottom: 18 },
  heroCard: {
    alignItems: 'center',
    backgroundColor: '#161618',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  heroArt: {
    width: 112,
    height: 112,
    borderRadius: 24,
    marginBottom: 10,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  heroNote: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.56)',
    fontSize: 11,
    marginTop: 2,
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
    overflow: 'hidden',
  },
  syncButtonPressed: {
    borderRadius: 12,
    opacity: 0.9,
  },
  syncButtonDisabled: {
    opacity: 0.55,
  },
  syncButtonText: {
    color: '#0A0A0A',
    fontSize: 14.5,
    fontWeight: '800',
  },
  historySection: {
    gap: 8,
  },
  historyHeader: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  emptyHistory: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  emptyHistoryText: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 12.5,
    textAlign: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  historyMeta: {
    flex: 1,
  },
  historySummary: {
    color: '#F2F2F2',
    fontSize: 13,
    fontWeight: '600',
  },
  historyTime: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 11,
    marginTop: 2,
  },
});
