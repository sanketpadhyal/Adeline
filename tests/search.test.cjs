const assert = require('node:assert/strict');
const test = require('node:test');
const { searchYouTubeMusicSummary } = require('../dist/checks/youtube/search');
const { subscribeToYouTubeRateLimit } = require('../dist/checks/youtube/notifications');

test('blank queries skip the network and repeated queries share a request', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  await searchYouTubeMusicSummary('   ');
  assert.equal(request.mock.callCount(), 0);
  await Promise.all(['Piano', ' piano '].map(query => searchYouTubeMusicSummary(query)));
  await searchYouTubeMusicSummary('PIANO');
  assert.equal(request.mock.callCount(), 1);
});

test('a rate limit emits one notice and pauses new searches', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }));
  const notify = t.mock.fn();
  t.after(subscribeToYouTubeRateLimit(notify));
  await assert.rejects(searchYouTubeMusicSummary('jazz'), /429/);
  await assert.rejects(searchYouTubeMusicSummary('blues'), /rate-limited/);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(notify.mock.callCount(), 1);
  assert.equal(notify.mock.calls[0].arguments[0].operation, 'search');
});
