import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatBytes, useTimeSpentSec, useUserData } from '../config';
import { UniversalPanel } from '../panel/AlertPanel';

function formatListeningTime(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const days = Math.floor(safe / 86400);
  const hrs = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatJoined(ts: number): string {
  if (!ts || ts <= 0) return '';
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function ProfileAvatar({ photoUrl, size }: { photoUrl: string | null; size: number }) {
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        contentFit="cover"
        cachePolicy="memory-disk"
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#292929' }}
      />
    );
  }
  const head = Math.round(size * 0.34);
  const bodyW = Math.round(size * 0.64);
  const bodyH = Math.round(size * 0.42);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#9CA3AF',
        alignItems: 'center',
        justifyContent: 'flex-end',
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: head,
          height: head,
          borderRadius: head / 2,
          backgroundColor: '#FFFFFF',
          marginBottom: Math.max(3, Math.round(size * 0.08)),
        }}
      />
      <View
        style={{
          width: bodyW,
          height: bodyH,
          borderRadius: bodyW / 2,
          backgroundColor: '#FFFFFF',
          marginBottom: -Math.round(bodyH * 0.42),
        }}
      />
    </View>
  );
}

const ListeningTimeValue = memo(function ListeningTimeValue() {
  const sec = useTimeSpentSec();
  return <Text style={styles.heroTimeValue}>{formatListeningTime(sec)}</Text>;
});

