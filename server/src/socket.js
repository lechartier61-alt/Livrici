import { createHash, timingSafeEqual } from 'node:crypto';
import { Server } from 'socket.io';
import { pool } from './db/pool.js';
import { verifyAuthToken } from './middleware/auth.js';
import { driverOfferSafeOrder } from './services/orderPrivacy.js';

let io = null;

function readCookie(header, name) {
  const parts = String(header || '').split(';');
  for (const part of parts) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

async function currentUserFromSocket(socket) {
  const token = readCookie(socket.handshake.headers.cookie, 'token');
  if (!token) return null;
  try {
    const claims = verifyAuthToken(token);
    const { rows } = await pool.query(
      `SELECT u.id, u.role, u.restaurant_id, u.blocked, u.session_version,
              r.deleted_at AS restaurant_deleted
         FROM users u LEFT JOIN restaurants r ON r.id = u.restaurant_id
        WHERE u.id = $1`,
      [claims.id]
    );
    const user = rows[0];
    if (!user || user.blocked || (user.role === 'restaurant' && (!user.restaurant_id || user.restaurant_deleted)) || Number(claims.ver || 0) !== Number(user.session_version || 0)) return null;
    return { id: user.id, role: user.role, restaurantId: user.restaurant_id || null };
  } catch {
    return null;
  }
}

function tokenMatches(token, expectedHash) {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(createHash('sha256').update(String(token)).digest('hex'));
  const expected = Buffer.from(String(expectedHash));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function canJoin(socket, request) {
  const room = typeof request === 'string' ? request : String(request?.room || '');
  const trackingToken = typeof request === 'object' ? request?.trackingToken : '';
  if (!room || room.length > 120) return null;

  // Les droits sont relus lors de chaque inscription à une room.
  const user = await currentUserFromSocket(socket);
  socket.data.user = user;

  if (room === 'drivers') {
    return user && ['driver', 'admin'].includes(user.role) ? room : null;
  }

  if (room.startsWith('restaurant:')) {
    const restaurantId = room.slice('restaurant:'.length);
    if (user?.role === 'admin' || (user?.role === 'restaurant' && user.restaurantId === restaurantId)) return room;
    return null;
  }

  if (room.startsWith('order:')) {
    const code = room.slice('order:'.length);
    const { rows } = await pool.query(
      'SELECT customer_id, restaurant_id, courier_id, tracking_token_hash FROM orders WHERE code = $1',
      [code]
    );
    const order = rows[0];
    if (!order) return null;
    const allowedUser = user && (
      user.role === 'admin' ||
      order.customer_id === user.id ||
      (user.role === 'restaurant' && order.restaurant_id === user.restaurantId) ||
      (user.role === 'driver' && order.courier_id === user.id)
    );
    if (allowedUser || tokenMatches(trackingToken, order.tracking_token_hash)) return room;
  }

  if (room.startsWith('order-share:')) {
    const code = room.slice('order-share:'.length);
    const { rows } = await pool.query(
      'SELECT share_tracking_token_hash FROM orders WHERE code = $1',
      [code]
    );
    if (rows[0] && tokenMatches(trackingToken, rows[0].share_tracking_token_hash)) return room;
  }

  return null;
}

export function initSocket(httpServer, clientOrigin = '') {
  let configuredOrigin = '';
  try { configuredOrigin = clientOrigin ? new URL(clientOrigin).origin : ''; } catch { configuredOrigin = ''; }
  io = new Server(httpServer, {
    ...(clientOrigin ? { cors: { origin: clientOrigin, credentials: true } } : {}),
    maxHttpBufferSize: 100_000,
    allowRequest(req, callback) {
      const origin = req.headers.origin;
      if (!origin) return callback(null, true);
      try {
        const requestOrigin = new URL(origin).origin;
        const sameOrigin = requestOrigin === `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
        const originUrl = new URL(requestOrigin);
        const localDevelopment = process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '::1'].includes(originUrl.hostname);
        return callback(null, sameOrigin || localDevelopment || Boolean(configuredOrigin && requestOrigin === configuredOrigin));
      } catch {
        return callback(null, false);
      }
    },
  });

  io.on('connection', (socket) => {
    socket.on('join', async (requests, acknowledge) => {
      const now = Date.now();
      if (!socket.data.joinWindow || now - socket.data.joinWindow > 60_000) {
        socket.data.joinWindow = now;
        socket.data.joinCount = 0;
      }
      socket.data.joinCount += 1;
      if (socket.data.joinCount > 100) return socket.disconnect(true);
      try {
        const list = (Array.isArray(requests) ? requests : [requests]).slice(0, 50);
        const joined = [];
        for (const request of list) {
          const room = await canJoin(socket, request);
          if (room) { await socket.join(room); joined.push(room); }
        }
        if (typeof acknowledge === 'function') acknowledge({ joined });
      } catch {
        if (typeof acknowledge === 'function') acknowledge({ joined: [], error: 'indisponible' });
      }
    });
    socket.on('leave', (requests) => {
      for (const request of (Array.isArray(requests) ? requests : [requests])) {
        const room = typeof request === 'string' ? request : request?.room;
        if (room) socket.leave(room);
      }
    });
  });

  console.log('  🔌 WebSocket sécurisé prêt (Socket.io)');
  return io;
}

function restaurantSafeOrder(order) {
  const { courierNote, ...safe } = order;
  return safe;
}

export function emitNewOrder(order) {
  if (!io) return;
  io.to(`restaurant:${order.restaurantId}`).emit('order:new', restaurantSafeOrder(order));
}

function trackingSafeOrder(order) {
  const { phone, messages, customerId, ...safe } = order;
  return safe;
}

function shareSafeOrder(order) {
  const { deliveryCode, note, restaurantNote, courierNote, address, customerName, ...safe } = trackingSafeOrder(order);
  return safe;
}

export function emitOrderUpdate(order) {
  if (!io) return;
  io.to(`order:${order.code}`).emit('order:update', trackingSafeOrder(order));
  io.to(`order-share:${order.code}`).emit('order:update', shareSafeOrder(order));
  io.to(`restaurant:${order.restaurantId}`).emit('order:update', restaurantSafeOrder(order));
  if (['En attente de livreur', 'Livreur assigné', 'Prête', 'En livraison', 'Arrivé', 'Déposée', 'Livrée'].includes(order.status)) {
    // La room globale ne reçoit jamais l'identité ni l'adresse exacte du client.
    io.to('drivers').emit('order:available', driverOfferSafeOrder(order));
  }
}

export function emitOrderLocation(code, loc) {
  if (!io) return;
  io.to(`order:${code}`).emit('order:location', { code, ...loc });
  io.to(`order-share:${code}`).emit('order:location', { code, ...loc });
}
