import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureCheck } from '../../content/capturable.js';

const PAGE = 'https://www.youtube.com';

test('blob and data sources are capturable', () => {
  assert.equal(captureCheck({ currentSrc: 'blob:https://www.youtube.com/0f9e', crossOrigin: null }, PAGE), 'ok');
  assert.equal(captureCheck({ currentSrc: 'data:audio/wav;base64,AAAA', crossOrigin: null }, PAGE), 'ok');
});

test('same-origin sources are capturable, including relative URLs', () => {
  assert.equal(captureCheck({ currentSrc: 'https://www.youtube.com/a.mp3', crossOrigin: null }, PAGE), 'ok');
  assert.equal(captureCheck({ currentSrc: '', src: '/a.mp3', crossOrigin: null }, PAGE), 'ok');
});

test('cross-origin sources need a crossOrigin attribute', () => {
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3', crossOrigin: null }, PAGE), 'cross-origin');
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3' }, PAGE), 'cross-origin');
  assert.equal(captureCheck({ currentSrc: 'https://cdn.other.com/a.mp3', crossOrigin: 'anonymous' }, PAGE), 'ok');
});

test('no source yet', () => {
  assert.equal(captureCheck({ currentSrc: '', src: '', crossOrigin: null }, PAGE), 'no-source');
});

test('media with EME keys (DRM) is protected, whatever its source', () => {
  const mediaKeys = {};
  assert.equal(captureCheck({ currentSrc: 'blob:https://www.youtube.com/0f9e', crossOrigin: null, mediaKeys }, PAGE), 'protected');
  assert.equal(captureCheck({ currentSrc: '', src: '', crossOrigin: null, mediaKeys }, PAGE), 'protected');
  assert.equal(captureCheck({ currentSrc: 'blob:https://www.youtube.com/0f9e', crossOrigin: null, mediaKeys: null }, PAGE), 'ok');
});
