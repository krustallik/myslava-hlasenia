import { describe, expect, it } from 'vitest';
import { area, isInArea } from '../../src/domain/area.js';

describe('the area of Myslava', () => {
  it.each([
    ['the middle of the village', 48.7125, 21.1985, true],
    ['the centre of Košice', 48.7208, 21.2577, false],
    ['the airport', 48.6631, 21.2411, false],
    ['Paris', 48.8566, 2.3522, false],
    ['swapped coordinates', 21.1985, 48.7125, false],
    ['no number', NaN, 21.1985, false],
  ])('%s', (_name, latitude, longitude, inside) => {
    expect(isInArea({ latitude, longitude })).toBe(inside);
  });

  it('is more exact than a rectangle around the border', () => {
    const { west, south, east, north } = area.bounds;
    const corners = [
      [south, west],
      [south, east],
      [north, west],
      [north, east],
    ];
    expect(corners.map(([latitude, longitude]) => isInArea({ latitude, longitude }))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('has the size the land register gives, about 7 square kilometres', () => {
    let sum = 0;
    for (let i = 1; i < area.boundary.length; i += 1) {
      const [x1, y1] = area.boundary[i - 1];
      const [x2, y2] = area.boundary[i];
      sum += x1 * y2 - x2 * y1;
    }
    const squareKilometres = (Math.abs(sum) / 2) * 111.2 ** 2 * Math.cos((48.713 * Math.PI) / 180);
    expect(squareKilometres).toBeCloseTo(7.0, 1);
  });

  it('decides fast enough for a list of the whole city', () => {
    const started = performance.now();
    for (let i = 0; i < 50_000; i += 1) isInArea({ latitude: 48.7 + (i % 100) / 5000, longitude: 21.19 });
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
