import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

const DEFAULTS = {
  client: {
    role: 'client',
    name: 'Client test Livrici',
    email: 'client.test@livrici.com',
  },
  restaurant: {
    role: 'restaurant',
    name: 'Restaurateur test Livrici',
    email: 'restaurant.test@livrici.com',
  },
  driver: {
    role: 'driver',
    name: 'Livreur test Livrici',
    email: 'livreur.test@livrici.com',
  },
};

function cleanEmail(value, fallback) {
  const email = String(value || fallback).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Adresse e-mail de test invalide : ${email}`);
  }
  return email;
}

function cleanName(value, fallback) {
  const name = String(value || fallback).trim();
  if (!name || name.length > 120) throw new Error('Nom de compte de test invalide.');
  return name;
}

function configuredAccount(kind) {
  const prefix = `TEST_${kind.toUpperCase()}`;
  const defaults = DEFAULTS[kind];
  return {
    role: defaults.role,
    name: cleanName(process.env[`${prefix}_NAME`], defaults.name),
    email: cleanEmail(process.env[`${prefix}_EMAIL`], defaults.email),
    password: String(process.env[`${prefix}_PASSWORD`] || ''),
  };
}

function generatePassword() {
  // 24 caractères URL-safe, suffisamment longs pour un compte de test.
  return randomBytes(18).toString('base64url');
}

async function resolveRestaurant(client) {
  const slug = String(process.env.TEST_RESTAURANT_SLUG || '').trim();
  const query = slug
    ? {
        text: `SELECT id, slug, name FROM restaurants
               WHERE slug = $1 AND active = true
               ORDER BY created_at ASC LIMIT 1`,
        values: [slug],
      }
    : {
        text: `SELECT id, slug, name FROM restaurants
               WHERE active = true
               ORDER BY created_at ASC LIMIT 1`,
        values: [],
      };

  const { rows } = await client.query(query.text, query.values);
  if (!rows[0]) {
    throw new Error(
      slug
        ? `Restaurant actif introuvable pour TEST_RESTAURANT_SLUG=${slug}.`
        : 'Aucun restaurant actif disponible pour lier le compte restaurateur.'
    );
  }
  return rows[0];
}

async function upsertAccount(client, account, restaurantId = null) {
  const existing = await client.query(
    'SELECT id, role, password_hash FROM users WHERE email = $1 LIMIT 1',
    [account.email]
  );

  if (existing.rows[0]?.role === 'admin') {
    throw new Error(`Refus de modifier le compte administrateur ${account.email}.`);
  }

  let password = account.password;
  let generated = false;
  let passwordHash = existing.rows[0]?.password_hash || null;

  if (password && password.length < 12) {
    throw new Error(`Le mot de passe de ${account.email} doit contenir au moins 12 caractères.`);
  }

  if (password) {
    passwordHash = await bcrypt.hash(password, 12);
  } else if (!passwordHash) {
    password = generatePassword();
    generated = true;
    passwordHash = await bcrypt.hash(password, 12);
  }

  const { rows } = await client.query(
    `INSERT INTO users
       (role, name, email, password_hash, restaurant_id, blocked,
        password_login_enabled, session_version)
     VALUES ($1, $2, $3, $4, $5, false, true, 0)
     ON CONFLICT (email) DO UPDATE SET
       role = EXCLUDED.role,
       name = EXCLUDED.name,
       password_hash = EXCLUDED.password_hash,
       restaurant_id = EXCLUDED.restaurant_id,
       blocked = false,
       password_login_enabled = true,
       session_version = users.session_version + 1
     RETURNING id, role, name, email, restaurant_id`,
    [account.role, account.name, account.email, passwordHash, restaurantId]
  );

  return {
    ...rows[0],
    password: generated ? password : null,
    passwordConfigured: Boolean(account.password),
    existed: Boolean(existing.rows[0]),
  };
}

/**
 * Crée ou met à jour les trois comptes de test Livrici.
 * Les mots de passe ne sont jamais écrits dans le dépôt.
 */
export async function createTestAccounts(pool) {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL est obligatoire pour créer les comptes de test.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const restaurant = await resolveRestaurant(client);

    const configured = [configuredAccount('client'), configuredAccount('restaurant'), configuredAccount('driver')];
    const uniqueEmails = new Set(configured.map((account) => account.email));
    if (uniqueEmails.size !== configured.length) {
      throw new Error('Les trois comptes de test doivent utiliser des adresses e-mail différentes.');
    }

    const results = [];
    results.push(await upsertAccount(client, configured[0]));
    results.push(await upsertAccount(client, configured[1], restaurant.id));
    results.push(await upsertAccount(client, configured[2]));

    await client.query('COMMIT');
    return { accounts: results, restaurant };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
