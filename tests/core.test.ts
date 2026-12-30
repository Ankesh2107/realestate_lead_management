import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createDebouncer } from '../lib/utils/debounce';
import { canTryAnotherModel } from '../lib/utils/modelErrors';
import { formatRupees } from '../lib/utils/money';
import { createSessionToken, isValidSessionToken } from '../lib/utils/session';
import { verifyMetaSignature } from '../lib/utils/verifySignature';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('messages sent quickly are answered once, and add() waits for the reply', async () => {
  const turns: string[][] = [];
  const add = createDebouncer<null>(30, async (texts) => { await wait(20); turns.push(texts); });
  const first = add('a', 'hi', null);
  await wait(10);
  const second = add('a', 'how are you', null);
  await add('b', 'someone else', null);
  await Promise.all([first, second]);
  assert.deepEqual(turns.find((t) => t.length === 2), ['hi', 'how are you']);
  assert.equal(turns.length, 2);
});

test('a slow reply is finished before the next one starts', async () => {
  const log: string[] = [];
  const add = createDebouncer<null>(5, async ([text]) => { log.push(`start ${text}`); await wait(40); log.push(`end ${text}`); });
  const one = add('a', '1', null);
  await wait(20);
  await Promise.all([one, add('a', '2', null)]);
  assert.deepEqual(log, ['start 1', 'end 1', 'start 2', 'end 2']);
});

test('a message Meta sends twice is handled once, and one failure does not block the next', async () => {
  let count = 0;
  const add = createDebouncer<null>(5, async () => { if (++count === 1) throw new Error('model down'); });
  await Promise.all([add('a', 'hi', null, 'id-1'), add('a', 'hi', null, 'id-1')]);
  assert.equal(count, 1);
  await add('a', 'again', null, 'id-2');
  assert.equal(count, 2);
});

test('only errors that another model could avoid move on to the next model', () => {
  for (const status of [404, 429, 500, 503]) assert.ok(canTryAnotherModel({ status }));
  assert.ok(canTryAnotherModel(new Error('Quota exceeded for this project')));
  for (const status of [400, 401, 403]) assert.ok(!canTryAnotherModel({ status, message: 'bad key' }));
});

test('webhooks need a valid signature', () => {
  const sign = (body: string, secret: string) => `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
  assert.ok(verifyMetaSignature('{"a":1}', sign('{"a":1}', 's'), 's'));
  assert.ok(!verifyMetaSignature('{"a":2}', sign('{"a":1}', 's'), 's'));
  assert.ok(!verifyMetaSignature('{}', sign('{}', ''), ''));
  assert.ok(!verifyMetaSignature('{}', null, 's'));
});

test('a login session cannot be forged or extended', async () => {
  process.env.SESSION_SECRET = 'a-test-secret';
  const token = await createSessionToken();
  assert.ok(await isValidSessionToken(token));
  const [expiry, mac] = token.split('.');
  assert.ok(!(await isValidSessionToken(`${Number(expiry) + 1000}.${mac}`)));
  assert.ok(!(await isValidSessionToken('')));
  process.env.SESSION_SECRET = 'another-secret';
  assert.ok(!(await isValidSessionToken(token)));
});

test('prices read the Indian way', () => {
  assert.deepEqual([12500000, 20000000, 4500000, 25000, null].map(formatRupees), ['₹1.25 Cr', '₹2 Cr', '₹45 Lakh', '₹25,000', 'N/A']);
});
