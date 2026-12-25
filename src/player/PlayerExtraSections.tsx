import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ArtistDetails, LyricsData } from '../youtube/playerExtras';

export type ExtraTrackItem = {
  id: string;
  videoId?: string;
  title: string;
  artistName: string;
  artworkUrl: string;
};

function getActiveLyricIndex(lyrics: LyricsData | null, elapsedSec: number): number {
  if (!lyrics || lyrics.timed.length === 0) return 0;
  const ms = elapsedSec * 1000;
  let active = 0;
  for (let i = 0; i < lyrics.timed.length; i++) {
    if (lyrics.timed[i].timeMs <= ms) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export const PlayerExtraSections = memo(function PlayerExtraSections({
  track,
  lyrics,
  artist,
  queue,
  elapsed,
  onOpenLyrics,
  onSelectTrack,
}: {
  track: ExtraTrackItem;
  lyrics: LyricsData | null;
  artist: ArtistDetails | null;
  queue: ExtraTrackItem[];
  elapsed: number;
  onOpenLyrics: () => void;
  onSelectTrack: (item: ExtraTrackItem) => void;
}) {
  const [followedArtists, setFollowedArtists] = useState<Record<string, boolean>>({});
  const [bioExpanded, setBioExpanded] = useState(false);

  const creditsList = useMemo(() => {
    const names = track.artistName
      .split(/[,&•]/)
      .map(s => s.trim())
      .filter(Boolean);
    return Array.from(new Set(names)).slice(0, 4);
  }, [track.artistName]);

  const exploreItems = useMemo(() => {
    const fromArtist: ExtraTrackItem[] = (artist?.songs ?? []).map(s => ({
      id: s.id,
      videoId: s.videoId,
      title: s.name,
      artistName: s.artistName,
      artworkUrl: s.artworkUrl,
    }));
    const combined = [...fromArtist, ...queue];
    const seen = new Set<string>([track.id, track.videoId ?? '']);
    const result: ExtraTrackItem[] = [];
    for (const item of combined) {
      const key = item.videoId || item.id;
      if (!seen.has(key) && item.artworkUrl) {
        seen.add(key);
        result.push(item);
      }
      if (result.length >= 10) break;
    }
    return result;
  }, [artist?.songs, queue, track.id, track.videoId]);

  const activeIdx = getActiveLyricIndex(lyrics, elapsed);
  const previewLines = useMemo(() => {
    if (!lyrics || lyrics.lines.length === 0) return [];
    const start = Math.max(0, activeIdx - 1);
    return lyrics.lines.slice(start, start + 4);
  }, [lyrics, activeIdx]);

  const toggleFollow = (name: string) => {
    setFollowedArtists(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const primaryArtistName = creditsList[0] || artist?.name || track.artistName;
  const primaryFollowed = Boolean(followedArtists[primaryArtistName]);

  return (
    <View style={styles.wrap}>
      {previewLines.length > 0 && (
        <View style={styles.lyricsCard}>
          <View style={styles.cardTopRow}>
            <Text style={styles.lyricsHeading}>Lyrics preview</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open full lyrics"
              onPress={onOpenLyrics}
              style={styles.translateBadge}
            >
              <MaterialIcons name="translate" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.lyricsLinesWrap}>
            {previewLines.map((line, i) => {
              const isHighlighted = lyrics?.timed.length ? (Math.max(0, activeIdx - 1) + i === activeIdx) : i === 0;
              return (
                <Text
                  key={`${i}-${line.slice(0, 12)}`}
                  numberOfLines={2}
                  style={[styles.lyricLine, isHighlighted && styles.lyricLineActive]}
                >
                  {line}
                </Text>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show lyrics"
            onPress={onOpenLyrics}
            android_ripple={{ color: 'rgba(0,0,0,0.14)', borderless: false, foreground: true }}
            style={styles.showLyricsBtn}
          >
            <Text style={styles.showLyricsText}>Show lyrics</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.surfaceCard}>
        {(artist?.photoUrl || track.artworkUrl) ? (
          <View style={styles.artistHeroWrap}>
            <Image
              source={{ uri: artist?.photoUrl || track.artworkUrl }}
              contentFit="cover"
              cachePolicy="memory-disk"
              style={styles.artistHeroImg}
            />
            <View style={styles.artistHeroScrim} />
            <Text style={styles.aboutOverline}>About the artist</Text>
          </View>
        ) : null}

        <View style={styles.artistBody}>
          <View style={styles.artistMetaRow}>
            <View style={styles.artistTitleCol}>
              <View style={styles.artistNameRow}>
                <Text numberOfLines={1} style={styles.artistTitle}>
                  {artist?.name || primaryArtistName}
                </Text>
                <MaterialIcons name="verified" size={18} color="#3B82F6" />
              </View>
              {artist?.subscribers ? (
                <Text style={styles.artistSubs}>{artist.subscribers}</Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => toggleFollow(primaryArtistName)}
              style={[styles.followPill, primaryFollowed && styles.followPillActive]}
            >
              <Text style={[styles.followText, primaryFollowed && styles.followTextActive]}>
                {primaryFollowed ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          </View>

          {artist?.description ? (
            <Pressable onPress={() => setBioExpanded(prev => !prev)}>
              <Text numberOfLines={bioExpanded ? undefined : 3} style={styles.artistBio}>
                {artist.description}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.surfaceCard}>
        <View style={styles.cardBodyPad}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Credits</Text>
            <Text style={styles.cardAction}>Show all</Text>
          </View>
          {creditsList.map((person, index) => {
            const isFollowing = Boolean(followedArtists[person]);
            return (
              <View key={person} style={styles.creditRow}>
                <View style={styles.creditMeta}>
                  <Text numberOfLines={1} style={styles.creditName}>{person}</Text>
                  <Text numberOfLines={1} style={styles.creditRole}>
                    {index === 0 ? 'Main Artist • Vocalist' : 'Featured Artist • Composer'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleFollow(person)}
                  style={[styles.followPill, isFollowing && styles.followPillActive]}
                >
                  <Text style={[styles.followText, isFollowing && styles.followTextActive]}>
                    {isFollowing ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      {exploreItems.length > 0 && (
        <View style={styles.surfaceCard}>
          <View style={styles.cardBodyPad}>
            <Text style={styles.cardTitle}>Explore {primaryArtistName}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.exploreList}
            >
              {exploreItems.map(item => (
                <Pressable
                  key={item.id}
                  onPress={() => onSelectTrack(item)}
                  style={styles.exploreTile}
                >
                  <Image
                    source={{ uri: item.artworkUrl }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.exploreImg}
                  />
                  <View style={styles.exploreScrim} />
                  <View style={styles.exploreTextWrap}>
                    <Text numberOfLines={2} style={styles.exploreTitle}>{item.title}</Text>
                    <Text numberOfLines={1} style={styles.exploreSub}>{item.artistName}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    marginTop: 22,
    gap: 16,
  },
  lyricsCard: {
    backgroundColor: '#0B3E41',
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lyricsHeading: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  translateBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsLinesWrap: {
    gap: 8,
  },
  lyricLine: {
    color: 'rgba(255, 255, 255, 0.56)',
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 26,
  },
  lyricLineActive: {
    color: '#FFFFFF',
  },
  showLyricsBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 9,
    overflow: 'hidden',
  },
  showLyricsText: {
    color: '#0A0A0A',
    fontSize: 13,
    fontWeight: '700',
  },
  surfaceCard: {
    backgroundColor: '#16161A',
    borderRadius: 20,
    overflow: 'hidden',
  },
  artistHeroWrap: {
    height: 200,
    position: 'relative',
  },
  artistHeroImg: {
    width: '100%',
    height: '100%',
  },
  artistHeroScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  aboutOverline: {
    position: 'absolute',
    top: 14,
    left: 16,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  artistBody: {
    padding: 16,
    gap: 12,
  },
  artistMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  artistTitleCol: {
    flex: 1,
    gap: 3,
  },
  artistNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  artistTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    flexShrink: 1,
  },
  artistSubs: {
    color: '#A1A1AA',
    fontSize: 13,
    fontWeight: '500',
  },
  followPill: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  followPillActive: {
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  followText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  followTextActive: {
    color: '#FFFFFF',
  },
  artistBio: {
    color: '#A1A1AA',
    fontSize: 13,
    lineHeight: 19,
  },
  cardBodyPad: {
    padding: 16,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  cardAction: {
    color: '#B8F22E',
    fontSize: 13,
    fontWeight: '600',
  },
  creditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  creditMeta: {
    flex: 1,
    gap: 2,
  },
  creditName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  creditRole: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  exploreList: {
    gap: 10,
  },
  exploreTile: {
    width: 112,
    height: 156,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#222228',
    position: 'relative',
  },
  exploreImg: {
    width: '100%',
    height: '100%',
  },
  exploreScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.36)',
  },
  exploreTextWrap: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    gap: 2,
  },
  exploreTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  exploreSub: {
    color: '#D4D4D8',
    fontSize: 10,
  },
});
