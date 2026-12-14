import { describe, expect, it } from 'vitest';
import { egoNetwork, forceLayout } from './graphLayout';

describe('grafo', () => {
  const edges = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'c', to: 'd' }
  ];
  it('es determinista y mantiene los nodos dentro del lienzo', () => {
    const a = forceLayout(['a', 'b', 'c', 'd'], edges, { width: 1000, height: 680 });
    const b = forceLayout(['a', 'b', 'c', 'd'], edges, { width: 1000, height: 680 });
    expect([...a.entries()]).toEqual([...b.entries()]);
    for (const p of a.values()) {
      expect(p.x).toBeGreaterThanOrEqual(40);
      expect(p.x).toBeLessThanOrEqual(960);
    }
  });
  it('respeta los nodos fijados por el usuario', () => {
    const pos = forceLayout(['a', 'b'], edges, { width: 1000, height: 680, pinned: new Map([['a', { x: 100, y: 100 }]]) });
    expect(pos.get('a')).toEqual({ x: 100, y: 100 });
  });
  it('calcula la red egocéntrica por profundidad', () => {
    expect([...egoNetwork('a', edges, 1)].sort()).toEqual(['a', 'b']);
    expect([...egoNetwork('a', edges, 2)].sort()).toEqual(['a', 'b', 'c']);
  });
});
