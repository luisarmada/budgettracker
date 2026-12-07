import { annualRecommendation, calculateBudget, paydayDay, prepareAnnualEntry, toCents } from './budget.js'

export const MAX_MONTHS_AHEAD = 60
export const copy = value => JSON.parse(JSON.stringify(value))
export const validMonth = value => typeof value === 'string' && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value)

export function nextMonth(key) {
  const [year, month] = key.split('-').map(Number)
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
}

export function monthLabel(key) {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${key}-01T12:00:00`))
}

export function isFunded(row) {
  const target = row.amount === '' ? null : toCents(row.amount)
  const saved = toCents(row.saved)
  return target !== null && saved !== null && saved >= target
}

// Keep funded records for their saved balances, but stop allocating in future months.
export function activeAnnual(month) {
  return month.budget.annual.filter(row => !month.projected || !isFunded(row))
}

export function budgetSections(month) {
  const budget = month.budget
  return [
    { id: 'necessary', title: 'Necessary expenses', rows: budget.necessary },
    { id: 'annual', title: 'Annual subscription pots', rows: activeAnnual(month).map(row => ({ ...row, cents: toCents(row.monthlyAmount) ?? 0 })) },
    { id: 'monthly', title: 'Monthly subscriptions', rows: budget.monthly },
    { id: 'spending', title: 'Spending pots', rows: budget.spending },
    { id: 'investments', title: 'Investments', rows: budget.investments },
  ]
}

export function monthSummary(month) {
  const result = calculateBudget(month.budget.salary, budgetSections(month))
  const amounts = [month.budget.salary, ...['necessary', 'monthly', 'spending', 'investments'].flatMap(group => month.budget[group].map(row => row.amount)), ...activeAnnual(month).map(row => row.monthlyAmount)]
  return { ...result, invalid: amounts.some(amount => toCents(amount) === null),
    saved: month.budget.annual.reduce((sum, row) => sum + (toCents(row.saved) ?? 0), 0),
    funded: month.budget.annual.length - activeAnnual(month).length }
}

export function createPlanner(budget, fallbackDate) {
  const key = validMonth(budget.budgetDate?.slice(0, 7)) ? budget.budgetDate.slice(0, 7) : fallbackDate.slice(0, 7)
  const initial = copy(budget)
  initial.annual = initial.annual.map(row => prepareAnnualEntry(row, budget.budgetDate))
  initial.budgetDate = `${key}-01`
  initial.page = 'calculator'
  return { page: ['calculator', 'pots', 'overview'].includes(budget.page) ? budget.page : 'calculator',
    selectedMonth: key, monthsAhead: 0, paydayDay: paydayDay(budget.payday) ?? '',
    months: [{ key, projected: false, budget: initial }] }
}

function closingSavings(row, previous) {
  const saved = toCents(row.saved)
  if (saved === null) return row.saved
  const contribution = previous.projected && isFunded(row) ? 0 : (toCents(row.monthlyAmount) ?? 0)
  return ((saved + contribution) / 100).toFixed(2)
}

export function createNextMonth(previous, payday) {
  const key = nextMonth(previous.key)
  if (!validMonth(key)) throw new Error('No later month available')
  const budget = copy(previous.budget)
  budget.budgetDate = `${key}-01`
  budget.annual = previous.budget.annual.map(row => {
    const next = { ...copy(row), saved: closingSavings(row, previous), carrySavings: true }
    if (row.monthlyAmount === '' || row.monthlyAmount === undefined) {
      const recommendation = annualRecommendation(next, budget.budgetDate, payday)
      next.monthlyAmount = recommendation.status === 'incomplete' ? '' : (recommendation.monthly / 100).toFixed(2)
    }
    return next
  })
  return { key, projected: true, budget }
}

// Only savings are linked after creation. Explicit monthly payments stay independent.
export function updateCarriedSavings(planner) {
  for (let index = 1; index < planner.months.length; index++) {
    const previous = planner.months[index - 1]
    for (const row of planner.months[index].budget.annual) {
      if (!row.carrySavings) continue
      const source = previous.budget.annual.find(entry => entry.id === row.id)
      if (!source) continue
      const saved = closingSavings(source, previous)
      if (row.saved !== saved) row.saved = saved
    }
  }
}

export function setMonthsAhead(planner, value) {
  const count = Number(value)
  if (!Number.isInteger(count) || count < 0 || count > MAX_MONTHS_AHEAD) return false
  updateCarriedSavings(planner)
  while (planner.months.length < count + 1) {
    const last = planner.months.at(-1)
    if (!validMonth(nextMonth(last.key))) return false
    planner.months.push(createNextMonth(last, planner.paydayDay))
  }
  // A shorter view never deletes saved months or their edits.
  planner.monthsAhead = count
  return true
}
