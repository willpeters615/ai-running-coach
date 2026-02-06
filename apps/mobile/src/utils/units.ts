/**
 * Unit conversion utilities for displaying distances in user's preferred units
 */

import { createLogger } from './logger';

const log = createLogger('Units');

export type DistanceUnit = 'km' | 'mi';

const KM_TO_MILES = 0.621371;
const MILES_TO_KM = 1.60934;

/**
 * Convert kilometers to the user's preferred unit
 */
export function convertDistance(km: number | null | undefined, toUnit: DistanceUnit): number | null {
  if (km === null || km === undefined) return null;
  if (toUnit === 'mi') {
    return km * KM_TO_MILES;
  }
  return km;
}

/**
 * Format a distance value with the appropriate unit label
 */
export function formatDistance(
  km: number | null | undefined,
  unit: DistanceUnit,
  options: { decimals?: number; includeUnit?: boolean } = {}
): string {
  const { decimals = 1, includeUnit = true } = options;

  if (km === null || km === undefined) return '';

  const value = convertDistance(km, unit);
  if (value === null) return '';

  const formatted = value.toFixed(decimals);
  return includeUnit ? `${formatted} ${unit}` : formatted;
}

/**
 * Format a short distance (e.g., for calendar day)
 */
export function formatDistanceShort(km: number | null | undefined, unit: DistanceUnit): string {
  if (km === null || km === undefined) return '';

  const value = convertDistance(km, unit);
  if (value === null) return '';

  return `${Math.round(value)}${unit === 'mi' ? 'mi' : 'k'}`;
}

/**
 * Format pace (min/km or min/mi)
 */
export function formatPace(minPerKm: number | null | undefined, unit: DistanceUnit): string {
  if (minPerKm === null || minPerKm === undefined) return '';

  // Convert pace if needed (min/km to min/mi)
  const pace = unit === 'mi' ? minPerKm * MILES_TO_KM : minPerKm;

  const minutes = Math.floor(pace);
  const seconds = Math.round((pace - minutes) * 60);

  return `${minutes}:${seconds.toString().padStart(2, '0')} /${unit}`;
}

/**
 * Format a single pace value without the unit suffix
 */
export function formatPaceValue(minPerKm: number | null | undefined, unit: DistanceUnit): string {
  if (minPerKm === null || minPerKm === undefined) return '';

  // Convert pace if needed (min/km to min/mi)
  const pace = unit === 'mi' ? minPerKm * MILES_TO_KM : minPerKm;

  const minutes = Math.floor(pace);
  const seconds = Math.round((pace - minutes) * 60);

  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Format a pace range (e.g., "5:30 - 6:00 /mi")
 */
export function formatPaceRange(
  from: number | null | undefined,
  to: number | null | undefined,
  sourceUnit: string,
  targetUnit: DistanceUnit
): string {
  if (from === null || from === undefined || to === null || to === undefined) return '';

  // If source is already in the target unit, no conversion needed
  const isSourceKm = sourceUnit?.includes('km');
  const needsConversion = (isSourceKm && targetUnit === 'mi') || (!isSourceKm && targetUnit === 'km');

  log.debug('formatPaceRange', {
    from,
    to,
    sourceUnit,
    targetUnit,
    isSourceKm,
    needsConversion,
  });

  let fromPace = from;
  let toPace = to;

  if (needsConversion) {
    if (isSourceKm && targetUnit === 'mi') {
      // Convert min/km to min/mi (slower pace number, multiply by conversion factor)
      fromPace = from * MILES_TO_KM;
      toPace = to * MILES_TO_KM;
      log.debug('Converted km->mi', { fromPace, toPace });
    } else if (!isSourceKm && targetUnit === 'km') {
      // Convert min/mi to min/km (faster pace number)
      fromPace = from * KM_TO_MILES;
      toPace = to * KM_TO_MILES;
      log.debug('Converted mi->km', { fromPace, toPace });
    }
  }

  const formatSinglePace = (pace: number) => {
    const minutes = Math.floor(pace);
    const seconds = Math.round((pace - minutes) * 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const result = `${formatSinglePace(fromPace)} - ${formatSinglePace(toPace)} min/${targetUnit}`;
  log.debug('formatPaceRange result', { result });
  return result;
}

/**
 * Get the unit label
 */
export function getUnitLabel(unit: DistanceUnit, plural: boolean = true): string {
  if (unit === 'mi') {
    return plural ? 'miles' : 'mile';
  }
  return plural ? 'km' : 'km';
}
