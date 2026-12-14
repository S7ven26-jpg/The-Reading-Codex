import { describe, expect, it } from 'vitest';
import { currentStreak, longestStreak } from './stats';
import { localDay } from './util';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDay(d);
};

describe('rachas', () => {
  it('cuenta días consecutivos hasta hoy', () => {
    expect(currentStreak(new Set([daysAgo(0), daysAgo(1), daysAgo(2), daysAgo(4)]))).toBe(3);
  });
  it('mantiene la racha si hoy aún no se ha leído', () => {
    expect(currentStreak(new Set([daysAgo(1), daysAgo(2)]))).toBe(2);
  });
  it('racha cero sin actividad reciente', () => {
    expect(currentStreak(new Set([daysAgo(3)]))).toBe(0);
  });
  it('calcula la racha más larga', () => {
    expect(longestStreak(new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-02-10']))).toBe(3);
  });
});
