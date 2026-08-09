import test from 'node:test';
import assert from 'node:assert/strict';
import { getReleaseReadiness } from '../src/services/releaseReadiness.js';

const readyEnv = {
  OFFICIAL_RELEASE: 'true', CLIENT_ORIGIN: 'https://livrici.com', JWT_SECRET: 'x'.repeat(64), COOKIE_SECURE: 'true',
  ORDER_TERMS_VERSION: '2026-07-21', VITE_ORDER_TERMS_VERSION: '2026-07-21', UPLOAD_DIR: '/data/uploads', STRIPE_SECRET_KEY: 'sk_live_test', STRIPE_PUBLISHABLE_KEY: 'pk_live_test',
  STRIPE_WEBHOOK_SECRET: 'whsec_test', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connect_test',
  ADMIN_2FA_REQUIRED: 'true', DATA_PRIVACY_EMAIL: 'privacy@livrici.com', SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_SECURE: 'false',
  SMTP_USER: 'user', SMTP_PASS: 'pass', MAIL_FROM: 'Livrici <no-reply@livrici.com>',
  VITE_LEGAL_NAME: 'Livrici SAS', VITE_LEGAL_FORM: 'SAS', VITE_LEGAL_SIRET: '12345678900000',
  VITE_LEGAL_ADDRESS: '12 rue du Port, 56000 Vannes', VITE_LEGAL_DIRECTOR: 'Direction Livrici',
  VITE_LEGAL_EMAIL: 'contact@livrici.com', VITE_LEGAL_MEDIATOR: 'CNPM Médiation Consommation',
};

test('bloque une sortie officielle incomplète', () => {
  const report = getReleaseReadiness({ OFFICIAL_RELEASE: 'true' });
  assert.equal(report.ready, false);
  assert.ok(report.blockers.length > 5);
});

test('valide une configuration officielle complète', () => {
  const report = getReleaseReadiness(readyEnv);
  assert.equal(report.ready, true);
});
