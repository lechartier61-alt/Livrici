import test from 'node:test';
import assert from 'node:assert/strict';
import {
  databaseErrorHint,
  formatDatabaseError,
  isTransientDatabaseError,
  requireDatabaseUrl,
} from '../src/db/diagnostics.js';

test('requireDatabaseUrl refuse une configuration sans DATABASE_URL', () => {
  assert.throws(() => requireDatabaseUrl({}), (error) => {
    assert.equal(error.code, 'DATABASE_URL_MISSING');
    assert.match(error.message, /Postgres\.DATABASE_URL/);
    return true;
  });
});

test('formatDatabaseError détaille les erreurs réseau groupées', () => {
  const error = new AggregateError([
    Object.assign(new Error('connect ECONNREFUSED ::1:5432'), {
      code: 'ECONNREFUSED', address: '::1', port: 5432,
    }),
    Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED', address: '127.0.0.1', port: 5432,
    }),
  ]);
  const formatted = formatDatabaseError(error);
  assert.match(formatted, /ECONNREFUSED/);
  assert.match(formatted, /127\.0\.0\.1:5432/);
  assert.equal(isTransientDatabaseError(error), true);
  assert.match(databaseErrorHint(error), /PostgreSQL est inaccessible/);
});

test('une erreur SQL permanente ne déclenche pas de nouvelle tentative', () => {
  assert.equal(isTransientDatabaseError({ code: '42601', message: 'syntax error' }), false);
  assert.match(formatDatabaseError({ code: '42601', message: 'syntax error' }), /42601/);
});
