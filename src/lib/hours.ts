export function paidMilliseconds(
  clockIn: Date,
  clockOut: Date | null,
  breaks: { startAt: Date; endAt: Date | null }[],
  now = new Date(),
) {
  const end = clockOut ?? now;
  const ms = end.getTime() - clockIn.getTime();
  let breakMs = 0;
  for (const item of breaks) {
    const stop = item.endAt ?? (clockOut ? null : now);
    if (!stop) continue;
    const span = Math.max(0, stop.getTime() - item.startAt.getTime());
    breakMs += span;
  }
  return { grossMs: Math.max(0, ms), breakMs, paidMs: Math.max(0, ms - breakMs) };
}

export function formatDuration(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function formatHmm(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}:${String(rest).padStart(2, "0")}`;
}

export function formatDecimalHours(ms: number) {
  return (Math.max(0, ms) / 3600000).toFixed(2);
}
