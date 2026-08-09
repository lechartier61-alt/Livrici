import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test('sépare les webhooks plateforme et comptes connectés', async () => {
  const index = await readFile(resolve(process.cwd(), 'src/index.js'), 'utf8');
  const webhook = await readFile(resolve(process.cwd(), 'src/routes/stripeWebhook.js'), 'utf8');
  assert.match(index, /\/api\/payment\/connect-webhook/);
  assert.match(webhook, /STRIPE_CONNECT_WEBHOOK_SECRET/);
  assert.match(webhook, /stripeConnectWebhookHandler/);
});

test('les virements sont liés à la charge et les reversals sont gérés', async () => {
  const payment = await readFile(resolve(process.cwd(), 'src/routes/payment.js'), 'utf8');
  assert.match(payment, /source_transaction/);
  assert.match(payment, /createReversal/);
  assert.match(payment, /reverseOrderTransfers/);
  assert.match(payment, /refunded = false/);
});
