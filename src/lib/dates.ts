const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Asia/Kuala_Lumpur is UTC+8 all year. Shift once so server and browser print the same text. */
function klShifted(date: Date): Date {
  return new Date(date.getTime() + KL_OFFSET_MS);
}

/** Calendar date in Asia/Kuala_Lumpur as YYYY-MM-DD. Never uses UTC midnight shifting. */
export function klToday(now = new Date()): string {
  const shifted = klShifted(now);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

/** Add days to a YYYY-MM-DD calendar date without timezone conversion. */
export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function formatLongDate(iso: string): string {
  if (!isValidDateOnly(iso)) return iso;
  const [year, month, day] = iso.split("-").map(Number);
  return `${WEEKDAYS_LONG[weekdayIndex(iso)]}, ${day} ${MONTHS_LONG[month - 1]} ${year}`;
}

export function greetingFor(now = new Date()) {
  const hour = klShifted(now).getUTCHours();
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function formatTimeKL(date: Date): string {
  const shifted = klShifted(date);
  return `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`;
}

export function formatDisplayDate(iso: string): string {
  if (!isValidDateOnly(iso)) return iso;
  const [, month, day] = iso.split("-").map(Number);
  const year = iso.slice(0, 4);
  return `${String(day).padStart(2, "0")} ${MONTHS[month - 1]} ${year}`;
}

export function formatDateTimeKL(date: Date): string {
  const shifted = klShifted(date);
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const month = MONTHS[shifted.getUTCMonth()] ?? "";
  const year = shifted.getUTCFullYear();
  return `${day} ${month} ${year}, ${formatTimeKL(date)}`;
}

export function isOverdue(dueDate: string, status: string, today = klToday()): boolean {
  return status !== "DONE" && dueDate < today;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 0 = Sunday … 6 = Saturday, from the calendar date itself. */
export function weekdayIndex(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function weekdayShort(iso: string): string {
  return WEEKDAYS[weekdayIndex(iso)] ?? "";
}

/** Monday of the week that contains this calendar date. */
export function startOfWeekMonday(iso: string): string {
  const day = weekdayIndex(iso);
  const delta = day === 0 ? -6 : 1 - day;
  return addDays(iso, delta);
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 8)}01`;
}

export function endOfMonth(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${iso.slice(0, 8)}${String(last).padStart(2, "0")}`;
}

export function addMonths(iso: string, months: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const clamped = Math.min(day, last);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(clamped).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Inclusive day count. */
export function inclusiveDays(start: string, end: string): number {
  const [ys, ms, ds] = start.split("-").map(Number);
  const [ye, me, de] = end.split("-").map(Number);
  const from = Date.UTC(ys, ms - 1, ds);
  const to = Date.UTC(ye, me - 1, de);
  return Math.round((to - from) / 86400000) + 1;
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = start;
  while (cursor <= end) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}
