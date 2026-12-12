import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTroupe } from '../context/TroupeContext';

interface SlideData {
  id: number;
  headline: string;
  body: string;
  bgTint: string;
}

const SLIDES: SlideData[] = [
  {
    id: 0,
    headline: 'Travel together, stress-free.',
    body: 'Troupe keeps your whole group on the same page.',
    bgTint: '#FBF1CF',
  },
  {
    id: 1,
    headline: 'Decide as a group.',
    body: 'Suggest places, vote on dates, and let admins make the final call.',
    bgTint: '#D9EFEA',
  },
  {
    id: 2,
    headline: 'Know who owes what.',
    body: 'Track payments, split expenses, and settle up without the awkward chats.',
    bgTint: '#E3F1E1',
  },
  {
    id: 3,
    headline: 'Never miss a moment.',
    body: 'A color-coded itinerary with reminders that work even offline.',
    bgTint: '#ECE6F5',
  },
  {
    id: 4,
    headline: 'Ready to join your troupe?',
    body: 'Create a trip, or join one with an invite link.',
    bgTint: '#F1E3EE',
  },
];

const ScreenOneIllustration: React.FC = () => (
  <div className="relative w-full h-full flex items-center justify-center">
    {/* Soft decorative rings */}
    <div className="absolute w-52 h-52 rounded-full bg-white/55 border border-[#1B4332]/10" />
    <div className="absolute w-36 h-36 rounded-full bg-[#DCEAF5]/60" />

    {/* Overlapping member avatars around the suitcase */}
    <div className="relative w-64 h-56 flex items-center justify-center">
      {/* Top-left avatar */}
      <div
        className="absolute top-3 left-5 w-14 h-14 rounded-full border-[3px] border-[#FAF6EE] shadow-sm flex items-center justify-center text-2xl"
        style={{ backgroundColor: '#FBE6D4' }}
      >
        🦊
      </div>
      {/* Top-right avatar */}
      <div
        className="absolute top-2 right-6 w-14 h-14 rounded-full border-[3px] border-[#FAF6EE] shadow-sm flex items-center justify-center text-2xl"
        style={{ backgroundColor: '#DCEAF5' }}
      >
        🦋
      </div>
      {/* Bottom-left avatar */}
      <div
        className="absolute bottom-5 left-3 w-13 h-13 w-[52px] h-[52px] rounded-full border-[3px] border-[#FAF6EE] shadow-sm flex items-center justify-center text-xl"
        style={{ backgroundColor: '#E3F1E1' }}
      >
        🐙
      </div>
      {/* Bottom-right avatar */}
      <div
        className="absolute bottom-4 right-4 w-[52px] h-[52px] rounded-full border-[3px] border-[#FAF6EE] shadow-sm flex items-center justify-center text-xl"
        style={{ backgroundColor: '#F1E3EE' }}
      >
        🐼
      </div>

      {/* Center suitcase card */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Suitcase handle */}
        <div className="w-10 h-3.5 rounded-t-lg border-[3px] border-b-0 border-[#1B4332] bg-transparent" />
        {/* Suitcase body */}
        <div className="w-24 h-20 rounded-2xl bg-[#1B4332] text-white shadow-md flex flex-col items-center justify-center gap-1 relative">
          <div className="w-16 h-1 rounded-full bg-white/25" />
          <span className="material-symbols-outlined text-[30px] text-[#FBF1CF]">luggage</span>
          <div className="w-16 h-1 rounded-full bg-white/25" />

          {/* Map pin badge */}
          <div className="absolute -top-3 -right-3 w-10 h-10 rounded-full bg-[#FBE6D4] border-[3px] border-[#FAF6EE] shadow flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px] text-[#1B4332] icon-filled">
              location_on
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const ScreenTwoIllustration: React.FC = () => (
  <div className="relative w-full h-full flex items-center justify-center px-5">
    <div className="relative w-full max-w-[270px] rounded-3xl bg-white border border-[#1B4332]/12 shadow-sm p-4 flex flex-col gap-3">
      {/* Card header */}
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1B4332]/70">
          <span className="material-symbols-outlined text-[15px] text-[#1B4332]">poll</span>
          Group Poll
        </span>
        <span className="text-[11px] font-medium text-[#1B4332]/60">8 voted</span>
      </div>

      {/* Poll option 1 */}
      <div className="rounded-2xl bg-[#E3F1E1] border border-[#1B4332]/15 p-3 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-[14px] font-semibold text-[#1B4332]">Ao Nang Island Hop</span>
          <span className="text-[11px] text-[#1B4332]/70">Jan 26 · Full day</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1B4332] shadow-xs">
          <span className="material-symbols-outlined text-[14px] text-[#D9776B] icon-filled">
            favorite
          </span>
          6
        </span>
      </div>

      {/* Poll option 2 */}
      <div className="rounded-2xl bg-[#FBF1CF]/75 border border-[#1B4332]/10 p-3 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-[14px] font-semibold text-[#1B4332]">Night Market Tour</span>
          <span className="text-[11px] text-[#1B4332]/70">Jan 27 · Evening</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[#1B4332]">
          <span className="material-symbols-outlined text-[14px] text-[#D9776B] icon-filled">
            favorite
          </span>
          4
        </span>
      </div>

      {/* Approved stamp */}
      <div className="absolute -bottom-3 -right-2 rotate-[-8deg] rounded-xl bg-[#1B4332] text-[#FAF6EE] px-3.5 py-1.5 shadow-md border-2 border-[#FAF6EE] flex items-center gap-1.5">
        <span className="material-symbols-outlined text-[16px] text-[#E3F1E1]">verified</span>
        <span className="text-[12px] font-bold tracking-wide uppercase">Approved</span>
      </div>
    </div>
  </div>
);

