import nodemailer from 'nodemailer';

// Service d'e-mails transactionnels. Sans SMTP complet, le site continue de
// fonctionner en mode démo et aucun faux succès d'envoi n'est renvoyé à l'admin.

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const safeHeader = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200);
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
const money = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0).toFixed(2);

export function resolveMailerConfig(env = process.env) {
  const host = String(env.SMTP_HOST || '').trim();
  const portText = String(env.SMTP_PORT || '587').trim();
  const port = Number(portText);
  const secureText = String(env.SMTP_SECURE || 'false').trim().toLowerCase();
  const user = String(env.SMTP_USER || '').trim();
  const pass = String(env.SMTP_PASS || '');
  const from = String(env.MAIL_FROM || 'Livrici <no-reply@livrici.com>').trim();
  const clientOrigin = String(env.CLIENT_ORIGIN || '').trim().replace(/\/$/, '');
  const enabled = Boolean(host || user || pass);
  const errors = [];

  if (enabled && !host) errors.push('SMTP_HOST est manquant.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('SMTP_PORT doit être compris entre 1 et 65535.');
  if (!['true', 'false'].includes(secureText)) errors.push('SMTP_SECURE doit valoir true ou false.');
  if (Boolean(user) !== Boolean(pass)) errors.push('SMTP_USER et SMTP_PASS doivent être renseignés ensemble.');
  if (!isEmail(from.match(/<([^>]+)>/)?.[1] || from) || /[\r\n]/.test(from)) {
    errors.push('MAIL_FROM doit contenir une adresse e-mail valide.');
  }

  const transportOptions = {
    host,
    port: Number.isInteger(port) ? port : 587,
    secure: secureText === 'true',
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  };

  return {
    enabled,
    configured: Boolean(host) && errors.length === 0,
    errors,
    from,
    clientOrigin,
    transportOptions,
  };
}

const wrap = (title, body) => `
  <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1d1715">
    <h1 style="color:#9b1735;font-size:22px">Livrici</h1>
    <h2 style="font-size:18px">${title}</h2>
    ${body}
    <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
    <p style="font-size:12px;color:#777">Livrici — plateforme de livraison locale.</p>
  </div>`;

const STATUS_MAILS = {
  'Acceptée': {
    subject: (o) => `Commande ${safeHeader(o.code)} acceptée ✅`,
    title: 'Votre commande est acceptée',
    text: (o) => `<p>Bonne nouvelle : <strong>${escapeHtml(o.restaurantName)}</strong> a accepté votre commande <strong>${escapeHtml(o.code)}</strong> et va la préparer.</p>`,
  },
  'En livraison': {
    subject: (o) => `Commande ${safeHeader(o.code)} en route 🚴`,
    title: 'Votre commande arrive',
    text: (o) => `<p>Votre commande <strong>${escapeHtml(o.code)}</strong> est en cours de livraison${o.courierName ? ` avec <strong>${escapeHtml(o.courierName)}</strong>` : ''}.</p>`,
  },
  'Arrivé': {
    subject: (o) => `Votre livreur est arrivé · ${safeHeader(o.code)}`,
    title: 'Votre livreur est arrivé',
    text: (o) => `<p>Votre livreur est arrivé pour la commande <strong>${escapeHtml(o.code)}</strong>. Préparez votre code à 6 chiffres pour la remise en main propre.</p>`,
  },
  'Déposée': {
    subject: (o) => `Commande ${safeHeader(o.code)} déposée 📷`,
    title: 'Votre commande a été déposée',
    text: (o) => `<p>Après l’attente prévue sur place, votre commande <strong>${escapeHtml(o.code)}</strong> a été déposée. La photo sécurisée est disponible dans votre espace client.</p>`,
  },
  'Livrée': {
    subject: (o) => `Commande ${safeHeader(o.code)} livrée 🎉`,
    title: 'Bon appétit !',
    text: (o) => `<p>Votre commande <strong>${escapeHtml(o.code)}</strong> chez <strong>${escapeHtml(o.restaurantName)}</strong> a été livrée.</p><p>Vous pouvez laisser un avis depuis votre espace client.</p>`,
  },
  'Annulée': {
    subject: (o) => `Commande ${safeHeader(o.code)} annulée`,
    title: 'Commande annulée',
    text: (o) => `<p>Votre commande <strong>${escapeHtml(o.code)}</strong> chez <strong>${escapeHtml(o.restaurantName)}</strong> a été annulée.</p><p>Si vous avez une question, contactez le support Livrici.</p>`,
  },
};

export function createMailer({
  env = process.env,
  transportFactory = (options) => nodemailer.createTransport(options),
  logger = console,
} = {}) {
  const config = resolveMailerConfig(env);
  const transporter = config.configured ? transportFactory(config.transportOptions) : null;

  if (config.enabled && !config.configured) {
    logger.error(`[mailer] Configuration SMTP incomplète : ${config.errors.join(' ')}`);
  }

  const clientUrl = (path) => `${config.clientOrigin}${path}`;
  const button = (href, label) => `<p><a href="${escapeHtml(href)}" style="display:inline-block;padding:11px 18px;background:#9b1735;color:#fff;border-radius:8px;text-decoration:none;font-weight:700">${escapeHtml(label)}</a></p>`;

  async function send(to, subject, html) {
    const recipient = String(to || '').trim();
    if (!isEmail(recipient)) return { skipped: true, reason: 'invalid_recipient' };
    if (!config.configured) {
      logger.log(`[mailer] Mode démo, e-mail non envoyé → ${recipient} · ${safeHeader(subject)}`);
      return { mocked: true, configured: false };
    }
    try {
      return await transporter.sendMail({
        from: config.from,
        to: recipient,
        subject: safeHeader(subject),
        html,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
    } catch (error) {
      logger.error(`[mailer] Échec envoi : ${error.message}`);
      return { error: error.message };
    }
  }

  async function verifyConnection() {
    if (!config.configured) {
      return {
        ok: false,
        configured: false,
        message: config.enabled ? 'La configuration SMTP est incomplète.' : 'SMTP non configuré.',
        errors: config.errors,
      };
    }
    try {
      await transporter.verify();
      return { ok: true, configured: true, message: 'Connexion SMTP vérifiée avec succès.' };
    } catch (error) {
      logger.error(`[mailer] Vérification SMTP impossible : ${error.message}`);
      return { ok: false, configured: true, message: 'Connexion SMTP impossible.', error: error.message };
    }
  }

  function sendOrderConfirmation(order) {
    const items = (Array.isArray(order.items) ? order.items : [])
      .map((item) => `<li>${Number(item.qty) || 1}× ${escapeHtml(item.name)} — ${money((Number(item.price) || 0) * (Number(item.qty) || 1))} €</li>`).join('');
    const trackingUrl = clientUrl(`/#/suivi/${encodeURIComponent(order.code || '')}?token=${encodeURIComponent(order.trackingToken || '')}`);
    const termsUrl = clientUrl('/#/cgu');
    const privacyUrl = clientUrl('/privacy');
    const schedule = order.scheduledFor
      ? new Date(order.scheduledFor).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })
      : 'Au plus vite';
    return send(
      order.email,
      `Commande ${safeHeader(order.code)} confirmée`,
      wrap('Votre commande est confirmée 🎉', `
        <p>Bonjour ${escapeHtml(order.customerName)},</p>
        <p>Votre commande <strong>${escapeHtml(order.code)}</strong> chez <strong>${escapeHtml(order.restaurantName)}</strong> a bien été enregistrée.</p>
        <ul>${items}</ul>
        <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:5px 0;color:#666">Sous-total</td><td style="padding:5px 0;text-align:right">${money(order.subtotal)} €</td></tr>
          <tr><td style="padding:5px 0;color:#666">Livraison</td><td style="padding:5px 0;text-align:right">${money(order.delivery)} €</td></tr>
          ${Number(order.serviceFee || 0) > 0 ? `<tr><td style="padding:5px 0;color:#666">Frais de service</td><td style="padding:5px 0;text-align:right">${money(order.serviceFee)} €</td></tr>` : ''}
          ${Number(order.tip || 0) > 0 ? `<tr><td style="padding:5px 0;color:#666">Pourboire</td><td style="padding:5px 0;text-align:right">${money(order.tip)} €</td></tr>` : ''}
          ${Number(order.promoDiscount || 0) > 0 ? `<tr><td style="padding:5px 0;color:#666">Réduction</td><td style="padding:5px 0;text-align:right">−${money(order.promoDiscount)} €</td></tr>` : ''}
          <tr><td style="padding:9px 0;border-top:1px solid #eee"><strong>Total payé</strong></td><td style="padding:9px 0;border-top:1px solid #eee;text-align:right"><strong>${money(order.total)} €</strong></td></tr>
        </table>
        <p><strong>Mode :</strong> ${order.mode === 'delivery' ? 'Livraison' : 'Retrait au restaurant'}<br>
        ${order.mode === 'delivery' ? `<strong>Adresse :</strong> ${escapeHtml(order.address)}<br>` : ''}
        <strong>Créneau :</strong> ${escapeHtml(schedule)}<br>
        <strong>Paiement :</strong> carte en ligne${order.paid ? ' — confirmé' : ''}</p>
        ${order.restaurantNote ? `<p style="padding:10px 12px;background:#fff7f9;border-radius:10px"><strong>Note pour le restaurant :</strong><br>${escapeHtml(order.restaurantNote)}</p>` : ''}
        ${order.courierNote ? `<p style="padding:10px 12px;background:#f7f6f4;border-radius:10px"><strong>Instructions pour le livreur :</strong><br>${escapeHtml(order.courierNote)}</p>` : ''}
        ${button(trackingUrl, 'Suivre ma commande en direct')}
        <p style="font-size:12px;color:#777">Conditions acceptées : version ${escapeHtml(order.termsVersion || 'non précisée')}. Consultez les <a href="${escapeHtml(termsUrl)}">conditions de vente</a> et la <a href="${escapeHtml(privacyUrl)}">politique de confidentialité</a>.</p>
      `)
    );
  }

  function sendNewOrderToRestaurant(toEmail, order) {
    return send(
      toEmail,
      `Nouvelle commande ${safeHeader(order.code)}`,
      wrap('Nouvelle commande reçue 📋', `
        <p>Une nouvelle commande <strong>${escapeHtml(order.code)}</strong> vient d'arriver.</p>
        <p>Client : ${escapeHtml(order.customerName)}<br>Total : ${money(order.total)} €</p>
        ${order.restaurantNote ? `<p style="padding:10px 12px;background:#fff7f9;border-radius:10px"><strong>Note du client :</strong><br>${escapeHtml(order.restaurantNote)}</p>` : ''}
        ${button(clientUrl('/#/restaurant/commandes'), 'Traiter la commande')}
      `)
    );
  }

  function sendOrderStatusUpdate(toEmail, order) {
    const template = STATUS_MAILS[order.status];
    if (!template) return Promise.resolve({ skipped: true, reason: 'non_notifiable_status' });
    return send(toEmail, template.subject(order), wrap(template.title, `
      <p>Bonjour ${escapeHtml(order.customerName || '')},</p>
      ${template.text(order)}
      <p style="font-size:13px;color:#777">Total : ${money(order.total)} € · ${order.mode === 'delivery' ? 'Livraison' : 'Retrait'}</p>
      ${button(clientUrl('/#/client/commandes'), 'Voir ma commande')}
    `));
  }

  function sendPasswordReset(toEmail, resetUrl) {
    return send(
      toEmail,
      'Réinitialisation de votre mot de passe',
      wrap('Réinitialiser votre mot de passe', `
        <p>Vous avez demandé à réinitialiser votre mot de passe.</p>
        ${button(resetUrl, 'Choisir un nouveau mot de passe')}
        <p style="font-size:13px;color:#777">Ce lien expire dans 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>
      `)
    );
  }

  function sendWelcome(toEmail, customerName) {
    return send(
      toEmail,
      'Bienvenue chez Livrici',
      wrap('Bienvenue chez Livrici 👋', `
        <p>Bonjour ${escapeHtml(customerName)},</p>
        <p>Votre compte client est prêt. Vous pouvez maintenant préparer votre panier et commander lorsqu’un livreur est disponible.</p>
        ${button(clientUrl('/#/'), 'Découvrir les restaurants')}
      `)
    );
  }

  function sendRestaurantAccountReady(toEmail, managerName, restaurantName) {
    return send(
      toEmail,
      `Votre accès restaurateur ${safeHeader(restaurantName)} est prêt`,
      wrap('Votre espace restaurateur est prêt ✅', `
        <p>Bonjour ${escapeHtml(managerName)},</p>
        <p>Les informations professionnelles de <strong>${escapeHtml(restaurantName)}</strong> ont bien été enregistrées.</p>
        <p>Vous pouvez maintenant gérer les commandes, le menu, les horaires et les médias du restaurant.</p>
        ${button(clientUrl('/#/login'), 'Se connecter à Livrici')}
      `)
    );
  }

  function sendEmailChangeVerification(toEmail, customerName, confirmationUrl) {
    return send(
      toEmail,
      'Confirmez votre nouvelle adresse e-mail Livrici',
      wrap('Confirmer votre adresse e-mail', `
        <p>Bonjour ${escapeHtml(customerName || '')},</p>
        <p>Une modification de l’adresse e-mail de votre compte Livrici a été demandée.</p>
        ${button(confirmationUrl, 'Confirmer la nouvelle adresse')}
        <p style="font-size:13px;color:#777">Ce lien expire dans 1 heure. Ignorez cet e-mail si vous n’êtes pas à l’origine de la demande.</p>
      `)
    );
  }

  function sendAdminLoginCode(toEmail, customerName, code) {
    return send(
      toEmail,
      'Code de sécurité administrateur Livrici',
      wrap('Connexion administrateur', `
        <p>Bonjour ${escapeHtml(customerName || '')},</p>
        <p>Votre code de sécurité Livrici est :</p>
        <p style="font-size:30px;font-weight:900;letter-spacing:8px;text-align:center;color:#9b1735">${escapeHtml(code)}</p>
        <p style="font-size:13px;color:#777">Ce code expire dans 10 minutes. Ne le communiquez à personne.</p>
      `)
    );
  }

  function sendAccountDeletionRequest(toEmail, request) {
    return send(
      toEmail,
      `Demande de suppression de compte ${safeHeader(request.email)}`,
      wrap('Nouvelle demande de suppression', `
        <p><strong>E-mail du compte :</strong> ${escapeHtml(request.email)}</p>
        <p><strong>Nom :</strong> ${escapeHtml(request.name || 'Non renseigné')}<br>
        <strong>Type :</strong> ${escapeHtml(request.role || 'unknown')}</p>
        ${request.details ? `<p><strong>Détails :</strong><br>${escapeHtml(request.details)}</p>` : ''}
        <p>Traitez cette demande depuis le centre de signalements administrateur.</p>
      `)
    );
  }

  function sendWithdrawalAcknowledgement(toEmail, orderCode, requestId) {
    return send(
      toEmail,
      `Rétractation Livrici · ${safeHeader(orderCode)}`,
      wrap('Votre déclaration a été enregistrée', `
        <p>Votre déclaration de rétractation concernant la commande <strong>${escapeHtml(orderCode)}</strong> a été enregistrée sous la référence <strong>${escapeHtml(requestId)}</strong>.</p>
        <p>Cette confirmation atteste de la date de votre déclaration. Livrici vérifiera ensuite si le droit de rétractation s’applique à la nature des biens ou services concernés, certaines denrées et prestations de restauration pouvant relever d’exceptions légales.</p>
        <p style="font-size:13px;color:#777">Conservez cet e-mail comme accusé de réception.</p>
      `)
    );
  }

  function sendTestEmail(toEmail) {
    return send(
      toEmail,
      'Test des e-mails automatiques Livrici',
      wrap('Configuration e-mail opérationnelle ✅', `
        <p>Cet e-mail confirme que Railway peut se connecter à votre serveur SMTP et envoyer les notifications Livrici.</p>
        <p style="font-size:13px;color:#777">Test réalisé le ${escapeHtml(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }))}.</p>
      `)
    );
  }

  return {
    configured: config.configured,
    configurationErrors: [...config.errors],
    sendOrderConfirmation,
    sendNewOrderToRestaurant,
    sendOrderStatusUpdate,
    sendPasswordReset,
    sendWelcome,
    sendRestaurantAccountReady,
    sendEmailChangeVerification,
    sendAdminLoginCode,
    sendAccountDeletionRequest,
    sendWithdrawalAcknowledgement,
    sendTestEmail,
    verifyConnection,
  };
}

const defaultMailer = createMailer();

export const sendOrderConfirmation = (...args) => defaultMailer.sendOrderConfirmation(...args);
export const sendNewOrderToRestaurant = (...args) => defaultMailer.sendNewOrderToRestaurant(...args);
export const sendOrderStatusUpdate = (...args) => defaultMailer.sendOrderStatusUpdate(...args);
export const sendPasswordReset = (...args) => defaultMailer.sendPasswordReset(...args);
export const sendWelcome = (...args) => defaultMailer.sendWelcome(...args);
export const sendRestaurantAccountReady = (...args) => defaultMailer.sendRestaurantAccountReady(...args);
export const sendEmailChangeVerification = (...args) => defaultMailer.sendEmailChangeVerification(...args);
export const sendAdminLoginCode = (...args) => defaultMailer.sendAdminLoginCode(...args);
export const sendAccountDeletionRequest = (...args) => defaultMailer.sendAccountDeletionRequest(...args);
export const sendWithdrawalAcknowledgement = (...args) => defaultMailer.sendWithdrawalAcknowledgement(...args);
export const sendTestEmail = (...args) => defaultMailer.sendTestEmail(...args);
export const verifyMailerConnection = (...args) => defaultMailer.verifyConnection(...args);
export const MAILER_CONFIGURED = defaultMailer.configured;
export const MAILER_CONFIGURATION_ERRORS = defaultMailer.configurationErrors;
