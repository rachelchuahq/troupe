import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { StatusChip } from '../components/StatusChip';
import { useTroupe } from '../context/TroupeContext';

export const PaymentsPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    markPaymentSubmitted,
    confirmPayment,
    rejectPayment,
    deletePayment,
    showToast,
  } = useTroupe();

  const [selectedReceiptName, setSelectedReceiptName] = useState<string>('');
  const isAdmin = currentRole === 'admin';

  const totalCollected = activeTrip.members.reduce((sum, m) => sum + m.amountPaid, 0);
  const myDuePayment =
    activeTrip.payments.find((p) => p.memberId === 'leo' && p.status !== 'paid') ??
    activeTrip.payments[0];
  const myPaidPayments = activeTrip.payments.filter(
    (p) => p.memberId === 'leo' && p.status === 'paid'
  );
  const proofsToReview = activeTrip.payments.filter((p) => p.status === 'review');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedReceiptName(file.name);
      showToast(`Attached ${file.name}`);
    }
  };

  return (
    <AppShell>
      {/* Page Header */}
      <section className="flex items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Payments</h1>
          <p className="font-body text-body-md text-on-surface-variant tabular-nums">
            {activeTrip.title} · ₱{totalCollected.toLocaleString()} / ₱
            {activeTrip.totalExpected.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Section 1: My Payments (Member Flow) */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg text-on-surface">My payments</h2>

        {myDuePayment && myDuePayment.status !== 'paid' && (
          <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md">
            <header className="flex items-start justify-between gap-md">
              <div className="flex flex-col gap-xs">
                <h3 className="font-body text-title-md text-on-surface">
                  {myDuePayment.title}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {myDuePayment.subtitle}
                </p>
              </div>
              <div className="flex flex-col items-end gap-xs shrink-0">
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  ₱{myDuePayment.amount.toFixed(2)}
                </span>
                <StatusChip status={myDuePayment.status} />
              </div>
            </header>

            {/* Receipt Upload */}
            <label className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-dashed border-outline-variant flex items-center justify-between gap-sm cursor-pointer hover:bg-surface-container transition-colors duration-state-change ease-state-change">
              <div className="flex items-center gap-sm min-w-0">
                <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
                  upload_file
                </span>
                <span className="font-body text-body-sm text-on-surface truncate">
                  {selectedReceiptName ||
                    myDuePayment.receiptName ||
                    'Upload receipt (optional)'}
                </span>
              </div>
              <span className="font-label text-label-sm text-primary shrink-0">Browse</span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <footer className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() =>
                  markPaymentSubmitted(
                    myDuePayment.id,
                    selectedReceiptName || myDuePayment.receiptName
                  )
                }
                className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] transition-colors duration-state-change ease-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  check_circle
                </span>
                <span className="text-label-lg">
                  {myDuePayment.status === 'review' ? 'RESUBMIT PAID PROOF' : 'PAID'}
                </span>
              </button>
            </footer>
          </article>
        )}

        {/* Paid Items */}
        {myPaidPayments.map((pay) => (
          <article
            key={pay.id}
            className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex items-center justify-between gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h3 className="font-body text-title-md text-on-surface">{pay.title}</h3>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                Due {pay.dueDate} · ₱{pay.amount.toFixed(2)}
              </p>
            </div>
            <div className="flex items-center gap-xs shrink-0">
              <StatusChip status="paid" />
              {isAdmin && (
                <button
                  type="button"
                  aria-label={`Delete ${pay.title}`}
                  onClick={() => deletePayment(pay.id)}
                  className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      {/* Section 2: Admin View — Proofs to Review */}
      {isAdmin && (
        <section className="flex flex-col gap-md">
          <div className="flex items-center justify-between gap-md">
            <h2 className="font-headline text-title-lg text-on-surface">Proofs to review</h2>
            <span className="px-sm py-[3px] rounded-full bg-[#1B2D42]/70 border border-white/25 backdrop-blur-md font-label text-label-md text-secondary tabular-nums">
              {proofsToReview.length} pending
            </span>
          </div>

          {proofsToReview.length === 0 ? (
            <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
              <p className="font-body text-body-md text-on-surface-variant">
                All submitted payment proofs have been reviewed.
              </p>
            </div>
          ) : (
            proofsToReview.map((proof) => (
              <article
                key={proof.id}
                className="rounded-lg bg-secondary-container text-on-secondary-container p-lg flex flex-col gap-md"
              >
                <header className="flex items-start justify-between gap-md">
                  <div className="flex items-center gap-md">
                    <Avatar
                      name={proof.memberName}
                      role="member"
                      avatarUrl={proof.memberAvatar}
                      size="md"
                    />
                    <div className="flex flex-col gap-xs">
                      <h3 className="font-body text-title-md text-on-secondary-container tabular-nums">
                        {proof.memberName} · ₱{proof.amount.toFixed(2)}
                      </h3>
                      <p className="font-body text-body-sm text-on-secondary-container">
                        {proof.title} · {proof.submittedAt || 'Uploaded today'}
                      </p>
                    </div>
                  </div>
                </header>

                {proof.receiptName && (
                  <div className="px-md py-sm rounded-md bg-surface-container-lowest border border-outline-variant flex items-center justify-between gap-sm">
                    <div className="flex items-center gap-sm min-w-0">
                      <span className="material-symbols-outlined text-primary text-[18px]">
                        receipt
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface truncate">
                        {proof.receiptName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => showToast(`Previewing ${proof.receiptName}`)}
                      className="font-label text-label-sm text-primary shrink-0"
                    >
                      View
                    </button>
                  </div>
                )}

                <footer className="flex items-center gap-sm">
                  <button
                    type="button"
                    onClick={() => confirmPayment(proof.id)}
                    className="flex-1 inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container transition-colors duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">Confirm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectPayment(proof.id)}
                    className="flex-1 inline-flex items-center justify-center min-h-[44px] px-lg py-sm rounded-full bg-error-container text-on-error-container font-label hover:opacity-90 transition-opacity duration-state-change ease-state-change"
                  >
                    <span className="text-label-lg">Reject</span>
                  </button>
                </footer>
              </article>
            ))
          )}
        </section>
      )}

      {/* Section 3: Member Payment Status */}
      <section className="flex flex-col gap-md">
        <h2 className="font-headline text-title-lg text-on-surface">Member status</h2>
        <article className="rounded-lg bg-surface-container-lowest border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {activeTrip.members.map((member) => (
            <Link
              key={member.id}
              to={`/members/${member.id}`}
              className="p-lg flex items-center justify-between gap-md hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-md">
                <Avatar
                  name={member.name}
                  role={member.role}
                  avatarUrl={member.avatarUrl}
                  emoji={member.emoji}
                  initials={member.initials}
                  initialsBg={member.initialsBg}
                  size="md"
                />
                <div className="flex flex-col gap-xs">
                  <span className="font-body text-title-md text-on-surface">{member.name}</span>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {member.amountDue > 0
                      ? `₱${member.amountDue.toFixed(2)} due`
                      : `₱${member.amountPaid.toFixed(2)} paid`}
                  </span>
                </div>
              </div>
              <StatusChip status={member.paymentStatus} />
            </Link>
          ))}
        </article>
      </section>
    </AppShell>
  );
};
