/**
 * Shared job-number identity helpers.
 *
 * New IDs use the FixMo PH prefix. Legacy JEGZ IDs stay readable and are still
 * counted when rebuilding the per-year sequence so old tickets cannot collide
 * with newly generated ones.
 */

export const JOB_NUMBER_PREFIX = 'FIXMO-PH';
export const LEGACY_JOB_NUMBER_PREFIX = 'JEGZ';

export function jobNumberPrefixesForYear(year: string | number): string[] {
  const yyyy = String(year);
  return [
    `${JOB_NUMBER_PREFIX}-${yyyy}-`,
    `${LEGACY_JOB_NUMBER_PREFIX}-${yyyy}-`,
  ];
}

/** Extract the numeric sequence from a FixMo PH or legacy JEGZ job number. */
export function jobNumberSequence(value: unknown, year: string | number): number {
  const jobNumber = String(value ?? '').trim().toUpperCase();

  for (const prefix of jobNumberPrefixesForYear(year)) {
    if (!jobNumber.startsWith(prefix)) continue;

    const suffix = jobNumber.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;

    const sequence = Number.parseInt(suffix, 10);
    if (Number.isFinite(sequence)) return sequence;
  }

  return 0;
}

/** Format a canonical FixMo PH job number for the given year and sequence. */
export function formatJobNumber(year: string | number, sequence: number): string {
  return `${JOB_NUMBER_PREFIX}-${String(year)}-${String(sequence).padStart(6, '0')}`;
}
