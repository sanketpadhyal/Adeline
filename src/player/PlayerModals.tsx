import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
              <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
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
  sleepMinutes,
  onToggleLike,
  onToggleDownload,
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
  sleepMinutes: number | null;
  onToggleLike: () => void;
  onToggleDownload: () => void;
  onShare: () => void;
  onOpenLyrics: () => void;
  onOpenQueue: () => void;
  onSetSleepTimer: (minutes: number | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const [showSleepPicker, setShowSleepPicker] = useState(false);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.bottomSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={styles.handleBar} />
          <View style={styles.sheetTrackHeader}>
            <Image source={{ uri: track.artworkUrl }} contentFit="cover" style={styles.sheetThumb} />
            <View style={styles.sheetTrackMeta}>
              <Text numberOfLines={1} style={styles.sheetTrackTitle}>{track.title}</Text>
              <Text numberOfLines={1} style={styles.sheetTrackArtist}>{track.artistName}</Text>
            </View>
          </View>

          <View style={styles.sheetDivider} />

          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll}>
            <Pressable style={styles.menuRow} onPress={() => { onClose(); onShare(); }}>
              <Ionicons name="share-social-outline" size={22} color="#E4E4E7" />
              <Text style={styles.menuLabel}>Share</Text>
            </Pressable>

            <Pressable style={styles.menuRow} onPress={() => { onClose(); onOpenLyrics(); }}>
              <MaterialIcons name="lyrics" size={22} color="#E4E4E7" />
              <Text style={styles.menuLabel}>Lyrics</Text>
            </Pressable>

            <Pressable style={styles.menuRow} onPress={() => { onToggleLike(); onClose(); }}>
              <Ionicons name={liked ? 'heart' : 'heart-outline'} size={22} color={liked ? '#B8F22E' : '#E4E4E7'} />
              <Text style={styles.menuLabel}>{liked ? 'Remove from Liked songs' : 'Add to Liked songs'}</Text>
            </Pressable>

            <Pressable style={styles.menuRow} onPress={() => { onToggleDownload(); onClose(); }}>
              <MaterialIcons name={downloaded ? 'download-done' : 'download'} size={22} color={downloaded ? '#B8F22E' : '#E4E4E7'} />
              <Text style={styles.menuLabel}>{downloaded ? 'Downloaded' : 'Download'}</Text>
            </Pressable>

            <Pressable style={styles.menuRow} onPress={() => { onClose(); onOpenQueue(); }}>
              <Ionicons name="list" size={22} color="#E4E4E7" />
              <Text style={styles.menuLabel}>Go to Queue</Text>
            </Pressable>

            <Pressable style={styles.menuRow} onPress={() => setShowSleepPicker(prev => !prev)}>
              <Ionicons name="moon-outline" size={22} color={sleepMinutes ? '#B8F22E' : '#E4E4E7'} />
              <Text style={styles.menuLabel}>
                {sleepMinutes ? `Sleep timer (${sleepMinutes} min)` : 'Sleep timer'}
              </Text>
            </Pressable>

            {showSleepPicker && (
              <View style={styles.sleepChipsRow}>
                {[15, 30, 45, 60].map(mins => (
                  <Pressable
                    key={mins}
                    onPress={() => {
                      onSetSleepTimer(mins);
                      setShowSleepPicker(false);
                      onClose();
                    }}
                    style={[styles.sleepChip, sleepMinutes === mins && styles.sleepChipActive]}
                  >
                    <Text style={[styles.sleepChipText, sleepMinutes === mins && styles.sleepChipTextActive]}>
                      {mins}m
                    </Text>
                  </Pressable>
                ))}
                {sleepMinutes !== null && (
                  <Pressable
                    onPress={() => {
                      onSetSleepTimer(null);
                      setShowSleepPicker(false);
                      onClose();
                    }}
                    style={styles.sleepChip}
                  >
                    <Text style={styles.sleepChipText}>Off</Text>
                  </Pressable>
                )}
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
});

export const QueueModal = memo(function QueueModal({
  visible,
  onClose,
  currentTrack,
  queue,
  onSelectTrack,
}: {
  visible: boolean;
  onClose: () => void;
  currentTrack: ExtraTrackItem;
  queue: ExtraTrackItem[];
  onSelectTrack: (item: ExtraTrackItem) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.bottomSheet, styles.queueSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={styles.handleBar} />
          <Text style={styles.queueHeading}>Up next</Text>
          <ScrollView showsVerticalScrollIndicator={false}>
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
                  <Image source={{ uri: item.artworkUrl }} contentFit="cover" style={styles.queueThumb} />
                  <View style={styles.queueMeta}>
                    <Text numberOfLines={1} style={[styles.queueTitle, isCurrent && styles.queueTitleActive]}>
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.queueArtist}>{item.artistName}</Text>
                  </View>
                  {isCurrent && <Ionicons name="musical-notes" size={18} color="#B8F22E" />}
                </Pressable>
              );
            })}
          </ScrollView>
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
  queueHeading: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  queueRowActive: {
    backgroundColor: 'rgba(184, 242, 46, 0.12)',
  },
  queueThumb: {
    width: 44,
    height: 44,
    borderRadius: 7,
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
    color: '#B8F22E',
  },
  queueArtist: {
    color: '#A1A1AA',
    fontSize: 12,
  },
});