const ScreenThreeIllustration: React.FC = () => (
  <div className="relative w-full h-full flex items-center justify-center px-5">
    <div className="relative w-full max-w-[270px] flex flex-col gap-3">
      {/* Main balance card */}
      <div className="rounded-3xl bg-white border border-[#1B4332]/12 shadow-sm p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center text-xl border border-[#1B4332]/10"
              style={{ backgroundColor: '#FBE6D4' }}
            >
              👩🏽
            </div>
            <div className="flex flex-col">
              <span className="text-[15px] font-bold text-[#1B4332]">You owe Maria ₱250</span>
              <span className="text-[12px] text-[#1B4332]/65">Ferry tickets · Split 4 ways</span>
            </div>
          </div>
        </div>

        <div className="h-px bg-[#1B4332]/10" />

        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#1B4332]/70">Status</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E1] text-[#1B4332] px-3 py-1 text-[12px] font-bold">
            <span className="material-symbols-outlined text-[15px]">check_circle</span>
            Paid
          </span>
        </div>
      </div>

      {/* Subtle secondary mini card underneath */}
      <div className="mx-3 rounded-2xl bg-[#DCEAF5]/80 border border-[#1B4332]/10 px-4 py-2.5 flex items-center justify-between">
        <span className="text-[12px] font-medium text-[#1B4332]">Group dinner · ₱1,200</span>
        <span className="text-[11px] font-semibold text-[#1B4332]/75">Evened out</span>
      </div>
    </div>
  </div>
);

const TIMELINE_ITEMS = [
  { label: 'Wake time', time: '8:00 AM', bg: '#FBF1CF', accent: '#E3B93C', icon: 'wb_sunny' },
  { label: 'Ferry', time: '10:00 AM', bg: '#DCEAF5', accent: '#6FA3CC', icon: 'directions_boat' },
  { label: 'Meal', time: '12:30 PM', bg: '#FBE6D4', accent: '#E39A5B', icon: 'restaurant' },
  { label: 'Check-in', time: '2:00 PM', bg: '#F1E3EE', accent: '#C48BB5', icon: 'key' },
];

