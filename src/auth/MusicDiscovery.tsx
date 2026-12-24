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
    id: 'top-100-india',
    name: 'Top 100: India',
    artistName: 'Apple Music Charts',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Features/v4/d6/2e/cc/d62ecccd-11a8-5d53-6f19-aad3b92b2e6f/12075145-610c-45bc-a6cc-1dd6d618b042.png/320x320bb.jpg',
    url: 'https://music.apple.com/in/playlist/top-100-india/pl.c0e98d2423e54c39b3df955c24df3cc5',
  },
  {
    id: 'bollywood-hits',
    name: 'Bollywood Hits',
    artistName: 'Apple Music Hits',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Features/v4/64/dd/10/64dd10c4-dbb2-a7ee-73f9-daacd69f6065/be38bd4c-0918-4a2e-9556-7e770b20c204.png/320x320bb.jpg',
    url: 'https://music.apple.com/in/playlist/bollywood-hits/pl.d60caf02fcce4d7e9788fe01243b7c2c',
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
          `https://rss.marketingtools.apple.com/api/v2/in/music/most-played/10/${type}.json`,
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
      <ChartRow title="Trending songs · India" type="songs" />
      <ChartRow title="Trending albums · India" type="albums" />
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
