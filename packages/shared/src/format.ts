const options = { style: "currency", currency: "INR" } as const;
const wholeRupees = new Intl.NumberFormat("en-IN", {
  ...options,
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const withPaise = new Intl.NumberFormat("en-IN", {
  ...options,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats a money string or number from the API: "285.00" -> "₹285", "99.5" -> "₹99.50". */
export function formatINR(amount: string | number): string {
  const value = Number(amount);
  // Whole rupees read cleaner without ".00", but paise always show both digits.
  return Number.isInteger(value) ? wholeRupees.format(value) : withPaise.format(value);
}

/** "0.4" -> "400 m", "1.24" -> "1.2 km". */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 10) * 100} m`;
  }
  return `${km.toFixed(1)} km`;
}

const relativeTime = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });

/** "5 minutes ago", "yesterday". */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) {
      return relativeTime.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
}

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** "23 Nov, 4:05 pm" in the viewer's time zone. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
