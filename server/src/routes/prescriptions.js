// US-01: enter a prescription with its number, type, doctor, patient and items.
// Rules: the number is unique, at least one item, and a new doctor or patient
// can be added from the same screen (they are saved together with the prescription).

const TYPES = ['normal', 'red', 'green'];

export function checkPrescription(body, today) {
  const errors = [];
  const p = {
    prescription_number: String(body.prescription_number ?? '').trim().toUpperCase(),
    issue_date: String(body.issue_date ?? ''),
    type: String(body.type ?? 'normal'),
    doctor_id: body.doctor_id ? Number(body.doctor_id) : null,
    doctor: body.doctor || null,
    patient_id: body.patient_id ? Number(body.patient_id) : null,
    patient: body.patient || null,
    items: Array.isArray(body.items) ? body.items : [],
  };
  if (!p.prescription_number) errors.push('Prescription number is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.issue_date) || Number.isNaN(Date.parse(p.issue_date))) errors.push('Issue date is not valid.');
  else if (p.issue_date > today) errors.push('Issue date can\'t be in the future.');
  if (!TYPES.includes(p.type)) errors.push('Type must be normal, red or green.');

  if (!p.doctor_id) {
    if (!p.doctor?.name?.trim() || !p.doctor?.surname?.trim()) errors.push('Choose a doctor or enter the name and surname of a new one.');
  }
  if (!p.patient_id) {
    if (!/^[1-9]\d{10}$/.test(String(p.patient?.national_id ?? ''))) errors.push('National ID must be 11 digits.');
    if (!p.patient?.name?.trim() || !p.patient?.surname?.trim()) errors.push('Enter the name and surname of the patient.');
  }

  if (p.items.length === 0) errors.push('A prescription needs at least one item.');
  p.items.forEach((it, i) => {
    if (!Number.isInteger(Number(it.medicine_id))) errors.push(`Item ${i + 1}: choose a medicine.`);
    if (!Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0) errors.push(`Item ${i + 1}: quantity must be above zero.`);
    if (!String(it.dosage ?? '').trim()) errors.push(`Item ${i + 1}: dosage is required.`);
  });
  return { p, errors };
}

export function prescriptionRoutes(app, { db, wrap, requireLogin, today }) {
  app.get('/api/doctors', requireLogin, wrap(async (req, res) => {
    const r = await db.query('SELECT * FROM doctor ORDER BY surname, name');
    res.json(r.rows);
  }));

  app.get('/api/patients/:nationalId', requireLogin, wrap(async (req, res) => {
    const r = await db.query('SELECT * FROM patient WHERE national_id = $1', [req.params.nationalId]);
    if (!r.rows[0]) return res.status(404).json({ error: 'No patient with this national ID yet.' });
    res.json(r.rows[0]);
  }));

  app.post('/api/prescriptions', requireLogin, wrap(async (req, res) => {
    const { p, errors } = checkPrescription(req.body || {}, today());
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });

    const dup = await db.query('SELECT id FROM prescription WHERE prescription_number = $1', [p.prescription_number]);
    if (dup.rows.length) return res.status(409).json({ error: 'A prescription with this number was already entered.' });

    const ids = p.items.map((it) => Number(it.medicine_id));
    const meds = await db.query('SELECT id FROM medicine WHERE id = ANY($1::int[])', [ids]);
    if (new Set(meds.rows.map((m) => m.id)).size !== new Set(ids).size) {
      return res.status(400).json({ error: 'One of the medicines was not found.' });
    }

    const saved = await db.transaction(async (tx) => {
      let doctorId = p.doctor_id;
      if (!doctorId) {
        const d = await tx.query('INSERT INTO doctor (name, surname, specialty) VALUES ($1,$2,$3) RETURNING id',
          [p.doctor.name.trim(), p.doctor.surname.trim(), String(p.doctor.specialty ?? '').trim()]);
        doctorId = d.rows[0].id;
      }
      let patientId = p.patient_id;
      if (!patientId) {
        // a patient who came before is found by the national ID, not added twice
        const old = await tx.query('SELECT id FROM patient WHERE national_id = $1', [p.patient.national_id]);
        patientId = old.rows[0]?.id ?? (await tx.query(
          'INSERT INTO patient (national_id, name, surname, phone) VALUES ($1,$2,$3,$4) RETURNING id',
          [p.patient.national_id, p.patient.name.trim(), p.patient.surname.trim(), String(p.patient.phone ?? '').trim()])).rows[0].id;
      }
      const r = await tx.query(
        `INSERT INTO prescription (prescription_number, issue_date, type, doctor_id, patient_id, entered_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [p.prescription_number, p.issue_date, p.type, doctorId, patientId, req.session.user.id]);
      for (const it of p.items) {
        await tx.query('INSERT INTO prescription_item (prescription_id, medicine_id, quantity, dosage) VALUES ($1,$2,$3,$4)',
          [r.rows[0].id, Number(it.medicine_id), Number(it.quantity), String(it.dosage).trim()]);
      }
      return r.rows[0].id;
    });
    res.status(201).json(await load(saved));
  }));

  async function load(id) {
    const r = await db.query(
      `SELECT pr.id, pr.prescription_number, to_char(pr.issue_date, 'YYYY-MM-DD') AS issue_date, pr.type,
              d.name || ' ' || d.surname AS doctor, d.specialty,
              pa.national_id, pa.name || ' ' || pa.surname AS patient
       FROM prescription pr JOIN doctor d ON d.id = pr.doctor_id JOIN patient pa ON pa.id = pr.patient_id
       WHERE pr.id = $1`, [id]);
    if (!r.rows[0]) return null;
    const items = await db.query(
      `SELECT pi.quantity, pi.dosage, m.id AS medicine_id, m.name
       FROM prescription_item pi JOIN medicine m ON m.id = pi.medicine_id WHERE pi.prescription_id = $1 ORDER BY pi.id`, [id]);
    return { ...r.rows[0], items: items.rows };
  }

  app.get('/api/prescriptions', requireLogin, wrap(async (req, res) => {
    const r = await db.query(
      `SELECT pr.id, pr.prescription_number, to_char(pr.issue_date, 'YYYY-MM-DD') AS issue_date, pr.type,
              d.name || ' ' || d.surname AS doctor, pa.name || ' ' || pa.surname AS patient,
              (SELECT count(*)::int FROM prescription_item pi WHERE pi.prescription_id = pr.id) AS item_count
       FROM prescription pr JOIN doctor d ON d.id = pr.doctor_id JOIN patient pa ON pa.id = pr.patient_id
       ORDER BY pr.entered_at DESC, pr.id DESC LIMIT 100`);
    res.json(r.rows);
  }));

  app.get('/api/prescriptions/:id', requireLogin, wrap(async (req, res) => {
    const p = await load(Number(req.params.id));
    if (!p) return res.status(404).json({ error: 'Prescription not found.' });
    res.json(p);
  }));
}
