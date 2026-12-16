// Counter sales (US-04, US-06, US-07). The system operations follow our SSD:
// makeNewSale, enterItem, changeBatch, removeLine, makePayment.
// The sale that is not finished yet is kept in the session of the pharmacist.
import { Sale, SaleError } from '../sale.js';

export function salesRoutes(app, { db, wrap, requireLogin, now, today }) {
  const current = (req) => (req.session.sale ? new Sale(req.session.sale) : null);
  const keep = (req, sale) => { req.session.sale = sale.toJSON(); return sale.toJSON(); };

  async function batchesOf(medicineId) {
    const r = await db.query(
      `SELECT id, batch_number, to_char(expiry_date, 'YYYY-MM-DD') AS expiry_date, quantity
       FROM stock_batch WHERE medicine_id = $1 AND quantity > 0`, [medicineId]);
    return r.rows;
  }

  function fail(res, err) {
    if (err instanceof SaleError) return res.status(err.status).json({ error: err.message });
    throw err;
  }

  // makeNewSale()
  app.post('/api/sale', requireLogin, (req, res) => {
    res.status(201).json(keep(req, new Sale()));
  });

  app.get('/api/sale', requireLogin, (req, res) => {
    const sale = current(req);
    res.json(sale ? sale.toJSON() : null);
  });

  app.delete('/api/sale', requireLogin, (req, res) => {
    delete req.session.sale;
    res.json({ ok: true });
  });

  // enterItem(barcode, quantity)
  app.post('/api/sale/items', requireLogin, wrap(async (req, res) => {
    const sale = current(req);
    if (!sale) return res.status(409).json({ error: 'Start a new sale first.' });
    const barcode = String(req.body?.barcode ?? '').trim();
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

    const m = await db.query('SELECT * FROM medicine WHERE barcode = $1', [barcode]);
    if (!m.rows[0]) return res.status(404).json({ error: `No medicine with barcode ${barcode}.` });
    try {
      sale.enterItem(m.rows[0], await batchesOf(m.rows[0].id), quantity, today());
    } catch (err) {
      return fail(res, err);
    }
    res.json(keep(req, sale));
  }));

  // changeBatch(line, batch): US-06, the box in the hand is from another batch
  app.put('/api/sale/lines/:index', requireLogin, wrap(async (req, res) => {
    const sale = current(req);
    if (!sale) return res.status(409).json({ error: 'There is no sale going on.' });
    const line = sale.lines[Number(req.params.index)];
    if (!line) return res.status(404).json({ error: 'Sale line not found.' });
    try {
      sale.changeBatch(Number(req.params.index), Number(req.body?.batch_id), await batchesOf(line.medicine_id), today());
    } catch (err) {
      return fail(res, err);
    }
    res.json(keep(req, sale));
  }));

  app.delete('/api/sale/lines/:index', requireLogin, (req, res) => {
    const sale = current(req);
    if (!sale) return res.status(409).json({ error: 'There is no sale going on.' });
    try {
      sale.removeLine(Number(req.params.index));
    } catch (err) {
      return fail(res, err);
    }
    res.json(keep(req, sale));
  });

  // makePayment(paymentMethod): saves the sale, the stock goes down batch by batch
  app.post('/api/sale/payment', requireLogin, wrap(async (req, res) => {
    const sale = current(req);
    if (!sale || sale.lines.length === 0) return res.status(409).json({ error: 'The sale has no items.' });
    const method = req.body?.payment_method;
    if (!['cash', 'card'].includes(method)) return res.status(400).json({ error: 'Choose cash or card before finishing.' });

    let saved;
    try {
      saved = await db.transaction(async (tx) => {
        for (const l of sale.lines) {
          const u = await tx.query(
            'UPDATE stock_batch SET quantity = quantity - $1 WHERE id = $2 AND quantity >= $1 RETURNING id',
            [l.quantity, l.batch_id]);
          if (!u.rows[0]) throw new SaleError(`Batch ${l.batch_number} of ${l.name} doesn't have enough boxes anymore.`, 409);
        }
        const id = (await tx.query(`SELECT nextval('sale_id_seq')::int AS id`)).rows[0].id;
        const s = await tx.query(
          `INSERT INTO sale (id, sale_number, date_time, total_amount, payment_method, pharmacist_id)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [id, `S-${String(id).padStart(6, '0')}`, now(), sale.total(), method, req.session.user.id]);
        for (const l of sale.lines) {
          await tx.query(
            'INSERT INTO sale_line_item (sale_id, stock_batch_id, quantity, unit_price_at_sale) VALUES ($1,$2,$3,$4)',
            [s.rows[0].id, l.batch_id, l.quantity, l.unit_price]);
        }
        return s.rows[0];
      });
    } catch (err) {
      return fail(res, err);
    }
    delete req.session.sale;
    res.status(201).json({ ...saved, total_amount: Number(saved.total_amount) });
  }));

  // past sales, with the name of the pharmacist who made them
  app.get('/api/sales', requireLogin, wrap(async (req, res) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date ?? '') ? req.query.date : today();
    const r = await db.query(
      `SELECT s.id, s.sale_number, s.date_time, s.total_amount, s.payment_method,
              p.name || ' ' || p.surname AS pharmacist
       FROM sale s JOIN pharmacist p ON p.id = s.pharmacist_id
       WHERE (s.date_time AT TIME ZONE 'UTC')::date = $1 ORDER BY s.date_time DESC, s.id DESC`, [day]);
    res.json(r.rows.map((s) => ({ ...s, total_amount: Number(s.total_amount) })));
  }));

  app.get('/api/sales/:id', requireLogin, wrap(async (req, res) => {
    const s = await db.query(
      `SELECT s.*, p.name || ' ' || p.surname AS pharmacist
       FROM sale s JOIN pharmacist p ON p.id = s.pharmacist_id WHERE s.id = $1`, [Number(req.params.id)]);
    if (!s.rows[0]) return res.status(404).json({ error: 'Sale not found.' });
    const lines = await db.query(
      `SELECT li.quantity, li.unit_price_at_sale, b.batch_number, m.name, m.barcode
       FROM sale_line_item li JOIN stock_batch b ON b.id = li.stock_batch_id JOIN medicine m ON m.id = b.medicine_id
       WHERE li.sale_id = $1 ORDER BY li.id`, [s.rows[0].id]);
    res.json({
      ...s.rows[0],
      total_amount: Number(s.rows[0].total_amount),
      lines: lines.rows.map((l) => ({ ...l, unit_price_at_sale: Number(l.unit_price_at_sale) })),
    });
  }));
}
