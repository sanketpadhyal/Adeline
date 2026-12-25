import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { formatDurationCompact, syncWithCloud, useTimeSpentSec, useUserData } from '../config';
import { UniversalPanel } from '../panel/AlertPanel';

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Today at ${time}`;
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${date}, ${time}`;
}

function CloudSyncPanel({
  visible,
  onClose,
  signedIn,
}: {
  visible: boolean;
  onClose: () => void;
  signedIn: boolean;
}) {
  const data = useUserData();
  const timeSpentSec = useTimeSpentSec();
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
            data.syncHistory.slice(0, 4).map(entry => {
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
                <View key={entry.id} style={styles.historyRow}>
                  <Ionicons name={iconName} size={18} color={iconColor} />
                  <View style={styles.historyMeta}>
                    <Text numberOfLines={1} style={styles.historySummary}>{entry.summary}</Text>
                    <Text style={styles.historyTime}>{formatSyncTime(entry.at)}</Text>
                  </View>
                </View>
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
