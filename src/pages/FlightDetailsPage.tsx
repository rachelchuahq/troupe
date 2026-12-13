import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';
import { generateTripDays, getStopTargetDate } from '../lib/dateUtils';
import {
  formatBoardsInLabel,
  getAdminGroupedBookingsForFlight,
  getFlightParsedMeta,
  getFlightReminders,
  getMemberBookingRef,
  getSameBookingTravelerIds,
} from '../lib/flightUtils';
import type { FlightBookingGroup } from '../types/troupe';

export const FlightDetailsPage: React.FC = () => {
  const { stopId } = useParams<{ stopId: string }>();
  const { activeTrip, currentMember, currentRole, updateItineraryStop, showToast } = useTroupe();
  const [brightenScreen, setBrightenScreen] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [showCheckinProModal, setShowCheckinProModal] = useState(false);
  const [bookingDrafts, setBookingDrafts] = useState<FlightBookingGroup[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const stop = activeTrip.itinerary.find((s) => s.id === stopId);

  const dayTabs = useMemo(
    () => generateTripDays(activeTrip.startDate, activeTrip.endDate),
    [activeTrip.startDate, activeTrip.endDate]
  );

  if (!stop) {
    return (
      <AppShell backTo="/itinerary" pageTitle="Flight details">
        <div className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-xl text-center flex flex-col gap-sm">
          <p className="font-body text-body-md text-on-surface-variant">
            This flight could not be found in the itinerary.
          </p>
        </div>
      </AppShell>
    );
  }

  const meta = getFlightParsedMeta(stop, currentMember.id);
  const displayBookingRef = getMemberBookingRef(stop, currentMember.id);
  const travelerIds = getSameBookingTravelerIds(
    stop,
    currentMember.id,
    activeTrip.members.map((m) => m.id)
  );
  const travelersOnFlight = activeTrip.members.filter((m) => travelerIds.includes(m.id));
  const dayTab = dayTabs.find((d) => d.key === stop.dayKey);
  const dateLabel = dayTab?.dateLabel
    ? `${dayTab.label}`
    : stop.dayLabel || 'Trip day';
  const startTarget = getStopTargetDate(
    activeTrip.startDate,
    stop.dayKey,
    meta.departureTime
  );
  const boardsLabel = formatBoardsInLabel(startTarget, nowMs);

  const uploadedQr = stop.memberQrCodes?.[currentMember.id];
  const mutedIds = stop.mutedReminders?.[currentMember.id] ?? [];
  const reminders = getFlightReminders(activeTrip.startDate, stop, currentMember.id);

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateItineraryStop(stop.id, {
          memberQrCodes: {
            ...(stop.memberQrCodes ?? {}),
            [currentMember.id]: reader.result,
          },
        });
        showToast('Boarding pass QR saved');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveQr = () => {
    const next = { ...(stop.memberQrCodes ?? {}) };
    delete next[currentMember.id];
    updateItineraryStop(stop.id, { memberQrCodes: next });
    setBrightenScreen(false);
    showToast('Boarding pass QR removed');
  };

  const handleToggleReminder = (reminderId: string) => {
    const isMuted = mutedIds.includes(reminderId);
    const nextMuted = isMuted
      ? mutedIds.filter((id) => id !== reminderId)
      : [...mutedIds, reminderId];
    updateItineraryStop(stop.id, {
      mutedReminders: {
        ...(stop.mutedReminders ?? {}),
        [currentMember.id]: nextMuted,
      },
    });
  };

  return (
    <AppShell backTo="/itinerary" pageTitle="Flight details">
      {/* 1. Header: Route, Flight Number, Date, and Boarding Countdown */}
      <section className="rounded-[32px] bg-white/75 backdrop-blur-xl border border-white/70 text-[#1E3044] p-lg flex flex-col gap-md shadow-glass">
        <div className="flex items-start justify-between gap-md">
          <div className="flex flex-col gap-[2px]">
            <div className="flex items-center gap-xs">
              <span
                className="material-symbols-outlined text-[18px] text-[#3B719F]"
                aria-hidden="true"
              >
                flight
              </span>
              <span className="font-label text-label-md text-[#1E3044]/75">
                {meta.airlineHeader}
              </span>
            </div>
            <h1 className="font-headline text-[26px] font-bold tracking-tight leading-tight mt-[2px]">
              {meta.fromCode} → {meta.toCode}
            </h1>
            <p className="font-body text-body-sm text-[#1E3044]/75">
              {dateLabel} · {meta.departureTime}
              {meta.arrivalTime ? ` – ${meta.arrivalTime}` : ''}
            </p>
          </div>

          <span className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-white/60 border border-[#1E3044]/15 font-label text-label-sm text-[#1E3044] shrink-0">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              schedule
            </span>
            <span>{boardsLabel}</span>
          </span>
        </div>

        {/* Route summary bar */}
        <div className="flex items-center justify-between gap-sm pt-sm border-t border-[#1E3044]/15 text-[12px] text-[#1E3044]/75">
          <span>{meta.fromCity || meta.fromCode}</span>
          <span className="font-label font-medium text-[#3B719F]">
            {meta.durationLabel} · {meta.stopType}
          </span>
          <span>{meta.toCity || meta.toCode}</span>
        </div>

        {/* Terminal, Gate, Seat, Baggage */}
        <div className="grid grid-cols-4 gap-md pt-sm border-t border-[#1E3044]/15 items-start">
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-[#1E3044]/65 whitespace-nowrap">
              Terminal
            </span>
            <span
              className={`font-body text-[14px] font-semibold ${
                meta.terminal ? 'text-[#1E3044]' : 'text-[#1E3044]/65 font-normal text-[12px]'
              }`}
            >
              {meta.terminal || 'Not set'}
            </span>
          </div>
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-[#1E3044]/65 whitespace-nowrap">
              Gate
            </span>
            <span
              className={`font-body text-[14px] font-semibold ${
                meta.gate ? 'text-[#1E3044]' : 'text-[#1E3044]/65 font-normal text-[12px]'
              }`}
            >
              {meta.gate || 'Not set'}
            </span>
          </div>
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-[#1E3044]/65 whitespace-nowrap">
              Seat
            </span>
            <span
              className={`font-body text-[14px] font-semibold ${
                meta.seat ? 'text-[#1E3044]' : 'text-[#1E3044]/65 font-normal text-[12px]'
              }`}
            >
              {meta.seat || 'Not set'}
            </span>
          </div>
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-[#1E3044]/65 whitespace-nowrap">
              Baggage
            </span>
            <span
              className={`font-body text-[14px] font-semibold ${
                meta.baggage ? 'text-[#1E3044]' : 'text-[#1E3044]/65 font-normal text-[12px]'
              }`}
            >
              {meta.baggage || 'Not set'}
            </span>
          </div>
        </div>
        {!meta.terminal && !meta.gate && !meta.seat && !meta.baggage && (
          <p className="font-body text-[11px] text-[#1E3044]/70 -mt-xs">
            No terminal, gate, seat, or baggage details yet.
          </p>
        )}
      </section>

      {/* 2. Large QR Section */}
      <section
        className={`rounded-[32px] backdrop-blur-xl border p-lg flex flex-col items-center gap-md transition-all text-white ${
          brightenScreen
            ? 'bg-white/25 border-white ring-4 ring-white/30 shadow-lg'
            : 'bg-[#1B2D42]/60 border-white/30 shadow-glass'
        }`}
      >
        <div className="w-full flex items-center justify-between gap-sm">
          <div className="flex items-center gap-sm">
            <Avatar
              name={currentMember.name}
              role={currentMember.role}
              avatarUrl={currentMember.avatarUrl}
              emoji={currentMember.emoji}
              size="sm"
              showRoleBadge={false}
            />
            <div className="flex flex-col">
              <h2 className="font-headline text-title-md text-white">
                Boarding pass QR
              </h2>
              <span className="font-body text-body-sm text-white/75">
                {currentMember.name}&apos;s unique pass
              </span>
            </div>
          </div>

          {uploadedQr && (
            <button
              type="button"
              onClick={() => setBrightenScreen((prev) => !prev)}
              className={`inline-flex items-center gap-xs min-h-[38px] px-md py-xs rounded-full font-label text-label-sm border transition-colors ${
                brightenScreen
                  ? 'bg-white text-[#2F4358] border-white font-semibold'
                  : 'bg-white/20 text-white border-white/30 hover:bg-white/30'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {brightenScreen ? 'brightness_high' : 'light_mode'}
              </span>
              <span>{brightenScreen ? 'Screen brightened' : 'Brighten screen'}</span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleQrUpload}
          className="hidden"
        />

        {uploadedQr ? (
          <div className="w-full flex flex-col items-center gap-md">
            <div
              className={`rounded-2xl p-md border flex items-center justify-center bg-white ${
                brightenScreen
                  ? 'border-white shadow-xl scale-[1.03]'
                  : 'border-white/40'
              } transition-transform`}
            >
              <img
                src={uploadedQr}
                alt="Uploaded boarding pass QR code"
                className="w-[210px] h-[210px] object-contain rounded-md"
              />
            </div>
            <div className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-xs min-h-[38px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  upload
                </span>
                <span>Replace QR</span>
              </button>
              <button
                type="button"
                onClick={handleRemoveQr}
                className="inline-flex items-center gap-xs min-h-[38px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-[#FCA5A5] hover:bg-[#E85D4A]/25"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  delete
                </span>
                <span>Remove</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full rounded-[24px] border border-dashed border-white/40 bg-white/10 p-lg flex flex-col items-center gap-sm text-center">
            <span
              className="inline-flex items-center justify-center w-[48px] h-[48px] rounded-full bg-white/20 text-white border border-white/30"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[24px]">
                qr_code_2
              </span>
            </span>
            <p className="font-body text-body-sm text-white/80 max-w-[260px]">
              Upload your boarding pass screenshot or QR code for quick gate access.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-xs min-h-[44px] px-lg rounded-full bg-white text-[#2F4358] font-label text-label-md font-semibold hover:bg-white/90 transition-opacity mt-xs"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_photo_alternate
              </span>
              <span>Add your boarding pass QR</span>
            </button>
          </div>
        )}
      </section>

      {/* 3. Flight Details & Members on the Same Flight */}
      <section className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md text-white shadow-glass">
        <div className="flex items-center justify-between gap-sm">
          <h2 className="font-headline text-title-md text-white">Flight details</h2>
          {currentRole === 'admin' && !isEditingDetails && (
            <button
              type="button"
              onClick={() => {
                setBookingDrafts(
                  stop.flightBookings && stop.flightBookings.length > 0
                    ? stop.flightBookings
                        .slice(0, 5)
                        .map((b) => ({ ...b, memberIds: [...b.memberIds] }))
                    : [
                        {
                          bookingRef: stop.bookingRef ?? '',
                          memberIds: activeTrip.members.map((m) => m.id),
                        },
                      ]
                );
                setIsEditingDetails(true);
              }}
              className="inline-flex items-center gap-[4px] px-sm py-[4px] rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25"
            >
              <span className="material-symbols-outlined text-[14px]">edit</span>
              <span>Edit</span>
            </button>
          )}
        </div>

        {isEditingDetails ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const normalizedBookings = bookingDrafts
                .slice(0, 5)
                .map((b) => ({
                  ...b,
                  bookingRef: b.bookingRef.trim().toUpperCase(),
                  memberIds: b.memberIds,
                }))
                .filter((b) => b.bookingRef || b.memberIds.length > 0);
              updateItineraryStop(stop.id, {
                bookingRef: normalizedBookings.find((b) => b.bookingRef)?.bookingRef || undefined,
                flightBookings: normalizedBookings.length > 0 ? normalizedBookings : undefined,
              });
              setIsEditingDetails(false);
              showToast('Flight details updated');
            }}
            className="flex flex-col gap-md"
          >
            {/* Booking References (Max 5) */}
            <div className="flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <span className="font-label text-[11px] uppercase tracking-wider text-white/70">
                  Booking References ({bookingDrafts.length}/5)
                </span>
                {bookingDrafts.length < 5 && (
                  <button
                    type="button"
                    onClick={() =>
                      setBookingDrafts((prev) => [
                        ...prev,
                        { bookingRef: '', memberIds: [] },
                      ])
                    }
                    className="inline-flex items-center gap-[3px] px-sm py-[3px] rounded-full bg-white/20 border border-white/30 text-white font-label text-[11px] hover:bg-white/30"
                  >
                    <span className="material-symbols-outlined text-[14px]">add</span>
                    <span>Add reference</span>
                  </button>
                )}
              </div>

              {bookingDrafts.map((booking, bIdx) => (
                <div
                  key={`fd-ref-${bIdx}`}
                  className="rounded-2xl bg-white/10 border border-white/25 p-sm flex flex-col gap-xs"
                >
                  <div className="flex items-center gap-xs">
                    <input
                      type="text"
                      value={booking.bookingRef}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBookingDrafts((prev) =>
                          prev.map((item, i) =>
                            i === bIdx ? { ...item, bookingRef: val } : item
                          )
                        );
                      }}
                      placeholder={`Reference #${bIdx + 1} (e.g. K9R4TX)`}
                      className="flex-1 min-h-[38px] px-md rounded-full bg-white/15 border border-white/25 text-white placeholder:text-white/50 font-mono text-mono-sm uppercase focus:border-white focus:ring-2 focus:ring-white/40 focus:outline-none"
                    />
                    {bookingDrafts.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove booking reference"
                        onClick={() =>
                          setBookingDrafts((prev) => prev.filter((_, i) => i !== bIdx))
                        }
                        className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-full text-white/70 hover:text-[#FCA5A5] hover:bg-[#E85D4A]/20"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-[4px]">
                    <span className="font-label text-[11px] text-white/75">
                      Select travelers
                    </span>
                    <div className="flex flex-wrap gap-[6px]">
                      {activeTrip.members.map((m) => {
                        const selected = booking.memberIds.includes(m.id);
                        return (
                          <button
                            key={`fd-ref-${bIdx}-${m.id}`}
                            type="button"
                            onClick={() =>
                              setBookingDrafts((prev) =>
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
                                ? 'bg-white text-[#2F4358] border-white font-semibold'
                                : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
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
            <div className="flex items-center gap-sm pt-xs">
              <button
                type="submit"
                className="min-h-[38px] px-lg rounded-full bg-white text-[#2F4358] font-label text-label-sm font-semibold hover:bg-white/90"
              >
                Save details
              </button>
              <button
                type="button"
                onClick={() => setIsEditingDetails(false)}
                className="min-h-[38px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-col gap-[2px]">
              <span className="font-label text-[10px] uppercase tracking-wider text-white/80 whitespace-nowrap">
                Booking Reference
              </span>
              <span className="font-body text-[16px] font-bold tracking-wider text-white">
                {displayBookingRef || 'Not set'}
              </span>
            </div>
          </>
        )}

        {currentRole === 'admin' ? (
          <div className="pt-sm border-t border-white/20 flex flex-col gap-sm">
            <span className="font-label text-label-sm text-white/75">
              Booking references &amp; travelers ({meta.flightNumber})
            </span>
            <div className="flex flex-col gap-xs">
              {getAdminGroupedBookingsForFlight(
                activeTrip.itinerary,
                stop,
                activeTrip.members.map((m) => m.id)
              ).map((group, gIdx) => {
                const groupMembers = activeTrip.members.filter((m) =>
                  group.memberIds.includes(m.id)
                );
                return (
                  <div
                    key={`adm-grp-${gIdx}-${group.bookingRef}`}
                    className="rounded-2xl bg-white/10 border border-white/25 px-md py-sm flex flex-wrap items-center justify-between gap-sm"
                  >
                    <span className="font-mono text-[12px] font-bold tracking-wider text-white bg-white/20 border border-white/25 px-sm py-[2px] rounded-full">
                      {group.bookingRef}
                    </span>
                    <div className="flex flex-wrap items-center gap-xs">
                      {groupMembers.map((m) => (
                        <div
                          key={`adm-grp-${gIdx}-${m.id}`}
                          className="inline-flex items-center gap-xs px-sm py-[3px] rounded-full bg-white/15 border border-white/25"
                        >
                          <Avatar
                            name={m.name}
                            role={m.role}
                            avatarUrl={m.avatarUrl}
                            emoji={m.emoji}
                            size="xs"
                            showRoleBadge={false}
                          />
                          <span className="font-body text-[12px] text-white">
                            {m.name.split(' ')[0]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="pt-sm border-t border-white/20 flex flex-col gap-sm">
            <span className="font-label text-label-sm text-white/75">
              Travelling with ({travelersOnFlight.length})
            </span>
            <div className="flex flex-wrap items-center gap-sm">
              {travelersOnFlight.map((m) => (
                <div
                  key={m.id}
                  className="inline-flex items-center gap-xs px-sm py-[4px] rounded-full bg-white/15 border border-white/25"
                >
                  <Avatar
                    name={m.name}
                    role={m.role}
                    avatarUrl={m.avatarUrl}
                    emoji={m.emoji}
                    size="xs"
                    showRoleBadge={false}
                  />
                  <span className="font-body text-[12px] text-white">
                    {m.name.split(' ')[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. Reminders List */}
      <section className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md text-white shadow-glass">
        <div className="flex items-center justify-between gap-sm">
          <h2 className="font-headline text-title-md text-white">Flight reminders</h2>
          <span className="font-body text-[12px] text-white/70">
            Core alerts stay active
          </span>
        </div>

        <div className="flex flex-col divide-y divide-white/15">
          {reminders.map((rem) => {
            const isMuted = !rem.core && mutedIds.includes(rem.id);
            const isCheckinOpens = rem.id === 'checkin';
            return (
              <div
                key={rem.id}
                onClick={isCheckinOpens ? () => setShowCheckinProModal(true) : undefined}
                role={isCheckinOpens ? 'button' : undefined}
                tabIndex={isCheckinOpens ? 0 : undefined}
                onKeyDown={
                  isCheckinOpens
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setShowCheckinProModal(true);
                        }
                      }
                    : undefined
                }
                className={`py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md ${
                  isCheckinOpens ? 'cursor-pointer hover:bg-white/10 -mx-sm px-sm rounded-2xl transition-colors' : ''
                }`}
              >
                <div className="flex items-center gap-sm min-w-0">
                  <span
                    className={`inline-flex items-center justify-center w-[34px] h-[34px] rounded-full shrink-0 border ${
                      isMuted
                        ? 'bg-white/10 border-white/15 text-white/40'
                        : 'bg-[#F07A3A]/20 border-[#F07A3A]/50 text-[#F07A3A]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {isMuted ? 'notifications_off' : 'notifications_active'}
                    </span>
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-body text-body-md font-medium ${
                        isMuted ? 'text-white/50 line-through' : 'text-white'
                      }`}
                    >
                      {rem.label}
                    </span>
                    <span className="font-body text-[12px] text-white/70 tabular-nums">
                      {rem.timeLabel}
                    </span>
                  </div>
                </div>

                {rem.core ? (
                  <span
                    title="Core reminder cannot be muted"
                    className="inline-flex items-center gap-[4px] px-sm py-[4px] rounded-full bg-white/15 border border-white/25 text-white/80 font-label text-[11px] shrink-0"
                  >
                    <span className="material-symbols-outlined text-[13px] icon-filled" aria-hidden="true">
                      lock
                    </span>
                    <span>Core</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!isMuted}
                    aria-label={`Toggle ${rem.label} reminder`}
                    onClick={() => handleToggleReminder(rem.id)}
                    className={`relative inline-flex h-[26px] w-[46px] shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      !isMuted ? 'bg-[#F07A3A]' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-[22px] w-[22px] transform rounded-full bg-white shadow-sm transition duration-200 ${
                        !isMuted ? 'translate-x-[20px]' : 'translate-x-0'
                      }`}
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Available Offline Indicator */}
      <div className="rounded-full bg-[#1B2D42]/60 backdrop-blur-md border border-white/30 px-lg py-sm flex items-center justify-center gap-xs text-white">
        <span className="material-symbols-outlined text-[17px] icon-filled text-[#86EFAC]" aria-hidden="true">
          offline_pin
        </span>
        <span className="font-label text-label-sm">
          Available offline · Saved to this device
        </span>
      </div>

      {showCheckinProModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1B2B3B]/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowCheckinProModal(false)}
        >
          <div
            className="w-full max-w-[360px] rounded-[32px] bg-[#2B3F54]/95 backdrop-blur-2xl border border-white/30 p-6 shadow-xl flex flex-col gap-4 text-center text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#F07A3A]/20 border border-[#F07A3A]/50 flex items-center justify-center text-[#F07A3A]">
              <span className="material-symbols-outlined text-[26px] icon-filled" aria-hidden="true">
                workspace_premium
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="inline-block mx-auto px-3 py-0.5 rounded-full bg-[#F07A3A] text-white font-label text-[11px] font-bold uppercase tracking-wider">
                Troupe Pro · In Progress
              </span>
              <h3 className="font-headline text-[20px] font-bold text-white">
                Check-in Open Alerts
              </h3>
              <p className="font-body text-[14px] leading-relaxed text-white/80">
                This functionality is currently in progress and will be part of the paid{' '}
                <strong>Troupe Pro</strong> version — automatic check-in reminders and live
                airline alerts for your whole group.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCheckinProModal(false)}
              className="w-full min-h-[46px] rounded-full bg-white text-[#2F4358] font-label text-[15px] font-semibold hover:bg-white/90 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
};
