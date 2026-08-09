function DeliveryIcon() {
  return (
    <svg className="mode-switch__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 7.5h10.2v8.2H3.5z" />
      <path d="M13.7 10h3.4l3.4 3.4v2.3h-6.8z" />
      <path d="M6.2 7.5V5.8h5.2v1.7" />
      <circle cx="7.2" cy="17.3" r="1.8" />
      <circle cx="17.5" cy="17.3" r="1.8" />
      <path d="M5.2 11.4h5.9" />
    </svg>
  );
}

function PickupIcon() {
  return (
    <svg className="mode-switch__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8.4h14l-1 11H6z" />
      <path d="M8.4 8.4V6.8a3.6 3.6 0 0 1 7.2 0v1.6" />
      <path d="M9 12.2h6" />
      <path d="M12 10.7v3" />
    </svg>
  );
}

export default function ModeSwitch({ mode, setMode }) {
  return (
    <div className="mode-switch" role="group" aria-label="Mode de commande">
      <button
        type="button"
        className={mode === 'delivery' ? 'active' : ''}
        onClick={() => setMode('delivery')}
        aria-pressed={mode === 'delivery'}
      >
        <span className="mode-switch__icon-shell"><DeliveryIcon /></span>
        <span className="mode-switch__copy"><strong>Livraison</strong><small>À votre adresse</small></span>
      </button>
      <button
        type="button"
        className={mode === 'pickup' ? 'active' : ''}
        onClick={() => setMode('pickup')}
        aria-pressed={mode === 'pickup'}
      >
        <span className="mode-switch__icon-shell"><PickupIcon /></span>
        <span className="mode-switch__copy"><strong>Retrait</strong><small>Sur place</small></span>
      </button>
    </div>
  );
}
