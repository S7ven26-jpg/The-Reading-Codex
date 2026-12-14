import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';

/** Aviso de nueva versión: la actualización nunca se aplica sin que el usuario la acepte. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisterError(error) {
      console.warn('[Codex] No se pudo registrar el service worker', error);
    }
  });

  if (!needRefresh) return null;
  return (
    <div className="update-banner" role="alert">
      <RefreshCw size={16} />
      <span>Hay una nueva versión disponible</span>
      <button className="btn sm ghost" onClick={() => setNeedRefresh(false)}>
        Después
      </button>
      <button className="btn sm primary" onClick={() => updateServiceWorker(true)}>
        Actualizar
      </button>
    </div>
  );
}
