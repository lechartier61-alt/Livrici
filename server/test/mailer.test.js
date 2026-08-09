import test from 'node:test';
import assert from 'node:assert/strict';
import { createMailer, resolveMailerConfig } from '../src/services/mailer.js';

const SMTP_ENV = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'mailer@example.test',
  SMTP_PASS: 'secret-for-test-only',
  MAIL_FROM: 'Livrici <no-reply@example.test>',
  CLIENT_ORIGIN: 'https://livrici.example.test/',
};

function fakeMailer({ verifyError, sendError } = {}) {
  const sent = [];
  let options;
  const mailer = createMailer({
    env: SMTP_ENV,
    logger: { log() {}, error() {} },
    transportFactory(value) {
      options = value;
      return {
        async verify() {
          if (verifyError) throw new Error(verifyError);
          return true;
        },
        async sendMail(message) {
          if (sendError) throw new Error(sendError);
          sent.push(message);
          return { messageId: `test-${sent.length}` };
        },
      };
    },
  });
  return { mailer, sent, get options() { return options; } };
}

test('valide une configuration SMTP complète sans exposer le mot de passe', () => {
  const config = resolveMailerConfig(SMTP_ENV);
  assert.equal(config.configured, true);
  assert.equal(config.transportOptions.host, 'smtp.example.test');
  assert.equal(config.transportOptions.port, 587);
  assert.equal(config.transportOptions.secure, false);
  assert.deepEqual(config.errors, []);
});

test('détecte les variables SMTP partielles ou invalides', () => {
  const missingPassword = resolveMailerConfig({ SMTP_HOST: 'smtp.test', SMTP_USER: 'user@test.fr' });
  assert.equal(missingPassword.configured, false);
  assert.match(missingPassword.errors.join(' '), /SMTP_USER et SMTP_PASS/);

  const badPort = resolveMailerConfig({ SMTP_HOST: 'smtp.test', SMTP_PORT: '99999' });
  assert.equal(badPort.configured, false);
  assert.match(badPort.errors.join(' '), /SMTP_PORT/);
});

test('vérifie réellement le transport SMTP et remonte un échec proprement', async () => {
  const success = fakeMailer();
  assert.deepEqual(await success.mailer.verifyConnection(), {
    ok: true,
    configured: true,
    message: 'Connexion SMTP vérifiée avec succès.',
  });

  const failure = fakeMailer({ verifyError: 'auth refusée' });
  const result = await failure.mailer.verifyConnection();
  assert.equal(result.ok, false);
  assert.equal(result.configured, true);
  assert.match(result.error, /auth refusée/);
});

test('génère confirmation, restaurant, statut, reset, bienvenue et test avec la charte bordeaux', async () => {
  const fixture = fakeMailer();
  const order = {
    email: 'client@example.test',
    code: 'LIV-42',
    customerName: '<Client>',
    restaurantName: 'Chez & Nous',
    items: [{ qty: 2, name: '<Burger>' }],
    total: 24.5,
    mode: 'delivery',
    trackingToken: 'token test',
  };

  await fixture.mailer.sendOrderConfirmation(order);
  await fixture.mailer.sendNewOrderToRestaurant('restaurant@example.test', order);
  await fixture.mailer.sendOrderStatusUpdate('client@example.test', { ...order, status: 'Livrée' });
  await fixture.mailer.sendPasswordReset('client@example.test', 'https://livrici.example.test/#/reset?token=abc');
  await fixture.mailer.sendWelcome('client@example.test', '<Client>');
  await fixture.mailer.sendRestaurantAccountReady('restaurant@example.test', 'Responsable', 'Chez Nous');
  await fixture.mailer.sendTestEmail('admin@example.test');

  assert.equal(fixture.sent.length, 7);
  assert.equal(fixture.sent[0].to, 'client@example.test');
  assert.match(fixture.sent[0].subject, /LIV-42/);
  assert.match(fixture.sent[0].html, /background:#9b1735/);
  assert.doesNotMatch(fixture.sent[0].html, /#e8590c/);
  assert.match(fixture.sent[0].html, /&lt;Client&gt;/);
  assert.match(fixture.sent[0].html, /Chez &amp; Nous/);
  assert.match(fixture.sent[0].html, /token%20test/);
  assert.equal(fixture.sent.every((message) => message.disableFileAccess && message.disableUrlAccess), true);
});

test('n’envoie pas les statuts intermédiaires ni les destinataires invalides', async () => {
  const fixture = fakeMailer();
  const skippedStatus = await fixture.mailer.sendOrderStatusUpdate('client@example.test', { status: 'En préparation' });
  const skippedRecipient = await fixture.mailer.sendWelcome('adresse-invalide', 'Client');
  assert.equal(skippedStatus.reason, 'non_notifiable_status');
  assert.equal(skippedRecipient.reason, 'invalid_recipient');
  assert.equal(fixture.sent.length, 0);
});

test('le mode sans SMTP reste non bloquant mais indique que rien n’est envoyé', async () => {
  const logs = [];
  const mailer = createMailer({ env: {}, logger: { log: (line) => logs.push(line), error() {} } });
  const diagnostic = await mailer.verifyConnection();
  const result = await mailer.sendWelcome('client@example.test', 'Client');
  assert.equal(diagnostic.configured, false);
  assert.equal(result.mocked, true);
  assert.equal(logs.length, 1);
});
