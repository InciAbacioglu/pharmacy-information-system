import express from 'express';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import { summarizeStock, isLowStock } from './stock.js';
import { supplierRoutes } from './routes/suppliers.js';
import { salesRoutes } from './routes/sales.js';
import { prescriptionRoutes } from './routes/prescriptions.js';

const MAX_WRONG = 5;               // US-22: 5 wrong passwords...
const LOCK_MINUTES = 5;            // ...and the account waits 5 minutes
const IDLE_MINUTES = 30;           // US-22: session closes after 30 min without use

export function createApp(db, options = {}) {
  const now = options.now || (() => new Date());
  const today = () => now().toISOString().slice(0, 10);

  const app = express();
  app.use(express.json());
  app.use(session({
    secret: options.sessionSecret || process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    rolling: true, // every request resets the 30 minutes
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: IDLE_MINUTES * 60 * 1000 },
  }));

  const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

  function requireLogin(req, res, next) {
    if (!req.session.user) return res.status(401).json({ error: 'Please log in.' });
    next();
  }
  function requireHead(req, res, next) {
    if (req.session.user?.role !== 'head') {
      return res.status(403).json({ error: 'Only the head pharmacist can do this.' });
    }
    next();
  }

  async function getCloseDays() {
    const r = await db.query(`SELECT value FROM setting WHERE key = 'close_to_expiry_days'`);
    return Number(r.rows[0]?.value ?? 90);
  }

  // ---------- US-22 login ----------

  app.post('/api/login', wrap(async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });

    const r = await db.query('SELECT * FROM pharmacist WHERE username = $1', [username.trim().toLowerCase()]);
    const user = r.rows[0];
    if (!user) return res.status(401).json({ error: 'Wrong username or password.' });
    if (!user.active) return res.status(403).json({ error: 'This account is disabled.' });

    if (user.locked_until && new Date(user.locked_until) > now()) {
      const min = Math.ceil((new Date(user.locked_until) - now()) / 60000);
      return res.status(423).json({ error: `Too many wrong passwords. Try again in ${min} minute(s).` });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      const attempts = user.failed_attempts + 1;
      if (attempts >= MAX_WRONG) {
        const until = new Date(now().getTime() + LOCK_MINUTES * 60000);
        await db.query('UPDATE pharmacist SET failed_attempts = 0, locked_until = $1 WHERE id = $2', [until, user.id]);
        return res.status(423).json({ error: `Too many wrong passwords. Try again in ${LOCK_MINUTES} minutes.` });
      }
      await db.query('UPDATE pharmacist SET failed_attempts = $1 WHERE id = $2', [attempts, user.id]);
      return res.status(401).json({ error: 'Wrong username or password.' });
    }

    await db.query('UPDATE pharmacist SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [user.id]);
    req.session.user = { id: user.id, name: `${user.name} ${user.surname}`, role: user.role };
    res.json(req.session.user);
  }));

  app.post('/api/logout', (req, res) => {
    req.session.destroy(() => res.json({ ok: true }));
  });

  app.get('/api/me', requireLogin, (req, res) => res.json(req.session.user));

  // ---------- US-08 / US-09 medicines ----------

  function checkMedicine(body) {
    const errors = [];
    const m = {
      barcode: String(body.barcode ?? '').trim(),
      name: String(body.name ?? '').trim(),
      active_ingredient: String(body.active_ingredient ?? '').trim(),
      unit_price: Number(body.unit_price),
      min_stock_level: Number(body.min_stock_level ?? 0),
      requires_prescription: Boolean(body.requires_prescription),
    };
    if (!/^\d{8,14}$/.test(m.barcode)) errors.push('Barcode must be 8 to 14 digits.');
    if (!m.name) errors.push('Name is required.');
    if (!m.active_ingredient) errors.push('Active ingredient is required.');
    if (!(m.unit_price > 0)) errors.push('Unit price must be more than zero.');
    if (!Number.isInteger(m.min_stock_level) || m.min_stock_level < 0) errors.push('Minimum stock level must be 0 or more.');
    return { m, errors };
  }

  async function withStock(medicines) {
    if (medicines.length === 0) return [];
    const days = await getCloseDays();
    const ids = medicines.map((m) => m.id);
    const b = await db.query(
      `SELECT id, medicine_id, batch_number, to_char(expiry_date, 'YYYY-MM-DD') AS expiry_date, quantity
       FROM stock_batch WHERE medicine_id = ANY($1::int[]) AND quantity > 0`, [ids]);
    return medicines.map((m) => {
      const s = summarizeStock(b.rows.filter((x) => x.medicine_id === m.id), today(), days);
      return { ...m, unit_price: Number(m.unit_price), total_stock: s.total, usable_stock: s.usable,
        low_stock: isLowStock(s.usable, m.min_stock_level) };
    });
  }

  app.get('/api/medicines', requireLogin, wrap(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    let r;
    if (q) {
      r = await db.query(
        `SELECT * FROM medicine
         WHERE name ILIKE $1 OR active_ingredient ILIKE $1 OR barcode LIKE $2
         ORDER BY name LIMIT 50`, [`%${q}%`, `${q}%`]);
    } else {
      r = await db.query('SELECT * FROM medicine ORDER BY name');
    }
    res.json(await withStock(r.rows));
  }));

  app.get('/api/medicines/:id', requireLogin, wrap(async (req, res) => {
    const r = await db.query('SELECT * FROM medicine WHERE id = $1', [Number(req.params.id)]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Medicine not found.' });
    const days = await getCloseDays();
    const b = await db.query(
      `SELECT id, batch_number, to_char(expiry_date, 'YYYY-MM-DD') AS expiry_date, quantity
       FROM stock_batch WHERE medicine_id = $1 AND quantity > 0`, [r.rows[0].id]);
    const s = summarizeStock(b.rows, today(), days);
    const m = r.rows[0];
    res.json({ ...m, unit_price: Number(m.unit_price), total_stock: s.total, usable_stock: s.usable,
      low_stock: isLowStock(s.usable, m.min_stock_level), close_to_expiry_days: days, batches: s.batches });
  }));

  async function saveMedicine(req, res, id) {
    const { m, errors } = checkMedicine(req.body || {});
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const dup = await db.query('SELECT id FROM medicine WHERE barcode = $1 AND id <> $2', [m.barcode, id ?? 0]);
    if (dup.rows.length) return res.status(409).json({ error: 'Another medicine already has this barcode.' });

    const values = [m.barcode, m.name, m.active_ingredient, m.unit_price, m.min_stock_level, m.requires_prescription];
    let r;
    if (id) {
      r = await db.query(
        `UPDATE medicine SET barcode=$1, name=$2, active_ingredient=$3, unit_price=$4,
         min_stock_level=$5, requires_prescription=$6 WHERE id=$7 RETURNING *`, [...values, id]);
      if (!r.rows[0]) return res.status(404).json({ error: 'Medicine not found.' });
    } else {
      r = await db.query(
        `INSERT INTO medicine (barcode, name, active_ingredient, unit_price, min_stock_level, requires_prescription)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, values);
    }
    res.status(id ? 200 : 201).json({ ...r.rows[0], unit_price: Number(r.rows[0].unit_price) });
  }

  app.post('/api/medicines', requireLogin, wrap((req, res) => saveMedicine(req, res)));
  app.put('/api/medicines/:id', requireLogin, wrap((req, res) => saveMedicine(req, res, Number(req.params.id))));

  // ---------- US-10 receive a stock batch ----------

  app.post('/api/medicines/:id/batches', requireLogin, wrap(async (req, res) => {
    const medicineId = Number(req.params.id);
    const med = await db.query('SELECT id FROM medicine WHERE id = $1', [medicineId]);
    if (!med.rows[0]) return res.status(404).json({ error: 'Medicine not found.' });

    const batchNumber = String(req.body?.batch_number ?? '').trim();
    const expiry = String(req.body?.expiry_date ?? '');
    const quantity = Number(req.body?.quantity);

    if (!batchNumber) return res.status(400).json({ error: 'Batch number is required.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || Number.isNaN(Date.parse(expiry))) {
      return res.status(400).json({ error: 'Expiry date is not valid.' });
    }
    if (expiry < today()) return res.status(400).json({ error: 'This batch is already expired and can\'t be entered.' });
    if (!Number.isInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'Quantity must be a whole number above zero.' });

    const dup = await db.query('SELECT id FROM stock_batch WHERE medicine_id = $1 AND batch_number = $2', [medicineId, batchNumber]);
    if (dup.rows.length) return res.status(409).json({ error: 'This batch number was already entered for this medicine.' });

    const r = await db.query(
      `INSERT INTO stock_batch (medicine_id, batch_number, expiry_date, quantity, received_by)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, batch_number, to_char(expiry_date, 'YYYY-MM-DD') AS expiry_date, quantity`,
      [medicineId, batchNumber, expiry, quantity, req.session.user.id]);
    res.status(201).json(r.rows[0]);
  }));

  // ---------- US-13 close-to-expiry setting ----------

  app.get('/api/settings', requireLogin, wrap(async (req, res) => {
    res.json({ close_to_expiry_days: await getCloseDays() });
  }));

  app.put('/api/settings', requireLogin, requireHead, wrap(async (req, res) => {
    const days = Number(req.body?.close_to_expiry_days);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      return res.status(400).json({ error: 'Days must be a whole number between 0 and 365.' });
    }
    await db.query(`UPDATE setting SET value = $1 WHERE key = 'close_to_expiry_days'`, [String(days)]);
    res.json({ close_to_expiry_days: days });
  }));

  // ---------- US-23 pharmacist accounts ----------

  app.get('/api/pharmacists', requireLogin, requireHead, wrap(async (req, res) => {
    const r = await db.query(
      'SELECT id, name, surname, diploma_number, username, role, active FROM pharmacist ORDER BY id');
    res.json(r.rows);
  }));

  app.post('/api/pharmacists', requireLogin, requireHead, wrap(async (req, res) => {
    const b = req.body || {};
    const p = {
      name: String(b.name ?? '').trim(),
      surname: String(b.surname ?? '').trim(),
      diploma_number: String(b.diploma_number ?? '').trim(),
      username: String(b.username ?? '').trim().toLowerCase(),
      password: String(b.password ?? ''),
    };
    if (!p.name || !p.surname || !p.diploma_number || !p.username) {
      return res.status(400).json({ error: 'Name, surname, diploma number and username are required.' });
    }
    if (p.password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    const dup = await db.query('SELECT id FROM pharmacist WHERE username = $1 OR diploma_number = $2', [p.username, p.diploma_number]);
    if (dup.rows.length) return res.status(409).json({ error: 'This username or diploma number is already used.' });

    const hash = await bcrypt.hash(p.password, 10);
    const r = await db.query(
      `INSERT INTO pharmacist (name, surname, diploma_number, username, password_hash)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, name, surname, diploma_number, username, role, active`,
      [p.name, p.surname, p.diploma_number, p.username, hash]);
    res.status(201).json(r.rows[0]);
  }));

  app.patch('/api/pharmacists/:id', requireLogin, requireHead, wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: '"active" must be true or false.' });
    if (id === req.session.user.id && req.body.active === false) {
      return res.status(400).json({ error: 'You can\'t disable your own account.' });
    }
    const r = await db.query(
      'UPDATE pharmacist SET active = $1 WHERE id = $2 RETURNING id, name, surname, diploma_number, username, role, active',
      [req.body.active, id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Account not found.' });
    res.json(r.rows[0]);
  }));

  // ---------- Sprint 2 ----------
  const ctx = { db, wrap, requireLogin, requireHead, now, today, getCloseDays };
  supplierRoutes(app, ctx); // US-14
  salesRoutes(app, ctx);    // US-04, US-06, US-07
  prescriptionRoutes(app, ctx); // US-01

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
