import { Component } from 'react';
import { navigate } from '../services/router.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[Livrici] Erreur React :', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg, #fbf8f4)', padding: '24px',
      }}>
        <div style={{
          background: 'var(--card, #fff)', border: '1px solid var(--line, #eadfd7)',
          borderRadius: '20px', padding: '40px 36px', maxWidth: '480px', width: '100%',
          textAlign: 'center',
        }}>
          <div style={{ fontSize: '52px', marginBottom: '16px' }}>⚠️</div>
          <h1 style={{ fontSize: '26px', margin: '0 0 10px', letterSpacing: '-.02em' }}>
            Quelque chose s'est mal passé
          </h1>
          <p style={{ color: 'var(--muted)', margin: '0 0 8px', lineHeight: '1.5' }}>
            Une erreur inattendue a interrompu l'application.
          </p>
          <details style={{ textAlign: 'left', margin: '12px 0 24px', fontSize: '12px', color: 'var(--muted)' }}>
            <summary style={{ cursor: 'pointer', marginBottom: '6px' }}>Détail technique</summary>
            <code style={{ display: 'block', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: 'var(--soft)', padding: '8px', borderRadius: '8px' }}>
              {String(this.state.error?.message || this.state.error)}
            </code>
          </details>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              className="primary"
              onClick={() => { this.setState({ error: null }); navigate('/'); }}
            >
              Retour à l'accueil
            </button>
            <button
              className="ghost"
              onClick={() => window.location.reload()}
            >
              Recharger la page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
