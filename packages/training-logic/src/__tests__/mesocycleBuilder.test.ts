import { MesocycleBuilder, MesocycleConfig } from '../mesocycleBuilder';

describe('MesocycleBuilder', () => {
  let builder: MesocycleBuilder;

  beforeEach(() => {
    builder = new MesocycleBuilder();
  });

  const createConfig = (overrides: Partial<MesocycleConfig> = {}): MesocycleConfig => ({
    startDate: new Date('2026-01-06'),
    raceDate: new Date('2026-04-26'), // ~16 weeks
    goalDistance: 'marathon',
    startingVolumeKm: 40,
    targetVolumeKm: 70,
    experienceLevel: 'intermediate',
    ...overrides,
  });

  describe('build', () => {
    it('should create correct number of weeks', () => {
      const config = createConfig();
      const result = builder.build(config);

      expect(result.totalWeeks).toBe(16);
      expect(result.weeks.length).toBe(16);
    });

    it('should include all training phases', () => {
      const config = createConfig();
      const result = builder.build(config);

      const phases = result.weeks.map(w => w.phase);
      expect(phases).toContain('base');
      expect(phases).toContain('build1');
      expect(phases).toContain('build2');
      expect(phases).toContain('peak');
      expect(phases).toContain('taper');
      expect(phases).toContain('race');
    });

    it('should have 3 taper weeks for marathon', () => {
      const config = createConfig({ goalDistance: 'marathon' });
      const result = builder.build(config);

      const taperWeeks = result.weeks.filter(w => w.phase === 'taper');
      expect(taperWeeks.length).toBe(3);
    });

    it('should have 1 taper week for 5k', () => {
      const config = createConfig({
        goalDistance: '5k',
        targetVolumeKm: 50,
      });
      const result = builder.build(config);

      const taperWeeks = result.weeks.filter(w => w.phase === 'taper');
      expect(taperWeeks.length).toBe(1);
    });

    it('should include cutback weeks every 4th week', () => {
      const config = createConfig();
      const result = builder.build(config);

      // Check that week 4, 8, 12 are cutback weeks (before taper)
      const trainingWeeks = result.weeks.filter(
        w => !['taper', 'race'].includes(w.phase)
      );

      trainingWeeks.forEach((week, index) => {
        const weekNumber = index + 1;
        if (weekNumber % 4 === 0) {
          expect(week.isCutback).toBe(true);
        }
      });
    });

    it('should progressively increase volume', () => {
      const config = createConfig();
      const result = builder.build(config);

      // Get non-cutback training weeks (excluding taper and race)
      const trainingWeeks = result.weeks.filter(
        w => !w.isCutback && !['taper', 'race'].includes(w.phase)
      );

      // Volume should generally increase (with some tolerance for rounding)
      for (let i = 1; i < Math.min(trainingWeeks.length, 6); i++) {
        expect(trainingWeeks[i].targetVolumeKm).toBeGreaterThanOrEqual(
          trainingWeeks[i - 1].targetVolumeKm * 0.95 // Allow 5% tolerance
        );
      }
    });

    it('should reduce volume during taper', () => {
      const config = createConfig();
      const result = builder.build(config);

      const peakWeek = result.weeks.find(w => w.phase === 'peak');
      const taperWeeks = result.weeks.filter(w => w.phase === 'taper');
      const raceWeek = result.weeks.find(w => w.phase === 'race');

      expect(peakWeek).toBeDefined();
      expect(taperWeeks.length).toBeGreaterThan(0);
      expect(raceWeek).toBeDefined();

      // Each taper week should be less than the previous
      let prevVolume = peakWeek!.targetVolumeKm;
      for (const week of taperWeeks) {
        expect(week.targetVolumeKm).toBeLessThan(prevVolume);
        prevVolume = week.targetVolumeKm;
      }

      // Race week should be very light
      expect(raceWeek!.targetVolumeKm).toBeLessThan(taperWeeks[taperWeeks.length - 1].targetVolumeKm);
    });

    it('should respect max volume caps', () => {
      const config = createConfig({
        targetVolumeKm: 200, // Very high target
        experienceLevel: 'intermediate',
        goalDistance: 'marathon',
      });
      const result = builder.build(config);

      // Max for intermediate marathon is 100km
      const maxVolume = Math.max(...result.weeks.map(w => w.targetVolumeKm));
      expect(maxVolume).toBeLessThanOrEqual(110); // 100 * 1.1 (peak allowance)
    });

    it('should set correct intensity focus for each phase', () => {
      const config = createConfig({ goalDistance: 'marathon' });
      const result = builder.build(config);

      const baseWeek = result.weeks.find(w => w.phase === 'base');
      const build2Week = result.weeks.find(w => w.phase === 'build2');
      const taperWeek = result.weeks.find(w => w.phase === 'taper');

      expect(baseWeek?.intensityFocus).toBe('aerobic_endurance');
      expect(build2Week?.intensityFocus).toBe('marathon_pace_long');
      expect(taperWeek?.intensityFocus).toBe('race_pace_sharpening');
    });
  });

  describe('validate', () => {
    it('should reject plans shorter than 6 weeks', () => {
      const config = createConfig({
        startDate: new Date('2026-01-06'),
        raceDate: new Date('2026-02-01'), // ~4 weeks
      });

      const result = builder.validate(config);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Plan must be at least 6 weeks long');
    });

    it('should reject plans longer than 52 weeks', () => {
      const config = createConfig({
        startDate: new Date('2026-01-06'),
        raceDate: new Date('2027-02-01'), // ~56 weeks
      });

      const result = builder.validate(config);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('52 weeks'))).toBe(true);
    });

    it('should reject very low starting volume', () => {
      const config = createConfig({ startingVolumeKm: 3 });

      const result = builder.validate(config);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('5km'))).toBe(true);
    });

    it('should reject start date after race date', () => {
      const config = createConfig({
        startDate: new Date('2026-05-01'),
        raceDate: new Date('2026-04-01'),
      });

      const result = builder.validate(config);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('before race date'))).toBe(true);
    });

    it('should accept valid configuration', () => {
      const config = createConfig();

      const result = builder.validate(config);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });
});
