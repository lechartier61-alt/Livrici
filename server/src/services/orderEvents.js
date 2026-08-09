export async function addOrderEvent(db, {
  orderId,
  actor = null,
  type,
  fromStatus = null,
  toStatus = null,
  message = '',
  data = {},
}) {
  await db.query(
    `INSERT INTO order_events
       (order_id, actor_user_id, actor_role, event_type, from_status, to_status, message, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [orderId, actor?.id || null, actor?.role || 'system', type, fromStatus, toStatus, message, JSON.stringify(data || {})]
  );
}

