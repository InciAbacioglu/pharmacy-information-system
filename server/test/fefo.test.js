import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { pickBatches, Sale } from '../src/sale.js';
import { setup } from '../support/api-setup.js';

const today = '2026-12-15';
const batches = [
  { id: 1, batch_number: 'LATE', expiry_date: '2028-03-01', quantity: 10 },
  { id: 2, batch_number: 'SOON', expiry_date: '2027-02-01', quantity: 3 },
  { id: 3, batch_number: 'OLD', expiry_date: '2026-12-01', quantity: 5 }, // expired
];

// These were written before pickBatches (test-first, task T-34).

test('US-06 by default the batch with the nearest expiry date is used', () => {
  const p = pickBatches(batches, 2, today);
  assert.deepEqual(p.map((x) => [x.batch.batch_number, x.quantity]), [['SOON', 2]]);
});

test('US-06 if that batch is not enough, the rest comes from the next batch', () => {
  const p = pickBatches(batches, 5, today);
  assert.deepEqual(p.map((x) => [x.batch.batch_number, x.quantity]), [['SOON', 3], ['LATE', 2]]);
});

test('US-06 expired batches are never sold', () => {
  assert.throws(() => pickBatches(batches, 14, today), /only 13 box/);
});

test('US-06 the split shows as a second sale line', () => {
  const med = { id: 7, name: 'X', barcode: '1', unit_price: 10, requires_prescription: false };
  const sale = new Sale().enterItem(med, batches, 5, today);
  assert.equal(sale.lines.length, 2);
  assert.deepEqual(sale.lines.map((l) => l.batch_number), ['SOON', 'LATE']);
});

test('US-06 the batch of a line can be changed by hand', () => {
  const med = { id: 7, name: 'X', barcode: '1', unit_price: 10, requires_prescription: false };
  const sale = new Sale().enterItem(med, batches, 1, today);
  sale.changeBatch(0, 1, batches, today); // the box in my hand is from LATE
  assert.equal(sale.lines[0].batch_number, 'LATE');
  assert.equal(sale.lines[0].manual, true);

  // the next scan still starts from the batch that expires first
  sale.enterItem(med, batches, 1, today);
  assert.deepEqual(sale.lines.map((l) => [l.batch_number, l.quantity]), [['LATE', 1], ['SOON', 1]]);

  assert.throws(() => sale.changeBatch(0, 3, batches, today), /expired/);
});

// the same rule through the API, and the stock goes down per batch
const clock = { now: new Date('2026-12-15T11:00:00Z') };
let db, login;
before(async () => {
  ({ db, login } = await setup(clock));
  const m = await db.query(
    `INSERT INTO medicine (barcode, name, active_ingredient, unit_price) VALUES ('8690000000202', 'Test Nurofen', 'ibuprofen', 80) RETURNING id`);
  await db.query(
    `INSERT INTO stock_batch (medicine_id, batch_number, expiry_date, quantity)
     VALUES ($1, 'N-SOON', '2027-01-20', 2), ($1, 'N-LATE', '2028-01-20', 10)`, [m.rows[0].id]);
});

test('US-06 API: a sale of 3 boxes takes 2 from N-SOON and 1 from N-LATE', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  const r = await agent.post('/api/sale/items').send({ barcode: '8690000000202', quantity: 3 });
  assert.deepEqual(r.body.lines.map((l) => [l.batch_number, l.quantity]), [['N-SOON', 2], ['N-LATE', 1]]);
  assert.equal((await agent.post('/api/sale/payment').send({ payment_method: 'cash' })).status, 201);

  const left = await db.query(`SELECT batch_number, quantity FROM stock_batch ORDER BY expiry_date`);
  assert.deepEqual(left.rows.map((b) => [b.batch_number, b.quantity]), [['N-SOON', 0], ['N-LATE', 9]]);
});

test('US-06 API: change the batch of a line', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  await agent.post('/api/sale/items').send({ barcode: '8690000000202' });
  const ids = await db.query(`SELECT id, batch_number FROM stock_batch`);
  const late = ids.rows.find((b) => b.batch_number === 'N-LATE').id;
  const r = await agent.put('/api/sale/lines/0').send({ batch_id: late });
  assert.equal(r.status, 200);
  assert.equal(r.body.lines[0].batch_number, 'N-LATE');
});
