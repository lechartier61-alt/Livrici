import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import {
  databaseErrorHint,
  formatDatabaseError,
  isTransientDatabaseError,
  requireDatabaseUrl,
} from './diagnostics.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const parsedAttempts = Number.parseInt(process.env.MIGRATE_MAX_ATTEMPTS || '5', 10);
const MAX_ATTEMPTS = Number.isInteger(parsedAttempts) && parsedAttempts > 0
  ? Math.min(parsedAttempts, 10)
  : 5;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function applySchema(schema) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schema);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Crée le premier administrateur uniquement lorsque les variables Railway sont
 * présentes. L'opération est idempotente et ne réinitialise jamais le mot de
 * passe d'un compte existant lors d'un futur déploiement.
 */
async function ensureAdmin() {
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!password) {
    console.log('[migrate] · ADMIN_PASSWORD absente : aucun compte admin à initialiser.');
    return;
  }
  const email = String(process.env.ADMIN_EMAIL || 'admin@livrici.com').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('ADMIN_EMAIL est invalide.');
  if (password.length < 12 || password.length > 128) {
    throw new Error('ADMIN_PASSWORD doit contenir entre 12 et 128 caractères.');
  }

  const { rows: existing } = await pool.query('SELECT role FROM users WHERE email = $1', [email]);
  if (existing[0]) {
    if (existing[0].role !== 'admin') throw new Error('ADMIN_EMAIL est déjà utilisée par un compte non administrateur.');
    console.log(`[migrate] · Compte admin déjà présent (${email}) — mot de passe inchangé.`);
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (role, name, email, password_hash, password_login_enabled)
     VALUES ('admin', 'Administrateur Livrici', $1, $2, true)`,
    [email, hash]
  );
  console.log(`[migrate] ✓ Compte admin initial créé : ${email}`);
}

async function migrate() {
  requireDatabaseUrl();
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    console.log(`[migrate] Application du schéma… (tentative ${attempt}/${MAX_ATTEMPTS})`);
    try {
      await applySchema(schema);
      console.log('[migrate] ✓ Schéma appliqué avec succès.');
      await ensureAdmin();
      return;
    } catch (error) {
      if (!isTransientDatabaseError(error) || attempt === MAX_ATTEMPTS) throw error;
      const delayMs = Math.min(2 ** attempt * 1000, 10_000);
      console.warn(`[migrate] PostgreSQL indisponible, nouvel essai dans ${delayMs / 1000} s.`);
      await wait(delayMs);
    }
  }
}

migrate()
  .catch((error) => {
    console.error(`[migrate] ✗ Échec : ${formatDatabaseError(error)}`);
    console.error(`[migrate] Conseil : ${databaseErrorHint(error)}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });
