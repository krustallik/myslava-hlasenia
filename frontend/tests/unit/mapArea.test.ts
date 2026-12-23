import { describe, expect, it } from 'vitest';
import { isInArea, isNearArea } from '@shared/map/area';
import { AREA } from './support/area';

describe('isInArea', () => {
  it('knows the inside from the outside on every side', () => {
    expect(isInArea(AREA, { latitude: 48.705, longitude: 21.205 })).toBe(true);
    for (const [latitude, longitude] of [
      [48.6899, 21.205],
      [48.7201, 21.205],
      [48.705, 21.1899],
      [48.705, 21.2201],
    ]) {
      expect(isInArea(AREA, { latitude, longitude })).toBe(false);
    }
  });

  it('does not count a bay of the border as inside', () => {
    const boundary: typeof AREA.boundary = [
      [0, 0],
      [4, 0],
      [4, 4],
      [2, 1],
      [0, 4],
      [0, 0],
    ];
    const area = { ...AREA, boundary };
    expect(isInArea(area, { latitude: 3, longitude: 2 })).toBe(false);
    expect(isInArea(area, { latitude: 0.5, longitude: 2 })).toBe(true);
  });
});

describe('isNearArea', () => {
  it.each([
    ['to the north', 48.7205, 21.205, 55.6],
    ['to the west, where a degree is shorter', 48.705, 21.1895, 36.7],
    ['behind a corner', 48.7205, 21.2205, 66.6],
  ])('knows how far away a place %s is', (_name, latitude, longitude, metres) => {
    expect([-1, 1].map((more) => isNearArea(AREA, { latitude, longitude }, metres + more))).toEqual([false, true]);
  });

  it('takes a place inside for near', () => {
    expect(isNearArea(AREA, { latitude: 48.705, longitude: 21.205 }, 0)).toBe(true);
  });
});
