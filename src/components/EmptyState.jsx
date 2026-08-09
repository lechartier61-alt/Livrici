import { navigate } from '../services/router.js';

export default function EmptyState({ title, text, actionLabel, actionPath, onAction, icon }) {
  return (
    <div className="empty-state" role="status">
      <div className="empty-state__icon" aria-hidden="true">
        {icon || (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 8v4M12 16h.01"/>
          </svg>
        )}
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {actionLabel && (actionPath || onAction) && (
        <button className="primary" onClick={() => onAction ? onAction() : navigate(actionPath)}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
