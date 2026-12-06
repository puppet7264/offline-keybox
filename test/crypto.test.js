import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { sealVault, openVault, ITERATIONS } from '../crypto.js';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
if (!globalThis.btoa) globalThis.btoa = value => Buffer.from(value, 'binary').toString('base64');
if (!globalThis.atob) globalThis.atob = value => Buffer.from(value, 'base64').toString('binary');

test('AES-GCM seals and opens all vault fields', async () => {
  const vault = {version:1,entries:[{id:'1',origin:'https://example.test',title:'邮件',username:'alice',password:'correct horse battery staple'}]};
  const record = await sealVault(vault, 'long local master password');
  assert.equal(record.cipher, 'AES-256-GCM');
  assert.equal(record.iterations, 600000);
  assert.deepEqual(await openVault(record, 'long local master password'), vault);
  assert.equal(JSON.stringify(record).includes('correct horse'), false);
});
test('wrong password and tampered ciphertext fail closed', async () => {
  const record = await sealVault({version:1,entries:[]}, 'long local master password');
  await assert.rejects(openVault(record, 'not the right password'));
  const changed = {...record, ciphertext: record.ciphertext.slice(0, -4) + 'AAAA'};
  await assert.rejects(openVault(changed, 'long local master password'));
});
test('encryption uses fresh salt and nonce each time', async () => {
  const vault = {version:1,entries:[]};
  const one = await sealVault(vault, 'long local master password');
  const two = await sealVault(vault, 'long local master password');
  assert.notEqual(one.iv, two.iv);
  assert.notEqual(one.salt, two.salt);
  assert.equal(ITERATIONS, 600000);
});
test('manifest avoids network, broad host, and sync permissions', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.permissions, ['storage','activeTab','scripting']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
});
