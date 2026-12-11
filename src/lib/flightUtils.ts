import type { FlightBookingGroup, ItineraryStop } from '../types/troupe';
import { getStopEndMinutes, getStopStartMinutes, getStopTargetDate } from './dateUtils';

export interface FlightReminderItem {
  id: 'checkin' | 'airport' | 'boarding' | 'gate_closes';
  label: string;
  timeLabel: string;
  targetMs: number | null;
  core: boolean;
}

export function splitFlightStartEnd(timeLabel: string): { start: string; end: string | null } {
  const parts = timeLabel.split(/\s*[–-]\s*/);
  if (parts.length >= 2 && parts[1]?.trim()) {
    return { start: parts[0].trim(), end: parts[1].trim() };
  }
  return { start: timeLabel.trim() || 'TBD', end: null };
}

export function formatFlightDuration(timeLabel: string): string {
  const start = getStopStartMinutes(timeLabel);
  const end = getStopEndMinutes(timeLabel);
  const mins = start >= 24 * 60 || end <= start || end >= 24 * 60 ? 195 : Math.max(15, end - start);
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs > 0 && rem > 0) return `${hrs}h ${rem}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${rem}m`;
}

export function formatBoardsInLabel(startTarget: Date | null, nowMs: number): string {
  if (!startTarget) return 'Boards soon';
  const diffMs = startTarget.getTime() - nowMs;
  if (diffMs <= 0) return 'Departed';
  const totalMins = Math.floor(diffMs / 60_000);
  if (totalMins <= 30) return 'Boarding now';
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `Boards in ${days}d ${hrs}h`;
  if (hrs > 0) return `Boards in ${hrs}h ${mins}m`;
  return `Boards in ${mins}m`;
}

export function parseAirportEndpoint(raw: string, fallbackCode: string): { code: string; city: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: fallbackCode, city: '' };
  const parenMatch = trimmed.match(/^(.+?)\s*\(([A-Za-z]{3})\)$/);
  if (parenMatch) {
    return { code: parenMatch[2].toUpperCase(), city: parenMatch[1].trim() };
  }
  if (/^[A-Za-z]{3}$/.test(trimmed)) {
    return { code: trimmed.toUpperCase(), city: trimmed.toUpperCase() };
  }
  return {
    code: trimmed.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || fallbackCode,
    city: trimmed,
  };
}

export function getMemberBookingGroup(
  stop: ItineraryStop,
  memberId?: string
): FlightBookingGroup | undefined {
  if (!stop.flightBookings || stop.flightBookings.length === 0) return undefined;
  if (memberId) {
    const match = stop.flightBookings.find((b) => b.memberIds.includes(memberId));
    if (match) return match;
  }
  return stop.flightBookings[0];
}

export function getFlightParsedMeta(stop: ItineraryStop, memberId?: string) {
  const booking = getMemberBookingGroup(stop, memberId);
  const arrowParts = stop.title.split('→').map((s) => s.trim());
  const originParsed = parseAirportEndpoint(
    booking?.fromDest?.trim() || (arrowParts[0] ?? ''),
    'DEP'
  );
  const destParsed = parseAirportEndpoint(
    booking?.toDest?.trim() || (arrowParts[1] ?? ''),
    'ARR'
  );
  const effectiveTimeLabel = booking?.etd?.trim()
    ? booking.eta?.trim()
      ? `${booking.etd.trim()} – ${booking.eta.trim()}`
      : booking.etd.trim()
    : stop.timeLabel;
  const { start, end } = splitFlightStartEnd(effectiveTimeLabel);

  const fromCode = booking?.fromDest?.trim() ? originParsed.code : stop.fromCode ?? originParsed.code;
  const fromCity = booking?.fromDest?.trim() ? originParsed.city : stop.fromCity ?? originParsed.city;
  const toCode = booking?.toDest?.trim() ? destParsed.code : stop.toCode ?? destParsed.code;
  const toCity = booking?.toDest?.trim() ? destParsed.city : stop.toCity ?? destParsed.city;
  const flightNumber =
    booking?.flightNumber?.trim() ||
    stop.flightNumber ||
    (stop.location.replace(/^Flight\s+/i, '').trim() || 'FL 101');
  const airlineName = booking?.airline?.trim() || stop.airline?.trim() || '';
  const airlineHeader = airlineName ? `${airlineName} · ${flightNumber}` : flightNumber;

  return {
    fromCode,
    fromCity,
    toCode,
    toCity,
    flightNumber,
    airlineHeader,
    departureTime: start,
    arrivalTime: end,
    durationLabel: formatFlightDuration(effectiveTimeLabel),
    stopType: stop.stopType ?? 'Direct',
    terminal: booking?.terminal?.trim() || stop.terminal?.trim() || '',
    gate: booking?.gate?.trim() || stop.gate?.trim() || '',
    seat: booking?.seat?.trim() || stop.seat?.trim() || '',
    baggage: booking?.baggage?.trim() || stop.baggage?.trim() || '',
    bookingRef: booking?.bookingRef?.trim() || stop.bookingRef || '',
  };
}

