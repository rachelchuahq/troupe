export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getTodayShortDate(): string {
  return formatShortDate(new Date());
}

export function computeDaysLeft(startDate: string): number {
  if (!startDate) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = startDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function formatCountdownLabel(startDate?: string, endDate?: string, fallbackDays?: number): string {
  if (!startDate) {
    if (typeof fallbackDays === 'number') {
      return `${fallbackDays} ${fallbackDays === 1 ? 'day' : 'days'} left`;
    }
    return 'Dates TBD';
  }
  const daysUntilStart = computeDaysLeft(startDate);
  if (daysUntilStart > 1) return `${daysUntilStart} days left`;
  if (daysUntilStart === 1) return '1 day left';
  if (daysUntilStart === 0) return 'Starts today';

  if (endDate) {
    const daysUntilEnd = computeDaysLeft(endDate);
    if (daysUntilEnd >= 0) return 'In progress';
  }
  return 'Past trip';
}

export function formatDateRange(startDate: string, endDate: string): string {
  if (!startDate) return 'Dates TBD';
  const [sy, sm, sd] = startDate.split('-').map(Number);
  if (!sy || !sm || !sd) return 'Dates TBD';
  const start = new Date(sy, sm - 1, sd);
  const startMonth = start.toLocaleDateString('en-US', { month: 'short' });

  if (!endDate) {
    return `${startMonth} ${sd}, ${sy}`;
  }
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!ey || !em || !ed) {
    return `${startMonth} ${sd}, ${sy}`;
  }
  const end = new Date(ey, em - 1, ed);
  const endMonth = end.toLocaleDateString('en-US', { month: 'short' });

  if (sy === ey && sm === em) {
    return `${startMonth} ${sd}–${ed}, ${sy}`;
  }
  if (sy === ey) {
    return `${startMonth} ${sd}–${endMonth} ${ed}, ${sy}`;
  }
  return `${startMonth} ${sd}, ${sy}–${endMonth} ${ed}, ${ey}`;
}

export function openDatePicker(e: React.MouseEvent<HTMLInputElement>) {
  const input = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
  try {
    input.showPicker?.();
  } catch {
    // fallback to native focus behavior
  }
}

export interface TripDayTab {
  key: string;
  dayNumber: number;
  dateLabel: string;
  label: string;
  upperLabel: string;
}

export function generateTripDays(startDate?: string, endDate?: string): TripDayTab[] {
  if (!startDate) {
    return [1, 2, 3].map((n) => ({
      key: `day${n}`,
      dayNumber: n,
      dateLabel: '',
      label: `Day ${n}`,
      upperLabel: `DAY ${n}`,
    }));
  }

  const [sy, sm, sd] = startDate.split('-').map(Number);
  if (!sy || !sm || !sd) {
    return [{ key: 'day1', dayNumber: 1, dateLabel: '', label: 'Day 1', upperLabel: 'DAY 1' }];
  }

  const start = new Date(sy, sm - 1, sd);
  let end = start;
  if (endDate) {
    const [ey, em, ed] = endDate.split('-').map(Number);
    if (ey && em && ed) {
      const parsedEnd = new Date(ey, em - 1, ed);
      if (parsedEnd.getTime() >= start.getTime()) {
        end = parsedEnd;
      }
    }
  }

  const totalDays = Math.min(
    60,
    Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1)
  );

  const days: TripDayTab[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const dateLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dayNumber = i + 1;
    days.push({
      key: `day${dayNumber}`,
      dayNumber,
      dateLabel,
      label: `Day ${dayNumber} · ${dateLabel}`,
      upperLabel: `DAY ${dayNumber} · ${dateLabel.toUpperCase()}`,
    });
  }
  return days;
}

export function getStopTargetDate(
  startDate?: string,
  dayKey?: string,
  timeLabel?: string
): Date | null {
  if (!startDate) return null;
  const [sy, sm, sd] = startDate.split('-').map(Number);
  if (!sy || !sm || !sd) return null;

  const dayMatch = dayKey?.match(/(\d+)/);
  const dayOffset = dayMatch ? Math.max(0, Number(dayMatch[1]) - 1) : 0;

  let hours = 9;
  let minutes = 0;
  if (timeLabel) {
    const timeMatch = timeLabel.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (timeMatch) {
      let h = Number(timeMatch[1]);
      const m = Number(timeMatch[2]);
      const meridiem = timeMatch[3]?.toUpperCase();
      if (meridiem === 'PM' && h < 12) h += 12;
      if (meridiem === 'AM' && h === 12) h = 0;
      if (!Number.isNaN(h) && !Number.isNaN(m)) {
        hours = h;
        minutes = m;
      }
    }
  }

  return new Date(sy, sm - 1, sd + dayOffset, hours, minutes, 0);
}

export interface LiveCountdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

export function getLiveCountdown(target: Date | null, nowMs: number): LiveCountdown | null {
  if (!target) return null;
  const diffMs = target.getTime() - nowMs;
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, isPast: false };
}

function parseSingleTimeMinutes(part: string): number | null {
  const m = part.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = Number(m[1]);
  const mins = Number(m[2]);
  const meridiem = m[3]?.toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  if (Number.isNaN(h) || Number.isNaN(mins)) return null;
  return h * 60 + mins;
}

export function getStopStartMinutes(timeLabel?: string): number {
  if (!timeLabel) return 24 * 60;
  const firstPart = timeLabel.split(/[–-]/)[0] ?? timeLabel;
  return parseSingleTimeMinutes(firstPart) ?? 24 * 60;
}

export function getStopEndMinutes(timeLabel?: string): number {
  if (!timeLabel) return 24 * 60;
  const parts = timeLabel.split(/[–-]/);
  const lastPart = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return parseSingleTimeMinutes(lastPart) ?? getStopStartMinutes(timeLabel);
}

export function doTimesOverlap(prevTimeLabel?: string, nextTimeLabel?: string): boolean {
  const prevStart = getStopStartMinutes(prevTimeLabel);
  const prevEnd = getStopEndMinutes(prevTimeLabel);
  const nextStart = getStopStartMinutes(nextTimeLabel);
  if (prevStart >= 24 * 60 || prevEnd >= 24 * 60 || nextStart >= 24 * 60) return false;
  return nextStart < prevEnd || nextStart === prevStart;
}

export function formatTimeGapLabel(prevTimeLabel?: string, nextTimeLabel?: string): string | null {
  const prevEnd = getStopEndMinutes(prevTimeLabel);
  const nextStart = getStopStartMinutes(nextTimeLabel);
  if (prevEnd >= 24 * 60 || nextStart >= 24 * 60) return null;
  const diff = nextStart - prevEnd;
  if (diff <= 0) return 'Back-to-back';
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m gap`;
  if (hrs > 0) return `${hrs}h gap`;
  return `${mins}m gap`;
}
