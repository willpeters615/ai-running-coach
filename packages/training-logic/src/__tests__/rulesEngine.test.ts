import { RulesEngine } from '../rulesEngine';
import { QuestionnaireData } from '@ai-running-coach/shared-types';

describe('RulesEngine', () => {
  let engine: RulesEngine;

  beforeEach(() => {
    engine = new RulesEngine();
  });

  const createQuestionnaire = (overrides: Partial<QuestionnaireData> = {}): QuestionnaireData => ({
    goalDistance: 'marathon',
    goalDate: '2026-06-01',
    goalTimeSeconds: null,
    currentWeeklyKm: 50,
    longestLongRunKm: 20,
    experienceLevel: 'intermediate',
    workoutsPerWeek: 2,
    preferredWorkoutDays: [2, 4],
    unavailableDays: [],
    injuryHistory: { hasInjuries: false, currentNiggles: false },
    intensityTracking: 'pace',
    terrainAccess: ['road'],
    crossTrainingAvailable: [],
    deviceBrands: ['garmin'],
    units: 'km',
    timezone: 'America/New_York',
    ...overrides,
  });

  describe('validateAndCorrect', () => {
    it('should limit weekly volume ramp to 10% for advanced athletes', () => {
      const days = generateWeekDays(60); // 60km week (20% ramp from 50)
      const context = {
        questionnaire: createQuestionnaire({
          currentWeeklyKm: 50,
          experienceLevel: 'advanced',
        }),
        mesocycle: { weeks: [] },
      };

      const validated = engine.validateAndCorrect(days, context);
      const totalVolume = validated.reduce((sum, d) => sum + (d.targetDistanceKm || 0), 0);

      expect(totalVolume).toBeLessThanOrEqual(55); // 50 * 1.10
    });

    it('should limit weekly volume ramp to 8% for intermediate athletes', () => {
      const days = generateWeekDays(60);
      const context = {
        questionnaire: createQuestionnaire({
          currentWeeklyKm: 50,
          experienceLevel: 'intermediate',
        }),
        mesocycle: { weeks: [] },
      };

      const validated = engine.validateAndCorrect(days, context);
      const totalVolume = validated.reduce((sum, d) => sum + (d.targetDistanceKm || 0), 0);

      expect(totalVolume).toBeLessThanOrEqual(54); // 50 * 1.08
    });

    it('should limit weekly volume ramp to 5% for beginners', () => {
      const days = generateWeekDays(40);
      const context = {
        questionnaire: createQuestionnaire({
          currentWeeklyKm: 30,
          experienceLevel: 'beginner',
        }),
        mesocycle: { weeks: [] },
      };

      const validated = engine.validateAndCorrect(days, context);
      const totalVolume = validated.reduce((sum, d) => sum + (d.targetDistanceKm || 0), 0);

      expect(totalVolume).toBeLessThanOrEqual(31.5); // 30 * 1.05
    });

    it('should cap long run at 30% of weekly volume for intermediate', () => {
      const days = [
        { date: '2026-01-05', type: 'LONG_RUN', target_distance_km: 25 },
        ...generateEasyDays(6, 8), // 48km easy
      ];
      const context = {
        questionnaire: createQuestionnaire({
          currentWeeklyKm: 70,
          experienceLevel: 'intermediate',
        }),
        mesocycle: { weeks: [] },
      };

      const validated = engine.validateAndCorrect(days, context);
      const longRun = validated.find(d => d.workoutType === 'long_run');
      const totalVolume = validated.reduce((sum, d) => sum + (d.targetDistanceKm || 0), 0);

      // Long run should be capped at 30% for intermediate
      expect(longRun?.targetDistanceKm).toBeLessThanOrEqual(totalVolume * 0.30);
    });

    it('should normalize workout types to lowercase', () => {
      const days = [
        { date: '2026-01-01', type: 'EASY', target_distance_km: 8 },
        { date: '2026-01-02', type: 'WORKOUT', target_distance_km: 10 },
        { date: '2026-01-03', type: 'REST', target_distance_km: 0 },
      ];
      const context = {
        questionnaire: createQuestionnaire({ currentWeeklyKm: 50 }),
        mesocycle: { weeks: [] },
      };

      const validated = engine.validateAndCorrect(days, context);

      expect(validated[0].workoutType).toBe('easy');
      expect(validated[1].workoutType).toBe('workout');
      expect(validated[2].workoutType).toBe('rest');
    });
  });

  describe('checkSafetyGuardrails', () => {
    it('should flag excessive single-day distance', () => {
      const days = [
        {
          date: '2026-01-05',
          workoutType: 'long_run' as const,
          targetDistanceKm: 35,
          title: 'Long Run',
          id: '1',
          planId: 'p1',
          weekId: 'w1',
          dayOfWeek: 0,
          description: null,
          purpose: null,
          targetDurationMin: null,
          warmupMin: null,
          cooldownMin: null,
          targetMetric: null,
          targetZones: null,
          structuredSteps: null,
          exportStatus: {},
          status: 'scheduled' as const,
          completedActivityId: null,
          notes: null,
          safetyWarnings: [],
          createdAt: '',
          updatedAt: '',
        },
      ];
      const questionnaire = createQuestionnaire({ longestLongRunKm: 25 });

      const result = engine.checkSafetyGuardrails(days, questionnaire);

      expect(result.violations).toHaveLength(1);
      expect(result.violations[0].type).toBe('excessive_distance');
      expect(result.violations[0].severity).toBe('error');
    });

    it('should flag consecutive hard days', () => {
      const days = [
        createPlanDay({ date: '2026-01-05', workoutType: 'workout', targetDistanceKm: 12 }),
        createPlanDay({ date: '2026-01-06', workoutType: 'long_run', targetDistanceKm: 20 }),
      ];

      const result = engine.checkSafetyGuardrails(days, createQuestionnaire());

      expect(result.violations.some(v => v.type === 'consecutive_hard_days')).toBe(true);
    });

    it('should not flag easy days between hard days', () => {
      const days = [
        createPlanDay({ date: '2026-01-05', workoutType: 'workout', targetDistanceKm: 12 }),
        createPlanDay({ date: '2026-01-06', workoutType: 'easy', targetDistanceKm: 8 }),
        createPlanDay({ date: '2026-01-07', workoutType: 'long_run', targetDistanceKm: 18 }),
      ];

      const result = engine.checkSafetyGuardrails(days, createQuestionnaire());

      expect(result.violations.filter(v => v.type === 'consecutive_hard_days')).toHaveLength(0);
    });
  });

  describe('checkInjuryRisk', () => {
    it('should flag increasing soreness over 3 days', () => {
      const checkIns = [
        { soreness: 4, date: '2026-01-03' },
        { soreness: 3, date: '2026-01-02' },
        { soreness: 2, date: '2026-01-01' },
      ];

      const result = engine.checkInjuryRisk(checkIns);

      expect(result.atRisk).toBe(true);
      expect(result.message).toContain('increased');
    });

    it('should flag high single-day soreness', () => {
      const checkIns = [
        { soreness: 4, date: '2026-01-03' },
        { soreness: 2, date: '2026-01-02' },
        { soreness: 2, date: '2026-01-01' },
      ];

      const result = engine.checkInjuryRisk(checkIns);

      expect(result.atRisk).toBe(true);
    });

    it('should not flag normal soreness levels', () => {
      const checkIns = [
        { soreness: 2, date: '2026-01-03' },
        { soreness: 2, date: '2026-01-02' },
        { soreness: 2, date: '2026-01-01' },
      ];

      const result = engine.checkInjuryRisk(checkIns);

      expect(result.atRisk).toBe(false);
    });

    it('should handle insufficient data', () => {
      const checkIns = [{ soreness: 3, date: '2026-01-01' }];

      const result = engine.checkInjuryRisk(checkIns);

      expect(result.atRisk).toBe(false);
    });
  });
});

// Helper functions
function generateWeekDays(totalKm: number) {
  const perDay = totalKm / 6; // 6 running days, 1 rest
  return Array.from({ length: 7 }, (_, i) => ({
    date: `2026-01-0${i + 1}`,
    type: i === 0 ? 'REST' : 'EASY',
    target_distance_km: i === 0 ? 0 : perDay,
  }));
}

function generateEasyDays(count: number, kmEach: number) {
  return Array.from({ length: count }, (_, i) => ({
    date: `2026-01-0${i + 2}`,
    type: 'EASY',
    target_distance_km: kmEach,
  }));
}

function createPlanDay(overrides: Partial<any>) {
  return {
    id: '1',
    planId: 'p1',
    weekId: 'w1',
    date: '2026-01-01',
    dayOfWeek: 0,
    workoutType: 'easy' as const,
    title: 'Easy Run',
    description: null,
    purpose: null,
    targetDistanceKm: 8,
    targetDurationMin: null,
    warmupMin: null,
    cooldownMin: null,
    targetMetric: null,
    targetZones: null,
    structuredSteps: null,
    exportStatus: {},
    status: 'scheduled' as const,
    completedActivityId: null,
    notes: null,
    safetyWarnings: [],
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}
