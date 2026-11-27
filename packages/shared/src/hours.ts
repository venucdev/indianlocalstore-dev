export interface DayHours {
  open: string;
  close: string;
}

export type OpeningHours = Partial<Record<string, DayHours | null>>;

/** "06:00" becomes "6 AM", "21:30" becomes "9:30 PM". */
export function formatClock(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const twelveHour = hours % 12 === 0 ? 12 : hours % 12;
  return minutes === 0
    ? `${twelveHour} ${suffix}`
    : `${twelveHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

/** Today's hours in Indian time, like "7 AM – 10 PM", or null when the shop publishes none. */
export function hoursToday(openingHours: OpeningHours, now: Date = new Date()): string | null {
  if (Object.keys(openingHours).length === 0) return null;

  // The API keys the week as "mon" … "sun". India has one time zone, 5 hours 30 minutes ahead of
  // UTC all year with no daylight saving, so the day is worked out directly rather than asking
  // Intl for a time zone, which not every phone's JavaScript engine can do.
  const indiaNow = new Date(now.getTime() + 330 * 60_000);
  const day = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][indiaNow.getUTCDay()];
  const today = openingHours[day];
  return today ? `${formatClock(today.open)} – ${formatClock(today.close)}` : "Closed today";
}
