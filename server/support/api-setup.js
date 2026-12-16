// shared setup for the API tests: in-memory database + three accounts
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createDb } from '../src/db.js';
import { createApp } from '../src/app.js';

export async function setup(clock) {
  const db = await createDb();
  const hash = await bcrypt.hash('secret123', 4);
  await db.query(
    `INSERT INTO pharmacist (name, surname, diploma_number, username, password_hash, role)
     VALUES ('Head','One','D1','head',$1,'head'), ('Normal','Two','D2','normal',$1,'pharmacist')`, [hash]);
  const app = createApp(db, { now: () => clock.now, sessionSecret: 'test' });

  async function login(username = 'normal') {
    const agent = request.agent(app);
    const r = await agent.post('/api/login').send({ username, password: 'secret123' });
    assert.equal(r.status, 200);
    return agent;
  }
  return { db, app, login };
}
