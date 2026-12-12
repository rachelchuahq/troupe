import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTroupe } from '../context/TroupeContext';
import { Avatar } from './Avatar';

interface AppShellProps {
  children: React.ReactNode;
  backTo?: string;
  pageTitle?: string;
  hideBottomNav?: boolean;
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
}) => {
  const { currentMember, activeTrip, toast } = useTroupe();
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
    <div className="min-h-screen bg-surface-container-low/60 flex justify-center">
      <div
        className={`w-full max-w-[430px] min-h-screen bg-surface text-on-surface flex flex-col relative shadow-sm border-x border-outline-variant/40 ${
          hideBottomNav ? 'pb-2xl' : 'pb-[88px]'
        }`}
      >
        {/* Top App Bar */}
        <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-page-margin py-md flex items-center justify-between gap-md">
          {backTo ? (
            <div className="flex items-center gap-md">
              <Link
                to={backTo}
                aria-label="Go back"
                className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
              </Link>
              <h1 className="font-headline text-title-lg text-on-surface">
                {pageTitle ?? 'Troupe'}
              </h1>
            </div>
          ) : (
            <Link to="/trips" className="flex items-center gap-sm group">
              <span className="inline-flex items-center justify-center w-[36px] h-[36px] rounded-md bg-primary text-on-primary">
                <span
                  className="material-symbols-outlined text-[20px] icon-filled"
                  aria-hidden="true"
                >
                  explore
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface group-hover:text-primary transition-colors">
                Troupe
              </span>
            </Link>
          )}

          <div className="flex items-center gap-sm">
            <button
              type="button"
              onClick={() => navigate('/reminders')}
              aria-label="Reminders & notifications"
              className="relative inline-flex items-center justify-center w-[40px] h-[40px] rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notifications
              </span>
              {unreadReminders > 0 && (
                <span
                  aria-label={`${unreadReminders} unread notifications`}
                  className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-secondary text-on-secondary font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ring-2 ring-surface-container-lowest"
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
            className="fixed bottom-[84px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-32px)] max-w-[398px] rounded-md bg-inverse-surface text-inverse-on-surface px-lg py-md shadow-lg flex items-center gap-sm"
          >
            <span
              className="material-symbols-outlined text-inverse-primary text-[18px] icon-filled"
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
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-surface-container-lowest border-t border-outline-variant px-xs py-xs"
          >
            <ul className="grid grid-cols-5 items-center">
              {LEFT_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-xs min-h-[52px] rounded-md transition-colors duration-state-change ${
                        isActive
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
                              className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-secondary text-on-secondary font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ring-2 ring-surface-container-lowest"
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
                  className="inline-flex items-center justify-center w-[48px] h-[48px] rounded-full bg-primary text-on-primary shadow-md hover:bg-primary-container active:scale-95 transition-all duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    add
                  </span>
                </button>
              </li>

              {RIGHT_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-xs min-h-[52px] rounded-md transition-colors duration-state-change ${
                        isActive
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
                              className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-secondary text-on-secondary font-mono text-[10px] font-bold leading-[16px] text-center tabular-nums ring-2 ring-surface-container-lowest"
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
            className="fixed inset-0 z-50 bg-[#FAF6EE]/75 backdrop-blur-md flex items-center justify-center p-4 animate-backdrop-fade"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[392px] rounded-[28px] bg-[#FDFBF7] border border-[#D6CCB8]/70 p-6 shadow-2xl flex flex-col gap-4 animate-quick-add-pop"
            >
              <div className="flex items-center justify-between gap-sm">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline text-[21px] leading-[26px] font-bold text-[#1B4332]">
                    What shall we add?
                  </h2>
                  <span
                    className="material-symbols-outlined text-[19px] text-[#5FAFA0] -rotate-12"
                    aria-hidden="true"
                  >
                    send
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close quick add menu"
                  onClick={() => setShowQuickAdd(false)}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F4EFE4] text-[#1B4332] hover:bg-[#EDE6D8] active:scale-95 transition-all"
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
                    cardBg: '#E3F1E1',
                    border: 'rgba(111, 175, 123, 0.45)',
                    badgeBg: '#6FAF7B',
                    tilt: '-rotate-6',
                  },
                  {
                    to: '/reminders?compose=1',
                    title: 'Announcement',
                    subtitle: 'Post a group note to Trip Summary',
                    icon: 'campaign',
                    cardBg: '#FBF1CF',
                    border: 'rgba(227, 185, 60, 0.45)',
                    badgeBg: '#E3B93C',
                    tilt: 'rotate-6',
                  },
                  {
                    to: '/itinerary?compose=1',
                    title: 'Add Itinerary Suggestion',
                    subtitle: 'Pitch a place or activity for the day timeline',
                    icon: 'add_location_alt',
                    cardBg: '#D9EFEA',
                    border: 'rgba(95, 175, 160, 0.45)',
                    badgeBg: '#5FAFA0',
                    tilt: '-rotate-6',
                  },
                  {
                    to: '/suggestions?compose=1',
                    title: 'Add a Poll',
                    subtitle: 'Create a poll for the group to vote on',
                    icon: 'how_to_vote',
                    cardBg: '#ECE6F5',
                    border: 'rgba(167, 147, 204, 0.45)',
                    badgeBg: '#A793CC',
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
                      backgroundColor: opt.cardBg,
                      borderColor: opt.border,
                      animationDelay: `${idx * 55}ms`,
                    }}
                    className="w-full min-h-[72px] px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-3.5 text-left active:scale-[0.97] hover:brightness-[0.98] transition-all duration-150 animate-quick-add-pop"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        style={{ backgroundColor: opt.badgeBg }}
                        className={`relative inline-flex items-center justify-center w-11 h-11 rounded-2xl text-white shadow-xs shrink-0 ${opt.tilt}`}
                      >
                        <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                          {opt.icon}
                        </span>
                        <span
                          className="absolute -top-1 -right-1 text-[10px] leading-none text-white drop-shadow-xs"
                          aria-hidden="true"
                        >
                          ✦
                        </span>
                      </span>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-headline text-[15px] font-bold text-[#1B4332]">
                          {opt.title}
                        </span>
                        <span className="font-body text-[12px] leading-snug text-[#455A4F]">
                          {opt.subtitle}
                        </span>
                      </div>
                    </div>
                    <span
                      className="material-symbols-outlined text-[20px] text-[#1B4332]/55 shrink-0"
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
