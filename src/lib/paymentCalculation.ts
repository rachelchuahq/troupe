export type ExpenseType = 'split' | 'personal';

export type PaymentRecordStatus = 'confirmed' | 'pending' | 'cancelled' | 'disputed';

export interface SplitParticipant {
  member_id: string;
  share?: number;
}

export interface CalculationExpense {
  id: string;
  amount: number; // integer in smallest currency unit (e.g. centavos)
  paid_by: string;
  type: ExpenseType;
  split_with: Array<string | SplitParticipant>;
}

export interface CalculationPayment {
  id?: string;
  from_member: string;
  to_member: string;
  amount: number; // integer in smallest currency unit (e.g. centavos)
  status: PaymentRecordStatus;
}

export interface SettlementTransfer {
  from_member: string;
  to_member: string;
  amount: number;
}

export interface ExpenseShareBreakdown {
  expense_id: string;
  shares: Record<string, number>;
}

export type SettleUpResult =
  | {
      ok: true;
      sharesByExpense: ExpenseShareBreakdown[];
      nets: Record<string, number>;
      transfers: SettlementTransfer[];
    }
  | {
      ok: false;
      error: string;
      blockedPayments: CalculationPayment[];
    };

function assertNonNegativeInteger(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer (got ${String(value)})`);
  }
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Step 1: Compute per-member shares for a single expense.
 * Ignores "personal" expenses (returns null).
 */
export function computeExpenseShares(
  expense: CalculationExpense,
  memberSet: ReadonlySet<string>
): ExpenseShareBreakdown | null {
  assertNonNegativeInteger(expense.amount, `Expense "${expense.id}" amount`);
  if (!memberSet.has(expense.paid_by)) {
    throw new Error(`Expense "${expense.id}" paid_by "${expense.paid_by}" is not a trip member`);
  }

  if (expense.type === 'personal') {
    return null;
  }

  if (!Array.isArray(expense.split_with) || expense.split_with.length === 0) {
    throw new Error(`Split expense "${expense.id}" must have at least one member in split_with`);
  }

  const normalized = expense.split_with.map((entry): SplitParticipant =>
    typeof entry === 'string' ? { member_id: entry } : entry
  );

  const seen = new Set<string>();
  for (const p of normalized) {
    if (!memberSet.has(p.member_id)) {
      throw new Error(
        `Expense "${expense.id}" split_with member "${p.member_id}" is not a trip member`
      );
    }
    if (seen.has(p.member_id)) {
      throw new Error(
        `Expense "${expense.id}" has duplicate member "${p.member_id}" in split_with`
      );
    }
    seen.add(p.member_id);
  }

  const hasAnyCustom = normalized.some((p) => p.share !== undefined);
  const hasAllCustom = normalized.every((p) => p.share !== undefined);

  if (hasAnyCustom && !hasAllCustom) {
    throw new Error(
      `Expense "${expense.id}" mixes custom shares with omitted shares; provide all or none`
    );
  }

  const shares: Record<string, number> = {};

  if (hasAllCustom) {
    let sum = 0;
    for (const p of normalized) {
      const share = p.share as number;
      assertNonNegativeInteger(share, `Expense "${expense.id}" share for "${p.member_id}"`);
      shares[p.member_id] = share;
      sum += share;
    }
    if (sum !== expense.amount) {
      throw new Error(
        `Expense "${expense.id}" custom shares sum to ${sum}, expected ${expense.amount}`
      );
    }
    return { expense_id: expense.id, shares };
  }

  // Equal split: sort member IDs deterministically, distribute remainder +1 one unit at a time
  const sortedIds = normalized.map((p) => p.member_id).sort(compareIds);
  const count = sortedIds.length;
  const remainder = expense.amount % count;
  const baseShare = (expense.amount - remainder) / count;

  for (let i = 0; i < count; i++) {
    const id = sortedIds[i];
    shares[id] = i < remainder ? baseShare + 1 : baseShare;
  }

  return { expense_id: expense.id, shares };
}

/**
 * Step 2: Compute net balances for every trip member.
 * Positive net = is owed money. Negative net = owes money.
 * Only "confirmed" payments affect net balances; pending/cancelled/disputed are ignored.
 */
export function computeNetBalances(
  memberIds: readonly string[],
  expenses: readonly CalculationExpense[],
  payments: readonly CalculationPayment[] = []
): {
  sharesByExpense: ExpenseShareBreakdown[];
  nets: Record<string, number>;
} {
  const uniqueMembers = Array.from(new Set(memberIds)).sort(compareIds);
  const memberSet = new Set(uniqueMembers);

  const nets: Record<string, number> = {};
  for (const id of uniqueMembers) {
    nets[id] = 0;
  }

  const sharesByExpense: ExpenseShareBreakdown[] = [];

  for (const expense of expenses) {
    const breakdown = computeExpenseShares(expense, memberSet);
    if (!breakdown) continue;

    sharesByExpense.push(breakdown);
    nets[expense.paid_by] += expense.amount;
    for (const [memberId, share] of Object.entries(breakdown.shares)) {
      nets[memberId] -= share;
    }
  }

  for (const payment of payments) {
    assertNonNegativeInteger(payment.amount, 'Payment amount');
    if (!memberSet.has(payment.from_member)) {
      throw new Error(`Payment from_member "${payment.from_member}" is not a trip member`);
    }
    if (!memberSet.has(payment.to_member)) {
      throw new Error(`Payment to_member "${payment.to_member}" is not a trip member`);
    }
    if (payment.status === 'confirmed') {
      nets[payment.from_member] += payment.amount;
      nets[payment.to_member] -= payment.amount;
    }
  }

  let totalNet = 0;
  for (const id of uniqueMembers) {
    totalNet += nets[id];
  }
  if (totalNet !== 0) {
    throw new Error(`Invariant failed: net balances sum to ${totalNet}, expected 0`);
  }

  return { sharesByExpense, nets };
}

/**
 * Step 3: Simplify net balances into minimal deterministic transfers.
 * Repeatedly matches largest debtor with largest creditor (ties broken by member id).
 */
export function simplifyBalances(nets: Readonly<Record<string, number>>): SettlementTransfer[] {
  const creditors: Array<{ id: string; amount: number }> = [];
  const debtors: Array<{ id: string; amount: number }> = [];

  for (const id of Object.keys(nets).sort(compareIds)) {
    const net = nets[id];
    if (net > 0) {
      creditors.push({ id, amount: net });
    } else if (net < 0) {
      debtors.push({ id, amount: -net });
    }
  }

  const transfers: SettlementTransfer[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    // Largest amount first, tie-break by smallest member id
    debtors.sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));
    creditors.sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));

    const debtor = debtors[0];
    const creditor = creditors[0];
    const transferAmount = Math.min(debtor.amount, creditor.amount);

    transfers.push({
      from_member: debtor.id,
      to_member: creditor.id,
      amount: transferAmount,
    });

    debtor.amount -= transferAmount;
    creditor.amount -= transferAmount;

    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }

  return transfers;
}

/**
 * Full Settle Up calculation:
 * - Blocks if any payment is "pending" or "disputed" and returns an error listing them.
 * - Otherwise computes shares, net balances, and minimal deterministic transfers.
 */
export function calculateSettleUp(
  memberIds: readonly string[],
  expenses: readonly CalculationExpense[],
  payments: readonly CalculationPayment[] = []
): SettleUpResult {
  const blockedPayments = payments.filter(
    (p) => p.status === 'pending' || p.status === 'disputed'
  );

  if (blockedPayments.length > 0) {
    const summary = blockedPayments
      .map(
        (p) =>
          `${p.id ?? `${p.from_member}->${p.to_member}`} (${p.status}: ${p.from_member} -> ${p.to_member}, ${p.amount})`
      )
      .join('; ');
    return {
      ok: false,
      error: `Settle up is blocked by ${blockedPayments.length} unresolved payment(s): ${summary}`,
      blockedPayments,
    };
  }

  const { sharesByExpense, nets } = computeNetBalances(memberIds, expenses, payments);
  const transfers = simplifyBalances(nets);

  return {
    ok: true,
    sharesByExpense,
    nets,
    transfers,
  };
}
