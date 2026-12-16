// US-14: list of suppliers (ecza deposu). Name and phone number are required.

function checkSupplier(body) {
  const s = {
    name: String(body.name ?? '').trim(),
    phone: String(body.phone ?? '').trim(),
    address: String(body.address ?? '').trim(),
  };
  const errors = [];
  if (!s.name) errors.push('Name is required.');
  if (!s.phone) errors.push('Phone number is required.');
  else if (!/^[0-9 +()-]{7,20}$/.test(s.phone)) errors.push('Phone number is not valid.');
  return { s, errors };
}

export function supplierRoutes(app, { db, wrap, requireLogin }) {
  app.get('/api/suppliers', requireLogin, wrap(async (req, res) => {
    const r = await db.query('SELECT * FROM supplier ORDER BY name');
    res.json(r.rows);
  }));

  app.post('/api/suppliers', requireLogin, wrap(async (req, res) => {
    const { s, errors } = checkSupplier(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const r = await db.query(
      'INSERT INTO supplier (name, phone, address) VALUES ($1,$2,$3) RETURNING *', [s.name, s.phone, s.address]);
    res.status(201).json(r.rows[0]);
  }));

  app.put('/api/suppliers/:id', requireLogin, wrap(async (req, res) => {
    const { s, errors } = checkSupplier(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const r = await db.query(
      'UPDATE supplier SET name=$1, phone=$2, address=$3 WHERE id=$4 RETURNING *',
      [s.name, s.phone, s.address, Number(req.params.id)]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Supplier not found.' });
    res.json(r.rows[0]);
  }));
}
