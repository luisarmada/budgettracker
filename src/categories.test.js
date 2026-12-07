import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCategoryPots, categoryNameError } from './categories.js'
import { calculateBudget, toCents } from './budget.js'

const planningDate = '2026-12-07'
const categories = [{ id: 'fun', name: 'Entertainment' }, { id: 'home', name: 'Home' }]
const monthly = (overrides = {}) => ({ id: 1, name: 'Streaming', amount: '15.99', categoryId: 'fun', ...overrides })
const annual = (overrides = {}) => ({ id: 2, name: 'Membership', monthlyAmount: '30', amount: '120', saved: '30', due: '2027-03-01', categoryId: 'fun', ...overrides })

test('annual subscriptions have their own pots even with a legacy shared category assignment', () => {
  const [pot, monthlyPot] = buildCategoryPots(categories, [monthly()], [annual()], planningDate)
  assert.equal(pot.id, 'annual-2')
  assert.equal(pot.name, 'Membership')
  assert.equal(pot.type, 'annual')
  assert.equal(pot.monthlyBills, 0)
  assert.equal(pot.annualContribution, 3000)
  assert.equal(pot.transfer, 3000)
  assert.equal(pot.saved, 3000)
  assert.equal(pot.balanceAfterTransfer, 6000)
  assert.equal(pot.annualTarget, 12000)
  assert.equal(pot.annualShortfall, 9000)
  assert.deepEqual(pot.expenses.map(row => row.name), ['Membership'])
  assert.equal(pot.expenses[0].due, '2027-03-01')
  assert.equal(monthlyPot.transfer, 1599)
  assert.equal(monthlyPot.saved, 0)
  assert.deepEqual(monthlyPot.expenses.map(row => row.name), ['Streaming'])
})

test('each annual bill keeps its own deadline, rounding, and savings allocation', () => {
  const pots = buildCategoryPots([], [], [
    annual({ id: 1, amount: '100', saved: '0', monthlyAmount: '33.34' }),
    annual({ id: 2, amount: '100', saved: '200', monthlyAmount: '0' }),
    annual({ id: 3, amount: '50', saved: '10', due: '2026-11-01', monthlyAmount: '40' }),
  ], planningDate)
  assert.equal(pots.length, 3)
  assert.deepEqual(pots.map(pot => pot.transfer), [3334, 0, 4000])
  assert.equal(pots.reduce((sum, pot) => sum + pot.transfer, 0), 7334)
  assert.equal(pots.reduce((sum, pot) => sum + pot.annualShortfall, 0), 14000)
  assert.equal(pots[2].expenses[0].status, 'overdue')
  assert.equal(pots.reduce((sum, pot) => sum + pot.balanceAfterTransfer, 0), 28334)
})

test('renaming and reassigning categories preserve expense identity and overall totals', () => {
  const row = monthly()
  const renamed = [{ id: 'fun', name: 'Leisure' }, categories[1]]
  const before = buildCategoryPots(renamed, [row], [annual()], planningDate)
  assert.equal(before[1].name, 'Leisure')
  assert.equal(before[1].expenses.length, 1)
  row.categoryId = 'home'
  const after = buildCategoryPots(renamed, [row], [annual()], planningDate)
  assert.equal(after[0].transfer, 3000)
  assert.equal(after[1].transfer, 0)
  assert.equal(after[2].transfer, 1599)
  assert.equal(after[2].expenses[0].id, row.id)
  assert.equal(after.reduce((sum, pot) => sum + pot.transfer, 0), before.reduce((sum, pot) => sum + pot.transfer, 0))
})

test('unassigned entries and entries from removed categories remain visible', () => {
  const pots = buildCategoryPots([], [monthly({ categoryId: '' })], [annual()], planningDate)
  assert.equal(pots.length, 2)
  assert.equal(pots[0].name, 'Membership')
  assert.equal(pots[0].transfer, 3000)
  assert.equal(pots[1].name, 'Uncategorized')
  assert.equal(pots[1].expenses.length, 1)
  assert.equal(pots[1].transfer, 1599)
})

test('invalid entries are flagged and excluded while known expense details stay visible', () => {
  const pots = buildCategoryPots(categories, [monthly({ amount: '-10' })], [annual({ due: '', monthlyAmount: '-1' }), annual({ id: 3, saved: '-1', monthlyAmount: '1.001' })], planningDate)
  assert.equal(pots.filter(pot => pot.incomplete).length, 3)
  assert.equal(pots[0].expenses[0].cost, 12000)
  assert.ok(pots.every(pot => pot.transfer === 0 && pot.saved === 0 && pot.balanceAfterTransfer === 0))
})

