import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';
import {
  doTimesOverlap,
  formatTimeGapLabel,
  generateTripDays,
  getStopEndMinutes,
  getStopStartMinutes,
} from '../lib/dateUtils';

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
import type { ItineraryStop, StopCategory, Suggestion } from '../types/troupe';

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

const STOP_CATEGORIES: { key: StopCategory; label: string; icon: string }[] = [
  { key: 'flight', label: 'Flight', icon: 'flight' },
  { key: 'train', label: 'Train', icon: 'train' },
  { key: 'bus', label: 'Bus', icon: 'directions_bus' },
  { key: 'ferry', label: 'Ferry', icon: 'directions_boat' },
  { key: 'stay', label: 'Stay', icon: 'hotel' },
  { key: 'food', label: 'Food', icon: 'restaurant' },
  { key: 'must_see', label: 'Must-see', icon: 'star' },
  { key: 'activity', label: 'Activity', icon: 'local_activity' },
];

function getStopCategoryMeta(category?: StopCategory) {
  return (
    STOP_CATEGORIES.find((c) => c.key === category) ?? {
      key: 'activity' as const,
      label: 'Activity',
      icon: 'place',
    }
  );
}

export const ItineraryPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    currentMember,
    toggleVote,
    toggleDownvote,
    approveSuggestion,
    addSuggestion,
    addItineraryStop,
    updateItineraryStop,
    reorderItineraryStops,
    deleteItineraryStop,
    deleteSuggestion,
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

  useEffect(() => {
    if (!dayTabs.some((d) => d.key === selectedDay)) {
      setSelectedDay(dayTabs[0]?.key ?? 'day1');
    }
  }, [dayTabs, selectedDay]);
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get('compose') === '1') {
      setShowSuggestForm(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [timeLabel, setTimeLabel] = useState('4:00 PM');
  const [category, setCategory] = useState<StopCategory>('must_see');
  const [flightNumber, setFlightNumber] = useState('');
  const [fromDest, setFromDest] = useState('');
  const [toDest, setToDest] = useState('');
  const [etd, setEtd] = useState('');
  const [eta, setEta] = useState('');
  const [estimatedFare, setEstimatedFare] = useState('');
  const [stayAction, setStayAction] = useState<'check_in' | 'check_out'>('check_in');
  const [isLocked, setIsLocked] = useState(false);

  const openCreateModal = (presetTime = '4:00 PM') => {
    setEditingStopId(null);
    setTitle('');
    setDescription('');
    setNotes('');
    setLinkUrl('');
    setLinkError('');
    setTimeLabel(presetTime);
    setCategory('must_see');
    setFlightNumber('');
    setFromDest('');
    setToDest('');
    setEtd(presetTime);
    setEta('');
    setEstimatedFare('');
    setStayAction('check_in');
    setIsLocked(false);
    setShowSuggestForm(true);
  };

  const openEditStopModal = (stop: (typeof activeTrip.itinerary)[number]) => {
    setEditingStopId(stop.id);
    setTitle(stop.title);
    setDescription(stop.location);
    setNotes(stop.notes ?? '');
    setLinkUrl('');
    setLinkError('');
    setTimeLabel(stop.timeLabel);
    setCategory(stop.category ?? 'activity');
    const routeSource = stop.title.includes('→') ? stop.title : stop.location;
    const arrowParts = routeSource.split('→').map((s) => s.trim());
    setFromDest(arrowParts[0]?.replace(/^[^:]+:\s*/, '') ?? '');
    setToDest(arrowParts[1] ?? '');
    const timeParts = stop.timeLabel.split('–').map((s) => s.trim());
    setEtd(timeParts[0] ?? stop.timeLabel);
    setEta(timeParts[1] ?? '');
    setFlightNumber(
      stop.category === 'flight' ? stop.location.replace(/^Flight\s+/i, '').trim() : ''
    );
    setEstimatedFare(stop.metaTag?.replace(/^Est\.\s*₱?/i, '') ?? '');
    setStayAction(/check[\s-]*out/i.test(stop.title) ? 'check_out' : 'check_in');
    setIsLocked(Boolean(stop.locked));
    setShowSuggestForm(true);
  };

  const isAdmin = currentRole === 'admin';
  const dayStops = useMemo(() => {
    return activeTrip.itinerary
      .filter((s) => s.dayKey === selectedDay)
      .sort((a, b) => {
        const timeDiff = getStopStartMinutes(a.timeLabel) - getStopStartMinutes(b.timeLabel);
        if (timeDiff !== 0) return timeDiff;
        return (a.order ?? 0) - (b.order ?? 0);
      });
  }, [activeTrip.itinerary, selectedDay]);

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
    category === 'flight' || category === 'train' || category === 'bus' || category === 'ferry';

  const canSubmit = (() => {
    if (category === 'flight') {
      return Boolean(flightNumber.trim() && fromDest.trim() && toDest.trim() && etd.trim());
    }
    if (category === 'train' || category === 'bus' || category === 'ferry') {
      return Boolean(fromDest.trim() && toDest.trim() && etd.trim());
    }
    if (category === 'stay') {
      return Boolean(title.trim() && description.trim());
    }
    return Boolean(title.trim());
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const dayObj = dayTabs.find((d) => d.key === selectedDay) ?? dayTabs[0];

    let computedTitle = title.trim();
    let computedLocation = description.trim() || activeTrip.destination;
    let computedTime = timeLabel.trim() || 'TBD';
    let computedNotes = notes.trim() || undefined;
    let computedMeta: string | undefined;

    if (category === 'flight') {
      computedTitle = `${fromDest.trim()} → ${toDest.trim()}`;
      computedLocation = `Flight ${flightNumber.trim()}`;
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim();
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
    } else if (category === 'stay') {
      const actionLabel = stayAction === 'check_in' ? 'Check-in' : 'Check-out';
      computedTitle = /check[\s-]*(in|out)/i.test(title)
        ? title.trim()
        : `${title.trim()} (${actionLabel})`;
      computedTime =
        timeLabel.trim() || (stayAction === 'check_in' ? '3:00 PM' : '11:00 AM');
    } else if (category === 'must_see' || category === 'activity') {
      computedTime = eta.trim() ? `${etd.trim()} – ${eta.trim()}` : etd.trim() || 'TBD';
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
      if (editingStopId) {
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
            {/* Stop Type Selector */}
            <div className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-on-surface-variant">
                Stop type
              </span>
              <div className="flex flex-wrap gap-xs">
                {STOP_CATEGORIES.map((cat) => {
                  const selected = category === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setCategory(cat.key)}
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
            {category === 'flight' && (
              <div className="flex flex-col gap-sm">
                <div className="flex flex-col gap-xs">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Flight Number
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value)}
                    placeholder="e.g. PR 102"
                    className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      From Destination
                    </label>
                    <input
                      type="text"
                      required
                      value={fromDest}
                      onChange={(e) => setFromDest(e.target.value)}
                      placeholder="Origin (e.g. MNL)"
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
                      placeholder="Arrival (e.g. NAP)"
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
                <div className="grid grid-cols-2 gap-xs p-xs rounded-md bg-surface-container-low border border-outline-variant">
                  {(
                    [
                      { key: 'check_in', label: 'Check In' },
                      { key: 'check_out', label: 'Check Out' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setStayAction(opt.key);
                        if (!editingStopId) {
                          setTimeLabel(opt.key === 'check_in' ? '3:00 PM' : '11:00 AM');
                        }
                      }}
                      className={`min-h-[38px] rounded-sm font-label text-label-md transition-colors ${
                        stayAction === opt.key
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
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
                      {stayAction === 'check_in' ? 'Check-in Time' : 'Check-out Time'}
                    </label>
                    <TimeWithAmPmField
                      value={timeLabel}
                      onChange={setTimeLabel}
                      placeholder={stayAction === 'check_in' ? '03:00' : '11:00'}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-xs">
                  <label htmlFor="sug-link" className="font-label text-label-sm text-on-surface-variant">
                    Link to booking
                  </label>
                  <input
                    id="sug-link"
                    type="url"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError('');
                    }}
                    placeholder="https://booking.com/..."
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

            {(category === 'must_see' || category === 'activity') && (
              <div className="flex flex-col gap-sm">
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
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Start Time
                    </label>
                    <TimeWithAmPmField
                      value={etd}
                      onChange={setEtd}
                      placeholder="04:00"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      End Time
                    </label>
                    <TimeWithAmPmField
                      value={eta}
                      onChange={setEta}
                      placeholder="06:00"
                    />
                  </div>
                </div>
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
              onClick={() => setSelectedDay(tab.key)}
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

      {/* Day Timeline (Confirmed Stops + Pending Suggestions) */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <h2 className="font-headline text-title-lg text-on-surface">Day timeline</h2>
          <span className="font-label text-label-md text-on-surface-variant tabular-nums">
            {dayStops.length} confirmed
            {dayPendingCount > 0 ? ` · ${dayPendingCount} pending` : ''}
          </span>
        </div>

        {dayTimelineItems.length === 0 ? (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col items-center gap-md text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No stops or suggestions for this day yet.
            </p>
            <button
              type="button"
              onClick={() => openCreateModal('9:00 AM')}
              className="inline-flex items-center justify-center gap-xs min-h-[40px] px-lg py-xs rounded-full bg-primary-95 text-primary border border-primary/30 font-label text-label-md hover:bg-primary hover:text-on-primary transition-colors duration-state-change"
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
                  className={`relative py-sm flex items-center justify-center rounded-md transition-colors ${
                    isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 -translate-x-1/2 top-1/2 bottom-0 w-0 border-l-2 border-dashed border-primary/35"
                  />
                  {draggedStopId ? (
                    <span className="relative z-10 px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-mono text-[11px] tabular-nums">
                      {isSlotActive
                        ? `Drop at ${formatMinutes12h(topSlotMins)}`
                        : `${formatMinutes12h(topSlotMins)} slot`}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Add activity at start of day"
                      title="Add activity at start of day"
                      onClick={() => openCreateModal('8:00 AM')}
                      className="relative z-10 inline-flex items-center justify-center w-[30px] h-[30px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
                ? formatTimeGapLabel(item.timeLabel, nextItem.timeLabel)
                : null;
              const nextTitle = nextItem
                ? nextItem.kind === 'stop'
                  ? nextItem.stop.title
                  : nextItem.suggestion.title
                : '';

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
                      overlapsPrev ? '-mt-[14px] relative z-10' : ''
                    }`}
                    style={{ animationDelay: `${idx * 65}ms`, zIndex: overlapsPrev ? 10 + idx : undefined }}
                  >
                    <article
                      className={`relative rounded-lg bg-warning-container/45 border-2 border-dashed border-warning/50 p-lg overflow-hidden ${
                        overlapsPrev ? 'shadow-md bg-surface-container-lowest' : ''
                      }`}
                    >
                      <div
                        className={`flex flex-col gap-sm transition-all duration-surface-enter ${
                          isDeletingSug
                            ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                            : ''
                        }`}
                      >
                        <header className="flex items-center justify-between gap-sm">
                          <div className="flex items-center gap-sm min-w-0">
                            <span
                              title={`Pending ${sugCatMeta.label}`}
                              className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-md bg-warning-container border border-warning/35 text-warning shrink-0"
                            >
                              <span
                                className="material-symbols-outlined text-[17px]"
                                aria-hidden="true"
                              >
                                {sugCatMeta.icon}
                              </span>
                            </span>
                            <div className="flex flex-wrap items-center gap-xs min-w-0">
                              <span className="font-mono text-mono-sm text-warning tabular-nums">
                                {item.timeLabel}
                              </span>
                              <span className="px-sm py-[1px] rounded-full bg-warning-container text-on-warning-container font-label text-[11px]">
                                Suggested {sugCatMeta.label}
                              </span>
                            </div>
                          </div>
                          <StatusChip status="pending" />
                        </header>

                        <div className="flex flex-col gap-xs">
                          <h3 className="font-body text-title-md text-on-surface">{sug.title}</h3>
                          {sug.description &&
                            !sug.title.toLowerCase().includes(sug.description.toLowerCase()) && (
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {sug.description}
                              </p>
                            )}
                          {sug.linkUrl && (
                            <a
                              href={sug.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-xs text-warning font-label text-label-sm hover:underline mt-[2px]"
                            >
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                open_in_new
                              </span>
                              <span>View on map / link</span>
                            </a>
                          )}
                        </div>

                        <footer className="flex flex-wrap items-center justify-between gap-sm pt-xs border-t border-warning/25">
                          <div className="flex items-center gap-sm">
                            <Avatar
                              name={sug.suggestedByName}
                              role="member"
                              avatarUrl={sug.suggestedByAvatar}
                              size="xs"
                            />
                            <span className="font-body text-body-sm text-on-surface-variant">
                              Suggested by {sug.suggestedByName}
                            </span>
                          </div>
                          <div className="flex items-center gap-xs">
                            <button
                              type="button"
                              aria-label="Thumbs up"
                              onClick={() => toggleVote(sug.id)}
                              className={`inline-flex items-center gap-xs min-h-[34px] px-md py-xs rounded-full border font-label transition-colors duration-state-change ease-state-change ${
                                hasVoted
                                  ? 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface-container-lowest border-outline-variant text-primary hover:bg-surface-container-low'
                              }`}
                            >
                              <span
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                              >
                                thumb_up
                              </span>
                              <span className="text-label-md tabular-nums">
                                {sug.votes.length}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label="Thumbs down"
                              onClick={() => toggleDownvote(sug.id)}
                              className={`inline-flex items-center gap-xs min-h-[34px] px-md py-xs rounded-full border font-label transition-colors duration-state-change ease-state-change ${
                                hasDownvoted
                                  ? 'bg-error text-on-error border-error'
                                  : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:bg-error-container/50 hover:text-error'
                              }`}
                            >
                              <span
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                              >
                                thumb_down
                              </span>
                              <span className="text-label-md tabular-nums">
                                {downvotes.length}
                              </span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => approveSuggestion(sug.id)}
                                className="inline-flex items-center justify-center min-h-[34px] px-md py-xs rounded-full bg-primary text-on-primary font-label text-label-md hover:bg-primary-container"
                              >
                                Approve
                              </button>
                            )}
                            {(isAdmin || sug.suggestedById === currentMember.id) && (
                              <button
                                type="button"
                                aria-label={`Delete ${sug.title}`}
                                onClick={() => setConfirmDeleteKey(`sug-${sug.id}`)}
                                className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  delete
                                </span>
                              </button>
                            )}
                          </div>
                        </footer>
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

                    {nextItem && !overlapsNext && (
                      <div className="relative py-md flex items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-primary/35"
                        />
                        <div className="relative z-10 inline-flex flex-col items-center gap-xs py-[2px]">
                          <button
                            type="button"
                            aria-label={`Add activity between ${sug.title} and ${nextTitle}`}
                            title="Add activity here"
                            onClick={() =>
                              openCreateModal(
                                getMidpointTimeLabel(item.timeLabel, nextItem.timeLabel)
                              )
                            }
                            className="inline-flex items-center justify-center w-[30px] h-[30px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              add
                            </span>
                          </button>

                          <span className="inline-flex items-center gap-xs px-md py-[3px] rounded-full bg-surface-container-low border border-outline-variant/80 text-on-surface-variant font-mono text-[11px] tabular-nums">
                            <span
                              className="material-symbols-outlined text-[13px] text-primary"
                              aria-hidden="true"
                            >
                              schedule
                            </span>
                            <span>{gapLabel ?? 'Next stop'}</span>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const stop = item.stop;
              const catMeta = getStopCategoryMeta(stop.category);
              const isDeletingStop = confirmDeleteKey === `stop-${stop.id}`;
              const isDraggable = !stop.locked && !isDeletingStop;
              const isDragging = draggedStopId === stop.id;
              const isDropTarget = dragOverStopId === stop.id && draggedStopId !== stop.id;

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

              return (
                <div
                  key={item.id}
                  className={`animate-timeline-item flex flex-col ${
                    overlapsPrev ? '-mt-[14px] relative z-10' : ''
                  }`}
                  style={{ animationDelay: `${idx * 65}ms`, zIndex: overlapsPrev ? 10 + idx : undefined }}
                >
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
                    className={`relative rounded-lg bg-surface-container-lowest border p-lg overflow-hidden transition-all ${
                      overlapsPrev ? 'shadow-md' : ''
                    } ${
                      isDraggable ? 'cursor-grab active:cursor-grabbing hover:border-primary/45' : ''
                    } ${isDragging ? 'opacity-50 scale-[0.98]' : ''} ${
                      isDropTarget
                        ? 'border-primary ring-2 ring-primary bg-primary-95/25'
                        : 'border-outline-variant'
                    }`}
                  >
                      <div
                        className={`flex flex-col gap-sm transition-all duration-surface-enter ${
                          isDeletingStop
                            ? 'blur-[4px] opacity-55 pointer-events-none select-none'
                            : ''
                        }`}
                      >
                        <header className="flex items-center justify-between gap-sm">
                          <div className="flex items-center gap-sm min-w-0">
                            {!stop.locked && (
                              <span
                                title="Drag to reorder"
                                aria-hidden="true"
                                className="material-symbols-outlined text-[18px] text-on-surface-variant/60 shrink-0 -ml-xs"
                              >
                                drag_indicator
                              </span>
                            )}
                            <span
                              title={catMeta.label}
                              className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-md bg-surface-container-low border border-outline-variant text-primary shrink-0"
                            >
                              <span
                                className="material-symbols-outlined text-[17px]"
                                aria-hidden="true"
                              >
                                {catMeta.icon}
                              </span>
                            </span>
                            <div className="flex flex-wrap items-center gap-xs min-w-0">
                              <span className="font-mono text-mono-sm text-primary tabular-nums">
                                {stop.timeLabel}
                              </span>
                              <span className="px-sm py-[2px] rounded-full bg-surface-container text-on-surface-variant font-label text-[11px]">
                                {catMeta.label}
                              </span>
                              {overlapsPrev && (
                                <span className="px-sm py-[2px] rounded-full bg-warning-container text-on-warning-container font-label text-[11px]">
                                  Overlaps
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-xs shrink-0">
                            {stop.locked ? (
                              <span className="inline-flex items-center gap-[3px] px-sm py-xs rounded-full bg-surface-container text-on-surface font-label text-label-sm">
                                <span className="material-symbols-outlined text-[13px] icon-filled" aria-hidden="true">
                                  lock
                                </span>
                                <span>Locked</span>
                              </span>
                            ) : (
                              <StatusChip status={stop.status} />
                            )}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  aria-label={stop.locked ? `Unlock ${stop.title}` : `Lock ${stop.title}`}
                                  title={stop.locked ? 'Unlock activity' : 'Lock activity (e.g. flight, check-in)'}
                                  onClick={() =>
                                    updateItineraryStop(stop.id, { locked: !stop.locked })
                                  }
                                  className={`inline-flex items-center justify-center w-[32px] h-[32px] rounded-full transition-colors ${
                                    stop.locked
                                      ? 'text-primary bg-primary-95/70 hover:bg-primary-95'
                                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-[18px]">
                                    {stop.locked ? 'lock' : 'lock_open'}
                                  </span>
                                </button>
                                {!stop.locked && (
                                  <>
                                    <button
                                      type="button"
                                      aria-label={`Edit ${stop.title}`}
                                      onClick={() => openEditStopModal(stop)}
                                      className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-[18px]">
                                        edit
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${stop.title}`}
                                      onClick={() => setConfirmDeleteKey(`stop-${stop.id}`)}
                                      className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                                    >
                                      <span className="material-symbols-outlined text-[18px]">
                                        delete
                                      </span>
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </header>

                        <div className="flex flex-col gap-xs">
                          <h3 className="font-body text-title-md text-on-surface">
                            {stop.title}
                          </h3>
                          {stop.location &&
                            !stop.title.toLowerCase().includes(stop.location.toLowerCase()) && (
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {stop.location}
                              </p>
                            )}
                        </div>

                        {stop.metaTag && (
                          <div className="flex items-center justify-between gap-md pt-xs border-t border-outline-variant">
                            <div className="flex items-center gap-sm">
                              <Avatar
                                name={stop.addedByName}
                                role={stop.addedByRole}
                                avatarUrl={stop.addedByAvatar}
                                size="xs"
                              />
                              <span className="font-body text-body-sm text-on-surface-variant">
                                Added by {stop.addedByName}
                              </span>
                            </div>
                            <span className="font-mono text-mono-sm text-on-surface-variant">
                              {stop.metaTag}
                            </span>
                          </div>
                        )}

                        {stop.notes && (
                          <div className="rounded-md bg-secondary-container/75 text-on-secondary-container px-md py-sm flex items-start gap-sm">
                            <span
                              className="inline-flex items-center justify-center w-[24px] h-[24px] rounded-full bg-secondary text-on-secondary shrink-0 mt-[1px]"
                              aria-hidden="true"
                            >
                              <span className="material-symbols-outlined text-[14px] icon-filled">
                                notifications_active
                              </span>
                            </span>
                            <div className="flex flex-col gap-[1px] min-w-0">
                              <span className="font-label text-label-sm text-on-secondary-container">
                                Reminder
                              </span>
                              <p className="font-body text-body-sm text-on-secondary-container text-pretty">
                                {stop.notes}
                              </p>
                            </div>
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

                  {/* Time Gap & Connector + 15-min Drop Slot Centered Between Stops */}
                  {nextItem && !overlapsNext && (() => {
                    const slotKey = `gap-${stop.id}`;
                    const midSlotMins = getMidpoint15Min(item.timeLabel, nextItem.timeLabel);
                    const isSlotActive = dragOverSlotKey === slotKey;
                    return (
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
                        className={`relative py-md flex items-center justify-center rounded-md transition-colors ${
                          isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-0 border-l-2 border-dashed border-primary/35"
                        />
                        <div className="relative z-10 inline-flex flex-col items-center gap-xs py-[2px]">
                          {draggedStopId ? (
                            <span className="px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-mono text-[11px] tabular-nums">
                              {isSlotActive
                                ? `Drop at ${formatMinutes12h(midSlotMins)}`
                                : `${formatMinutes12h(midSlotMins)} · 15m slot`}
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Add activity between ${stop.title} and ${nextTitle}`}
                              title="Add activity here"
                              onClick={() =>
                                openCreateModal(
                                  getMidpointTimeLabel(item.timeLabel, nextItem.timeLabel)
                                )
                              }
                              className="inline-flex items-center justify-center w-[30px] h-[30px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                add
                              </span>
                            </button>
                          )}

                          <span className="inline-flex items-center gap-xs px-md py-[3px] rounded-full bg-surface-container-low border border-outline-variant/80 text-on-surface-variant font-mono text-[11px] tabular-nums">
                            <span
                              className="material-symbols-outlined text-[13px] text-primary"
                              aria-hidden="true"
                            >
                              schedule
                            </span>
                            <span>{gapLabel ?? 'Next stop'}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })()}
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
                  className={`relative py-sm flex items-center justify-center rounded-md transition-colors ${
                    isSlotActive ? 'bg-primary-95/70 ring-2 ring-primary' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 -translate-x-1/2 top-0 bottom-1/2 w-0 border-l-2 border-dashed border-primary/35"
                  />
                  {draggedStopId ? (
                    <span className="relative z-10 px-md py-[3px] rounded-full bg-primary-95 text-primary border border-primary/40 font-mono text-[11px] tabular-nums">
                      {isSlotActive
                        ? `Drop at ${formatMinutes12h(bottomSlotMins)}`
                        : `${formatMinutes12h(bottomSlotMins)} slot`}
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="Add activity at end of day"
                      title="Add activity at end of day"
                      onClick={() => openCreateModal('8:00 PM')}
                      className="relative z-10 inline-flex items-center justify-center w-[30px] h-[30px] rounded-full bg-primary-95 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary hover:scale-110 active:scale-95 transition-all duration-state-change shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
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
