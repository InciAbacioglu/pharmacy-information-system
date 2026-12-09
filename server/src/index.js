import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createDb } from './db.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.join(here, '..', 'data');
const port = Number(process.env.PORT || 3001);

const db = await createDb(dataDir);
const app = createApp(db);

// after `npm run build` in client/, the API also serves the React app
const dist = path.join(here, '..', '..', 'client', 'dist');
app.use(express.static(dist));
app.get(/^\/(?!api\/).*/, (req, res, next) => {
  res.sendFile(path.join(dist, 'index.html'), (err) => err && next());
});

app.listen(port, () => console.log(`API running on http://localhost:${port}`));
