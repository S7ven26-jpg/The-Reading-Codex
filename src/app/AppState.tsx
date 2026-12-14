import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { Modal } from '../components/ui/Modal';

interface Toast {
  id: number;
  message: string;
  kind: 'ok' | 'error';
}

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** Exige escribir este texto para confirmar (acciones irreversibles). */
  typeToConfirm?: string;
}

interface AppStateValue {
  /** Confirmación del modo Libre: solo dura la sesión actual de la app. */
  freeConfirmed: boolean;
  setFreeConfirmed: (v: boolean) => void;
  toast: (message: string, kind?: Toast['kind']) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  /** Ejecuta una acción mostrando el error al usuario si falla. */
  run: <T>(fn: () => Promise<T>, okMessage?: string) => Promise<T | undefined>;
}

const Ctx = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [freeConfirmed, setFreeConfirmed] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');
  const nextId = useRef(1);

  const toast = useCallback((message: string, kind: Toast['kind'] = 'ok') => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 3200);
  }, []);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setTyped('');
        setPending({ ...opts, resolve });
      }),
    []
  );

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, okMessage?: string) => {
      try {
        const r = await fn();
        if (okMessage) toast(okMessage);
        return r;
      } catch (e) {
        console.error(e);
        toast(e instanceof Error ? e.message : 'Ha ocurrido un error inesperado', 'error');
        return undefined;
      }
    },
    [toast]
  );

  const close = (v: boolean) => {
    pending?.resolve(v);
    setPending(null);
  };

  const value = useMemo(() => ({ freeConfirmed, setFreeConfirmed, toast, confirm, run }), [freeConfirmed, toast, confirm, run]);
  const blocked = !!pending?.typeToConfirm && typed.trim() !== pending.typeToConfirm;

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}>
            {t.kind === 'error' ? <AlertTriangle size={18} color="var(--c-danger)" /> : <CheckCircle2 size={18} color="var(--c-success)" />}
            <span className="grow">{t.message}</span>
            <button className="icon-btn" style={{ width: 32, height: 32 }} aria-label="Cerrar aviso" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      <Modal
        open={!!pending}
        title={pending?.title ?? ''}
        onClose={() => close(false)}
        footer={
          <>
            <button className="btn ghost" onClick={() => close(false)}>
              Cancelar
            </button>
            <button className={`btn ${pending?.danger ? 'danger solid' : 'primary'}`} disabled={blocked} onClick={() => close(true)}>
              {pending?.confirmLabel ?? 'Confirmar'}
            </button>
          </>
        }
      >
        <div className="stack">
          <div className="muted">{pending?.message}</div>
          {pending?.typeToConfirm && (
            <div className="field">
              <label htmlFor="confirm-type">
                Escribe «{pending.typeToConfirm}» para confirmar
              </label>
              <input id="confirm-type" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </div>
          )}
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

export function useAppState(): AppStateValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppState fuera de AppStateProvider');
  return v;
}
