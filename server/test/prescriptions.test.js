import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../support/api-setup.js';

let db, login, medId;
before(async () => {
  ({ db, login } = await setup({ now: new Date('2026-12-17T10:00:00Z') }));
  const m = await db.query(
    `INSERT INTO medicine (barcode, name, active_ingredient, unit_price, requires_prescription)
     VALUES ('8690000000404', 'Test Cipro', 'ciprofloxacin', 140, TRUE) RETURNING id`);
  medId = m.rows[0].id;
});

const base = () => ({
  prescription_number: '2NK4T7P',
  issue_date: '2026-12-16',
  type: 'normal',
  doctor: { name: 'Mehmet', surname: 'Yılmaz', specialty: 'Family medicine' },
  patient: { national_id: '12345678950', name: 'Zeynep', surname: 'Arslan', phone: '0555 111 22 33' },
  items: [{ medicine_id: 0, quantity: 1, dosage: '2 x 1 after meals' }],
});

// US-01 criterion 3: a new doctor or patient can be added from the same screen
test('US-01 a prescription is saved with a new doctor and a new patient', async () => {
  const agent = await login();
  const body = base();
  body.items[0].medicine_id = medId;
  const r = await agent.post('/api/prescriptions').send(body);
  assert.equal(r.status, 201);
  assert.equal(r.body.doctor, 'Mehmet Yılmaz');
  assert.equal(r.body.patient, 'Zeynep Arslan');
  assert.equal(r.body.items.length, 1);

  // the doctor and the patient are now in the lists for the next prescription
  assert.equal((await agent.get('/api/doctors')).body.length, 1);
  assert.equal((await agent.get('/api/patients/12345678950')).status, 200);
});

// US-01 criterion 1: the prescription number must be unique
test('US-01 the same prescription number can\'t be entered twice', async () => {
  const agent = await login();
  const body = base();
  body.items[0].medicine_id = medId;
  body.prescription_number = '2nk4t7p'; // same number, small letters
  const r = await agent.post('/api/prescriptions').send(body);
  assert.equal(r.status, 409);
});

// US-01 criterion 2: it can't be saved without at least one item
test('US-01 a prescription without items is not saved', async () => {
  const agent = await login();
  const body = { ...base(), prescription_number: 'EMPTY01', items: [] };
  const r = await agent.post('/api/prescriptions').send(body);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /at least one item/);
  assert.equal((await agent.get('/api/prescriptions')).body.length, 1);
});

test('US-01 a returning patient is found by national ID, not added again', async () => {
  const agent = await login();
  const doctorId = (await agent.get('/api/doctors')).body[0].id;
  const patient = (await agent.get('/api/patients/12345678950')).body;
  const r = await agent.post('/api/prescriptions').send({
    prescription_number: '3AB9X2K', issue_date: '2026-12-17', type: 'red', doctor_id: doctorId, patient_id: patient.id,
    items: [{ medicine_id: medId, quantity: 2, dosage: '1 x 1' }] });
  assert.equal(r.status, 201);
  assert.equal(r.body.type, 'red');
  const count = await db.query('SELECT count(*)::int AS n FROM patient');
  assert.equal(count.rows[0].n, 1);
});

test('US-01 national ID must be 11 digits', async () => {
  const agent = await login();
  const body = base();
  body.prescription_number = 'BADID01';
  body.items[0].medicine_id = medId;
  body.patient.national_id = '1234';
  assert.equal((await agent.post('/api/prescriptions').send(body)).status, 400);
});
