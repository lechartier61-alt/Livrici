import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const auth = readFileSync(new URL('../src/routes/auth.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../../src/services/api.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
const login = readFileSync(new URL('../../src/pages/LoginPage.jsx', import.meta.url), 'utf8');
const env = readFileSync(new URL('../../RAILWAY_VARIABLES_A_COPIER.example', import.meta.url), 'utf8');

test('la connexion administrateur utilise un défi à deux facteurs', () => {
  assert.match(auth, /ADMIN_2FA_REQUIRED/); assert.match(auth, /login\/verify-2fa/); assert.match(auth, /sendAdminLoginCode/);
  assert.match(api, /verifyAdminTwoFactor/); assert.match(app, /verifyAdminTwoFactor/); assert.match(login, /twoFactor/);
});
test('le changement d’e-mail exige une vérification', () => {
  assert.match(auth, /email_change_requests/); assert.match(auth, /confirm-email-change/); assert.match(auth, /sendEmailChangeVerification/); assert.match(auth, /currentPassword/);
});
test('les variables de production rappellent les protections obligatoires', () => {
  assert.match(env, /ADMIN_2FA_REQUIRED=true/); assert.match(env, /STRIPE_CONNECT_WEBHOOK_SECRET=/); assert.match(env, /DATA_PRIVACY_EMAIL=/);
});
