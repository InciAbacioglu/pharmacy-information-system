import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../support/api-setup.js';

const clock = { now: new Date('2026-12-15T10:00:00Z') };
let db, login, parolId;

before(async () => {
  ({ db, login } = await setup(clock));
  const m = await db.query(
    `INSERT INTO medicine (barcode, name, active_ingredient, unit_price, min_stock_level)
     VALUES ('8690000000101', 'Test Parol', 'paracetamol', 50, 5) RETURNING id`);
  parolId = m.rows[0].id;
  await db.query(
    `INSERT INTO stock_batch (medicine_id, batch_number, expiry_date, quantity)
     VALUES ($1, 'P1', '2027-09-01', 20)`, [parolId]);
});

// US-04 acceptance criterion 1: each scan adds a line, or raises the quantity
test('US-04 scanning the same barcode twice raises the quantity of the line', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  await agent.post('/api/sale/items').send({ barcode: '8690000000101' });
  const r = await agent.post('/api/sale/items').send({ barcode: '8690000000101' });
  assert.equal(r.status, 200);
  assert.equal(r.body.lines.length, 1);
  assert.equal(r.body.lines[0].quantity, 2);
  assert.equal(r.body.total, 100);
});

test('US-04 an unknown barcode is not added', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  const r = await agent.post('/api/sale/items').send({ barcode: '1111111111111' });
  assert.equal(r.status, 404);
  assert.equal((await agent.get('/api/sale')).body.lines.length, 0);
});

// US-04 acceptance criterion 3: cash or card is chosen before finishing
test('US-04 the sale needs cash or card, then the stock goes down', async () => {
  const agent = await login();
  await agent.post('/api/sale');
  await agent.post('/api/sale/items').send({ barcode: '8690000000101', quantity: 3 });

  assert.equal((await agent.post('/api/sale/payment').send({})).status, 400);
  const paid = await agent.post('/api/sale/payment').send({ payment_method: 'card' });
  assert.equal(paid.status, 201);
  assert.match(paid.body.sale_number, /^S-\d{6}$/);
  assert.equal(paid.body.total_amount, 150);

  const batch = await db.query(`SELECT quantity FROM stock_batch WHERE batch_number = 'P1'`);
  assert.equal(batch.rows[0].quantity, 17);
  assert.equal((await agent.get('/api/sale')).body, null); // the finished sale is closed
});

// US-04 acceptance criterion 2 (and the US-08 criterion we left for Sprint 2)
test('US-04 / US-08 a later price change does not change an old sale', async () => {
  const agent = await login();
  const sales = (await agent.get('/api/sales?date=2026-12-15')).body;
  const before = (await agent.get(`/api/sales/${sales[0].id}`)).body;
  assert.equal(before.lines[0].unit_price_at_sale, 50);

  await agent.put(`/api/medicines/${parolId}`).send({
    barcode: '8690000000101', name: 'Test Parol', active_ingredient: 'paracetamol', unit_price: 65, min_stock_level: 5 });

  const after = (await agent.get(`/api/sales/${sales[0].id}`)).body;
  assert.equal(after.lines[0].unit_price_at_sale, 50);
  assert.equal(after.total_amount, 150);
});

// the US-23 criterion we left for Sprint 2
test('US-23 an old sale still shows the name of a disabled pharmacist', async () => {
  const head = await login('head');
  const normalId = (await head.get('/api/pharmacists')).body.find((p) => p.username === 'normal').id;
  await head.patch(`/api/pharmacists/${normalId}`).send({ active: false });

  const sales = (await head.get('/api/sales?date=2026-12-15')).body;
  assert.equal(sales[0].pharmacist, 'Normal Two');
  await head.patch(`/api/pharmacists/${normalId}`).send({ active: true });
});
