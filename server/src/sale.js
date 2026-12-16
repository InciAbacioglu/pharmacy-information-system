// The sale that is going on at the counter (US-04, US-06, US-07).
// This file has no database code, so the rules can be tested on their own.
// The routes in routes/sales.js load the medicine and its batches and give
// them to the Sale object, then save the finished sale.
import { daysLeft } from './stock.js';

export class SaleError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// US-06: take boxes from the batch that expires first. If that batch is not
// enough, the rest comes from the next batch. Expired batches are skipped.
export function pickBatches(batches, quantity, today) {
  const usable = batches
    .filter((b) => b.quantity > 0 && daysLeft(b.expiry_date, today) >= 0)
    .sort((a, b) => (a.expiry_date === b.expiry_date ? a.id - b.id : a.expiry_date < b.expiry_date ? -1 : 1));

  const picks = [];
  let left = quantity;
  for (const b of usable) {
    if (left === 0) break;
    const take = Math.min(left, b.quantity);
    picks.push({ batch: b, quantity: take });
    left -= take;
  }
  if (left > 0) {
    const have = quantity - left;
    throw new SaleError(`Not enough stock: only ${have} box(es) can be sold.`, 409);
  }
  return picks;
}

export class Sale {
  constructor(data = {}) {
    // a line: medicine_id, name, barcode, batch_id, batch_number, expiry_date,
    // quantity, unit_price (price at the moment of sale), manual (batch chosen by hand)
    this.lines = (data.lines || []).map((l) => ({ ...l }));
  }

  // US-04: each scan adds a line, or raises the quantity if the line is already there
  enterItem(medicine, batches, quantity, today) {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new SaleError('Quantity must be a whole number above zero.');

    // US-07: prescription-only medicines are not added without a prescription
    if (medicine.requires_prescription) {
      throw new SaleError(`${medicine.name} needs a prescription. It can't be sold over the counter.`, 422);
    }

    const mine = this.lines.filter((l) => l.medicine_id === medicine.id);
    const manual = mine.filter((l) => l.manual);
    const autoQty = mine.filter((l) => !l.manual).reduce((s, l) => s + l.quantity, 0) + quantity;

    // boxes already taken by lines whose batch was chosen by hand
    const used = {};
    for (const l of manual) used[l.batch_id] = (used[l.batch_id] || 0) + l.quantity;
    const free = batches.map((b) => ({ ...b, quantity: b.quantity - (used[b.id] || 0) }));

    const picks = pickBatches(free, autoQty, today);
    const newLines = picks.map((p) => ({
      medicine_id: medicine.id,
      name: medicine.name,
      barcode: medicine.barcode,
      batch_id: p.batch.id,
      batch_number: p.batch.batch_number,
      expiry_date: p.batch.expiry_date,
      quantity: p.quantity,
      unit_price: Number(medicine.unit_price),
      manual: false,
    }));

    // keep the place of the medicine in the list, replace only its automatic lines
    const at = this.lines.findIndex((l) => l.medicine_id === medicine.id && !l.manual);
    this.lines = this.lines.filter((l) => !(l.medicine_id === medicine.id && !l.manual));
    if (at === -1) this.lines.push(...newLines);
    else this.lines.splice(Math.min(at, this.lines.length), 0, ...newLines);
    return this;
  }

  // US-06: the pharmacist can change the batch of a line by hand
  changeBatch(index, batchId, batches, today) {
    const line = this.lines[index];
    if (!line) throw new SaleError('Sale line not found.', 404);
    const batch = batches.find((b) => b.id === batchId);
    if (!batch) throw new SaleError('This batch does not belong to the medicine.', 400);
    if (daysLeft(batch.expiry_date, today) < 0) throw new SaleError('This batch is expired.', 400);

    const usedByOthers = this.lines
      .filter((l, i) => i !== index && l.batch_id === batchId)
      .reduce((s, l) => s + l.quantity, 0);
    if (batch.quantity - usedByOthers < line.quantity) {
      throw new SaleError(`Batch ${batch.batch_number} has only ${batch.quantity - usedByOthers} box(es) left.`, 409);
    }

    line.batch_id = batch.id;
    line.batch_number = batch.batch_number;
    line.expiry_date = batch.expiry_date;
    line.manual = true;

    // two lines of the same batch become one line
    const twin = this.lines.findIndex((l, i) => i !== index && l.medicine_id === line.medicine_id && l.batch_id === batchId);
    if (twin !== -1) {
      line.quantity += this.lines[twin].quantity;
      this.lines.splice(twin, 1);
    }
    return this;
  }

  removeLine(index) {
    if (!this.lines[index]) throw new SaleError('Sale line not found.', 404);
    this.lines.splice(index, 1);
    return this;
  }

  total() {
    return Math.round(this.lines.reduce((s, l) => s + l.quantity * l.unit_price, 0) * 100) / 100;
  }

  toJSON() {
    return { lines: this.lines, total: this.total() };
  }
}
