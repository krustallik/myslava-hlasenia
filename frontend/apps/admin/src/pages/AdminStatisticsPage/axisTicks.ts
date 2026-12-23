/** Round numbers for the axis of a chart: from zero to just above the highest value, at most five of them. */
export function axisTicks(highest: number): number[] {
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const round = [1, 2, 5, 10].map((size) => size * power).find((size) => size >= rough)!;
  // Reports and visits are whole numbers, so the lines are never closer than one.
  const step = Math.max(1, round);
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step);
}
