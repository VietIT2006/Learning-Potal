import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, isPasswordHash, verifyPassword } from '../utils/password.js';

test('password hashes verify only the original password', async () => {
  const encoded = await hashPassword('a-long-test-password');
  assert.equal(isPasswordHash(encoded), true);
  assert.equal(await verifyPassword('a-long-test-password', encoded), true);
  assert.equal(await verifyPassword('incorrect-password', encoded), false);
});

test('password hashes use unique salts and reject legacy plaintext as a hash', async () => {
  const first = await hashPassword('same-password');
  const second = await hashPassword('same-password');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('same-password', 'same-password'), false);
});
