import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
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

function formatFullDateTime(ts: number): string {
  if (!ts || ts <= 0) return '';
  try {
    const d = new Date(ts);
    const date = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${date}, ${time}`;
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

const ListeningTimeRowValue = memo(function ListeningTimeRowValue() {
  const sec = useTimeSpentSec();
  return <Text style={styles.detailValue}>{formatListeningTime(sec)}</Text>;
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
  const offlineCount = downloadsCount + cachedCount;
  const downloadsBytes = data.downloads.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const cachedBytes = data.cachedSongs.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const statusDateLabel = formatFullDateTime(
    signedIn ? (data.lastSyncedAt || data.profile.joinedAt) : data.profile.joinedAt,
  );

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
              <View style={styles.topRow}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open Adeline GitHub repository"
                  onPress={() => void Linking.openURL('https://github.com/sanketpadhyal/Adeline').catch(() => undefined)}
                  style={({ pressed }) => [styles.topIconBtn, pressed && styles.buttonPressed]}
                >
                  <Ionicons name="logo-github" size={22} color="#101010" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={signedIn ? 'Log out' : 'Exit guest mode'}
                  onPress={() => {
                    openConfirmAfterCloseRef.current = true;
                    closePanel();
                  }}
                  style={({ pressed }) => [styles.topIconBtn, pressed && styles.buttonPressed]}
                >
                  <Image
                    source={require('../../assets/logout-icon.png')}
                    contentFit="contain"
                    style={styles.logoutIcon}
                  />
                </Pressable>
              </View>

              <View style={styles.profileHeader}>
                <View style={styles.avatarRing}>
                  <ProfileAvatar photoUrl={profilePhoto} size={80} />
                </View>
                <Text numberOfLines={1} style={styles.name}>{displayName}</Text>
                <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text>
              </View>

              <View style={styles.triStatsRow}>
                <View style={[styles.triStatCard, styles.triStatPrimary]}>
                  <Text style={styles.triStatValueDark}>{playedCount}</Text>
                  <Text style={styles.triStatLabelDark}>Played</Text>
                </View>
                <View style={styles.triStatCard}>
                  <Text style={styles.triStatValue}>{likedCount}</Text>
                  <Text style={styles.triStatLabel}>Liked</Text>
                </View>
                <View style={styles.triStatCard}>
                  <Text style={styles.triStatValue}>{offlineCount}</Text>
                  <Text style={styles.triStatLabel}>Offline</Text>
                </View>
              </View>

              <View style={styles.detailsCard}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Time spent</Text>
                  <ListeningTimeRowValue />
                </View>
                <View style={styles.divider} />
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Downloads</Text>
                  <Text style={styles.detailValueMuted}>
                    {downloadsCount} · {formatBytes(downloadsBytes)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Cached songs</Text>
                  <Text style={styles.detailValueMuted}>
                    {cachedCount} · {formatBytes(cachedBytes)}
                  </Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Account</Text>
                  <View style={styles.statusInline}>
                    <View style={[styles.statusDot, signedIn && styles.statusDotOnline]} />
                    <Text style={styles.detailValueMuted}>
                      {signedIn
                        ? (statusDateLabel ? `Synced · ${statusDateLabel}` : 'Synced')
                        : (statusDateLabel ? `Guest · ${statusDateLabel}` : 'Guest · Local')}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.footer}>
                <Text style={styles.footerMeta}>
                  Developed by <Text style={styles.footerAuthor}>Sanket Padhyal</Text> · Dec 2026
                </Text>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open sanketpadhyal.site"
                  onPress={() => void Linking.openURL('https://www.sanketpadhyal.site').catch(() => undefined)}
                  style={({ pressed }) => [styles.footerLinkWrap, pressed && styles.footerPressed]}
                >
                  <Text style={styles.footerLink}>sanketpadhyal.site ↗</Text>
                </Pressable>
              </View>
            </View>
          )}
        </UniversalPanel>
      )}

      {confirmOpen && (
        <UniversalPanel visible onClose={() => setConfirmOpen(false)}>
          {closeConfirm => (
            <View style={styles.confirmSheet}>
              <View style={styles.avatarRing}>
                <ProfileAvatar photoUrl={profilePhoto} size={74} />
              </View>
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
    paddingTop: 2,
    gap: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: -28,
    zIndex: 2,
  },
  topSpacer: {
    width: 38,
    height: 38,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutIcon: {
    width: 20,
    height: 20,
  },
  profileHeader: {
    alignItems: 'center',
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.04)',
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
    color: 'rgba(255,255,255,0.52)',
    fontSize: 13.5,
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
  },
  triStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  triStatCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  triStatPrimary: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  triStatValue: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  triStatValueDark: {
    color: '#101010',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  triStatLabel: {
    color: 'rgba(255,255,255,0.52)',
    fontSize: 12.5,
    fontWeight: '600',
  },
  triStatLabelDark: {
    color: 'rgba(16,16,16,0.62)',
    fontSize: 12.5,
    fontWeight: '600',
  },
  detailsCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  detailLabel: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 13.5,
    fontWeight: '500',
  },
  detailValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  detailValueMuted: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  statusDotOnline: {
    backgroundColor: '#22C55E',
  },
  footer: {
    alignItems: 'center',
    paddingTop: 2,
    gap: 5,
  },
  footerMeta: {
    color: 'rgba(255,255,255,0.46)',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  footerAuthor: {
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '700',
  },
  footerLinkWrap: {
    paddingBottom: 2,
    borderBottomWidth: 1.5,
    borderBottomColor: '#B8F22E',
    borderStyle: 'dotted',
  },
  footerLink: {
    color: '#B8F22E',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  footerPressed: {
    opacity: 0.72,
  },
  buttonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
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
