import { useEffect, useState } from 'react';

const listeners = { toast: [], dialog: [] };

function emit(channel, data) { (listeners[channel] || []).forEach((fn) => fn(data)); }
function on(channel, fn) {
  listeners[channel] = [...(listeners[channel] || []), fn];
  return () => { listeners[channel] = listeners[channel].filter((f) => f !== fn); };
}

export const toast = {
  success: (msg) => emit('toast', { msg, type: 'success' }),
  error:   (msg) => emit('toast', { msg, type: 'error' }),
  info:    (msg) => emit('toast', { msg, type: 'info' }),
  warn:    (msg) => emit('toast', { msg, type: 'warning' }),
};

export function showConfirm(message, detail = '') {
  return new Promise((resolve) => { emit('dialog', { message, detail, resolve }); });
}

const ICONS = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };

export function ToastRoot() {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);

  useEffect(() => on('toast', ({ msg, type }) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((prev) => [...prev.slice(-4), { id, msg, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }), []);

  useEffect(() => on('dialog', (data) => setDialog(data)), []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e) => { if (e.key === 'Escape') dismiss(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dialog]);

  function dismiss(value) {
    if (dialog?.resolve) dialog.resolve(value);
    setDialog(null);
  }

  function removeToast(id) { setToasts((prev) => prev.filter((t) => t.id !== id)); }

  return (
    <>
      <div className="toast-container" role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast toast--${t.type}`}
            onClick={() => removeToast(t.id)}
            style={{ cursor: 'pointer' }}
            title="Cliquer pour fermer"
          >
            <span className="toast__icon" aria-hidden="true">{ICONS[t.type] || '✓'}</span>
            <span style={{ flex: 1 }}>{t.msg}</span>
            <span style={{ opacity: .5, fontSize: '16px', marginLeft: '4px' }}>×</span>
          </div>
        ))}
      </div>

      {dialog && (
        <div
          className="dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-msg"
          onClick={() => dismiss(false)}
        >
          <div className="dialog-box" onClick={(e) => e.stopPropagation()}>
            <p className="dialog-message" id="dialog-msg">{dialog.message}</p>
            {dialog.detail && <p className="dialog-detail">{dialog.detail}</p>}
            <div className="dialog-actions">
              <button className="ghost" autoFocus onClick={() => dismiss(false)}>Annuler</button>
              <button className="primary danger" style={{ background: 'var(--danger)', border: 'none' }} onClick={() => dismiss(true)}>Confirmer</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
