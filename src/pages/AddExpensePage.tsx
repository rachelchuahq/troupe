import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { useTroupe } from '../context/TroupeContext';
import { formatShortDate, openDatePicker, toIsoDateString } from '../lib/dateUtils';
import type { ExpenseItem } from '../types/troupe';

function dateLabelToIso(label?: string, fallbackYear = new Date().getFullYear()): string {
  if (!label) return toIsoDateString(new Date());
  const parsed = new Date(`${label} ${fallbackYear}`);
  if (!Number.isNaN(parsed.getTime())) {
    return toIsoDateString(parsed);
  }
  return toIsoDateString(new Date());
}

function isoToDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return formatShortDate(new Date());
  return formatShortDate(new Date(y, m - 1, d));
}

function buildEqualMap(total: number, ids: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  if (ids.length === 0 || total <= 0) {
    ids.forEach((id) => {
      map[id] = '';
    });
    return map;
  }
  const base = Math.floor((total / ids.length) * 100) / 100;
  let remainderCents = Math.round((total - base * ids.length) * 100);
  ids.forEach((id) => {
    const extra = remainderCents > 0 ? 0.01 : 0;
    if (remainderCents > 0) remainderCents -= 1;
    map[id] = (base + extra).toFixed(2);
  });
  return map;
}

interface AddExpensePrefillState {
  title?: string;
  amount?: number | string;
  category?: ExpenseItem['category'];
  splitMemberIds?: string[];
  itineraryStopId?: string;
  itineraryStopTitle?: string;
}

