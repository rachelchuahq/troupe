import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';

export const TransactionsPage: React.FC = () => {
  const { activeTrip, deleteExpense } = useTroupe();
  const [reviewReceiptId, setReviewReceiptId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const totalShared = activeTrip.expenses.reduce((sum, e) => sum + e.amount, 0);
  const openSplits = activeTrip.expenses.filter((e) => e.status === 'pending').length;
  const paidReceiptsCount = activeTrip.expenses.filter((e) => e.status === 'paid').length;

  return (
    <AppShell backTo="/expenses" pageTitle="All transactions">
      <section className="flex items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h2 className="font-headline text-headline-lg text-on-surface">
            Recent receipts
          </h2>
          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
            {activeTrip.expenses.length} transactions · {paidReceiptsCount} paid · {openSplits} open
          </p>
        </div>
        <Link
          to="/expenses/new"
          className="inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-full bg-primary text-on-primary font-label shrink-0 hover:bg-primary-container transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span className="text-label-lg">Add</span>
        </Link>
      </section>

      {activeTrip.expenses.length > 0 && (
        <div className="rounded-md bg-surface-container-low border border-outline-variant px-md py-sm flex items-center justify-between gap-sm">
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Total spent: <strong className="text-on-surface">₱{totalShared.toFixed(2)}</strong>
          </span>
          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
            {paidReceiptsCount} paid · {openSplits} open
          </span>
        </div>
      )}

      <section className="flex flex-col gap-md">
        {activeTrip.expenses.length === 0 ? (
          <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No shared expenses yet. Tap &ldquo;Add&rdquo; to log one.
            </p>
          </div>
        ) : (
          activeTrip.expenses.map((exp) => {
            const perPerson =
              exp.splitMemberIds.length > 0
                ? exp.amount / exp.splitMemberIds.length
                : exp.amount;
            const isDeleting = confirmDeleteId === exp.id;
            return (
              <article
                key={exp.id}
                className="relative rounded-lg bg-surface-container-lowest border border-outline-variant p-lg overflow-hidden"
              >
                <div
                  className={`flex flex-col gap-sm transition-all duration-surface-enter ${
                    isDeleting ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                  }`}
                >
                  <header className="flex items-start justify-between gap-md">
                    <div className="flex flex-col gap-xs">
                      <h3 className="font-body text-title-md text-on-surface">{exp.title}</h3>
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        Paid by {exp.paidByName} · Split {exp.splitMemberIds.length} ways (₱
                        {perPerson.toFixed(2)})
                      </p>
                      {exp.itineraryStopTitle && (
                        <Link
                          to="/itinerary"
                          className="inline-flex items-center gap-xs text-primary font-label text-label-sm hover:underline mt-[2px]"
                        >
                          <span
                            className="material-symbols-outlined text-[14px]"
                            aria-hidden="true"
                          >
                            calendar_month
                          </span>
                          <span>{exp.itineraryStopTitle}</span>
                        </Link>
                      )}
                    </div>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums shrink-0">
                      ₱{exp.amount.toFixed(2)}
                    </span>
                  </header>

                  <div className="flex items-center justify-between gap-md pt-xs border-t border-outline-variant">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {exp.dateLabel}
                    </span>
                    <div className="flex items-center gap-xs">
                      <StatusChip status={exp.status} />
                      <button
                        type="button"
                        onClick={() =>
                          setReviewReceiptId((prev) => (prev === exp.id ? null : exp.id))
                        }
                        aria-label={`Review ${exp.title}`}
                        className={`inline-flex items-center gap-[3px] min-h-[30px] px-sm rounded-full border font-label text-[11px] transition-colors ${
                          reviewReceiptId === exp.id
                            ? 'bg-primary-95 text-primary-20 border-primary'
                            : 'bg-surface-container-low text-primary border-outline-variant hover:bg-surface-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">visibility</span>
                        <span>Review</span>
                      </button>
                      <Link
                        to={`/expenses/${exp.id}/edit`}
                        aria-label={`Edit ${exp.title}`}
                        className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </Link>
                      <button
                        type="button"
                        aria-label={`Delete ${exp.title}`}
                        onClick={() => setConfirmDeleteId(exp.id)}
                        className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </div>

                  {reviewReceiptId === exp.id && (
                    <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-sm">
                      <div className="flex items-center justify-between gap-sm">
                        <span className="font-label text-label-md text-on-surface">
                          Split breakdown ({exp.category})
                        </span>
                        <span className="font-mono text-mono-sm text-primary tabular-nums">
                          Total ₱{exp.amount.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex flex-col gap-xs">
                        {exp.splitMemberIds.map((mId) => {
                          const member = activeTrip.members.find((m) => m.id === mId);
                          const memberShare =
                            exp.splitAmounts && typeof exp.splitAmounts[mId] === 'number'
                              ? exp.splitAmounts[mId]
                              : perPerson;
                          return (
                            <div
                              key={mId}
                              className="flex items-center justify-between text-body-sm"
                            >
                              <span className="text-on-surface">
                                {member?.name ?? 'Traveler'}
                                {mId === exp.paidById ? ' (Paid)' : ''}
                              </span>
                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                ₱{memberShare.toFixed(2)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <ConfirmDeleteOverlay
                  open={isDeleting}
                  subtitle={`${exp.title} · ₱${exp.amount.toFixed(2)}`}
                  onConfirm={() => {
                    deleteExpense(exp.id);
                    setConfirmDeleteId(null);
                  }}
                  onCancel={() => setConfirmDeleteId(null)}
                />
              </article>
            );
          })
        )}
      </section>
    </AppShell>
  );
};
