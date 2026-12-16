// Fills the local database with test data (task T-09: about 40 sample medicines).
// Run once with: npm run seed
// Test accounts:  head / eczane2026   (head pharmacist)
//                 ayse / tezgah2026   (pharmacist)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { createDb } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const db = await createDb(process.env.DATA_DIR || path.join(here, '..', 'data'));

const users = [
  ['Selin', 'Kaya', 'ECZ-2011-0457', 'head', 'eczane2026', 'head'],
  ['Ayşe', 'Demir', 'ECZ-2019-1288', 'ayse', 'tezgah2026', 'pharmacist'],
];
for (const [name, surname, diploma, username, password, role] of users) {
  await db.query(
    `INSERT INTO pharmacist (name, surname, diploma_number, username, password_hash, role)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING`,
    [name, surname, diploma, username, await bcrypt.hash(password, 10), role]);
}

// barcode, name, active ingredient, price, min stock, prescription?
const medicines = [
  ['8699546090117', 'Parol 500 mg 20 tablet', 'paracetamol', 52.4, 30, false],
  ['8699546090124', 'Parol 500 mg 30 tablet', 'paracetamol', 71.9, 20, false],
  ['8699525090012', 'Minoset 500 mg 20 tablet', 'paracetamol', 49.5, 10, false],
  ['8699514010076', 'Arveles 25 mg 20 tablet', 'dexketoprofen', 98.3, 15, true],
  ['8699788750015', 'Majezik 100 mg 15 tablet', 'flurbiprofen', 89.0, 15, true],
  ['8699525010119', 'Apranax Fort 550 mg 10 tablet', 'naproxen sodium', 84.75, 10, true],
  ['8699546010211', 'Nurofen 400 mg 20 tablet', 'ibuprofen', 76.2, 15, false],
  ['8699546010228', 'Pedifen 100 mg/5 ml surup', 'ibuprofen', 68.9, 10, false],
  ['8699522090156', 'Augmentin BID 1000 mg 10 tablet', 'amoxicillin + clavulanic acid', 214.6, 12, true],
  ['8699522090163', 'Augmentin BID 625 mg 10 tablet', 'amoxicillin + clavulanic acid', 168.4, 8, true],
  ['8699536090089', 'Klamoks BID 1000 mg 10 tablet', 'amoxicillin + clavulanic acid', 189.9, 8, true],
  ['8699516090124', 'Cipro 500 mg 14 tablet', 'ciprofloxacin', 143.7, 6, true],
  ['8699809090031', 'Desloratadin 5 mg 20 tablet', 'desloratadine', 92.1, 10, true],
  ['8699809090048', 'Aerius 5 mg 20 tablet', 'desloratadine', 131.5, 6, true],
  ['8699638090095', 'Zyrtec 10 mg 20 tablet', 'cetirizine', 97.8, 8, false],
  ['8699546110195', 'Nexium 40 mg 28 tablet', 'esomeprazole', 245.3, 10, true],
  ['8699525110067', 'Lansor 30 mg 28 kapsul', 'lansoprazole', 176.2, 8, true],
  ['8699514110132', 'Gaviscon Advance 300 ml', 'sodium alginate + potassium bicarbonate', 154.9, 6, false],
  ['8699809110146', 'Rennie 24 tablet', 'calcium carbonate + magnesium carbonate', 79.4, 10, false],
  ['8699546210048', 'Coraspin 100 mg 30 tablet', 'acetylsalicylic acid', 45.6, 20, false],
  ['8699525210051', 'Beloc Zok 50 mg 30 tablet', 'metoprolol', 118.3, 8, true],
  ['8699514210078', 'Norvasc 5 mg 30 tablet', 'amlodipine', 127.6, 8, true],
  ['8699809210082', 'Delix 5 mg 28 tablet', 'ramipril', 109.9, 6, true],
  ['8699546310014', 'Glifor 1000 mg 100 tablet', 'metformin', 132.4, 10, true],
  ['8699525310027', 'Glucophage 1000 mg 100 tablet', 'metformin', 139.0, 8, true],
  ['8699514310034', 'Lipitor 20 mg 30 tablet', 'atorvastatin', 196.7, 6, true],
  ['8699809310049', 'Ator 20 mg 30 tablet', 'atorvastatin', 151.2, 6, true],
  ['8699546410059', 'Euthyrox 100 mcg 50 tablet', 'levothyroxine', 64.3, 12, true],
  ['8699525410062', 'Levotiron 50 mcg 50 tablet', 'levothyroxine', 58.9, 10, true],
  ['8699514410079', 'Ventolin inhaler 100 mcg', 'salbutamol', 112.5, 6, true],
  ['8699809410086', 'Otrivine 0.1% burun spreyi', 'xylometazoline', 72.8, 10, false],
  ['8699546510095', 'Iliadin 0.05% burun spreyi', 'oxymetazoline', 69.4, 8, false],
  ['8699525510108', 'Strepsils Portakal 24 pastil', 'amylmetacresol + dichlorobenzyl alcohol', 88.6, 12, false],
  ['8699514510115', 'Tantum Verde gargara 250 ml', 'benzydamine', 126.9, 6, false],
  ['8699809510122', 'Bepanthen krem 30 g', 'dexpanthenol', 118.0, 8, false],
  ['8699546610139', 'Fucidin krem 15 g', 'fusidic acid', 96.4, 6, true],
  ['8699525610142', 'Vitamin D3 Devit-3 50.000 IU ampul', 'cholecalciferol', 54.7, 10, false],
  ['8699514610159', 'Ferro Sanol Duodenal 30 kapsul', 'ferrous glycine sulfate', 87.3, 6, false],
  ['8699809610166', 'Buscopan 10 mg 20 tablet', 'hyoscine butylbromide', 74.9, 10, false],
  ['8699546710173', 'Talcid 20 tablet', 'hydrotalcite', 61.2, 8, false],
];

