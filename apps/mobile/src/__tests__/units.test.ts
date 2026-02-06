import { convertDistance, formatDistance, formatPace, formatPaceRange } from '../utils/units';

describe('units utils', () => {
  it('converts distance to miles', () => {
    const miles = convertDistance(10, 'mi');
    expect(miles).toBeCloseTo(6.21371, 4);
  });

  it('formats distance with unit', () => {
    expect(formatDistance(5, 'km')).toBe('5.0 km');
  });

  it('formats pace for miles', () => {
    const pace = formatPace(5, 'mi'); // 5 min/km -> ~8:03 min/mi
    expect(pace).toContain('/mi');
  });

  it('formats pace range across unit conversion', () => {
    const range = formatPaceRange(4.5, 5.0, 'min/km', 'mi');
    expect(range).toContain('min/mi');
  });
});
