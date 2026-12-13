import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';
import { generateTripDays } from '../lib/dateUtils';
import { deriveLinkedStays, getHotelReminders, type RoomAssignment } from '../lib/stayUtils';

export const HotelDetailsPage: React.FC = () => {
  const { stayId } = useParams<{ stayId: string }>();
  const navigate = useNavigate();
  const { activeTrip, currentMember, currentRole, updateItineraryStop, showToast } = useTroupe();
  const [isEditingRooms, setIsEditingRooms] = useState(false);
  const [roomDrafts, setRoomDrafts] = useState<RoomAssignment[]>([]);

  const dayTabs = useMemo(
    () => generateTripDays(activeTrip.startDate, activeTrip.endDate),
    [activeTrip.startDate, activeTrip.endDate]
  );

  const stays = useMemo(
    () => deriveLinkedStays(activeTrip.itinerary, dayTabs),
    [activeTrip.itinerary, dayTabs]
  );

  const stay = stays.find((s) => s.stayId === stayId);

  if (!stay) {
    return (
      <AppShell backTo="/itinerary" pageTitle="Hotel details">
        <div className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-xl text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            This hotel stay could not be found.
          </p>
        </div>
      </AppShell>
    );
  }

  const primaryStop = stay.checkInStop ?? stay.checkOutStop;
  const mutedIds = primaryStop?.mutedReminders?.[currentMember.id] ?? [];
  const reminders = getHotelReminders(activeTrip.startDate, stay);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${stay.hotelName} ${stay.hotelAddress}`
  )}`;

  const handleToggleReminder = (reminderId: string) => {
    if (!primaryStop) return;
    const isMuted = mutedIds.includes(reminderId);
    const nextMuted = isMuted
      ? mutedIds.filter((id) => id !== reminderId)
      : [...mutedIds, reminderId];
    updateItineraryStop(primaryStop.id, {
      mutedReminders: {
        ...(primaryStop.mutedReminders ?? {}),
        [currentMember.id]: nextMuted,
      },
    });
  };

  return (
    <AppShell backTo="/itinerary" pageTitle="Hotel stay">
      {/* 1. Header: Hotel Name, Dates, and Nights */}
      <section className="rounded-[32px] bg-[#473152]/70 backdrop-blur-xl border border-[#E2B8DA]/40 overflow-hidden text-white shadow-glass">
        <div className="bg-[#684478]/70 border-b border-white/20 px-lg py-sm flex items-center justify-between gap-sm">
          <div className="flex items-center gap-xs">
            <span className="material-symbols-outlined text-[18px] text-white" aria-hidden="true">
              hotel
            </span>
            <span className="font-label text-label-md font-semibold text-white">
              {stay.totalNights} {stay.totalNights === 1 ? 'night' : 'nights'} ·{' '}
              {'★'.repeat(Math.min(5, Math.max(1, stay.starRating)))}
            </span>
          </div>
          <span className="material-symbols-outlined text-[18px] text-white/85" aria-hidden="true">
            contactless
          </span>
        </div>

        <div className="p-lg flex flex-col gap-md">
          <div className="flex flex-col gap-[2px]">
            <h1 className="font-headline text-headline-sm text-white leading-tight">
              {stay.hotelName}
            </h1>
            <p className="font-body text-body-sm text-white/80">
              {stay.checkInDateLabel} – {stay.checkOutDateLabel} · {stay.totalNights}{' '}
              {stay.totalNights === 1 ? 'night' : 'nights'}
            </p>
          </div>

          <div className="relative grid grid-cols-2 gap-sm pt-sm border-t border-white/20">
            <button
              type="button"
              onClick={() =>
                navigate(
                  stay.checkInStop
                    ? `/itinerary?day=${stay.checkInStop.dayKey}&focus=${stay.checkInStop.id}`
                    : '/itinerary'
                )
              }
              className="rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 p-md text-left flex flex-col gap-[2px] transition-colors"
            >
              <span className="font-label text-[10px] uppercase tracking-wider text-white/65">
                Check-in
              </span>
              <span className="font-body text-[14px] font-semibold text-white">
                {stay.checkInDateLabel}
              </span>
              <span className="font-body text-[12px] text-white/75">
                from {stay.checkInStop?.timeLabel ?? '2:00 PM'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                navigate(
                  stay.checkOutStop
                    ? `/itinerary?day=${stay.checkOutStop.dayKey}&focus=${stay.checkOutStop.id}`
                    : '/itinerary'
                )
              }
              className="rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 p-md text-left flex flex-col gap-[2px] transition-colors"
            >
              <span className="font-label text-[10px] uppercase tracking-wider text-white/65">
                Check-out
              </span>
              <span className="font-body text-[14px] font-semibold text-white">
                {stay.checkOutDateLabel}
              </span>
              <span className="font-body text-[12px] text-white/75">
                until {stay.checkOutStop?.timeLabel ?? '12:00 PM'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Room List with Who Is in Each Room */}
      <section className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md text-white shadow-glass">
        <div className="flex items-center justify-between gap-sm">
          <h2 className="font-headline text-title-md text-white">
            {currentRole === 'admin'
              ? `Rooms (${stay.roomAssignments.length > 0 ? stay.roomAssignments.length : stay.roomList.length})`
              : 'Your room assignment:'}
          </h2>
          {currentRole === 'admin' && !isEditingRooms && (
            <button
              type="button"
              onClick={() => {
                const initial: RoomAssignment[] =
                  stay.roomAssignments.length > 0
                    ? stay.roomAssignments.map((r) => ({
                        roomName: r.roomName,
                        memberIds: [...r.memberIds],
                      }))
                    : stay.roomList.map((name) => ({ roomName: name, memberIds: [] }));
                setRoomDrafts(
                  initial.length > 0 ? initial : [{ roomName: 'Room 1', memberIds: [] }]
                );
                setIsEditingRooms(true);
              }}
              className="inline-flex items-center gap-[4px] px-sm py-[4px] rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25 transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">edit</span>
              <span>Edit rooms</span>
            </button>
          )}
        </div>

        {isEditingRooms ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleaned = roomDrafts
                .map((r, idx) => ({
                  roomName: r.roomName.trim() || `Room ${idx + 1}`,
                  memberIds: r.memberIds,
                }))
                .filter((r) => r.roomName);
              const nextRoomList = cleaned.map((r) => r.roomName);
              if (stay.checkInStop) {
                updateItineraryStop(stay.checkInStop.id, {
                  roomAssignments: cleaned,
                  roomList: nextRoomList,
                });
              }
              if (stay.checkOutStop) {
                updateItineraryStop(stay.checkOutStop.id, {
                  roomAssignments: cleaned,
                  roomList: nextRoomList,
                });
              }
              setIsEditingRooms(false);
              showToast('Room assignments updated');
            }}
            className="flex flex-col gap-sm"
          >
            {roomDrafts.map((room, rIdx) => (
              <div
                key={`room-edit-${rIdx}`}
                className="rounded-2xl bg-[#473152]/50 border border-[#E2B8DA]/30 p-md flex flex-col gap-sm"
              >
                <div className="flex items-center gap-xs">
                  <input
                    type="text"
                    required
                    value={room.roomName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRoomDrafts((prev) =>
                        prev.map((item, i) => (i === rIdx ? { ...item, roomName: val } : item))
                      );
                    }}
                    placeholder="e.g. Room 204"
                    className="flex-1 min-h-[40px] px-md rounded-full bg-white/15 border border-white/25 text-body-sm font-medium text-white placeholder:text-white/50 focus:border-white focus:ring-2 focus:ring-white/40 focus:outline-none"
                  />
                  {roomDrafts.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove room"
                      onClick={() =>
                        setRoomDrafts((prev) => prev.filter((_, i) => i !== rIdx))
                      }
                      className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-full text-white/70 hover:text-[#FCA5A5] hover:bg-[#E85D4A]/20"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-[4px]">
                  <span className="font-label text-[11px] text-white/75">
                    Select travelers for this room
                  </span>
                  <div className="flex flex-wrap gap-[6px]">
                    {activeTrip.members.map((m) => {
                      const selected = room.memberIds.includes(m.id);
                      return (
                        <button
                          key={`rm-${rIdx}-${m.id}`}
                          type="button"
                          onClick={() =>
                            setRoomDrafts((prev) =>
                              prev.map((item, i) => {
                                if (i !== rIdx) return item;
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

            <button
              type="button"
              onClick={() =>
                setRoomDrafts((prev) => [
                  ...prev,
                  { roomName: `Room ${prev.length + 1}`, memberIds: [] },
                ])
              }
              className="self-start inline-flex items-center gap-xs px-md py-[6px] rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              <span>Add room</span>
            </button>

            <div className="flex items-center gap-sm pt-xs">
              <button
                type="submit"
                className="min-h-[40px] px-lg rounded-full bg-white text-[#2F4358] font-label text-label-sm font-semibold hover:bg-white/90"
              >
                Save rooms
              </button>
              <button
                type="button"
                onClick={() => setIsEditingRooms(false)}
                className="min-h-[40px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : stay.roomAssignments.length > 0 ? (
          (() => {
            const visibleRooms =
              currentRole === 'admin'
                ? stay.roomAssignments
                : stay.roomAssignments.filter((r) => r.memberIds.includes(currentMember.id));
            if (visibleRooms.length === 0) {
              return (
                <p className="font-body text-body-sm text-white/75">
                  No room assigned to you yet.
                </p>
              );
            }
            return (
              <div className="flex flex-col gap-sm">
                {visibleRooms.map((room) => {
              const roomMembers = activeTrip.members.filter((m) =>
                room.memberIds.includes(m.id)
              );
              return (
                <div
                  key={room.roomName}
                  className="rounded-2xl bg-[#473152]/50 border border-[#E2B8DA]/30 p-md flex flex-col gap-sm"
                >
                  <div className="flex items-center gap-xs">
                    <span
                      className="material-symbols-outlined text-[18px] text-[#E5B8DA]"
                      aria-hidden="true"
                    >
                      door_front
                    </span>
                    <span className="font-label text-label-md font-semibold text-white">
                      {room.roomName}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-xs">
                    {roomMembers.map((m) => (
                      <div
                        key={`${room.roomName}-${m.id}`}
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
              );
            })}
              </div>
            );
          })()
        ) : (
          <ul className="flex flex-col gap-xs">
            {stay.roomList.map((room, idx) => (
              <li
                key={`room-${idx}`}
                className="flex items-center gap-sm rounded-2xl bg-[#473152]/50 border border-[#E2B8DA]/30 px-md py-sm"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-[#E5B8DA]"
                  aria-hidden="true"
                >
                  door_front
                </span>
                <span className="font-body text-body-md text-white">{room}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Confirmation Number, Address, Directions Button, Hotel Phone & Call Button */}
      <section className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md text-white shadow-glass">
        <h2 className="font-headline text-title-md text-white">Reservation &amp; contact</h2>

        <div className="flex items-center justify-between gap-sm">
          <div className="flex flex-col">
            <span className="font-label text-[10px] uppercase tracking-wider text-white/80">
              Confirmation number
            </span>
            <span className="font-mono text-[15px] font-bold text-white">
              {stay.confirmationNumber}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(stay.confirmationNumber);
              showToast('Confirmation number copied');
            }}
            className="inline-flex items-center gap-xs min-h-[38px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">content_copy</span>
            <span>Copy</span>
          </button>
        </div>

        <div className="pt-sm border-t border-white/20 flex items-center justify-between gap-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-white/80">
              Address
            </span>
            <span className="font-body text-body-sm text-white truncate">
              {stay.hotelAddress}
            </span>
          </div>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-xs min-h-[38px] px-md rounded-full bg-white/15 border border-white/30 font-label text-label-sm text-white hover:bg-white/25 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[15px] text-[#E5B8DA]">
              directions
            </span>
            <span>Directions</span>
          </a>
        </div>

        <div className="pt-sm border-t border-white/20 flex items-center justify-between gap-sm">
          <div className="flex flex-col min-w-0">
            <span className="font-label text-[10px] uppercase tracking-wider text-white/80">
              Hotel phone
            </span>
            <span className="font-body text-body-sm font-medium text-white tabular-nums">
              {stay.hotelPhone}
            </span>
          </div>
          <a
            href={`tel:${stay.hotelPhone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-xs min-h-[38px] px-md rounded-full bg-white text-[#2F4358] font-label text-label-sm font-semibold hover:bg-white/90 transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]">call</span>
            <span>Call</span>
          </a>
        </div>
      </section>

      {/* 4. Reminders List */}
      <section className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md text-white shadow-glass">
        <div className="flex items-center justify-between gap-sm">
          <h2 className="font-headline text-title-md text-white">Stay reminders</h2>
          <span className="font-body text-[12px] text-white/70">
            Core alerts stay active
          </span>
        </div>

        <div className="flex flex-col divide-y divide-white/15">
          {reminders.map((rem) => {
            const isMuted = !rem.core && mutedIds.includes(rem.id);
            return (
              <div
                key={rem.id}
                className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md"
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
                        isMuted ? 'text-white/65 line-through' : 'text-white'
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
    </AppShell>
  );
};
