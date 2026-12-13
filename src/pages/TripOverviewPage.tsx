import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';
import { COUNTRIES } from '../data/countries';
import {
  computeDaysLeft,
  formatCountdownLabel,
  generateTripDays,
  getLiveCountdown,
  getStopEndMinutes,
  getStopStartMinutes,
  getStopTargetDate,
  openDatePicker,
} from '../lib/dateUtils';
import type { Poll, StopCategory } from '../types/troupe';

const STOP_ACCENT_MAP: Record<StopCategory, { icon: string; dot: string }> = {
  wake: { icon: 'wb_sunny', dot: '#E3B93C' },
  break: { icon: 'coffee', dot: '#6FAF7B' },
  food: { icon: 'restaurant', dot: '#E39A5B' },
  flight: { icon: 'flight', dot: '#6FA3CC' },
  train: { icon: 'train', dot: '#6FA3CC' },
  bus: { icon: 'directions_bus', dot: '#6FA3CC' },
  ferry: { icon: 'directions_boat', dot: '#6FA3CC' },
  transit: { icon: 'commute', dot: '#6FA3CC' },
  must_see: { icon: 'photo_camera', dot: '#5FAFA0' },
  activity: { icon: 'photo_camera', dot: '#5FAFA0' },
  free_time: { icon: 'auto_awesome', dot: '#A793CC' },
  stay: { icon: 'key', dot: '#C48BB5' },
  important: { icon: 'flag', dot: '#D9776B' },
};

interface SwipePollCardProps {
  poll: Poll;
  isAdmin: boolean;
  onVoteUp: (id: string) => void;
  onVoteDown: (id: string) => void;
  onClosePoll: (id: string) => void;
}

