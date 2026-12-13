import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTroupe } from '../context/TroupeContext';
import { Avatar } from './Avatar';

interface AppShellProps {
  children: React.ReactNode;
  backTo?: string;
  pageTitle?: string;
  hideBottomNav?: boolean;
  variant?: 'default' | 'glass';
}

const LEFT_NAV_ITEMS = [
  { to: '/trip', label: 'Trip Summary', icon: 'luggage' },
  { to: '/itinerary', label: 'Itinerary', icon: 'calendar_month' },
];

const RIGHT_NAV_ITEMS = [
  { to: '/expenses', label: 'Expenses', icon: 'receipt_long' },
  { to: '/responsibilities', label: 'My Tasks', icon: 'checklist' },
];

export const AppShell: React.FC<AppShellProps> = ({
  children,
  backTo,
  pageTitle,
  hideBottomNav = false,
  variant = 'glass',
}) => {
  const isGlass = variant === 'glass';
  const { currentMember, activeTrip, toast, isAuthenticated } = useTroupe();
  const navigate = useNavigate();
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const unreadReminders = activeTrip.reminders.filter((r) => !r.isRead).length;
  const openExpensesCount =
    activeTrip.payments.filter(
      (p) => p.memberId === currentMember.id && p.status !== 'paid'
    ).length +
    activeTrip.settlements.filter(
      (s) => s.fromMemberId === currentMember.id && s.status !== 'paid'
    ).length;

  return (
    <div
      className={`min-h-screen flex justify-center ${
        isGlass ? 'bg-[#2F4358]' : 'bg-surface-container-low/60'
      }`}
    >
      <div
        style={
          isGlass
            ? {
                backgroundImage:
                  'radial-gradient(ellipse 95% 42% at 68% 6%, rgba(232,179,154,0.62), transparent 68%), linear-gradient(180deg, #6F89A6 0%, #A9B8CC 36%, #4A627B 72%, #2F4358 100%)',
              }
            : undefined
        }
        className={`w-full max-w-[430px] min-h-screen flex flex-col relative ${
          isGlass
            ? 'text-white'
            : 'bg-surface text-on-surface shadow-sm border-x border-outline-variant/40'
        } ${hideBottomNav ? 'pb-2xl' : isGlass ? 'pb-[104px]' : 'pb-[88px]'}`}
      >
        {/* Top App Bar */}
        <header
          className={`sticky top-0 z-20 px-page-margin py-md flex items-center justify-between gap-md ${
            isGlass
              ? 'bg-[#182A3D]/44 backdrop-blur-xl border-b border-white/20'
              : 'bg-surface border-b border-outline-variant'
          }`}
        >
          {backTo ? (
            <div className="flex items-center gap-md">
              <Link
                to={backTo}
                aria-label="Go back"
                className={`inline-flex items-center justify-center w-[44px] h-[44px] rounded-full border transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 ${
                  isGlass
                    ? 'bg-[#182A3D]/52 text-white border-white/30 hover:bg-[#182A3D]/70 focus-visible:ring-white'
                    : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-low focus-visible:ring-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
              </Link>
              <h1
                className={`font-headline text-title-lg ${
                  isGlass ? 'text-white' : 'text-on-surface'
                }`}
              >
                {pageTitle ?? 'Troupe'}
              </h1>
            </div>
          ) : (
            <Link to={isAuthenticated ? '/trips' : '/welcome'} className="flex items-center gap-sm group">
              <span
                className={`inline-flex items-center justify-center w-[36px] h-[36px] rounded-full ${
                  isGlass
                    ? 'bg-white/20 border border-white/35 text-white backdrop-blur-md'
                    : 'rounded-md bg-primary text-on-primary'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[20px] ${isGlass ? '' : 'icon-filled'}`}
                  aria-hidden="true"
                >
                  explore
                </span>
              </span>
              <span
                className={`font-headline text-title-lg transition-colors ${
                  isGlass ? 'text-white' : 'text-on-surface group-hover:text-primary'
                }`}
              >
                Troupe
              </span>
            </Link>
          )}

          {isAuthenticated && (
            <div className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                aria-label="Reminders & notifications"
                className={`relative inline-flex items-center justify-center w-[40px] h-[40px] rounded-full border transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 ${
                  isGlass
                    ? 'bg-[#182A3D]/52 text-white border-white/30 backdrop-blur-md hover:bg-[#182A3D]/70 focus-visible:ring-white'
                    : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-low focus-visible:ring-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  notifications
                </span>
                {unreadReminders > 0 && (
                  <span
                    aria-label={`${unreadReminders} unread notifications`}
                    className={`absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ${
                      isGlass
                        ? 'bg-[#F07A3A] text-white ring-2 ring-white/40'
                        : 'bg-secondary text-on-secondary ring-2 ring-surface-container-lowest'
                    }`}
                  >
                    {unreadReminders}
                  </span>
                )}
              </button>

              <Link
                to="/profile"
                aria-label="Your profile"
                title={`${currentMember.name} — Edit profile`}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Avatar
                  name={currentMember.name}
                  role={currentMember.role}
                  avatarUrl={currentMember.avatarUrl}
                  emoji={currentMember.emoji}
                  initials={currentMember.initials}
                  size="sm"
                  showRoleBadge={false}
                />
              </Link>
            </div>
          )}
        </header>

        {/* Main Content */}
        <main className="flex-1 px-page-margin py-lg flex flex-col gap-section">
          {children}
        </main>

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-[96px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-32px)] max-w-[398px] px-lg py-md shadow-lg flex items-center gap-sm ${
              isGlass
                ? 'rounded-full bg-white/25 backdrop-blur-xl border border-white/35 text-white'
                : 'rounded-md bg-inverse-surface text-inverse-on-surface'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[18px] icon-filled ${
                isGlass ? 'text-[#F07A3A]' : 'text-inverse-primary'
              }`}
              aria-hidden="true"
            >
              check_circle
            </span>
            <span className="font-body text-body-sm">{toast}</span>
          </div>
        )}

        {/* Bottom Tab Bar */}
        {!hideBottomNav && (
          <nav
            aria-label="Primary navigation"
            className={
              isGlass
                ? 'fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-28px)] max-w-[398px] z-30 rounded-[32px] bg-[#182A3D]/74 backdrop-blur-xl border border-white/30 px-2 py-1.5 shadow-[0_8px_32px_rgba(18,30,45,0.34)]'
                : 'fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-surface-container-lowest border-t border-outline-variant px-xs py-xs'
            }
          >
            <ul className="grid grid-cols-5 items-center">
              {LEFT_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-xs min-h-[52px] rounded-full transition-colors duration-state-change ${
                        isGlass
                          ? isActive
                            ? 'text-[#F07A3A]'
                            : 'text-white/80 hover:text-white'
                          : isActive
                            ? 'text-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="relative inline-flex items-center justify-center">
                          <span
                            className={`material-symbols-outlined text-[22px] ${
                              isActive ? 'icon-filled' : ''
                            }`}
                            aria-hidden="true"
                          >
                            {item.icon}
                          </span>
                          {item.to === '/expenses' && openExpensesCount > 0 && (
                            <span
                              aria-label={`${openExpensesCount} open expenses`}
                              className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ${
                                isGlass
                                  ? 'bg-[#F07A3A] text-white ring-2 ring-white/40'
                                  : 'bg-secondary text-on-secondary ring-2 ring-surface-container-lowest'
                              }`}
                            >
                              {openExpensesCount}
                            </span>
                          )}
                        </span>
                        <span className="font-label text-[11px] leading-tight text-center">
                          {item.label}
                        </span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}

              {/* Center + Quick Add Button */}
              <li className="flex items-center justify-center">
                <button
                  type="button"
                  aria-label="Quick add menu"
                  onClick={() => setShowQuickAdd(true)}
                  className={`inline-flex items-center justify-center w-[46px] h-[46px] rounded-full shadow-md active:scale-95 transition-all duration-state-change focus-visible:outline-none focus-visible:ring-2 ${
                    isGlass
                      ? 'bg-white text-[#2F4358] hover:bg-white/90 focus-visible:ring-white'
                      : 'bg-primary text-on-primary hover:bg-primary-container focus-visible:ring-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    add
                  </span>
                </button>
              </li>

              {RIGHT_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-xs min-h-[52px] rounded-full transition-colors duration-state-change ${
                        isGlass
                          ? isActive
                            ? 'text-[#F07A3A]'
                            : 'text-white/80 hover:text-white'
                          : isActive
                            ? 'text-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="relative inline-flex items-center justify-center">
                          <span
                            className={`material-symbols-outlined text-[22px] ${
                              isActive ? 'icon-filled' : ''
                            }`}
                            aria-hidden="true"
                          >
                            {item.icon}
                          </span>
                          {item.to === '/expenses' && openExpensesCount > 0 && (
                            <span
                              aria-label={`${openExpensesCount} open expenses`}
                              className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ${
                                isGlass
                                  ? 'bg-[#F07A3A] text-white ring-2 ring-white/40'
                                  : 'bg-secondary text-on-secondary ring-2 ring-surface-container-lowest'
                              }`}
                            >
                              {openExpensesCount}
                            </span>
                          )}
                        </span>
                        <span className="font-label text-[11px] leading-tight text-center">
                          {item.label}
                        </span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/* Full-Screen Centered Quick Add Modal */}
        {showQuickAdd && (
          <div
            onClick={() => setShowQuickAdd(false)}
            className="fixed inset-0 z-50 bg-[#2F4358]/60 backdrop-blur-md flex items-center justify-center p-4 animate-backdrop-fade"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[392px] rounded-[32px] bg-[#2C4056]/92 backdrop-blur-2xl border border-white/30 p-6 shadow-2xl flex flex-col gap-4 animate-quick-add-pop text-white"
            >
              <div className="flex items-center justify-between gap-sm">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline text-[21px] leading-[26px] font-bold text-white">
                    What shall we add?
                  </h2>
                  <span
                    className="material-symbols-outlined text-[19px] text-[#E8B39A] -rotate-12"
                    aria-hidden="true"
                  >
                    send
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close quick add menu"
                  onClick={() => setShowQuickAdd(false)}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 active:scale-95 transition-all"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {[
                  {
                    to: '/expenses/new',
                    title: 'Add an Expense',
                    subtitle: 'Split a bill or log a shared receipt',
                    icon: 'receipt_long',
                    badgeBg: 'rgba(124, 224, 166, 0.25)',
                    badgeBorder: 'rgba(124, 224, 166, 0.5)',
                    tilt: '-rotate-6',
                  },
                  {
                    to: '/reminders?compose=1',
                    title: 'Announcement',
                    subtitle: 'Post a group note to Trip Summary',
                    icon: 'campaign',
                    badgeBg: 'rgba(240, 122, 58, 0.28)',
                    badgeBorder: 'rgba(240, 122, 58, 0.55)',
                    tilt: 'rotate-6',
                  },
                  {
                    to: '/itinerary?compose=1',
                    title: 'Add Itinerary Suggestion',
                    subtitle: 'Pitch a place or activity for the day timeline',
                    icon: 'add_location_alt',
                    badgeBg: 'rgba(169, 184, 204, 0.28)',
                    badgeBorder: 'rgba(255, 255, 255, 0.45)',
                    tilt: '-rotate-6',
                  },
                  {
                    to: '/suggestions?compose=1',
                    title: 'Add a Poll',
                    subtitle: 'Create a poll for the group to vote on',
                    icon: 'how_to_vote',
                    badgeBg: 'rgba(232, 179, 154, 0.28)',
                    badgeBorder: 'rgba(232, 179, 154, 0.55)',
                    tilt: 'rotate-6',
                  },
                ].map((opt, idx) => (
                  <button
                    key={opt.to}
                    type="button"
                    onClick={() => {
                      setShowQuickAdd(false);
                      navigate(opt.to);
                    }}
                    style={{
                      animationDelay: `${idx * 55}ms`,
                    }}
                    className="w-full min-h-[72px] px-4 py-3.5 rounded-[24px] bg-white/14 border border-white/25 hover:bg-white/22 flex items-center justify-between gap-3.5 text-left active:scale-[0.97] transition-all duration-150 animate-quick-add-pop"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        style={{
                          backgroundColor: opt.badgeBg,
                          borderColor: opt.badgeBorder,
                        }}
                        className={`relative inline-flex items-center justify-center w-11 h-11 rounded-2xl border text-white shrink-0 ${opt.tilt}`}
                      >
                        <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                          {opt.icon}
                        </span>
                        <span
                          className="absolute -top-1 -right-1 text-[10px] leading-none text-white"
                          aria-hidden="true"
                        >
                          ✦
                        </span>
                      </span>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-headline text-[15px] font-bold text-white">
                          {opt.title}
                        </span>
                        <span className="font-body text-[12px] leading-snug text-white/75">
                          {opt.subtitle}
                        </span>
                      </div>
                    </div>
                    <span
                      className="material-symbols-outlined text-[20px] text-white/60 shrink-0"
                      aria-hidden="true"
                    >
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
