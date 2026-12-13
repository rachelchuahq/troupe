import React from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';

export const MemberDetailPage: React.FC = () => {
  const { memberId } = useParams<{ memberId: string }>();
  const { activeTrip, currentMember, currentRole, confirmPayment } = useTroupe();

  const member =
    activeTrip.members.find((m) => m.id === memberId) ??
    activeTrip.members[1] ??
    activeTrip.members[0];

  if (member.id !== currentMember.id) {
    return <Navigate to="/members" replace />;
  }
  const isAdmin = currentRole === 'admin';

  const memberPayments = activeTrip.payments.filter((p) => p.memberId === member.id);
  const pendingPayment = memberPayments.find(
    (p) => p.status === 'review' || p.status === 'pending' || p.status === 'overdue'
  );
  const confirmedPayments = memberPayments.filter((p) => p.status === 'paid');

  // Ideas & Suggestions summary for this member
  const memberSuggestions = activeTrip.suggestions.filter(
    (s) => s.suggestedById === member.id
  );
  const votesCastCount = activeTrip.suggestions.filter((s) =>
    s.votes.includes(member.id)
  ).length;

  // Shared Expenses summary for this member (paid by or split with them)
  const memberExpenses = activeTrip.expenses.filter(
    (e) => e.paidById === member.id || e.splitMemberIds.includes(member.id)
  );
  const totalPaidForGroup = activeTrip.expenses
    .filter((e) => e.paidById === member.id)
    .reduce((sum, e) => sum + e.amount, 0);

  // Per-counterparty netted balance for this member from activeTrip.settlements
  const { totalTheyOwe, totalOwedToThem, memberNetBalance } = (() => {
    const settlements = activeTrip.settlements ?? [];
    const oweByOther = new Map<string, number>();
    const owedByOther = new Map<string, number>();

    settlements.forEach((s) => {
      if (s.status === 'paid') return;
      const remCents = Math.round(Math.max(0, s.totalAmount - s.paidAmount) * 100);
      if (s.fromMemberId === member.id) {
        oweByOther.set(s.toMemberId, (oweByOther.get(s.toMemberId) ?? 0) + remCents);
      } else if (s.toMemberId === member.id) {
        owedByOther.set(s.fromMemberId, (owedByOther.get(s.fromMemberId) ?? 0) + remCents);
      }
    });

    let oweCents = 0;
    let owedCents = 0;
    const allOthers = new Set([...oweByOther.keys(), ...owedByOther.keys()]);
    allOthers.forEach((otherId) => {
      const o = oweByOther.get(otherId) ?? 0;
      const d = owedByOther.get(otherId) ?? 0;
      if (o > d) oweCents += o - d;
      else if (d > o) owedCents += d - o;
    });

    const theyOwe = oweCents / 100;
    const owedToThem = owedCents / 100;
    return {
      totalTheyOwe: theyOwe,
      totalOwedToThem: owedToThem,
      memberNetBalance: Number((owedToThem - theyOwe).toFixed(2)),
    };
  })();

  const firstName = member.name.split(' ')[0];

  return (
    <AppShell backTo="/members" pageTitle="Member profile">
      {/* Member Balance Summary Card */}
      <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md">
        <div className="flex items-center gap-md">
          <Avatar
            name={member.name}
            role={member.role}
            avatarUrl={member.avatarUrl}
            emoji={member.emoji}
            initials={member.initials}
            initialsBg={member.initialsBg}
            size="lg"
            showRoleBadge={false}
          />
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="font-label text-label-md text-on-surface-variant">
              {firstName}&apos;s balance
            </span>
            <span
              className={`font-headline text-headline-lg tabular-nums ${
                memberNetBalance < 0 ? 'text-secondary' : 'text-success'
              }`}
            >
              {memberNetBalance < 0
                ? `−₱${Math.abs(memberNetBalance).toFixed(2)}`
                : `₱${memberNetBalance.toFixed(2)}`}
            </span>
            <p className="font-body text-body-sm text-on-surface-variant">
              {memberNetBalance < 0
                ? `Net amount ${firstName} owes the group across shared expenses`
                : memberNetBalance > 0
                  ? `Net amount other travelers owe ${firstName}`
                  : `${firstName} doesn’t owe anyone and nobody owes ${firstName}`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-sm pt-sm border-t border-outline-variant">
          <div className="rounded-md bg-surface-container-low px-md py-sm flex flex-col gap-[2px]">
            <span className="font-label text-label-sm text-on-surface-variant">
              {firstName} owes
            </span>
            <span className="font-mono text-mono-md text-secondary tabular-nums">
              ₱{totalTheyOwe.toFixed(2)}
            </span>
          </div>
          <div className="rounded-md bg-surface-container-low px-md py-sm flex flex-col gap-[2px]">
            <span className="font-label text-label-sm text-on-surface-variant">
              People owe {firstName}
            </span>
            <span className="font-mono text-mono-md text-success tabular-nums">
              ₱{totalOwedToThem.toFixed(2)}
            </span>
          </div>
        </div>
      </article>

      {/* Profile Hero Card */}
      <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col items-center text-center gap-md">
        <Avatar
          name={member.name}
          role={member.role}
          avatarUrl={member.avatarUrl}
          emoji={member.emoji}
          initials={member.initials}
          initialsBg={member.initialsBg}
          size="xl"
          className="border-2"
        />

        <div className="flex flex-col items-center gap-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">{member.name}</h2>
          <div className="flex items-center gap-sm">
            <span
              className={`px-md py-xs rounded-full font-label text-label-md ${
                member.role === 'admin'
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'bg-surface-container text-on-surface'
              }`}
            >
              {member.role === 'admin' ? 'Admin' : 'Member'}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Joined {member.joinedAt}
            </span>
          </div>
        </div>

        <div className="w-full grid grid-cols-2 items-stretch gap-md pt-sm border-t border-outline-variant">
          <div className="flex flex-col items-center gap-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Trip paid
            </span>
            <span className="font-headline text-title-lg text-on-surface tabular-nums">
              ₱{member.amountPaid.toFixed(2)}
            </span>
          </div>
          <div className="flex flex-col items-center gap-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Expense balance
            </span>
            <span
              className={`font-headline text-title-lg tabular-nums ${
                member.expenseBalance < 0 ? 'text-secondary' : 'text-success'
              }`}
            >
              {member.expenseBalance < 0
                ? `-₱${Math.abs(member.expenseBalance).toFixed(2)}`
                : `+₱${member.expenseBalance.toFixed(2)}`}
            </span>
          </div>
        </div>
      </article>

      {/* Admin Confirmation Card (Pending Payment) */}
      {isAdmin && pendingPayment && (
        <article className="rounded-lg bg-secondary-container text-on-secondary-container p-lg flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <div className="flex items-center gap-sm">
              <h3 className="font-body text-title-md text-on-secondary-container tabular-nums">
                {pendingPayment.title} · ₱{pendingPayment.amount.toFixed(2)}
              </h3>
              <StatusChip status={pendingPayment.status} />
            </div>
            <p className="font-body text-body-sm text-on-secondary-container tabular-nums">
              {pendingPayment.status === 'review'
                ? `${member.name.split(' ')[0]} marked this paid today. Confirm receipt.`
                : `Due ${pendingPayment.dueDate}. Mark confirmed once received.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => confirmPayment(pendingPayment.id)}
            className="w-full inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container transition-colors duration-state-change ease-state-change"
          >
            <span className="text-label-lg tabular-nums">
              Confirm ₱{pendingPayment.amount.toFixed(2)} payment
            </span>
          </button>
        </article>
      )}

      {/* Ideas & Suggestions Summary */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <h3 className="font-headline text-title-lg text-on-surface">
            Ideas &amp; suggestions
          </h3>
          <Link to="/suggestions" className="font-label text-label-md text-primary tabular-nums">
            {memberSuggestions.length} pitched · {votesCastCount} votes
          </Link>
        </div>
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {memberSuggestions.length === 0 ? (
            <div className="p-lg text-body-md text-on-surface-variant">
              {member.name.split(' ')[0]} hasn’t pitched any ideas yet ({votesCastCount} poll{' '}
              {votesCastCount === 1 ? 'vote' : 'votes'} cast).
            </div>
          ) : (
            memberSuggestions.map((sug) => (
              <div key={sug.id} className="p-lg flex items-start justify-between gap-md">
                <div className="flex flex-col gap-xs min-w-0">
                  <span className="font-body text-title-md text-on-surface">
                    {sug.title}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {sug.dayLabel} · {sug.votes.length} votes
                  </span>
                  {sug.linkUrl && (
                    <a
                      href={sug.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-xs text-primary font-label text-label-sm hover:underline"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        open_in_new
                      </span>
                      <span>View link</span>
                    </a>
                  )}
                </div>
                <StatusChip
                  status={
                    sug.status === 'approved'
                      ? 'confirmed'
                      : sug.status === 'declined'
                        ? 'overdue'
                        : 'pending'
                  }
                  label={
                    sug.status === 'approved'
                      ? 'Approved'
                      : sug.status === 'declined'
                        ? 'Declined'
                        : 'Pending'
                  }
                />
              </div>
            ))
          )}
        </article>
      </section>

      {/* Shared Expenses Summary */}
      <section className="flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <h3 className="font-headline text-title-lg text-on-surface">Shared expenses</h3>
          <Link to="/expenses" className="font-label text-label-md text-primary tabular-nums">
            Paid ₱{totalPaidForGroup.toFixed(2)}
          </Link>
        </div>
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {memberExpenses.length === 0 ? (
            <div className="p-lg text-body-md text-on-surface-variant">
              No shared expenses recorded for {member.name.split(' ')[0]} yet.
            </div>
          ) : (
            memberExpenses.map((exp) => {
              const perPerson =
                exp.splitMemberIds.length > 0
                  ? exp.amount / exp.splitMemberIds.length
                  : exp.amount;
              const paidByThem = exp.paidById === member.id;
              return (
                <div key={exp.id} className="p-lg flex items-center justify-between gap-md">
                  <div className="flex flex-col gap-xs min-w-0">
                    <span className="font-body text-title-md text-on-surface truncate">
                      {exp.title}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {paidByThem
                        ? `Paid ₱${exp.amount.toFixed(2)} · Share ₱${perPerson.toFixed(2)}`
                        : `Paid by ${exp.paidByName} · Share ₱${perPerson.toFixed(2)}`}
                    </span>
                  </div>
                  <StatusChip status={exp.status} />
                </div>
              );
            })
          )}
        </article>
      </section>

      {/* Payment History */}
      <section className="flex flex-col gap-md">
        <h3 className="font-headline text-title-lg text-on-surface">Trip payments</h3>
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {confirmedPayments.length === 0 ? (
            <div className="p-lg text-body-md text-on-surface-variant">
              No confirmed payment milestones recorded yet.
            </div>
          ) : (
            confirmedPayments.map((pay) => (
              <div key={pay.id} className="p-lg flex items-center justify-between gap-md">
                <div className="flex flex-col gap-xs">
                  <span className="font-body text-title-md text-on-surface">
                    {pay.title}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {pay.confirmedAt || `Due ${pay.dueDate}`} · ₱{pay.amount.toFixed(2)}
                  </span>
                </div>
                <StatusChip status="paid" />
              </div>
            ))
          )}
        </article>
      </section>
    </AppShell>
  );
};
