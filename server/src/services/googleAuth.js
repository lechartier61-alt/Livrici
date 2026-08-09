import { OAuth2Client } from 'google-auth-library';

const googleClient = new OAuth2Client();

function publicError(message, status = 401, code = 'GOOGLE_AUTH_INVALID') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function getGoogleClientId(env = process.env) {
  return String(env.GOOGLE_CLIENT_ID || '').trim();
}

/**
 * Valide les champs d'identité dont Livrici a besoin après vérification de la
 * signature Google. Cette fonction reste pure afin d'être testable sans appel
 * réseau.
 */
export function parseGooglePayload(payload) {
  const sub = String(payload?.sub || '').trim();
  const email = String(payload?.email || '').trim().toLowerCase();
  if (!sub || !email || payload?.email_verified !== true) {
    throw publicError('Le compte Google ne fournit pas une adresse email vérifiée.');
  }

  const fallbackName = email.split('@')[0] || 'Client Livrici';
  const name = String(payload?.name || payload?.given_name || fallbackName).trim().slice(0, 120) || fallbackName;
  const domain = email.split('@')[1] || '';

  return {
    sub,
    email,
    name,
    // Google indique qu'il est l'autorité de l'adresse pour Gmail et les
    // comptes Workspace (claim hd). Ce signal évite de rattacher sans preuve
    // suffisante un ancien compte Livrici protégé par mot de passe.
    authoritativeEmail: domain === 'gmail.com' || domain === 'googlemail.com' || Boolean(payload?.hd),
  };
}

export async function verifyGoogleCredential(credential, { client = googleClient, env = process.env } = {}) {
  const clientId = getGoogleClientId(env);
  if (!clientId) throw publicError('Connexion Google non configurée.', 503, 'GOOGLE_AUTH_DISABLED');
  if (typeof credential !== 'string' || credential.length < 100 || credential.length > 10_000) {
    throw publicError('Jeton Google invalide.');
  }

  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    return parseGooglePayload(ticket.getPayload());
  } catch (error) {
    if (error?.code === 'GOOGLE_AUTH_INVALID') throw error;
    throw publicError('Connexion Google refusée. Réessayez depuis le bouton Google.');
  }
}
