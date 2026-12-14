import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface State {
  error?: Error;
}

/** Evita que un error en un módulo deje la app en blanco. No muestra datos sensibles. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = {};

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[Codex] Error de interfaz:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty">
        <div className="glyph">
          <AlertTriangle />
        </div>
        <h3>Algo no ha ido bien</h3>
        <p>Tus datos siguen guardados en este dispositivo. Puedes volver al inicio o recargar la aplicación.</p>
        <div className="row">
          <button
            className="btn"
            onClick={() => {
              this.setState({ error: undefined });
              location.hash = '#/';
            }}
          >
            Ir al inicio
          </button>
          <button className="btn primary" onClick={() => location.reload()}>
            Recargar
          </button>
        </div>
      </div>
    );
  }
}
