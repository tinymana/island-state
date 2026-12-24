const LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const START: number[] = []; LEN.reduce((a, l, i) => ((START[i] = a), a + l), 0);
export const YEAR = 365;
export interface CalDate { year: number; month: number; day: number }
/** The island calendar has no leap days: every year is 365 days. */
export function dateOf(day: number): CalDate {
  const year = Math.floor(day / YEAR); let d = day - year * YEAR, month = 11;
  while (START[month] > d) month--;
  return { year, month, day: d - START[month] + 1 };
}
export const dayOf = (year: number, month = 0, day = 1): number => year * YEAR + START[month] + day - 1;
export const yearF = (day: number): number => day / YEAR;
export const fmtDate = (day: number): string => { const d = dateOf(day); return `${d.day} ${MONTHS[d.month]} ${d.year}`; };
export const fmtMonth = (day: number): string => { const d = dateOf(day); return `${MONTHS[d.month]} ${d.year}`; };
