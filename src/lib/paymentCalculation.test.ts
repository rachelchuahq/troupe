import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSettleUp,
  computeExpenseShares,
  computeNetBalances,
  type CalculationExpense,
  type CalculationPayment,
} from './paymentCalculation.ts';

describe('paymentCalculation', () => {
  it('1. A paid 600, B paid 400, equal split between A and B -> B pays A 100', () => {
    const members = ['A', 'B'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 600, paid_by: 'A', type: 'split', split_with: ['A', 'B'] },
      { id: 'e2', amount: 400, paid_by: 'B', type: 'split', split_with: ['A', 'B'] },
    ];

    const result = calculateSettleUp(members, expenses, []);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.deepEqual(result.nets, { A: 100, B: -100 });
    assert.deepEqual(result.transfers, [
      { from_member: 'B', to_member: 'A', amount: 100 },
    ]);
  });

  it('2. Four members, different amounts, equal splits -> nets sum to 0, transfers clear all balances, minimal count', () => {
    const members = ['A', 'B', 'C', 'D'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 1000, paid_by: 'A', type: 'split', split_with: members },
      { id: 'e2', amount: 600, paid_by: 'B', type: 'split', split_with: members },
      { id: 'e3', amount: 200, paid_by: 'C', type: 'split', split_with: members },
      { id: 'e4', amount: 200, paid_by: 'D', type: 'split', split_with: members },
    ];
    // Total = 2000 -> 500 each. Nets: A=+500, B=+100, C=-300, D=-300.

    const result = calculateSettleUp(members, expenses, []);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    const netSum = Object.values(result.nets).reduce((acc, v) => acc + v, 0);
    assert.equal(netSum, 0);

    // Minimal transfer count for 4 non-zero balances is <= 3
    assert.ok(result.transfers.length <= 3);
    assert.equal(result.transfers.length, 3);

    // Verify applying transfers clears every member's balance to 0
    const cleared = { ...result.nets };
    for (const t of result.transfers) {
      cleared[t.from_member] += t.amount;
      cleared[t.to_member] -= t.amount;
    }
    assert.deepEqual(cleared, { A: 0, B: 0, C: 0, D: 0 });
  });

  it('3. Custom split amounts are respected and mismatched sums are rejected', () => {
    const members = ['A', 'B', 'C'];
    const expenses: CalculationExpense[] = [
      {
        id: 'e1',
        amount: 1000,
        paid_by: 'A',
        type: 'split',
        split_with: [
          { member_id: 'A', share: 200 },
          { member_id: 'B', share: 500 },
          { member_id: 'C', share: 300 },
        ],
      },
    ];

    const result = calculateSettleUp(members, expenses, []);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.deepEqual(result.nets, { A: 800, B: -500, C: -300 });
    assert.deepEqual(result.transfers, [
      { from_member: 'B', to_member: 'A', amount: 500 },
      { from_member: 'C', to_member: 'A', amount: 300 },
    ]);

    assert.throws(
      () =>
        calculateSettleUp(members, [
          {
            id: 'bad',
            amount: 1000,
            paid_by: 'A',
            type: 'split',
            split_with: [
              { member_id: 'A', share: 200 },
              { member_id: 'B', share: 200 },
            ],
          },
        ]),
      /custom shares sum to 400, expected 1000/
    );
  });

  it('4. Personal expenses are ignored', () => {
    const members = ['A', 'B'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 5000, paid_by: 'A', type: 'personal', split_with: ['A'] },
      { id: 'e2', amount: 200, paid_by: 'B', type: 'split', split_with: ['A', 'B'] },
    ];

    const result = calculateSettleUp(members, expenses, []);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.sharesByExpense.length, 1);
    assert.deepEqual(result.nets, { A: -100, B: 100 });
    assert.deepEqual(result.transfers, [
      { from_member: 'A', to_member: 'B', amount: 100 },
    ]);
  });

  it('5. Rounding: 1000 split among 3 people gives shares 334, 333, 333 summing to 1000', () => {
    const breakdown = computeExpenseShares(
      { id: 'e1', amount: 1000, paid_by: 'A', type: 'split', split_with: ['C', 'A', 'B'] },
      new Set(['A', 'B', 'C'])
    );
    assert.ok(breakdown);
    assert.deepEqual(breakdown.shares, { A: 334, B: 333, C: 333 });
    const sum = Object.values(breakdown.shares).reduce((a, b) => a + b, 0);
    assert.equal(sum, 1000);
  });

  it('6. Confirmed mid-trip payment reduces the amount owed at Settle up', () => {
    const members = ['A', 'B'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 1000, paid_by: 'A', type: 'split', split_with: ['A', 'B'] },
    ];
    const payments: CalculationPayment[] = [
      { id: 'p1', from_member: 'B', to_member: 'A', amount: 300, status: 'confirmed' },
    ];

    const result = calculateSettleUp(members, expenses, payments);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.deepEqual(result.nets, { A: 200, B: -200 });
    assert.deepEqual(result.transfers, [
      { from_member: 'B', to_member: 'A', amount: 200 },
    ]);
  });

  it('7. Pending payment blocks Settle up with an error listing it and is not counted in balances', () => {
    const members = ['A', 'B'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 1000, paid_by: 'A', type: 'split', split_with: ['A', 'B'] },
    ];
    const payments: CalculationPayment[] = [
      { id: 'p-pending', from_member: 'B', to_member: 'A', amount: 500, status: 'pending' },
    ];

    // Not counted in balances
    const { nets } = computeNetBalances(members, expenses, payments);
    assert.deepEqual(nets, { A: 500, B: -500 });

    // Blocks Settle up
    const result = calculateSettleUp(members, expenses, payments);
    assert.equal(result.ok, false);
    if (result.ok) return;

    assert.equal(result.blockedPayments.length, 1);
    assert.equal(result.blockedPayments[0].id, 'p-pending');
    assert.match(result.error, /p-pending/);
    assert.match(result.error, /pending/);
  });

  it('8. Everyone already even returns no transfers', () => {
    const members = ['A', 'B', 'C'];
    const expenses: CalculationExpense[] = [
      { id: 'e1', amount: 300, paid_by: 'A', type: 'split', split_with: members },
      { id: 'e2', amount: 300, paid_by: 'B', type: 'split', split_with: members },
      { id: 'e3', amount: 300, paid_by: 'C', type: 'split', split_with: members },
    ];

    const result = calculateSettleUp(members, expenses, []);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.deepEqual(result.nets, { A: 0, B: 0, C: 0 });
    assert.deepEqual(result.transfers, []);
  });
});
