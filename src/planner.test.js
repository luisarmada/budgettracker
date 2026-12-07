import test from 'node:test'
import assert from 'node:assert/strict'
import { payDateForMonth } from './budget.js'
import { activeAnnual, createPlanner, createNextMonth, monthSummary, setMonthsAhead, updateCarriedSavings } from './planner.js'
import { loadPlanner, savePlanner, STORAGE_KEY, validatePlanner } from './persistence.js'

function source() {
  return { page: 'calculator', budgetDate: '2026-12-07', payday: '2026-12-25', salary: '1000',
    categories: [{ id: 'category-1', name: 'Entertainment' }],
    necessary: [{ id: 1, name: 'Rent', amount: '500', categoryId: '' }],
    monthly: [{ id: 2, name: 'Streaming', amount: '10', categoryId: 'category-1' }],
    annual: [{ id: 3, name: 'Membership', amount: '100', saved: '20', due: '2027-03-25', monthlyAmount: '30', categoryId: '' }],
    spending: [{ id: 4, name: 'General', amount: '20', categoryId: '' }],
    investments: [{ id: 5, name: 'Investments', amount: '30', categoryId: '' }],
  }
}
const make = () => createPlanner(source(), '2026-12-07')
function storage() {
  const entries = new Map()
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) }
}

test('a planner converts the old payday date to a recurring day and starts a calendar month', () => {
  const planner = make()
  assert.equal(planner.paydayDay, 25)
  assert.equal(planner.months[0].budget.budgetDate, '2026-12-01')
  assert.equal(planner.months[0].budget.annual[0].monthlyAmount, '30')
  assert.equal(planner.selectedMonth, '2026-12')
  assert.equal(validatePlanner(planner), true)
})

test('monthly payday handles short months and returns to the chosen day', () => {
  assert.equal(payDateForMonth('2027-01', 31), '2027-01-31')
  assert.equal(payDateForMonth('2027-02', '31'), '2027-02-28')
  assert.equal(payDateForMonth('2027-03', 31), '2027-03-31')
  assert.equal(payDateForMonth('2028-02', 31), '2028-02-29')
  assert.equal(payDateForMonth('2027-01', ''), null)
})

test('new months copy the previous payments and accumulate annual savings once', () => {
  const planner = make()
  assert.equal(setMonthsAhead(planner, 3), true)
  assert.deepEqual(planner.months.map(month => month.key), ['2026-12', '2027-01', '2027-02', '2027-03'])
  assert.deepEqual(planner.months.map(month => month.budget.annual[0].saved), ['20', '50.00', '80.00', '110.00'])
  assert.ok(planner.months.every(month => month.budget.annual[0].monthlyAmount === '30'))
  assert.deepEqual(planner.months.map(month => monthSummary(month).remaining), [41000, 41000, 41000, 44000])
  assert.equal(activeAnnual(planner.months[3]).length, 0)
  assert.equal(planner.months[3].budget.annual.length, 1)
  updateCarriedSavings(planner)
  updateCarriedSavings(planner)
  assert.equal(planner.months[3].budget.annual[0].saved, '110.00')
})

test('funded bills stop on equality as well as overshoot, without losing the balance', () => {
  const planner = make()
  planner.months[0].budget.annual[0].monthlyAmount = '40'
  setMonthsAhead(planner, 4)
  assert.deepEqual(planner.months.map(month => activeAnnual(month).length), [1, 1, 0, 0, 0])
  assert.equal(planner.months[4].budget.annual[0].saved, '100.00')
  assert.equal(monthSummary(planner.months[4]).funded, 1)
})

test('an unknown annual target does not hide a savings entry', () => {
  const planner = make()
  planner.months[0].budget.annual[0].amount = ''
  setMonthsAhead(planner, 3)
  assert.equal(activeAnnual(planner.months[3]).length, 1)
  assert.equal(planner.months[3].budget.annual[0].saved, '110.00')
})

test('blank annual payments use the new month recommendation, explicit zero stays zero', () => {
  const planner = make()
  planner.months[0].budget.annual[0].monthlyAmount = ''
  setMonthsAhead(planner, 2)
  assert.equal(planner.months[0].budget.annual[0].monthlyAmount, '')
  assert.equal(planner.months[1].budget.annual[0].saved, '20.00')
  assert.equal(planner.months[1].budget.annual[0].monthlyAmount, '26.67')
  assert.equal(planner.months[2].budget.annual[0].monthlyAmount, '26.67')
  const zero = make()
  zero.months[0].budget.annual[0].monthlyAmount = '0'
  setMonthsAhead(zero, 2)
  assert.equal(zero.months[2].budget.annual[0].monthlyAmount, '0')
  assert.equal(zero.months[2].budget.annual[0].saved, '20.00')
})

