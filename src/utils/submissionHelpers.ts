import { Submission } from '../types';

/**
 * Returns true only for a student's official final submission ("Submit Code"),
 * and false for unlimited "Run Public Tests" / custom-input run attempts.
 */
export function isOfficialSubmission(sub?: Partial<Submission> | null): boolean {
  if (!sub) return false;
  if (sub.entryType === 'RUN') return false;
  const statusUpper = String(sub.status || '').trim().toUpperCase();
  if (statusUpper.startsWith('RUN')) return false;
  return true;
}

export function isRunAttempt(sub?: Partial<Submission> | null): boolean {
  return Boolean(sub) && !isOfficialSubmission(sub);
}
