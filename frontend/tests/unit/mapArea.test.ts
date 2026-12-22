import { describe, expect, it } from 'vitest';
import { isInArea } from '@shared/map/area';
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
