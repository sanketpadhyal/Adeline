import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text, useTheme } from 'react-native-paper';

type MusicCard = {
  id: string;
  name: string;
  artistName: string;
  artworkUrl100: string;
  url: string;
};

type ChartState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; cards: MusicCard[] };

const playlists: MusicCard[] = [
  {
    id: 'top-100-usa',
    name: 'Top 100: USA',
    artistName: 'Apple Music Charts',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Features/v4/5a/2d/d7/5a2dd754-88c1-9de9-766d-a589be23a9c9/1a26f042-49d1-4cc1-aec9-26956c88f1a2.png/320x320bb.jpg',
    url: 'https://music.apple.com/us/playlist/top-100-usa/pl.606afcbb70264d2eb2b51d8dbcfa6a12',
  },
  {
    id: 'todays-hits',
    name: 'Today’s Hits',
    artistName: 'Apple Music Hits',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Features/v4/29/dc/25/29dc2517-59b5-99b7-05e3-0042cc77efe7/f63e275b-4994-4d88-bac8-460856189bb7.png/320x320bb.jpg',
    url: 'https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb',
  },
];

function CardRow({ title, cards }: { title: string; cards: MusicCard[] }) {
  const { colors } = useTheme();
  const [linkError, setLinkError] = useState(false);

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" variant="titleLarge" style={styles.heading}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {cards.map((card) => (
          <Pressable
            key={card.id}
            accessibilityRole="link"
            accessibilityLabel={`${card.name}, ${card.artistName}, opens Apple Music`}
            onPress={() => {
              setLinkError(false);
              void Linking.openURL(card.url).catch(() => setLinkError(true));
            }}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Image
              source={{ uri: card.artworkUrl100 }}
              cachePolicy="memory-disk"
              contentFit="cover"
              style={[styles.cover, { backgroundColor: colors.surfaceVariant }]}
            />
            <Text variant="titleSmall" numberOfLines={1}>{card.name}</Text>
            <Text variant="bodySmall" numberOfLines={1} style={{ color: colors.onSurfaceVariant }}>
              {card.artistName}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {linkError && <Text style={styles.heading} accessibilityLiveRegion="polite">Couldn’t open Apple Music.</Text>}
    </View>
  );
}

function ChartRow({ title, type }: { title: string; type: 'songs' | 'albums' }) {
  const [attempt, setAttempt] = useState(0);
  const [chart, setChart] = useState<ChartState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let active = true;

    async function load() {
      try {
        const response = await fetch(
          `https://rss.marketingtools.apple.com/api/v2/us/music/most-played/10/${type}.json`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error('Chart request failed');
        const data: { feed?: { results?: MusicCard[] } } = await response.json();
        const cards = data.feed?.results;
        if (!Array.isArray(cards) || cards.length === 0) throw new Error('Empty chart');
        if (active) setChart({ status: 'ready', cards });
      } catch {
        if (active) setChart({ status: 'error' });
      } finally {
        clearTimeout(timeout);
      }
    }

    void load();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, type]);

  if (chart.status === 'ready') return <CardRow title={title} cards={chart.cards} />;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" variant="titleLarge" style={styles.heading}>{title}</Text>
      {chart.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel={`Loading ${title.toLowerCase()}`} style={styles.heading} />
      ) : (
        <Button
          style={styles.heading}
          onPress={() => {
            setChart({ status: 'loading' });
            setAttempt((current) => current + 1);
          }}
        >
          Couldn’t load chart. Retry
        </Button>
      )}
    </View>
  );
}

export default function MusicDiscovery() {
  return (
    <View style={styles.discovery}>
      <CardRow title="Featured playlists" cards={playlists} />
      <ChartRow title="Trending songs · US" type="songs" />
      <ChartRow title="Trending albums · US" type="albums" />
    </View>
  );
}

const styles = StyleSheet.create({
  discovery: {
    gap: 24,
    paddingTop: 32,
    paddingBottom: 24,
  },
  section: {
    gap: 12,
  },
  heading: {
    alignSelf: 'flex-start',
    marginHorizontal: 20,
  },
  row: {
    paddingHorizontal: 20,
    gap: 12,
  },
  card: {
    width: 144,
    gap: 4,
  },
  cover: {
    width: 144,
    height: 144,
    borderRadius: 12,
    marginBottom: 4,
  },
  pressed: {
    opacity: 0.72,
  },
});
