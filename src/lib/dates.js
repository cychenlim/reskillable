// All dates are "YYYY-MM-DD" strings handled in UTC, so time zones can't shift a day.
const DAY = 24 * 60 * 60 * 1000;

export function toDate(iso) {
  return new Date(`${iso}T00:00:00Z`);
}

export function toISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  return toISO(new Date(toDate(iso).getTime() + days * DAY));
}

export function addMonths(iso, months) {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return toISO(d);
}

export function monthKey(iso) {
  return iso.slice(0, 7);
}

export function monthLabel(key) {
  return new Intl.DateTimeFormat("en-MY", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    toDate(`${key}-01`),
  );
}

export function today() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60 * 1000);
  return toISO(local);
}
