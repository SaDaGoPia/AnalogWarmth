import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_TEXT, aggregateStatus, aggregateLevels, statusLine } from '../../popup/status.js';

test('inaccessible and connecting', () => {
  assert.deepEqual(aggregateStatus([], { inaccessible: true }), { status: 'inaccessible', host: '' });
  assert.deepEqual(aggregateStatus([]), { status: 'connecting', host: '' });
});

test('most important frame status wins; host comes from the top frame', () => {
  const frames = [
    { status: 'none', host: 'www.example.com', top: true },
    { status: 'processing', host: 'www.youtube.com', top: false },
  ];
  assert.deepEqual(aggregateStatus(frames), { status: 'processing', host: 'example.com' });
  assert.equal(aggregateStatus([{ status: 'weird', host: 'a' }, { status: 'off', host: 'a' }]).status, 'off');
  assert.equal(aggregateStatus([{ status: 'unsupported', host: 'a' }, { status: 'waiting', host: 'a' }]).status, 'waiting');
});

test('levels are the per-channel max', () => {
  assert.deepEqual(aggregateLevels([{ levels: [0.1, 0.4] }, { levels: [0.3, 0.2] }, {}]), [0.3, 0.4]);
  assert.deepEqual(aggregateLevels([]), [0, 0]);
});

test('status line', () => {
  assert.equal(statusLine({ status: 'processing', host: 'youtube.com' }), `${STATUS_TEXT.processing} · youtube.com`);
  assert.equal(statusLine({ status: 'off', host: 'youtube.com' }), STATUS_TEXT.off);
  assert.equal(statusLine({ status: 'connecting', host: '' }), STATUS_TEXT.connecting);
});

test('inaccessible text fits both internal pages and tabs opened before installing', () => {
  assert.equal(STATUS_TEXT.inaccessible, 'Página no accesible (si acabas de instalar, recarga la pestaña)');
});
