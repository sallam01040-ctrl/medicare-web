import { ApiError } from '../api/errors';
import { AvailableSlotDto, DoctorScheduleDto, DoctorTimeOffDto } from '../types/api';

export const MIN_LEAD_TIME_MS = 60 * 60 * 1000; // 1 hour (PT1H)
export const BOOKING_HORIZON_MS = 90 * 24 * 60 * 60 * 1000; // 90 days (P90D)
export const CANCELLATION_CUTOFF_MS = 2 * 60 * 60 * 1000; // 2 hours (PT2H)
export const MAX_SLOT_RANGE_DAYS = 31;

export interface SlotLockInterval {
  epochSec?: number;
  startAt: string;
  endAt: string;
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

export function validateTimeZone(timeZone: string): string {
  const tz = (timeZone || 'Africa/Cairo').trim();
  try {
    getFormatter(tz);
    return tz;
  } catch {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: `Invalid time zone: ${tz}`,
    });
  }
}

function getZonedParts(ms: number, timeZone: string) {
  const parts = getFormatter(timeZone).formatToParts(new Date(ms));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDateFromParts(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function isoDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatLocalDateFromParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysDateStr(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

export function minutesToHHmm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/**
 * Converts a local date ("YYYY-MM-DD") and local time ("HH:mm") in an IANA time zone
 * into exact UTC epoch milliseconds using fixed-point Intl offset resolution.
 */
export function zonedDateTimeToUtcMs(dateStr: string, hhmm: string, timeZone: string): number {
  const tz = validateTimeZone(timeZone);
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = hhmm.slice(0, 5).split(':').map(Number);
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  let guess = targetUtc;
  for (let i = 0; i < 3; i += 1) {
    const p = getZonedParts(guess, tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const nextGuess = targetUtc - (asUtc - guess);
    if (nextGuess === guess) break;
    guess = nextGuess;
  }
  return guess;
}

export function utcMsToZonedDateTime(ms: number, timeZone: string): {
  localDate: string;
  localTime: string;
  dayOfWeek: number;
} {
  const tz = validateTimeZone(timeZone);
  const p = getZonedParts(ms, tz);
  const localDate = formatLocalDateFromParts(p.year, p.month, p.day);
  return {
    localDate,
    localTime: `${pad2(p.hour)}:${pad2(p.minute)}`,
    dayOfWeek: isoDayOfWeekFromDateStr(localDate),
  };
}

export function todayInTimeZone(timeZone: string, nowMs = Date.now()): string {
  return utcMsToZonedDateTime(nowMs, timeZone).localDate;
}

function overlapsAnyTimeOff(timeOffs: DoctorTimeOffDto[], startMs: number, endMs: number): boolean {
  for (const off of timeOffs) {
    const offStart = Date.parse(off.startAt);
    const offEnd = Date.parse(off.endAt);
    if (Number.isFinite(offStart) && Number.isFinite(offEnd) && offStart < endMs && offEnd > startMs) {
      return true;
    }
  }
  return false;
}

function overlapsAnyLock(locks: SlotLockInterval[], startMs: number, endMs: number): boolean {
  const epochSec = Math.floor(startMs / 1000);
  for (const lock of locks) {
    if (lock.epochSec != null && lock.epochSec === epochSec) {
      return true;
    }
    const lockStart = Date.parse(lock.startAt);
    const lockEnd = Date.parse(lock.endAt);
    if (Number.isFinite(lockStart) && Number.isFinite(lockEnd) && lockStart < endMs && lockEnd > startMs) {
      return true;
    }
  }
  return false;
}

export function computeAvailableSlots(params: {
  timeZone: string;
  slotDurationMinutes: number;
  schedules: DoctorScheduleDto[];
  timeOffs: DoctorTimeOffDto[];
  doctorLocks: SlotLockInterval[];
  fromDate?: string | null;
  toDate?: string | null;
  nowMs?: number;
}): AvailableSlotDto[] {
  const tz = validateTimeZone(params.timeZone);
  const nowMs = params.nowMs ?? Date.now();
  const slotDurationMinutes = Math.max(5, params.slotDurationMinutes || 30);

  const startStr = params.fromDate || todayInTimeZone(tz, nowMs);
  const endStr = params.toDate || addDaysToDateStr(startStr, 6);
  const spanDays = diffDaysDateStr(startStr, endStr);
  if (spanDays < 0 || spanDays > MAX_SLOT_RANGE_DAYS) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: 'Date range must be within 0 to 31 days',
      errors: [{ field: 'to', message: 'Date range must be within 0 to 31 days' }],
    });
  }

  if (!params.schedules || params.schedules.length === 0) {
    return [];
  }

  const byDay = new Map<number, DoctorScheduleDto[]>();
  for (const s of params.schedules) {
    const list = byDay.get(s.dayOfWeek) ?? [];
    list.push(s);
    byDay.set(s.dayOfWeek, list);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  const minAllowedStartMs = nowMs + MIN_LEAD_TIME_MS;
  const maxAllowedStartMs = nowMs + BOOKING_HORIZON_MS;
  const slots: AvailableSlotDto[] = [];

  for (let offset = 0; offset <= spanDays; offset += 1) {
    const dayStr = addDaysToDateStr(startStr, offset);
    const dayOfWeek = isoDayOfWeekFromDateStr(dayStr);
    const dayBlocks = byDay.get(dayOfWeek);
    if (!dayBlocks || dayBlocks.length === 0) continue;

    for (const block of dayBlocks) {
      let cursorMin = parseTimeToMinutes(block.startTime);
      const blockEndMin = parseTimeToMinutes(block.endTime);

      while (cursorMin + slotDurationMinutes <= blockEndMin) {
        const slotEndMin = cursorMin + slotDurationMinutes;
        const localStartTime = minutesToHHmm(cursorMin);
        const localEndTime = minutesToHHmm(slotEndMin);
        const slotStartMs = zonedDateTimeToUtcMs(dayStr, localStartTime, tz);
        const slotEndMs = zonedDateTimeToUtcMs(dayStr, localEndTime, tz);

        if (
          slotStartMs >= minAllowedStartMs &&
          slotStartMs <= maxAllowedStartMs &&
          !overlapsAnyTimeOff(params.timeOffs, slotStartMs, slotEndMs) &&
          !overlapsAnyLock(params.doctorLocks, slotStartMs, slotEndMs)
        ) {
          slots.push({
            startAt: new Date(slotStartMs).toISOString(),
            endAt: new Date(slotEndMs).toISOString(),
            localDate: dayStr,
            localStartTime,
            localEndTime,
          });
        }
        cursorMin = slotEndMin;
      }
    }
  }

  return slots;
}

export function isSlotBookableScheduleWise(params: {
  timeZone: string;
  slotDurationMinutes: number;
  schedules: DoctorScheduleDto[];
  timeOffs: DoctorTimeOffDto[];
  startAtIso: string;
  nowMs?: number;
}): boolean {
  const tz = validateTimeZone(params.timeZone);
  const nowMs = params.nowMs ?? Date.now();
  const slotDurationMinutes = Math.max(5, params.slotDurationMinutes || 30);
  const startMs = Date.parse(params.startAtIso);
  if (!Number.isFinite(startMs)) return false;

  const endMs = startMs + slotDurationMinutes * 60_000;
  if (startMs < nowMs + MIN_LEAD_TIME_MS || startMs > nowMs + BOOKING_HORIZON_MS) {
    return false;
  }

  const startLocal = utcMsToZonedDateTime(startMs, tz);
  const endLocal = utcMsToZonedDateTime(endMs, tz);
  if (startLocal.localDate !== endLocal.localDate) {
    return false;
  }

  const startMin = parseTimeToMinutes(startLocal.localTime);
  const endMin = parseTimeToMinutes(endLocal.localTime);
  const dayBlocks = params.schedules.filter((s) => s.dayOfWeek === startLocal.dayOfWeek);

  const fitsBlock = dayBlocks.some((block) => {
    const bStart = parseTimeToMinutes(block.startTime);
    const bEnd = parseTimeToMinutes(block.endTime);
    if (startMin < bStart || endMin > bEnd) return false;
    return (startMin - bStart) % slotDurationMinutes === 0;
  });

  if (!fitsBlock) return false;

  return !overlapsAnyTimeOff(params.timeOffs, startMs, endMs);
}
