/** Enveloppe les handlers async pour propager les erreurs proprement. */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** Middleware d'erreur final. */
export function errorHandler(err, req, res, _next) {
  console.error('[error]', err);
  if (err.name === 'ZodError') {
    return res.status(400).json({ error: 'Données invalides.', details: err.issues || err.errors || [] });
  }
  if (err.code === '23505') { // violation contrainte unique PostgreSQL
    return res.status(409).json({ error: 'Cette ressource existe déjà.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Fichier trop volumineux.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Requête trop volumineuse.' });
  const status = Number(err.status) >= 400 && Number(err.status) < 600 ? Number(err.status) : 500;
  const exposeMessage = status < 500 || process.env.NODE_ENV !== 'production';
  res.status(status).json({
    error: exposeMessage && err.message ? err.message : 'Erreur serveur.',
    ...(Number.isFinite(err.remainingSeconds) ? { remainingSeconds: err.remainingSeconds } : {}),
  });
}
