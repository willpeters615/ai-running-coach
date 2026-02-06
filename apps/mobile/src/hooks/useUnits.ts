import { usePlanStore } from '../stores/planStore';
import { DistanceUnit, formatDistance, formatDistanceShort, formatPace, formatPaceRange, convertDistance, getUnitLabel } from '../utils/units';

/**
 * Hook to access the user's preferred distance units and formatting functions
 */
export function useUnits() {
  const activePlan = usePlanStore((state) => state.activePlan);

  // Get units from the active plan's questionnaire, default to 'km'
  const units: DistanceUnit = activePlan?.questionnaireData?.units || 'km';

  return {
    units,

    /**
     * Format a distance (in km) to the user's preferred units
     */
    formatDistance: (km: number | null | undefined, options?: { decimals?: number; includeUnit?: boolean }) =>
      formatDistance(km, units, options),

    /**
     * Format a short distance for compact displays (e.g., "10k" or "6mi")
     */
    formatDistanceShort: (km: number | null | undefined) =>
      formatDistanceShort(km, units),

    /**
     * Format a pace value
     */
    formatPace: (minPerKm: number | null | undefined) =>
      formatPace(minPerKm, units),

    /**
     * Format a pace range (e.g., "5:30 - 6:00 /mi")
     */
    formatPaceRange: (from: number | null | undefined, to: number | null | undefined, sourceUnit: string) =>
      formatPaceRange(from, to, sourceUnit, units),

    /**
     * Convert a distance from km to the user's preferred unit
     */
    convertDistance: (km: number | null | undefined) =>
      convertDistance(km, units),

    /**
     * Get the unit label (e.g., "km", "miles")
     */
    getUnitLabel: (plural?: boolean) =>
      getUnitLabel(units, plural),
  };
}
