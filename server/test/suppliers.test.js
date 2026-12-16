import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../support/api-setup.js';

let login;
before(async () => { ({ login } = await setup({ now: new Date('2026-12-15T09:00:00Z') })); });

// US-14: name and phone number are required
test('US-14 a supplier needs a name and a phone number', async () => {
  const agent = await login();
  assert.equal((await agent.post('/api/suppliers').send({ phone: '0232 444 55 66' })).status, 400);
  assert.equal((await agent.post('/api/suppliers').send({ name: 'Selçuk Ecza Deposu' })).status, 400);

  const ok = await agent.post('/api/suppliers')
    .send({ name: 'Selçuk Ecza Deposu', phone: '0232 444 55 66', address: 'Bornova, İzmir' });
  assert.equal(ok.status, 201);

  const list = await agent.get('/api/suppliers');
  assert.equal(list.body.length, 1);
  assert.equal(list.body[0].address, 'Bornova, İzmir');
});

test('US-14 a supplier can be edited', async () => {
  const agent = await login();
  const id = (await agent.get('/api/suppliers')).body[0].id;
  const r = await agent.put(`/api/suppliers/${id}`).send({ name: 'Selçuk Ecza Deposu', phone: '0232 444 55 77' });
  assert.equal(r.status, 200);
  assert.equal(r.body.phone, '0232 444 55 77');
  assert.equal((await agent.put(`/api/suppliers/${id}`).send({ name: '', phone: '1' })).status, 400);
});
