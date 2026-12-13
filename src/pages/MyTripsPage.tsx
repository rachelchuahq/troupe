import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';
import { formatCountdownLabel } from '../lib/dateUtils';

export const MyTripsPage: React.FC = () => {
  const { trips, activeTripId, setActiveTripId, joinTripByCode, deleteTrip, showToast } = useTroupe();
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleOpenTrip = (id: string) => {
    setActiveTripId(id);
    navigate('/trip');
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    const match = await joinTripByCode(cleaned);
    if (match) {
      showToast(`Joined ${match.title}`);
      navigate('/trip');
    } else {
      showToast(`Invite code "${cleaned}" not found`);
    }
  };

  if (trips.length === 0) {
    return (
      <AppShell hideBottomNav pageTitle="Get started">
        <section className="flex flex-col gap-xs pt-md">
          <h1 className="font-headline text-display-lg-mobile text-on-surface">
            Where to next?
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Have a trip code from a friend, or create a trip to get started.
          </p>
        </section>

        {/* Have a trip code? */}
        <form
          onSubmit={handleJoinByCode}
          className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-md"
        >
          <div className="flex flex-col gap-xs">
            <h2 className="font-headline text-title-lg text-on-surface">Have a trip code?</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Enter the invite code shared by your trip host to join their group.
            </p>
          </div>
          <div className="flex items-center gap-sm">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter trip code"
              className="flex-1 min-h-[48px] px-md py-sm rounded-full bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-sm uppercase placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center min-h-[48px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container transition-colors"
            >
              <span className="text-label-lg">Join trip</span>
            </button>
          </div>
        </form>

        {/* Create a trip */}
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <h2 className="font-headline text-title-lg text-on-surface">
              Create a trip to get started
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Set up your destination, dates, and invite your crew as the trip Admin.
            </p>
          </div>
          <Link
            to="/trips/new"
            className="w-full inline-flex items-center justify-center gap-xs min-h-[48px] px-xl py-md rounded-md bg-surface-container-low border border-outline-variant text-primary font-label hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span className="text-label-lg">Create a trip</span>
          </Link>
        </article>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Page Header */}
      <section className="flex items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">My trips</h1>
          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
            {trips.length} active {trips.length === 1 ? 'trip' : 'trips'}
          </p>
        </div>
        <Link
          to="/trips/new"
          className="inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-full bg-white text-[#2F4358] font-label font-semibold shrink-0 hover:bg-white/90 active:scale-[0.98] transition-all duration-state-change ease-state-change shadow-sm"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span className="text-label-lg">New trip</span>
        </Link>
      </section>

      {/* Join by Invite Code */}
      <form
        onSubmit={handleJoinByCode}
        className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md shadow-glass"
      >
        <div className="flex flex-col gap-xs">
          <h2 className="font-body text-title-md text-white">Join with invite code</h2>
          <p className="font-body text-body-sm text-white/75">
            Enter a code shared by your trip host.
          </p>
        </div>
        <div className="flex items-center gap-sm">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Enter invite code"
            className="flex-1 min-h-[44px] px-md py-sm rounded-full bg-white/14 border border-white/25 text-white font-mono text-mono-sm uppercase placeholder:text-white/55 focus:border-white focus:ring-2 focus:ring-white/40 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-white/18 text-white border border-white/30 font-label font-medium hover:bg-white/28 transition-colors"
          >
            <span className="text-label-lg">Join</span>
          </button>
        </div>
      </form>

      {/* Trips List */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg text-white">Upcoming</h2>
        {trips.length === 0 ? (
          <div className="rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border border-white/30 p-xl text-center flex flex-col items-center gap-md shadow-glass">
            <p className="font-body text-body-md text-white/75">
              No trips yet. Create your first group trip to get started.
            </p>
            <Link
              to="/trips/new"
              className="inline-flex items-center justify-center min-h-[44px] px-lg rounded-full bg-white text-[#2F4358] font-label text-label-lg font-semibold hover:bg-white/90 transition-colors"
            >
              Create a trip
            </Link>
          </div>
        ) : (
        trips.map((trip) => {
          const isCurrent = trip.id === activeTripId;
          const isConfirming = confirmDeleteId === trip.id;
          return (
            <article
              key={trip.id}
              onClick={() => {
                if (!isConfirming) handleOpenTrip(trip.id);
              }}
              className={`relative rounded-[32px] bg-[#1B2D42]/60 backdrop-blur-xl border overflow-hidden flex flex-col transition-all duration-state-change shadow-glass ${
                isConfirming ? 'cursor-default' : 'cursor-pointer hover:bg-[#1B2D42]/72'
              } ${
                isCurrent ? 'border-white ring-1 ring-white/60' : 'border-white/30'
              }`}
            >
              {/* Card Content (blurred when delete confirmation is active) */}
              <div
                className={`flex flex-col transition-all duration-surface-enter ${
                  isConfirming ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                }`}
              >
                <div className="relative w-full h-[148px] overflow-hidden">
                  <img
                    src={trip.coverImageUrl}
                    alt={trip.title}
                    className="w-full h-full object-cover"
                    style={{
                      WebkitMaskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 100%)',
                      maskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 100%)',
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Delete ${trip.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteId(trip.id);
                    }}
                    className="absolute top-sm right-sm inline-flex items-center justify-center w-[36px] h-[36px] rounded-full bg-[#2B3F54]/70 backdrop-blur-md text-white/90 border border-white/30 hover:bg-[#E85D4A] hover:text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
                <div className="p-lg -mt-md relative z-10 flex flex-col gap-md">
                  <div className="flex items-start justify-between gap-md">
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center gap-sm">
                        <StatusChip
                          status={trip.status === 'confirmed' ? 'confirmed' : 'planning'}
                        />
                        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatCountdownLabel(trip.startDate, trip.endDate, trip.daysLeft)}
                        </span>
                      </div>
                      <h3 className="font-headline text-headline-md text-on-surface">
                        {trip.title}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                        {trip.dateRange} · {trip.destination}
                      </p>
                      {trip.inviteCode && (
                        <p className="font-mono text-mono-sm text-primary">
                          Invite code: {trip.inviteCode}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-md pt-xs border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTripId(trip.id);
                        navigate('/members');
                      }}
                      className="flex items-center gap-sm rounded-md py-xs px-xs -ml-xs hover:bg-surface-container transition-colors"
                    >
                      <div className="flex items-center -space-x-2">
                        {trip.members.slice(0, 4).map((m) => (
                          <Avatar
                            key={m.id}
                            name={m.name}
                            role={m.role}
                            avatarUrl={m.avatarUrl}
                            emoji={m.emoji}
                            initials={m.initials}
                            initialsBg={m.initialsBg}
                            size="xs"
                            className="border-2 border-surface-container-lowest"
                          />
                        ))}
                      </div>
                      <span className="font-label text-label-md text-primary underline underline-offset-4 tabular-nums">
                        {trip.members.length} {trip.members.length === 1 ? 'traveler' : 'travelers'}
                      </span>
                    </button>
                    <span className="font-label text-label-md text-primary inline-flex items-center gap-xs">
                      Open
                      <span className="material-symbols-outlined text-[16px]">
                        arrow_forward
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Blurred Delete Confirmation Overlay */}
              {isConfirming && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-0 z-10 bg-[#26384C]/88 backdrop-blur-xl rounded-[32px] p-lg flex flex-col items-center justify-center text-center gap-md text-white"
                >
                  <span className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-full bg-[#E85D4A]/25 border border-[#E85D4A]/50 text-[#FCA5A5]">
                    <span className="material-symbols-outlined text-[22px]">delete</span>
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h4 className="font-headline text-title-lg text-white">
                      Are you sure to delete?
                    </h4>
                    <p className="font-body text-body-sm text-white/75">
                      &ldquo;{trip.title}&rdquo; will be removed from your list.
                    </p>
                  </div>
                  <div className="flex items-center gap-sm w-full max-w-[260px]">
                    <button
                      type="button"
                      onClick={() => {
                        deleteTrip(trip.id);
                        setConfirmDeleteId(null);
                      }}
                      className="flex-1 min-h-[44px] px-md rounded-full bg-[#E85D4A] text-white font-label text-label-lg font-semibold hover:opacity-90 transition-opacity"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="flex-1 min-h-[44px] px-md rounded-full bg-white/18 text-white border border-white/30 font-label text-label-lg hover:bg-white/26 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })
        )}
      </section>
    </AppShell>
  );
};
