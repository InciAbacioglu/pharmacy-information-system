# Pharmacy Information System

CSE305 Software Engineering term project (İncimercan Abacıoğlu, Emirhan Mucur).
Web app for a single community pharmacy. This is the increment of **Sprint 2** (14 Dec - 25 Dec 2026), built on top of Sprint 1.

## What works in Sprint 1

| Story | What you can do |
|-------|-----------------|
| US-22 | Log in with your own account (5 wrong passwords = 5 min wait, session ends after 30 min idle) |
| US-08 | Add and edit medicines (unique barcode, price above zero) |
| US-09 | Search medicines by name, barcode or active ingredient while typing |
| US-10 | Receive stock as batches (batch number, expiry date, quantity) |
| US-11 | See the batches of a medicine with total and usable stock, low stock in red |
| US-13 | Head pharmacist sets the "close to expiry" days (default 90) |
| US-23 | Head pharmacist adds pharmacist accounts and disables old ones |

## What was added in Sprint 2

| Story | What you can do |
|-------|-----------------|
| US-14 | Keep a list of suppliers (name and phone required) |
| US-27 | The page goes back to the login screen by itself after 30 min without use |
| US-04 | Sell over-the-counter medicines by scanning barcodes, pay with cash or card, see past sales |
| US-06 | Boxes are taken from the batch that expires first, split into a second line if needed, batch can be changed by hand |
| US-07 | Prescription-only medicines are stopped in an OTC sale |
| US-01 | Enter a prescription with doctor, patient and items (new doctor / patient on the same screen) |

US-05 (fill a prescription in a sale) moved to Sprint 3.

## Branches

Every story is built on its own branch (`feature/US-xx-...`) and merged into `main` with a merge commit
when its tests pass.

## Stack

- `client/` React 18 + Vite
- `server/` Node.js + Express, PostgreSQL through PGlite (no separate DB server needed for development)
- Tests: Node's built-in test runner + supertest

## Running it

```
cd server
npm install
npm run seed      # test data: 2 accounts, 40 medicines, suppliers, doctors
cd ../client
npm install
npm run build
cd ../server
npm start         # http://localhost:3001
```

For development you can run `npm run dev` in both folders and open http://localhost:5173.

Test accounts (only in the seed data): `head` / `eczane2026` (head pharmacist), `ayse` / `tezgah2026` (pharmacist).

## Tests

```
cd server
npm test                                   # 34 API and unit tests
node --test --experimental-test-coverage   # same tests with line coverage
cd ../client
npm test                                   # 9 tests: idle timer (US-27), scan queue (US-04), API errors
```

Test file names follow the stories, for example `sales.test.js` (US-04), `fefo.test.js` (US-06),
`prescription-only.test.js` (US-07) and `prescriptions.test.js` (US-01).
