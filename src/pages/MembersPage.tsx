import React from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';

export const MembersPage: React.FC = () => {
  const { activeTrip, currentRole, promoteMember } = useTroupe();
  const isAdmin = currentRole === 'admin';
  const adminCount = activeTrip.members.filter((m) => m.role === 'admin').length;
  const memberCount = activeTrip.members.length - adminCount;

  return (
    <AppShell>
      {/* Page Header & Invite Action */}
      <section className="flex items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Members</h1>
          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
            {activeTrip.members.length} travelers · {adminCount} Admin, {memberCount} Members
          </p>
        </div>
        <Link
          to="/invite"
          className="inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-md bg-primary text-on-primary font-label shrink-0 hover:bg-primary-container active:scale-[0.98] transition-colors duration-state-change ease-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            person_add
          </span>
          <span className="text-label-lg">Invite</span>
        </Link>
      </section>

      {/* Roles Guide Card */}
      <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md">
        <div className="flex items-start gap-md">
          <span className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full bg-secondary text-on-secondary shrink-0">
            <span
              className="material-symbols-outlined text-[16px] icon-filled"
              aria-hidden="true"
            >
              shield_person
            </span>
          </span>
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-lg text-on-surface">Admin</span>
            <p className="font-body text-body-sm text-on-surface-variant">
              Edits main trip details, approves stops, and confirms payments.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-md pt-sm border-t border-outline-variant">
          <span className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full bg-primary-container text-on-primary-container shrink-0">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              person
            </span>
          </span>
          <div className="flex flex-col gap-xs">
            <span className="font-label text-label-lg text-on-surface">Member</span>
            <p className="font-body text-body-sm text-on-surface-variant">
              Views plans, suggests &amp; votes, marks paid, and adds expenses.
            </p>
          </div>
        </div>
      </article>

      {/* Travelers List */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg text-on-surface">Travelers</h2>
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {activeTrip.members.map((member) => (
            <div
              key={member.id}
              className="p-lg flex items-center justify-between gap-sm"
            >
              <Link
                to={`/members/${member.id}`}
                className="flex items-center gap-md min-w-0 flex-1 group"
              >
                <Avatar
                  name={member.name}
                  role={member.role}
                  avatarUrl={member.avatarUrl}
                  emoji={member.emoji}
                  initials={member.initials}
                  initialsBg={member.initialsBg}
                  size="lg"
                />
                <div className="flex flex-col gap-xs min-w-0">
                  <div className="flex items-center gap-sm">
                    <span className="font-body text-title-md text-on-surface group-hover:text-primary transition-colors truncate">
                      {member.name}
                    </span>
                    {member.role === 'admin' && (
                      <span className="px-sm py-xs rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm shrink-0">
                        Admin
                      </span>
                    )}
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant truncate tabular-nums">
                    {member.paymentNote}
                  </span>
                </div>
              </Link>

              {isAdmin && member.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => promoteMember(member.id)}
                  className="inline-flex items-center justify-center min-h-[36px] px-md py-xs rounded-full bg-surface-container-lowest border border-outline-variant text-primary font-label hover:bg-surface-container-low transition-colors duration-state-change ease-state-change shrink-0"
                >
                  <span className="text-label-sm">Make Admin</span>
                </button>
              )}
            </div>
          ))}
        </article>
      </section>
    </AppShell>
  );
};
