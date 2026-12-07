import test from 'node:test'
import assert from 'node:assert/strict'
import { annualPlan, annualRecommendation, calculateBudget, nextPayday, toCents } from './budget.js'

test('money is converted to pennies and invalid inputs are rejected', () => {
  assert.equal(toCents('10.29'), 1029)
  assert.equal(toCents(''), 0)
  for (const value of [-1, 'invalid', Infinity, '1.001', 1e18]) assert.equal(toCents(value), null)
})

test('annual pots subtract savings and count contributions across the year boundary', () => {
  assert.deepEqual(annualPlan(120, 30, '2027-03-01', '2026-12-07'), { status: 'ready', monthly: 3000, months: 3, shortfall: 9000 })
  assert.equal(annualPlan(120, 30, '2027-03-31', '2026-12-07').monthly, 3000)
})

test('monthly contributions round up so the target is fully covered', () => {
  const plan = annualPlan(100, 0, '2027-03-01', '2026-12-07')
  assert.equal(plan.monthly, 3334)
  assert.ok(plan.monthly * plan.months >= plan.shortfall)
})

test('due today, this month, next month, and overdue bills require the shortfall now', () => {
  for (const date of ['2026-12-07', '2026-12-31', '2027-01-01', '2026-01-01']) {
    const plan = annualPlan(100, 25, date, '2026-12-07')
    assert.equal(plan.monthly, 7500)
    assert.equal(plan.months, 1)
  }
  assert.equal(annualPlan(100, 25, '2026-12-06', '2026-12-07').status, 'overdue')
})

test('fully funded and overfunded pots require no salary allocation', () => {
  for (const saved of [100, 150]) assert.equal(annualPlan(100, saved, '2027-03-01', '2026-12-07').monthly, 0)
})

test('invalid or missing dates and amounts make a pot incomplete', () => {
  for (const date of ['', '2027-02-29', '2026-13-01', 'bad-date']) assert.equal(annualPlan(100, 0, date, '2026-12-07').status, 'incomplete')
  assert.equal(annualPlan(100, 0, '2028-02-29', '2026-12-07').status, 'ready')
  assert.equal(annualPlan(100, 0, '2027-01-01', '').status, 'incomplete')
  assert.equal(annualPlan(100, -1, '2027-01-01', '2026-12-07').status, 'incomplete')
})

test('running balances follow every allocation, include pots once, and preserve overspending', () => {
  const result = calculateBudget(1000, [
    { id: 'essentials', rows: [{ id: 1, amount: 600 }, { id: 2, amount: 100 }] },
    { id: 'annual', rows: [{ id: 3, cents: annualPlan(120, 30, '2027-03-01', '2026-12-07').monthly }] },
    { id: 'investments', rows: [{ id: 4, amount: 300 }] },
  ])
  assert.deepEqual(result.entries.map(row => row.remaining), [40000, 30000, 27000, -3000])
  assert.deepEqual(result.entries.map(row => row.allocated), [60000, 70000, 73000, 103000])
  assert.ok(result.entries.every(row => row.allocated + row.remaining === result.salary))
  assert.equal(result.allocated, 103000)
  assert.equal(result.remaining, -3000)
  assert.equal(result.sections[1].total, 3000)
})

test('editing or removing entries recalculates balances without floating point drift', () => {
  const rows = [{ id: 1, amount: 0.1 }, { id: 2, amount: 0.2 }]
  const calculate = () => calculateBudget(1, [{ id: 'spending', rows }])
  assert.equal(calculate().remaining, 70)
  assert.deepEqual(calculate().entries.map(row => row.allocated), [10, 30])
  rows[0].amount = 0.3
  assert.equal(calculate().remaining, 50)
  rows.splice(0, 1)
  assert.equal(calculate().remaining, 80)
  assert.equal(calculate().entries[0].allocated, 20)
  rows[0].amount = -1
  assert.equal(calculate().remaining, 100)
  assert.equal(calculate().entries[0].allocated, 0)
})

test('payday timing changes how many contributions fit before a bill', () => {
  const early = annualPlan(120, 0, '2027-03-20', '2026-12-07', '2026-12-15')
  const late = annualPlan(120, 0, '2027-03-20', '2026-12-07', '2026-12-25')
  assert.equal(early.months, 4)
  assert.equal(early.monthly, 3000)
  assert.equal(late.months, 3)
  assert.equal(late.monthly, 4000)
})

test('paydays on the planning date and due date both count', () => {
  assert.equal(annualPlan(90, 0, '2027-02-25', '2026-12-25', '2026-12-25').months, 3)
  assert.equal(annualPlan(90, 0, '2027-02-24', '2026-12-25', '2026-12-25').months, 2)
  const today = annualPlan(90, 20, '2026-12-25', '2026-12-25', '2026-12-25')
  assert.equal(today.months, 1)
  assert.equal(today.monthly, 7000)
})

test('bills before the next payday and overdue bills expose an immediate shortfall', () => {
  const before = annualPlan(100, 25, '2026-12-20', '2026-12-07', '2026-12-25')
  assert.deepEqual(before, { status: 'before-payday', monthly: 7500, months: 0, shortfall: 7500 })
  const overdue = annualPlan(100, 25, '2026-12-06', '2026-12-07', '2026-12-25')
  assert.equal(overdue.status, 'overdue')
  assert.equal(overdue.months, 0)
  assert.equal(overdue.monthly, 7500)
  assert.equal(annualPlan(100, 100, '2026-12-20', '2026-12-07', '2026-12-25').monthly, 0)
})

test('short months clamp the payday without shifting subsequent months', () => {
  assert.equal(nextPayday('2027-01-31', '2027-02-01'), '2027-02-28')
  assert.equal(nextPayday('2027-01-31', '2027-03-01'), '2027-03-31')
  assert.equal(nextPayday('2028-01-31', '2028-02-01'), '2028-02-29')
  assert.equal(nextPayday('2028-01-31', '2028-04-01'), '2028-04-30')
  assert.equal(annualPlan(100, 0, '2027-03-30', '2027-01-31', '2027-01-31').months, 2)
  assert.equal(annualPlan(100, 0, '2027-03-31', '2027-01-31', '2027-01-31').months, 3)
})

test('past paydays roll forward while a future starting payday is respected', () => {
  assert.equal(nextPayday('2026-12-25', '2027-01-26'), '2027-02-25')
  assert.equal(nextPayday('2026-12-25', '2026-12-26'), '2027-01-25')
  assert.equal(nextPayday('2027-02-25', '2026-12-07'), '2027-02-25')
  assert.equal(annualPlan(120, 0, '2027-03-25', '2026-12-07', '2027-02-25').months, 2)
})

test('missing or invalid payday prevents recommendations without changing chosen amounts', () => {
  const row = { amount: '120', saved: '0', due: '2027-03-20', monthlyAmount: '15' }
  for (const payday of ['', '2027-02-30', 'invalid']) {
    assert.equal(nextPayday(payday, '2026-12-07'), null)
    assert.equal(annualRecommendation(row, '2026-12-07', payday).status, 'incomplete')
  }
  annualRecommendation(row, '2026-12-07', '2026-12-15')
  assert.equal(row.monthlyAmount, '15')
})