function formatReminderClock(ms: number): string {
  const d = new Date(ms);
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function getFlightReminders(
  tripStartDate: string | undefined,
  stop: ItineraryStop,
  memberId?: string
): FlightReminderItem[] {
  const { departureTime } = getFlightParsedMeta(stop, memberId);
  const depDate = getStopTargetDate(tripStartDate, stop.dayKey, departureTime);
  const depMs = depDate?.getTime() ?? null;

  const makeItem = (
    id: FlightReminderItem['id'],
    label: string,
    offsetMinutes: number,
    core: boolean,
    fallbackLabel: string
  ): FlightReminderItem => {
    const targetMs = depMs !== null ? depMs - offsetMinutes * 60_000 : null;
    return {
      id,
      label,
      timeLabel: targetMs !== null ? formatReminderClock(targetMs) : fallbackLabel,
      targetMs,
      core,
    };
  };

  return [
    makeItem('checkin', 'Check-in opens', 24 * 60, true, '24h before departure'),
    makeItem('airport', 'Leave for the airport', 3 * 60, false, '3h before departure'),
    makeItem('boarding', 'Boarding', 45, true, '45m before departure'),
    makeItem('gate_closes', 'Gate closes', 15, true, '15m before departure'),
  ];
}

export function getNextFlightAlertLabel(
  tripStartDate: string | undefined,
  stop: ItineraryStop,
  nowMs: number,
  mutedIds: string[] = [],
  memberId?: string
): string {
  const reminders = getFlightReminders(tripStartDate, stop, memberId).filter(
    (r) => r.core || !mutedIds.includes(r.id)
  );
  const upcoming = reminders.find((r) => r.targetMs !== null && r.targetMs > nowMs);
  if (!upcoming || upcoming.targetMs === null) {
    return 'Check-in opens 24h before';
  }
  const diffMins = Math.max(1, Math.floor((upcoming.targetMs - nowMs) / 60_000));
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `${upcoming.label} in ${days}d`;
  }
  if (hrs > 0) {
    return `${upcoming.label} in ${hrs}h${mins > 0 ? ` ${mins}m` : ''}`;
  }
  return `${upcoming.label} in ${mins}m`;
}

export function isFlightVisibleToMember(
  stop: ItineraryStop,
  memberId: string,
  isAdmin: boolean
): boolean {
  if (isAdmin || stop.category !== 'flight') return true;
  if (!stop.flightBookings || stop.flightBookings.length === 0) return true;
  const hasAnyAssigned = stop.flightBookings.some((b) => b.memberIds.length > 0);
  if (!hasAnyAssigned) return true;
  return stop.flightBookings.some((b) => b.memberIds.includes(memberId));
}

export function getMemberBookingRef(stop: ItineraryStop, memberId: string): string {
  const match = stop.flightBookings?.find(
    (b) => b.memberIds.includes(memberId) && b.bookingRef.trim()
  );
  if (match) return match.bookingRef.trim();
  const firstRef = stop.flightBookings?.find((b) => b.bookingRef.trim())?.bookingRef.trim();
  return firstRef || stop.bookingRef || 'K9R4TX';
}

export function getFlightTravelerIds(stop: ItineraryStop, allMemberIds: string[]): string[] {
  if (!stop.flightBookings || stop.flightBookings.length === 0) return allMemberIds;
  const assigned = new Set<string>();
  stop.flightBookings.forEach((b) => {
    b.memberIds.forEach((id) => assigned.add(id));
  });
  return assigned.size > 0 ? Array.from(assigned) : allMemberIds;
}

export function getSameBookingTravelerIds(
  stop: ItineraryStop,
  memberId: string,
  allMemberIds: string[]
): string[] {
  if (!stop.flightBookings || stop.flightBookings.length === 0) {
    return allMemberIds;
  }
  const matchingGroups = stop.flightBookings.filter((b) => b.memberIds.includes(memberId));
  if (matchingGroups.length > 0) {
    const ids = new Set<string>();
    matchingGroups.forEach((g) => g.memberIds.forEach((id) => ids.add(id)));
    return Array.from(ids);
  }
  const firstWithMembers = stop.flightBookings.find((b) => b.memberIds.length > 0);
  return firstWithMembers ? firstWithMembers.memberIds : allMemberIds;
}

export function getAdminGroupedBookingsForFlight(
  itinerary: ItineraryStop[],
  targetStop: ItineraryStop,
  allMemberIds: string[]
): { bookingRef: string; memberIds: string[] }[] {
  const targetNum = getFlightParsedMeta(targetStop).flightNumber.trim().toLowerCase();
  const matchingStops = itinerary.filter(
    (s) =>
      s.category === 'flight' &&
      s.dayKey === targetStop.dayKey &&
      getFlightParsedMeta(s).flightNumber.trim().toLowerCase() === targetNum
  );

  const groups: { bookingRef: string; memberIds: string[] }[] = [];
  matchingStops.forEach((s) => {
    if (s.flightBookings && s.flightBookings.length > 0) {
      s.flightBookings.forEach((b) => {
        if (groups.length < 5) {
          groups.push({
            bookingRef: b.bookingRef.trim() || s.bookingRef || 'Ref',
            memberIds: b.memberIds.length > 0 ? b.memberIds : allMemberIds,
          });
        }
      });
    } else if (groups.length < 5) {
      groups.push({
        bookingRef: s.bookingRef?.trim() || 'Ref',
        memberIds: allMemberIds,
      });
    }
  });

  return groups;
}
