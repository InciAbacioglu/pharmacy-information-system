# Pharmacy Information System

CSE305 Software Engineering term project (İncimercan Abacıoğlu, Emirhan Mucur).
Web app for a single community pharmacy. This is the increment of **Sprint 1** (30 Nov - 11 Dec 2026).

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

US-14 (supplier list) moved to Sprint 2.

## Stack

- `client/` React 18 + Vite
- `server/` Node.js + Express, PostgreSQL through PGlite (no separate DB server needed for development)
- Tests: Node's built-in test runner + supertest

## Running it

```
cd server
npm install
npm run seed      # test data: 2 accounts, 40 medicines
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
npm test
```
