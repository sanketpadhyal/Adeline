import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import M3WavyProgress, { M3LoadingIndicator } from '../../modules/m3-wavy-progress';
import { formatBytes } from '../config';
import { UniversalPanel } from './AlertPanel';
import {
  cancelAppUpdateDownload,
  checkForAppUpdate,
  startAppUpdateDownload,
  triggerInstallDownloadedApk,
  useAppUpdate,
} from '../update/appUpdater';

function formatReleaseNotes(raw: string): string {
  return raw
    .split('\n')
    .map(line => {
      const trimmed = line.trim();
      if (/^#{1,6}\s+/.test(trimmed)) return trimmed.replace(/^#{1,6}\s+/, '');
      if (/^[-*]\s+/.test(trimmed)) return `• ${trimmed.slice(2)}`;
      return trimmed;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default memo(function UpdatePanel({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const update = useAppUpdate();

  useEffect(() => {
    if (!visible) return;
    if (update.status !== 'downloading' && update.status !== 'readyToInstall' && update.status !== 'permissionRequired') {
      void checkForAppUpdate({ force: true });
    }
  }, [visible]);

  if (!visible) return null;

  const pct = Math.round(update.progress * 100);
  const sizeLabel = update.release?.apkSizeBytes ? formatBytes(update.release.apkSizeBytes) : '';

  return (
    <UniversalPanel visible onClose={onClose}>
      {closePanel => (
        <View style={styles.sheet}>
          <Image source={require('../../assets/icon.png')} contentFit="cover" style={styles.logo} />

          {update.status === 'checking' || update.status === 'idle' ? (
            <>
              <Text style={styles.title}>Checking for updates</Text>
              <Text style={styles.subtitle}>Current version: v{update.currentVersion}</Text>
              <View style={styles.loaderWrap}>
                <M3LoadingIndicator size={36} color="#B8F22E" />
              </View>
            </>
          ) : update.status === 'available' && update.release ? (
            <>
              <Text style={styles.title}>Update available</Text>
              <View style={styles.versionPill}>
                <Text style={styles.versionText}>v{update.currentVersion}</Text>
                <Ionicons name="arrow-forward" size={14} color="#B8F22E" />
                <Text style={styles.versionNew}>v{update.release.version}</Text>
                {sizeLabel ? <Text style={styles.versionMeta}> · {sizeLabel}</Text> : null}
              </View>
              {update.release.notes ? (
                <ScrollView showsVerticalScrollIndicator={false} style={styles.notesBox}>
                  <Text style={styles.notesHeading}>What&apos;s new</Text>
                  <Text style={styles.notesText}>{formatReleaseNotes(update.release.notes)}</Text>
                </ScrollView>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Update now"
                onPress={() => void startAppUpdateDownload()}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Ionicons name="download-outline" size={19} color="#101010" />
                <Text style={styles.primaryLabel}>Update now</Text>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(update.release!.htmlUrl).catch(() => undefined)}
                style={styles.textLinkBtn}
              >
                <Text style={styles.textLink}>View release on GitHub</Text>
              </Pressable>
            </>
          ) : update.status === 'downloading' && update.release ? (
            <>
              <Text style={styles.title}>Downloading update</Text>
              <Text style={styles.subtitle}>
                v{update.release.version} · {update.totalBytes > 0 ? `${formatBytes(update.bytesWritten)} / ${formatBytes(update.totalBytes)} · ${pct}%` : 'Preparing download...'}
              </Text>
              <View style={styles.progressWrap}>
                <M3WavyProgress
                  progress={Math.max(0.02, update.progress)}
                  playing
                  indicatorColor="#B8F22E"
                  style={styles.progressBar}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel update download"
                onPress={cancelAppUpdateDownload}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.secondaryLabel}>Cancel</Text>
              </Pressable>
            </>
          ) : update.status === 'readyToInstall' || update.status === 'permissionRequired' ? (
            <>
              <View style={styles.badgeCircle}>
                <Ionicons name="checkmark" size={28} color="#101010" />
              </View>
              <Text style={styles.title}>
                {update.status === 'permissionRequired' ? 'Allow install permission' : 'Ready to install'}
              </Text>
              <Text style={styles.subtitle}>
                {update.status === 'permissionRequired'
                  ? 'Enable "Install unknown apps" for Adeline in Settings, then tap Install update.'
                  : 'Tap Install update to upgrade in place. All your songs, likes, and history stay safe.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Install update"
                onPress={triggerInstallDownloadedApk}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Ionicons name="arrow-up-circle-outline" size={20} color="#101010" />
                <Text style={styles.primaryLabel}>Install update</Text>
              </Pressable>
            </>
          ) : update.status === 'upToDate' ? (
            <>
              <View style={styles.badgeCircle}>
                <Ionicons name="checkmark" size={28} color="#101010" />
              </View>
              <Text style={styles.title}>You&apos;re up to date</Text>
              <Text style={styles.subtitle}>Adeline v{update.currentVersion} is the latest version.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={closePanel}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.primaryLabel}>OK</Text>
              </Pressable>
            </>
          ) : update.status === 'noRelease' ? (
            <>
              <Text style={styles.title}>No release published yet</Text>
              <Text style={styles.subtitle}>
                You&apos;re running v{update.currentVersion}. Future releases on GitHub will appear right here for one-tap updates.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={closePanel}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.primaryLabel}>OK</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.title}>Update check failed</Text>
              <Text style={styles.subtitle}>{update.errorMessage ?? 'Please try again later.'}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void checkForAppUpdate({ force: true })}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
              >
                <Text style={styles.primaryLabel}>Retry</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </UniversalPanel>
  );
});

const styles = StyleSheet.create({
  sheet: {
    alignItems: 'center',
    paddingTop: 6,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 16,
    marginBottom: 14,
  },
  badgeCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#B8F22E',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 18,
    paddingHorizontal: 8,
  },
  loaderWrap: {
    paddingVertical: 18,
  },
  versionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    marginBottom: 14,
  },
  versionText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '600',
  },
  versionNew: {
    color: '#B8F22E',
    fontSize: 13,
    fontWeight: '800',
  },
  versionMeta: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 12.5,
  },
  notesBox: {
    width: '100%',
    maxHeight: 170,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  notesHeading: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  notesText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    lineHeight: 19,
  },
  progressWrap: {
    width: '100%',
    paddingVertical: 12,
    marginBottom: 10,
  },
  progressBar: {
    width: '100%',
    height: 24,
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryLabel: {
    color: '#101010',
    fontSize: 15.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  textLinkBtn: {
    marginTop: 12,
    paddingVertical: 4,
  },
  textLink: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 13,
    fontWeight: '600',
  },
});
