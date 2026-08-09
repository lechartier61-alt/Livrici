import { pool } from '../db/pool.js';
import { sendOrderConfirmation } from './mailer.js';

const MAX_ATTEMPTS = 8;

function nextDelayMinutes(attempts) {
  return Math.min(6 * 60, Math.max(1, 2 ** Math.min(attempts, 8)));
}

async function claimBatch(limit = 20) {
  const { rows } = await pool.query(
    `WITH due AS (
       SELECT id
         FROM email_outbox
        WHERE ((status IN ('pending','failed') AND next_attempt_at <= now())
           OR (status = 'processing' AND processing_started_at < now() - interval '15 minutes'))
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT $1
     )
     UPDATE email_outbox outbox
        SET status = 'processing', attempts = attempts + 1, last_error = NULL, processing_started_at = now()
       FROM due
      WHERE outbox.id = due.id
     RETURNING outbox.*`,
    [Math.min(Math.max(Number(limit) || 20, 1), 100)]
  );
  return rows;
}

async function deliver(row) {
  if (row.kind !== 'order_confirmation') {
    throw new Error(`Type d’e-mail inconnu : ${row.kind}`);
  }
  const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
  const result = await sendOrderConfirmation({ ...payload, email: row.to_email });
  if (result?.error) throw new Error(result.error);
  if (result?.mocked || result?.configured === false) throw new Error('SMTP non configuré : e-mail conservé dans la file.');
  if (result?.skipped) throw new Error(`E-mail ignoré : ${result.reason || 'destinataire invalide'}`);
  return result;
}

export async function processEmailOutbox({ limit = 20 } = {}) {
  const rows = await claimBatch(limit);
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      await deliver(row);
      await pool.query(
        `UPDATE email_outbox
            SET status = 'sent', sent_at = now(), last_error = NULL, processing_started_at = NULL, payload = '{}'::jsonb
          WHERE id = $1`,
        [row.id]
      );
      if (row.order_id) {
        await pool.query(
          'UPDATE orders SET confirmation_email_sent_at = now(), confirmation_email_error = NULL WHERE id = $1',
          [row.order_id]
        );
      }
      sent += 1;
    } catch (error) {
      const attempts = Number(row.attempts || 1);
      const dead = attempts >= MAX_ATTEMPTS;
      const message = String(error?.message || 'Échec d’envoi').slice(0, 1_000);
      const delay = nextDelayMinutes(attempts);
      await pool.query(
        `UPDATE email_outbox
            SET status = $2,
                last_error = $3,
                processing_started_at = NULL,
                next_attempt_at = now() + ($4::text || ' minutes')::interval
          WHERE id = $1`,
        [row.id, dead ? 'dead' : 'failed', message, String(delay)]
      );
      if (row.order_id) {
        await pool.query('UPDATE orders SET confirmation_email_error = $1 WHERE id = $2', [message, row.order_id]);
      }
      failed += 1;
    }
  }

  return { claimed: rows.length, sent, failed };
}
