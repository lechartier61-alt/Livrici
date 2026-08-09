import { pool } from '../db/pool.js';
import { createTestAccounts } from '../db/testAccounts.js';

function printAccount(account) {
  const action = account.existed ? 'mis à jour' : 'créé';
  console.log(`\n[comptes-test] ✓ ${account.role} ${action}`);
  console.log(`[comptes-test]   Nom    : ${account.name}`);
  console.log(`[comptes-test]   E-mail : ${account.email}`);
  if (account.password) {
    console.log(`[comptes-test]   Mot de passe généré (à noter maintenant) : ${account.password}`);
  } else if (account.passwordConfigured) {
    console.log('[comptes-test]   Mot de passe : valeur Railway utilisée');
  } else {
    console.log('[comptes-test]   Mot de passe existant conservé');
  }
}

try {
  console.log('[comptes-test] Création sécurisée des trois comptes Livrici…');
  const { accounts, restaurant } = await createTestAccounts(pool);
  accounts.forEach(printAccount);
  console.log(`\n[comptes-test] Restaurant lié : ${restaurant.name} (${restaurant.slug})`);
  console.log('[comptes-test] ✅ Terminé. Conservez les éventuels mots de passe générés dans un gestionnaire sécurisé.');
} catch (error) {
  console.error(`[comptes-test] ✗ ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
