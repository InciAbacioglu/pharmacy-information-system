import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../src/api.js';

let events;
beforeEach(() => {
  events = [];
  globalThis.window = { dispatchEvent: (e) => events.push(e.type) };
});
const answer = (status, body) => { globalThis.fetch = async () => new Response(body, { status }); };

test('no answer from the server gives a clear message and status 0', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(api('/medicines'), (e) => e.status === 0 && /did not answer/.test(e.message));
});

test('the error keeps the message and the status of the server', async () => {
  answer(404, '{"error":"No patient with this national ID yet."}');
  await assert.rejects(api('/patients/1'), { status: 404, message: 'No patient with this national ID yet.' });
});

test('an answer that is not JSON is an error, not an empty list', async () => {
  answer(200, '<!doctype html>');
  await assert.rejects(api('/medicines'), /could not read/);
});

test('a finished session opens the login page, a wrong password does not', async () => {
  answer(401, '{"error":"Please log in."}');
  await assert.rejects(api('/medicines'));
  assert.deepEqual(events, ['logged-out']);
  await assert.rejects(api('/login', { method: 'POST', body: {} }));
  assert.equal(events.length, 1);
});
