import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../support/api-setup.js';

let db, login;
before(async () => {
  ({ db, login } = await setup({ now: new Date('2026-12-16T10:00:00Z') }));
  const m = await db.query(
    `INSERT INTO medicine (barcode, name, active_ingredient, unit_price, requires_prescription)
     VALUES ('8690000000303', 'Test Augmentin', 'amoxicillin + clavulanic acid', 170, TRUE) RETURNING id`);
  await db.query(
    `INSERT INTO stock_batch (medicine_id, batch_number, expiry_date, quantity) VALUES ($1, 'A1', '2028-01-01', 10)`,
    [m.rows[0].id]);
});

// US-07: the system shows a message and does not add the line
test('US-07 a prescription-only medicine is not added to a sale without a prescription', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  const r = await agent.post('/api/sale/items').send({ barcode: '8690000000303' });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /needs a prescription/);
  assert.equal((await agent.get('/api/sale')).body.lines.length, 0);
});