export const AddExpensePage: React.FC = () => {
  const { expenseId } = useParams<{ expenseId?: string }>();
  const location = useLocation();
  const prefill = (location.state as AddExpensePrefillState | null) ?? null;
  const { activeTrip, currentMember, addExpense, updateExpense } = useTroupe();
  const navigate = useNavigate();

  const existingExpense = expenseId
    ? activeTrip.expenses.find((e) => e.id === expenseId)
    : undefined;
  const isEditing = Boolean(existingExpense);

  const [title, setTitle] = useState(
    existingExpense?.title ?? prefill?.title ?? ''
  );
  const [amount, setAmount] = useState(
    existingExpense
      ? String(existingExpense.amount)
      : prefill?.amount !== undefined && prefill?.amount !== ''
        ? String(prefill.amount)
        : ''
  );
  const [paidById, setPaidById] = useState(
    existingExpense?.paidById ?? currentMember.id
  );
  const [splitIds, setSplitIds] = useState<string[]>(
    existingExpense?.splitMemberIds ??
      (prefill?.splitMemberIds && prefill.splitMemberIds.length > 0
        ? prefill.splitMemberIds
        : activeTrip.members.map((m) => m.id))
  );
  const [memberAmounts, setMemberAmounts] = useState<Record<string, string>>(() => {
    if (existingExpense?.splitAmounts) {
      const m: Record<string, string> = {};
      Object.entries(existingExpense.splitAmounts).forEach(([k, v]) => {
        m[k] = v.toFixed(2);
      });
      return m;
    }
    if (existingExpense) {
      return buildEqualMap(existingExpense.amount, existingExpense.splitMemberIds);
    }
    return {};
  });
  const [isCustomSplit, setIsCustomSplit] = useState<boolean>(
    Boolean(existingExpense?.splitAmounts)
  );
  const [category, setCategory] = useState<ExpenseItem['category']>(
    existingExpense?.category ?? prefill?.category ?? 'dining'
  );
  const tripStartYear = Number(activeTrip.startDate?.split('-')[0]) || new Date().getFullYear();
  const [logIsoDate, setLogIsoDate] = useState(() =>
    existingExpense?.dateLabel
      ? dateLabelToIso(existingExpense.dateLabel, tripStartYear)
      : toIsoDateString(new Date())
  );
  const [status, setStatus] = useState<ExpenseItem['status']>(
    existingExpense?.status ?? 'pending'
  );

  const parsedAmount = parseFloat(amount) || 0;

  useEffect(() => {
    if (!existingExpense && !(prefill?.splitMemberIds && prefill.splitMemberIds.length > 0)) {
      const allIds = activeTrip.members.map((m) => m.id);
      setSplitIds(allIds);
      if (!isCustomSplit) {
        setMemberAmounts(buildEqualMap(parsedAmount, allIds));
      }
    }
  }, [activeTrip.id, activeTrip.members.length]);

  // Auto-rebalance equal amounts when total or selected members change (unless custom edited)
  useEffect(() => {
    if (!isCustomSplit) {
      setMemberAmounts(buildEqualMap(parsedAmount, splitIds));
    }
  }, [parsedAmount, splitIds, isCustomSplit]);

  const splitTotal = Number(
    splitIds
      .reduce((sum, id) => sum + (parseFloat(memberAmounts[id] ?? '0') || 0), 0)
      .toFixed(2)
  );
  const diff = Number((parsedAmount - splitTotal).toFixed(2));
  const isMismatch = parsedAmount > 0 && Math.abs(diff) > 0.01;
  const allSelected = splitIds.length === activeTrip.members.length;

  const toggleMember = (id: string) => {
    setSplitIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!prev.includes(id) && isCustomSplit && !memberAmounts[id]) {
        setMemberAmounts((cur) => ({ ...cur, [id]: '0.00' }));
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    const next = allSelected ? [] : activeTrip.members.map((m) => m.id);
    setSplitIds(next);
    if (!isCustomSplit) {
      setMemberAmounts(buildEqualMap(parsedAmount, next));
    }
  };

  const handleMemberAmountChange = (memberId: string, val: string) => {
    setIsCustomSplit(true);
    setMemberAmounts((prev) => ({ ...prev, [memberId]: val }));
    if (!splitIds.includes(memberId) && (parseFloat(val) || 0) > 0) {
      setSplitIds((prev) => [...prev, memberId]);
    }
  };

  const handleResetEqual = () => {
    setIsCustomSplit(false);
    setMemberAmounts(buildEqualMap(parsedAmount, splitIds));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || parsedAmount <= 0 || splitIds.length === 0 || isMismatch) return;
    const formattedDateLabel = isoToDateLabel(logIsoDate);

    const numericSplits: Record<string, number> = {};
    splitIds.forEach((id) => {
      numericSplits[id] = Number((parseFloat(memberAmounts[id] ?? '0') || 0).toFixed(2));
    });

    if (existingExpense) {
      updateExpense(existingExpense.id, {
        title: title.trim(),
        amount: parsedAmount,
        paidById,
        splitMemberIds: splitIds,
        splitAmounts: numericSplits,
        category,
        dateLabel: formattedDateLabel,
        status,
      });
    } else {
      addExpense({
        title: title.trim(),
        amount: parsedAmount,
        paidById,
        splitMemberIds: splitIds,
        splitAmounts: numericSplits,
        category,
        dateLabel: formattedDateLabel,
        itineraryStopId: prefill?.itineraryStopId,
        itineraryStopTitle: prefill?.itineraryStopTitle,
      });
    }
    navigate('/expenses');
  };

  return (
    <AppShell
      backTo="/expenses"
      pageTitle={isEditing ? 'Edit expense' : 'Add expense'}
      hideBottomNav
    >
      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-surface-container-lowest border border-outline-variant p-xl flex flex-col gap-lg"
      >
        <div className="flex flex-col gap-xs">
          <label htmlFor="exp-title" className="font-label text-label-lg text-on-surface">
            What was it for?
          </label>
          <input
            id="exp-title"
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Gelato & espresso"
            className="w-full min-h-[48px] px-lg py-md rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="exp-amount" className="font-label text-label-md text-on-surface">
              Total amount (₱)
            </label>
            <input
              id="exp-amount"
              required
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[48px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="exp-date" className="font-label text-label-md text-on-surface">
              Log Date
            </label>
            <input
              id="exp-date"
              type="date"
              required
              value={logIsoDate}
              onClick={openDatePicker}
              onChange={(e) => setLogIsoDate(e.target.value)}
              className="w-full min-h-[48px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="exp-payer" className="font-label text-label-md text-on-surface">
              Paid by
            </label>
            <select
              id="exp-payer"
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md"
            >
              {activeTrip.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="exp-cat" className="font-label text-label-md text-on-surface">
              Category
            </label>
            <select
              id="exp-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseItem['category'])}
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md"
            >
              <option value="flight">Flight</option>
              <option value="accommodation">Accommodation</option>
              <option value="dining">Food/Dining</option>
              <option value="transport">Transport</option>
              <option value="shopping">Shopping</option>
              <option value="activities">Activities</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        {isEditing && (
          <div className="flex flex-col gap-xs">
            <label htmlFor="exp-status" className="font-label text-label-md text-on-surface">
              Status
            </label>
            <select
              id="exp-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ExpenseItem['status'])}
              className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md"
            >
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
            </select>
          </div>
        )}

        {/* Split Between — Full Trip Member List with Editable Amounts */}
        <div className="flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-lg text-on-surface">
              Split between ({splitIds.length} of {activeTrip.members.length})
            </span>
            <div className="flex items-center gap-md">
              {isCustomSplit && (
                <button
                  type="button"
                  onClick={handleResetEqual}
                  className="font-label text-label-sm text-primary hover:underline"
                >
                  Split equally
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleAll}
                className="font-label text-label-sm text-primary hover:underline"
              >
                {allSelected ? 'Clear all' : 'Select all'}
              </button>
            </div>
          </div>

          <div className="rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden bg-surface-container-low/50">
            {activeTrip.members.map((m) => {
              const selected = splitIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  className="px-md py-sm flex items-center justify-between gap-sm hover:bg-surface-container-low transition-colors"
                >
                  <label className="flex items-center gap-sm min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleMember(m.id)}
                      className="w-[18px] h-[18px] rounded text-primary border-outline-variant focus:ring-primary"
                    />
                    <Avatar
                      name={m.name}
                      role={m.role}
                      avatarUrl={m.avatarUrl}
                      emoji={m.emoji}
                      initials={m.initials}
                      initialsBg={m.initialsBg}
                      size="xs"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-md text-on-surface truncate">
                        {m.name}
                      </span>
                      <span className="font-body text-[11px] text-on-surface-variant">
                        {m.role === 'admin' ? 'Admin' : 'Member'}
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center gap-[4px] shrink-0">
                    <span className="font-mono text-mono-sm text-on-surface-variant">₱</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!selected}
                      aria-label={`${m.name} share amount`}
                      value={selected ? (memberAmounts[m.id] ?? '') : '0.00'}
                      onChange={(e) => handleMemberAmountChange(m.id, e.target.value)}
                      className={`w-[88px] min-h-[36px] px-sm py-xs rounded-sm border font-mono text-mono-sm text-right tabular-nums focus:outline-none focus:ring-2 ${
                        !selected
                          ? 'bg-surface-container text-on-surface-variant/50 border-outline-variant/50 cursor-not-allowed'
                          : isMismatch
                            ? 'bg-surface-container-lowest text-error border-error focus:border-error focus:ring-error'
                            : 'bg-surface-container-lowest text-on-surface border-outline-variant focus:border-primary focus:ring-primary'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Split Total Summary — Turns Red if it doesn't match Total Amount */}
          <div
            role="status"
            aria-live="polite"
            className={`rounded-md border px-md py-sm flex items-center justify-between gap-sm transition-colors ${
              isMismatch
                ? 'bg-error-container border-error text-on-error-container'
                : parsedAmount > 0
                  ? 'bg-success-container/60 border-success/40 text-on-success-container'
                  : 'bg-surface-container-low border-outline-variant text-on-surface-variant'
            }`}
          >
            <div className="flex flex-col">
              <span className="font-label text-label-md">
                {isMismatch
                  ? diff > 0
                    ? `₱${diff.toFixed(2)} left to assign`
                    : `₱${Math.abs(diff).toFixed(2)} over total`
                  : parsedAmount > 0
                    ? 'Split total matches'
                    : 'Split total'}
              </span>
              {isMismatch && (
                <span className="font-body text-[11px] opacity-90">
                  Member amounts must add up to ₱{parsedAmount.toFixed(2)}
                </span>
              )}
            </div>
            <span
              className={`font-mono text-mono-md tabular-nums shrink-0 ${
                isMismatch ? 'text-error font-bold' : ''
              }`}
            >
              ₱{splitTotal.toFixed(2)} / ₱{parsedAmount.toFixed(2)}
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={!title.trim() || parsedAmount <= 0 || splitIds.length === 0 || isMismatch}
          className="w-full inline-flex items-center justify-center min-h-[48px] px-xl py-md rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <span className="text-label-lg">
            {isEditing ? 'Save changes' : 'Save shared expense'}
          </span>
        </button>
      </form>
    </AppShell>
  );
};
