const assert = require('node:assert/strict');
const { searchYouTubeMusicSummary } = require('../dist/checks/youtube/search');

async function checkSearch() {
  const result = await searchYouTubeMusicSummary('Beethoven', AbortSignal.timeout(15000), 'song');
  const tracks = [...result.topTracks, ...result.tracks];
  assert.ok(tracks.some(track => track.videoId && track.title.trim()), 'Search returned no usable song metadata');
}

void checkSearch();
