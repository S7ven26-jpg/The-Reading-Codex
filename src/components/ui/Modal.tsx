import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Diálogo accesible basado en <dialog> nativo (foco atrapado y Escape incluidos). */
export function Modal(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!props.open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      className={`modal ${props.wide ? 'wide' : ''}`}
      aria-label={props.title}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) props.onClose(); // clic en el fondo
      }}
    >
      {props.open && (
        <>
          <div className="modal-header">
            <h2>{props.title}</h2>
            <button className="icon-btn" onClick={props.onClose} aria-label="Cerrar">
              <X size={20} />
            </button>
          </div>
          <div className="modal-body">{props.children}</div>
          {props.footer && <div className="modal-footer">{props.footer}</div>}
        </>
      )}
    </dialog>
  );
}
