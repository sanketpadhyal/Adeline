const assert = require('node:assert/strict');
const test = require('node:test');
const { mergeWithRemote, buildRemotePayload } = require('../dist/checks/config/merge');
const { MAX_CLOUD_SONGS } = require('../dist/checks/config/types');

const empty = {
  profile: {},
  playedSongsHistory: [],
  playedAlbumsHistory: [],
  likedSongs: [],
  likedAlbums: [],
  searchHistory: [],
  pendingPlayDeltas: {},
  pendingAlbumDeltas: {},
};

test('a newer offline unlike survives cloud sync', () => {
  const local = { ...empty, likedSongs: [{ id: 'a', liked: false, updatedAt: 5 }] };
  const remote = { ...empty, likedSongs: [{ id: 'a', liked: true, updatedAt: 3 }] };
  assert.deepEqual(mergeWithRemote(local, remote).likedSongs, local.likedSongs);
});

test('sync adds only unsynced plays and keeps the newest search spelling', () => {
  const local = {
    ...empty,
    pendingPlayDeltas: { a: 2 },
    playedSongsHistory: [{ id: 'a', playCount: 5, lastPlayedAt: 9 }],
    searchHistory: [{ query: 'Piano', searchedAt: 9 }],
  };
  const remote = {
    ...empty,
    playedSongsHistory: [{ id: 'a', playCount: 4, lastPlayedAt: 7 }],
    searchHistory: [{ query: 'piano', searchedAt: 7 }],
  };
  const merged = mergeWithRemote(local, remote);
  assert.deepEqual(merged.playedSongsHistory, [{ id: 'a', playCount: 6, lastPlayedAt: 9 }]);
  assert.deepEqual(merged.searchHistory, local.searchHistory);
});

test('upload caps history without truncating the local library', () => {
  const playedSongsHistory = Array.from({ length: MAX_CLOUD_SONGS + 1 }, (_, id) => ({ id: String(id) }));
  const upload = buildRemotePayload({ ...empty, playedSongsHistory }, 100);
  assert.deepEqual(upload.playedSongsHistory, playedSongsHistory.slice(0, MAX_CLOUD_SONGS));
  assert.equal(playedSongsHistory.length, MAX_CLOUD_SONGS + 1);
});