const day = 24 * 60 * 60 * 1000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

let i = 0;
for (const [barcode, name, ing, price, min, rx] of medicines) {
  const r = await db.query(
    `INSERT INTO medicine (barcode, name, active_ingredient, unit_price, min_stock_level, requires_prescription)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (barcode) DO NOTHING RETURNING id`,
    [barcode, name, ing, price, min, rx]);
  if (!r.rows[0]) continue;
  const id = r.rows[0].id;

  // 1 to 3 batches per medicine; some of them close to expiry on purpose
  const count = 1 + (i % 3);
  for (let k = 0; k < count; k++) {
    const offsetDays = [40, 210, 520, 75, 330, 700][(i + k) % 6];
    const qty = [4, 12, 25, 8, 18, 30][(i * 2 + k) % 6];
    await db.query(
      `INSERT INTO stock_batch (medicine_id, batch_number, expiry_date, quantity, received_by)
       VALUES ($1,$2,$3,$4,1) ON CONFLICT DO NOTHING`,
      [id, `L${String(24000 + i * 7 + k * 3)}`, iso(Date.now() + offsetDays * day), qty]);
  }
  i++;
}

// Sprint 2: a few suppliers (US-14) and doctors (US-01), only if the tables are empty
if ((await db.query('SELECT count(*)::int AS n FROM supplier')).rows[0].n === 0) {
  for (const [n, p, a] of [
    ['Selçuk Ecza Deposu', '0256 213 40 40', 'Efeler, Aydın'],
    ['Hedef Alliance', '0232 488 10 10', 'Bornova, İzmir'],
    ['Nevzat Ecza Deposu', '0256 212 55 00', 'Efeler, Aydın'],
  ]) await db.query('INSERT INTO supplier (name, phone, address) VALUES ($1,$2,$3)', [n, p, a]);
}
if ((await db.query('SELECT count(*)::int AS n FROM doctor')).rows[0].n === 0) {
  for (const [n, s, sp] of [['Mehmet', 'Yılmaz', 'Family medicine'], ['Elif', 'Şahin', 'Internal medicine'], ['Can', 'Öztürk', 'Pediatrics']]) {
    await db.query('INSERT INTO doctor (name, surname, specialty) VALUES ($1,$2,$3)', [n, s, sp]);
  }
}

console.log(`Seed done: ${users.length} accounts, ${medicines.length} medicines, suppliers and doctors.`);
await db.close();
