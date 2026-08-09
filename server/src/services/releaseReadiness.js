import { resolveMailerConfig } from './mailer.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https:\/\/[^\s]+$/i;
const REQUIRED_LEGAL_KEYS = [
  'VITE_LEGAL_NAME',
  'VITE_LEGAL_FORM',
  'VITE_LEGAL_CAPITAL',
  'VITE_LEGAL_SIRET',
  'VITE_LEGAL_RCS',
  'VITE_LEGAL_RNE',
  'VITE_LEGAL_VAT',
  'VITE_LEGAL_ADDRESS',
  'VITE_LEGAL_PHONE',
  'VITE_LEGAL_DIRECTOR',
  'VITE_LEGAL_EMAIL',
  'VITE_LEGAL_MEDIATOR',
  'VITE_LEGAL_MEDIATOR_URL',
];

function filled(value) {
  const text = String(value || '').trim();
  return Boolean(text) && !/à renseigner|à configurer|placeholder|exemple|change_me/i.test(text);
}

function enabled(value) {
  return String(value || '').trim().toLowerCase() === 'true';
}

function add(checks, key, ok, message, level = 'blocker') {
  checks.push({ key, ok: Boolean(ok), message, level });
}

export function getReleaseReadiness(env = process.env) {
  const checks = [];
  const officialRelease = enabled(env.OFFICIAL_RELEASE);

  let originOk = false;
  try {
    const url = new URL(String(env.CLIENT_ORIGIN || ''));
    originOk = url.protocol === 'https:' && !/railway\.app$/i.test(url.hostname);
  } catch { originOk = false; }
  add(checks, 'client_origin', originOk, 'CLIENT_ORIGIN doit pointer vers le domaine HTTPS officiel, par exemple https://www.livrici.com.');
  add(checks, 'jwt_secret', String(env.JWT_SECRET || '').length >= 32 && !/change_me|dev-secret/i.test(String(env.JWT_SECRET || '')), 'JWT_SECRET doit contenir au moins 32 caractères aléatoires et ne pas être une valeur d’exemple.');
  add(checks, 'secure_cookie', enabled(env.COOKIE_SECURE), 'COOKIE_SECURE doit valoir true.');
  add(checks, 'terms_version', /^\d{4}-\d{2}-\d{2}(?:[.-][A-Za-z0-9_-]+)?$/.test(String(env.ORDER_TERMS_VERSION || '')), 'ORDER_TERMS_VERSION doit identifier la version contractuelle active.');
  add(checks, 'terms_version_match', String(env.VITE_ORDER_TERMS_VERSION || '') === String(env.ORDER_TERMS_VERSION || ''), 'VITE_ORDER_TERMS_VERSION doit être identique à ORDER_TERMS_VERSION.');
  add(checks, 'persistent_uploads', /^\/data(?:\/|$)/.test(String(env.UPLOAD_DIR || '')), 'UPLOAD_DIR devrait pointer vers un volume Railway persistant, par exemple /data/uploads.', 'warning');

  const secretMode = String(env.STRIPE_SECRET_KEY || '').match(/^sk_(test|live)_/)?.[1];
  const publicMode = String(env.STRIPE_PUBLISHABLE_KEY || '').match(/^pk_(test|live)_/)?.[1];
  add(checks, 'stripe_keys', Boolean(secretMode && publicMode && secretMode === publicMode), 'Les clés Stripe secrète et publique doivent être valides et du même mode.');
  add(checks, 'stripe_live', secretMode === 'live', 'Utiliser les clés Stripe live seulement après avoir terminé tous les paiements, remboursements et virements de test.', 'warning');
  add(checks, 'stripe_webhook', /^whsec_[A-Za-z0-9_]+$/.test(String(env.STRIPE_WEBHOOK_SECRET || '')), 'STRIPE_WEBHOOK_SECRET doit être configuré.');
  add(checks, 'stripe_connect_webhook', /^whsec_[A-Za-z0-9_]+$/.test(String(env.STRIPE_CONNECT_WEBHOOK_SECRET || '')), 'STRIPE_CONNECT_WEBHOOK_SECRET doit être configuré pour les comptes Connect.');
  add(checks, 'admin_2fa', enabled(env.ADMIN_2FA_REQUIRED), 'ADMIN_2FA_REQUIRED doit valoir true pour protéger l’administration.');
  add(checks, 'privacy_email', EMAIL_RE.test(String(env.DATA_PRIVACY_EMAIL || '')), 'DATA_PRIVACY_EMAIL doit contenir une adresse valide pour les demandes RGPD.');

  const mail = resolveMailerConfig(env);
  add(checks, 'transactional_email', mail.configured, mail.errors.join(' ') || 'SMTP doit être entièrement configuré pour les confirmations sur support durable.');
  add(checks, 'mail_from_domain', /@livrici\.(?:com|fr)>?$/i.test(String(env.MAIL_FROM || '')), 'MAIL_FROM doit utiliser un domaine Livrici vérifié.', 'warning');

  for (const key of REQUIRED_LEGAL_KEYS) {
    let valid = filled(env[key]);
    if (key === 'VITE_LEGAL_EMAIL') valid = EMAIL_RE.test(String(env[key] || ''));
    if (key === 'VITE_LEGAL_MEDIATOR_URL') valid = URL_RE.test(String(env[key] || ''));
    add(checks, `legal_${key.toLowerCase()}`, valid, `${key} doit être renseigné avec la vraie information de l’entreprise.`);
  }

  // Points de conformité qui nécessitent une vérification humaine/documentaire.
  // Ils restent des avertissements, puis LEGAL_COMPLIANCE_SIGNOFF matérialise le feu vert final.
  add(checks, 'rgpd_register', enabled(env.RGPD_REGISTER_REVIEWED), 'Tenir et mettre à jour le registre RGPD, notamment pour comptes, commandes, candidatures, support et géolocalisation.', 'warning');
  add(checks, 'aipd_review', enabled(env.AIPD_GEOLOCATION_REVIEWED), 'Vérifier si la géolocalisation des livreurs nécessite une AIPD/PIA et documenter cette analyse avant la sortie officielle.', 'warning');
  add(checks, 'railway_dpa', enabled(env.RAILWAY_DPA_CONFIRMED), 'Vérifier/signature du DPA Railway et les transferts internationaux de données si applicables.', 'warning');
  add(checks, 'dac7_review', enabled(env.DAC7_REVIEWED), 'Vérifier le champ DPI/DAC7 et les obligations déclaratives de la plateforme avec votre conseil fiscal.', 'warning');
  add(checks, 'dsa_review', enabled(env.DSA_STATUS_REVIEWED), 'Documenter l’applicabilité du DSA et l’éventuelle exemption micro/petite entreprise ; contrôler la traçabilité des professionnels si nécessaire.', 'warning');
  add(checks, 'withdrawal_review', enabled(env.WITHDRAWAL_FLOW_REVIEWED), 'Vérifier les catégories de produits bénéficiant d’un droit de rétractation et les exceptions applicables aux denrées/services de restauration.', 'warning');
  add(checks, 'einvoicing_review', enabled(env.EINVOICING_2026_REVIEWED), 'Préparer le calendrier français de facturation électronique applicable à Livrici et à ses partenaires.', 'warning');
  add(checks, 'partner_contracts', enabled(env.PARTNER_CONTRACTS_REVIEWED), 'Faire valider les contrats restaurants/livreurs, commissions, assurances et responsabilités.', 'warning');
  add(checks, 'legal_signoff', enabled(env.LEGAL_COMPLIANCE_SIGNOFF), 'LEGAL_COMPLIANCE_SIGNOFF doit valoir true uniquement après la vérification finale des documents et obligations juridiques.');

  const blockers = checks.filter((check) => !check.ok && check.level === 'blocker');
  const warnings = checks.filter((check) => !check.ok && check.level === 'warning');
  return {
    officialRelease,
    ready: blockers.length === 0,
    checks,
    blockers,
    warnings,
  };
}

export function assertOfficialReleaseReady(env = process.env) {
  const report = getReleaseReadiness(env);
  if (report.officialRelease && !report.ready) {
    const error = new Error(`Sortie officielle bloquée : ${report.blockers.map((item) => item.message).join(' ')}`);
    error.code = 'OFFICIAL_RELEASE_NOT_READY';
    error.report = report;
    throw error;
  }
  return report;
}
