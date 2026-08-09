import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(process.cwd(), '..');

test('les pages Google Play publiques existent et sont explicites', async () => {
  const privacy = await readFile(resolve(root, 'public/privacy.html'), 'utf8');
  const deletion = await readFile(resolve(root, 'public/delete-account.html'), 'utf8');
  const deletionScript = await readFile(resolve(root, 'public/delete-account.js'), 'utf8');
  assert.match(privacy, /Politique de confidentialité|Confidentialité/i);
  assert.match(privacy, /Livrici/i);
  assert.match(deletion, /Supprimer un compte/i);
  assert.match(deletion, /com\.livrici\.app/i);
  assert.match(deletion, /delete-account\.js/i);
  assert.match(deletionScript, /account-deletion-request/i);
});

test('assetlinks contient l’empreinte Google Play complète', async () => {
  const data = JSON.parse(await readFile(resolve(root, 'public/.well-known/assetlinks.json'), 'utf8'));
  assert.equal(data[0].target.sha256_cert_fingerprints[0], 'EA:EE:65:B6:77:77:22:A7:19:50:A8:45:0A:F6:F0:98:F2:39:4E:53:E0:85:90:E7:FC:6B:71:BD:3F:8B:94:1F');
});
