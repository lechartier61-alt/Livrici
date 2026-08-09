const TRANSIENT_DATABASE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENETUNREACH',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ETIMEDOUT',
  '57P01', // PostgreSQL redémarre
  '57P02', // crash shutdown
  '57P03', // base pas encore prête
]);

function nestedErrors(error) {
  if (!error || typeof error !== 'object') return [];
  const children = Array.isArray(error.errors) ? error.errors : [];
  return [error, ...children.flatMap(nestedErrors)];
}

/** Vérifie la variable attendue avant que pg ne tente silencieusement localhost. */
export function requireDatabaseUrl(env = process.env) {
  if (!env.DATABASE_URL?.trim()) {
    const error = new Error(
      'DATABASE_URL est absente. Dans le service applicatif Railway, ajoute DATABASE_URL '
      + 'avec la référence ${{Postgres.DATABASE_URL}} (adapte « Postgres » au nom du service).',
    );
    error.code = 'DATABASE_URL_MISSING';
    throw error;
  }
}

/** Produit un diagnostic lisible, y compris pour AggregateError dont message est vide. */
export function formatDatabaseError(error) {
  const lines = [];
  const seen = new Set();

  for (const item of nestedErrors(error)) {
    const message = typeof item.message === 'string' ? item.message.trim() : '';
    const code = typeof item.code === 'string' ? item.code : '';
    const address = typeof item.address === 'string' ? item.address : '';
    const port = Number.isInteger(item.port) ? String(item.port) : '';
    const target = address ? ` (${address}${port ? `:${port}` : ''})` : '';
    const description = [code ? `[${code}]` : '', message || 'Erreur PostgreSQL sans message', target]
      .filter(Boolean)
      .join(' ');
    if (!seen.has(description)) {
      seen.add(description);
      lines.push(description);
    }
  }

  return lines.length ? lines.join('\n  ↳ ') : 'Erreur PostgreSQL inconnue';
}

export function isTransientDatabaseError(error) {
  return nestedErrors(error).some((item) => TRANSIENT_DATABASE_CODES.has(item?.code));
}

export function databaseErrorHint(error) {
  const codes = new Set(nestedErrors(error).map((item) => item?.code).filter(Boolean));
  if (codes.has('DATABASE_URL_MISSING')) {
    return 'Railway → service Livrici → Variables → DATABASE_URL = ${{Postgres.DATABASE_URL}}, puis redéploie.';
  }
  if (codes.has('28P01')) return 'Vérifie l’utilisateur et le mot de passe contenus dans DATABASE_URL.';
  if (codes.has('3D000')) return 'La base indiquée dans DATABASE_URL n’existe pas.';
  if (codes.has('ENOTFOUND') || codes.has('EAI_AGAIN')) {
    return 'L’hôte PostgreSQL est introuvable. Utilise une référence Railway vers le service Postgres du même projet.';
  }
  if ([...codes].some((code) => TRANSIENT_DATABASE_CODES.has(code))) {
    return 'PostgreSQL est inaccessible ou pas encore prêt. Vérifie que le service Postgres est en ligne et lié à Livrici.';
  }
  return 'Consulte le détail PostgreSQL ci-dessus et vérifie DATABASE_URL dans les variables du service applicatif.';
}
