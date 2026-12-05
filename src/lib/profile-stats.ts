/** Calendar-based counters, anchored to December 2026 in the owner's timezone. */
export function getProfileStats(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric',
  }).formatToParts(date);
  const year = Number(parts.find(part => part.type === 'year')!.value);
  const month = Number(parts.find(part => part.type === 'month')!.value);
  const monthsElapsed = Math.max(0, (year - 2026) * 12 + month - 12);
  return {
    years: 5 + Math.max(0, year - 2026),
    sites: 50 + monthsElapsed * 5,
  };
}
