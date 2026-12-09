import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysLeft, isCloseToExpiry, summarizeStock, isLowStock } from '../src/stock.js';

const today = '2026-12-01';

test('days left until expiry', () => {
  assert.equal(daysLeft('2026-12-31', today), 30);
  assert.equal(daysLeft('2026-11-30', today), -1);
});

test('a batch within the threshold is close to expiry', () => {
  assert.equal(isCloseToExpiry('2027-02-01', today, 90), true);   // 62 days
  assert.equal(isCloseToExpiry('2027-03-01', today, 90), true);   // exactly 90 days
  assert.equal(isCloseToExpiry('2027-03-02', today, 90), false);  // 91 days
});

test('usable stock leaves out batches close to expiry', () => {
  const s = summarizeStock([
    { batch_number: 'B', expiry_date: '2028-01-01', quantity: 10 },
    { batch_number: 'A', expiry_date: '2027-01-15', quantity: 4 },
    { batch_number: 'C', expiry_date: '2027-06-01', quantity: 6 },
  ], today, 90);
  assert.equal(s.total, 20);
  assert.equal(s.usable, 16);
  // sorted by expiry date (US-11)
  assert.deepEqual(s.batches.map((b) => b.batch_number), ['A', 'C', 'B']);
  assert.equal(s.batches[0].close_to_expiry, true);
});

test('changing the threshold changes usable stock (US-13)', () => {
  const batches = [{ batch_number: 'A', expiry_date: '2027-03-01', quantity: 5 }];
  assert.equal(summarizeStock(batches, today, 90).usable, 0);
  assert.equal(summarizeStock(batches, today, 30).usable, 5);
});

test('low stock means usable stock under the minimum level', () => {
  assert.equal(isLowStock(4, 5), true);
  assert.equal(isLowStock(5, 5), false);
});
