export function Card({ title, children }) {
  return (
    <div className="card-section">
      {title && <h2>{title}</h2>}
      {children}
    </div>
  );
}

export function Field({ label, hint, children, required }) {
  const generatedId = useId();
  const childId = isValidElement(children) ? (children.props.id || generatedId) : undefined;
  const control = isValidElement(children) && childId ? cloneElement(children, { id: childId }) : children;
  return (
    <div className="field">
      {label && (
        <label htmlFor={childId}>
          {label}
          {required && <span style={{ color: 'var(--danger)', marginLeft: '3px' }}>*</span>}
          {hint && <small style={{ marginLeft: '6px', fontWeight: 400, color: 'var(--muted)' }}>— {hint}</small>}
        </label>
      )}
      {control}
    </div>
  );
}
import { cloneElement, isValidElement, useId } from 'react';
