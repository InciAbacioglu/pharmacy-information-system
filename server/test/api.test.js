import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createDb } from '../src/db.js';
import { createApp } from '../src/app.js';

let clock = new Date('2026-12-01T09:00:00Z');
let app;

before(async () => {
  const db = await createDb(); // in-memory
  const hash = await bcrypt.hash('secret123', 4);
  await db.query(
    `INSERT INTO pharmacist (name, surname, diploma_number, username, password_hash, role)
     VALUES ('Head','One','D1','head',$1,'head'), ('Normal','Two','D2','normal',$1,'pharmacist'),
            ('Lock','Three','D3','lockme',$1,'pharmacist')`, [hash]);
  app = createApp(db, { now: () => clock, sessionSecret: 'test' });
});

async function login(username) {
  const agent = request.agent(app);
  const r = await agent.post('/api/login').send({ username, password: 'secret123' });
  assert.equal(r.status, 200);
  return agent;
}

const aspirin = {
  barcode: '8690000000011', name: 'Test Aspirin', active_ingredient: 'acetylsalicylic acid',
  unit_price: 40, min_stock_level: 10, requires_prescription: false,
};

// ---- US-22 ----

test('pages need login', async () => {
  const r = await request(app).get('/api/medicines');
  assert.equal(r.status, 401);
});

test('account waits 5 minutes after 5 wrong passwords', async () => {
  for (let i = 1; i <= 4; i++) {
    const r = await request(app).post('/api/login').send({ username: 'lockme', password: 'wrong' });
    assert.equal(r.status, 401);
  }
  const fifth = await request(app).post('/api/login').send({ username: 'lockme', password: 'wrong' });
  assert.equal(fifth.status, 423);

  // even the right password doesn't work while locked
  const right = await request(app).post('/api/login').send({ username: 'lockme', password: 'secret123' });
  assert.equal(right.status, 423);

  clock = new Date(clock.getTime() + 6 * 60000); // 6 minutes later
  const later = await request(app).post('/api/login').send({ username: 'lockme', password: 'secret123' });
  assert.equal(later.status, 200);
  clock = new Date('2026-12-01T09:00:00Z');
});

// ---- US-08 ----

test('add a medicine, barcode must be unique', async () => {
  const agent = await login('normal');
  const r = await agent.post('/api/medicines').send(aspirin);
  assert.equal(r.status, 201);
  const again = await agent.post('/api/medicines').send({ ...aspirin, name: 'Copy' });
  assert.equal(again.status, 409);
});

test('price must be more than zero', async () => {
  const agent = await login('normal');
  const r = await agent.post('/api/medicines').send({ ...aspirin, barcode: '8690000000028', unit_price: 0 });
  assert.equal(r.status, 400);
});

// ---- US-10 / US-11 ----

test('receive batches and see total and usable stock', async () => {
  const agent = await login('normal');
  const list = await agent.get('/api/medicines?q=Test Aspirin');
  const id = list.body[0].id;

  assert.equal((await agent.post(`/api/medicines/${id}/batches`)
    .send({ batch_number: 'A1', expiry_date: '2027-01-10', quantity: 5 })).status, 201);   // close to expiry
  assert.equal((await agent.post(`/api/medicines/${id}/batches`)
    .send({ batch_number: 'A2', expiry_date: '2028-05-01', quantity: 8 })).status, 201);

  const m = await agent.get(`/api/medicines/${id}`);
  assert.equal(m.body.total_stock, 13);
  assert.equal(m.body.usable_stock, 8);
  assert.equal(m.body.low_stock, true); // 8 < 10
  assert.equal(m.body.batches[0].batch_number, 'A1');
});

test('expired or repeated batches are refused', async () => {
  const agent = await login('normal');
  const id = (await agent.get('/api/medicines?q=Test Aspirin')).body[0].id;
  const expired = await agent.post(`/api/medicines/${id}/batches`)
    .send({ batch_number: 'OLD', expiry_date: '2026-11-01', quantity: 3 });
  assert.equal(expired.status, 400);
  const repeated = await agent.post(`/api/medicines/${id}/batches`)
    .send({ batch_number: 'A2', expiry_date: '2028-05-01', quantity: 3 });
  assert.equal(repeated.status, 409);
});

// ---- US-09 ----

test('search by active ingredient and by barcode', async () => {
  const agent = await login('normal');
  assert.equal((await agent.get('/api/medicines?q=salicylic')).body.length, 1);
  assert.equal((await agent.get('/api/medicines?q=869000000001')).body.length, 1);
});

// ---- US-13 ----

test('only the head pharmacist changes the expiry setting', async () => {
  const normal = await login('normal');
  assert.equal((await normal.put('/api/settings').send({ close_to_expiry_days: 30 })).status, 403);

  const head = await login('head');
  assert.equal((await head.put('/api/settings').send({ close_to_expiry_days: 30 })).status, 200);
  const id = (await head.get('/api/medicines?q=Test Aspirin')).body[0].id;
  const m = await head.get(`/api/medicines/${id}`);
  assert.equal(m.body.usable_stock, 13); // A1 is not close anymore with 30 days
  await head.put('/api/settings').send({ close_to_expiry_days: 90 });
});

// ---- US-23 ----

test('head pharmacist adds and disables an account', async () => {
  const head = await login('head');
  const r = await head.post('/api/pharmacists').send({
    name: 'New', surname: 'Person', diploma_number: 'D9', username: 'newone', password: 'password99' });
  assert.equal(r.status, 201);

  assert.equal((await request(app).post('/api/login').send({ username: 'newone', password: 'password99' })).status, 200);
  await head.patch(`/api/pharmacists/${r.body.id}`).send({ active: false });
  assert.equal((await request(app).post('/api/login').send({ username: 'newone', password: 'password99' })).status, 403);
});
