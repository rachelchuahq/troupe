import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';
import {
  doTimesOverlap,
  generateTripDays,
  getStopEndMinutes,
  getStopStartMinutes,
  getStopTargetDate,
} from '../lib/dateUtils';
import {
  formatBoardsInLabel,
  getAdminGroupedBookingsForFlight,
  getFlightParsedMeta,
  getMemberBookingRef,
  getNextFlightAlertLabel,
  getSameBookingTravelerIds,
  isFlightVisibleToMember,
} from '../lib/flightUtils';
import {
  deriveLinkedStays,
  getDayNumberFromKey,
  getNextHotelAlertLabel,
  inferStayAction,
} from '../lib/stayUtils';

function snapTo15Min(mins: number): number {
  const clamped = Math.max(0, Math.min(23 * 60 + 45, mins));
  return Math.round(clamped / 15) * 15;
}

function formatMinutes12h(totalMins: number): string {
  const snapped = snapTo15Min(totalMins);
  const h24 = Math.floor(snapped / 60) % 24;
  const mins = snapped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function shiftStopTimeTo15MinSlot(oldTimeLabel: string, targetStartMins: number): string {
  const snappedStart = snapTo15Min(targetStartMins);
  const hasRange = oldTimeLabel.includes('–') || oldTimeLabel.includes('-');
  if (!hasRange) {
    return formatMinutes12h(snappedStart);
  }
  const oldStart = getStopStartMinutes(oldTimeLabel);
  const oldEnd = getStopEndMinutes(oldTimeLabel);
  const duration =
    oldStart < 24 * 60 && oldEnd < 24 * 60 && oldEnd > oldStart
      ? Math.max(15, snapTo15Min(oldEnd - oldStart))
      : 60;
  return `${formatMinutes12h(snappedStart)} – ${formatMinutes12h(snappedStart + duration)}`;
}

function getMidpoint15Min(prevTime?: string, nextTime?: string): number {
  const prevEnd = getStopEndMinutes(prevTime);
  const nextStart = getStopStartMinutes(nextTime);
  if (prevEnd >= 24 * 60 || nextStart >= 24 * 60) return 16 * 60;
  if (nextStart <= prevEnd) {
    return snapTo15Min(getStopStartMinutes(prevTime) + 15);
  }
  return snapTo15Min(Math.round((prevEnd + nextStart) / 2));
}

function getMidpointTimeLabel(prevTime?: string, nextTime?: string): string {
  return formatMinutes12h(getMidpoint15Min(prevTime, nextTime));
}

interface TimeWithAmPmFieldProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}

