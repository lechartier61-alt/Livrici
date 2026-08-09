import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
const TIME_ZONE = process.env.TIME_ZONE || 'Europe/Paris';
try { new Intl.DateTimeFormat('fr-FR', { timeZone: TIME_ZONE }).format(); }
catch { throw new Error(`TIME_ZONE invalide : ${TIME_ZONE}`); }

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Configure le fuseau horaire dès l'ouverture de la connexion.
  // Cette option évite de lancer une requête concurrente sur un client
  // tout juste emprunté au pool (comportement supprimé dans pg@9).
  options: `-c timezone=${TIME_ZONE}`,
  // Railway PostgreSQL exige SSL en production.
  // rejectUnauthorized: false est nécessaire car Railway utilise
  // un certificat auto-signé interne.
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false,
});

pool.on('error', (err) => {
  console.error('[db] Erreur inattendue du pool PostgreSQL', err);
});


/** Helper requête simple */
export function query(text, params) {
  return pool.query(text, params);
}
