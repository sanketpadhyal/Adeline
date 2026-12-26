import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { memo, useRef, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UniversalPanel } from '../panel/AlertPanel';
import type { LyricsData } from '../youtube/playerExtras';
import type { ExtraTrackItem } from './PlayerExtraSections';

function formatSec(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const FullLyricsModal = memo(function FullLyricsModal({
  visible,
  onClose,
  track,
  lyrics,
  elapsed,
  duration,
  playing,
  onTogglePlay,
  onSeekTo,
  onShare,
}: {
  visible: boolean;
  onClose: () => void;
  track: ExtraTrackItem;
  lyrics: LyricsData | null;
  elapsed: number;
  duration: number;
  playing: boolean;
  onTogglePlay: () => void;
  onSeekTo: (sec: number) => void;
  onShare: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(300);

  const ms = elapsed * 1000;
  let activeTimedIdx = 0;
  if (lyrics?.timed.length) {
    for (let i = 0; i < lyrics.timed.length; i++) {
      if (lyrics.timed[i].timeMs <= ms) activeTimedIdx = i;
      else break;
    }
  }

  const ratio = duration > 0 ? Math.min(1, Math.max(0, elapsed / duration)) : 0;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={[styles.lyricsScreen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.lyricsTopBar}>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.circleBtn}
          >
            <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.lyricsHeaderMeta}>
            <Text numberOfLines={1} style={styles.lyricsSongTitle}>{track.title}</Text>
            <Text numberOfLines={1} style={styles.lyricsSongArtist}>{track.artistName}</Text>
          </View>
          <View style={styles.circleBtnPlaceholder} />
        </View>

        <ScrollView
          style={styles.lyricsScroll}
          contentContainerStyle={styles.lyricsScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {lyrics && lyrics.lines.length > 0 ? (
            lyrics.lines.map((line, i) => {
              const timedItem = lyrics.timed[i];
              const isActive = lyrics.timed.length > 0 ? i === activeTimedIdx : i === 0;
              return (
                <Pressable
                  key={`${i}-${line.slice(0, 12)}`}
                  onPress={() => {
                    if (timedItem) onSeekTo(timedItem.timeMs / 1000);
                  }}
                >
                  <Text style={[styles.fullLyricLine, isActive && styles.fullLyricLineActive]}>
                    {line}
                  </Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={styles.emptyLyricsText}>Lyrics are not available for this track.</Text>
          )}
          {lyrics?.source ? (
            <Text style={styles.lyricsSource}>{lyrics.source}</Text>
          ) : null}
        </ScrollView>

        <View style={styles.lyricsBottom}>
          <Pressable
            onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
            onPress={e => {
              if (barWidth <= 0 || duration <= 0) return;
              const nextRatio = Math.max(0, Math.min(1, e.nativeEvent.locationX / barWidth));
              onSeekTo(nextRatio * duration);
            }}
            style={styles.seekTouch}
          >
            <View style={styles.seekTrack}>
              <View style={[styles.seekFill, { width: `${ratio * 100}%` }]} />
            </View>
          </Pressable>
          <View style={styles.lyricsTimeRow}>
            <Text style={styles.lyricsTime}>{formatSec(elapsed)}</Text>
            <Text style={styles.lyricsTime}>{formatSec(duration)}</Text>
          </View>
          <View style={styles.lyricsControlsRow}>
            <View style={styles.circleBtnPlaceholder} />
            <Pressable
              accessibilityRole="button"
              onPress={onTogglePlay}
              style={styles.lyricsPlayCircle}
            >
              <Ionicons name={playing ? 'pause' : 'play'} size={28} color="#0A0A0A" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onShare}
              style={styles.circleBtn}
            >
              <Ionicons name="share-outline" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
});

export const MoreOptionsModal = memo(function MoreOptionsModal({
  visible,
  onClose,
  track,
  liked,
  downloaded,
  closeOnUnlike = false,
  sleepMinutes,
  onToggleLike,
  onToggleDownload,
  onRemoveFromDevice,
  onShare,
  onOpenLyrics,
  onOpenQueue,
  onSetSleepTimer,
}: {
  visible: boolean;
  onClose: () => void;
  track: ExtraTrackItem;
  liked: boolean;
  downloaded: boolean;
  closeOnUnlike?: boolean;
  sleepMinutes?: number | null;
  onToggleLike: () => void;
  onToggleDownload: () => void;
  onRemoveFromDevice?: () => void;
  onShare: () => void;
  onOpenLyrics: () => void;
  onOpenQueue: () => void;
  onSetSleepTimer?: (minutes: number | null) => void;
}) {
  const heartScale = useRef(new Animated.Value(1)).current;
  const [confirmDelete, setConfirmDelete] = useState(false);

  function handleClose() {
    setConfirmDelete(false);
    onClose();
  }

  function openDeleteConfirm() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setConfirmDelete(true);
  }

  function handleLikePress() {
    heartScale.stopAnimation();
    heartScale.setValue(0.88);
    Animated.sequence([
      Animated.timing(heartScale, {
        toValue: 1.12,
        duration: 135,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(heartScale, {
        toValue: 1,
        speed: 24,
        bounciness: 3,
        useNativeDriver: true,
      }),
    ]).start();
    requestAnimationFrame(() => {
      Vibration.vibrate(6);
      onToggleLike();
    });
  }

  return (
    <UniversalPanel visible={visible} onClose={handleClose}>
      {closePanel => confirmDelete ? (
        <View style={styles.deleteSheet}>
          <Image source={{ uri: track.artworkUrl }} contentFit="cover" style={styles.deleteArt} />
          <Text accessibilityRole="alert" style={styles.deleteTitle}>Delete download?</Text>
          <Text numberOfLines={2} style={styles.deleteSongName}>{track.title}</Text>
          {track.artistName ? (
            <Text numberOfLines={1} style={styles.deleteArtist}>{track.artistName}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yes, delete download"
            onPress={() => {
              onToggleDownload();
              closePanel();
            }}
            style={({ pressed }) => [styles.deleteYesButton, pressed && styles.deleteYesPressed]}
          >
            <Text style={styles.deleteYesLabel}>Yes, delete</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.sheetTrackHeader}>
            <Image source={{ uri: track.artworkUrl }} contentFit="cover" style={styles.sheetThumb} />
            <View style={styles.sheetTrackMeta}>
              <Text numberOfLines={1} style={styles.sheetTrackTitle}>{track.title}</Text>
              <Text numberOfLines={1} style={styles.sheetTrackArtist}>{track.artistName}</Text>
            </View>
          </View>

          <View style={styles.sheetDivider} />

          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll}>
            <Pressable style={styles.menuRow} onPress={() => { closePanel(); onShare(); }}>
              <Ionicons name="share-outline" size={22} color="#E4E4E7" />
              <Text style={styles.menuLabel}>Share</Text>
            </Pressable>

            <Pressable
              style={styles.menuRow}
              onPress={() => {
                handleLikePress();
                if (liked && closeOnUnlike) closePanel();
              }}
            >
              <Animated.View style={{ transform: [{ scale: heartScale }] }}>
                <Ionicons name={liked ? 'heart' : 'heart-outline'} size={22} color={liked ? '#EF4444' : '#E4E4E7'} />
              </Animated.View>
              <Text style={styles.menuLabel}>{liked ? 'Remove from Liked songs' : 'Add to Liked songs'}</Text>
            </Pressable>

            <Pressable
              style={styles.menuRow}
              onPress={() => {
                if (downloaded) {
                  openDeleteConfirm();
                } else {
                  onToggleDownload();
                  closePanel();
                }
              }}
            >
              <MaterialIcons name={downloaded ? 'download-done' : 'download'} size={22} color={downloaded ? '#B8F22E' : '#E4E4E7'} />
              <Text style={styles.menuLabel}>{downloaded ? 'Downloaded' : 'Download'}</Text>
            </Pressable>

            {downloaded && (
              <Pressable style={styles.menuRow} onPress={openDeleteConfirm}>
                <MaterialIcons name="delete-outline" size={22} color="#F87171" />
                <Text style={[styles.menuLabel, styles.removeDeviceLabel]}>Delete</Text>
              </Pressable>
            )}

            {onRemoveFromDevice && (
              <Pressable style={styles.menuRow} onPress={() => { onRemoveFromDevice(); closePanel(); }}>
                <MaterialIcons name="delete-outline" size={22} color="#F87171" />
                <Text style={[styles.menuLabel, styles.removeDeviceLabel]}>Remove from device</Text>
              </Pressable>
            )}

            <Pressable style={styles.menuRow} onPress={() => { closePanel(); onOpenQueue(); }}>
              <Ionicons name="list" size={22} color="#E4E4E7" />
              <Text style={styles.menuLabel}>Go to Queue</Text>
            </Pressable>
          </ScrollView>
        </>
      )}
    </UniversalPanel>
  );
});

export const CacheRemovalModal = memo(function CacheRemovalModal({
  visible,
  onClose,
  onConfirm,
  song,
  clearAll,
  cachedCount,
  cachedSize,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  song: { id: string; title: string; artistName: string; artworkUrl: string };
  clearAll: boolean;
  cachedCount: number;
  cachedSize: string;
}) {
  return (
    <UniversalPanel visible={visible} onClose={onClose}>
      {closePanel => (
        <View style={styles.cacheConfirmContent}>
          <View style={styles.cacheConfirmHeader}>
            <Image source={{ uri: song.artworkUrl }} contentFit="cover" style={styles.cacheConfirmArt} />
            <View style={styles.cacheConfirmMeta}>
              <Text style={styles.cacheConfirmTitle}>{clearAll ? 'Clear all cached songs?' : 'Remove from device?'}</Text>
              <Text numberOfLines={1} style={styles.cacheConfirmTrack}>{song.title}</Text>
              <Text numberOfLines={1} style={styles.cacheConfirmArtist}>{song.artistName}</Text>
            </View>
          </View>

          <View style={styles.cacheConfirmInfo}>
            <MaterialIcons name={clearAll ? 'storage' : 'offline-pin'} size={20} color="#B8F22E" />
            <Text style={styles.cacheConfirmMessage}>
              {clearAll
                ? `${cachedCount} ${cachedCount === 1 ? 'song' : 'songs'} (${cachedSize}) will be removed from this device.`
                : 'This removes the cached audio from this device. You can cache it again by playing the song.'}
            </Text>
          </View>

          <View style={styles.cacheConfirmActions}>
            <Pressable onPress={closePanel} style={styles.cacheConfirmCancel}>
              <Text style={styles.cacheConfirmCancelLabel}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onConfirm();
                closePanel();
              }}
              style={styles.cacheConfirmRemove}
            >
              <MaterialIcons name="delete-outline" size={18} color="#FFFFFF" />
              <Text style={styles.cacheConfirmRemoveLabel}>{clearAll ? 'Clear cache' : 'Remove'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </UniversalPanel>
  );
});

export const QueueModal = memo(function QueueModal({
  visible,
  onClose,
  currentTrack,
  queue,
  shuffle,
  repeat,
  sleepActive,
  onToggleShuffle,
  onToggleRepeat,
  onOpenSleep,
  onSelectTrack,
}: {
  visible: boolean;
  onClose: () => void;
  currentTrack: ExtraTrackItem;
  queue: ExtraTrackItem[];
  shuffle: boolean;
  repeat: boolean;
  sleepActive: boolean;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onOpenSleep: () => void;
  onSelectTrack: (item: ExtraTrackItem) => void;
}) {
  const { height } = useWindowDimensions();
  return (
    <UniversalPanel visible={visible} onClose={onClose}>
      <View style={styles.queueHeader}>
        <View>
          <Text style={styles.queueHeading}>Up next</Text>
          <Text style={styles.queueSub}>{queue.length} tracks</Text>
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ maxHeight: Math.round(height * 0.54) }}
        contentContainerStyle={styles.queueListPad}
      >
        {queue.map(item => {
          const isCurrent = item.id === currentTrack.id || (currentTrack.videoId && item.videoId === currentTrack.videoId);
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                onSelectTrack(item);
                onClose();
              }}
              style={[styles.queueRow, isCurrent && styles.queueRowActive]}
            >
              <Image
                source={{ uri: item.artworkUrl }}
                contentFit="cover"
                style={[styles.queueThumb, isCurrent && styles.queueThumbActive]}
              />
              <View style={styles.queueMeta}>
                <Text numberOfLines={1} style={[styles.queueTitle, isCurrent && styles.queueTitleActive]}>
                  {item.title}
                </Text>
                <Text numberOfLines={1} style={styles.queueArtist}>{item.artistName}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </UniversalPanel>
  );
});

export const SleepTimerModal = memo(function SleepTimerModal({
  visible,
  onClose,
  activeMinutes,
  onStart,
  onReset,
}: {
  visible: boolean;
  onClose: () => void;
  activeMinutes: number | null;
  onStart: (minutes: number, finishSong: boolean, fadeOut: boolean) => void;
  onReset: () => void;
}) {
  const [minutes, setMinutes] = useState(activeMinutes ?? 15);
  const [finishSong, setFinishSong] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);

  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.dialogBackdrop} onPress={onClose}>
        <Pressable style={styles.sleepDialog} onPress={() => undefined}>
          <MaterialIcons name="bedtime" size={24} color="#C4C4CC" style={styles.sleepMoonIcon} />
          <Text style={styles.sleepTitle}>Sleep timer</Text>

          <View style={styles.timerBoxesRow}>
            <View style={styles.timerBox}>
              <Pressable onPress={() => setMinutes(m => Math.min(360, m + 60))} style={styles.timerStep}>
                <Text style={styles.timerDimText}>{pad((hrs + 23) % 24)}</Text>
              </Pressable>
              <Text style={styles.timerMainText}>{pad(hrs)}</Text>
              <Pressable onPress={() => setMinutes(m => Math.max(5, m - 60))} style={styles.timerStep}>
                <Text style={styles.timerDimText}>{pad((hrs + 1) % 24)}</Text>
              </Pressable>
            </View>
            <Text style={styles.timerColon}>:</Text>
            <View style={styles.timerBox}>
              <Pressable onPress={() => setMinutes(m => Math.max(5, m - 5))} style={styles.timerStep}>
                <Text style={styles.timerDimText}>{pad((mins + 55) % 60)}</Text>
              </Pressable>
              <Text style={styles.timerMainText}>{pad(mins)}</Text>
              <Pressable onPress={() => setMinutes(m => Math.min(360, m + 5))} style={styles.timerStep}>
                <Text style={styles.timerDimText}>{pad((mins + 5) % 60)}</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.timerPresetRow}>
            <Pressable
              onPress={() => { setFinishSong(true); onStart(1, true, fadeOut); onClose(); }}
              style={styles.timerPresetPill}
            >
              <MaterialIcons name="music-note" size={16} color="#E4E4E7" />
              <Text style={styles.timerPresetText}>End of song</Text>
            </Pressable>
            <Pressable
              onPress={() => setMinutes(30)}
              style={styles.timerPresetPill}
            >
              <MaterialIcons name="queue-music" size={16} color="#E4E4E7" />
              <Text style={styles.timerPresetText}>30 minutes</Text>
            </Pressable>
          </View>

          <Pressable onPress={() => setFinishSong(v => !v)} style={styles.sleepOptionCard}>
            <View style={styles.sleepOptionMeta}>
              <Text style={styles.sleepOptionTitle}>Finish current song</Text>
              <Text style={styles.sleepOptionSub}>Keep playing until the final song ends</Text>
            </View>
            <View style={[styles.sleepCheckbox, finishSong && styles.sleepCheckboxOn]}>
              {finishSong && <Ionicons name="checkmark" size={15} color="#141418" />}
            </View>
          </Pressable>

          <Pressable onPress={() => setFadeOut(v => !v)} style={styles.sleepOptionCard}>
            <View style={styles.sleepOptionMeta}>
              <Text style={styles.sleepOptionTitle}>Fade out</Text>
              <Text style={styles.sleepOptionSub}>Lower the volume over the last minute</Text>
            </View>
            <View style={[styles.sleepCheckbox, fadeOut && styles.sleepCheckboxOn]}>
              {fadeOut && <Ionicons name="checkmark" size={15} color="#141418" />}
            </View>
          </Pressable>

          <View style={styles.sleepActionsRow}>
            <Pressable
              onPress={() => { onReset(); setMinutes(15); onClose(); }}
              style={styles.sleepResetBtn}
            >
              <Text style={styles.sleepResetText}>Reset</Text>
            </Pressable>
            <View style={styles.sleepRightBtns}>
              <Pressable onPress={onClose} style={styles.sleepCancelBtn}>
                <Text style={styles.sleepCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => { onStart(minutes, finishSong, fadeOut); onClose(); }}
                style={styles.sleepStartBtn}
              >
                <Text style={styles.sleepStartText}>Start</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
});

const styles = StyleSheet.create({
  lyricsScreen: {
    flex: 1,
    backgroundColor: '#0A3C3F',
    paddingHorizontal: 20,
  },
  lyricsTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnPlaceholder: {
    width: 40,
    height: 40,
  },
  lyricsHeaderMeta: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  lyricsSongTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  lyricsSongArtist: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    marginTop: 1,
  },
  lyricsScroll: {
    flex: 1,
  },
  lyricsScrollContent: {
    paddingVertical: 20,
    gap: 16,
  },
  fullLyricLine: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 23,
    fontWeight: '700',
    lineHeight: 31,
  },
  fullLyricLineActive: {
    color: '#FFFFFF',
  },
  emptyLyricsText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 60,
  },
  lyricsSource: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 12,
    marginTop: 12,
  },
  lyricsBottom: {
    paddingTop: 10,
    gap: 8,
  },
  seekTouch: {
    height: 22,
    justifyContent: 'center',
  },
  seekTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  seekFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  lyricsTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lyricsTime: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  lyricsControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  lyricsPlayCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#19191E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 18,
    maxHeight: '78%',
  },
  queueSheet: {
    maxHeight: '72%',
  },
  handleBar: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    marginBottom: 14,
  },
  sheetTrackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sheetThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  sheetTrackMeta: {
    flex: 1,
    gap: 2,
  },
  sheetTrackTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  sheetTrackArtist: {
    color: '#A1A1AA',
    fontSize: 13,
  },
  sheetDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 6,
  },
  sheetScroll: {
    maxHeight: 420,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 14,
  },
  menuLabel: {
    color: '#F4F4F5',
    fontSize: 15,
    fontWeight: '500',
  },
  removeDeviceLabel: { color: '#F87171' },
  cacheConfirmContent: { gap: 18, paddingBottom: 8 },
  cacheConfirmHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cacheConfirmArt: { width: 64, height: 64, borderRadius: 12, backgroundColor: '#27272A' },
  cacheConfirmMeta: { flex: 1, minWidth: 0, gap: 3 },
  cacheConfirmTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  cacheConfirmTrack: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  cacheConfirmArtist: { color: '#A1A1AA', fontSize: 12.5 },
  cacheConfirmInfo: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 14, backgroundColor: 'rgba(184,242,46,0.08)' },
  cacheConfirmMessage: { flex: 1, color: '#D4D4D8', fontSize: 13, lineHeight: 19 },
  cacheConfirmActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  cacheConfirmCancel: { height: 44, justifyContent: 'center', paddingHorizontal: 16 },
  cacheConfirmCancelLabel: { color: '#D4D4D8', fontSize: 14, fontWeight: '700' },
  cacheConfirmRemove: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, borderRadius: 22, backgroundColor: '#C83345' },
  cacheConfirmRemoveLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  sleepChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: 38,
    paddingBottom: 10,
  },
  sleepChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  sleepChipActive: {
    backgroundColor: '#B8F22E',
  },
  sleepChipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  sleepChipTextActive: {
    color: '#0A0A0A',
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  queueHeading: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  queueSub: {
    color: '#A1A1AA',
    fontSize: 12,
    marginTop: 2,
  },
  queueListPad: {
    paddingBottom: 8,
    gap: 2,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 28,
  },
  queueRowActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  queueThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
  },
  queueThumbActive: {
    borderRadius: 22,
  },
  queueMeta: {
    flex: 1,
    gap: 2,
  },
  queueTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  queueTitleActive: {
    color: '#FFFFFF',
  },
  queueArtist: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  queueFloatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 12,
  },
  queueFloatingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#26262C',
    borderRadius: 26,
    paddingHorizontal: 10,
    height: 48,
    gap: 6,
  },
  queueFloatBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueCloseBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  sleepDialog: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#1E1E22',
    borderRadius: 28,
    padding: 20,
    gap: 12,
  },
  sleepMoonIcon: {
    alignSelf: 'center',
  },
  sleepTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  timerBoxesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 4,
  },
  timerBox: {
    width: 112,
    height: 120,
    backgroundColor: '#0B0B0D',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  timerStep: {
    paddingVertical: 2,
    paddingHorizontal: 18,
  },
  timerDimText: {
    color: '#71717A',
    fontSize: 22,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  timerMainText: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  timerColon: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '700',
  },
  timerPresetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timerPresetPill: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2B2B30',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  timerPresetText: {
    color: '#E4E4E7',
    fontSize: 12,
    fontWeight: '600',
  },
  sleepOptionCard: {
    backgroundColor: '#141417',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sleepOptionMeta: {
    flex: 1,
    gap: 2,
  },
  sleepOptionTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  sleepOptionSub: {
    color: '#A1A1AA',
    fontSize: 11,
  },
  sleepCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#A1A1AA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepCheckboxOn: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  sleepActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sleepResetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  sleepResetText: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '600',
  },
  sleepRightBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  sleepCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  sleepCancelText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  sleepStartBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#CBD5E1',
  },
  sleepStartText: {
    color: '#141418',
    fontSize: 13,
    fontWeight: '700',
  },
  deleteSheet: {
    alignItems: 'center',
    paddingTop: 6,
  },
  deleteArt: {
    width: 96,
    height: 96,
    borderRadius: 16,
    backgroundColor: '#1C1C1E',
    marginBottom: 16,
  },
  deleteTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 8,
    textAlign: 'center',
  },
  deleteSongName: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 2,
  },
  deleteArtist: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 22,
  },
  deleteYesButton: {
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  deleteYesPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  deleteYesLabel: {
    color: '#101010',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
