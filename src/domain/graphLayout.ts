/**
 * Distribución de grafos dirigida por fuerzas (Fruchterman–Reingold), sin dependencias.
 * Determinista: mismas entradas → mismas posiciones (los nodos no "saltan" al recargar).
 */
export interface Point {
  x: number;
  y: number;
}

export function forceLayout(
  nodeIds: string[],
  edges: { from: string; to: string }[],
  opts: { width: number; height: number; iterations?: number; pinned?: Map<string, Point> }
): Map<string, Point> {
  const { width, height } = opts;
  const n = nodeIds.length;
  const pos = new Map<string, Point>();
  if (n === 0) return pos;
  const cx = width / 2;
  const cy = height / 2;
  const r0 = Math.min(width, height) * 0.35;
  nodeIds.forEach((id, i) => {
    const pinned = opts.pinned?.get(id);
    const a = (i / n) * Math.PI * 2;
    pos.set(id, pinned ? { ...pinned } : { x: cx + Math.cos(a) * r0, y: cy + Math.sin(a) * r0 });
  });
  if (n === 1) {
    if (!opts.pinned?.has(nodeIds[0])) pos.set(nodeIds[0], { x: cx, y: cy });
    return pos;
  }
  const k = Math.sqrt((width * height) / n) * 0.75;
  const iterations = opts.iterations ?? 300;
  let t = Math.min(width, height) / 8;
  const valid = edges.filter((e) => pos.has(e.from) && pos.has(e.to) && e.from !== e.to);

  for (let it = 0; it < iterations; it++) {
    const disp = new Map<string, Point>(nodeIds.map((id) => [id, { x: 0, y: 0 }]));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = pos.get(nodeIds[i])!;
        const b = pos.get(nodeIds[j])!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.01) {
          dx = 0.01 * (i - j);
          dy = 0.01;
          d = 0.02;
        }
        const f = (k * k) / d;
        const da = disp.get(nodeIds[i])!;
        const db = disp.get(nodeIds[j])!;
        da.x += (dx / d) * f;
        da.y += (dy / d) * f;
        db.x -= (dx / d) * f;
        db.y -= (dy / d) * f;
      }
    }
    for (const e of valid) {
      const a = pos.get(e.from)!;
      const b = pos.get(e.to)!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.max(0.01, Math.hypot(dx, dy));
      const f = (d * d) / k;
      const da = disp.get(e.from)!;
      const db = disp.get(e.to)!;
      da.x -= (dx / d) * f;
      da.y -= (dy / d) * f;
      db.x += (dx / d) * f;
      db.y += (dy / d) * f;
    }
    for (const id of nodeIds) {
      if (opts.pinned?.has(id)) continue;
      const p = pos.get(id)!;
      const d = disp.get(id)!;
      // Gravedad suave hacia el centro: evita que componentes sueltos se alejen.
      d.x += (cx - p.x) * 0.02 * k * 0.05;
      d.y += (cy - p.y) * 0.02 * k * 0.05;
      const len = Math.max(0.01, Math.hypot(d.x, d.y));
      p.x += (d.x / len) * Math.min(len, t);
      p.y += (d.y / len) * Math.min(len, t);
      p.x = Math.min(width - 40, Math.max(40, p.x));
      p.y = Math.min(height - 40, Math.max(40, p.y));
    }
    t *= 0.985;
  }
  return pos;
}

/** Nodos a distancia ≤ depth del nodo central (red egocéntrica). */
export function egoNetwork(center: string, edges: { from: string; to: string }[], depth: number): Set<string> {
  const keep = new Set([center]);
  let frontier = [center];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const e of edges) {
      for (const [a, b] of [
        [e.from, e.to],
        [e.to, e.from]
      ])
        if (frontier.includes(a) && !keep.has(b)) {
          keep.add(b);
          next.push(b);
        }
    }
    frontier = next;
  }
  return keep;
}
