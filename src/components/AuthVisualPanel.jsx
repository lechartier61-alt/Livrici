export default function AuthVisualPanel({ variant = 'login' }) {
  const isRegister = variant === 'register';

  return (
    <aside className={`auth-visual auth-visual--${variant}`} aria-hidden="true">
      <div className="auth-visual__glow auth-visual__glow--one" />
      <div className="auth-visual__glow auth-visual__glow--two" />

      <div className="auth-visual__topline">
        <span className="auth-visual__dot" />
        <span>Livrici</span>
      </div>

      <div className="auth-visual__scene">
        <div className="auth-visual__route auth-visual__route--one" />
        <div className="auth-visual__route auth-visual__route--two" />

        <div className="auth-visual__pin auth-visual__pin--restaurant">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 3v7M10 3v7M7 7h3M8.5 10v11M16 3v18M16 3c3 1.3 3.4 6.1 0 7" />
          </svg>
        </div>

        <div className="auth-visual__pin auth-visual__pin--home">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m4 11 8-7 8 7v9H5v-9" />
            <path d="M9 20v-6h6v6" />
          </svg>
        </div>

        <div className="auth-visual__order-card">
          <span className="auth-visual__order-thumb">🍽️</span>
          <span>
            <small>Commande</small>
            <strong>En préparation</strong>
          </span>
          <i />
        </div>

        <div className="auth-visual__scooter">
          <span className="auth-visual__bag">Livrici</span>
          <span className="auth-visual__seat" />
          <span className="auth-visual__body" />
          <span className="auth-visual__handle" />
          <span className="auth-visual__wheel auth-visual__wheel--back" />
          <span className="auth-visual__wheel auth-visual__wheel--front" />
          <span className="auth-visual__rider-head" />
          <span className="auth-visual__rider-body" />
          <span className="auth-visual__rider-arm" />
        </div>
      </div>

      <div className="auth-visual__copy">
        <span>{isRegister ? 'Votre compte, en quelques secondes' : 'Votre espace personnel'}</span>
        <h2>{isRegister ? <>Commandez.<br />Suivez. Savourez.</> : <>Vos envies,<br />livrées.</>}</h2>
        <p>Local · Rapide · Simple</p>
      </div>
    </aside>
  );
}
