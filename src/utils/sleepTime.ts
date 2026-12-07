export function sleepInterval(wakeDate: string, bedtime: string, wakeTime: string,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!datePattern.test(wakeDate) || !timePattern.test(bedtime) || !timePattern.test(wakeTime) ||
    bedtime === wakeTime) return null;
  const day = new Date(`${wakeDate}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== wakeDate) return null;
  if (bedtime > wakeTime) day.setUTCDate(day.getUTCDate() - 1);
  const startDate = day.toISOString().slice(0, 10);
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone, calendar: 'iso8601', numberingSystem: 'latn', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const toWallTimestamp = (epoch: number) => {
    const parts = formatter.formatToParts(new Date(epoch));
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)!.value;
    return Date.parse(`${part('year').padStart(4, '0')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}Z`);
  };
  const resolveWallTime = (date: string, time: string) => {
    const wall = Date.parse(`${date}T${time}:00Z`);
    // Test offsets on either side of a clock change. Choose the earlier instant for a repeated time.
    const candidates = [wall - 86_400_000, wall, wall + 86_400_000]
      .map((sample) => wall - (toWallTimestamp(sample) - sample))
      .filter((epoch) => toWallTimestamp(epoch) === wall);
    return Math.min(...candidates);
  };
  const start = resolveWallTime(startDate, bedtime);
  const end = resolveWallTime(wakeDate, wakeTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return {
    startedAt: new Date(start).toISOString(), endedAt: new Date(end).toISOString(), timeZone,
    durationMinutes: (end - start) / 60_000,
  };
}

export function localClock(date: Date, timeZone?: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
}