const SwipePollCard: React.FC<SwipePollCardProps> = ({
  poll,
  isAdmin,
  onVoteUp,
  onVoteDown,
  onClosePoll,
}) => {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null);
  const startXRef = useRef<number | null>(null);

  const triggerExit = (dir: 'left' | 'right') => {
    if (exitDir) return;
    setDragging(false);
    setExitDir(dir);
    window.setTimeout(() => {
      if (dir === 'right') {
        onVoteUp(poll.id);
      } else {
        onVoteDown(poll.id);
      }
    }, 210);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    startXRef.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || startXRef.current === null) return;
    setDragX(e.clientX - startXRef.current);
  };

  const handlePointerEnd = () => {
    if (!dragging) return;
    setDragging(false);
    startXRef.current = null;
    if (dragX >= 75) {
      triggerExit('right');
    } else if (dragX <= -75) {
      triggerExit('left');
    } else {
      setDragX(0);
    }
  };

  const transformStyle = exitDir
    ? `translateX(${exitDir === 'right' ? '120%' : '-120%'}) rotate(${
        exitDir === 'right' ? 8 : -8
      }deg)`
    : `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        transform: transformStyle,
        opacity: exitDir ? 0 : 1,
        touchAction: 'pan-y',
      }}
      className={`relative rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-lg flex flex-col gap-md select-none cursor-grab active:cursor-grabbing shadow-[0_8px_28px_rgba(20,34,50,0.22)] ${
        dragging ? '' : 'transition-all duration-200 ease-out'
      }`}
    >
      {/* Swipe direction indicator badge */}
      {dragX > 18 && !exitDir && (
        <span className="absolute top-md right-md px-sm py-[2px] rounded-full bg-white text-[#2F4358] font-label text-label-sm">
          👍 Vote up
        </span>
      )}
      {dragX < -18 && !exitDir && (
        <span className="absolute top-md right-md px-sm py-[2px] rounded-full bg-[#F07A3A] text-white font-label text-label-sm">
          👎 Pass
        </span>
      )}

      <div className="flex items-start justify-between gap-md">
        <div className="flex flex-col gap-xs min-w-0">
          <span className="font-mono text-mono-sm text-white/70 tabular-nums">
            Poll · {poll.createdAt}
          </span>
          <h3 className="font-body text-title-md text-white">{poll.question}</h3>
          {poll.description && (
            <p className="font-body text-body-sm text-white/80 text-pretty">
              {poll.description}
            </p>
          )}
        </div>
        <span className="inline-flex items-center gap-xs px-sm py-[3px] rounded-full bg-[#F07A3A] text-white font-label text-[11px] font-semibold shrink-0">
          Needs vote
        </span>
      </div>

      <div className="flex items-center justify-between gap-sm pt-xs border-t border-white/20">
        <div className="flex items-center gap-sm min-w-0">
          <Avatar
            name={poll.createdByName}
            role="admin"
            avatarUrl={poll.createdByAvatar}
            size="xs"
          />
          <span className="font-body text-body-sm text-white/80 truncate">
            Poll by {poll.createdByName}
          </span>
        </div>

        <div className="flex items-center gap-xs shrink-0">
          <button
            type="button"
            aria-label="Thumbs down"
            onClick={() => triggerExit('left')}
            className="inline-flex items-center gap-xs min-h-[36px] px-md py-xs rounded-full border border-white/30 bg-white/15 text-white hover:bg-white/25 font-label text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              thumb_down
            </span>
            <span className="tabular-nums">{(poll.downvotes ?? []).length}</span>
          </button>
          <button
            type="button"
            aria-label="Thumbs up"
            onClick={() => triggerExit('right')}
            className="inline-flex items-center gap-xs min-h-[36px] px-md py-xs rounded-full bg-white text-[#2F4358] hover:bg-white/90 font-label text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              thumb_up
            </span>
            <span className="tabular-nums">{poll.votes.length}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onClosePoll(poll.id)}
              className="inline-flex items-center justify-center min-h-[36px] px-md py-xs rounded-full bg-white/15 border border-white/25 text-white font-label text-label-md hover:bg-white/25"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const TripOverviewPage: React.FC = () => {
  const {
    trips,
    activeTrip,
    currentRole,
    currentMember,
    togglePollVote,
    togglePollDownvote,
    togglePollStatus,
    updateTripDetails,
    deleteTrip,
    addReminder,
    clearAnnouncement,
    toggleAnnouncementReaction,
    addAnnouncementComment,
    showToast,
  } = useTroupe();
  const navigate = useNavigate();

  const [isEditingTrip, setIsEditingTrip] = useState(false);
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);
  const [editTitle, setEditTitle] = useState(activeTrip.title);
  const [editDestination, setEditDestination] = useState(activeTrip.destination);
  const [editStartDate, setEditStartDate] = useState(activeTrip.startDate);
  const [editEndDate, setEditEndDate] = useState(activeTrip.endDate);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteMessage, setNoteMessage] = useState('');
  const [showAnnComments, setShowAnnComments] = useState(false);
  const [annCommentDraft, setAnnCommentDraft] = useState('');
  const [tripCompleteExpanded, setTripCompleteExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const handlePostNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteMessage.trim()) return;
    addReminder({
      title: `${currentMember.name.split(' ')[0]} says:`,
      message: noteMessage.trim(),
      dateLabel: 'Just now',
      type: 'travel',
      targetAudience: 'all',
    });
    setNoteMessage('');
    setShowNoteModal(false);
  };

  return () => window.clearInterval(timer);
  }, []);

  const isAdmin = currentRole === 'admin';

  // Metrics
  const totalExpenses = activeTrip.expenses.reduce((sum, e) => sum + e.amount, 0);

  const spendByMember: Record<string, number> = {};
  activeTrip.members.forEach((m) => {
    spendByMember[m.id] = 0;
  });
  activeTrip.expenses.forEach((e) => {
    spendByMember[e.paidById] = (spendByMember[e.paidById] ?? 0) + e.amount;
  });
  const sortedSpenders = Object.entries(spendByMember).sort((a, b) => b[1] - a[1]);
  const topSpenderEntry = totalExpenses > 0 ? sortedSpenders[0] : undefined;
  const topSpender = topSpenderEntry
    ? activeTrip.members.find((m) => m.id === topSpenderEntry[0])
    : undefined;
  const topSpenderAmount = topSpenderEntry ? topSpenderEntry[1] : 0;
  const topSpenderSharePct =
    totalExpenses > 0 ? Math.round((topSpenderAmount / totalExpenses) * 100) : 0;

  const reviewPayments = activeTrip.payments.filter((p) => p.status === 'review');
  const overduePayments = activeTrip.payments.filter((p) => p.status === 'overdue');

  const { activeStop, nextStop, allStopsEnded } = useMemo(() => {
    if (activeTrip.itinerary.length === 0) {
      return { activeStop: undefined, nextStop: undefined, allStopsEnded: false };
    }
    const getStopWindow = (stop: (typeof activeTrip.itinerary)[number]) => {
      const start = getStopTargetDate(activeTrip.startDate, stop.dayKey, stop.timeLabel);
      if (!start) return null;
      const startMs = start.getTime();
      const startMins = getStopStartMinutes(stop.timeLabel);
      const endMins = getStopEndMinutes(stop.timeLabel);
      const durationMins =
        endMins > startMins && endMins < 24 * 60 ? endMins - startMins : 60;
      return { startMs, endMs: startMs + durationMins * 60_000 };
    };

    const current = activeTrip.itinerary.find((stop) => {
      const win = getStopWindow(stop);
      return win ? nowMs >= win.startMs && nowMs < win.endMs : false;
    });

    const upcoming = activeTrip.itinerary.find((stop) => {
      const win = getStopWindow(stop);
      return win ? win.startMs > nowMs : false;
    });

    const endedAll = !current && !upcoming && activeTrip.itinerary.every((stop) => {
      const win = getStopWindow(stop);
      return win ? win.endMs <= nowMs : false;
    });

    return {
      activeStop: current,
      nextStop: current ?? upcoming ?? activeTrip.itinerary[0],
      allStopsEnded: endedAll,
    };
  }, [activeTrip.itinerary, activeTrip.startDate, nowMs]);

  const nextStopTarget = nextStop
    ? getStopTargetDate(activeTrip.startDate, nextStop.dayKey, nextStop.timeLabel)
    : null;
  const nextStopCountdown = getLiveCountdown(nextStopTarget, nowMs);

  const followingStop = useMemo(() => {
    if (!nextStop || activeTrip.itinerary.length < 2) return undefined;
    const idx = activeTrip.itinerary.findIndex((s) => s.id === nextStop.id);
    return idx >= 0 ? activeTrip.itinerary[idx + 1] : undefined;
  }, [activeTrip.itinerary, nextStop]);

  const relativeNextLabel = (() => {
    if (!nextStopCountdown) return 'Up next:';
    if (nextStopCountdown.isPast) return 'Happening now:';
    if (nextStopCountdown.days > 0) {
      return `In ${nextStopCountdown.days} ${nextStopCountdown.days === 1 ? 'day' : 'days'}:`;
    }
    if (nextStopCountdown.hours > 0) {
      const hrPart = `${nextStopCountdown.hours} ${nextStopCountdown.hours === 1 ? 'hr' : 'hrs'}`;
      const minPart = nextStopCountdown.minutes > 0 ? ` ${nextStopCountdown.minutes}m` : '';
      return `In ${hrPart}${minPart}:`;
    }
    const mins = Math.max(1, nextStopCountdown.minutes);
    return `In ${mins} ${mins === 1 ? 'min' : 'mins'}:`;
  })();

  const myPendingPayment = activeTrip.payments.find(
    (p) => p.memberId === currentMember.id && (p.status === 'pending' || p.status === 'review')
  );
  const openPolls = (activeTrip.polls ?? []).filter((p) => p.status === 'open');
  const unvotedPolls = openPolls.filter(
    (p) =>
      !p.votes.includes(currentMember.id) &&
      !(p.downvotes ?? []).includes(currentMember.id)
  );

  const handleSaveTrip = (e: React.FormEvent) => {
    e.preventDefault();
    updateTripDetails(activeTrip.id, {
      title: editTitle,
      destination: editDestination,
      startDate: editStartDate,
      endDate: editEndDate,
    });
    setIsEditingTrip(false);
  };

  const handlePostNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteMessage.trim()) return;
    addReminder({
      title: `${currentMember.name.split(' ')[0]} says:`,
      message: noteMessage.trim(),
      dateLabel: 'Just now',
      type: 'travel',
      targetAudience: 'all',
    });
    setNoteMessage('');
    setShowNoteModal(false);
  };

  return (
    <AppShell variant="glass">
      {/* Hero Trip Card (Replaced by Group Announcement when posted) */}
      {activeTrip.announcement ? (
        <article className="rounded-[32px] bg-[#5A3B30]/66 backdrop-blur-xl border border-[#F3C3A8]/40 text-white p-xl flex flex-col gap-lg relative overflow-hidden shadow-[0_8px_28px_rgba(20,34,50,0.22)]">
          <div className="flex items-start justify-between gap-md">
            <div className="flex items-center gap-sm">
              <Avatar
                name={activeTrip.announcement.authorName}
                role="member"
                avatarUrl={activeTrip.announcement.authorAvatar}
                emoji={activeTrip.announcement.authorEmoji}
                size="md"
                showRoleBadge={false}
                className="border-2 border-white/50"
              />
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-white">
                  {activeTrip.announcement.authorName} says:
                </span>
                <span className="font-mono text-[11px] text-white/75">
                  {activeTrip.announcement.sentAt}
                </span>
              </div>
            </div>

            <button
              type="button"
              aria-label="Show trip hero card"
              title="Back to trip card"
              onClick={clearAnnouncement}
              className="inline-flex items-center justify-center w-[36px] h-[36px] rounded-full bg-white/18 border border-white/25 text-white hover:bg-white/28 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <p className="font-headline text-display-lg-mobile text-white text-balance leading-tight">
            &ldquo;{activeTrip.announcement.message}&rdquo;
          </p>

          {/* Emoji Reactions + Comments Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div className="flex flex-wrap items-center gap-xs">
              {(['❤️', '👍', '😂', '🔥', '✈️'] as const).map((emoji) => {
                const users = activeTrip.announcement?.reactions?.[emoji] ?? [];
                const reacted = users.includes(currentMember.id);
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() =>
                      toggleAnnouncementReaction(emoji, activeTrip.announcement?.id)
                    }
                    className={`inline-flex items-center gap-[4px] min-h-[28px] px-sm py-[2px] rounded-full text-[12px] transition-colors ${
                      reacted
                        ? 'bg-white text-[#2F4358] font-label'
                        : 'bg-white/18 border border-white/25 text-white hover:bg-white/28'
                    }`}
                  >
                    <span>{emoji}</span>
                    {users.length > 0 && (
                      <span className="font-mono text-[11px] tabular-nums">{users.length}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowAnnComments((v) => !v)}
              className="inline-flex items-center gap-[4px] min-h-[28px] px-sm py-[2px] rounded-full bg-white/18 border border-white/25 text-white hover:bg-white/28 font-label text-label-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">chat_bubble</span>
              <span className="tabular-nums">
                {(activeTrip.announcement.comments ?? []).length}
              </span>
            </button>
          </div>

          {showAnnComments && (
            <div className="rounded-2xl bg-white/12 border border-white/20 p-md flex flex-col gap-sm">
              {(activeTrip.announcement.comments ?? []).length === 0 ? (
                <p className="font-body text-body-sm text-white/75">
                  No comments yet.
                </p>
              ) : (
                <div className="flex flex-col gap-xs max-h-[140px] overflow-y-auto">
                  {(activeTrip.announcement.comments ?? []).map((cmt) => (
                    <div
                      key={cmt.id}
                      className="rounded-xl bg-white/12 px-sm py-xs flex items-start gap-sm"
                    >
                      <Avatar
                        name={cmt.authorName}
                        role={cmt.authorRole}
                        avatarUrl={cmt.authorAvatar}
                        emoji={cmt.authorEmoji}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-label text-label-sm text-white">
                          {cmt.authorName}{' '}
                          <span className="font-mono text-[10px] text-white/70">
                            · {cmt.createdAt}
                          </span>
                        </span>
                        <p className="font-body text-body-sm text-white/90 text-pretty">
                          {cmt.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!annCommentDraft.trim()) return;
                  addAnnouncementComment(annCommentDraft, activeTrip.announcement?.id);
                  setAnnCommentDraft('');
                }}
                className="flex items-center gap-xs"
              >
                <input
                  type="text"
                  value={annCommentDraft}
                  onChange={(e) => setAnnCommentDraft(e.target.value)}
                  placeholder="Comment on announcement..."
                  className="flex-1 min-h-[36px] px-md py-xs rounded-full bg-white/18 border border-white/25 text-white text-body-sm placeholder:text-white/60 focus:outline-none focus:border-white/50"
                />
                <button
                  type="submit"
                  disabled={!annCommentDraft.trim()}
                  className="min-h-[36px] px-md rounded-full bg-white text-[#2F4358] font-label text-label-sm disabled:opacity-40"
                >
                  Post
                </button>
              </form>
            </div>
          )}

          <div className="flex items-center justify-between gap-md pt-sm border-t border-white/20">
            <Link
              to="/announcements"
              className="font-label text-label-sm text-white/85 hover:text-white hover:underline"
            >
              See all announcements
            </Link>
            <button
              type="button"
              onClick={() => setShowNoteModal(true)}
              className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-white text-[#2F4358] font-label text-label-sm shrink-0 hover:bg-white/90 transition-colors"
            >
              <span className="material-symbols-outlined text-[14px]">campaign</span>
              <span>New note</span>
            </button>
          </div>
        </article>
      ) : (
        <article className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 overflow-hidden flex flex-col shadow-[0_8px_28px_rgba(20,34,50,0.22)]">
        <div className="relative w-full h-[180px] -mb-6">
          <img
            src={activeTrip.coverImageUrl}
            alt={activeTrip.title}
            style={{
              maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 100%)',
            }}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="relative z-10 p-lg flex flex-col gap-md">
          <div className="flex items-start justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <div className="flex flex-wrap items-center gap-sm">
                <span className="inline-flex items-center gap-1.5 px-sm py-[3px] rounded-full bg-white/20 border border-white/30 font-label text-[11px] font-semibold text-white">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeTrip.status === 'confirmed' ? 'bg-[#95D5B2]' : 'bg-[#F07A3A]'
                    }`}
                  />
                  <span>{activeTrip.status === 'confirmed' ? 'Confirmed' : 'Planning'}</span>
                </span>
                <span className="font-mono text-mono-sm text-white/80 tabular-nums">
                  {formatCountdownLabel(activeTrip.startDate, activeTrip.endDate, activeTrip.daysLeft)}
                </span>
              </div>
              <h1 className="font-headline text-display-lg-mobile font-bold text-white text-balance">
                {activeTrip.title}
              </h1>
              <p className="font-body text-body-md text-white/80 tabular-nums">
                {activeTrip.dateRange} · {activeTrip.destination}
              </p>
              {activeTrip.inviteCode && (
                <div className="flex items-center gap-xs pt-[2px]">
                  <span className="inline-flex items-center px-sm py-[3px] rounded-full bg-white/18 border border-white/30 font-mono text-mono-sm text-white">
                    Invite code: {activeTrip.inviteCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(activeTrip.inviteCode);
                      showToast('Copied invite code');
                    }}
                    aria-label="Copy invite code"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      content_copy
                    </span>
                  </button>
                </div>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                aria-label="Edit trip details"
                onClick={() => {
                  setEditTitle(activeTrip.title);
                  setEditDestination(activeTrip.destination);
                  setEditStartDate(activeTrip.startDate);
                  setEditEndDate(activeTrip.endDate);
                  setIsEditingTrip((v) => !v);
                }}
                className="inline-flex items-center justify-center w-[42px] h-[42px] shrink-0 rounded-full bg-white/20 text-white border border-white/30 backdrop-blur-md hover:bg-white/30 transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  edit
                </span>
              </button>
            )}
          </div>

          {isEditingTrip && isAdmin && (
            <form
              onSubmit={handleSaveTrip}
              className="rounded-[24px] bg-white/14 backdrop-blur-md p-md flex flex-col gap-sm border border-white/25"
            >
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-md py-sm rounded-full bg-white/18 border border-white/30 text-white placeholder:text-white/60 text-body-md focus:outline-none focus:border-white/60"
                placeholder="Trip title"
              />
              <div className="grid grid-cols-2 gap-sm">
                <div className="flex flex-col gap-[2px]">
                  <label htmlFor="edit-start" className="font-label text-[11px] text-white/75">
                    Start date
                  </label>
                  <input
                    id="edit-start"
                    type="date"
                    value={editStartDate}
                    onClick={openDatePicker}
                    onChange={(e) => {
                      setEditStartDate(e.target.value);
                      if (editEndDate && e.target.value > editEndDate) {
                        setEditEndDate(e.target.value);
                      }
                    }}
                    className="w-full px-sm py-sm rounded-2xl bg-white/18 border border-white/30 text-white font-mono text-mono-sm cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-[2px]">
                  <label htmlFor="edit-end" className="font-label text-[11px] text-white/75">
                    End date
                  </label>
                  <input
                    id="edit-end"
                    type="date"
                    min={editStartDate}
                    value={editEndDate}
                    onClick={openDatePicker}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full px-sm py-sm rounded-2xl bg-white/18 border border-white/30 text-white font-mono text-mono-sm cursor-pointer"
                  />
                </div>
              </div>
              <select
                value={editDestination}
                onChange={(e) => setEditDestination(e.target.value)}
                className="w-full px-md py-sm rounded-full bg-white/18 border border-white/30 text-white text-body-md"
              >
                {!COUNTRIES.includes(editDestination) && editDestination && (
                  <option value={editDestination} className="text-[#2F4358]">{editDestination}</option>
                )}
                {COUNTRIES.map((c) => (
                  <option key={c} value={c} className="text-[#2F4358]">
                    {c}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-sm pt-xs">
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] rounded-full bg-white text-[#2F4358] font-label text-label-md hover:bg-white/90 transition-colors"
                >
                  Save changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingTrip(false);
                    setConfirmDeleteTrip(false);
                  }}
                  className="min-h-[40px] px-md rounded-full bg-white/18 border border-white/30 font-label text-label-md text-white hover:bg-white/25 transition-colors"
                >
                  Cancel
                </button>
              </div>

              <div className="pt-sm border-t border-white/20 flex items-center justify-between gap-sm">
                {!confirmDeleteTrip ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrip(true)}
                    className="inline-flex items-center gap-xs text-[#FFB4A2] font-label text-label-md hover:underline"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                    <span>Delete trip</span>
                  </button>
                ) : (
                  <div className="w-full flex items-center justify-between gap-sm">
                    <span className="font-body text-body-sm text-[#FFB4A2]">
                      Delete this trip?
                    </span>
                    <div className="flex items-center gap-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const remaining = trips.filter((t) => t.id !== activeTrip.id);
                          deleteTrip(activeTrip.id);
                          setIsEditingTrip(false);
                          setConfirmDeleteTrip(false);
                          navigate(remaining.length > 0 ? '/trips' : '/trips/new');
                        }}
                        className="min-h-[36px] px-md rounded-full bg-[#F07A3A] text-white font-label text-label-sm"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTrip(false)}
                        className="min-h-[36px] px-sm rounded-full bg-white/18 border border-white/30 font-label text-label-sm text-white"
                      >
                        Keep
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </form>
          )}

          <div className="flex items-center justify-between gap-md pt-xs border-t border-white/20">
            <Link to="/members" className="flex items-center gap-sm">
              <div className="flex items-center -space-x-2">
                {activeTrip.members.slice(0, 4).map((member) => (
                    <Avatar
                      key={member.id}
                      name={member.name}
                      role={member.role}
                      avatarUrl={member.avatarUrl}
                      emoji={member.emoji}
                      initials={member.initials}
                      initialsBg={member.initialsBg}
                      size="sm"
                      className="border-2 border-white/50"
                    />
                ))}
              </div>
              <span className="font-label text-label-md text-white/85 tabular-nums">
                {activeTrip.members.length} travelers
              </span>
            </Link>

            {!isAdmin && (
              <span className="font-body text-body-sm text-white/75">
                Host: {activeTrip.hostName.split(' ')[0]}
              </span>
            )}
          </div>
        </div>
      </article>
      )}

      {!activeTrip.announcement && (
        <button
          type="button"
          onClick={() => setShowNoteModal(true)}
          className="w-full inline-flex items-center justify-center gap-xs min-h-[48px] px-lg py-sm rounded-full bg-white/18 backdrop-blur-xl border border-white/30 text-white font-label hover:bg-white/25 active:scale-[0.99] transition-all duration-state-change ease-state-change -mt-sm"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            campaign
          </span>
          <span className="text-label-lg">Post Announcement</span>
        </button>
      )}

      {/* Role-Specific Warm Accent Alert Card */}
      {isAdmin ? (
        (reviewPayments.length > 0 || overduePayments.length > 0) && (
          <article className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-[#F07A3A]/55 p-lg flex flex-col gap-md shadow-[0_8px_28px_rgba(20,34,50,0.22)]">
            <header className="flex items-start gap-md">
              <span className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-full bg-[#F07A3A] text-white shrink-0">
                <span
                  className="material-symbols-outlined text-[20px]"
                  aria-hidden="true"
                >
                  fact_check
                </span>
              </span>
              <div className="flex flex-col gap-xs">
                <h2 className="font-body text-title-md font-bold text-white">
                  {reviewPayments.length + overduePayments.length} payments need review
                </h2>
                <p className="font-body text-body-sm text-white/80 text-pretty">
                  {reviewPayments[0]
                    ? `${reviewPayments[0].memberName.split(' ')[0]} marked ${reviewPayments[0].title} (₱${reviewPayments[0].amount}) paid. `
                    : ''}
                  {overduePayments[0]
                    ? `${overduePayments[0].memberName.split(' ')[0]}’s ${overduePayments[0].title} (₱${overduePayments[0].amount}) is overdue.`
                    : ''}
                </p>
              </div>
            </header>
            <footer className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => navigate('/expenses?tab=payments')}
                className="flex-1 inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-white text-[#2F4358] font-label hover:bg-white/90 transition-colors duration-state-change ease-state-change"
              >
                <span className="text-label-lg">Confirm payment</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-white/18 text-white border border-white/30 font-label hover:bg-white/25 transition-colors duration-state-change ease-state-change"
              >
                <span className="text-label-lg">Remind</span>
              </button>
            </footer>
          </article>
        )
      ) : (
        myPendingPayment && (
          <article className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-[#F07A3A]/55 p-lg flex flex-col gap-md shadow-[0_8px_28px_rgba(20,34,50,0.22)]">
            <header className="flex items-start gap-md">
              <span className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-full bg-[#F07A3A] text-white shrink-0">
                <span
                  className="material-symbols-outlined text-[20px]"
                  aria-hidden="true"
                >
                  alarm
                </span>
              </span>
              <div className="flex flex-col gap-xs">
                <div className="flex flex-wrap items-center gap-sm">
                  <h2 className="font-body text-title-md font-bold text-white">
                    {myPendingPayment.title} due
                  </h2>
                  <span className="px-sm py-[2px] rounded-full bg-[#F07A3A]/25 border border-[#F07A3A]/50 font-label text-[11px] text-white">
                    {myPendingPayment.status}
                  </span>
                </div>
                <p className="font-body text-body-sm text-white/80 tabular-nums text-balance">
                  ₱{myPendingPayment.amount.toFixed(2)} due {myPendingPayment.dueDate} · Pay{' '}
                  {activeTrip.hostName.split(' ')[0]}, then mark paid.
                </p>
              </div>
            </header>
            <footer className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => navigate('/expenses?tab=payments')}
                className="flex-1 inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-white text-[#2F4358] font-label hover:bg-white/90 transition-colors duration-state-change ease-state-change"
              >
                <span className="text-label-lg">
                  {myPendingPayment.status === 'review' ? 'Proof sent — view' : 'Mark as paid'}
                </span>
              </button>
            </footer>
          </article>
        )
      )}

      {/* Glanceable Metrics Grid */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg font-bold text-white">
          Trip snapshot
        </h2>
        <div className="grid grid-cols-2 items-stretch gap-md">
          {/* Group Expense Card (Shared Expenses ÷ Members) */}
          <Link
            to="/expenses"
            className="h-full rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-lg flex flex-col justify-between gap-md hover:bg-[#1B2D42]/70 active:scale-[0.98] transition-all duration-state-change ease-state-change shadow-[0_8px_28px_rgba(20,34,50,0.20)]"
          >
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-md text-white/75">
                Group Expense
              </span>
              <span className="material-symbols-outlined text-white/85 text-[18px]" aria-hidden="true">
                groups
              </span>
            </div>
            <span className="font-headline text-headline-md font-bold text-white tabular-nums">
              ₱{totalExpenses.toFixed(2)}
            </span>
            <div className="flex items-center">
              <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-white/18 border border-white/25 text-white font-label">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  receipt_long
                </span>
                <span className="text-label-sm tabular-nums">
                  {activeTrip.expenses.length} shared
                </span>
              </span>
            </div>
          </Link>

          {/* Top Spender Spotlight Card */}
          <Link
            to={topSpender ? `/members/${topSpender.id}` : '/expenses/new'}
            className="h-full rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-lg flex flex-col justify-between gap-md hover:bg-[#1B2D42]/70 active:scale-[0.98] transition-all duration-state-change ease-state-change shadow-[0_8px_28px_rgba(20,34,50,0.20)]"
          >
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-md text-white/75">
                Top Spender
              </span>
              <span className="material-symbols-outlined text-[#F07A3A] text-[18px] animate-soft-pulse" aria-hidden="true">
                trophy
              </span>
            </div>

            {topSpender ? (
              <>
                <div className="flex items-center gap-sm min-w-0">
                  <Avatar
                    name={topSpender.name}
                    role={topSpender.role}
                    avatarUrl={topSpender.avatarUrl}
                    emoji={topSpender.emoji}
                    initials={topSpender.initials}
                    initialsBg={topSpender.initialsBg}
                    size="sm"
                    showRoleBadge={false}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-title-md font-bold text-white truncate">
                      {topSpender.name.split(' ')[0]}
                    </span>
                    <span className="font-mono text-mono-sm text-white/80 tabular-nums">
                      ₱{topSpenderAmount.toFixed(2)} paid
                    </span>
                  </div>
                </div>
                <div className="flex items-center">
                  <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-[#F07A3A]/20 border border-[#F07A3A]/45 text-white font-label">
                    <span className="material-symbols-outlined text-[13px] text-[#F07A3A]" aria-hidden="true">
                      local_fire_department
                    </span>
                    <span className="text-label-sm tabular-nums">
                      {topSpenderSharePct}% of total
                    </span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-xs">
                  <span className="font-headline text-title-md font-bold text-white">
                    No spender yet
                  </span>
                  <span className="font-body text-body-sm text-white/75">
                    Add a shared expense to see who leads
                  </span>
                </div>
                <div className="flex items-center">
                  <span className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-white text-[#2F4358] font-label">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      add
                    </span>
                    <span className="text-label-sm">Add expense</span>
                  </span>
                </div>
              </>
            )}
          </Link>
        </div>
      </section>

      {/* Live Updates: 3-State Next Up Card */}
      <section className="flex flex-col gap-sm">
        <div className="flex items-center justify-between gap-md">
          <span className="font-headline text-title-md font-bold text-white">Next up</span>
          <Link to="/itinerary" className="font-label text-label-lg text-white/85 hover:text-white">
            See itinerary
          </Link>
        </div>

        {allStopsEnded || (activeTrip.itinerary.length === 0 && computeDaysLeft(activeTrip.endDate) < 0) ? (
          (() => {
            const tripDaysCount = Math.max(
              1,
              generateTripDays(activeTrip.startDate, activeTrip.endDate).length
            );
            const totalStopsCount = activeTrip.itinerary.length;
            const visitedStopsCount = activeTrip.itinerary.filter(
              (s) => s.status === 'confirmed'
            ).length;
            const openPaymentsCount =
              activeTrip.payments.filter((p) => p.status !== 'paid').length +
              activeTrip.settlements.filter((s) => s.status !== 'paid').length;
            const isAllSettled = openPaymentsCount === 0;

            if (isAllSettled && !tripCompleteExpanded) {
              return (
                <button
                  type="button"
                  onClick={() => setTripCompleteExpanded(true)}
                  className="w-full rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 px-5 py-3.5 flex items-center justify-between gap-md text-left hover:bg-[#1B2D42]/70 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-label text-[13px] font-semibold text-white">
                    <span className="material-symbols-outlined text-[18px] text-[#95D5B2] icon-filled" aria-hidden="true">
                      check_circle
                    </span>
                    Trip complete · All settled ✓
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-white/70" aria-hidden="true">
                    expand_more
                  </span>
                </button>
              );
            }

            return (
              <article className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-6 shadow-[0_8px_28px_rgba(20,34,50,0.22)] flex flex-col gap-4">
                <div className="flex items-center justify-between gap-sm">
                  <h3 className="font-headline text-[20px] leading-[26px] font-bold text-white min-w-0 truncate">
                    {activeTrip.title}
                  </h3>
                  <div className="flex items-center gap-xs shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 border border-white/30 text-white font-label text-[13px] font-bold">
                      <span className="material-symbols-outlined text-[17px] text-[#95D5B2] icon-filled" aria-hidden="true">
                        check_circle
                      </span>
                      Trip complete
                    </span>
                    {isAllSettled && (
                      <button
                        type="button"
                        onClick={() => setTripCompleteExpanded(false)}
                        aria-label="Collapse trip complete summary"
                        className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/75"
                      >
                        <span className="material-symbols-outlined text-[18px]">expand_less</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-[20px] bg-white/15 border border-white/25 p-2.5 text-center flex flex-col items-center justify-center">
                    <span className="font-headline text-[16px] font-bold text-white tabular-nums">
                      {tripDaysCount} {tripDaysCount === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                  <div className="rounded-[20px] bg-white/15 border border-white/25 p-2.5 text-center flex flex-col items-center justify-center">
                    <span className="font-body text-[12px] font-semibold text-white tabular-nums">
                      {visitedStopsCount} of {totalStopsCount} stops visited
                    </span>
                  </div>
                  <div className="rounded-[20px] bg-white/15 border border-white/25 p-2.5 text-center flex flex-col items-center justify-center">
                    <span className="font-headline text-[15px] font-bold text-white tabular-nums">
                      ₱{totalExpenses.toLocaleString()}
                    </span>
                  </div>
                </div>

                {openPaymentsCount > 0 && (
                  <div className="rounded-[20px] bg-[#F07A3A]/20 border border-[#F07A3A]/50 px-4 py-2.5 flex items-center justify-between gap-md">
                    <span className="font-body text-[13px] font-semibold text-white">
                      {openPaymentsCount} {openPaymentsCount === 1 ? 'payment' : 'payments'} waiting
                    </span>
                    <Link
                      to="/expenses"
                      className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white text-[#2F4358] font-label text-[13px] font-semibold hover:bg-white/90 transition-colors shrink-0"
                    >
                      Settle now
                    </Link>
                  </div>
                )}
              </article>
            );
          })()
        ) : nextStop ? (
          (() => {
            const daysUntilStart = computeDaysLeft(activeTrip.startDate);
            const isHappeningNow = Boolean(activeStop);
            const isCountdownFar = !isHappeningNow && daysUntilStart > 1;
            const stopAccent =
              STOP_ACCENT_MAP[nextStop.category ?? 'activity'] ?? STOP_ACCENT_MAP.activity;
            const stopHref =
              nextStop.category === 'flight'
                ? `/itinerary/flight/${nextStop.id}`
                : nextStop.category === 'stay' && nextStop.stayId
                  ? `/itinerary/stay/${nextStop.stayId}`
                  : '/itinerary';
            const stopTitle =
              nextStop.category === 'flight' && nextStop.fromCode && nextStop.toCode
                ? `${nextStop.fromCity || nextStop.fromCode} → ${nextStop.toCity || nextStop.toCode}`
                : nextStop.title;

            // STATE 3: Happening Now
            if (isHappeningNow) {
              const startMs = nextStopTarget?.getTime() ?? nowMs;
              const startMins = getStopStartMinutes(nextStop.timeLabel);
              const endMins = getStopEndMinutes(nextStop.timeLabel);
              const totalDurationMs =
                (endMins > startMins && endMins < 24 * 60 ? endMins - startMins : 60) * 60_000;
              const progressPct = Math.min(
                100,
                Math.max(4, Math.round(((nowMs - startMs) / totalDurationMs) * 100))
              );
              const upNextStop = followingStop ?? nextStop;
              return (
                <Link
                  to={stopHref}
                  className="block rounded-[32px] bg-[#15283C]/76 backdrop-blur-xl border border-[#F07A3A]/75 text-white p-6 shadow-[0_8px_28px_rgba(20,34,50,0.28)] flex flex-col gap-4 hover:bg-[#15283C]/84 transition-colors"
                >
                  <div className="flex items-center justify-between gap-md">
                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F07A3A] text-white font-label text-[11px] font-bold tracking-wider uppercase">
                      <span className="relative flex h-2 w-2" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                      </span>
                      HAPPENING NOW
                    </span>
                    <span className="material-symbols-outlined text-[20px] text-white/75" aria-hidden="true">
                      chevron_right
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/18 border border-white/25 text-white shrink-0">
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        {stopAccent.icon}
                      </span>
                    </span>
                    <div className="flex flex-col gap-1 min-w-0">
                      <h3 className="font-headline text-[22px] leading-[28px] font-bold text-white text-balance">
                        {stopTitle}
                      </h3>
                      <p className="font-body text-[13px] text-white/80">
                        {nextStop.timeLabel}
                        {nextStop.location ? ` · ${nextStop.location}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Thin progress bar */}
                  <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F07A3A] transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {followingStop && (
                    <div className="rounded-2xl bg-white/14 border border-white/20 px-4 py-2.5 flex items-center justify-between gap-md">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-label text-[12px] font-semibold text-white/75 shrink-0">
                          Up Next
                        </span>
                        <span className="font-body text-[13px] font-medium text-white truncate">
                          {upNextStop.title}
                        </span>
                      </div>
                      <span className="font-mono text-[12px] text-white/85 tabular-nums shrink-0">
                        {upNextStop.timeLabel}
                      </span>
                    </div>
                  )}
                </Link>
              );
            }

            // STATE 1: Countdown (> 1 day before trip)
            if (isCountdownFar) {
              const tiles = [
                { value: String(nextStopCountdown?.days ?? Math.max(0, daysUntilStart)), label: 'days' },
                { value: String(nextStopCountdown?.hours ?? 0).padStart(2, '0'), label: 'hours' },
                { value: String(nextStopCountdown?.minutes ?? 0).padStart(2, '0'), label: 'minutes' },
                { value: String(nextStopCountdown?.seconds ?? 0).padStart(2, '0'), label: 'seconds' },
              ];
              return (
                <Link
                  to={stopHref}
                  className="block rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-6 shadow-[0_8px_28px_rgba(20,34,50,0.22)] flex flex-col gap-4 hover:bg-[#1B2D42]/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-sm">
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-label text-[11px] font-semibold tracking-wider uppercase text-white/70">
                        NEXT TRIP EVENT
                      </span>
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="material-symbols-outlined text-[20px] text-white shrink-0"
                          aria-hidden="true"
                        >
                          {stopAccent.icon}
                        </span>
                        <h3 className="font-headline text-[20px] leading-[26px] font-bold text-white truncate">
                          {stopTitle}
                        </h3>
                      </div>
                    </div>
                    <span
                      className="material-symbols-outlined text-[22px] text-white/70 shrink-0"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {tiles.map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-[20px] bg-white/14 border border-white/25 py-2.5 px-1 text-center flex flex-col items-center gap-0.5"
                      >
                        <span className="font-headline text-[22px] leading-[26px] font-bold text-white tabular-nums">
                          {tile.value}
                        </span>
                        <span className="font-label text-[11px] text-white/75">
                          {tile.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </Link>
              );
            }

            // STATE 2: Trip starting (day before or trip start with nothing active)
            const upNextItem = followingStop ?? nextStop;
            const upNextAccent =
              STOP_ACCENT_MAP[upNextItem.category ?? 'activity'] ?? STOP_ACCENT_MAP.activity;
            return (
              <Link
                to={stopHref}
                className="block rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-6 shadow-[0_8px_28px_rgba(20,34,50,0.22)] flex flex-col gap-3.5 hover:bg-[#1B2D42]/70 transition-colors"
              >
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="font-label text-[11px] font-semibold tracking-wider uppercase text-white/70">
                      NEXT TRIP EVENT
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="material-symbols-outlined text-[20px] text-white shrink-0"
                        aria-hidden="true"
                      >
                        {stopAccent.icon}
                      </span>
                      <h3 className="font-headline text-[20px] leading-[26px] font-bold text-white truncate">
                        {stopTitle}
                      </h3>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[22px] text-white/70 shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </div>

                {/* Smaller countdown row (only before trip starts) */}
                {daysUntilStart > 0 && nextStopCountdown && !nextStopCountdown.isPast && (
                  <div className="flex items-center gap-1.5 font-mono text-[12px] text-white tabular-nums">
                    {nextStopCountdown.days > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-white/18 border border-white/25 font-semibold">
                        {nextStopCountdown.days}d
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-white/18 border border-white/25 font-semibold">
                      {String(nextStopCountdown.hours).padStart(2, '0')}h
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/18 border border-white/25 font-semibold">
                      {String(nextStopCountdown.minutes).padStart(2, '0')}m
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/18 border border-white/25 font-semibold">
                      {String(nextStopCountdown.seconds).padStart(2, '0')}s
                    </span>
                  </div>
                )}

                {/* Up Next row */}
                <div className="rounded-2xl bg-white/14 border border-white/20 px-4 py-2.5 flex items-center justify-between gap-md">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: upNextAccent.dot }}
                      aria-hidden="true"
                    />
                    <span className="font-label text-[12px] font-semibold text-white/75 shrink-0">
                      Up Next
                    </span>
                    <span className="font-body text-[13px] font-medium text-white truncate">
                      {upNextItem.title}
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-white/80 tabular-nums shrink-0">
                    {upNextItem.timeLabel}
                  </span>
                </div>
              </Link>
            );
          })()
        ) : (
          <article className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-6">
            <p className="font-body text-body-md text-white/80">
              No confirmed stops yet. Add your first stop in Itinerary.
            </p>
          </article>
        )}
      </section>

      {/* Polls Needing Your Vote (Swipe Deck) */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <h2 className="font-headline text-title-lg font-bold text-white">
              Polls needing your vote
            </h2>
            {unvotedPolls.length > 0 && (
              <span className="px-sm py-[2px] rounded-full bg-[#F07A3A] text-white font-label text-[11px] font-semibold tabular-nums">
                {unvotedPolls.length} left
              </span>
            )}
          </div>
          <Link to="/suggestions" className="font-label text-label-lg text-white/85 hover:text-white">
            All polls
          </Link>
        </div>

        {unvotedPolls.length > 0 ? (
          <div className="flex flex-col gap-xs">
            <div className="relative overflow-hidden pb-xs">
              {unvotedPolls.length > 1 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-sm top-sm bottom-0 rounded-[32px] bg-white/10 border border-white/20 pointer-events-none"
                />
              )}
              <SwipePollCard
                key={unvotedPolls[0].id}
                poll={unvotedPolls[0]}
                isAdmin={isAdmin}
                onVoteUp={togglePollVote}
                onVoteDown={togglePollDownvote}
                onClosePoll={togglePollStatus}
              />
            </div>
            <p className="font-body text-body-sm text-white/75 text-center">
              Swipe right to vote 👍 or left to pass 👎
            </p>
          </div>
        ) : (activeTrip.polls ?? []).length === 0 ? (
          <div className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-lg flex flex-col items-center gap-sm text-center">
            <span className="font-body text-body-sm text-white/80">
              No group polls yet. Ask the group a question to decide together.
            </span>
            <Link
              to="/suggestions?compose=1"
              className="inline-flex items-center justify-center gap-xs min-h-[42px] px-lg py-xs rounded-full bg-white text-[#2F4358] font-label text-label-md hover:bg-white/90 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>Create your first group poll</span>
            </Link>
          </div>
        ) : (
          <div className="rounded-[32px] bg-[#1B2D42]/58 backdrop-blur-xl border border-white/30 p-md flex items-center justify-between gap-md">
            <div className="flex items-center gap-sm">
              <span className="material-symbols-outlined text-[18px] text-[#95D5B2]">
                check_circle
              </span>
              <span className="font-body text-body-sm text-white/85">
                All caught up! You&apos;ve voted on every pending poll.
              </span>
            </div>
            <Link to="/suggestions" className="font-label text-label-sm text-white shrink-0">
              View polls
            </Link>
          </div>
        )}
      </section>

      {/* Full-Page Blurred New Note Modal */}
      {showNoteModal && (
        <div
          onClick={() => setShowNoteModal(false)}
          className="fixed inset-0 z-50 bg-[#2F4358]/60 backdrop-blur-md flex items-center justify-center px-page-margin"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handlePostNote}
            className="w-full max-w-[398px] rounded-[32px] bg-[#3B5168]/90 backdrop-blur-2xl border border-white/30 p-xl shadow-xl flex flex-col gap-md text-white"
          >
            <header className="flex items-center justify-between gap-sm">
              <div className="flex items-center gap-sm">
                <span className="inline-flex items-center justify-center w-[36px] h-[36px] rounded-full bg-white/20 text-white">
                  <span className="material-symbols-outlined text-[18px]">campaign</span>
                </span>
                <h2 className="font-headline text-title-lg font-bold text-white">
                  New group note
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowNoteModal(false)}
                className="inline-flex items-center justify-center w-[36px] h-[36px] rounded-full text-white/80 hover:bg-white/15"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            <div className="flex flex-col gap-xs">
              <label htmlFor="modal-note-msg" className="font-label text-label-md text-white/85">
                Note <span className="text-[#F07A3A]">*</span>
              </label>
              <textarea
                id="modal-note-msg"
                rows={3}
                required
                autoFocus
                value={noteMessage}
                onChange={(e) => setNoteMessage(e.target.value)}
                placeholder='Say something to the group (e.g. "Bilisan Nyo!")'
                className="w-full px-md py-sm rounded-2xl bg-white/15 border border-white/30 text-white placeholder:text-white/55 text-body-md focus:border-white/60 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-sm pt-xs">
              <button
                type="submit"
                disabled={!noteMessage.trim()}
                className="flex-1 min-h-[44px] rounded-full bg-white text-[#2F4358] font-label text-label-lg hover:bg-white/90 disabled:opacity-40 transition-colors"
              >
                Post note
              </button>
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="min-h-[44px] px-lg rounded-full bg-white/18 border border-white/30 font-label text-label-lg text-white hover:bg-white/25 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
};
