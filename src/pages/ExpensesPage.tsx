import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { ConfirmDeleteOverlay } from '../components/ConfirmDeleteOverlay';
import { StatusChip } from '../components/StatusChip';
import { reconcileSettlementsWithExpenses, useTroupe } from '../context/TroupeContext';
import {
  computeDaysLeft,
  generateTripDays,
  getStopEndMinutes,
  getStopStartMinutes,
  getStopTargetDate,
  getTodayShortDate,
} from '../lib/dateUtils';
import {
  simplifyBalances,
  type SettlementTransfer,
} from '../lib/paymentCalculation';
import type { PersonalExpenseItem, SettlementItem } from '../types/troupe';

const PERSONAL_CATEGORIES: {
  key: 'all' | PersonalExpenseItem['category'];
  label: string;
  icon: string;
}[] = [
  { key: 'all', label: 'All', icon: 'apps' },
  { key: 'food', label: 'Food & Drinks', icon: 'restaurant' },
  { key: 'shopping', label: 'Shopping', icon: 'shopping_bag' },
  { key: 'souvenirs', label: 'Souvenirs', icon: 'redeem' },
  { key: 'transport', label: 'Transport', icon: 'directions_car' },
  { key: 'other', label: 'Other', icon: 'receipt' },
];

export const ExpensesPage: React.FC = () => {
  const {
    activeTrip,
    currentRole,
    currentMember,
    deleteExpense,
    addPersonalExpense,
    updatePersonalExpense,
    deletePersonalExpense,
    paySettlementInstallment,
    reopenSettlement,
    deleteSettlement,
    addReminder,
    showToast,
  } = useTroupe();

  const isAdmin = currentRole === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab =
    searchParams.get('tab') === 'personal' || searchParams.get('tab') === 'payments'
      ? 'personal'
      : 'expenses';
  const [activeTab, setActiveTab] = useState<'expenses' | 'personal'>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'personal' || paramTab === 'payments') {
      setActiveTab('personal');
    } else if (paramTab === 'expenses') {
      setActiveTab('expenses');
    }
  }, [searchParams]);

  const switchTab = (tab: 'expenses' | 'personal') => {
    setActiveTab(tab);
    setSearchParams(tab === 'personal' ? { tab: 'personal' } : {});
  };

  // Shared Expenses & Installments / Proof / Review state
  const [openInstallmentId, setOpenInstallmentId] = useState<string | null>(null);
  const [openPayProofId, setOpenPayProofId] = useState<string | null>(null);
  const [markPaidProofId, setMarkPaidProofId] = useState<string | null>(null);
  const [reviewSettlementId, setReviewSettlementId] = useState<string | null>(null);
  const [detailSettlementId, setDetailSettlementId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<{ name: string; dataUrl?: string } | null>(null);
  const [customAmount, setCustomAmount] = useState<string>('');

  const tripDays = useMemo(
    () => generateTripDays(activeTrip.startDate, activeTrip.endDate),
    [activeTrip.startDate, activeTrip.endDate]
  );

  // Personal Expense form state (private to currentMember)
  const [showPersonalForm, setShowPersonalForm] = useState(false);
  const [editingPersonalId, setEditingPersonalId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pCategory, setPCategory] = useState<PersonalExpenseItem['category']>('food');
  const [pDate, setPDate] = useState(tripDays[0]?.dateLabel || 'Day 1');
  const [pStopTitle, setPStopTitle] = useState('');
  const [personalCategoryFilter, setPersonalCategoryFilter] = useState<
    'all' | PersonalExpenseItem['category']
  >('all');

  useEffect(() => {
    if (!editingPersonalId && tripDays.length > 0) {
      const valid = tripDays.map((d) => d.dateLabel || d.label);
      if (!valid.includes(pDate)) {
        setPDate(tripDays[0].dateLabel || tripDays[0].label);
      }
    }
  }, [tripDays, editingPersonalId]);

  const paidReceiptsCount = activeTrip.expenses.filter((e) => e.status === 'paid').length;
  const settlements = useMemo(
    () =>
      reconcileSettlementsWithExpenses(
        activeTrip.settlements ?? [],
        activeTrip.expenses
      ),
    [activeTrip.settlements, activeTrip.expenses]
  );
  const [showSettleUpModal, setShowSettleUpModal] = useState(false);

  const settleUpResult = useMemo(() => {
    const memberIds = activeTrip.members.map((m) => m.id);
    const memberSet = new Set(memberIds);
    const nets: Record<string, number> = {};
    for (const id of memberIds) {
      nets[id] = 0;
    }

    settlements.forEach((s) => {
      if (s.status === 'paid') return;
      if (!memberSet.has(s.fromMemberId) || !memberSet.has(s.toMemberId)) return;
      const remCents = Math.round(Math.max(0, s.totalAmount - s.paidAmount) * 100);
      if (remCents <= 0) return;
      nets[s.fromMemberId] -= remCents;
      nets[s.toMemberId] += remCents;
    });

    const transfers: SettlementTransfer[] = simplifyBalances(nets);
    return {
      ok: true as const,
      nets,
      transfers,
    };
  }, [activeTrip.members, settlements]);

  // Split settlements into "You owe:" and "People owe you:", netting mutual balances per counterparty
  const rawYouOweItems = settlements.filter((s) => s.fromMemberId === currentMember.id);
  const rawOwedToYouItems = settlements.filter((s) => s.toMemberId === currentMember.id);

  const { youOweItems, owedToYouItems, settledItems, deductionBySettlementId } = useMemo(() => {
    const deductionMap: Record<
      string,
      {
        originalAmount: number;
        paidBeforeDeduction: number;
        deductedAmount: number;
        deductedReasons: string[];
        itemizedReasons?: string[];
      }
    > = {};

    const oweByOther = new Map<string, SettlementItem[]>();
    const owedByOther = new Map<string, SettlementItem[]>();

    rawYouOweItems.forEach((s) => {
      const list = oweByOther.get(s.toMemberId) ?? [];
      list.push(s);
      oweByOther.set(s.toMemberId, list);
    });

    rawOwedToYouItems.forEach((s) => {
      const list = owedByOther.get(s.fromMemberId) ?? [];
      list.push(s);
      owedByOther.set(s.fromMemberId, list);
    });

    const expandExpenseReasons = (list: SettlementItem[]) => {
      const lines: string[] = [];
      list.forEach((s) => {
        if (s.expenseHistory && s.expenseHistory.length > 0) {
          s.expenseHistory.forEach((entry) => {
            const prefix = s.status === 'paid' ? '[Past] ' : '';
            lines.push(`${prefix}${entry.title} (₱${entry.amount.toFixed(2)})`);
          });
        } else {
          const prefix = s.status === 'paid' ? '[Past] ' : '';
          lines.push(`${prefix}${s.reason} (₱${s.totalAmount.toFixed(2)})`);
        }
      });
      return lines;
    };

    const countEntries = (list: SettlementItem[]) =>
      list.reduce(
        (sum, s) => sum + (s.expenseHistory && s.expenseHistory.length > 0 ? s.expenseHistory.length : 1),
        0
      );

    const allOthers = new Set([...oweByOther.keys(), ...owedByOther.keys()]);
    const nextYouOwe: SettlementItem[] = [];
    const nextOwedToYou: SettlementItem[] = [];
    const nextSettled: SettlementItem[] = [];

    allOthers.forEach((otherId) => {
      const oweList = oweByOther.get(otherId) ?? [];
      const owedList = owedByOther.get(otherId) ?? [];

      const oweTotalCents = oweList.reduce((sum, s) => sum + Math.round(s.totalAmount * 100), 0);
      const owePaidCents = oweList.reduce((sum, s) => sum + Math.round(s.paidAmount * 100), 0);
      const oweRemCents = Math.max(0, oweTotalCents - owePaidCents);

      const owedTotalCents = owedList.reduce((sum, s) => sum + Math.round(s.totalAmount * 100), 0);
      const owedPaidCents = owedList.reduce((sum, s) => sum + Math.round(s.paidAmount * 100), 0);
      const owedRemCents = Math.max(0, owedTotalCents - owedPaidCents);

      const offsetCents = Math.min(oweRemCents, owedRemCents);
      const netCents = oweRemCents - owedRemCents;

      if (netCents > 0 && oweList.length > 0) {
        const primary = oweList.find((s) => s.status !== 'paid') ?? oweList[0];
        const allInstallments = oweList.flatMap((s) => s.installments);
        const totalPesos = oweTotalCents / 100;
        const paidBeforePesos = owePaidCents / 100;
        const deductPesos = offsetCents / 100;
        const entryCount = countEntries(oweList);

        deductionMap[primary.id] = {
          originalAmount: totalPesos,
          paidBeforeDeduction: paidBeforePesos,
          deductedAmount: deductPesos,
          itemizedReasons: expandExpenseReasons(oweList),
          deductedReasons: expandExpenseReasons(owedList),
        };

        nextYouOwe.push({
          ...primary,
          totalAmount: totalPesos,
          paidAmount: Number((paidBeforePesos + deductPesos).toFixed(2)),
          installments: allInstallments,
          status: owePaidCents > 0 ? 'in_progress' : 'pending',
          reason:
            entryCount === 1
              ? '1 shared expense'
              : `${entryCount} shared expenses`,
        });
      } else if (netCents < 0 && owedList.length > 0) {
        const primary = owedList.find((s) => s.status !== 'paid') ?? owedList[0];
        const allInstallments = owedList.flatMap((s) => s.installments);
        const totalPesos = owedTotalCents / 100;
        const paidBeforePesos = owedPaidCents / 100;
        const deductPesos = offsetCents / 100;
        const entryCount = countEntries(owedList);

        deductionMap[primary.id] = {
          originalAmount: totalPesos,
          paidBeforeDeduction: paidBeforePesos,
          deductedAmount: deductPesos,
          itemizedReasons: expandExpenseReasons(owedList),
          deductedReasons: expandExpenseReasons(oweList),
        };

        nextOwedToYou.push({
          ...primary,
          totalAmount: totalPesos,
          paidAmount: Number((paidBeforePesos + deductPesos).toFixed(2)),
          installments: allInstallments,
          status: owedPaidCents > 0 ? 'in_progress' : 'pending',
          reason:
            entryCount === 1
              ? '1 shared expense'
              : `${entryCount} shared expenses`,
        });
      } else if (oweList.length > 0 || owedList.length > 0) {
        // Fully settled 1:1 relationship between currentMember and otherId
        const useOwed = owedTotalCents >= oweTotalCents && owedList.length > 0;
        const primaryList = useOwed ? owedList : oweList;
        const secondaryList = useOwed ? oweList : owedList;
        const primary = primaryList[0];
        const totalPesos = (useOwed ? owedTotalCents : oweTotalCents) / 100;
        const paidBeforePesos = (useOwed ? owedPaidCents : owePaidCents) / 100;
        const deductPesos = offsetCents / 100;
        const entryCount = countEntries(primaryList);
        const otherFirst = (
          useOwed ? primary.fromMemberName : primary.toMemberName
        ).split(' ')[0];

        deductionMap[primary.id] = {
          originalAmount: totalPesos,
          paidBeforeDeduction: paidBeforePesos,
          deductedAmount: deductPesos,
          itemizedReasons: expandExpenseReasons(primaryList),
          deductedReasons: expandExpenseReasons(secondaryList),
        };

        nextSettled.push({
          ...primary,
          totalAmount: totalPesos,
          paidAmount: totalPesos,
          installments: primaryList.flatMap((s) => s.installments),
          status: 'paid',
          reason:
            offsetCents > 0
              ? `Evened out with ${otherFirst}`
              : entryCount === 1
                ? '1 shared expense'
                : `${entryCount} shared expenses`,
        });
      }
    });

    const sortOldestFirst = (a: SettlementItem, b: SettlementItem) =>
      a.id.localeCompare(b.id);
    nextYouOwe.sort(sortOldestFirst);
    nextOwedToYou.sort(sortOldestFirst);

    return {
      youOweItems: nextYouOwe,
      owedToYouItems: nextOwedToYou,
      settledItems: nextSettled,
      deductionBySettlementId: deductionMap,
    };
  }, [rawYouOweItems, rawOwedToYouItems]);

  const isTripComplete = useMemo(() => {
    const nowMs = Date.now();
    if (activeTrip.itinerary.length === 0) {
      return computeDaysLeft(activeTrip.endDate) < 0;
    }
    return activeTrip.itinerary.every((stop) => {
      const start = getStopTargetDate(activeTrip.startDate, stop.dayKey, stop.timeLabel);
      if (!start) return false;
      const startMins = getStopStartMinutes(stop.timeLabel);
      const endMins = getStopEndMinutes(stop.timeLabel);
      const durationMins =
        endMins > startMins && endMins < 24 * 60 ? endMins - startMins : 60;
      return start.getTime() + durationMins * 60_000 <= nowMs;
    });
  }, [activeTrip.endDate, activeTrip.itinerary, activeTrip.startDate]);

  const totalSettledAmount = settledItems.reduce(
    (sum, s) => sum + s.totalAmount,
    0
  );

  const totalYouOwe = youOweItems.reduce(
    (sum, s) => sum + Math.max(0, s.totalAmount - s.paidAmount),
    0
  );
  const totalOwedToYou = owedToYouItems.reduce(
    (sum, s) => sum + Math.max(0, s.totalAmount - s.paidAmount),
    0
  );
  const netBalance = Number((totalOwedToYou - totalYouOwe).toFixed(2));
  const openYouOweCount = youOweItems.filter((s) => s.status !== 'paid').length;
  const openOwedToYouCount = owedToYouItems.filter((s) => s.status !== 'paid').length;

  // Personal Expenses — strictly filtered to currentMember's own profile
  const myPersonalExpenses = (activeTrip.personalExpenses ?? []).filter(
    (item) => item.memberId === currentMember.id
  );
  const totalPersonal = myPersonalExpenses.reduce((sum, e) => sum + e.amount, 0);
  const personalTotalsByCategory = useMemo(() => {
    const totals: Record<PersonalExpenseItem['category'], number> = {
      food: 0,
      shopping: 0,
      souvenirs: 0,
      transport: 0,
      other: 0,
    };
    myPersonalExpenses.forEach((item) => {
      totals[item.category] = (totals[item.category] ?? 0) + item.amount;
    });
    return totals;
  }, [myPersonalExpenses]);
  const filteredPersonalExpenses =
    personalCategoryFilter === 'all'
      ? myPersonalExpenses
      : myPersonalExpenses.filter((item) => item.category === personalCategoryFilter);
  const filteredPersonalTotal = filteredPersonalExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );
  const selectedCategoryMeta = PERSONAL_CATEGORIES.find(
    (c) => c.key === personalCategoryFilter
  );

  const openInstallmentPanel = (
    settlementId: string,
    remaining: number,
    _existingPlan?: number
  ) => {
    setOpenPayProofId(null);
    setMarkPaidProofId(null);
    setProofFile(null);
    if (openInstallmentId === settlementId) {
      setOpenInstallmentId(null);
      return;
    }
    setCustomAmount((remaining / 2).toFixed(2));
    setOpenInstallmentId(settlementId);
  };

  const togglePayProofPanel = (settlementId: string) => {
    setOpenInstallmentId(null);
    setMarkPaidProofId(null);
    setProofFile(null);
    setOpenPayProofId((prev) => (prev === settlementId ? null : settlementId));
  };

  const openMarkPaidOverlay = (settlementId: string) => {
    setOpenInstallmentId(null);
    setOpenPayProofId(null);
    setProofFile(null);
    setMarkPaidProofId(settlementId);
  };

  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';
    if (!isImage && !isPdf) {
      showToast('Please attach a receipt image or PDF');
      return;
    }
    if (isPdf) {
      setProofFile({ name: file.name });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (!rawDataUrl) {
        setProofFile({ name: file.name });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.72);
          setProofFile({ name: file.name, dataUrl: compressed });
        } else {
          setProofFile({ name: file.name, dataUrl: rawDataUrl });
        }
      };
      img.onerror = () => {
        setProofFile({ name: file.name, dataUrl: rawDataUrl });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const resetPersonalForm = () => {
    setEditingPersonalId(null);
    setPTitle('');
    setPAmount('');
    setPCategory('food');
    setPDate(tripDays[0]?.dateLabel || 'Day 1');
    setPStopTitle('');
    setShowPersonalForm(false);
  };

  const handleEditPersonal = (item: PersonalExpenseItem) => {
    setEditingPersonalId(item.id);
    setPTitle(item.title);
    setPAmount(String(item.amount));
    setPCategory(item.category);
    setPDate(item.dateLabel);
    setPStopTitle(item.itineraryStopTitle ?? '');
    setShowPersonalForm(true);
  };

  const handleSavePersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(pAmount) || 0;
    if (!pTitle.trim() || parsed <= 0) return;

    const payload = {
      title: pTitle.trim(),
      amount: parsed,
      category: pCategory,
      dateLabel: pDate.trim() || getTodayShortDate(),
      itineraryStopTitle: pStopTitle || undefined,
    };

    if (editingPersonalId) {
      updatePersonalExpense(editingPersonalId, payload);
    } else {
      addPersonalExpense(payload);
    }
    resetPersonalForm();
  };

  const renderSettlementCard = (item: SettlementItem, mode: 'you_owe' | 'owed_to_you') => {
    const counterpartyId = mode === 'you_owe' ? item.toMemberId : item.fromMemberId;
    const counterpartyName = mode === 'you_owe' ? item.toMemberName : item.fromMemberName;
    const counterparty = activeTrip.members.find((m) => m.id === counterpartyId);

    const remaining = Math.max(0, Number((item.totalAmount - item.paidAmount).toFixed(2)));
    const pct = Math.min(
      100,
      Math.round((item.paidAmount / Math.max(0.01, item.totalAmount)) * 100)
    );
    const isExpanded = openInstallmentId === item.id;
    const parsedCustom = parseFloat(customAmount) || 0;
    const isDeleting = confirmDeleteKey === `set-${item.id}`;
    const isMarkingPaid = markPaidProofId === item.id;
    const isCardBlurred = isDeleting || isMarkingPaid;

    return (
      <article
        key={item.id}
        className="relative rounded-lg bg-surface-container-lowest border border-outline-variant p-lg overflow-hidden"
      >
        <div
          className={`flex flex-col gap-md transition-all duration-surface-enter ${
            isCardBlurred ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
          }`}
        >
        <header className="flex items-start justify-between gap-md">
          <div className="flex items-center gap-md min-w-0">
            <Link to={`/members/${counterpartyId}`} className="shrink-0">
              <Avatar
                name={counterpartyName}
                role={counterparty?.role ?? 'member'}
                avatarUrl={counterparty?.avatarUrl}
                emoji={counterparty?.emoji}
                initials={counterparty?.initials}
                initialsBg={counterparty?.initialsBg}
                size="sm"
              />
            </Link>
            <div className="flex flex-col gap-[2px] min-w-0">
              <Link
                to={`/members/${counterpartyId}`}
                className="font-body text-title-md text-on-surface hover:text-primary transition-colors truncate"
              >
                {counterpartyName}
              </Link>
              <button
                type="button"
                onClick={() =>
                  setDetailSettlementId((prev) => (prev === item.id ? null : item.id))
                }
                className="inline-flex items-center gap-[2px] font-label text-body-sm text-primary hover:underline text-left w-fit"
              >
                <span className="truncate">{item.reason}</span>
                <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                  {detailSettlementId === item.id ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-end gap-xs shrink-0">
            <span
              className={`font-mono text-mono-md tabular-nums ${
                item.status === 'paid'
                  ? 'text-success'
                  : mode === 'owed_to_you'
                    ? 'text-success'
                    : 'text-secondary'
              }`}
            >
              {mode === 'owed_to_you' && item.status !== 'paid' ? '+' : ''}₱
              {item.status === 'paid' ? item.totalAmount.toFixed(2) : remaining.toFixed(2)}
            </span>
            <StatusChip
              status={item.status}
              label={
                item.status === 'paid'
                  ? 'Paid'
                  : item.status === 'in_progress'
                    ? `${pct}% paid`
                    : 'Pending'
              }
            />
          </div>
        </header>

        {deductionBySettlementId[item.id]?.deductedAmount ? (
          <div className="flex items-center">
            <span className="px-sm py-[2px] rounded-full bg-primary-95 text-primary-20 font-label text-[11px] tabular-nums">
              Auto-deducted ₱{deductionBySettlementId[item.id].deductedAmount.toFixed(2)}
            </span>
          </div>
        ) : null}

        {detailSettlementId === item.id && (() => {
          const info = deductionBySettlementId[item.id];
          const orig = info?.originalAmount ?? item.totalAmount;
          const paidBefore = info?.paidBeforeDeduction ?? item.paidAmount;
          const deducted = info?.deductedAmount ?? 0;
          return (
            <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-xs">
              <span className="font-label text-label-sm text-on-surface">
                Balance breakdown
              </span>
              <div className="flex flex-col gap-[2px]">
                <div className="flex items-center justify-between text-body-sm">
                  <span className="text-on-surface-variant">
                    {mode === 'you_owe'
                      ? `Initial amount owed to ${counterpartyName.split(' ')[0]}`
                      : `Initial amount ${counterpartyName.split(' ')[0]} owed you`}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                    ₱{orig.toFixed(2)}
                  </span>
                </div>
                {info?.itemizedReasons?.map((r, i) => (
                  <span key={i} className="font-body text-[11px] text-on-surface-variant pl-sm">
                    • {r}
                  </span>
                ))}
              </div>
              {deducted > 0 && (
                <div className="flex flex-col gap-[2px]">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-primary font-label">
                      {mode === 'you_owe'
                        ? `Auto-deducted (${counterpartyName.split(' ')[0]} owed you)`
                        : `Auto-deducted (you owed ${counterpartyName.split(' ')[0]})`}
                    </span>
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      −₱{deducted.toFixed(2)}
                    </span>
                  </div>
                  {info?.deductedReasons?.map((r, i) => (
                    <span key={i} className="font-body text-[11px] text-on-surface-variant pl-sm">
                      • {r}
                    </span>
                  ))}
                </div>
              )}
              {paidBefore > 0 && (
                <div className="flex items-center justify-between text-body-sm">
                  <span className="text-on-surface-variant">Confirmed payments</span>
                  <span className="font-mono text-mono-sm text-success tabular-nums">
                    −₱{paidBefore.toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-xs border-t border-outline-variant font-label text-label-md">
                <span className="text-on-surface">Net remaining</span>
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  ₱{(item.status === 'paid' ? 0 : remaining).toFixed(2)}
                </span>
              </div>
            </div>
          );
        })()}

        {item.paidAmount > 0 && (
          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-variant tabular-nums">
              <span>
                ₱{item.paidAmount.toFixed(2)} of ₱{item.totalAmount.toFixed(2)} paid
              </span>
              <span>
                {item.installments.length}
                {item.installmentPlan ? ` / ${item.installmentPlan}` : ''} installment
                {item.installments.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="w-full h-[6px] rounded-full bg-surface-container overflow-hidden">
              <div
                className="h-full rounded-full bg-success transition-all duration-surface-enter"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {item.installments.length > 0 && (
          <div className="flex flex-wrap gap-xs">
            {item.installments.map((inst, idx) => (
              <span
                key={inst.id}
                title={inst.proofName ? `Proof: ${inst.proofName}` : undefined}
                className="inline-flex items-center gap-xs px-sm py-[2px] rounded-full bg-success-container/60 text-on-success-container font-mono text-[11px] tabular-nums"
              >
                {inst.proofName && (
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    image
                  </span>
                )}
                #{idx + 1} · ₱{inst.amount.toFixed(2)} ({inst.dateLabel})
              </span>
            ))}
          </div>
        )}

        {item.status === 'paid' && (
          <footer className="flex items-center justify-between gap-sm pt-xs border-t border-outline-variant">
            <span className="font-body text-body-sm text-success">
              Settled in full
            </span>
            <button
              type="button"
              onClick={() =>
                setReviewSettlementId((prev) => (prev === item.id ? null : item.id))
              }
              className={`inline-flex items-center gap-xs min-h-[36px] px-md rounded-md border font-label text-label-sm transition-colors ${
                reviewSettlementId === item.id
                  ? 'bg-primary-95 text-primary-20 border-primary'
                  : 'bg-surface-container-lowest text-primary border-outline-variant hover:bg-surface-container-low'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                visibility
              </span>
              <span>{reviewSettlementId === item.id ? 'Hide review' : 'Review'}</span>
            </button>
          </footer>
        )}

        {/* Payment Review Drawer (available even when settled as Paid) */}
        {reviewSettlementId === item.id && (
          <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-md">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface">
                Payment review · {item.fromMemberName.split(' ')[0]} → {item.toMemberName.split(' ')[0]}
              </span>
              <span className="font-mono text-mono-sm text-success tabular-nums">
                ₱{item.paidAmount.toFixed(2)} / ₱{item.totalAmount.toFixed(2)}
              </span>
            </div>

            {item.installments.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                Settled without individual installment records.
              </p>
            ) : (
              <div className="flex flex-col gap-sm">
                {item.installments.map((inst, idx) => (
                  <div
                    key={inst.id}
                    className="rounded-sm bg-surface-container-lowest border border-outline-variant p-sm flex flex-col gap-xs"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                        Payment #{idx + 1} · ₱{inst.amount.toFixed(2)}
                      </span>
                      <span className="font-body text-[11px] text-on-surface-variant">
                        {inst.dateLabel}
                      </span>
                    </div>
                    {inst.proofName && (
                      <span className="inline-flex items-center gap-xs font-mono text-[11px] text-primary">
                        <span className="material-symbols-outlined text-[14px]">image</span>
                        <span className="truncate">{inst.proofName}</span>
                      </span>
                    )}
                    {inst.proofDataUrl && (
                      <img
                        src={inst.proofDataUrl}
                        alt={`Proof for payment #${idx + 1}`}
                        className="w-full max-h-[160px] object-cover rounded-sm border border-outline-variant"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-sm">
              <button
                type="button"
                onClick={() => {
                  reopenSettlement(item.id);
                  setReviewSettlementId(null);
                }}
                className="flex-1 min-h-[38px] px-md rounded-md bg-error-container text-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
              >
                Reopen as pending
              </button>
              <button
                type="button"
                onClick={() => setReviewSettlementId(null)}
                className="min-h-[38px] px-md rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {item.status !== 'paid' && (
          <>
            <footer className="flex items-center gap-sm pt-xs border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'you_owe') {
                    togglePayProofPanel(item.id);
                  } else {
                    openMarkPaidOverlay(item.id);
                  }
                }}
                className={`flex-1 inline-flex items-center justify-center gap-xs min-h-[40px] px-md rounded-md font-label text-label-md transition-colors ${
                  mode === 'you_owe' && openPayProofId === item.id
                    ? 'bg-primary-95 text-primary-20 border border-primary'
                    : 'bg-primary text-on-primary hover:bg-primary-container'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {mode === 'you_owe' ? 'payments' : 'check_circle'}
                </span>
                <span>
                  Mark as PAID (₱{remaining.toFixed(2)})
                </span>
              </button>
              <button
                type="button"
                onClick={() => openInstallmentPanel(item.id, remaining, item.installmentPlan)}
                className={`inline-flex items-center justify-center gap-xs min-h-[40px] px-md rounded-md border font-label text-label-md transition-colors ${
                  isExpanded
                    ? 'bg-primary-95 text-primary-20 border-primary'
                    : 'bg-surface-container-lowest text-primary border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  toll
                </span>
                <span>Pay partial</span>
              </button>
              <button
                type="button"
                aria-label={`Delete balance with ${counterpartyName}`}
                onClick={() => setConfirmDeleteKey(`set-${item.id}`)}
                className="inline-flex items-center justify-center w-[36px] h-[36px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">delete</span>
              </button>
            </footer>

            {/* Individual Pay Bill — Screenshot Proof Required */}
            {mode === 'you_owe' && openPayProofId === item.id && (
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-md">
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Upload payment screenshot <span className="text-error">*</span>
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Attach a screenshot of your transfer to {counterpartyName.split(' ')[0]} before confirming.
                  </p>
                </div>

                <label className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-lowest border border-dashed border-outline-variant flex items-center justify-between gap-sm cursor-pointer hover:bg-surface-container transition-colors">
                  <div className="flex items-center gap-sm min-w-0">
                    <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
                      add_photo_alternate
                    </span>
                    <span className="font-body text-body-sm text-on-surface truncate">
                      {proofFile ? proofFile.name : 'Choose screenshot image...'}
                    </span>
                  </div>
                  <span className="font-label text-label-sm text-primary shrink-0">
                    {proofFile ? 'Change' : 'Upload'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProofUpload}
                    className="sr-only"
                  />
                </label>

                {proofFile?.dataUrl && (
                  <img
                    src={proofFile.dataUrl}
                    alt="Payment proof preview"
                    className="w-full max-h-[140px] object-cover rounded-sm border border-outline-variant"
                  />
                )}

                <div className="flex items-center gap-sm">
                  <button
                    type="button"
                    disabled={!proofFile}
                    onClick={() => {
                      if (!proofFile) return;
                      paySettlementInstallment(item.id, remaining, undefined, {
                        proofName: proofFile.name,
                        proofDataUrl: proofFile.dataUrl,
                      });
                      setOpenPayProofId(null);
                      setProofFile(null);
                    }}
                    className="flex-1 min-h-[42px] px-md rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Confirm &amp; notify {counterpartyName.split(' ')[0]}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPayProofId(null);
                      setProofFile(null);
                    }}
                    className="min-h-[42px] px-md rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {isExpanded && (
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-md flex flex-col gap-md">
                <div className="flex flex-col gap-xs">
                  <label
                    htmlFor={`inst-amt-${item.id}`}
                    className="font-label text-label-md text-on-surface"
                  >
                    Amount to pay (₱)
                  </label>
                  <input
                    id={`inst-amt-${item.id}`}
                    type="number"
                    min="0.01"
                    max={remaining}
                    step="0.01"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className="w-full min-h-[44px] px-md py-xs rounded-md bg-surface-container-lowest border border-outline-variant font-mono text-mono-md tabular-nums focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                  />
                </div>

                {mode === 'you_owe' && (
                  <>
                    <label className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-lowest border border-dashed border-outline-variant flex items-center justify-between gap-sm cursor-pointer hover:bg-surface-container transition-colors">
                      <div className="flex items-center gap-sm min-w-0">
                        <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
                          add_photo_alternate
                        </span>
                        <span className="font-body text-body-sm text-on-surface truncate">
                          {proofFile ? proofFile.name : 'Screenshot proof required *'}
                        </span>
                      </div>
                      <span className="font-label text-label-sm text-primary shrink-0">
                        {proofFile ? 'Change' : 'Upload'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProofUpload}
                        className="sr-only"
                      />
                    </label>
                    {proofFile?.dataUrl && (
                      <img
                        src={proofFile.dataUrl}
                        alt="Partial payment proof preview"
                        className="w-full max-h-[140px] object-cover rounded-sm border border-outline-variant"
                      />
                    )}
                  </>
                )}

                <div className="flex items-center gap-sm">
                  <button
                    type="button"
                    disabled={parsedCustom <= 0 || (mode === 'you_owe' && !proofFile)}
                    onClick={() => {
                      paySettlementInstallment(
                        item.id,
                        Math.min(remaining, parsedCustom),
                        undefined,
                        proofFile
                          ? { proofName: proofFile.name, proofDataUrl: proofFile.dataUrl }
                          : undefined
                      );
                      setOpenInstallmentId(null);
                      setProofFile(null);
                    }}
                    className="flex-1 min-h-[42px] px-lg rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {mode === 'you_owe'
                      ? `Pay & notify ${counterpartyName.split(' ')[0]}`
                      : 'Record partial payment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenInstallmentId(null);
                      setProofFile(null);
                    }}
                    className="min-h-[42px] px-md rounded-md bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        </div>
        <ConfirmDeleteOverlay
          open={isDeleting}
          subtitle={`${counterpartyName} · ${item.reason}`}
          onConfirm={() => {
            deleteSettlement(item.id);
            setConfirmDeleteKey(null);
          }}
          onCancel={() => setConfirmDeleteKey(null)}
        />

        {/* Blurred Receipt Attachment Overlay for Mark Paid */}
        {isMarkingPaid && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-10 bg-surface/75 backdrop-blur-sm p-md flex flex-col items-center justify-center text-center gap-sm rounded-[inherit]"
          >
            <div className="flex flex-col gap-[2px]">
              <span className="font-headline text-title-md text-on-surface">
                Attach receipt to mark paid
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {counterpartyName} · ₱{remaining.toFixed(2)}
              </span>
            </div>

            <label className="w-full max-w-[280px] min-h-[42px] px-md py-xs rounded-md bg-surface-container-lowest border border-dashed border-outline-variant flex items-center justify-between gap-sm cursor-pointer hover:bg-surface-container-low transition-colors">
              <div className="flex items-center gap-sm min-w-0">
                <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
                  upload_file
                </span>
                <span className="font-body text-body-sm text-on-surface truncate">
                  {proofFile ? proofFile.name : 'Receipt attachment required *'}
                </span>
              </div>
              <span className="font-label text-label-sm text-primary shrink-0">
                {proofFile ? 'Change' : 'Upload'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={handleProofUpload}
                className="sr-only"
              />
            </label>

            <div className="flex items-center gap-sm w-full max-w-[280px]">
              <button
                type="button"
                disabled={!proofFile}
                onClick={() => {
                  if (!proofFile) return;
                  paySettlementInstallment(item.id, remaining, undefined, {
                    proofName: proofFile.name,
                    proofDataUrl: proofFile.dataUrl,
                  });
                  setMarkPaidProofId(null);
                  setProofFile(null);
                }}
                className="flex-1 min-h-[38px] px-md rounded-md bg-primary text-on-primary font-label text-label-md hover:bg-primary-container disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Confirm paid
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarkPaidProofId(null);
                  setProofFile(null);
                }}
                className="min-h-[38px] px-md rounded-md bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-md hover:bg-surface-container-low transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <AppShell>
      {/* Add Action */}
      {activeTab === 'expenses' ? (
        <Link
          to="/expenses/new"
          className="w-full inline-flex items-center justify-center gap-xs min-h-[46px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.99] transition-colors duration-state-change ease-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span className="text-label-lg">Add group expense</span>
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (showPersonalForm) {
              resetPersonalForm();
            } else {
              setShowPersonalForm(true);
            }
          }}
          className="w-full inline-flex items-center justify-center gap-xs min-h-[46px] px-lg py-sm rounded-full bg-primary text-on-primary font-label hover:bg-primary-container active:scale-[0.99] transition-colors duration-state-change ease-state-change"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            add
          </span>
          <span className="text-label-lg">Add personal expense</span>
        </button>
      )}

      {/* Segmented Switcher: Shared Expenses vs Personal Expense */}
      <div
        role="tablist"
        aria-label="Expense views"
        className="grid grid-cols-2 gap-xs p-xs rounded-full bg-surface-container-low border border-outline-variant"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'expenses'}
          onClick={() => switchTab('expenses')}
          className={`min-h-[40px] rounded-full font-label text-label-md transition-colors duration-state-change ${
            activeTab === 'expenses'
              ? 'bg-white text-[#2F4358] font-semibold shadow-sm'
              : 'text-white/80 hover:text-white'
          }`}
        >
          Shared expenses ({activeTrip.expenses.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'personal'}
          onClick={() => switchTab('personal')}
          className={`min-h-[40px] rounded-full font-label text-label-md transition-colors duration-state-change ${
            activeTab === 'personal'
              ? 'bg-white text-[#2F4358] font-semibold shadow-sm'
              : 'text-white/80 hover:text-white'
          }`}
        >
          Personal Expense ({myPersonalExpenses.length})
        </button>
      </div>

      {activeTab === 'expenses' ? (
        <>
          {/* Post-Trip Settle Banner & Push Reminder Mock-up */}
          {isTripComplete && (
            youOweItems.length === 0 && owedToYouItems.length === 0 ? (
              <div className="rounded-[32px] bg-[#1B2D42]/62 backdrop-blur-xl border border-white/30 p-lg flex items-center justify-between gap-md text-white shadow-glass">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[22px] text-[#86EFAC] icon-filled" aria-hidden="true">
                    check_circle
                  </span>
                  <div className="flex flex-col">
                    <span className="font-headline text-title-md text-white">
                      All settled ✓
                    </span>
                    <span className="font-body text-body-sm text-white/75">
                      Every balance from {activeTrip.title} is squared up.
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-sm">
                <div className="rounded-[32px] bg-[#1B2D42]/62 backdrop-blur-xl border border-white/30 px-lg py-md flex items-center gap-sm text-white">
                  <span className="material-symbols-outlined text-[20px] text-[#F07A3A]" aria-hidden="true">
                    notifications_active
                  </span>
                  <span className="font-body text-body-md font-medium text-white">
                    Trip&apos;s over. Settle up with your troupe.
                  </span>
                </div>

                {(() => {
                  const firstOwe = youOweItems[0];
                  const reminderName = firstOwe ? firstOwe.toMemberName.split(' ')[0] : 'Maria';
                  const reminderAmt = firstOwe
                    ? Math.max(0, firstOwe.totalAmount - firstOwe.paidAmount).toFixed(0)
                    : '250';
                  const reminderDest = activeTrip.destination || 'Krabi';
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        if (firstOwe) {
                          setOpenPayProofId(firstOwe.id);
                        }
                      }}
                      className="w-full text-left rounded-[24px] bg-[#2B3F54]/92 backdrop-blur-xl border border-white/30 text-white px-4 py-3 shadow-glass flex items-start gap-3 hover:bg-[#2B3F54] transition-colors"
                    >
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-[#F07A3A] text-white shrink-0 mt-0.5">
                        <span className="material-symbols-outlined text-[18px] icon-filled" aria-hidden="true">
                          explore
                        </span>
                      </span>
                      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-sm">
                          <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-[#FFB088]">
                            Troupe · Push reminder
                          </span>
                          <span className="font-mono text-[10px] text-white/60">now</span>
                        </div>
                        <p className="font-body text-[13px] leading-snug text-white">
                          Quick reminder: you owe {reminderName} ₱{reminderAmt} from {reminderDest}. Tap to mark it paid.
                        </p>
                      </div>
                    </button>
                  );
                })()}
              </div>
            )
          )}

          {/* Your Balance Summary Card */}
          <article className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md">
            <div className="flex items-center gap-md">
              <Avatar
                name={currentMember.name}
                role={currentMember.role}
                avatarUrl={currentMember.avatarUrl}
                emoji={currentMember.emoji}
                initials={currentMember.initials}
                initialsBg={currentMember.initialsBg}
                size="lg"
                showRoleBadge={false}
              />
              <div className="flex flex-col gap-[2px] min-w-0">
                <span className="font-label text-label-md text-on-surface-variant">
                  Your balance
                </span>
                <span
                  className={`font-headline text-headline-lg tabular-nums ${
                    netBalance < 0 ? 'text-secondary' : 'text-success'
                  }`}
                >
                  {netBalance < 0
                    ? `−₱${Math.abs(netBalance).toFixed(2)}`
                    : `₱${netBalance.toFixed(2)}`}
                </span>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {netBalance < 0
                    ? 'Net amount you owe the group across shared expenses'
                    : netBalance > 0
                      ? 'Net amount other travelers owe you'
                      : 'You don’t owe anyone and nobody owes you'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm pt-sm border-t border-outline-variant">
              <div className="rounded-md bg-surface-container-low px-md py-sm flex flex-col gap-[2px]">
                <span className="font-label text-label-sm text-on-surface-variant">You owe</span>
                <span className="font-mono text-mono-md text-secondary tabular-nums">
                  ₱{totalYouOwe.toFixed(2)}
                </span>
              </div>
              <div className="rounded-md bg-surface-container-low px-md py-sm flex flex-col gap-[2px]">
                <span className="font-label text-label-sm text-on-surface-variant">
                  People owe you
                </span>
                <span className="font-mono text-mono-md text-success tabular-nums">
                  ₱{totalOwedToYou.toFixed(2)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettleUpModal(true)}
              className="w-full inline-flex items-center justify-center gap-xs min-h-[44px] px-lg py-sm rounded-full bg-white text-[#2F4358] font-label text-label-lg font-semibold hover:bg-white/90 active:scale-[0.99] transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                handshake
              </span>
              <span>Settle up</span>
            </button>
          </article>

          {/* Settle Up Modal */}
          {showSettleUpModal && (
            <div
              onClick={() => setShowSettleUpModal(false)}
              className="fixed inset-0 z-50 bg-[#1B2B3B]/65 backdrop-blur-md flex items-center justify-center px-page-margin animate-backdrop-fade"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[398px] max-h-[85vh] overflow-y-auto rounded-[32px] bg-[#2B3F54]/94 backdrop-blur-2xl border border-white/30 text-white p-xl shadow-xl flex flex-col gap-md animate-quick-add-pop"
              >
                <header className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-xs">
                    <span className="material-symbols-outlined text-[20px] text-primary">
                      handshake
                    </span>
                    <h2 className="font-headline text-title-lg text-on-surface">Settle up plan</h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close settle up"
                    onClick={() => setShowSettleUpModal(false)}
                    className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:bg-surface-container-low"
                  >
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                </header>

                {(() => {
                  const openYouOwe = youOweItems.filter((s) => s.status !== 'paid');
                  const openOweYou = owedToYouItems.filter((s) => s.status !== 'paid');
                  const otherTransfers = isAdmin
                    ? settleUpResult.transfers.filter(
                        (t) =>
                          t.from_member !== currentMember.id &&
                          t.to_member !== currentMember.id
                      )
                    : [];

                  if (
                    openYouOwe.length === 0 &&
                    openOweYou.length === 0 &&
                    otherTransfers.length === 0
                  ) {
                    return (
                      <div className="rounded-lg bg-success-container/60 text-on-success-container p-lg flex items-center gap-sm">
                        <span className="material-symbols-outlined text-[20px]">check_circle</span>
                        <span className="font-body text-body-md">
                          {isAdmin
                            ? 'Everyone is already settled up!'
                            : 'You are all settled up with everyone!'}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div className="flex flex-col gap-md">
                      {/* You owe */}
                      <div className="flex flex-col gap-xs">
                        <span className="font-label text-label-md text-on-surface">
                          You owe ({openYouOwe.length})
                        </span>
                        {openYouOwe.length === 0 ? (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            You don&apos;t owe anyone right now.
                          </p>
                        ) : (
                          openYouOwe.map((s) => {
                            const rem = Math.max(0, Number((s.totalAmount - s.paidAmount).toFixed(2)));
                            return (
                              <div
                                key={`owe-${s.id}`}
                                className="rounded-lg border border-secondary/35 bg-secondary-container/40 p-md flex items-center justify-between gap-sm"
                              >
                                <div className="flex flex-col gap-[2px] min-w-0">
                                  <span className="font-label text-label-md text-on-surface truncate">
                                    {s.toMemberName}
                                  </span>
                                  <span className="font-mono text-mono-sm text-secondary tabular-nums">
                                    ₱{rem.toFixed(2)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowSettleUpModal(false);
                                    togglePayProofPanel(s.id);
                                  }}
                                  className="min-h-[36px] px-md rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-primary-container shrink-0 transition-colors"
                                >
                                  Pay Now
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Owe you */}
                      <div className="flex flex-col gap-xs pt-xs border-t border-outline-variant">
                        <span className="font-label text-label-md text-on-surface">
                          Owe you ({openOweYou.length})
                        </span>
                        {openOweYou.length === 0 ? (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            Nobody owes you right now.
                          </p>
                        ) : (
                          openOweYou.map((s) => {
                            const rem = Math.max(0, Number((s.totalAmount - s.paidAmount).toFixed(2)));
                            const payerFirst = s.fromMemberName.split(' ')[0];
                            const amountStr = rem.toFixed(2);
                            return (
                              <div
                                key={`owed-${s.id}`}
                                className="rounded-lg border border-success/35 bg-success-container/40 p-md flex items-center justify-between gap-sm"
                              >
                                <div className="flex flex-col gap-[2px] min-w-0">
                                  <span className="font-label text-label-md text-on-surface truncate">
                                    {s.fromMemberName}
                                  </span>
                                  <span className="font-mono text-mono-sm text-success tabular-nums">
                                    ₱{amountStr}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    addReminder({
                                      title: `Payment reminder for ${payerFirst}`,
                                      message: `${currentMember.name.split(' ')[0]} reminded ${payerFirst} to settle ₱${amountStr}.`,
                                      dateLabel: 'Just now',
                                      type: 'payment',
                                      targetAudience: 'unpaid',
                                    });
                                    showToast(`Reminder sent to ${payerFirst}`);
                                  }}
                                  className="inline-flex items-center gap-xs min-h-[36px] px-md rounded-md bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-sm hover:bg-surface-container shrink-0 transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[15px]">
                                    notifications_active
                                  </span>
                                  <span>Remind</span>
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {otherTransfers.length > 0 && (
                        <div className="flex flex-col gap-xs pt-xs border-t border-outline-variant">
                          <span className="font-label text-label-sm text-on-surface-variant">
                            Other group transfers ({otherTransfers.length})
                          </span>
                          {otherTransfers.map((t, idx) => {
                            const fromMember = activeTrip.members.find(
                              (m) => m.id === t.from_member
                            );
                            const toMember = activeTrip.members.find(
                              (m) => m.id === t.to_member
                            );
                            return (
                              <div
                                key={`other-${t.from_member}-${t.to_member}-${idx}`}
                                className="rounded-md bg-surface-container-low border border-outline-variant px-md py-sm flex items-center justify-between gap-sm"
                              >
                                <span className="font-body text-body-sm text-on-surface truncate">
                                  {fromMember?.name ?? t.from_member} →{' '}
                                  {toMember?.name ?? t.to_member}
                                </span>
                                <span className="font-mono text-mono-sm text-primary tabular-nums shrink-0">
                                  ₱{(t.amount / 100).toFixed(2)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => setShowSettleUpModal(false)}
                  className="w-full min-h-[44px] rounded-md bg-surface-container-low border border-outline-variant font-label text-label-lg text-on-surface hover:bg-surface-container"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* You Owe Section */}
          <section className="flex flex-col gap-md">
            <div className="flex items-center justify-between gap-md">
              <h2 className="font-headline text-title-lg text-on-surface">You owe:</h2>
              <span className="px-sm py-[3px] rounded-full bg-[#1B2D42]/68 border border-white/25 backdrop-blur-md font-label text-label-md text-secondary tabular-nums">
                {openYouOweCount} open
                {totalYouOwe > 0 ? ` · ₱${totalYouOwe.toFixed(2)}` : ''}
              </span>
            </div>

            {youOweItems.length === 0 ? (
              <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  You don’t owe anyone right now.
                </p>
              </div>
            ) : (
              youOweItems.map((item) => renderSettlementCard(item, 'you_owe'))
            )}
          </section>

          {/* People Owe You Section */}
          <section className="flex flex-col gap-md">
            <div className="flex items-center justify-between gap-md">
              <h2 className="font-headline text-title-lg text-on-surface">People owe you:</h2>
              <span className="px-sm py-[3px] rounded-full bg-[#1B2D42]/68 border border-white/25 backdrop-blur-md font-label text-label-md text-success tabular-nums">
                {openOwedToYouCount} open
                {totalOwedToYou > 0 ? ` · ₱${totalOwedToYou.toFixed(2)}` : ''}
              </span>
            </div>

            {owedToYouItems.length === 0 ? (
              <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  Nobody owes you right now.
                </p>
              </div>
            ) : (
              owedToYouItems.map((item) => renderSettlementCard(item, 'owed_to_you'))
            )}
          </section>

          {/* Settled Amounts Section */}
          <section className="flex flex-col gap-md">
            <div className="flex items-center justify-between gap-md">
              <h2 className="font-headline text-title-lg text-on-surface">Settled amounts:</h2>
              <span className="px-sm py-[3px] rounded-full bg-[#1B2D42]/68 border border-white/25 backdrop-blur-md font-label text-label-md text-success tabular-nums">
                {settledItems.length} settled
                {totalSettledAmount > 0 ? ` · ₱${totalSettledAmount.toFixed(2)}` : ''}
              </span>
            </div>

            {settledItems.length === 0 ? (
              <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  No settled balances yet.
                </p>
              </div>
            ) : (
              settledItems.map((item) =>
                renderSettlementCard(
                  item,
                  item.fromMemberId === currentMember.id ? 'you_owe' : 'owed_to_you'
                )
              )
            )}

            <Link
              to="/transactions"
              className="w-full inline-flex items-center justify-between min-h-[48px] px-lg py-sm rounded-lg bg-surface-container-lowest border border-outline-variant text-primary font-label hover:bg-surface-container-low transition-colors"
            >
              <span className="text-label-lg">
                See all transactions ({activeTrip.expenses.length})
              </span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </section>
        </>
      ) : (
        <>
          {/* Category Selection Strip */}
          <div
            role="tablist"
            aria-label="Filter personal expenses by category"
            className="flex items-center gap-xs overflow-x-auto pb-xs no-scrollbar"
          >
            {PERSONAL_CATEGORIES.map((cat) => {
              const active = personalCategoryFilter === cat.key;
              const catAmount =
                cat.key === 'all' ? totalPersonal : personalTotalsByCategory[cat.key];
              return (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPersonalCategoryFilter(cat.key)}
                  className={`inline-flex items-center gap-xs min-h-[38px] px-md py-xs rounded-full border font-label text-label-sm shrink-0 transition-colors duration-state-change ${
                    active
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {cat.icon}
                  </span>
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'opacity-90' : 'text-on-surface-variant'
                    }`}
                  >
                    ₱{catAmount.toFixed(0)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Inline Add / Edit Personal Expense Form */}
          {showPersonalForm && (
            <form
              onSubmit={handleSavePersonal}
              className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
            >
              <h2 className="font-body text-title-md text-on-surface">
                {editingPersonalId ? 'Edit personal expense' : 'Add personal expense'}
              </h2>
              <input
                type="text"
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="What did you buy? (e.g. Souvenirs, coffee)"
                className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-md focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-sm">
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                  placeholder="Amount (₱)"
                  className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm tabular-nums focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                />
                <select
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-sm focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {tripDays.map((day) => {
                    const val = day.dateLabel || day.label;
                    return (
                      <option key={day.key} value={val}>
                        {day.label}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-sm">
                <select
                  value={pCategory}
                  onChange={(e) =>
                    setPCategory(e.target.value as PersonalExpenseItem['category'])
                  }
                  className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
                >
                  <option value="food">Food &amp; Drinks</option>
                  <option value="shopping">Shopping</option>
                  <option value="souvenirs">Souvenirs</option>
                  <option value="transport">Transport</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={pStopTitle}
                  onChange={(e) => setPStopTitle(e.target.value)}
                  className="w-full min-h-[44px] px-md py-sm rounded-md bg-surface-container-low border border-outline-variant text-body-sm"
                >
                  <option value="">No linked activity</option>
                  {activeTrip.itinerary.map((stop) => (
                    <option key={stop.id} value={stop.title}>
                      {stop.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-sm">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors"
                >
                  {editingPersonalId ? 'Save changes' : 'Save to my profile'}
                </button>
                <button
                  type="button"
                  onClick={resetPersonalForm}
                  className="min-h-[44px] px-lg rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Personal Expense List */}
          <section className="flex flex-col gap-md">
            <div className="flex items-center justify-between gap-md">
              <h2 className="font-headline text-title-lg text-on-surface">
                {personalCategoryFilter === 'all'
                  ? 'Your personal expenses'
                  : `${selectedCategoryMeta?.label ?? ''} expenses`}
              </h2>
              <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                {filteredPersonalExpenses.length}{' '}
                {filteredPersonalExpenses.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {filteredPersonalExpenses.length === 0 ? (
              <div className="rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  {personalCategoryFilter === 'all'
                    ? 'No personal expenses logged yet. Tap “Add personal” to track your own spending.'
                    : `No personal expenses in ${selectedCategoryMeta?.label ?? 'this category'} yet.`}
                </p>
              </div>
            ) : (
              filteredPersonalExpenses.map((item) => {
                const isDeletingPersonal = confirmDeleteKey === `pexp-${item.id}`;
                return (
                <article
                  key={item.id}
                  className="relative rounded-lg bg-surface-container-lowest border border-outline-variant p-lg overflow-hidden"
                >
                  <div
                    className={`flex flex-col gap-sm transition-all duration-surface-enter ${
                      isDeletingPersonal ? 'blur-[4px] opacity-55 pointer-events-none select-none' : ''
                    }`}
                  >
                  <header className="flex items-start justify-between gap-md">
                    <div className="flex flex-col gap-xs min-w-0">
                      <h3 className="font-body text-title-md text-on-surface">{item.title}</h3>
                      <span className="font-body text-body-sm text-on-surface-variant capitalize">
                        {item.category}
                        {item.itineraryStopTitle ? ` · ${item.itineraryStopTitle}` : ''}
                      </span>
                    </div>
                    <span className="font-mono text-mono-md text-on-surface tabular-nums shrink-0">
                      ₱{item.amount.toFixed(2)}
                    </span>
                  </header>
                  <div className="flex items-center justify-between gap-md pt-xs border-t border-outline-variant">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {item.dateLabel}
                    </span>
                    <div className="flex items-center gap-xs">
                      <button
                        type="button"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => handleEditPersonal(item)}
                        className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container-low transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => setConfirmDeleteKey(`pexp-${item.id}`)}
                        className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/50 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </div>
                  </div>
                  </div>
                  <ConfirmDeleteOverlay
                    open={isDeletingPersonal}
                    subtitle={`${item.title} · ₱${item.amount.toFixed(2)}`}
                    onConfirm={() => {
                      deletePersonalExpense(item.id);
                      setConfirmDeleteKey(null);
                    }}
                    onCancel={() => setConfirmDeleteKey(null)}
                  />
                </article>
                );
              })
            )}
          </section>
        </>
      )}
    </AppShell>
  );
};
