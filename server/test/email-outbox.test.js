import test from 'node:test';
import assert from 'node:assert/strict';

// Test documentaire : le schéma doit conserver la confirmation de commande
// dans une file transactionnelle pour éviter la perte d'e-mail sur panne SMTP.
test('le schéma contient une file d’e-mails transactionnelle', async () => {
  const { readFile } = await import('node:fs/promises');
  const schema = await readFile(new URL('../src/db/schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /CREATE TABLE IF NOT EXISTS email_outbox/);
  assert.match(schema, /confirmation_email_sent_at/);
});
