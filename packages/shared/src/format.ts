// The phone's JavaScript engine (Hermes) has a smaller Intl than a browser. A missing piece used to
// stop the whole app at start-up, because these helpers built their formatters as the file loaded.
// Each formatter is now made on first use, and if the engine can't make it the same words are
// spelled out by hand.

function tryMake<T>(make: () => T): T | null {
  try {
    return make();
  } catch {
    return null;
  }
}

const currencyOptions = { style: "currency", currency: "INR" } as const;
let wholeRupees: Intl.NumberFormat | null | undefined;
let withPaise: Intl.NumberFormat | null | undefined;

/** 1234567 -> "12,34,567": the last three digits, then groups of two. */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${head},${digits.slice(-3)}`;
}

function rupeesByHand(value: number, paise: boolean): string {
  const [whole, fraction = ""] = Math.abs(value)
    .toFixed(paise ? 2 : 0)
    .split(".");
  const sign = value < 0 ? "-" : "";
  return `${sign}₹${groupIndian(whole)}${paise ? `.${fraction}` : ""}`;
}

/** Formats a money string or number from the API: "285.00" -> "₹285", "99.5" -> "₹99.50". */
export function formatINR(amount: string | number): string {
  const value = Number(amount);
  // Whole rupees read cleaner without ".00", but paise always show both digits.
  const paise = !Number.isInteger(value);
  if (paise) {
    withPaise ??= tryMake(
      () =>
        new Intl.NumberFormat("en-IN", {
          ...currencyOptions,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
    );
  } else {
    wholeRupees ??= tryMake(
      () =>
        new Intl.NumberFormat("en-IN", {
          ...currencyOptions,
          minimumFractionDigits: 0,
          maximumFractionDigits: 0,
        }),
    );
  }
  const formatter = paise ? withPaise : wholeRupees;
  return formatter ? formatter.format(value) : rupeesByHand(value, paise);
}

/** "0.4" -> "400 m", "1.24" -> "1.2 km". */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 10) * 100} m`;
  }
  return `${km.toFixed(1)} km`;
}

type RelativeUnit = "day" | "hour" | "minute";

let relativeTime: Intl.RelativeTimeFormat | null | undefined;

function relativeWords(count: number, unit: RelativeUnit): string {
  relativeTime ??= tryMake(
    () =>
      // Hermes has no Intl.RelativeTimeFormat at all, so this throws there.
      new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" }),
  );
  if (relativeTime) return relativeTime.format(count, unit);
  if (unit === "day" && count === -1) return "yesterday";
  if (unit === "day" && count === 1) return "tomorrow";
  const amount = Math.abs(count);
  const label = `${amount} ${unit}${amount === 1 ? "" : "s"}`;
  return count < 0 ? `${label} ago` : `in ${label}`;
}

/** "5 minutes ago", "yesterday". */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const steps: [RelativeUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) {
    if (Math.abs(seconds) >= size) {
      return relativeWords(Math.round(seconds / size), unit);
    }
  }
  return "just now";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let dateTime: Intl.DateTimeFormat | null | undefined;

/** "23 Nov, 4:05 pm" in the viewer's time zone. */
export function formatDateTime(iso: string): string {
  const when = new Date(iso);
  dateTime ??= tryMake(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      }),
  );
  if (dateTime) return dateTime.format(when);

  const hours = when.getHours();
  const minutes = String(when.getMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "pm" : "am";
  return `${when.getDate()} ${MONTHS[when.getMonth()]}, ${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${suffix}`;
}
