import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../src/queue.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// US-04: two fast scans must reach the server one after another
test('US-04 the second scan waits until the first one is answered', async () => {
  const queue = createQueue();
  const log = [];
  await Promise.all([
    queue(async () => { log.push('start 1'); await wait(20); log.push('end 1'); }),
    queue(async () => { log.push('start 2'); log.push('end 2'); }),
  ]);
  assert.deepEqual(log, ['start 1', 'end 1', 'start 2', 'end 2']);
});

test('US-04 a scan with an error does not stop the next scan', async () => {
  const queue = createQueue();
  const first = queue(async () => { throw new Error('No medicine'); });
  const second = queue(async () => 'added');
  await assert.rejects(first, /No medicine/);
  assert.equal(await second, 'added');
});
