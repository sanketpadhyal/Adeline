const assert = require('node:assert/strict');
const test = require('node:test');
const { queueTarget } = require('../dist/checks/player/queueTarget');
const { fetchUpNextQueue } = require('../dist/checks/youtube/queue');
const { resolveAudioStream, reportPlaybackFailure } = require('../dist/checks/youtube/streamResolver');

test('next and previous preserve order and only offline queues wrap', () => {
  assert.equal(queueTarget(1, 1, 3, false, false), 2);
  assert.equal(queueTarget(1, -1, 3, false, false), 0);
  assert.equal(queueTarget(2, 1, 3, false, true), 0);
  assert.equal(queueTarget(2, 1, 3, false, false), 3);
});

test('shuffle skips the active track at both ends of the random range', t => {
  const random = t.mock.method(Math, 'random', () => 0);
  assert.equal(queueTarget(0, 1, 3, true, false), 1);
  random.mock.mockImplementation(() => 0.999);
  assert.equal(queueTarget(2, 1, 3, true, false), 1);
});

test('queue preserves valid tracks and reuses the cached response', async t => {
  const contents = ['a', '', 'b'].map(videoId => ({
    playlistPanelVideoRenderer: { videoId, title: { runs: [{ text: 'Track' }] } },
  }));
  const tabs = [{ tabRenderer: { content: { musicQueueRenderer: { content: { playlistPanelRenderer: { contents } } } } } }];
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    contents: { singleColumnMusicWatchNextResultsRenderer: { tabbedRenderer: { watchNextTabbedResultsRenderer: { tabs } } } },
  }));
  const result = await fetchUpNextQueue('a');
  assert.deepEqual(result.queue.map(track => track.id), ['a', 'b']);
  assert.deepEqual(await fetchUpNextQueue('a'), result);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('simultaneous playback requests share a stream and failures invalidate it', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    playabilityStatus: { status: 'OK' },
    streamingData: { adaptiveFormats: [{ url: 'https://example.invalid/audio', mimeType: 'audio/mp4', itag: 140 }] },
    videoDetails: { lengthSeconds: '180' },
  }));
  const [first, second] = await Promise.all([resolveAudioStream('a'), resolveAudioStream('a')]);
  assert.equal(first.durationSec, 180);
  assert.deepEqual(second, first);
  assert.deepEqual(await resolveAudioStream('a'), first);
  assert.equal(fetchMock.mock.callCount(), 1);
  reportPlaybackFailure('a', first.clientId);
  assert.ok(await resolveAudioStream('a'));
  assert.equal(fetchMock.mock.callCount(), 2);
});

test('rate limiting stops further playback requests during cooldown', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  assert.equal(await resolveAudioStream('b'), null);
  assert.equal(await resolveAudioStream('c'), null);
  assert.equal(fetchMock.mock.callCount(), 1);
});
