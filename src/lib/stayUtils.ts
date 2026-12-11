import type { ItineraryStop } from '../types/troupe';
import { getStopTargetDate, type TripDayTab } from './dateUtils';

export interface RoomAssignment {
  roomName: string;
  memberIds: string[];
}

export interface HotelReminderItem {
  id: 'checkin_opens' | 'checkout_tomorrow' | 'checkout_1h';
  label: string;
  timeLabel: string;
  targetMs: number | null;
  core: boolean;
}

export interface LinkedHotelStay {
  stayId: string;
  hotelName: string;
  confirmationNumber: string;
  hotelAddress: string;
  hotelPhone: string;
  starRating: number;
  hotelAmenities: string[];
  roomList: string[];
  roomAssignments: RoomAssignment[];
  checkInStop?: ItineraryStop;
  checkOutStop?: ItineraryStop;
  checkInDayNum: number;
  checkOutDayNum: number;
  totalNights: number;
  checkInDateLabel: string;
  checkOutDateLabel: string;
}

export function extractHotelName(stop: ItineraryStop): string {
  if (stop.hotelName?.trim()) return stop.hotelName.trim();
  return stop.title.replace(/\s*\(?(check[\s-]*(in|out))\)?/gi, '').trim() || stop.title;
}

export function inferStayAction(stop: ItineraryStop): 'check_in' | 'check_out' {
  if (stop.stayAction) return stop.stayAction;
  return /check[\s-]*out/i.test(stop.title) ? 'check_out' : 'check_in';
}

export function getDayNumberFromKey(dayKey: string): number {
  const m = dayKey.match(/(\d+)/);
  return m ? Number(m[1]) : 1;
}

export function deriveLinkedStays(
  itinerary: ItineraryStop[],
  dayTabs: TripDayTab[]
): LinkedHotelStay[] {
  const stayStops = itinerary.filter((s) => s.category === 'stay');
  const groups = new Map<string, ItineraryStop[]>();

  stayStops.forEach((stop) => {
    const key =
      stop.stayId?.trim() ||
      `hotel-${extractHotelName(stop).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const list = groups.get(key) ?? [];
    list.push(stop);
    groups.set(key, list);
  });

  const stays: LinkedHotelStay[] = [];
  groups.forEach((stops, stayId) => {
    const checkInStop = stops.find((s) => inferStayAction(s) === 'check_in') ?? stops[0];
    const checkOutStop = stops.find((s) => inferStayAction(s) === 'check_out');

    const checkInDayNum = checkInStop ? getDayNumberFromKey(checkInStop.dayKey) : 1;
    const checkOutDayNum = checkOutStop
      ? getDayNumberFromKey(checkOutStop.dayKey)
      : checkInDayNum + 1;
    const totalNights = Math.max(1, checkOutDayNum - checkInDayNum);

    const inTab = dayTabs.find((d) => d.dayNumber === checkInDayNum);
    const outTab = dayTabs.find((d) => d.dayNumber === checkOutDayNum);

    const primary = checkInStop ?? checkOutStop;
    const hotelName = primary ? extractHotelName(primary) : 'Hotel Stay';
    const confirmationNumber =
      checkInStop?.confirmationNumber || checkOutStop?.confirmationNumber || 'Pending';
    const hotelAddress =
      checkInStop?.hotelAddress ||
      checkOutStop?.hotelAddress ||
      primary?.location ||
      'Address on file';
    const hotelPhone = checkInStop?.hotelPhone || checkOutStop?.hotelPhone || '+66 75 637 888';
    const starRating = checkInStop?.starRating ?? checkOutStop?.starRating ?? 4;
    const hotelAmenities =
      (checkInStop?.hotelAmenities?.length
        ? checkInStop.hotelAmenities
        : checkOutStop?.hotelAmenities) ?? [];
    const roomList =
      (checkInStop?.roomList?.length ? checkInStop.roomList : checkOutStop?.roomList) ?? [
        'Room 204',
      ];
    const roomAssignments =
      (checkInStop?.roomAssignments?.length
        ? checkInStop.roomAssignments
        : checkOutStop?.roomAssignments) ?? [];

    stays.push({
      stayId,
      hotelName,
      confirmationNumber,
      hotelAddress,
      hotelPhone,
      starRating,
      hotelAmenities,
      roomList,
      roomAssignments,
      checkInStop,
      checkOutStop,
      checkInDayNum,
      checkOutDayNum,
      totalNights,
      checkInDateLabel: inTab?.dateLabel || `Day ${checkInDayNum}`,
      checkOutDateLabel: outTab?.dateLabel || `Day ${checkOutDayNum}`,
    });
  });

  return stays;
}

function formatStayReminderClock(ms: number): string {
  const d = new Date(ms);
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}

export function getHotelReminders(
  tripStartDate: string | undefined,
  stay: LinkedHotelStay
): HotelReminderItem[] {
  const checkInDate = stay.checkInStop
    ? getStopTargetDate(tripStartDate, stay.checkInStop.dayKey, stay.checkInStop.timeLabel)
    : null;
  const checkOutDate = stay.checkOutStop
    ? getStopTargetDate(tripStartDate, stay.checkOutStop.dayKey, stay.checkOutStop.timeLabel)
    : null;

  const checkInMs = checkInDate ? checkInDate.getTime() - 3 * 3600_000 : null;
  const checkoutTomorrowMs = checkOutDate ? checkOutDate.getTime() - 24 * 3600_000 : null;
  const checkout1hMs = checkOutDate ? checkOutDate.getTime() - 1 * 3600_000 : null;

  return [
    {
      id: 'checkin_opens',
      label: 'Check-in opens',
      timeLabel: checkInMs !== null ? formatStayReminderClock(checkInMs) : '3h before check-in',
      targetMs: checkInMs,
      core: true,
    },
    {
      id: 'checkout_tomorrow',
      label: 'Check-out tomorrow',
      timeLabel:
        checkoutTomorrowMs !== null
          ? formatStayReminderClock(checkoutTomorrowMs)
          : '1 day before check-out',
      targetMs: checkoutTomorrowMs,
      core: false,
    },
    {
      id: 'checkout_1h',
      label: 'Check-out in 1 hour',
      timeLabel: checkout1hMs !== null ? formatStayReminderClock(checkout1hMs) : '1h before check-out',
      targetMs: checkout1hMs,
      core: true,
    },
  ];
}

export function getNextHotelAlertLabel(
  tripStartDate: string | undefined,
  stay: LinkedHotelStay,
  action: 'check_in' | 'check_out',
  nowMs: number
): string {
  const reminders = getHotelReminders(tripStartDate, stay);
  if (action === 'check_in') {
    const r = reminders[0];
    if (r.targetMs && r.targetMs > nowMs) {
      const hrs = Math.max(1, Math.round((r.targetMs - nowMs) / 3600_000));
      return `Check-in opens in ${hrs}h`;
    }
    return 'Check-in opens 3h before';
  }
  const r = reminders[2];
  if (r.targetMs && r.targetMs > nowMs) {
    const mins = Math.max(1, Math.floor((r.targetMs - nowMs) / 60_000));
    if (mins <= 90) return `Check-out in ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Check-out in ${hrs}h`;
    const days = Math.floor(hrs / 24);
    return `Check-out in ${days}d`;
  }
  return 'Check-out in 1h';
}