const ScreenFourIllustration: React.FC = () => (
  <div className="relative w-full h-full flex items-center justify-center px-6">
    <div className="w-full max-w-[270px] flex flex-col gap-2">
      {TIMELINE_ITEMS.map((item) => (
        <div
          key={item.label}
          className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-xs border border-[#1B4332]/8"
          style={{
            backgroundColor: item.bg,
            borderLeftWidth: '5px',
            borderLeftColor: item.accent,
          }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl bg-white/75 flex items-center justify-center"
              style={{ color: '#1B4332' }}
            >
              <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
            </span>
            <span className="text-[14px] font-semibold text-[#1B4332]">{item.label}</span>
          </div>
          <span className="text-[12px] font-semibold text-[#1B4332]/75 tabular-nums">
            {item.time}
          </span>
        </div>
      ))}
    </div>
  </div>
);

const ScreenFiveIllustration: React.FC = () => (
  <div className="relative w-full h-full flex flex-col items-center justify-center gap-3">
    {/* Happy group of avatars */}
    <div className="flex items-center justify-center -space-x-3">
      {[
        { emoji: '🦊', bg: '#FBF1CF', size: 'w-14 h-14 text-2xl' },
        { emoji: '🦋', bg: '#DCEAF5', size: 'w-16 h-16 text-3xl' },
        { emoji: '🐼', bg: '#E3F1E1', size: 'w-20 h-20 text-4xl z-10' },
        { emoji: '🐙', bg: '#FBE6D4', size: 'w-16 h-16 text-3xl' },
        { emoji: '🐢', bg: '#D9EFEA', size: 'w-14 h-14 text-2xl' },
      ].map((av, idx) => (
        <div
          key={idx}
          className={`${av.size} rounded-full border-[3px] border-[#FAF6EE] shadow-sm flex items-center justify-center`}
          style={{ backgroundColor: av.bg }}
        >
          {av.emoji}
        </div>
      ))}
    </div>

    {/* Cheerful trip badge */}
    <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-xs border border-[#1B4332]/10">
      <span className="material-symbols-outlined text-[18px] text-[#1B4332]">celebration</span>
      <span className="text-[13px] font-semibold text-[#1B4332]">Your crew is waiting</span>
    </div>
  </div>
);

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, joinTripByCode, showToast } = useTroupe();
  const [index, setIndex] = useState(0);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const touchStartX = useRef<number | null>(null);

  const isLast = index === SLIDES.length - 1;
  const current = SLIDES[index];

  const goNext = () => {
    if (!isLast) setIndex((i) => Math.min(SLIDES.length - 1, i + 1));
  };

  const goPrev = () => {
    setIndex((i) => Math.max(0, i - 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (delta < -45) goNext();
    else if (delta > 45) goPrev();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') goNext();
    else if (e.key === 'ArrowLeft') goPrev();
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inviteInput.trim();
    if (!raw) return;
    let code = raw;
    try {
      if (raw.includes('invite=')) {
        const url = new URL(raw.startsWith('http') ? raw : `https://troupe.app/${raw}`);
        code = url.searchParams.get('invite') ?? raw;
      }
    } catch {
      // keep raw
    }
    setShowJoinModal(false);
    if (isAuthenticated) {
      const joined = await joinTripByCode(code);
      if (joined) {
        showToast(`Joined ${joined.title}`);
        navigate('/trip');
      } else {
        showToast(`Invite code "${code}" not found`);
      }
      return;
    }
    sessionStorage.setItem('troupe_pending_invite', code);
    navigate(`/auth?invite=${encodeURIComponent(code)}`);
  };

  return (
    <div
      className="min-h-screen bg-[#EDE6D8]/50 flex justify-center"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div
        className="w-full max-w-[430px] min-h-screen bg-[#FAF6EE] text-[#1B4332] flex flex-col justify-between px-6 py-6 border-x border-[#D6CCB8]/50 select-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Top bar */}
        <header className="flex items-center justify-between min-h-[44px]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#1B4332] text-[#FAF6EE]">
              <span className="material-symbols-outlined text-[20px] icon-filled" aria-hidden="true">
                explore
              </span>
            </span>
            <span className="font-headline text-[20px] font-bold tracking-tight text-[#1B4332]">
              Troupe
            </span>
          </div>

          {!isLast && (
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="min-h-[44px] px-3 inline-flex items-center justify-center font-label text-[15px] font-semibold text-[#1B4332]/75 hover:text-[#1B4332] transition-colors"
            >
              Skip
            </button>
          )}
        </header>

        {/* Main swipeable stage */}
        <main className="flex-1 flex flex-col justify-center gap-6 py-4">
          {/* Illustration area */}
          <div
            className="w-full h-[290px] rounded-[28px] border border-[#1B4332]/10 overflow-hidden transition-colors duration-300"
            style={{ backgroundColor: current.bgTint }}
          >
            {index === 0 && <ScreenOneIllustration />}
            {index === 1 && <ScreenTwoIllustration />}
            {index === 2 && <ScreenThreeIllustration />}
            {index === 3 && <ScreenFourIllustration />}
            {index === 4 && <ScreenFiveIllustration />}
          </div>

          {/* Copy */}
          <div className="flex flex-col items-center text-center gap-2.5 px-2">
            <h1 className="font-headline text-[28px] leading-[34px] font-bold text-[#1B4332] text-balance">
              {current.headline}
            </h1>
            <p className="font-body text-[16px] leading-[24px] text-[#455A4F] max-w-[320px] text-pretty">
              {current.body}
            </p>
          </div>
        </main>

        {/* Bottom navigation & CTAs */}
        <footer className="flex flex-col items-center gap-5 pt-2 pb-2">
          {/* Page dots */}
          <div className="flex items-center justify-center gap-2" role="tablist" aria-label="Onboarding slides">
            {SLIDES.map((slide, idx) => {
              const active = idx === index;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${idx + 1} of ${SLIDES.length}`}
                  onClick={() => setIndex(idx)}
                  className={`h-2.5 rounded-full transition-all duration-300 ${
                    active ? 'w-7 bg-[#1B4332]' : 'w-2.5 bg-[#D6CCB8] hover:bg-[#1B4332]/40'
                  }`}
                />
              );
            })}
          </div>

          {!isLast ? (
            <button
              type="button"
              onClick={goNext}
              className="w-full min-h-[54px] rounded-2xl bg-[#1B4332] text-[#FAF6EE] font-label text-[16px] font-semibold hover:bg-[#2D6A4F] active:scale-[0.98] transition-all"
            >
              Next
            </button>
          ) : (
            <div className="w-full flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/trips/new')}
                className="w-full min-h-[54px] rounded-2xl bg-[#1B4332] text-[#FAF6EE] font-label text-[16px] font-semibold hover:bg-[#2D6A4F] active:scale-[0.98] transition-all"
              >
                Create a trip
              </button>
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="w-full min-h-[52px] rounded-2xl bg-transparent border-2 border-[#1B4332] text-[#1B4332] font-label text-[16px] font-semibold hover:bg-[#1B4332]/5 active:scale-[0.98] transition-all"
              >
                Join with a link
              </button>
              <div className="flex items-center justify-center gap-4 min-h-[40px]">
                <button
                  type="button"
                  onClick={() => navigate('/auth')}
                  className="font-label text-[14px] font-semibold text-[#1B4332] underline underline-offset-4 hover:opacity-80"
                >
                  Sign Up
                </button>
                <span className="text-[#D6CCB8]" aria-hidden="true">·</span>
                <p className="font-body text-[14px] text-[#455A4F]">
                  Have an account?{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/auth?mode=login')}
                    className="font-label font-semibold text-[#1B4332] underline underline-offset-4 hover:opacity-80"
                  >
                    Login
                  </button>
                </p>
              </div>
            </div>
          )}
        </footer>
      </div>

      {/* Join with link or QR modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-[#1B4332]/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-3xl bg-[#FAF6EE] border border-[#D6CCB8] p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[20px] font-bold text-[#1B4332]">
                Join a trip
              </h2>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="w-9 h-9 rounded-full hover:bg-[#EDE6D8] flex items-center justify-center text-[#1B4332]"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="flex flex-col gap-3">
              <label htmlFor="invite-code" className="text-[13px] font-semibold text-[#1B4332]">
                Paste invite link or code
              </label>
              <input
                id="invite-code"
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="e.g. TROUPE-26"
                className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-[#D6CCB8] text-[#1B4332] placeholder:text-[#847A6A] focus:outline-none focus:border-[#1B4332]"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#1B4332] text-[#FAF6EE] font-semibold hover:bg-[#2D6A4F] transition-colors"
              >
                Continue
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
