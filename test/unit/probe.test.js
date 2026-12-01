import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProbe, needsProbe } from '../../content/probe.js';

const PAGE = 'https://example.com';

test('only same-origin http(s) sources without crossOrigin need a probe', () => {
  assert.equal(needsProbe({ currentSrc: 'https://example.com/a.mp3', crossOrigin: null }, PAGE), true);
  assert.equal(needsProbe({ currentSrc: '', src: '/a.mp3', crossOrigin: null }, PAGE), true);
  assert.equal(needsProbe({ currentSrc: 'https://example.com/a.mp3', crossOrigin: 'anonymous' }, PAGE), false);
  assert.equal(needsProbe({ currentSrc: 'blob:https://example.com/1', crossOrigin: null }, PAGE), false);
  assert.equal(needsProbe({ currentSrc: 'data:audio/wav;base64,AA', crossOrigin: null }, PAGE), false);
  assert.equal(needsProbe({ currentSrc: 'https://cdn.other.com/a.mp3', crossOrigin: null }, PAGE), false);
  assert.equal(needsProbe({ currentSrc: '', src: '', crossOrigin: null }, PAGE), false);
});

test('a redirect or a failed request means cross-origin; results are cached per URL', async () => {
  const calls = [];
  const responses = {
    'https://example.com/redirect.mp3': { type: 'opaqueredirect' },
    'https://example.com/plain.mp3': { type: 'basic', status: 200 },
    'https://example.com/no-head.mp3': { type: 'basic', status: 405 },
  };
  const probe = createProbe(async (url, init) => {
    calls.push([url, init]);
    if (!(url in responses)) throw new TypeError('network');
    return responses[url];
  });
  assert.equal(await probe('https://example.com/redirect.mp3'), 'cross-origin');
  assert.equal(await probe('https://example.com/plain.mp3'), 'ok');
  assert.equal(await probe('https://example.com/no-head.mp3'), 'ok');
  assert.equal(await probe('https://example.com/down.mp3'), 'cross-origin');
  assert.equal(await probe('https://example.com/redirect.mp3'), 'cross-origin');
  assert.equal(calls.length, 4);
  assert.deepEqual(calls[0][1], { method: 'HEAD', redirect: 'manual', credentials: 'include' });
});