test('empty categories remain available but untouched monthly placeholders are omitted', () => {
  const pots = buildCategoryPots(categories, [monthly({ name: '', amount: '', categoryId: '' })], [], planningDate)
  assert.equal(pots.length, 2)
  assert.ok(pots.every(pot => pot.expenses.length === 0 && pot.transfer === 0))
  assert.equal(buildCategoryPots(categories, [monthly({ name: '', amount: 0, categoryId: '' })], [], planningDate).length, 3)
})

test('all category transfers reconcile with subscription allocations in the calculator', () => {
  const monthlyRows = [monthly(), monthly({ id: 3, amount: '9.50', categoryId: '' }), monthly({ id: 4, amount: '-1' })]
  const annualRows = [annual(), annual({ id: 5, amount: '75', categoryId: 'home' }), annual({ id: 6, due: '' })]
  const pots = buildCategoryPots(categories, monthlyRows, annualRows, planningDate)
  const budget = calculateBudget(1000, [
    { id: 'monthly', rows: monthlyRows },
    { id: 'annual', rows: annualRows.map(row => ({ ...row, cents: toCents(row.monthlyAmount) ?? 0 })) },
  ])
  assert.equal(pots.reduce((sum, pot) => sum + pot.transfer, 0), budget.allocated)
})

test('category names reject blanks and case-insensitive duplicates while allowing renaming in place', () => {
  assert.ok(categoryNameError('   ', categories))
  assert.ok(categoryNameError(' entertainment ', categories))
  assert.equal(categoryNameError(' Entertainment ', categories, 'fun'), '')
  assert.equal(categoryNameError('Travel', categories), '')
})

test('annual pot identity follows the entry, including rename, duplicate names, and deletion', () => {
  const rows = [annual(), annual({ id: 3 })]
  const pots = buildCategoryPots([], [], rows, planningDate)
  assert.equal(pots.length, 2)
  assert.notEqual(pots[0].id, pots[1].id)
  rows[0].name = 'Renamed membership'
  const renamed = buildCategoryPots([], [], rows, planningDate)
  assert.equal(renamed[0].id, pots[0].id)
  assert.equal(renamed[0].name, 'Renamed membership')
  assert.equal(renamed[0].saved, pots[0].saved)
  rows.splice(0, 1)
  const remaining = buildCategoryPots([], [], rows, planningDate)
  assert.equal(remaining.length, 1)
  assert.equal(remaining[0].id, pots[1].id)
})

test('chosen annual amounts control transfers independently of recommendations', () => {
  for (const [monthlyAmount, expected] of [['10', 1000], ['50', 5000], ['0', 0], ['', 0]]) {
    const [pot] = buildCategoryPots([], [], [annual({ monthlyAmount })], planningDate)
    assert.equal(pot.transfer, expected)
    assert.equal(pot.balanceAfterTransfer, 3000 + expected)
    assert.equal(pot.expenses[0].recommended, 3000)
  }
})

test('missing or invalid recommendation details do not exclude a valid chosen amount', () => {
  for (const details of [{ amount: '', saved: '', due: '' }, { saved: '-1' }, { due: 'invalid' }]) {
    const [pot] = buildCategoryPots([], [], [annual({ ...details, monthlyAmount: '12.34' })], planningDate)
    assert.equal(pot.transfer, 1234)
    assert.equal(pot.incomplete, false)
    assert.equal(pot.detailsIncomplete, true)
    assert.equal(pot.expenses[0].recommended, null)
  }
})

test('changing recommendation inputs leaves the chosen allocation unchanged', () => {
  const row = annual({ monthlyAmount: '15' })
  const initial = buildCategoryPots([], [], [row], planningDate)[0]
  row.amount = '240'
  row.saved = '40'
  row.due = '2027-02-01'
  const updated = buildCategoryPots([], [], [row], planningDate)[0]
  assert.equal(initial.transfer, 1500)
  assert.equal(updated.transfer, 1500)
  assert.equal(updated.expenses[0].recommended, 10000)
})

test('pot recommendations follow payday changes while transfers retain chosen amounts', () => {
  const row = annual({ amount: '120', saved: '0', due: '2027-03-20', monthlyAmount: '15' })
  const early = buildCategoryPots([], [], [row], planningDate, '2026-12-15')[0]
  const late = buildCategoryPots([], [], [row], planningDate, '2026-12-25')[0]
  const unset = buildCategoryPots([], [], [row], planningDate, '')[0]
  assert.equal(early.expenses[0].recommended, 3000)
  assert.equal(late.expenses[0].recommended, 4000)
  assert.equal(unset.expenses[0].recommended, null)
  for (const pot of [early, late, unset]) assert.equal(pot.transfer, 1500)
})
