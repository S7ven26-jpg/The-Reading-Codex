import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from 'react';

export interface PanZoom {
  x: number;
  y: number;
  k: number;
}

/**
 * Desplazamiento y zoom para mapas y grafos: arrastrar con ratón o dedo, rueda/trackpad,
 * pellizco con dos dedos (iPhone/iPad) y botones. Sin dependencias.
 */
export function usePanZoom(ref: RefObject<HTMLElement | null>, opts: { min?: number; max?: number } = {}) {
  const min = opts.min ?? 0.5;
  const max = opts.max ?? 6;
  const [t, setT] = useState<PanZoom>({ x: 0, y: 0, k: 1 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ x: number; y: number; dist?: number } | null>(null);
  const moved = useRef(false);

  const clampK = useCallback((k: number) => Math.min(max, Math.max(min, k)), [min, max]);

  /** Zoom manteniendo fijo el punto (px, py) relativo al contenedor. */
  const zoomAt = useCallback(
    (factor: number, px?: number, py?: number) => {
      setT((cur) => {
        const rect = ref.current?.getBoundingClientRect();
        const cx = px ?? (rect ? rect.width / 2 : 0);
        const cy = py ?? (rect ? rect.height / 2 : 0);
        const k = clampK(cur.k * factor);
        const r = k / cur.k;
        return { k, x: cx - (cx - cur.x) * r, y: cy - (cy - cur.y) * r };
      });
    },
    [ref, clampK]
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref, zoomAt]);

  const onPointerDown = (e: RPointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-no-pan]')) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      /* puntero sintético o ya liberado */
    }
    moved.current = false;
    last.current = null;
  };

  const onPointerMove = (e: RPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointers.current.values());
    const rect = ref.current?.getBoundingClientRect();
    if (pts.length === 1) {
      const p = pts[0];
      if (last.current) {
        const dx = p.x - last.current.x;
        const dy = p.y - last.current.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved.current = true;
        setT((cur) => ({ ...cur, x: cur.x + dx, y: cur.y + dy }));
      }
      last.current = { x: p.x, y: p.y };
    } else if (pts.length >= 2 && rect) {
      const [a, b] = pts;
      const mid = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (last.current?.dist) {
        moved.current = true;
        zoomAt(dist / last.current.dist, mid.x, mid.y);
      }
      last.current = { x: mid.x + rect.left, y: mid.y + rect.top, dist };
    }
  };

  const onPointerUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    last.current = null;
  };

  return {
    t,
    setT,
    zoomIn: () => zoomAt(1.3),
    zoomOut: () => zoomAt(1 / 1.3),
    reset: () => setT({ x: 0, y: 0, k: 1 }),
    /** true si el último gesto fue un arrastre (para no confundirlo con un clic). */
    wasDrag: () => moved.current,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
  };
}
