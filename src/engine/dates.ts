/** Local calendar days as YYYY-MM-DD. Noon avoids daylight-saving edges. */
export const toDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromDay = (day: string): Date => new Date(`${day}T12:00:00`);
export const today = (): string => toDay(new Date());
export const addDays = (day: string, n: number): string => {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
};
export const daysBetween = (a: string, b: string): number =>
  Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);
export const weekday = (day: string): number => fromDay(day).getDay();
export const monday = (day: string): string => addDays(day, -((weekday(day) + 6) % 7));
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const pretty = (day: string): string =>
  fromDay(day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
