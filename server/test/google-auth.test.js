import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGooglePayload, verifyGoogleCredential } from '../src/services/googleAuth.js';

test('accepte une identité Gmail vérifiée', () => {
  const identity = parseGooglePayload({
    sub: 'google-user-1', email: 'Client@Gmail.com', email_verified: true, name: 'Léa Martin',
  });
  assert.deepEqual(identity, {
    sub: 'google-user-1', email: 'client@gmail.com', name: 'Léa Martin', authoritativeEmail: true,
  });
});

test('reconnaît Google Workspace comme autorité de l’adresse', () => {
  const identity = parseGooglePayload({
    sub: 'workspace-user', email: 'client@entreprise.fr', email_verified: true, hd: 'entreprise.fr',
  });
  assert.equal(identity.authoritativeEmail, true);
});

test('refuse une adresse Google non vérifiée', () => {
  assert.throws(
    () => parseGooglePayload({ sub: 'x', email: 'client@gmail.com', email_verified: false }),
    /adresse email vérifiée/
  );
});

test('vérifie le jeton avec le client ID configuré', async () => {
  let audience;
  const client = {
    async verifyIdToken(options) {
      audience = options.audience;
      return { getPayload: () => ({ sub: 'x', email: 'client@gmail.com', email_verified: true }) };
    },
  };
  const identity = await verifyGoogleCredential('x'.repeat(200), {
    client,
    env: { GOOGLE_CLIENT_ID: '123.apps.googleusercontent.com' },
  });
  assert.equal(audience, '123.apps.googleusercontent.com');
  assert.equal(identity.email, 'client@gmail.com');
});

test('désactive proprement Google sans client ID', async () => {
  await assert.rejects(
    verifyGoogleCredential('x'.repeat(200), { env: {} }),
    (error) => error.status === 503 && error.code === 'GOOGLE_AUTH_DISABLED'
  );
});
