import 'dotenv/config';

const { sendTestEmail, verifyMailerConnection } = await import('../services/mailer.js');

const recipient = String(
  process.env.EMAIL_TEST_TO || process.env.ADMIN_EMAIL || process.env.SMTP_USER || ''
).trim();

if (!recipient) {
  console.error('[email:test] Définissez EMAIL_TEST_TO, ADMIN_EMAIL ou SMTP_USER.');
  process.exitCode = 1;
} else {
  const diagnostic = await verifyMailerConnection();
  if (!diagnostic.ok) {
    console.error(`[email:test] ${diagnostic.message}`);
    for (const error of diagnostic.errors || []) console.error(`[email:test] ${error}`);
    if (diagnostic.error) console.error(`[email:test] ${diagnostic.error}`);
    process.exitCode = 1;
  } else {
    console.log('[email:test] Connexion SMTP vérifiée. Envoi du message…');
    const result = await sendTestEmail(recipient);
    if (result?.error || result?.mocked || result?.skipped) {
      console.error(`[email:test] Échec : ${result?.error || result?.reason || 'SMTP non configuré'}`);
      process.exitCode = 1;
    } else {
      console.log(`[email:test] ✓ E-mail envoyé à ${recipient}.`);
    }
  }
}
