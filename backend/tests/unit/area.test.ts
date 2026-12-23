import { describe, expect, it } from 'vitest';
import { area, isInArea, isNearArea } from '../../src/domain/area.js';
import { behindTheBorder, DEGREE } from '../support/area.js';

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
    // Time of the processor, not of the clock: other programs on the computer must not decide the result.
    const started = process.cpuUsage();
    // Every place is behind the border, but not far from it.
    for (let i = 0; i < 50_000; i += 1) isNearArea({ latitude: 48.7 + (i % 100) / 50_000, longitude: 21.1785 }, 100);
    expect(process.cpuUsage(started).user / 1000).toBeLessThan(2000);
  });

  it.each([1, 20, 90, 110, 5000])('knows that a place is %d metres behind the border', (metres) => {
    const [west, latitude] = area.boundary.reduce((outermost, point) => (point[0] < outermost[0] ? point : outermost));
    const longitude = west - metres / (DEGREE * Math.cos((latitude * Math.PI) / 180));
    for (const place of [behindTheBorder(metres), { latitude, longitude }]) {
      expect([0.95, 1.05].map((share) => isNearArea(place, metres * share))).toEqual([false, true]);
    }
  });

  it('takes a place inside for near, and one without a number for far', () => {
    expect(isNearArea({ latitude: 48.7125, longitude: 21.1985 }, 0)).toBe(true);
    expect(isNearArea({ latitude: NaN, longitude: 21.1985 }, 100)).toBe(false);
  });
});