test('a missing recommendation leaves blank payments blank instead of inventing a value', () => {
  const planner = make()
  planner.paydayDay = ''
  planner.months[0].budget.annual[0].monthlyAmount = ''
  setMonthsAhead(planner, 1)
  assert.equal(planner.months[1].budget.annual[0].monthlyAmount, '')
})

test('months are independent copies; added months use the last saved month', () => {
  const planner = make()
  setMonthsAhead(planner, 1)
  const january = planner.months[1].budget
  january.salary = '1200'
  january.necessary[0].amount = '550'
  january.categories[0].name = 'Leisure'
  january.monthly.push({ id: 6, name: 'Music', amount: '5', categoryId: 'category-1' })
  setMonthsAhead(planner, 2)
  assert.equal(planner.months[0].budget.salary, '1000')
  assert.equal(planner.months[0].budget.necessary[0].amount, '500')
  assert.equal(planner.months[0].budget.categories[0].name, 'Entertainment')
  assert.equal(planner.months[0].budget.monthly.length, 1)
  assert.equal(planner.months[2].budget.salary, '1200')
  assert.equal(planner.months[2].budget.necessary[0].amount, '550')
  assert.equal(planner.months[2].budget.monthly.length, 2)
  assert.notEqual(planner.months[2].budget.monthly, january.monthly)
})

test('editing an earlier payment updates later savings and funded visibility, not later payments', () => {
  const planner = make()
  setMonthsAhead(planner, 3)
  planner.months[0].budget.annual[0].monthlyAmount = '10'
  updateCarriedSavings(planner)
  assert.deepEqual(planner.months.map(month => month.budget.annual[0].saved), ['20', '30.00', '60.00', '90.00'])
  assert.equal(activeAnnual(planner.months[3]).length, 1)
  assert.equal(planner.months[1].budget.annual[0].monthlyAmount, '30')
})

test('explicit saved-balance overrides are retained and carry forward from that month', () => {
  const planner = make()
  setMonthsAhead(planner, 2)
  const row = planner.months[1].budget.annual[0]
  row.saved = '5'
  row.carrySavings = false
  planner.months[0].budget.annual[0].monthlyAmount = '100'
  updateCarriedSavings(planner)
  assert.equal(row.saved, '5')
  assert.equal(planner.months[2].budget.annual[0].saved, '35.00')
})

test('reducing the visible horizon preserves saved month edits', () => {
  const planner = make()
  setMonthsAhead(planner, 4)
  planner.months[3].budget.salary = '1500'
  setMonthsAhead(planner, 1)
  assert.equal(planner.months.length, 5)
  setMonthsAhead(planner, 4)
  assert.equal(planner.months[3].budget.salary, '1500')
  for (const count of [-1, 61, 1.5, 'invalid']) assert.equal(setMonthsAhead(planner, count), false)
})

test('new-month creation does not mutate its source or roll bill dates automatically', () => {
  const month = make().months[0]
  const before = JSON.stringify(month)
  const next = createNextMonth(month, 25)
  assert.equal(JSON.stringify(month), before)
  assert.equal(next.budget.annual[0].due, month.budget.annual[0].due)
})

test('all months, selected tab, horizon, payday, and overrides survive reload', () => {
  const planner = make()
  setMonthsAhead(planner, 4)
  planner.page = 'overview'
  planner.selectedMonth = '2027-02'
  planner.months[2].budget.annual[0].saved = '12.34'
  planner.months[2].budget.annual[0].carrySavings = false
  updateCarriedSavings(planner)
  const saved = storage()
  assert.equal(savePlanner(planner, () => saved), 'saved')
  assert.deepEqual(loadPlanner('2026-12-07', () => saved), { status: 'loaded', state: planner })
})

test('single-budget saves migrate without losing entries or manual payments', () => {
  const saved = storage()
  const state = source()
  saved.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }))
  const loaded = loadPlanner('2026-12-07', () => saved)
  assert.equal(loaded.status, 'loaded')
  assert.equal(loaded.state.paydayDay, 25)
  assert.equal(loaded.state.months[0].budget.annual[0].monthlyAmount, '30')
  assert.deepEqual(loaded.state.months[0].budget.monthly, state.monthly)
  assert.equal(JSON.parse(saved.getItem(STORAGE_KEY)).version, 1)
})

test('malformed planners and blocked storage fail gracefully without overwriting old data', () => {
  const saved = storage()
  const planner = make()
  setMonthsAhead(planner, 1)
  planner.months[1].key = planner.months[0].key
  const raw = JSON.stringify({ version: 2, state: planner })
  saved.setItem(STORAGE_KEY, raw)
  assert.equal(loadPlanner('2026-12-07', () => saved).status, 'invalid')
  assert.equal(savePlanner(planner, () => saved), 'invalid')
  assert.equal(saved.getItem(STORAGE_KEY), raw)
  const blocked = () => { throw new Error('Storage blocked') }
  assert.equal(loadPlanner('2026-12-07', blocked).status, 'unavailable')
  assert.equal(savePlanner(make(), blocked), 'unavailable')
})