const TimeWithAmPmField: React.FC<TimeWithAmPmFieldProps> = ({
  value,
  onChange,
  placeholder = '09:00',
  required,
}) => {
  const period: 'AM' | 'PM' = /\bPM\s*$/i.test(value) ? 'PM' : 'AM';
  const timePart = value.replace(/\s*\b(AM|PM)\s*$/i, '').trim();

  const handleTimeChange = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) {
      onChange('');
      return;
    }
    if (/\b(AM|PM)\s*$/i.test(cleaned)) {
      onChange(cleaned.toUpperCase());
    } else {
      onChange(`${cleaned} ${period}`);
    }
  };

  const handlePeriodClick = (nextPeriod: 'AM' | 'PM') => {
    onChange(`${timePart || placeholder} ${nextPeriod}`);
  };

  return (
    <div className="flex items-center gap-xs min-h-[44px] px-sm rounded-md bg-surface-container-low border border-outline-variant focus-within:border-primary focus-within:ring-2 focus-within:ring-primary">
      <input
        type="text"
        inputMode="numeric"
        required={required}
        value={timePart}
        onChange={(e) => handleTimeChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-w-0 bg-transparent border-0 p-0 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant/60 focus:ring-0 focus:outline-none"
      />
      <div className="inline-flex rounded-[6px] bg-surface-container p-[2px] border border-outline-variant/60 shrink-0">
        {(['AM', 'PM'] as const).map((p) => {
          const active = Boolean(timePart) && period === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => handlePeriodClick(p)}
              className={`px-[5px] py-[2px] rounded-[4px] font-mono text-[10px] leading-none transition-colors ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
};
import type {
  FlightBookingGroup,
  ItineraryStop,
  StopCategory,
  Suggestion,
  TransitMode,
} from '../types/troupe';

function getSuggestionDayKey(dayLabel: string): string {
  const m = dayLabel.match(/DAY\s*(\d+)/i);
  return m ? `day${m[1]}` : 'day1';
}

function getSuggestionTimeLabel(dayLabel: string): string {
  const parts = dayLabel.split('·').map((p) => p.trim());
  if (parts.length >= 3) {
    return parts[parts.length - 1] || 'TBD';
  }
  const last = parts[parts.length - 1] || '';
  return /\d{1,2}:\d{2}/.test(last) ? last : 'TBD';
}

function getSuggestionCategoryMeta(category: Suggestion['category']) {
  switch (category) {
    case 'dining':
      return { label: 'Dining', icon: 'restaurant' };
    case 'stay':
      return { label: 'Stay', icon: 'hotel' };
    case 'transport':
      return { label: 'Transport', icon: 'directions_boat' };
    case 'activity':
    default:
      return { label: 'Idea', icon: 'lightbulb' };
  }
}

const TRANSIT_MODES: {
  key: TransitMode;
  label: string;
  icon: string;
  mapsMode: 'transit' | 'driving' | 'walking';
}[] = [
  { key: 'van', label: 'Van', icon: 'airport_shuttle', mapsMode: 'driving' },
  { key: 'ferry', label: 'Ferry', icon: 'directions_boat', mapsMode: 'transit' },
  { key: 'taxi', label: 'Taxi', icon: 'local_taxi', mapsMode: 'driving' },
  { key: 'bus', label: 'Bus', icon: 'directions_bus', mapsMode: 'transit' },
  { key: 'train', label: 'Train', icon: 'train', mapsMode: 'transit' },
  { key: 'tuk_tuk', label: 'Tuk-tuk', icon: 'electric_rickshaw', mapsMode: 'driving' },
  { key: 'walking', label: 'Walking', icon: 'directions_walk', mapsMode: 'walking' },
];

function getTransitModeMeta(mode?: TransitMode) {
  return TRANSIT_MODES.find((m) => m.key === mode) ?? TRANSIT_MODES[0];
}

function isTransitStop(cat?: StopCategory): boolean {
  return cat === 'transit' || cat === 'train' || cat === 'bus' || cat === 'ferry';
}

const STOP_CATEGORIES: { key: StopCategory; label: string; icon: string }[] = [
  { key: 'wake', label: 'Wake time', icon: 'wb_sunny' },
  { key: 'food', label: 'Meal', icon: 'restaurant' },
  { key: 'flight', label: 'Flight', icon: 'flight' },
  { key: 'train', label: 'Train', icon: 'train' },
  { key: 'bus', label: 'Bus', icon: 'directions_bus' },
  { key: 'ferry', label: 'Ferry', icon: 'directions_boat' },
  { key: 'transit', label: 'Transit', icon: 'commute' },
  { key: 'activity', label: 'Activity', icon: 'photo_camera' },
  { key: 'must_see', label: 'Sightseeing', icon: 'photo_camera' },
  { key: 'stay', label: 'Hotel Accomodation', icon: 'key' },
];

interface StopTheme {
  label: string;
  icon: string;
  cardBg: string;
  accent: string;
}

function getStopTheme(category?: StopCategory): StopTheme {
  switch (category) {
    case 'wake':
      return { label: 'Wake time', icon: 'wb_sunny', cardBg: '#FBF1CF', accent: '#E3B93C' };
    case 'break':
      return { label: 'Break time', icon: 'coffee', cardBg: '#E3F1E1', accent: '#6FAF7B' };
    case 'food':
      return { label: 'Meal', icon: 'restaurant', cardBg: '#FBE6D4', accent: '#E39A5B' };
    case 'flight':
      return { label: 'Flight', icon: 'flight', cardBg: '#DCEAF5', accent: '#6FA3CC' };
    case 'train':
      return { label: 'Train', icon: 'train', cardBg: '#DCEAF5', accent: '#6FA3CC' };
    case 'bus':
      return { label: 'Bus', icon: 'directions_bus', cardBg: '#DCEAF5', accent: '#6FA3CC' };
    case 'ferry':
      return { label: 'Ferry', icon: 'directions_boat', cardBg: '#DCEAF5', accent: '#6FA3CC' };
    case 'transit':
      return { label: 'Transit', icon: 'commute', cardBg: '#DCEAF5', accent: '#6FA3CC' };
    case 'free_time':
      return { label: 'Free time', icon: 'auto_awesome', cardBg: '#ECE6F5', accent: '#A793CC' };
    case 'stay':
      return { label: 'Hotel Accomodation', icon: 'key', cardBg: '#F1E3EE', accent: '#C48BB5' };
    case 'important':
      return { label: 'Important', icon: 'flag', cardBg: '#F8DDD8', accent: '#D9776B' };
    case 'must_see':
    case 'activity':
    default:
      return { label: 'Activity', icon: 'photo_camera', cardBg: '#D9EFEA', accent: '#5FAFA0' };
  }
}

function getStopCategoryMeta(category?: StopCategory) {
  const found = STOP_CATEGORIES.find((c) => c.key === category);
  if (found) return found;
  const theme = getStopTheme(category);
  return { key: category ?? ('activity' as const), label: theme.label, icon: theme.icon };
}

function splitStartEndTime(timeLabel: string): { start: string; end: string | null } {
  const parts = timeLabel.split(/\s*[–-]\s*/);
  if (parts.length >= 2 && parts[1]?.trim()) {
    return { start: parts[0].trim(), end: parts[1].trim() };
  }
  return { start: timeLabel.trim() || 'TBD', end: null };
}

function formatGapFreeLabel(prevTimeLabel?: string, nextTimeLabel?: string): string | null {
  const prevEnd = getStopEndMinutes(prevTimeLabel);
  const nextStart = getStopStartMinutes(nextTimeLabel);
  if (prevEnd >= 24 * 60 || nextStart >= 24 * 60) return null;
  const diff = nextStart - prevEnd;
  if (diff <= 0) return 'Back-to-back';
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m free`;
  if (hrs > 0) return `${hrs}h free`;
  return `${mins}m free`;
}

function getStopDurationMinutes(timeLabel?: string): number {
  const start = getStopStartMinutes(timeLabel);
  const end = getStopEndMinutes(timeLabel);
  if (start >= 24 * 60) return 30;
  if (end <= start || end >= 24 * 60) return 45;
  return Math.max(15, end - start);
}

export const ItineraryPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeTrip,
    currentRole,
    currentMember,
    toggleVote,
    toggleDownvote,
    approveSuggestion,
    declineSuggestion,
    addSuggestion,
    addItineraryStop,
    updateItineraryStop,
    reorderItineraryStops,
    deleteItineraryStop,
    deleteSuggestion,
    showToast,
  } = useTroupe();

  const dayTabs = useMemo(
    () => generateTripDays(activeTrip.startDate, activeTrip.endDate),
    [activeTrip.startDate, activeTrip.endDate]
  );

  const [selectedDay, setSelectedDay] = useState<string>('day1');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [draggedStopId, setDraggedStopId] = useState<string | null>(null);
  const [dragOverStopId, setDragOverStopId] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [openMenuStopId, setOpenMenuStopId] = useState<string | null>(null);
  const [highlightedStopId, setHighlightedStopId] = useState<string | null>(null);
  const [etaManuallyEdited, setEtaManuallyEdited] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!dayTabs.some((d) => d.key === selectedDay)) {
      setSelectedDay(dayTabs[0]?.key ?? 'day1');
    }
  }, [dayTabs, selectedDay]);
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const composeParam = searchParams.get('compose') === '1';
    const dayParam = searchParams.get('day');
    const focusParam = searchParams.get('focus');
    if (composeParam || dayParam || focusParam) {
      if (composeParam) setShowSuggestForm(true);
      if (dayParam && dayTabs.some((d) => d.key === dayParam)) {
        setSelectedDay(dayParam);
      }
      if (focusParam) {
        setHighlightedStopId(focusParam);
        window.setTimeout(() => {
          document.getElementById(`stop-card-${focusParam}`)?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }, 120);
      }
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, dayTabs]);

  const linkedStays = useMemo(
    () => deriveLinkedStays(activeTrip.itinerary, dayTabs),
    [activeTrip.itinerary, dayTabs]
  );

  const selectedDayNum = getDayNumberFromKey(selectedDay);
  const activeStaysForDay = useMemo(
    () =>
      linkedStays.filter(
        (stay) =>
          selectedDayNum >= stay.checkInDayNum && selectedDayNum <= stay.checkOutDayNum
      ),
    [linkedStays, selectedDayNum]
  );

  const jumpToStop = (targetDayKey: string, targetStopId: string) => {
    setSelectedDay(targetDayKey);
    setHighlightedStopId(targetStopId);
    window.setTimeout(() => {
      document.getElementById(`stop-card-${targetStopId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
  };
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [timeLabel, setTimeLabel] = useState('4:00 PM');
  const [category, setCategory] = useState<StopCategory>('must_see');
  const [airline, setAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [flightBookings, setFlightBookings] = useState<FlightBookingGroup[]>([]);
  const [fromDest, setFromDest] = useState('');
  const [toDest, setToDest] = useState('');
  const [etd, setEtd] = useState('');
  const [eta, setEta] = useState('');
  const [estimatedFare, setEstimatedFare] = useState('');
  const [nightsOfStay, setNightsOfStay] = useState('2');
  const [checkOutTime, setCheckOutTime] = useState('11:00 AM');
  const [bookingId, setBookingId] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [leadGuest, setLeadGuest] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [transitMode, setTransitMode] = useState<TransitMode>('van');
  const [transitDuration, setTransitDuration] = useState('');
  const [transitPickupPoint, setTransitPickupPoint] = useState('');
  const [transitDriverName, setTransitDriverName] = useState('');
  const [transitDriverPhone, setTransitDriverPhone] = useState('');
  const [transitAlertText, setTransitAlertText] = useState('');
  const [transitRiderIds, setTransitRiderIds] = useState<string[]>([]);
  const [transitInProgress, setTransitInProgress] = useState(false);
  const [foodMealType, setFoodMealType] = useState('Dinner');
  const [foodCuisines, setFoodCuisines] = useState('');
  const [foodPriceLevel, setFoodPriceLevel] = useState('₱₱');
  const [foodMustTry, setFoodMustTry] = useState('');
  const [foodTableSize, setFoodTableSize] = useState('');
  const [foodReservationStatus, setFoodReservationStatus] = useState<'Reserved' | 'Walk-in' | 'Pending'>('Reserved');
  const [foodDietaryNote, setFoodDietaryNote] = useState('');
  const [foodAddress, setFoodAddress] = useState('');

  const openCreateModal = (presetTime = '4:00 PM') => {
    setEditingStopId(null);
    setTitle('');
    setDescription('');
    setNotes('');
    setLinkUrl('');
    setLinkError('');
    setTimeLabel(presetTime);
    setCategory('must_see');
    setAirline('');
    setFlightNumber('');
    setFlightBookings([
      {
        bookingRef: '',
        airline: '',
        flightNumber: '',
        fromDest: '',
        toDest: '',
        etd: presetTime,
        eta: '',
        terminal: '',
        gate: '',
        seat: '',
        baggage: '',
        memberIds: activeTrip.members.map((m) => m.id),
      },
    ]);
    setFromDest('');
    setToDest('');
    setEtd(presetTime);
    setEta('');
    setEtaManuallyEdited(false);
    setEstimatedFare('');
    setNightsOfStay('2');
    setCheckOutTime('11:00 AM');
    setBookingId('');
    setReferenceId('');
    setLeadGuest('');
    setIsLocked(false);
    setTransitMode('van');
    setTransitDuration('30 min');
    setTransitPickupPoint('');
    setTransitDriverName('');
    setTransitDriverPhone('');
    setTransitAlertText('Leave in 15 min');
    setTransitRiderIds(activeTrip.members.map((m) => m.id));
    setTransitInProgress(false);
    setFoodMealType('Dinner');
    setFoodCuisines('');
    setFoodPriceLevel('₱₱');
    setFoodMustTry('');
    setFoodTableSize('');
    setFoodReservationStatus('Reserved');
    setFoodDietaryNote('');
    setFoodAddress('');
    setShowSuggestForm(true);
  };

  const openEditStopModal = (stop: (typeof activeTrip.itinerary)[number]) => {
    setEditingStopId(stop.id);
    if (stop.dayKey) setSelectedDay(stop.dayKey);
    setTitle(stop.hotelName || stop.title);
    setDescription(stop.hotelAddress || stop.location);
    setNotes(stop.notes ?? '');
    setLinkUrl('');
    setLinkError('');
    setTimeLabel(stop.timeLabel);
    setCategory(isTransitStop(stop.category) ? 'transit' : stop.category ?? 'activity');
    const routeSource = stop.title.includes('→') ? stop.title : stop.location;
    const arrowParts = routeSource.split('→').map((s) => s.trim());
    setFromDest(arrowParts[0]?.replace(/^[^:]+:\s*/, '') ?? '');
    setToDest(arrowParts[1] ?? '');
    const timeParts = stop.timeLabel.split('–').map((s) => s.trim());
    setEtd(timeParts[0] ?? stop.timeLabel);
    setEta(timeParts[1] ?? '');
    setAirline(stop.airline ?? '');
    setFlightNumber(
      stop.flightNumber ??
        (stop.category === 'flight' ? stop.location.replace(/^Flight\s+/i, '').trim() : '')
    );
    setFlightBookings(
      stop.flightBookings && stop.flightBookings.length > 0
        ? stop.flightBookings.map((b) => ({
            bookingRef: b.bookingRef ?? '',
            airline: b.airline ?? stop.airline ?? '',
            flightNumber:
              b.flightNumber ??
              stop.flightNumber ??
              stop.location.replace(/^Flight\s+/i, '').trim(),
            fromDest: b.fromDest ?? (arrowParts[0]?.replace(/^[^:]+:\s*/, '') ?? ''),
            toDest: b.toDest ?? (arrowParts[1] ?? ''),
            etd: b.etd ?? (timeParts[0] ?? stop.timeLabel),
            eta: b.eta ?? (timeParts[1] ?? ''),
            terminal: b.terminal ?? stop.terminal ?? '',
            gate: b.gate ?? stop.gate ?? '',
            seat: b.seat ?? stop.seat ?? '',
            baggage: b.baggage ?? stop.baggage ?? '',
            memberIds: [...b.memberIds],
          }))
        : [
            {
              bookingRef: stop.bookingRef ?? '',
              airline: stop.airline ?? '',
              flightNumber:
                stop.flightNumber ??
                (stop.category === 'flight' ? stop.location.replace(/^Flight\s+/i, '').trim() : ''),
              fromDest: arrowParts[0]?.replace(/^[^:]+:\s*/, '') ?? '',
              toDest: arrowParts[1] ?? '',
              etd: timeParts[0] ?? stop.timeLabel,
              eta: timeParts[1] ?? '',
              terminal: stop.terminal ?? '',
              gate: stop.gate ?? '',
              seat: stop.seat ?? '',
              baggage: stop.baggage ?? '',
              memberIds: activeTrip.members.map((m) => m.id),
            },
          ]
    );
    setEstimatedFare(stop.metaTag?.replace(/^Est\.\s*₱?/i, '') ?? '');
    const matchingStay = linkedStays.find(
      (s) => s.checkInStop?.id === stop.id || s.checkOutStop?.id === stop.id
    );
    setNightsOfStay(String(matchingStay?.totalNights ?? 2));
    setCheckOutTime(matchingStay?.checkOutStop?.timeLabel ?? '11:00 AM');
    setBookingId(stop.bookingId ?? '');
    setReferenceId(stop.confirmationNumber ?? '');
    setLeadGuest(stop.leadGuest ?? '');
    setIsLocked(Boolean(stop.locked));
    setTransitMode(
      stop.transitMode ??
        (stop.category === 'train' || stop.category === 'bus' || stop.category === 'ferry'
          ? stop.category
          : 'van')
    );
    setTransitDuration(stop.transitDuration ?? '30 min');
    setTransitPickupPoint(stop.transitPickupPoint ?? stop.location ?? '');
    setTransitDriverName(stop.transitDriverName ?? '');
    setTransitDriverPhone(stop.transitDriverPhone ?? '');
    setTransitAlertText(stop.transitAlertText ?? 'Leave in 15 min');
    setTransitRiderIds(
      stop.transitRiderIds && stop.transitRiderIds.length > 0
        ? stop.transitRiderIds
        : activeTrip.members.map((m) => m.id)
    );
    setTransitInProgress(Boolean(stop.transitInProgress));
    setFoodMealType(stop.foodMealType ?? 'Dinner');
    setFoodCuisines((stop.foodCuisines ?? []).join(', '));
    setFoodPriceLevel(stop.foodPriceLevel ?? '₱₱');
    setFoodMustTry((stop.foodMustTry ?? []).join(', '));
    setFoodTableSize(stop.foodTableSize ?? '');
    setFoodReservationStatus(stop.foodReservationStatus ?? 'Reserved');
    setFoodDietaryNote(stop.foodDietaryNote ?? '');
    setFoodAddress(stop.foodAddress ?? stop.location ?? '');
    setShowSuggestForm(true);
  };

  const isAdmin = currentRole === 'admin';
  const dayStops = useMemo(() => {
    return activeTrip.itinerary
      .filter((s) => s.dayKey === selectedDay && isFlightVisibleToMember(s, currentMember.id, isAdmin))
      .sort((a, b) => {
        const timeDiff = getStopStartMinutes(a.timeLabel) - getStopStartMinutes(b.timeLabel);
        if (timeDiff !== 0) return timeDiff;
        return (a.order ?? 0) - (b.order ?? 0);
      });
  }, [activeTrip.itinerary, selectedDay, currentMember.id, isAdmin]);

  const pendingSuggestions = activeTrip.suggestions.filter((s) => s.status === 'pending');

  type TimelineItem =
    | { kind: 'stop'; id: string; timeLabel: string; stop: ItineraryStop }
    | { kind: 'suggestion'; id: string; timeLabel: string; suggestion: Suggestion };

  const dayTimelineItems = useMemo<TimelineItem[]>(() => {
    const confirmedItems: TimelineItem[] = dayStops.map((stop) => ({
      kind: 'stop',
      id: `stop-${stop.id}`,
      timeLabel: stop.timeLabel,
      stop,
    }));
    const pendingItems: TimelineItem[] = pendingSuggestions
      .filter((sug) => getSuggestionDayKey(sug.dayLabel) === selectedDay)
      .map((sug): TimelineItem => ({
        kind: 'suggestion',
        id: `sug-${sug.id}`,
        timeLabel: getSuggestionTimeLabel(sug.dayLabel),
        suggestion: sug,
      }));
    return [...confirmedItems, ...pendingItems].sort((a, b) => {
      const timeDiff = getStopStartMinutes(a.timeLabel) - getStopStartMinutes(b.timeLabel);
      if (timeDiff !== 0) return timeDiff;
      if (a.kind === 'stop' && b.kind === 'stop') {
        return (a.stop.order ?? 0) - (b.stop.order ?? 0);
      }
      return 0;
    });
  }, [dayStops, pendingSuggestions, selectedDay]);

  const dayPendingCount = dayTimelineItems.filter((item) => item.kind === 'suggestion').length;

  const isTransport =
    category === 'flight' ||
    category === 'train' ||
    category === 'bus' ||
    category === 'ferry' ||
    category === 'transit';
  const isSimpleTimeBlock =
    category === 'wake' || category === 'break' || category === 'free_time';

  const add15Min12h = (startStr: string): string => {
    const startMins = getStopStartMinutes(startStr);
    if (startMins >= 24 * 60) return '8:15 AM';
    return formatMinutes12h(startMins + 15);
  };

  const canSubmit = (() => {
    if (category === 'flight') {
      return flightBookings.some((b) =>
        Boolean(
          b.flightNumber?.trim() &&
            b.fromDest?.trim() &&
            b.toDest?.trim() &&
            b.etd?.trim()
        )
      );
    }
    if (category === 'train' || category === 'bus' || category === 'ferry') {
      return Boolean(fromDest.trim() && toDest.trim() && etd.trim());
    }
    if (category === 'transit') {
      return Boolean(fromDest.trim() && toDest.trim() && etd.trim());
    }
    if (category === 'stay') {
      return Boolean(
        title.trim() &&
          description.trim() &&
          (parseInt(nightsOfStay, 10) || 0) >= 1
      );
    }
    if (isSimpleTimeBlock) {
      return Boolean(etd.trim());
    }
    return Boolean(title.trim());
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const dayObj = dayTabs.find((d) => d.key === selectedDay) ?? dayTabs[0];

    let computedTitle = title.trim();
    let computedLocation = description.trim();
    let computedTime = timeLabel.trim() || 'TBD';
    let computedNotes = notes.trim() || undefined;
    let computedMeta: string | undefined;

    if (isSimpleTimeBlock) {
      computedTitle = title.trim() || getStopTheme(category).label;
      computedLocation = description.trim();
      computedNotes = undefined;
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim();
    } else if (category === 'flight') {
      const primary =
        flightBookings.find(
          (b) => b.flightNumber?.trim() && b.fromDest?.trim() && b.toDest?.trim() && b.etd?.trim()
        ) ?? flightBookings[0];
      const pFrom = primary?.fromDest?.trim() || fromDest.trim();
      const pTo = primary?.toDest?.trim() || toDest.trim();
      const pNum = primary?.flightNumber?.trim() || flightNumber.trim();
      const pEtd = primary?.etd?.trim() || etd.trim();
      const pEta = primary?.eta?.trim() || eta.trim();
      computedTitle = `${pFrom} → ${pTo}`;
      computedLocation = `Flight ${pNum}`;
      computedTime = pEta ? `${pEtd} – ${pEta}` : pEtd;
    } else if (category === 'train' || category === 'bus' || category === 'ferry') {
      const catLabel = getStopCategoryMeta(category).label;
      computedTitle = `${fromDest.trim()} → ${toDest.trim()}`;
      computedLocation = estimatedFare.trim()
        ? `${catLabel} · Est. ₱${estimatedFare.trim()}`
        : catLabel;
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim();
      if (estimatedFare.trim()) {
        computedMeta = `Est. ₱${estimatedFare.trim()}`;
      }
    } else if (category === 'transit') {
      computedTitle = `${fromDest.trim()} → ${toDest.trim()}`;
      computedLocation = transitPickupPoint.trim() || 'Pickup point';
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim();
      if (estimatedFare.trim()) {
        computedMeta = /^est\./i.test(estimatedFare.trim())
          ? estimatedFare.trim()
          : `Est. ₱${estimatedFare.trim()}`;
      }
    } else if (category === 'stay') {
      const cleanHotelName =
        title
          .trim()
          .replace(/\s*\(?(check[\s-]*(in|out))\)?/gi, '')
          .trim() || title.trim();
      const existingStop = editingStopId
        ? activeTrip.itinerary.find((s) => s.id === editingStopId)
        : undefined;
      const isEditingCheckOut = existingStop
        ? inferStayAction(existingStop) === 'check_out'
        : false;
      computedTitle = `${cleanHotelName} ${isEditingCheckOut ? 'Check-out' : 'Check-in'}`;
      computedTime = timeLabel.trim() || (isEditingCheckOut ? '11:00 AM' : '2:00 PM');
    } else if (
      category === 'must_see' ||
      category === 'activity' ||
      category === 'important'
    ) {
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim() || timeLabel.trim() || 'TBD';
    }

    let validUrl = '';
    if (!isTransport && linkUrl.trim()) {
      const trimmed = linkUrl.trim();
      const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(withProtocol);
        if (!parsed.hostname.includes('.')) {
          setLinkError('Please paste a valid Google Maps or website link.');
          return;
        }
        validUrl = parsed.toString();
      } catch {
        setLinkError('Please paste a valid Google Maps or website link.');
        return;
      }
    }
    setLinkError('');

    if (isAdmin) {
      if (category === 'stay') {
        const cleanHotelName =
          title
            .trim()
            .replace(/\s*\(?(check[\s-]*(in|out))\)?/gi, '')
            .trim() || title.trim();
        const nights = Math.max(1, parseInt(nightsOfStay, 10) || 1);
        const sharedFields = {
          hotelName: cleanHotelName,
          hotelAddress: description.trim() || activeTrip.destination,
          confirmationNumber: referenceId.trim() || undefined,
          bookingId: bookingId.trim() || undefined,
          leadGuest: leadGuest.trim() || undefined,
        };

        if (editingStopId) {
          const existingStop = activeTrip.itinerary.find((s) => s.id === editingStopId);
          const action = existingStop ? inferStayAction(existingStop) : 'check_in';
          updateItineraryStop(editingStopId, {
            dayKey: dayObj.key,
            dayLabel: dayObj.upperLabel,
            timeLabel: computedTime,
            title: computedTitle,
            location: computedLocation,
            notes: computedNotes,
            metaTag: computedMeta,
            category,
            locked: isLocked,
            stayAction: action,
            ...sharedFields,
          });
          if (action === 'check_in' && existingStop?.stayId) {
            const linkedOut = activeTrip.itinerary.find(
              (s) =>
                s.stayId === existingStop.stayId &&
                s.id !== existingStop.id &&
                inferStayAction(s) === 'check_out'
            );
            const checkOutDayNum = getDayNumberFromKey(dayObj.key) + nights;
            const checkOutDayObj = dayTabs.find((d) => d.dayNumber === checkOutDayNum) ?? {
              key: `day${checkOutDayNum}`,
              upperLabel: `DAY ${checkOutDayNum}`,
            };
            if (linkedOut) {
              updateItineraryStop(linkedOut.id, {
                dayKey: checkOutDayObj.key,
                dayLabel: checkOutDayObj.upperLabel,
                timeLabel: checkOutTime.trim() || '11:00 AM',
                title: `${cleanHotelName} Check-out`,
                location: sharedFields.hotelAddress,
                ...sharedFields,
              });
            }
          } else if (action === 'check_out' && existingStop?.stayId) {
            const linkedIn = activeTrip.itinerary.find(
              (s) =>
                s.stayId === existingStop.stayId &&
                s.id !== existingStop.id &&
                inferStayAction(s) === 'check_in'
            );
            if (linkedIn) {
              updateItineraryStop(linkedIn.id, {
                title: `${cleanHotelName} Check-in`,
                location: sharedFields.hotelAddress,
                ...sharedFields,
              });
            }
          }
        } else {
          const stayId = `stay-${Date.now()}`;
          addItineraryStop({
            dayKey: dayObj.key,
            dayLabel: dayObj.upperLabel,
            timeLabel: computedTime,
            title: `${cleanHotelName} Check-in`,
            location: sharedFields.hotelAddress,
            notes: computedNotes,
            metaTag: computedMeta,
            category: 'stay',
            locked: isLocked,
            status: 'confirmed',
            addedByName: currentMember.name.split(' ')[0],
            addedByRole: 'admin',
            addedByAvatar: currentMember.avatarUrl,
            stayId,
            stayAction: 'check_in',
            ...sharedFields,
          });

          const checkOutDayNum = getDayNumberFromKey(dayObj.key) + nights;
          const checkOutDayObj = dayTabs.find((d) => d.dayNumber === checkOutDayNum) ?? {
            key: `day${checkOutDayNum}`,
            upperLabel: `DAY ${checkOutDayNum}`,
          };
          addItineraryStop({
            dayKey: checkOutDayObj.key,
            dayLabel: checkOutDayObj.upperLabel,
            timeLabel: checkOutTime.trim() || '11:00 AM',
            title: `${cleanHotelName} Check-out`,
            location: sharedFields.hotelAddress,
            category: 'stay',
            locked: isLocked,
            status: 'confirmed',
            addedByName: currentMember.name.split(' ')[0],
            addedByRole: 'admin',
            addedByAvatar: currentMember.avatarUrl,
            stayId,
            stayAction: 'check_out',
            ...sharedFields,
          });
        }
      } else if (category === 'flight') {
        const normalizedBookings = flightBookings
          .map((b) => ({
            bookingRef: b.bookingRef.trim().toUpperCase(),
            airline: b.airline?.trim() || undefined,
            flightNumber: b.flightNumber?.trim() || undefined,
            fromDest: b.fromDest?.trim() || undefined,
            toDest: b.toDest?.trim() || undefined,
            etd: b.etd?.trim() || undefined,
            eta: b.eta?.trim() || undefined,
            terminal: b.terminal?.trim() || undefined,
            gate: b.gate?.trim() || undefined,
            seat: b.seat?.trim() || undefined,
            baggage: b.baggage?.trim() || undefined,
            memberIds: b.memberIds,
          }))
          .filter((b) => b.flightNumber || b.bookingRef || b.memberIds.length > 0);

        const main = normalizedBookings[0];
        const bFrom = main?.fromDest || fromDest.trim() || 'DEP';
        const bTo = main?.toDest || toDest.trim() || 'ARR';
        const bNum = main?.flightNumber || flightNumber.trim() || 'FL 101';
        const bEtd = main?.etd || etd.trim() || '9:00 AM';
        const bEta = main?.eta || eta.trim() || '';
        const bAirline = main?.airline || airline.trim() || undefined;
        const bTerminal = main?.terminal || undefined;
        const bGate = main?.gate || undefined;
        const bSeat = main?.seat || undefined;
        const bBaggage = main?.baggage || undefined;

        const hydratedBookings = normalizedBookings.map((b) => ({
          ...b,
          airline: bAirline,
          flightNumber: bNum,
          fromDest: bFrom,
          toDest: bTo,
          etd: bEtd,
          eta: bEta || undefined,
          terminal: bTerminal,
          gate: bGate,
          seat: bSeat,
          baggage: bBaggage,
        }));

        const payload = {
          dayKey: dayObj.key,
          dayLabel: dayObj.upperLabel,
          timeLabel: bEta ? `${bEtd} – ${bEta}` : bEtd,
          title: `${bFrom} → ${bTo}`,
          location: `Flight ${bNum}`,
          notes: computedNotes,
          metaTag: computedMeta,
          category: 'flight' as const,
          locked: isLocked,
          airline: bAirline,
          flightNumber: bNum,
          bookingRef: hydratedBookings.find((b) => b.bookingRef)?.bookingRef || undefined,
          terminal: bTerminal,
          gate: bGate,
          seat: bSeat,
          baggage: bBaggage,
          flightBookings: hydratedBookings,
        };

        if (editingStopId) {
          updateItineraryStop(editingStopId, payload);
        } else {
          addItineraryStop({
            ...payload,
            status: 'confirmed',
            addedByName: currentMember.name.split(' ')[0],
            addedByRole: 'admin',
            addedByAvatar: currentMember.avatarUrl,
          });
        }
      } else if (category === 'transit') {
        const transitPayload = {
          dayKey: dayObj.key,
          dayLabel: dayObj.upperLabel,
          timeLabel: computedTime,
          title: computedTitle,
          location: computedLocation,
          notes: computedNotes,
          metaTag: computedMeta,
          category: 'transit' as const,
          locked: isLocked,
          transitMode,
          transitFrom: fromDest.trim(),
          transitTo: toDest.trim(),
          transitDuration: transitDuration.trim() || '30 min',
          transitCost: computedMeta,
          transitPickupTime: etd.trim() || '9:30 AM',
          transitPickupPoint: transitPickupPoint.trim() || undefined,
          transitDriverName: transitDriverName.trim() || undefined,
          transitDriverPhone: transitDriverPhone.trim() || undefined,
          transitRiderIds: transitRiderIds.length > 0 ? transitRiderIds : activeTrip.members.map((m) => m.id),
          transitAlertText: transitAlertText.trim() || 'Leave in 15 min',
          transitInProgress,
        };
        if (editingStopId) {
          updateItineraryStop(editingStopId, transitPayload);
        } else {
          addItineraryStop({
            ...transitPayload,
            status: 'confirmed',
            addedByName: currentMember.name.split(' ')[0],
            addedByRole: 'admin',
            addedByAvatar: currentMember.avatarUrl,
          });
        }
      } else if (category === 'food') {
        const parsedCuisines = foodCuisines
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const parsedMustTry = foodMustTry
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const foodPayload = {
          dayKey: dayObj.key,
          dayLabel: dayObj.upperLabel,
          timeLabel: computedTime,
          title: computedTitle,
          location: foodAddress.trim() || computedLocation,
          notes: computedNotes,
          metaTag: foodPriceLevel.trim() || computedMeta,
          category: 'food' as const,
          locked: isLocked,
          foodMealType: foodMealType.trim() || 'Dinner',
          foodCuisines: parsedCuisines,
          foodPriceLevel: foodPriceLevel.trim() || '₱₱',
          foodMustTry: parsedMustTry,
          foodTableSize: foodTableSize.trim() || undefined,
          foodReservationStatus,
          foodDietaryNote: foodDietaryNote.trim() || undefined,
          foodAddress: foodAddress.trim() || undefined,
        };
        if (editingStopId) {
          updateItineraryStop(editingStopId, foodPayload);
        } else {
          addItineraryStop({
            ...foodPayload,
            status: 'confirmed',
            addedByName: currentMember.name.split(' ')[0],
            addedByRole: 'admin',
            addedByAvatar: currentMember.avatarUrl,
          });
        }
      } else if (editingStopId) {
        updateItineraryStop(editingStopId, {
          dayKey: dayObj.key,
          dayLabel: dayObj.upperLabel,
          timeLabel: computedTime,
          title: computedTitle,
          location: computedLocation,
          notes: computedNotes,
          metaTag: computedMeta,
          category,
          locked: isLocked,
        });
      } else {
        addItineraryStop({
          dayKey: dayObj.key,
          dayLabel: dayObj.upperLabel,
          timeLabel: computedTime,
          title: computedTitle,
          location: computedLocation,
          notes: computedNotes,
          metaTag: computedMeta,
          category,
          locked: isLocked,
          status: 'confirmed',
          addedByName: currentMember.name.split(' ')[0],
          addedByRole: 'admin',
          addedByAvatar: currentMember.avatarUrl,
        });
      }
    } else {
      const sugCat =
        category === 'food'
          ? 'dining'
          : category === 'stay'
            ? 'stay'
            : isTransport
              ? 'transport'
              : 'activity';
      const sugDescParts = [computedLocation];
      if (computedMeta) sugDescParts.push(computedMeta);
      if (computedNotes) sugDescParts.push(computedNotes);
      addSuggestion({
        title: computedTitle,
        description: sugDescParts.filter(Boolean).join(' · ') || 'Group activity idea',
        linkUrl: validUrl,
        dayLabel: `${dayObj.upperLabel} · ${computedTime}`,
        category: sugCat,
      });
    }
    setEditingStopId(null);
    setTitle('');
    setDescription('');
    setNotes('');
    setLinkUrl('');
    setFlightNumber('');
    setFromDest('');
    setToDest('');
    setEtd('');
    setEta('');
    setEstimatedFare('');
    setShowSuggestForm(false);
  };

  return (
    <AppShell>
      {/* Suggest / Add Action */}
      <button
        type="button"
        onClick={() => openCreateModal('4:00 PM')}
        className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-md bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.99] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          add
        </span>
        <span className="text-label-lg">
          {isAdmin ? 'Add stop' : 'Suggest an activity'}
        </span>
      </button>

      {/* Pop-Up Modal Add / Suggest Form */}
      {showSuggestForm && (
        <div
          onClick={() => setShowSuggestForm(false)}
          className="fixed inset-0 z-50 bg-surface/65 backdrop-blur-md flex items-center justify-center px-page-margin animate-backdrop-fade"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="w-full max-w-[398px] max-h-[88vh] overflow-y-auto rounded-xl bg-surface-container-lowest border border-outline-variant p-xl shadow-xl flex flex-col gap-md animate-quick-add-pop"
          >
            <header className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-title-lg text-on-surface">
                {isAdmin
                  ? editingStopId
                    ? 'Edit stop'
                    : 'Add confirmed stop'
                  : 'Suggest an activity'}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowSuggestForm(false)}
                className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>
            {/* Accommodation & Transit Group (Admin only) */}
            {isAdmin && (
              <div className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Accommodation &amp; Transit
                </span>
                <div className="flex flex-wrap gap-xs">
                  {STOP_CATEGORIES.filter((c) =>
                    c.key === 'flight' ||
                    c.key === 'stay' ||
                    c.key === 'transit'
                  ).map((cat) => {
                    const selected = category === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => {
                          setCategory(cat.key);
                          setEtaManuallyEdited(false);
                          if (cat.key === 'stay' && !editingStopId) {
                            setTimeLabel('2:00 PM');
                            setCheckOutTime('11:00 AM');
                            setNightsOfStay('2');
                          }
                        }}
                        className={`inline-flex items-center gap-xs min-h-[34px] px-md py-xs rounded-full border font-label text-label-sm transition-colors duration-state-change ${
                          selected
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          {cat.icon}
                        </span>
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Stop Type Selector (Below) */}
            <div className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-on-surface-variant">
                Stop type
              </span>
              <div className="flex flex-wrap gap-xs">
                {(isAdmin
                  ? STOP_CATEGORIES.filter(
                      (c) =>
                        c.key !== 'flight' &&
                        c.key !== 'stay' &&
                        c.key !== 'transit' &&
                        c.key !== 'train' &&
                        c.key !== 'bus' &&
                        c.key !== 'ferry'
                    )
                  : STOP_CATEGORIES.filter(
                      (c) =>
                        c.key === 'food' ||
                        c.key === 'activity' ||
                        c.key === 'must_see' ||
                        c.key === 'important'
                    )
                ).map((cat) => {
                  const selected = category === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setCategory(cat.key);
                        setEtaManuallyEdited(false);
                        if (cat.key === 'wake' || cat.key === 'break' || cat.key === 'free_time') {
                          const baseStart = etd.trim() || '8:00 AM';
                          if (!etd.trim()) setEtd(baseStart);
                          setEta(add15Min12h(baseStart));
                        }
                      }}
                      className={`inline-flex items-center gap-xs min-h-[34px] px-md py-xs rounded-full border font-label text-label-sm transition-colors duration-state-change ${
                        selected
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {cat.icon}
                      </span>
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Category-Specific Fields */}
            {category === 'flight' && (() => {
              const primaryFlight = flightBookings[0] ?? {
                bookingRef: '',
                airline: '',
                flightNumber: '',
                fromDest: '',
                toDest: '',
                etd: '9:00 AM',
                eta: '',
                terminal: '',
                gate: '',
                seat: '',
                baggage: '',
                memberIds: [],
              };
              const updatePrimaryFlight = (patch: Partial<FlightBookingGroup>) => {
                setFlightBookings((prev) =>
                  prev.map((item, i) => (i === 0 ? { ...item, ...patch } : item))
                );
              };
              return (
              <div className="flex flex-col gap-sm">
                <span className="font-label text-label-sm text-on-surface">
                  Flight Details
                </span>

                {/* Single Flight Details Card */}
                <div className="rounded-lg bg-surface-container-low border border-outline-variant p-md flex flex-col gap-sm">
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Airline
                      </label>
                      <input
                        type="text"
                        value={primaryFlight.airline ?? ''}
                        onChange={(e) => updatePrimaryFlight({ airline: e.target.value })}
                        placeholder="e.g. Cebu Pacific"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Flight Number
                      </label>
                      <input
                        type="text"
                        required
                        value={primaryFlight.flightNumber ?? ''}
                        onChange={(e) => updatePrimaryFlight({ flightNumber: e.target.value })}
                        placeholder="e.g. 5J 123"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        From Destination
                      </label>
                      <input
                        type="text"
                        required
                        value={primaryFlight.fromDest ?? ''}
                        onChange={(e) => updatePrimaryFlight({ fromDest: e.target.value })}
                        placeholder="Origin (e.g. MNL)"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        To Destination
                      </label>
                      <input
                        type="text"
                        required
                        value={primaryFlight.toDest ?? ''}
                        onChange={(e) => updatePrimaryFlight({ toDest: e.target.value })}
                        placeholder="Arrival (e.g. KBV)"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        ETD
                      </label>
                      <TimeWithAmPmField
                        value={primaryFlight.etd ?? ''}
                        onChange={(val) => updatePrimaryFlight({ etd: val })}
                        placeholder="06:40"
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        ETA
                      </label>
                      <TimeWithAmPmField
                        value={primaryFlight.eta ?? ''}
                        onChange={(val) => updatePrimaryFlight({ eta: val })}
                        placeholder="09:55"
                      />
                    </div>
                  </div>

                  {/* Terminal, Gate, Seat, Baggage below ETD and ETA */}
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Terminal
                      </label>
                      <input
                        type="text"
                        value={primaryFlight.terminal ?? ''}
                        onChange={(e) => updatePrimaryFlight({ terminal: e.target.value })}
                        placeholder="e.g. T3"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Gate
                      </label>
                      <input
                        type="text"
                        value={primaryFlight.gate ?? ''}
                        onChange={(e) => updatePrimaryFlight({ gate: e.target.value })}
                        placeholder="e.g. A12"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Seat
                      </label>
                      <input
                        type="text"
                        value={primaryFlight.seat ?? ''}
                        onChange={(e) => updatePrimaryFlight({ seat: e.target.value })}
                        placeholder="e.g. 14A–F"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Baggage
                      </label>
                      <input
                        type="text"
                        value={primaryFlight.baggage ?? ''}
                        onChange={(e) => updatePrimaryFlight({ baggage: e.target.value })}
                        placeholder="e.g. 20 kg"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* + Add booking reference below the Flight Details card */}
                {flightBookings.length < 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      setFlightBookings((prev) => [
                        ...prev,
                        {
                          bookingRef: '',
                          memberIds: [],
                        },
                      ])
                    }
                    className="self-start inline-flex items-center gap-[4px] px-md py-[6px] rounded-full bg-primary-95 text-primary font-label text-label-sm hover:bg-primary hover:text-on-primary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]">add</span>
                    <span>Add booking reference</span>
                  </button>
                )}

                {/* Booking Reference # cards */}
                {flightBookings.map((booking, bIdx) => (
                  <div
                    key={`fref-${bIdx}`}
                    className="rounded-lg bg-surface-container-lowest border border-outline-variant p-md flex flex-col gap-sm"
                  >
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-xs">
                        <label className="font-label text-label-sm text-on-surface">
                          Booking Reference # {bIdx + 1}
                        </label>
                        {flightBookings.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove booking reference"
                            onClick={() =>
                              setFlightBookings((prev) => prev.filter((_, i) => i !== bIdx))
                            }
                            className="inline-flex items-center justify-center w-[26px] h-[26px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/40"
                          >
                            <span className="material-symbols-outlined text-[15px]">close</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={booking.bookingRef}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFlightBookings((prev) =>
                            prev.map((item, i) =>
                              i === bIdx ? { ...item, bookingRef: val } : item
                            )
                          );
                        }}
                        placeholder="e.g. K9R4TX"
                        className="w-full min-h-[40px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm uppercase focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-[4px]">
                      <span className="font-label text-[11px] text-on-surface-variant">
                        Select travelers for this reference booking:
                      </span>
                      <div className="flex flex-wrap gap-[6px]">
                        {activeTrip.members.map((m) => {
                          const selected = booking.memberIds.includes(m.id);
                          return (
                            <button
                              key={`fref-${bIdx}-${m.id}`}
                              type="button"
                              onClick={() =>
                                setFlightBookings((prev) =>
                                  prev.map((item, i) => {
                                    if (i !== bIdx) return item;
                                    const nextIds = selected
                                      ? item.memberIds.filter((id) => id !== m.id)
                                      : [...item.memberIds, m.id];
                                    return { ...item, memberIds: nextIds };
                                  })
                                )
                              }
                              className={`inline-flex items-center gap-[5px] px-sm py-[3px] rounded-full border font-label text-[11px] transition-colors ${
                                selected
                                  ? 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                              }`}
                            >
                              <Avatar
                                name={m.name}
                                role={m.role}
                                avatarUrl={m.avatarUrl}
                                emoji={m.emoji}
                                size="xs"
                                showRoleBadge={false}
                              />
                              <span>{m.name.split(' ')[0]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              );
            })()}

            {category === 'transit' && (
              <div className="flex flex-col gap-sm">
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Transit Mode
                  </span>
                  <div className="flex flex-wrap gap-[6px]">
                    {TRANSIT_MODES.map((m) => {
                      const active = transitMode === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setTransitMode(m.key)}
                          className={`inline-flex items-center gap-[5px] px-sm py-[5px] rounded-full border font-label text-[12px] transition-colors ${
                            active
                              ? 'bg-[#1B4332] text-[#FDFBF5] border-[#1B4332]'
                              : 'bg-[#DCEAF5]/60 text-[#142D22] border-[#6FA3CC]/50 hover:bg-[#DCEAF5]'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {m.icon}
                          </span>
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      From
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={fromDest}
                      onChange={(e) => setFromDest(e.target.value)}
                      placeholder="e.g. Krabi Town"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      To
                    </label>
                    <input
                      type="text"
                      required
                      value={toDest}
                      onChange={(e) => setToDest(e.target.value)}
                      placeholder="e.g. Ao Nang"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-sm items-end">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Pickup Time
                    </label>
                    <TimeWithAmPmField
                      value={etd}
                      onChange={setEtd}
                      placeholder="9:30 AM"
                      required
                    />
                  </div>
                  <label className="inline-flex items-center gap-xs min-h-[42px] px-md rounded-md bg-[#DCEAF5]/60 border border-[#6FA3CC]/50 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={transitInProgress}
                      onChange={(e) => setTransitInProgress(e.target.checked)}
                      className="accent-[#1B4332]"
                    />
                    <span className="font-label text-[12px] text-[#142D22]">
                      In transit now
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={transitDuration}
                      onChange={(e) => setTransitDuration(e.target.value)}
                      placeholder="e.g. 30 min"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Estimated Fare (₱)
                    </label>
                    <input
                      type="text"
                      value={estimatedFare}
                      onChange={(e) => setEstimatedFare(e.target.value)}
                      placeholder="e.g. 200"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-[4px]">
                  <span className="font-label text-[11px] text-on-surface-variant">
                    Riding
                  </span>
                  <div className="flex flex-wrap gap-[6px]">
                    {activeTrip.members.map((m) => {
                      const selected = transitRiderIds.includes(m.id);
                      return (
                        <button
                          key={`rider-${m.id}`}
                          type="button"
                          onClick={() =>
                            setTransitRiderIds((prev) =>
                              selected
                                ? prev.filter((id) => id !== m.id)
                                : [...prev, m.id]
                            )
                          }
                          className={`inline-flex items-center gap-[5px] px-sm py-[3px] rounded-full border font-label text-[11px] transition-colors ${
                            selected
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                          }`}
                        >
                          <Avatar
                            name={m.name}
                            role={m.role}
                            avatarUrl={m.avatarUrl}
                            emoji={m.emoji}
                            size="xs"
                            showRoleBadge={false}
                          />
                          <span>{m.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {(category === 'train' || category === 'bus' || category === 'ferry') && (
              <div className="flex flex-col gap-sm">
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      From Destination
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={fromDest}
                      onChange={(e) => setFromDest(e.target.value)}
                      placeholder="Departure point"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      To Destination
                    </label>
                    <input
                      type="text"
                      required
                      value={toDest}
                      onChange={(e) => setToDest(e.target.value)}
                      placeholder="Arrival point"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      ETD
                    </label>
                    <TimeWithAmPmField
                      value={etd}
                      onChange={setEtd}
                      placeholder="09:00"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      ETA
                    </label>
                    <TimeWithAmPmField
                      value={eta}
                      onChange={setEta}
                      placeholder="01:15"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Estimated Fare (₱)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={estimatedFare}
                    onChange={(e) => setEstimatedFare(e.target.value)}
                    placeholder="e.g. 1,250"
                    className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
            )}

            {category === 'stay' && (
              <div className="flex flex-col gap-sm">
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Hotel Name
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Villa Solare"
                    className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Hotel Location
                    </label>
                    <input
                      type="text"
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Address or area"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      # Nights of Stay
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={nightsOfStay}
                      onChange={(e) => setNightsOfStay(e.target.value)}
                      placeholder="2"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm tabular-nums focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Check-in Time
                    </label>
                    <TimeWithAmPmField
                      value={timeLabel}
                      onChange={setTimeLabel}
                      placeholder="02:00"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Check-out Time
                    </label>
                    <TimeWithAmPmField
                      value={checkOutTime}
                      onChange={setCheckOutTime}
                      placeholder="11:00"
                    />
                  </div>
                </div>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Pre-filled standard checkout times. You may edit as needed.
                </p>

                {/* Booking Details */}
                <div className="pt-xs border-t border-outline-variant/60 flex flex-col gap-sm">
                  <span className="font-label text-label-sm text-on-surface">
                    Booking Details
                  </span>
                  <div className="grid grid-cols-2 gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Booking ID
                      </label>
                      <input
                        type="text"
                        value={bookingId}
                        onChange={(e) => setBookingId(e.target.value)}
                        placeholder="e.g. BK-49201"
                        className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Reference ID
                      </label>
                      <input
                        type="text"
                        value={referenceId}
                        onChange={(e) => setReferenceId(e.target.value)}
                        placeholder="e.g. VS-88412"
                        className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Lead Guest
                    </label>
                    <input
                      type="text"
                      value={leadGuest}
                      onChange={(e) => setLeadGuest(e.target.value)}
                      placeholder="e.g. Maya Lin"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {category === 'food' && (
              <div className="flex flex-col gap-sm">
                <div className="grid grid-cols-3 gap-sm">
                  <div className="col-span-2 flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Restaurant Name
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Da Vincenzo"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Time
                    </label>
                    <input
                      type="text"
                      value={timeLabel}
                      onChange={(e) => setTimeLabel(e.target.value)}
                      placeholder="7:30 PM"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Meal
                    </label>
                    <select
                      value={foodMealType}
                      onChange={(e) => setFoodMealType(e.target.value)}
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      <option value="Breakfast">Breakfast</option>
                      <option value="Lunch">Lunch</option>
                      <option value="Dinner">Dinner</option>
                      <option value="Snacks">Snacks</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Price level
                    </label>
                    <div className="flex gap-xs">
                      {['₱', '₱₱', '₱₱₱'].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setFoodPriceLevel(lvl)}
                          className={`flex-1 min-h-[42px] rounded-md border font-label text-label-sm transition-colors ${
                            foodPriceLevel === lvl
                              ? 'bg-[#E39A5B] text-[#FDFBF5] border-[#E39A5B]'
                              : 'bg-surface-container-low text-on-surface border-outline-variant'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Cuisines (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={foodCuisines}
                    onChange={(e) => setFoodCuisines(e.target.value)}
                    placeholder="e.g. Thai, Seafood"
                    className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Must try dishes (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={foodMustTry}
                    onChange={(e) => setFoodMustTry(e.target.value)}
                    placeholder="e.g. Tom yum, Grilled prawns"
                    className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Reservation / Table
                    </label>
                    <input
                      type="text"
                      value={foodTableSize}
                      onChange={(e) => setFoodTableSize(e.target.value)}
                      placeholder="e.g. Table for 12"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Status
                    </label>
                    <select
                      value={foodReservationStatus}
                      onChange={(e) =>
                        setFoodReservationStatus(
                          e.target.value as 'Reserved' | 'Walk-in' | 'Pending'
                        )
                      }
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    >
                      <option value="Reserved">Reserved</option>
                      <option value="Walk-in">Walk-in</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Dietary note (optional)
                    </label>
                    <input
                      type="text"
                      value={foodDietaryNote}
                      onChange={(e) => setFoodDietaryNote(e.target.value)}
                      placeholder="e.g. 2 vegetarian"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Address
                    </label>
                    <input
                      type="text"
                      value={foodAddress}
                      onChange={(e) => setFoodAddress(e.target.value)}
                      placeholder="e.g. Ao Nang Beachfront Rd"
                      className="w-full min-h-[42px] px-md py-xs rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Comments
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Must-try dishes, table notes..."
                    className="w-full px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-xs">
                  <label htmlFor="sug-link" className="font-label text-label-sm text-on-surface-variant">
                    Google Maps or website link
                  </label>
                  <input
                    id="sug-link"
                    type="url"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError('');
                    }}
                    placeholder="https://maps.google.com/..."
                    className={`w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border text-body-sm focus:ring-2 focus:outline-none ${
                      linkError
                        ? 'border-error focus:border-error focus:ring-error'
                        : 'border-outline-variant focus:border-primary focus:ring-primary'
                    }`}
                  />
                  {linkError && (
                    <span className="font-body text-body-sm text-error">{linkError}</span>
                  )}
                </div>
              </div>
            )}

            {(category === 'must_see' ||
              category === 'activity' ||
              category === 'wake' ||
              category === 'break' ||
              category === 'free_time' ||
              category === 'important') && (
              <div className="flex flex-col gap-sm">
                {!isSimpleTimeBlock && (
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Description
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Activity or spot description"
                      className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Start Time
                    </label>
                    <TimeWithAmPmField
                      value={etd}
                      onChange={(val) => {
                        setEtd(val);
                        if (isSimpleTimeBlock && !etaManuallyEdited) {
                          setEta(add15Min12h(val));
                        }
                      }}
                      placeholder="08:00"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      End Time
                    </label>
                    <TimeWithAmPmField
                      value={eta}
                      onChange={(val) => {
                        setEtaManuallyEdited(true);
                        setEta(val);
                      }}
                      placeholder="08:15"
                    />
                  </div>
                </div>
                {!isSimpleTimeBlock && (
                  <>
                    <div className="flex flex-col gap-xs">
                      <label className="font-label text-label-sm text-on-surface-variant">
                        Notes
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Travel reminder or notes for the group..."
                        className="w-full px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-xs">
                      <label htmlFor="sug-link" className="font-label text-label-sm text-on-surface-variant">
                        Google Maps or website link (optional)
                      </label>
                      <input
                        id="sug-link"
                        type="url"
                        value={linkUrl}
                        onChange={(e) => {
                          setLinkUrl(e.target.value);
                          if (linkError) setLinkError('');
                        }}
                        placeholder="https://maps.google.com/..."
                        className={`w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border text-body-sm focus:ring-2 focus:outline-none ${
                          linkError
                            ? 'border-error focus:border-error focus:ring-error'
                            : 'border-outline-variant focus:border-primary focus:ring-primary'
                        }`}
                      />
                      {linkError && (
                        <span className="font-body text-body-sm text-error">{linkError}</span>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {isAdmin && (
              <label className="flex items-center justify-between gap-md rounded-md bg-surface-container-low border border-outline-variant px-md py-sm cursor-pointer">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    {isLocked ? 'lock' : 'lock_open'}
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-on-surface">
                      Lock activity
                    </span>
                    <span className="font-body text-[11px] text-on-surface-variant">
                      For fixed bookings like flights or hotel check-ins
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isLocked}
                  onChange={(e) => setIsLocked(e.target.checked)}
                  className="rounded border-outline-variant text-primary focus:ring-primary"
                />
              </label>
            )}

            <div className="flex items-center gap-sm pt-xs">
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 min-h-[44px] rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {isAdmin
                  ? editingStopId
                    ? 'Save changes'
                    : 'Add to schedule'
                  : 'Post suggestion'}
              </button>
              <button
                type="button"
                onClick={() => setShowSuggestForm(false)}
                className="min-h-[44px] px-lg rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Day Selector Chips (Generated from Trip Dates) */}
      <div className="flex flex-col gap-sm">
        <div
          role="tablist"
          aria-label="Trip days"
          className="flex items-center gap-sm overflow-x-auto pb-xs no-scrollbar"
        >
          {dayTabs.map((tab) => {
            const active = tab.key === selectedDay;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedDay(tab.key);
                  setOpenMenuStopId(null);
                }}
                className={`inline-flex items-center justify-center min-h-[40px] px-lg py-xs rounded-full font-label shrink-0 transition-colors duration-state-change ease-state-change ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <span className="text-label-md tabular-nums">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Day at a Glance Strip */}
        {(dayStops.length > 0 || activeStaysForDay.length > 0) && (
          <div className="flex flex-col gap-[4px]">
            {activeStaysForDay.length > 0 && (
              <div
                aria-label="Active hotel stay across days"
                title={activeStaysForDay.map((s) => `${s.hotelName} (${s.checkInDateLabel}–${s.checkOutDateLabel})`).join(', ')}
                className="flex items-center gap-[4px] h-[7px] w-full rounded-full bg-[#ECE6F5] border border-[#A793CC]/50 px-xs overflow-hidden"
              >
                <span
                  aria-hidden="true"
                  className="w-full h-[3px] rounded-full bg-[#A793CC]/75"
                />
              </div>
            )}
            {dayStops.length > 0 && (
              <div
                aria-label="Day at a glance"
                className="flex items-center gap-[3px] h-[10px] w-full rounded-full bg-surface-container-low p-[2px] overflow-hidden border border-outline-variant/50"
              >
                {dayStops.map((stop) => {
                  const theme = getStopTheme(stop.category);
                  const duration = getStopDurationMinutes(stop.timeLabel);
                  return (
                    <div
                      key={`glance-${stop.id}`}
                      title={`${stop.title} · ${stop.timeLabel}`}
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        flexGrow: duration,
                        flexBasis: '0%',
                        backgroundColor: theme.accent,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Thin Lavender Stay Ribbon */}
        {activeStaysForDay.map((stay) => {
          const isCheckOutDay = selectedDayNum === stay.checkOutDayNum;
          const nightNum = Math.min(
            stay.totalNights,
            Math.max(1, selectedDayNum - stay.checkInDayNum + 1)
          );
          return (
            <button
              key={`ribbon-${stay.stayId}`}
              type="button"
              onClick={() => navigate(`/itinerary/stay/${stay.stayId}`)}
              className="w-full rounded-full bg-[#ECE6F5] hover:bg-[#E4DAF2] border border-[#A793CC]/55 px-md py-[7px] flex items-center justify-between gap-sm text-[#142D22] transition-colors"
            >
              <div className="flex items-center gap-xs min-w-0">
                <span
                  className="material-symbols-outlined text-[15px] shrink-0"
                  style={{ color: '#A793CC' }}
                  aria-hidden="true"
                >
                  hotel
                </span>
                <span className="font-label text-[12px] font-medium truncate">
                  {isCheckOutDay
                    ? `Checking out of ${stay.hotelName} today · ${stay.totalNights} ${stay.totalNights === 1 ? 'night' : 'nights'}`
                    : `Staying at ${stay.hotelName} · Night ${nightNum} of ${stay.totalNights}`}
                </span>
              </div>
              <span className="material-symbols-outlined text-[16px] text-[#142D22]/60 shrink-0">
                chevron_right
              </span>
            </button>
          );
        })}
      </div>

      {/* Day Timeline (Confirmed Stops + Pending Suggestions) */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <h2 className="font-headline text-title-lg text-on-surface">Day timeline</h2>
          <span className="font-label text-label-md text-on-surface-variant tabular-nums">
            {dayStops.length} confirmed
          </span>
        </div>

        {dayTimelineItems.length === 0 ? (
          <div className="rounded-xl bg-surface-container-lowest border border-outline-variant p-lg flex flex-col items-center gap-md text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No stops or suggestions for this day yet.
            </p>
            <button
              type="button"
              onClick={() => openCreateModal('9:00 AM')}
              className="inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-xs rounded-full bg-primary-95 text-primary border border-primary/30 font-label text-label-md hover:bg-primary hover:text-on-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>{isAdmin ? 'Add first stop' : 'Suggest first activity'}</span>
            </button>
          </div>
        ) : (
          <div key={selectedDay} className="flex flex-col items-stretch">
            {/* Top Quick Add / 15-min Drop Slot */}
            {(() => {
              const firstStart = dayStops[0]
                ? getStopStartMinutes(dayStops[0].timeLabel)
                : 9 * 60;
              const topSlotMins = snapTo15Min(
                firstStart < 24 * 60 ? Math.max(6 * 60, firstStart - 30) : 8 * 60
              );
              const isSlotActive = dragOverSlotKey === 'top';
              return (
                <div
                  onDragOver={(e) => {
                    if (!draggedStopId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverSlotKey !== 'top') setDragOverSlotKey('top');
                  }}
                  onDragLeave={() => {
                    if (dragOverSlotKey === 'top') setDragOverSlotKey(null);
                  }}
                  onDrop={(e) => {
                    if (!draggedStopId) return;
                    e.preventDefault();
                    const dragged = dayStops.find((s) => s.id === draggedStopId);
                    if (dragged) {
                      const nextTime = shiftStopTimeTo15MinSlot(dragged.timeLabel, topSlotMins);
                      updateItineraryStop(dragged.id, { timeLabel: nextTime });
                      const remainingIds = dayStops
                        .filter((s) => s.id !== draggedStopId)
                        .map((s) => s.id);
                      reorderItineraryStops(selectedDay, [draggedStopId, ...remainingIds]);
                    }
                    setDraggedStopId(null);
                    setDragOverStopId(null);
                    setDragOverSlotKey(null);
                  }}
                  className={`relative py-md flex items-center justify-center rounded-lg transition-colors ${
                    isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 -translate-x-1/2 top-1/2 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                  />
                  {draggedStopId ? (
                    <span className="relative z-10 inline-flex px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-label text-[11px] tabular-nums">
                      {isSlotActive
                        ? `Drop at ${formatMinutes12h(topSlotMins)}`
                        : `${formatMinutes12h(topSlotMins)} · 15m slot`}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Add activity at start of day"
                      title="Add activity at start of day"
                      onClick={() => openCreateModal('8:00 AM')}
                      className="relative z-10 inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        add
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}

            {dayTimelineItems.map((item, idx) => {
              const prevItem = idx > 0 ? dayTimelineItems[idx - 1] : undefined;
              const nextItem = dayTimelineItems[idx + 1];
              const overlapsPrev = prevItem
                ? doTimesOverlap(prevItem.timeLabel, item.timeLabel)
                : false;
              const overlapsNext = nextItem
                ? doTimesOverlap(item.timeLabel, nextItem.timeLabel)
                : false;
              const gapLabel = nextItem
                ? formatGapFreeLabel(item.timeLabel, nextItem.timeLabel)
                : null;
              const nextTitle = nextItem
                ? nextItem.kind === 'stop'
                  ? nextItem.stop.title
                  : nextItem.suggestion.title
                : '';
              const { start: startTimeText, end: endTimeText } = splitStartEndTime(item.timeLabel);

              if (item.kind === 'suggestion') {
                const sug = item.suggestion;
                const sugCatMeta = getSuggestionCategoryMeta(sug.category);
                const hasVoted = sug.votes.includes(currentMember.id);
                const downvotes = sug.downvotes ?? [];
                const hasDownvoted = downvotes.includes(currentMember.id);
                const isDeletingSug = confirmDeleteKey === `sug-${sug.id}`;

                return (
                  <div
                    key={item.id}
                    className={`animate-timeline-item flex flex-col ${
                      overlapsPrev ? '-mt-[10px] relative z-10' : ''
                    }`}
                    style={{ animationDelay: `${idx * 55}ms`, zIndex: overlapsPrev ? 10 + idx : undefined }}
                  >
                    {/* Centered Time Indicator & Connector */}
                    <div className="relative py-sm flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                      />
                      <div className="relative z-10 inline-flex items-center gap-xs px-md py-[3px] rounded-full bg-surface-container-lowest border border-outline-variant/80 shadow-xs select-none">
                        <span
                          aria-hidden="true"
                          className="w-[9px] h-[9px] rounded-full bg-warning shrink-0"
                        />
                        <span className="font-body text-[13px] font-bold text-on-surface tabular-nums">
                          {startTimeText}
                        </span>
                        {endTimeText && (
                          <span className="font-body text-[11px] text-on-surface-variant tabular-nums">
                            – {endTimeText}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Suggestion Card */}
                    <div className="w-full min-w-0">
                      <article className="relative rounded-xl bg-warning-container/45 border border-warning/50 border-l-4 border-l-warning p-md overflow-hidden">
                          <div
                            className={`flex flex-col gap-xs transition-all duration-surface-enter ${
                              isDeletingSug
                                ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                                : ''
                            }`}
                          >
                            <header className="flex items-center justify-between gap-sm">
                              <div className="flex items-center gap-xs min-w-0">
                                <span className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-lg bg-warning-container text-warning shrink-0">
                                  <span
                                    className="material-symbols-outlined text-[16px]"
                                    aria-hidden="true"
                                  >
                                    {sugCatMeta.icon}
                                  </span>
                                </span>
                                <StatusChip status="pending" />
                              </div>
                              {(isAdmin || sug.suggestedById === currentMember.id) && (
                                <button
                                  type="button"
                                  aria-label={`Delete suggestion ${sug.title}`}
                                  onClick={() => setConfirmDeleteKey(`sug-${sug.id}`)}
                                  className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/60 transition-colors shrink-0"
                                >
                                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                    delete
                                  </span>
                                </button>
                              )}
                            </header>

                            <h3 className="font-body text-title-md font-semibold text-on-surface leading-snug">
                              {sug.title}
                            </h3>
                            <p className="font-body text-body-sm text-on-surface-variant truncate">
                              {sug.description}
                            </p>

                            <div className="flex items-center justify-between gap-sm pt-xs">
                              <div className="flex items-center gap-xs">
                                <Avatar
                                  name={sug.suggestedByName}
                                  role="member"
                                  avatarUrl={sug.suggestedByAvatar}
                                  size="xs"
                                />
                                <span className="font-body text-[12px] text-on-surface-variant">
                                  Added by {sug.suggestedByName}
                                </span>
                              </div>
                              <div className="flex items-center gap-xs">
                                <button
                                  type="button"
                                  aria-label="Thumbs up"
                                  onClick={() => toggleVote(sug.id)}
                                  className={`inline-flex items-center gap-[3px] px-sm py-[4px] rounded-full font-label text-[11px] border transition-colors ${
                                    hasVoted
                                      ? 'bg-primary text-on-primary border-primary'
                                      : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[13px]">thumb_up</span>
                                  <span>{sug.votes.length}</span>
                                </button>
                                <button
                                  type="button"
                                  aria-label="Thumbs down"
                                  onClick={() => toggleDownvote(sug.id)}
                                  className={`inline-flex items-center gap-[3px] px-sm py-[4px] rounded-full font-label text-[11px] border transition-colors ${
                                    hasDownvoted
                                      ? 'bg-error text-on-error border-error'
                                      : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[13px]">thumb_down</span>
                                  <span>{downvotes.length}</span>
                                </button>
                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => approveSuggestion(sug.id)}
                                      className="inline-flex items-center px-sm py-[4px] rounded-full bg-primary text-on-primary font-label text-[11px]"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => declineSuggestion(sug.id)}
                                      className="inline-flex items-center px-sm py-[4px] rounded-full bg-error-container/70 text-error border border-error/30 font-label text-[11px] hover:bg-error hover:text-on-error transition-colors"
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <ConfirmDeleteOverlay
                            open={isDeletingSug}
                            subtitle={sug.title}
                            onConfirm={() => {
                              deleteSuggestion(sug.id);
                              setConfirmDeleteKey(null);
                            }}
                            onCancel={() => setConfirmDeleteKey(null)}
                          />
                        </article>
                    </div>

                    {/* Centered Gap Between Suggestion & Next Stop */}
                    {nextItem && (
                      <div className="relative py-sm flex items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                        />
                        <div className="relative z-10 inline-flex flex-col items-center gap-[4px]">
                          <button
                            type="button"
                            aria-label={`Add activity between ${sug.title} and ${nextTitle}`}
                            title="Add activity here"
                            onClick={() =>
                              openCreateModal(
                                getMidpointTimeLabel(item.timeLabel, nextItem.timeLabel)
                              )
                            }
                            className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                          >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                              add
                            </span>
                          </button>
                          {!overlapsNext &&
                            !(nextItem.kind === 'stop' && isTransitStop(nextItem.stop.category)) && (
                              <span className="px-sm py-[2px] rounded-full bg-surface-container-low border border-outline-variant/60 font-body text-[12px] text-on-surface-variant/90">
                                {gapLabel ?? 'Free time'}
                              </span>
                            )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const stop = item.stop;
              const theme = getStopTheme(stop.category);
              const isDeletingStop = confirmDeleteKey === `stop-${stop.id}`;
              const isDraggable = isAdmin && !stop.locked && !isDeletingStop;
              const isDragging = draggedStopId === stop.id;
              const isDropTarget = dragOverStopId === stop.id && draggedStopId !== stop.id;

              const flightMetaForStop =
                stop.category === 'flight'
                  ? getFlightParsedMeta(stop, currentMember.id)
                  : null;
              const displayStartTime = flightMetaForStop
                ? flightMetaForStop.departureTime
                : startTimeText;
              const displayEndTime = flightMetaForStop
                ? flightMetaForStop.arrivalTime
                : endTimeText;
              const startTarget = getStopTargetDate(
                activeTrip.startDate,
                stop.dayKey,
                displayStartTime
              );
              const endTarget = displayEndTime
                ? getStopTargetDate(activeTrip.startDate, stop.dayKey, displayEndTime)
                : startTarget
                  ? new Date(startTarget.getTime() + 45 * 60_000)
                  : null;
              const isHappeningNow = Boolean(
                startTarget &&
                  endTarget &&
                  nowMs >= startTarget.getTime() &&
                  nowMs <= endTarget.getTime()
              );

              // One-line subtitle (show cost once only, omit country destination fallback)
              const subtitleText = (() => {
                const rawLoc = stop.location?.trim() ?? '';
                const tripCountry = activeTrip.destination.trim().toLowerCase();
                const loc =
                  rawLoc && tripCountry && rawLoc.toLowerCase() === tripCountry
                    ? ''
                    : rawLoc;
                const meta = stop.metaTag?.trim() ?? '';
                if (loc && meta && !loc.toLowerCase().includes(meta.toLowerCase())) {
                  return `${loc} · ${meta}`;
                }
                return loc || meta || '';
              })();

              const handleDropOnStop = (targetStopId: string) => {
                if (!draggedStopId || draggedStopId === targetStopId) return;
                const dragged = dayStops.find((s) => s.id === draggedStopId);
                const targetStop = dayStops.find((s) => s.id === targetStopId);
                const currentIds = dayStops.map((s) => s.id);
                const fromIdx = currentIds.indexOf(draggedStopId);
                const toIdx = currentIds.indexOf(targetStopId);
                if (fromIdx === -1 || toIdx === -1) return;
                if (dragged && targetStop) {
                  const targetStart = getStopStartMinutes(targetStop.timeLabel);
                  const slotMins =
                    targetStart < 24 * 60
                      ? snapTo15Min(fromIdx < toIdx ? targetStart + 15 : Math.max(0, targetStart - 15))
                      : snapTo15Min(getStopStartMinutes(dragged.timeLabel));
                  updateItineraryStop(dragged.id, {
                    timeLabel: shiftStopTimeTo15MinSlot(dragged.timeLabel, slotMins),
                  });
                }
                const nextIds = [...currentIds];
                const [moved] = nextIds.splice(fromIdx, 1);
                nextIds.splice(toIdx, 0, moved);
                reorderItineraryStops(selectedDay, nextIds);
                setDraggedStopId(null);
                setDragOverStopId(null);
                setDragOverSlotKey(null);
              };

              const slotKey = `gap-${stop.id}`;
              const midSlotMins = nextItem
                ? getMidpoint15Min(item.timeLabel, nextItem.timeLabel)
                : 12 * 60;
              const isSlotActive = dragOverSlotKey === slotKey;
              const isMenuOpen = openMenuStopId === stop.id;

              return (
                <div
                  key={item.id}
                  className={`animate-timeline-item flex flex-col relative ${
                    overlapsPrev ? '-mt-[10px] z-10' : ''
                  }`}
                  style={{
                    animationDelay: `${idx * 55}ms`,
                    zIndex: isMenuOpen ? 50 : overlapsPrev ? 10 + idx : undefined,
                  }}
                >
                  {/* Centered Time Indicator & Connector (skipped for slim Transit journey strip) */}
                  {!isTransitStop(stop.category) && (
                    <div className="relative py-sm flex items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                      />
                      <div className="relative z-10 inline-flex items-center gap-xs px-md py-[3px] rounded-full bg-surface-container-lowest border border-outline-variant/80 shadow-xs select-none">
                        <span
                          aria-hidden="true"
                          className="w-[9px] h-[9px] rounded-full shrink-0"
                          style={{ backgroundColor: theme.accent }}
                        />
                        <span className="font-body text-[13px] font-bold text-on-surface tabular-nums">
                          {displayStartTime}
                        </span>
                        {displayEndTime && (
                          <span className="font-body text-[11px] text-on-surface-variant tabular-nums">
                            – {displayEndTime}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Stop Card */}
                  <div className="w-full min-w-0">
                    {isTransitStop(stop.category) ? (
                      (() => {
                        const modeMeta = getTransitModeMeta(
                          stop.transitMode ??
                            (stop.category === 'train' ||
                            stop.category === 'bus' ||
                            stop.category === 'ferry'
                              ? stop.category
                              : undefined)
                        );
                        const fromPlace =
                          stop.transitFrom?.trim() ||
                          stop.title.split('→')[0]?.trim() ||
                          'Origin';
                        const toPlace =
                          stop.transitTo?.trim() ||
                          stop.title.split('→')[1]?.trim() ||
                          'Destination';
                        const rawDuration = stop.transitDuration?.trim() || '30 mins';
                        const normalizedDuration = rawDuration.replace(/\bmin$/i, (m, _offset, str) =>
                          /^\s*1\s+min$/i.test(str) ? m : 'mins'
                        );
                        const durationText = /^est\./i.test(normalizedDuration)
                          ? normalizedDuration
                          : `Est. ${normalizedDuration}`;
                        const costText = stop.transitCost?.trim() || stop.metaTag?.trim() || '';
                        const driverName = stop.transitDriverName?.trim() || '';
                        const driverPhone = stop.transitDriverPhone?.trim() || '';
                        const alertText = stop.transitAlertText?.trim() || 'Leave in 15 min';
                        const isInTransit = Boolean(stop.transitInProgress) || isHappeningNow;
                        const isDone =
                          !isInTransit &&
                          Boolean(endTarget && nowMs > endTarget.getTime());
                        const riderIds =
                          stop.transitRiderIds && stop.transitRiderIds.length > 0
                            ? stop.transitRiderIds
                            : activeTrip.members.map((m) => m.id);
                        const riders = activeTrip.members.filter((m) => riderIds.includes(m.id));
                        const parsedCostAmount = costText.replace(/[^\d.]/g, '');
                        const mapsDirUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
                          fromPlace
                        )}&destination=${encodeURIComponent(toPlace)}&travelmode=${modeMeta.mapsMode}`;

                        return (
                          <div className="relative py-xs">
                            <span
                              aria-hidden="true"
                              className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                            />
                            <article
                              draggable={isDraggable}
                              onDragStart={(e) => {
                                if (!isDraggable) return;
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', stop.id);
                                setDraggedStopId(stop.id);
                              }}
                              onDragOver={(e) => {
                                if (!isDraggable || !draggedStopId || draggedStopId === stop.id) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverStopId !== stop.id) setDragOverStopId(stop.id);
                              }}
                              onDragLeave={() => {
                                if (dragOverStopId === stop.id) setDragOverStopId(null);
                              }}
                              onDrop={(e) => {
                                if (!isDraggable) return;
                                e.preventDefault();
                                handleDropOnStop(stop.id);
                              }}
                              onDragEnd={() => {
                                setDraggedStopId(null);
                                setDragOverStopId(null);
                              }}
                              className={`relative z-10 mx-xs rounded-xl bg-[#DCEAF5] border border-[#6FA3CC]/55 shadow-xs transition-all overflow-visible ${
                                isInTransit || highlightedStopId === stop.id
                                  ? 'ring-2 ring-[#6FA3CC] shadow-sm'
                                  : ''
                              } ${isDone ? 'opacity-75' : ''} ${
                                isDragging ? 'opacity-50 scale-[0.98]' : ''
                              } ${isDropTarget ? 'ring-2 ring-primary' : ''}`}
                            >
                              {/* Subtle perforated top & bottom transfer-ticket edges */}
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute -top-[3px] left-[10px] right-[10px] h-[5px] opacity-90"
                                style={{
                                  backgroundImage:
                                    'radial-gradient(circle, #FDFBF5 2px, transparent 2.5px)',
                                  backgroundSize: '10px 5px',
                                  backgroundRepeat: 'repeat-x',
                                }}
                              />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute -bottom-[3px] left-[10px] right-[10px] h-[5px] opacity-90"
                                style={{
                                  backgroundImage:
                                    'radial-gradient(circle, #FDFBF5 2px, transparent 2.5px)',
                                  backgroundSize: '10px 5px',
                                  backgroundRepeat: 'repeat-x',
                                }}
                              />

                              <div
                                className={`flex items-stretch rounded-xl overflow-hidden transition-all duration-surface-enter ${
                                  isDeletingStop
                                    ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                                    : ''
                                }`}
                              >
                                {/* Left Vertical Accent Tab */}
                                <div className="w-[74px] shrink-0 bg-[#6FA3CC] text-[#FDFBF5] px-xs py-sm flex flex-col items-center justify-between gap-[4px] border-r-2 border-dashed border-[#FDFBF5]/60">
                                  <span className="font-label text-[9px] font-bold tracking-[0.2em] uppercase text-[#FDFBF5]/95">
                                    TRANSIT
                                  </span>
                                  <div className="w-[36px] h-[36px] rounded-full bg-[#FDFBF5] text-[#142D22] flex items-center justify-center shadow-xs">
                                    <span
                                      className="material-symbols-outlined text-[20px]"
                                      aria-hidden="true"
                                    >
                                      {modeMeta.icon}
                                    </span>
                                  </div>
                                  <span className="font-label text-[11px] font-semibold text-[#FDFBF5] leading-none text-center">
                                    {modeMeta.label}
                                  </span>
                                </div>

                                {/* Right Main Ticket Area */}
                                <div className="flex-1 min-w-0 px-md py-sm flex flex-col gap-[7px] relative">
                                  {/* Top Utility Row: Alert / In transit + Add as expense + Validated Stamp + Admin ⋯ */}
                                  <div className="flex items-center justify-between gap-xs">
                                    <div className="flex items-center gap-[5px] min-w-0">
                                      {isAdmin && (
                                        <span
                                          title={stop.locked ? 'Locked stop' : 'Drag to reorder'}
                                          aria-hidden="true"
                                          className={`material-symbols-outlined text-[15px] shrink-0 -ml-xs ${
                                            stop.locked ? 'text-[#142D22]/25' : 'text-[#142D22]/50'
                                          }`}
                                        >
                                          drag_indicator
                                        </span>
                                      )}
                                      {isInTransit ? (
                                        <span className="inline-flex items-center gap-[5px] px-sm py-[2px] rounded-full bg-[#1B4332] text-[#FDFBF5] font-label text-[10px] font-semibold">
                                          <span className="relative flex h-[6px] w-[6px]">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#9FE3B6] opacity-85" />
                                            <span className="relative inline-flex rounded-full h-[6px] w-[6px] bg-[#9FE3B6]" />
                                          </span>
                                          <span>In transit</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-[3px] text-[#142D22]/80 font-label text-[11px] truncate">
                                          <span
                                            className="material-symbols-outlined text-[13px] text-[#3E76A3] shrink-0"
                                            aria-hidden="true"
                                          >
                                            notifications_active
                                          </span>
                                          <span className="truncate">{alertText}</span>
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-[4px] shrink-0">
                                      <button
                                        type="button"
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          navigate('/expenses/new', {
                                            state: {
                                              title: `${fromPlace} → ${toPlace} (${modeMeta.label})`,
                                              amount: parsedCostAmount || '',
                                              category: 'transport',
                                              splitMemberIds: riderIds,
                                              itineraryStopId: stop.id,
                                              itineraryStopTitle: `${fromPlace} → ${toPlace}`,
                                            },
                                          });
                                        }}
                                        className="px-xs py-[2px] rounded-md font-label text-[10px] font-semibold text-[#1B4332] hover:bg-white/75 transition-colors"
                                      >
                                        + Add as expense
                                      </button>

                                      {/* Google Maps Route Button (replaces OK stamp) */}
                                      <a
                                        href={mapsDirUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Open route in Google Maps"
                                        aria-label={`Open ${fromPlace} to ${toPlace} route in Google Maps`}
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => e.stopPropagation()}
                                        className={`inline-flex items-center justify-center w-[24px] h-[24px] rounded-full border transition-colors shrink-0 ${
                                          isDone
                                            ? 'border-[#1B4332] bg-[#1B4332]/15 text-[#1B4332] hover:bg-[#1B4332]/25'
                                            : 'border-[#6FA3CC] bg-white/85 hover:bg-white'
                                        }`}
                                      >
                                        <span className="text-[12px] leading-none" aria-hidden="true">
                                          📍
                                        </span>
                                      </a>

                                      {isAdmin && (
                                        <div className="relative shrink-0">
                                          <button
                                            type="button"
                                            aria-label={`Actions for ${stop.title}`}
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setOpenMenuStopId(isMenuOpen ? null : stop.id);
                                            }}
                                            className="inline-flex items-center justify-center w-[24px] h-[24px] rounded-full text-[#142D22]/70 hover:text-[#142D22] hover:bg-white/60 transition-colors"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              more_horiz
                                            </span>
                                          </button>
                                          {isMenuOpen && (
                                            <div
                                              onMouseDown={(e) => e.stopPropagation()}
                                              onClick={(e) => e.stopPropagation()}
                                              className="absolute right-0 top-[28px] z-50 min-w-[132px] rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-xs flex flex-col"
                                            >
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenMenuStopId(null);
                                                  openEditStopModal(stop);
                                                }}
                                                className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                              >
                                                <span className="material-symbols-outlined text-[16px]">
                                                  edit
                                                </span>
                                                <span>Edit</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenMenuStopId(null);
                                                  updateItineraryStop(stop.id, {
                                                    locked: !stop.locked,
                                                  });
                                                }}
                                                className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                              >
                                                <span className="material-symbols-outlined text-[16px]">
                                                  {stop.locked ? 'lock_open' : 'lock'}
                                                </span>
                                                <span>{stop.locked ? 'Unlock' : 'Lock'}</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenMenuStopId(null);
                                                  setConfirmDeleteKey(`stop-${stop.id}`);
                                                }}
                                                className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-error hover:bg-error-container/40"
                                              >
                                                <span className="material-symbols-outlined text-[16px]">
                                                  delete
                                                </span>
                                                <span>Delete</span>
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Top: Metro-Style Route Line */}
                                  <div className="flex flex-col gap-[3px]">
                                    <div className="relative flex items-center px-[4px] h-[20px]">
                                      {/* Left Station Dot (hollow circle) */}
                                      <span className="relative z-10 w-[10px] h-[10px] rounded-full bg-[#FDFBF5] border-[2.5px] border-[#142D22] shrink-0" />
                                      {/* Thick Rounded Line + Progress Fill + Dotted Trail + Vehicle */}
                                      <div className="relative flex-1 h-[4px] mx-[2px] rounded-full bg-[#6FA3CC]/35">
                                        {/* Progress fill when In transit or Done */}
                                        {(isInTransit || isDone) && (
                                          <div
                                            className={`h-full rounded-full bg-[#1B4332] transition-all ${
                                              isDone ? 'w-full' : 'w-1/2'
                                            }`}
                                          />
                                        )}
                                        {/* Soft dotted trail behind the vehicle */}
                                        <div
                                          aria-hidden="true"
                                          className={`absolute top-1/2 -translate-y-1/2 left-0 border-t-2 border-dotted border-[#FDFBF5]/90 ${
                                            isDone
                                              ? 'w-[82%]'
                                              : isInTransit
                                                ? 'w-[50%]'
                                                : 'w-[24%]'
                                          }`}
                                        />
                                        {/* Small Vehicle Icon on the Line */}
                                        <span
                                          aria-hidden="true"
                                          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 inline-flex items-center justify-center w-[20px] h-[20px] rounded-full bg-[#FDFBF5] border border-[#6FA3CC] text-[#142D22] shadow-xs transition-all ${
                                            isDone
                                              ? 'left-[82%]'
                                              : isInTransit
                                                ? 'left-[50%] ring-2 ring-[#1B4332]/25'
                                                : 'left-[26%]'
                                          }`}
                                        >
                                          <span className="material-symbols-outlined text-[12px]">
                                            {modeMeta.icon}
                                          </span>
                                          {isInTransit && (
                                            <span className="absolute -top-[2px] -right-[2px] w-[6px] h-[6px] rounded-full bg-[#1B4332] animate-ping" />
                                          )}
                                        </span>
                                      </div>
                                      {/* Right Station Dot (hollow circle) */}
                                      <span className="relative z-10 w-[10px] h-[10px] rounded-full bg-[#FDFBF5] border-[2.5px] border-[#142D22] shrink-0" />
                                    </div>
                                    <div className="flex items-baseline justify-between gap-sm">
                                      <span className="font-title text-[13px] font-bold text-[#142D22] truncate max-w-[48%]">
                                        {fromPlace}
                                      </span>
                                      <span className="font-title text-[13px] font-bold text-[#142D22] truncate max-w-[48%] text-right">
                                        {toPlace}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Middle: Three Small Chips with Icons */}
                                  <div className="flex flex-wrap items-center gap-[5px]">
                                    <span className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-white/80 border border-[#6FA3CC]/45 font-label text-[10px] font-medium text-[#142D22]">
                                      <span
                                        className="material-symbols-outlined text-[12px] text-[#3E76A3]"
                                        aria-hidden="true"
                                      >
                                        schedule
                                      </span>
                                      <span>{durationText}</span>
                                    </span>
                                    {costText && (
                                      <span className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-white/80 border border-[#6FA3CC]/45 font-label text-[10px] font-medium text-[#142D22] tabular-nums">
                                        <span
                                          className="material-symbols-outlined text-[12px] text-[#3E76A3]"
                                          aria-hidden="true"
                                        >
                                          payments
                                        </span>
                                        <span>{costText}</span>
                                      </span>
                                    )}
                                  </div>

                                  {/* Bottom: Riding Avatars + Call Button */}
                                  <div className="flex items-center justify-between gap-xs flex-wrap pt-[1px]">
                                    <div className="flex items-center gap-[6px]">
                                      <span className="font-label text-[11px] font-medium text-[#142D22]/75">
                                        Riding
                                      </span>
                                      <div className="flex -space-x-[5px]">
                                        {riders.slice(0, 6).map((m) => (
                                          <span
                                            key={`transit-rider-${stop.id}-${m.id}`}
                                            className="inline-flex rounded-full ring-2 ring-[#DCEAF5]"
                                          >
                                            <Avatar
                                              name={m.name}
                                              role={m.role}
                                              avatarUrl={m.avatarUrl}
                                              emoji={m.emoji}
                                              size="xs"
                                              showRoleBadge={false}
                                            />
                                          </span>
                                        ))}
                                        {riders.length > 6 && (
                                          <span className="inline-flex items-center justify-center w-[22px] h-[22px] rounded-full bg-white/85 border border-[#6FA3CC]/50 font-label text-[10px] text-[#142D22] ring-2 ring-[#DCEAF5]">
                                            +{riders.length - 6}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {driverPhone && (
                                      <a
                                        href={`tel:${driverPhone}`}
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-[#FDFBF5] border border-[#6FA3CC]/60 font-label text-[10px] font-semibold text-[#1B4332] hover:bg-white transition-colors shrink-0"
                                      >
                                        <span
                                          className="material-symbols-outlined text-[12px]"
                                          aria-hidden="true"
                                        >
                                          call
                                        </span>
                                        <span>
                                          {driverName ? `Call ${driverName}` : 'Call'}
                                        </span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <ConfirmDeleteOverlay
                                open={isDeletingStop}
                                subtitle={`${fromPlace} → ${toPlace}`}
                                onConfirm={() => {
                                  deleteItineraryStop(stop.id);
                                  setConfirmDeleteKey(null);
                                }}
                                onCancel={() => setConfirmDeleteKey(null)}
                              />
                            </article>
                          </div>
                        );
                      })()
                    ) : stop.category === 'flight' ? (
                      (() => {
                        const meta = flightMetaForStop ?? getFlightParsedMeta(stop, currentMember.id);
                        const {
                          fromCode,
                          fromCity,
                          toCode,
                          toCity,
                          airlineHeader,
                          durationLabel,
                        } = meta;
                        const boardsLabel = formatBoardsInLabel(startTarget, nowMs);
                        const mutedIds = stop.mutedReminders?.[currentMember.id] ?? [];
                        const nextAlertLabel = getNextFlightAlertLabel(
                          activeTrip.startDate,
                          stop,
                          nowMs,
                          mutedIds,
                          currentMember.id
                        );
                        const hasMemberQr = Boolean(stop.memberQrCodes?.[currentMember.id]);

                        return (
                          <article
                            draggable={isDraggable}
                            onClick={() => {
                              if (!isDeletingStop) {
                                navigate(`/itinerary/flight/${stop.id}`);
                              }
                            }}
                            onDragStart={(e) => {
                              if (!isDraggable) return;
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', stop.id);
                              setDraggedStopId(stop.id);
                            }}
                            onDragOver={(e) => {
                              if (!isDraggable || !draggedStopId || draggedStopId === stop.id) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverStopId !== stop.id) setDragOverStopId(stop.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverStopId === stop.id) setDragOverStopId(null);
                            }}
                            onDrop={(e) => {
                              if (!isDraggable) return;
                              e.preventDefault();
                              handleDropOnStop(stop.id);
                            }}
                            onDragEnd={() => {
                              setDraggedStopId(null);
                              setDragOverStopId(null);
                            }}
                            className={`relative rounded-xl bg-[#FDFBF5] overflow-hidden transition-all cursor-pointer hover:shadow-md ${
                              isHappeningNow
                                ? 'border-2 border-primary shadow-md'
                                : 'border border-[#142D22]/15 shadow-xs'
                            } ${overlapsPrev ? 'shadow-md' : ''} ${
                              isDragging ? 'opacity-50 scale-[0.98]' : ''
                            } ${isDropTarget ? 'ring-2 ring-primary' : ''}`}
                          >
                            <div
                              className={`flex flex-col transition-all duration-surface-enter ${
                                isDeletingStop
                                  ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                                  : ''
                              }`}
                            >
                              {/* Thin Dark Green Header Band */}
                              <header className="bg-[#1B4332] text-[#FDFBF5] px-md py-sm flex items-center justify-between gap-sm">
                                <div className="flex items-center gap-xs min-w-0">
                                  {isAdmin && (
                                    <span
                                      title={stop.locked ? 'Locked stop' : 'Drag to reorder'}
                                      aria-hidden="true"
                                      className={`material-symbols-outlined text-[18px] shrink-0 -ml-xs ${
                                        stop.locked ? 'text-[#FDFBF5]/35' : 'text-[#FDFBF5]/75'
                                      }`}
                                    >
                                      drag_indicator
                                    </span>
                                  )}
                                  <span
                                    className="material-symbols-outlined text-[17px] shrink-0"
                                    style={{ color: '#6FA3CC' }}
                                    aria-hidden="true"
                                  >
                                    flight
                                  </span>
                                  <span className="font-label text-[13px] font-medium truncate">
                                    {airlineHeader}
                                  </span>
                                </div>

                                <div className="flex items-center gap-xs shrink-0">
                                  {isHappeningNow && (
                                    <span className="px-sm py-[2px] rounded-full bg-[#6FA3CC] text-[#142D22] font-label text-[11px] font-semibold">
                                      Happening Now
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-[#FDFBF5]/15 text-[#FDFBF5] border border-[#FDFBF5]/20 font-label text-[11px]">
                                    {stop.locked && (
                                      <span
                                        className="material-symbols-outlined text-[12px] icon-filled"
                                        aria-hidden="true"
                                      >
                                        lock
                                      </span>
                                    )}
                                    <span>{stop.locked ? 'Locked' : 'Confirmed'}</span>
                                  </span>

                                  {isAdmin && (
                                    <div
                                      className="relative shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        aria-label={`Actions for ${stop.title}`}
                                        onClick={() =>
                                          setOpenMenuStopId(isMenuOpen ? null : stop.id)
                                        }
                                        className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full text-[#FDFBF5]/85 hover:text-[#FDFBF5] hover:bg-white/10 transition-colors"
                                      >
                                        <span className="material-symbols-outlined text-[18px]">
                                          more_horiz
                                        </span>
                                      </button>
                                      {isMenuOpen && (
                                        <div className="absolute right-0 top-[32px] z-30 min-w-[132px] rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-xs flex flex-col text-on-surface">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              openEditStopModal(stop);
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              edit
                                            </span>
                                            <span>Edit</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              updateItineraryStop(stop.id, { locked: !stop.locked });
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              {stop.locked ? 'lock_open' : 'lock'}
                                            </span>
                                            <span>{stop.locked ? 'Unlock' : 'Lock'}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              setConfirmDeleteKey(`stop-${stop.id}`);
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-error hover:bg-error-container/40"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              delete
                                            </span>
                                            <span>Delete</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </header>

                              {/* Route Row */}
                              <div className="px-md pt-md pb-sm flex flex-col gap-md text-[#142D22]">
                                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-md">
                                  <div className="flex flex-col items-start">
                                    <span className="font-headline text-[24px] font-bold leading-none tracking-tight text-[#142D22]">
                                      {fromCode}
                                    </span>
                                    <span className="font-body text-[12px] text-[#142D22]/70 mt-[3px]">
                                      {fromCity}
                                    </span>
                                    <span className="font-body text-[13px] font-semibold text-[#142D22] tabular-nums mt-[2px]">
                                      {meta.departureTime}
                                    </span>
                                  </div>

                                  <div className="flex flex-col items-center gap-[4px] px-xs">
                                    <span className="font-body text-[11px] font-medium text-[#142D22]/70 tabular-nums">
                                      {durationLabel}
                                    </span>
                                    <div className="relative w-full flex items-center justify-center">
                                      <span
                                        aria-hidden="true"
                                        className="w-full border-t-2 border-dotted"
                                        style={{ borderColor: '#6FA3CC' }}
                                      />
                                      <span
                                        className="material-symbols-outlined text-[18px] bg-[#FDFBF5] px-xs rotate-90"
                                        style={{ color: '#6FA3CC' }}
                                        aria-hidden="true"
                                      >
                                        flight
                                      </span>
                                    </div>
                                    <span
                                      className="font-label text-[11px] font-medium"
                                      style={{ color: '#6FA3CC' }}
                                    >
                                      {stop.stopType ?? 'Direct'}
                                    </span>
                                  </div>

                                  <div className="flex flex-col items-end">
                                    <span className="font-headline text-[24px] font-bold leading-none tracking-tight text-[#142D22]">
                                      {toCode}
                                    </span>
                                    <span className="font-body text-[12px] text-[#142D22]/70 mt-[3px]">
                                      {toCity}
                                    </span>
                                    <span className="font-body text-[13px] font-semibold text-[#142D22] tabular-nums mt-[2px]">
                                      {meta.arrivalTime ?? '—'}
                                    </span>
                                  </div>
                                </div>

                                {/* Details Row */}
                                {meta.terminal || meta.gate || meta.seat || meta.baggage ? (
                                  <div className="grid grid-cols-4 gap-xs pt-sm border-t border-[#142D22]/10">
                                    <div className="flex flex-col">
                                      <span className="font-label text-[10px] uppercase tracking-wider text-[#142D22]/55">
                                        Terminal
                                      </span>
                                      <span className="font-body text-[13px] font-semibold text-[#142D22]">
                                        {meta.terminal || '—'}
                                      </span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="font-label text-[10px] uppercase tracking-wider text-[#142D22]/55">
                                        Gate
                                      </span>
                                      <span className="font-body text-[13px] font-semibold text-[#142D22]">
                                        {meta.gate || '—'}
                                      </span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="font-label text-[10px] uppercase tracking-wider text-[#142D22]/55">
                                        Seat
                                      </span>
                                      <span className="font-body text-[13px] font-semibold text-[#142D22]">
                                        {meta.seat || '—'}
                                      </span>
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="font-label text-[10px] uppercase tracking-wider text-[#142D22]/55">
                                        Baggage
                                      </span>
                                      <span className="font-body text-[13px] font-semibold text-[#142D22]">
                                        {meta.baggage || '—'}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="pt-sm border-t border-[#142D22]/10 flex items-center gap-xs text-[12px] text-[#142D22]/65">
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                      info
                                    </span>
                                    <span>No terminal, gate, seat, or baggage details yet</span>
                                  </div>
                                )}
                              </div>

                              {/* Dashed Perforation Line with Side Notches */}
                              <div className="relative flex items-center py-[2px]">
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-[10px] w-[20px] h-[20px] rounded-full bg-surface border border-[#142D22]/15"
                                />
                                <span
                                  aria-hidden="true"
                                  className="w-full border-t-2 border-dashed border-[#142D22]/20"
                                />
                                <span
                                  aria-hidden="true"
                                  className="absolute -right-[10px] w-[20px] h-[20px] rounded-full bg-surface border border-[#142D22]/15"
                                />
                              </div>

                              {/* Stub */}
                              <div className="bg-[#F6F0DF]/70 px-md py-sm flex items-center justify-between gap-md text-[#142D22]">
                                <div className="flex flex-col gap-[3px]">
                                  <span className="font-label text-[10px] uppercase tracking-wider text-[#142D22]/60">
                                    Booking ref
                                  </span>
                                  <span className="font-body text-[14px] font-bold tracking-wider text-[#142D22]">
                                    {getMemberBookingRef(stop, currentMember.id)}
                                    {isAdmin && (stop.flightBookings?.length ?? 0) > 1
                                      ? ` (+${(stop.flightBookings?.length ?? 1) - 1})`
                                      : ''}
                                  </span>
                                  <span className="inline-flex items-center gap-[4px] font-label text-[11px] font-medium text-[#1B4332] mt-[2px]">
                                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                      schedule
                                    </span>
                                    <span>{boardsLabel}</span>
                                  </span>
                                </div>

                                {/* Profile-Specific QR Code (or Placeholder) */}
                                <div
                                  aria-label={`${currentMember.name}'s boarding pass QR code`}
                                  className="w-[48px] h-[48px] rounded-md bg-white border border-[#142D22]/15 p-[4px] flex items-center justify-center shrink-0 overflow-hidden"
                                >
                                  {stop.memberQrCodes?.[currentMember.id] ? (
                                    <img
                                      src={stop.memberQrCodes[currentMember.id]}
                                      alt={`${currentMember.name}'s boarding pass QR`}
                                      className="w-full h-full object-contain"
                                    />
                                  ) : (
                                    <svg
                                      viewBox="0 0 24 24"
                                      className="w-full h-full text-[#142D22]/55"
                                      fill="currentColor"
                                      aria-hidden="true"
                                    >
                                      <path d="M3 3h7v7H3V3zm2 2v3h3V5H5zm9-2h7v7h-7V3zm2 2v3h3V5h-3zM3 14h7v7H3v-7zm2 2v3h3v-3H5zm9 0h2v2h-2v-2zm3 0h2v2h-2v-2zm-3 3h2v2h-2v-2zm3 2h4v2h-4v-2zm2-5h2v4h-2v-4zm-5-5h2v2h-2v-2zm3 0h2v2h-2v-2zm-6 3h2v2h-2v-2z" />
                                    </svg>
                                  )}
                                </div>
                              </div>

                              {/* Next Alert Bell & QR Status Row */}
                              <div className="px-md py-xs bg-[#FDFBF5] border-t border-[#142D22]/10 flex items-center justify-between gap-sm">
                                <span className="inline-flex items-center gap-[5px] font-label text-[11px] text-[#142D22]/80 min-w-0 truncate">
                                  <span
                                    className="material-symbols-outlined text-[14px] shrink-0"
                                    style={{ color: '#6FA3CC' }}
                                    aria-hidden="true"
                                  >
                                    notifications_active
                                  </span>
                                  <span className="truncate">{nextAlertLabel}</span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-[4px] px-sm py-[2px] rounded-full font-label text-[11px] shrink-0 ${
                                    hasMemberQr
                                      ? 'bg-[#E3F1E1] text-[#1B4332]'
                                      : 'bg-[#DCEAF5] text-[#142D22]'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    {hasMemberQr ? 'qr_code_2' : 'add_a_photo'}
                                  </span>
                                  <span>{hasMemberQr ? 'QR added' : 'Add QR'}</span>
                                </span>
                              </div>

                              {/* Travelling with / Admin Grouped Bookings Row */}
                              {isAdmin ? (
                                <div className="px-md py-sm bg-[#FDFBF5] border-t border-[#142D22]/10 flex flex-col gap-xs">
                                  {getAdminGroupedBookingsForFlight(
                                    activeTrip.itinerary,
                                    stop,
                                    activeTrip.members.map((tm) => tm.id)
                                  ).map((group, gIdx) => (
                                    <div
                                      key={`card-grp-${stop.id}-${gIdx}`}
                                      className="flex items-center justify-between gap-sm"
                                    >
                                      <span className="font-mono text-[11px] font-semibold text-[#1B4332] bg-[#DCEAF5] px-sm py-[1px] rounded">
                                        {group.bookingRef}
                                      </span>
                                      <div className="flex items-center -space-x-1.5">
                                        {activeTrip.members
                                          .filter((m) => group.memberIds.includes(m.id))
                                          .slice(0, 6)
                                          .map((m) => (
                                            <Avatar
                                              key={`fly-${stop.id}-${gIdx}-${m.id}`}
                                              name={m.name}
                                              role={m.role}
                                              avatarUrl={m.avatarUrl}
                                              emoji={m.emoji}
                                              size="xs"
                                              showRoleBadge={false}
                                              className="ring-2 ring-[#FDFBF5]"
                                            />
                                          ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="px-md py-sm bg-[#FDFBF5] border-t border-[#142D22]/10 flex items-center justify-start gap-sm">
                                  <span className="font-body text-[12px] text-[#142D22]/75 shrink-0">
                                    Travelling with
                                  </span>
                                  <div className="flex items-center -space-x-1.5">
                                    {activeTrip.members
                                      .filter((m) =>
                                        getSameBookingTravelerIds(
                                          stop,
                                          currentMember.id,
                                          activeTrip.members.map((tm) => tm.id)
                                        ).includes(m.id)
                                      )
                                      .slice(0, 6)
                                      .map((m) => (
                                        <Avatar
                                          key={`fly-${stop.id}-${m.id}`}
                                          name={m.name}
                                          role={m.role}
                                          avatarUrl={m.avatarUrl}
                                          emoji={m.emoji}
                                          size="xs"
                                          showRoleBadge={false}
                                          className="ring-2 ring-[#FDFBF5]"
                                        />
                                      ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div onClick={(e) => e.stopPropagation()}>
                              <ConfirmDeleteOverlay
                                open={isDeletingStop}
                                subtitle={stop.title}
                                onConfirm={() => {
                                  deleteItineraryStop(stop.id);
                                  setConfirmDeleteKey(null);
                                }}
                                onCancel={() => setConfirmDeleteKey(null)}
                              />
                            </div>
                          </article>
                        );
                      })()
                    ) : stop.category === 'stay' ? (
                      (() => {
                        const stay = linkedStays.find(
                          (s) =>
                            s.checkInStop?.id === stop.id ||
                            s.checkOutStop?.id === stop.id
                        );
                        const action = inferStayAction(stop);
                        const hotelName = stay?.hotelName ?? (stop.hotelName || stop.title);
                        const starCount = stay?.starRating ?? stop.starRating ?? 4;
                        const confCode = stay?.confirmationNumber ?? stop.confirmationNumber ?? 'Pending';
                        const addressText = stay?.hotelAddress ?? stop.hotelAddress ?? stop.location;
                        const roomAssignments = stay?.roomAssignments ?? stop.roomAssignments ?? [];
                        const checkInDateLabel = stay?.checkInDateLabel ?? 'Day 1';
                        const checkOutDateLabel = stay?.checkOutDateLabel ?? 'Day 4';
                        const totalNights = stay?.totalNights ?? 3;
                        const targetStop =
                          action === 'check_in' ? stay?.checkOutStop : stay?.checkInStop;
                        const alertLabel = stay
                          ? getNextHotelAlertLabel(activeTrip.startDate, stay, action, nowMs)
                          : action === 'check_in'
                            ? 'Check-in opens in 3h'
                            : 'Check-out in 1h';
                        const checkoutItems = ['Pack up', 'Return key card', 'Settle extras'];
                        const checkedItems = stop.checkoutChecklist ?? [];
                        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${hotelName} ${addressText}`
                        )}`;

                        return (
                          <article
                            id={`stop-card-${stop.id}`}
                            draggable={isDraggable}
                            onClick={() => {
                              if (!isDeletingStop && stay) {
                                navigate(`/itinerary/stay/${stay.stayId}`);
                              }
                            }}
                            onDragStart={(e) => {
                              if (!isDraggable) return;
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', stop.id);
                              setDraggedStopId(stop.id);
                            }}
                            onDragOver={(e) => {
                              if (!isDraggable || !draggedStopId || draggedStopId === stop.id) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverStopId !== stop.id) setDragOverStopId(stop.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverStopId === stop.id) setDragOverStopId(null);
                            }}
                            onDrop={(e) => {
                              if (!isDraggable) return;
                              e.preventDefault();
                              handleDropOnStop(stop.id);
                            }}
                            onDragEnd={() => {
                              setDraggedStopId(null);
                              setDragOverStopId(null);
                            }}
                            className={`relative rounded-xl bg-[#F1E3EE] overflow-hidden transition-all cursor-pointer hover:shadow-md ${
                              isHappeningNow || highlightedStopId === stop.id
                                ? 'border-2 border-primary shadow-md'
                                : 'border border-[#C48BB5]/45 shadow-xs'
                            } ${overlapsPrev ? 'shadow-md' : ''} ${
                              isDragging ? 'opacity-50 scale-[0.98]' : ''
                            } ${isDropTarget ? 'ring-2 ring-primary' : ''}`}
                          >
                            <div
                              className={`flex flex-col transition-all duration-surface-enter ${
                                isDeletingStop
                                  ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                                  : ''
                              }`}
                            >
                              {/* Darker Lavender Magnetic-Strip Band */}
                              <header className="bg-[#C48BB5] text-[#142D22] px-md py-sm flex items-center justify-between gap-sm">
                                <div className="flex items-center gap-xs min-w-0">
                                  {isAdmin && (
                                    <span
                                      title={stop.locked ? 'Locked stop' : 'Drag to reorder'}
                                      aria-hidden="true"
                                      className={`material-symbols-outlined text-[18px] shrink-0 -ml-xs ${
                                        stop.locked ? 'text-[#142D22]/35' : 'text-[#142D22]/75'
                                      }`}
                                    >
                                      drag_indicator
                                    </span>
                                  )}
                                  <span
                                    className="material-symbols-outlined text-[17px] shrink-0 text-[#142D22]"
                                    aria-hidden="true"
                                  >
                                    hotel
                                  </span>
                                  <span className="font-label text-[13px] font-semibold truncate">
                                    {hotelName}
                                  </span>
                                  <span
                                    aria-label={`${starCount} star hotel`}
                                    className="text-[11px] tracking-tight text-[#142D22]/85 shrink-0"
                                  >
                                    {'★'.repeat(Math.min(5, Math.max(1, starCount)))}
                                  </span>
                                </div>

                                <div className="flex items-center gap-xs shrink-0">
                                  {/* Contactless Room Key Icon */}
                                  <span
                                    title="Hotel key card"
                                    className="material-symbols-outlined text-[16px] text-[#142D22]/80"
                                    aria-hidden="true"
                                  >
                                    contactless
                                  </span>

                                  <span className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-white/75 text-[#142D22] border border-[#142D22]/15 font-label text-[11px]">
                                    {stop.locked && (
                                      <span
                                        className="material-symbols-outlined text-[12px] icon-filled"
                                        aria-hidden="true"
                                      >
                                        lock
                                      </span>
                                    )}
                                    <span>{stop.locked ? 'Locked' : 'Confirmed'}</span>
                                  </span>

                                  {isAdmin && (
                                    <div
                                      className="relative shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        aria-label={`Actions for ${stop.title}`}
                                        onClick={() =>
                                          setOpenMenuStopId(isMenuOpen ? null : stop.id)
                                        }
                                        className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full text-[#142D22]/80 hover:text-[#142D22] hover:bg-black/10 transition-colors"
                                      >
                                        <span className="material-symbols-outlined text-[18px]">
                                          more_horiz
                                        </span>
                                      </button>
                                      {isMenuOpen && (
                                        <div className="absolute right-0 top-[32px] z-30 min-w-[132px] rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-xs flex flex-col text-on-surface">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              openEditStopModal(stop);
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              edit
                                            </span>
                                            <span>Edit</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              updateItineraryStop(stop.id, { locked: !stop.locked });
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              {stop.locked ? 'lock_open' : 'lock'}
                                            </span>
                                            <span>{stop.locked ? 'Unlock' : 'Lock'}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuStopId(null);
                                              setConfirmDeleteKey(`stop-${stop.id}`);
                                            }}
                                            className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-error hover:bg-error-container/40"
                                          >
                                            <span className="material-symbols-outlined text-[16px]">
                                              delete
                                            </span>
                                            <span>Delete</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </header>

                              {/* Key Card Body */}
                              <div className="p-md flex flex-col gap-md text-[#142D22]">
                                {action === 'check_in' ? (
                                  <>
                                    {/* Large Check-in Label + Moon Nights Pill + Dotted Arc */}
                                    <div className="flex flex-col gap-xs">
                                      <div className="flex items-baseline justify-between gap-sm flex-wrap">
                                        <span className="font-headline text-[22px] font-bold text-[#142D22] leading-tight">
                                          Check-in
                                        </span>
                                        <span className="font-body text-[13px] font-medium text-[#142D22]/80 tabular-nums">
                                          {checkInDateLabel} · from {stop.timeLabel}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-sm pt-[2px]">
                                        <span className="inline-flex items-center gap-[5px] px-md py-[4px] rounded-full bg-white/80 border border-[#C48BB5]/50 font-label text-[12px] font-semibold text-[#142D22] shrink-0">
                                          <span
                                            className="material-symbols-outlined text-[15px]"
                                            style={{ color: '#C48BB5' }}
                                            aria-hidden="true"
                                          >
                                            bedtime
                                          </span>
                                          <span>
                                            {totalNights} {totalNights === 1 ? 'night' : 'nights'}
                                          </span>
                                        </span>
                                        <span
                                          aria-hidden="true"
                                          className="flex-1 h-[10px] border-t-2 border-dotted border-[#C48BB5] rounded-t-full mt-[4px]"
                                        />
                                        {targetStop && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              jumpToStop(targetStop.dayKey, targetStop.id);
                                            }}
                                            className="inline-flex items-center px-sm py-[4px] rounded-full bg-white/85 hover:bg-white border border-[#C48BB5]/60 font-label text-[11px] font-medium text-[#142D22] shrink-0 transition-colors"
                                          >
                                            Check-out {checkOutDateLabel} →
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Staying here + Door-Number Plates */}
                                    <div className="flex flex-col gap-xs pt-sm border-t border-[#142D22]/10">
                                      <span className="font-label text-[11px] uppercase tracking-wider text-[#142D22]/65">
                                        Staying here
                                      </span>
                                      {roomAssignments.length > 0 ? (
                                        <div className="flex flex-wrap gap-sm">
                                          {roomAssignments.map((room) => (
                                            <div
                                              key={room.roomName}
                                              className="rounded-lg bg-white/75 border border-[#C48BB5]/45 px-sm py-xs flex flex-col gap-[4px]"
                                            >
                                              <span className="inline-flex items-center gap-[4px] font-label text-[11px] font-semibold text-[#142D22]">
                                                <span
                                                  className="material-symbols-outlined text-[13px]"
                                                  style={{ color: '#C48BB5' }}
                                                  aria-hidden="true"
                                                >
                                                  door_front
                                                </span>
                                                <span>{room.roomName}</span>
                                              </span>
                                              <div className="flex items-center -space-x-1.5">
                                                {activeTrip.members
                                                  .filter((m) => room.memberIds.includes(m.id))
                                                  .map((m) => (
                                                    <Avatar
                                                      key={`${room.roomName}-${m.id}`}
                                                      name={m.name}
                                                      role={m.role}
                                                      avatarUrl={m.avatarUrl}
                                                      emoji={m.emoji}
                                                      size="xs"
                                                      showRoleBadge={false}
                                                      className="ring-2 ring-white"
                                                    />
                                                  ))}
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div className="flex items-center -space-x-1.5">
                                          {activeTrip.members.slice(0, 6).map((m) => (
                                            <Avatar
                                              key={`stay-${stop.id}-${m.id}`}
                                              name={m.name}
                                              role={m.role}
                                              avatarUrl={m.avatarUrl}
                                              emoji={m.emoji}
                                              size="xs"
                                              showRoleBadge={false}
                                              className="ring-2 ring-[#F1E3EE]"
                                            />
                                          ))}
                                        </div>
                                      )}
                                    </div>

                                    {/* Confirmation Chip + Copy & Address + Map Thumbnail */}
                                    <div className="flex flex-col gap-xs pt-sm border-t border-[#142D22]/10">
                                      <div className="flex items-center justify-between gap-sm flex-wrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            navigator.clipboard?.writeText(confCode);
                                            showToast('Confirmation number copied');
                                          }}
                                          className="inline-flex items-center gap-xs px-sm py-[4px] rounded-md bg-white/85 hover:bg-white border border-[#142D22]/15 font-mono text-[12px] font-semibold text-[#142D22]"
                                        >
                                          <span>{confCode}</span>
                                          <span className="material-symbols-outlined text-[14px] text-[#142D22]/65">
                                            content_copy
                                          </span>
                                        </button>

                                        <a
                                          href={mapsUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="inline-flex items-center gap-[4px] px-sm py-[4px] rounded-md bg-white/85 hover:bg-white border border-[#142D22]/15 font-label text-[11px] text-[#142D22]"
                                        >
                                          <span
                                            className="material-symbols-outlined text-[15px]"
                                            style={{ color: '#C48BB5' }}
                                            aria-hidden="true"
                                          >
                                            map
                                          </span>
                                          <span>Directions</span>
                                        </a>
                                      </div>

                                      <div className="flex items-center gap-[5px] text-[12px] text-[#142D22]/80">
                                        <span
                                          className="material-symbols-outlined text-[15px] shrink-0"
                                          style={{ color: '#C48BB5' }}
                                          aria-hidden="true"
                                        >
                                          location_on
                                        </span>
                                        <span className="truncate">{addressText}</span>
                                      </div>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    {/* CHECK-OUT CARD BODY */}
                                    <div className="flex flex-col gap-xs">
                                      <div className="flex items-baseline justify-between gap-sm flex-wrap">
                                        <span className="font-headline text-[22px] font-bold text-[#142D22] leading-tight">
                                          Check-out
                                        </span>
                                        <span className="font-body text-[13px] font-medium text-[#142D22]/80 tabular-nums">
                                          {checkOutDateLabel} · until {stop.timeLabel}
                                        </span>
                                      </div>

                                      {targetStop && (
                                        <div className="pt-[2px]">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              jumpToStop(targetStop.dayKey, targetStop.id);
                                            }}
                                            className="inline-flex items-center px-sm py-[4px] rounded-full bg-white/85 hover:bg-white border border-[#C48BB5]/60 font-label text-[11px] font-medium text-[#142D22] transition-colors"
                                          >
                                            ← Checked in {checkInDateLabel}
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {/* Check-out Checklist Chips */}
                                    <div
                                      className="flex flex-wrap gap-[6px] pt-sm border-t border-[#142D22]/10"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {checkoutItems.map((itemLabel) => {
                                        const isDone = checkedItems.includes(itemLabel);
                                        return (
                                          <button
                                            key={itemLabel}
                                            type="button"
                                            onClick={() => {
                                              const nextList = isDone
                                                ? checkedItems.filter((c) => c !== itemLabel)
                                                : [...checkedItems, itemLabel];
                                              updateItineraryStop(stop.id, {
                                                checkoutChecklist: nextList,
                                              });
                                            }}
                                            className={`inline-flex items-center gap-[4px] px-sm py-[4px] rounded-full border font-label text-[11px] transition-colors ${
                                              isDone
                                                ? 'bg-[#1B4332] text-[#FDFBF5] border-[#1B4332]'
                                                : 'bg-white/80 text-[#142D22] border-[#C48BB5]/50 hover:bg-white'
                                            }`}
                                          >
                                            <span className="material-symbols-outlined text-[13px]">
                                              {isDone ? 'check_circle' : 'radio_button_unchecked'}
                                            </span>
                                            <span>{itemLabel}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </>
                                )}

                                {/* Bell Alert Footer */}
                                <div className="pt-xs border-t border-[#142D22]/10 flex items-center gap-[5px] font-label text-[11px] text-[#142D22]/80">
                                  <span
                                    className="material-symbols-outlined text-[14px] shrink-0"
                                    style={{ color: '#C48BB5' }}
                                    aria-hidden="true"
                                  >
                                    notifications_active
                                  </span>
                                  <span>{alertLabel}</span>
                                </div>
                              </div>
                            </div>

                            <div onClick={(e) => e.stopPropagation()}>
                              <ConfirmDeleteOverlay
                                open={isDeletingStop}
                                subtitle={stop.title}
                                onConfirm={() => {
                                  deleteItineraryStop(stop.id);
                                  setConfirmDeleteKey(null);
                                }}
                                onCancel={() => setConfirmDeleteKey(null)}
                              />
                            </div>
                          </article>
                        );
                      })()
                    ) : stop.category === 'food' ? (
                      (() => {
                        const mealLabel = stop.foodMealType?.trim() || 'Dinner';
                        const cuisines = stop.foodCuisines ?? [];
                        const priceLevel = stop.foodPriceLevel?.trim() || '';
                        const mustTry = stop.foodMustTry ?? [];
                        const tableSize = stop.foodTableSize?.trim() || '';
                        const resStatus = stop.foodReservationStatus ?? 'Reserved';
                        const dietaryNote = stop.foodDietaryNote?.trim() || '';
                        const addressText =
                          stop.foodAddress?.trim() ||
                          (stop.location &&
                          stop.location.trim().toLowerCase() !==
                            activeTrip.destination.trim().toLowerCase()
                            ? stop.location.trim()
                            : '');
                        const alertLabel = stop.foodAlertText?.trim() || 'Reservation in 1h';
                        const isDoneFood =
                          !isHappeningNow &&
                          Boolean(endTarget && nowMs > endTarget.getTime());
                        const diningIds =
                          stop.foodDiningMemberIds && stop.foodDiningMemberIds.length > 0
                            ? stop.foodDiningMemberIds
                            : activeTrip.members.map((m) => m.id);
                        const diningMembers = activeTrip.members.filter((m) =>
                          diningIds.includes(m.id)
                        );
                        const mapsFoodUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${stop.title} ${addressText || activeTrip.destination}`
                        )}`;

                        return (
                          <article
                            id={`stop-card-${stop.id}`}
                            draggable={isDraggable && !isMenuOpen}
                            onDragStart={(e) => {
                              if (!isDraggable) return;
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', stop.id);
                              setDraggedStopId(stop.id);
                            }}
                            onDragOver={(e) => {
                              if (!isDraggable || !draggedStopId || draggedStopId === stop.id) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverStopId !== stop.id) setDragOverStopId(stop.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverStopId === stop.id) setDragOverStopId(null);
                            }}
                            onDrop={(e) => {
                              if (!isDraggable) return;
                              e.preventDefault();
                              handleDropOnStop(stop.id);
                            }}
                            onDragEnd={() => {
                              setDraggedStopId(null);
                              setDragOverStopId(null);
                            }}
                            style={{
                              backgroundColor: isDoneFood ? '#FDF1E6' : '#FBE6D4',
                            }}
                            className={`relative rounded-2xl overflow-hidden transition-all shadow-xs ${
                              isHappeningNow || highlightedStopId === stop.id
                                ? 'border-2 border-[#1B4332] shadow-md'
                                : 'border border-[#E39A5B]/45'
                            } ${isDoneFood ? 'opacity-80' : ''} ${
                              overlapsPrev ? 'shadow-md' : ''
                            } ${isDraggable ? 'cursor-grab active:cursor-grabbing' : ''} ${
                              isDragging ? 'opacity-50 scale-[0.98]' : ''
                            } ${isDropTarget ? 'ring-2 ring-primary' : ''}`}
                          >
                            {/* Soft Peach-and-Cream Gingham Top Band */}
                            <div
                              aria-hidden="true"
                              className="h-[14px] w-full border-b border-[#E39A5B]/30"
                              style={{
                                backgroundColor: '#FDFBF5',
                                backgroundImage:
                                  'linear-gradient(90deg, rgba(227,154,91,0.28) 50%, transparent 50%), linear-gradient(rgba(227,154,91,0.28) 50%, transparent 50%)',
                                backgroundSize: '12px 12px',
                              }}
                            />

                            {/* Large Round Plate Illustration with Fork & Spoon, partly cropped by right edge */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -right-[26px] top-[34px] w-[108px] h-[108px] opacity-90"
                            >
                              <svg viewBox="0 0 110 110" className="w-full h-full">
                                <circle
                                  cx="55"
                                  cy="55"
                                  r="50"
                                  fill="#FDFBF5"
                                  stroke="#E39A5B"
                                  strokeOpacity="0.45"
                                  strokeWidth="2"
                                />
                                <circle
                                  cx="55"
                                  cy="55"
                                  r="36"
                                  fill="none"
                                  stroke="#E39A5B"
                                  strokeOpacity="0.28"
                                  strokeWidth="1.5"
                                  strokeDasharray="3 3"
                                />
                                <g
                                  stroke="#E39A5B"
                                  strokeOpacity="0.7"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                >
                                  <line x1="40" y1="32" x2="40" y2="76" />
                                  <line x1="35" y1="32" x2="35" y2="44" />
                                  <line x1="45" y1="32" x2="45" y2="44" />
                                  <path d="M35 44 Q40 49 45 44" fill="none" />
                                </g>
                                <g
                                  stroke="#E39A5B"
                                  strokeOpacity="0.7"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                >
                                  <ellipse
                                    cx="64"
                                    cy="40"
                                    rx="6"
                                    ry="8.5"
                                    fill="#FBE6D4"
                                  />
                                  <line x1="64" y1="49" x2="64" y2="76" />
                                </g>
                              </svg>
                              {isDoneFood && (
                                <span className="absolute left-[14px] bottom-[14px] inline-flex items-center justify-center w-[22px] h-[22px] rounded-full bg-[#1B4332] text-[#FDFBF5] shadow-xs">
                                  <span className="material-symbols-outlined text-[14px]">
                                    check
                                  </span>
                                </span>
                              )}
                            </div>

                            <div
                              className={`relative z-10 p-md flex flex-col gap-sm transition-all duration-surface-enter ${
                                isDeletingStop
                                  ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                                  : ''
                              }`}
                            >
                              {/* Top Row: Napkin Tag + Alert / Dining Now + Admin ⋯ */}
                              <div className="flex items-center justify-between gap-xs">
                                <div className="flex items-center gap-[6px] min-w-0">
                                  {isAdmin && (
                                    <span
                                      title={stop.locked ? 'Locked stop' : 'Drag to reorder'}
                                      aria-hidden="true"
                                      className={`material-symbols-outlined text-[16px] shrink-0 -ml-xs ${
                                        stop.locked ? 'text-[#142D22]/25' : 'text-[#142D22]/50'
                                      }`}
                                    >
                                      drag_indicator
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-[5px] px-sm py-[3px] rounded-tl-sm rounded-tr-lg rounded-bl-lg rounded-br-sm bg-[#FDFBF5] border border-[#E39A5B]/55 shadow-xs font-label text-[11px] font-semibold text-[#142D22]">
                                    <span
                                      className="material-symbols-outlined text-[13px] text-[#E39A5B]"
                                      aria-hidden="true"
                                    >
                                      restaurant
                                    </span>
                                    <span>
                                      {mealLabel} · {displayStartTime}
                                    </span>
                                  </span>

                                  {isHappeningNow ? (
                                    <span className="inline-flex items-center gap-[4px] px-sm py-[2px] rounded-full bg-[#1B4332] text-[#FDFBF5] font-label text-[10px] font-semibold">
                                      <span className="relative flex h-[6px] w-[6px]">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#9FE3B6] opacity-85" />
                                        <span className="relative inline-flex rounded-full h-[6px] w-[6px] bg-[#9FE3B6]" />
                                      </span>
                                      <span>Dining now</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-[3px] font-label text-[11px] text-[#142D22]/75 truncate">
                                      <span
                                        className="material-symbols-outlined text-[13px] text-[#C97635] shrink-0"
                                        aria-hidden="true"
                                      >
                                        notifications_active
                                      </span>
                                      <span className="truncate">{alertLabel}</span>
                                    </span>
                                  )}
                                </div>

                                {isAdmin && (
                                  <div className="relative shrink-0">
                                    <button
                                      type="button"
                                      aria-label={`Actions for ${stop.title}`}
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setOpenMenuStopId(isMenuOpen ? null : stop.id);
                                      }}
                                      className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-[#FDFBF5]/85 text-[#142D22]/75 hover:text-[#142D22] hover:bg-[#FDFBF5] transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-[17px]">
                                        more_horiz
                                      </span>
                                    </button>
                                    {isMenuOpen && (
                                      <div
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => e.stopPropagation()}
                                        className="absolute right-0 top-[32px] z-50 min-w-[132px] rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-xs flex flex-col"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuStopId(null);
                                            openEditStopModal(stop);
                                          }}
                                          className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            edit
                                          </span>
                                          <span>Edit</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuStopId(null);
                                            updateItineraryStop(stop.id, { locked: !stop.locked });
                                          }}
                                          className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            {stop.locked ? 'lock_open' : 'lock'}
                                          </span>
                                          <span>{stop.locked ? 'Unlock' : 'Lock'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuStopId(null);
                                            setConfirmDeleteKey(`stop-${stop.id}`);
                                          }}
                                          className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-error hover:bg-error-container/40"
                                        >
                                          <span className="material-symbols-outlined text-[16px]">
                                            delete
                                          </span>
                                          <span>Delete</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Restaurant Name + Troupe's Pick Badge */}
                              <div className="flex flex-col gap-[4px] pr-[64px]">
                                <h3 className="font-headline text-[19px] font-bold text-[#142D22] leading-snug tracking-tight">
                                  {stop.title}
                                </h3>
                                {typeof stop.foodLikedCount === 'number' && stop.foodLikedCount > 0 && (
                                  <span className="self-start inline-flex items-center gap-[4px] px-sm py-[2px] rounded-full bg-[#FDFBF5] border border-[#E39A5B]/55 font-label text-[11px] font-semibold text-[#1B4332]">
                                    <span className="text-[#D9534F] text-[11px]" aria-hidden="true">
                                      ♥
                                    </span>
                                    <span>
                                      Troupe&apos;s pick · Most liked by {stop.foodLikedCount}{' '}
                                      {stop.foodLikedCount === 1 ? 'member' : 'members'}
                                    </span>
                                  </span>
                                )}
                              </div>

                              {/* Cuisine & Price Level Chips */}
                              {(cuisines.length > 0 || priceLevel) && (
                                <div className="flex flex-wrap items-center gap-[5px] pr-[48px]">
                                  {cuisines.map((c) => (
                                    <span
                                      key={c}
                                      className="inline-flex items-center px-sm py-[2px] rounded-full bg-[#FDFBF5]/90 border border-[#E39A5B]/45 font-label text-[11px] font-medium text-[#142D22]"
                                    >
                                      {c}
                                    </span>
                                  ))}
                                  {priceLevel && (
                                    <span className="inline-flex items-center px-sm py-[2px] rounded-full bg-[#E39A5B]/20 border border-[#E39A5B]/50 font-label text-[11px] font-bold text-[#142D22] tabular-nums">
                                      {priceLevel}
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Must Try Printed Menu Card */}
                              {mustTry.length > 0 && (
                                <div className="rounded-xl bg-[#FDFBF5]/85 border border-[#E39A5B]/40 px-md py-sm flex flex-col gap-[4px]">
                                  <span className="font-label text-[10px] font-bold uppercase tracking-[0.16em] text-[#B86E30]">
                                    Must try
                                  </span>
                                  {mustTry.map((dish) => (
                                    <div
                                      key={dish}
                                      className="flex items-baseline gap-xs text-[12px] text-[#142D22]"
                                    >
                                      <span className="font-body font-medium shrink-0">
                                        {dish}
                                      </span>
                                      <span className="flex-1 border-b border-dotted border-[#E39A5B]/60" />
                                      <span
                                        className="text-[#E39A5B] text-[12px] shrink-0"
                                        aria-hidden="true"
                                      >
                                        ★
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Reservation Line */}
                              {(tableSize || stop.foodReservationStatus) && (
                                <div className="flex items-center justify-between gap-xs flex-wrap">
                                  <span className="font-body text-[12px] font-medium text-[#142D22]/85">
                                    {tableSize ? `${tableSize} · ` : ''}
                                    {resStatus}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-sm py-[2px] rounded-full font-label text-[10px] font-semibold border ${
                                      resStatus === 'Reserved'
                                        ? 'bg-[#1B4332]/10 text-[#1B4332] border-[#1B4332]/25'
                                        : resStatus === 'Pending'
                                          ? 'bg-[#FBF1CF] text-[#7A5901] border-[#E3B93C]/50'
                                          : 'bg-[#FDFBF5] text-[#142D22] border-[#E39A5B]/45'
                                    }`}
                                  >
                                    {resStatus}
                                  </span>
                                </div>
                              )}

                              {/* Dining With Row + Dietary Note */}
                              <div className="flex items-center justify-between gap-xs flex-wrap">
                                <div className="flex items-center gap-[6px]">
                                  <span className="font-label text-[11px] font-medium text-[#142D22]/75">
                                    Dining with
                                  </span>
                                  <div className="flex -space-x-[5px]">
                                    {diningMembers.slice(0, 6).map((m) => (
                                      <span
                                        key={`food-diner-${stop.id}-${m.id}`}
                                        className="inline-flex rounded-full ring-2 ring-[#FBE6D4]"
                                      >
                                        <Avatar
                                          name={m.name}
                                          role={m.role}
                                          avatarUrl={m.avatarUrl}
                                          emoji={m.emoji}
                                          size="xs"
                                          showRoleBadge={false}
                                        />
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                {dietaryNote && (
                                  <span className="px-sm py-[2px] rounded-full bg-[#FDFBF5]/85 border border-[#E39A5B]/40 font-label text-[10px] font-medium text-[#142D22]/85">
                                    {dietaryNote}
                                  </span>
                                )}
                              </div>

                              {stop.notes && (
                                <p className="font-body text-[12px] text-[#142D22]/75">
                                  {stop.notes}
                                </p>
                              )}

                              {/* Footer: Map Pin + Address, Add as expense, Suggested by */}
                              <div className="pt-xs border-t border-[#E39A5B]/30 flex items-center justify-between gap-xs flex-wrap text-[11px]">
                                <div className="flex items-center gap-sm min-w-0 flex-wrap">
                                  {addressText && (
                                    <a
                                      href={mapsFoodUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-[2px] text-[#142D22]/80 hover:text-[#1B4332] hover:underline truncate max-w-[175px]"
                                    >
                                      <span
                                        className="material-symbols-outlined text-[13px] text-[#C97635] shrink-0"
                                        aria-hidden="true"
                                      >
                                        location_on
                                      </span>
                                      <span className="truncate">{addressText}</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate('/expenses/new', {
                                        state: {
                                          title: stop.title,
                                          category: 'dining',
                                          splitMemberIds: diningIds,
                                          itineraryStopId: stop.id,
                                          itineraryStopTitle: stop.title,
                                        },
                                      });
                                    }}
                                    className="font-label text-[11px] font-semibold text-[#1B4332] hover:underline shrink-0"
                                  >
                                    + Add as expense
                                  </button>
                                </div>
                                <span className="font-body text-[11px] text-[#142D22]/65 shrink-0">
                                  Suggested by {stop.addedByName}
                                </span>
                              </div>
                            </div>

                            <ConfirmDeleteOverlay
                              open={isDeletingStop}
                              subtitle={stop.title}
                              onConfirm={() => {
                                deleteItineraryStop(stop.id);
                                setConfirmDeleteKey(null);
                              }}
                              onCancel={() => setConfirmDeleteKey(null)}
                            />
                          </article>
                        );
                      })()
                    ) : (
                    <article
                        id={`stop-card-${stop.id}`}
                        draggable={isDraggable && !isMenuOpen}
                        onDragStart={(e) => {
                          if (!isDraggable) return;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', stop.id);
                          setDraggedStopId(stop.id);
                        }}
                        onDragOver={(e) => {
                          if (!isDraggable || !draggedStopId || draggedStopId === stop.id) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverStopId !== stop.id) setDragOverStopId(stop.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverStopId === stop.id) setDragOverStopId(null);
                        }}
                        onDrop={(e) => {
                          if (!isDraggable) return;
                          e.preventDefault();
                          handleDropOnStop(stop.id);
                        }}
                        onDragEnd={() => {
                          setDraggedStopId(null);
                          setDragOverStopId(null);
                        }}
                        style={{
                          backgroundColor: theme.cardBg,
                          borderLeftColor: isHappeningNow ? '#1B4332' : theme.accent,
                        }}
                        className={`relative rounded-xl border-l-4 p-md transition-all ${
                          isHappeningNow || highlightedStopId === stop.id
                            ? 'border-2 border-primary shadow-md'
                            : 'border border-black/5'
                        } ${overlapsPrev ? 'shadow-md' : ''} ${
                          isDraggable ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${isDragging ? 'opacity-50 scale-[0.98]' : ''} ${
                          isDropTarget ? 'ring-2 ring-primary' : ''
                        }`}
                      >
                        <div
                          className={`flex flex-col gap-xs transition-all duration-surface-enter ${
                            isDeletingStop
                              ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                              : ''
                          }`}
                        >
                          {/* Card Top Row */}
                          <header className="flex items-center justify-between gap-sm">
                            <div className="flex items-center gap-xs min-w-0">
                              {isAdmin && (
                                <span
                                  title={stop.locked ? 'Locked stop' : 'Drag to reorder'}
                                  aria-hidden="true"
                                  className={`material-symbols-outlined text-[18px] shrink-0 -ml-xs ${
                                    stop.locked ? 'text-[#142D22]/25' : 'text-[#142D22]/55'
                                  }`}
                                >
                                  drag_indicator
                                </span>
                              )}
                              <span
                                title={theme.label}
                                className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-lg shrink-0"
                                style={{
                                  backgroundColor: `${theme.accent}24`,
                                  color: theme.accent,
                                }}
                              >
                                <span
                                  className="material-symbols-outlined text-[17px]"
                                  aria-hidden="true"
                                >
                                  {theme.icon}
                                </span>
                              </span>

                              {isHappeningNow && (
                                <span className="px-sm py-[2px] rounded-full bg-primary text-on-primary font-label text-[11px] font-medium">
                                  Happening Now
                                </span>
                              )}

                              {/* Single neutral status chip */}
                              <span className="inline-flex items-center gap-[3px] px-sm py-[2px] rounded-full bg-white/75 text-[#142D22]/80 border border-black/10 font-label text-[11px]">
                                {stop.locked && (
                                  <span
                                    className="material-symbols-outlined text-[12px] icon-filled"
                                    aria-hidden="true"
                                  >
                                    lock
                                  </span>
                                )}
                                <span>{stop.locked ? 'Locked' : 'Confirmed'}</span>
                              </span>
                            </div>

                            {/* Admin-only ⋯ menu */}
                            {isAdmin && (
                              <div className="relative shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Actions for ${stop.title}`}
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuStopId(isMenuOpen ? null : stop.id);
                                  }}
                                  className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-[#142D22]/70 hover:text-[#142D22] hover:bg-black/5 transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[18px]">
                                    more_horiz
                                  </span>
                                </button>
                                {isMenuOpen && (
                                  <div
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 top-[36px] z-50 min-w-[132px] rounded-lg bg-surface-container-lowest border border-outline-variant shadow-lg py-xs flex flex-col"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuStopId(null);
                                        openEditStopModal(stop);
                                      }}
                                      className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        edit
                                      </span>
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuStopId(null);
                                        updateItineraryStop(stop.id, { locked: !stop.locked });
                                      }}
                                      className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-on-surface hover:bg-surface-container-low"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        {stop.locked ? 'lock_open' : 'lock'}
                                      </span>
                                      <span>{stop.locked ? 'Unlock' : 'Lock'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuStopId(null);
                                        setConfirmDeleteKey(`stop-${stop.id}`);
                                      }}
                                      className="flex items-center gap-xs px-md py-sm text-left font-label text-label-sm text-error hover:bg-error-container/40"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        delete
                                      </span>
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </header>

                          {/* Title & One-line Subtitle */}
                          <div className="flex flex-col gap-[2px] min-w-0">
                            <h3 className="font-body text-title-md font-semibold text-[#142D22] leading-snug">
                              {stop.title}
                            </h3>
                            {subtitleText && (
                              <p className="font-body text-body-sm text-[#142D22]/75 truncate">
                                {subtitleText}
                              </p>
                            )}
                          </div>

                          {/* Footer: Added by [name] with avatar (members only) */}
                          {stop.addedByRole !== 'admin' && (
                            <div className="flex items-center gap-xs pt-xs">
                              <Avatar
                                name={stop.addedByName}
                                role={stop.addedByRole}
                                avatarUrl={stop.addedByAvatar}
                                size="xs"
                              />
                              <span className="font-body text-[12px] text-[#142D22]/75">
                                Added by {stop.addedByName}
                              </span>
                            </div>
                          )}
                        </div>

                        <ConfirmDeleteOverlay
                          open={isDeletingStop}
                          subtitle={stop.title}
                          onConfirm={() => {
                            deleteItineraryStop(stop.id);
                            setConfirmDeleteKey(null);
                          }}
                          onCancel={() => setConfirmDeleteKey(null)}
                        />
                      </article>
                    )}
                  </div>

                  {/* Centered Plus & Time Gap Between Stops */}
                  {nextItem && (
                    <div
                      onDragOver={(e) => {
                        if (!draggedStopId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverSlotKey !== slotKey) setDragOverSlotKey(slotKey);
                      }}
                      onDragLeave={() => {
                        if (dragOverSlotKey === slotKey) setDragOverSlotKey(null);
                      }}
                      onDrop={(e) => {
                        if (!draggedStopId) return;
                        e.preventDefault();
                        const dragged = dayStops.find((s) => s.id === draggedStopId);
                        if (dragged) {
                          updateItineraryStop(dragged.id, {
                            timeLabel: shiftStopTimeTo15MinSlot(dragged.timeLabel, midSlotMins),
                          });
                          const without = dayStops
                            .filter((s) => s.id !== draggedStopId)
                            .map((s) => s.id);
                          const insertAfterIdx = without.indexOf(stop.id);
                          const nextIds = [...without];
                          nextIds.splice(insertAfterIdx + 1, 0, draggedStopId);
                          reorderItineraryStops(selectedDay, nextIds);
                        }
                        setDraggedStopId(null);
                        setDragOverStopId(null);
                        setDragOverSlotKey(null);
                      }}
                      className={`relative py-md flex items-center justify-center rounded-lg transition-colors ${
                        isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-outline-variant/80"
                      />
                      <div className="relative z-10 inline-flex flex-col items-center gap-[4px]">
                        {draggedStopId ? (
                          <span className="inline-flex px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-label text-[11px] tabular-nums">
                            {isSlotActive
                              ? `Drop at ${formatMinutes12h(midSlotMins)}`
                              : `${formatMinutes12h(midSlotMins)} · 15m slot`}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Add activity between ${stop.title} and ${nextTitle}`}
                              title="Add activity here"
                              onClick={() =>
                                openCreateModal(
                                  getMidpointTimeLabel(item.timeLabel, nextItem.timeLabel)
                                )
                              }
                              className="inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                            {!overlapsNext &&
                              !isTransitStop(stop.category) &&
                              !(nextItem.kind === 'stop' && isTransitStop(nextItem.stop.category)) && (
                                <span className="px-sm py-[2px] rounded-full bg-surface-container-low border border-outline-variant/60 font-body text-[12px] text-on-surface-variant/90">
                                  {gapLabel ?? 'Free time'}
                                </span>
                              )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Bottom Quick Add / 15-min Drop Slot */}
            {(() => {
              const lastStop = dayStops[dayStops.length - 1];
              const lastEnd = lastStop ? getStopEndMinutes(lastStop.timeLabel) : 19 * 60;
              const bottomSlotMins = snapTo15Min(
                lastEnd < 24 * 60 ? Math.min(23 * 60 + 30, lastEnd + 30) : 20 * 60
              );
              const isSlotActive = dragOverSlotKey === 'bottom';
              return (
                <div
                  onDragOver={(e) => {
                    if (!draggedStopId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverSlotKey !== 'bottom') setDragOverSlotKey('bottom');
                  }}
                  onDragLeave={() => {
                    if (dragOverSlotKey === 'bottom') setDragOverSlotKey(null);
                  }}
                  onDrop={(e) => {
                    if (!draggedStopId) return;
                    e.preventDefault();
                    const dragged = dayStops.find((s) => s.id === draggedStopId);
                    if (dragged) {
                      updateItineraryStop(dragged.id, {
                        timeLabel: shiftStopTimeTo15MinSlot(dragged.timeLabel, bottomSlotMins),
                      });
                      const remainingIds = dayStops
                        .filter((s) => s.id !== draggedStopId)
                        .map((s) => s.id);
                      reorderItineraryStops(selectedDay, [...remainingIds, draggedStopId]);
                    }
                    setDraggedStopId(null);
                    setDragOverStopId(null);
                    setDragOverSlotKey(null);
                  }}
                  className={`relative py-md flex items-center justify-center rounded-lg transition-colors ${
                    isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 -translate-x-1/2 top-0 bottom-1/2 w-0 border-l-2 border-dashed border-outline-variant/80"
                  />
                  {draggedStopId ? (
                    <span className="relative z-10 inline-flex px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-label text-[11px] tabular-nums">
                      {isSlotActive
                        ? `Drop at ${formatMinutes12h(bottomSlotMins)}`
                        : `${formatMinutes12h(bottomSlotMins)} · 15m slot`}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Add activity at end of day"
                      title="Add activity at end of day"
                      onClick={() => openCreateModal('8:00 PM')}
                      className="relative z-10 inline-flex items-center justify-center w-[28px] h-[28px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        add
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </section>
    </AppShell>
  );
};
