import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IdleWatch, startIdleTimer } from '../src/idle.js';

const MIN = 60 * 1000;

// US-27: after 30 minutes without any request the page goes to login by itself
test('US-27 the page is idle after 30 minutes without a request', () => {
  let now = 0;
  const w = new IdleWatch(30 * MIN, () => now);
  now = 29 * MIN;
  assert.equal(w.isIdle(), false);
  now = 30 * MIN;
  assert.equal(w.isIdle(), true);
});

test('US-27 any request resets the 30 minutes', () => {
  let now = 0;
  const w = new IdleWatch(30 * MIN, () => now);
  now = 20 * MIN;
  w.touch();
  now = 45 * MIN; // 25 minutes after the last request
  assert.equal(w.isIdle(), false);
  assert.equal(w.msLeft(), 5 * MIN);
});

test('US-27 the timer calls onIdle once, without a click', async () => {
  let now = 0;
  const w = new IdleWatch(30 * MIN, () => now);
  let calls = 0;
  const stop = startIdleTimer(() => { calls++; }, w, 5);
  now = 31 * MIN;
  await new Promise((r) => setTimeout(r, 30));
  stop();
  assert.equal(calls, 1);
});