export default memo(function ProfilePanel({
  visible,
  onClose,
  profilePhoto,
  signedIn,
  onLogout,
}: {
  visible: boolean;
  onClose: () => void;
  profilePhoto: string | null;
  signedIn: boolean;
  onLogout: () => void;
}) {
  const data = useUserData();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const openConfirmAfterCloseRef = useRef(false);

  const displayName = signedIn
    ? (data.profile.name?.trim() || 'Adeline User')
    : 'Guest listener';
  const subtitle = signedIn
    ? (data.profile.email?.trim() || 'Google account')
    : 'Saved locally on this device';
  const likedCount = data.likedSongs.filter(item => item.liked).length;
  const playedCount = data.playedSongsHistory.length;
  const downloadsCount = data.downloads.length;
  const cachedCount = data.cachedSongs.length;
  const totalStorage =
    data.downloads.reduce((sum, item) => sum + (item.sizeBytes || 0), 0) +
    data.cachedSongs.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const joinedLabel = formatJoined(data.profile.joinedAt);

  return (
    <>
      {visible && (
        <UniversalPanel
          visible
          onClose={() => {
            onClose();
            if (openConfirmAfterCloseRef.current) {
              openConfirmAfterCloseRef.current = false;
              setConfirmOpen(true);
            }
          }}
        >
          {closePanel => (
            <View style={styles.sheet}>
              <View style={styles.profileHeader}>
                <ProfileAvatar photoUrl={profilePhoto} size={76} />
                <Text numberOfLines={1} style={styles.name}>{displayName}</Text>
                <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text>
                {joinedLabel ? (
                  <View style={styles.metaBadge}>
                    <View style={[styles.metaDot, signedIn && styles.metaDotSynced]} />
                    <Text style={styles.metaBadgeText}>
                      <Text style={styles.metaBadgeLead}>{signedIn ? 'Synced' : 'Guest'}</Text>
                      {`  ·  Joined ${joinedLabel}`}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.heroCard}>
                <View style={styles.heroIconWrap}>
                  <Ionicons name="time-outline" size={22} color="#B8F22E" />
                </View>
                <View style={styles.heroText}>
                  <Text style={styles.heroLabel}>Time spent listening</Text>
                  <ListeningTimeValue />
                </View>
              </View>

              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Ionicons name="heart" size={18} color="#EF4444" />
                  <Text style={styles.statValue}>{likedCount}</Text>
                  <Text style={styles.statLabel}>Liked songs</Text>
                </View>
                <View style={styles.statCard}>
                  <Ionicons name="musical-notes" size={18} color="#B8F22E" />
                  <Text style={styles.statValue}>{playedCount}</Text>
                  <Text style={styles.statLabel}>Played songs</Text>
                </View>
                <View style={styles.statCard}>
                  <Ionicons name="arrow-down-circle" size={18} color="#FFFFFF" />
                  <Text style={styles.statValue}>{downloadsCount}</Text>
                  <Text style={styles.statLabel}>Downloads</Text>
                </View>
                <View style={styles.statCard}>
                  <Ionicons name="sync-circle" size={18} color="rgba(255,255,255,0.82)" />
                  <Text style={styles.statValue}>{cachedCount}</Text>
                  <Text style={styles.statLabel}>Cached ({formatBytes(totalStorage)})</Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={signedIn ? 'Log out' : 'Exit guest mode'}
                onPress={() => {
                  openConfirmAfterCloseRef.current = true;
                  closePanel();
                }}
                style={({ pressed }) => [styles.logoutButton, pressed && styles.buttonPressed]}
              >
                <Ionicons name="log-out-outline" size={19} color="#F87171" />
                <Text style={styles.logoutLabel}>{signedIn ? 'Log out' : 'Exit guest mode'}</Text>
              </Pressable>
            </View>
          )}
        </UniversalPanel>
      )}

      {confirmOpen && (
        <UniversalPanel visible onClose={() => setConfirmOpen(false)}>
          {closeConfirm => (
            <View style={styles.confirmSheet}>
              <ProfileAvatar photoUrl={profilePhoto} size={72} />
              <Text accessibilityRole="alert" style={styles.confirmTitle}>
                {signedIn ? 'Log out?' : 'Exit guest mode?'}
              </Text>
              <Text style={styles.confirmName}>{displayName}</Text>
              <Text style={styles.confirmMessage}>
                {signedIn
                  ? 'Are you sure you want to log out? Your likes, history, and listening time stay safely synced in the cloud.'
                  : 'Are you sure you want to exit guest mode? Your local songs, likes, and history stay on this device.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={signedIn ? 'Yes, log out' : 'Yes, exit guest mode'}
                onPress={() => {
                  closeConfirm();
                  onLogout();
                }}
                style={({ pressed }) => [styles.confirmYesButton, pressed && styles.buttonPressed]}
              >
                <Text style={styles.confirmYesLabel}>{signedIn ? 'Yes, log out' : 'Yes, exit'}</Text>
              </Pressable>
            </View>
          )}
        </UniversalPanel>
      )}
    </>
  );
});

const styles = StyleSheet.create({
  sheet: {
    width: '100%',
    paddingTop: 4,
    gap: 14,
  },
  profileHeader: {
    alignItems: 'center',
  },
  name: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 12,
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 13.5,
    marginTop: 2,
    textAlign: 'center',
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metaDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  metaDotSynced: {
    backgroundColor: '#22C55E',
  },
  metaBadgeLead: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  metaBadgeText: {
    color: 'rgba(255,255,255,0.56)',
    fontSize: 12,
    fontWeight: '500',
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(184,242,46,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
  },
  heroLabel: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 12.5,
    fontWeight: '600',
  },
  heroTimeValue: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginTop: 1,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '48.4%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: 2,
  },
  statLabel: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 12,
    fontWeight: '600',
  },
  logoutButton: {
    width: '100%',
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(248,113,113,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutLabel: {
    color: '#F87171',
    fontSize: 15,
    fontWeight: '800',
  },
  buttonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.98 }],
  },
  confirmSheet: {
    alignItems: 'center',
    paddingTop: 6,
  },
  confirmTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginTop: 14,
    marginBottom: 4,
    textAlign: 'center',
  },
  confirmName: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmMessage: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
    paddingHorizontal: 6,
  },
  confirmYesButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmYesLabel: {
    color: '#101010',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
