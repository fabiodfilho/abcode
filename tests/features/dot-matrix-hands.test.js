import { describe, expect, it } from 'vitest';
import {
  HAND_RECTS,
  LEVELS,
  LOOP_SECONDS,
  clamp,
  hash,
  mixAt,
  quantiseLevel,
  smoothstep,
} from '../../src/features/dot-matrix-hands.js';

describe('dot-matrix-hands math primitives', () => {
  it('mantém constantes e geometria da folha de mãos conforme especificação', () => {
    expect(LOOP_SECONDS).toBe(20);
    expect(LEVELS).toEqual([0, 0.26, 0.52, 0.78, 1]);
    expect(HAND_RECTS.LA).toEqual([0, 0.06, 0.47, 0.4]);
    expect(HAND_RECTS.RA).toEqual([0.53, 0.06, 0.47, 0.4]);
    expect(HAND_RECTS.LB).toEqual([0, 0.55, 0.47, 0.4]);
    expect(HAND_RECTS.RB).toEqual([0.53, 0.55, 0.47, 0.4]);
  });

  it('calcula hash determinístico no intervalo [0, 1)', () => {
    const a = hash(10, 20);
    const b = hash(10, 20);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
  });

  it('aplica clamp, smoothstep e janela de transição mixAt corretamente', () => {
    expect(clamp(-2, 0, 1)).toBe(0);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 5);

    // Mão direita abre em 2.4s e fecha em 10.4s (duração 1.6s)
    expect(mixAt(0, 2.4, 10.4, 1.6)).toBe(0);
    expect(mixAt(6, 2.4, 10.4, 1.6)).toBe(1);
    expect(mixAt(15, 2.4, 10.4, 1.6)).toBe(0);
  });

  it('quantiza luminância para os 5 níveis de halftone LED', () => {
    expect(quantiseLevel(0.05)).toBe(0);
    expect(quantiseLevel(0.2)).toBe(0.26);
    expect(quantiseLevel(0.5)).toBe(0.52);
    expect(quantiseLevel(0.75)).toBe(0.78);
    expect(quantiseLevel(0.95)).toBe(1);
  });
});
