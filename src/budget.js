const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
export const formatMoney = cents => currency.format(cents / 100)

// Keep all arithmetic in pennies. Empty amounts are zero; invalid values are excluded.
export function toCents(value) {
  if (value === '' || value == null) return 0
  const amount = Number(value)
  const cents = Math.round(amount * 100)
  if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(cents) || Math.abs(amount * 100 - cents) > 0.000001) return null
  return cents
}

function dateParts(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(`${value}T12:00:00`)
  if (parsed.getFullYear() !== year || parsed.getMonth() + 1 !== month || parsed.getDate() !== day) return null
  return { year, month, day }
}

function paydayInMonth(monthIndex, day) {
  const year = Math.floor(monthIndex / 12)
  const month = monthIndex % 12 + 1
  if (year < 1 || year > 9999) return null
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(day, days[month - 1])).padStart(2, '0')}`
}

export function paydayDay(value) {
  const legacy = dateParts(value)
  if (legacy) return legacy.day
  const day = Number(value)
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null
}

export function payDateForMonth(month, day) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !paydayDay(day)) return null
  const [year, number] = month.split('-').map(Number)
  return paydayInMonth(year * 12 + number - 1, paydayDay(day))
}

// Recur from the supplied payday, preserving its day through short months.
export function nextPayday(payday, planningDate) {
  const anchor = dateParts(payday)
  const start = dateParts(planningDate)
  const day = paydayDay(payday)
  if (!day || !start) return null
  let month = start.year * 12 + start.month - 1
  if (anchor) month = Math.max(anchor.year * 12 + anchor.month - 1, month)
  let next = paydayInMonth(month, day)
  if (next < planningDate) next = paydayInMonth(++month, day)
  return next
}

export function annualPlan(cost, saved, dueDate, planningDate, payday) {
  const target = toCents(cost)
  const balance = toCents(saved)
  const due = dateParts(dueDate)
  const start = dateParts(planningDate)
  if (target === null || balance === null || !due || !start) return { status: 'incomplete', monthly: 0, months: 0, shortfall: 0 }
  // Undefined retains the old calendar rule for saved-budget migration.
  // The current UI always supplies its payday field, including an empty value.
  let months = Math.max(1, (due.year - start.year) * 12 + due.month - start.month)
  if (payday !== undefined) {
    const next = nextPayday(payday, planningDate)
    if (!next) return { status: 'incomplete', monthly: 0, months: 0, shortfall: 0 }
    const first = dateParts(next)
    months = 0
    if (next <= dueDate) {
      months = (due.year - first.year) * 12 + due.month - first.month + 1
      if (paydayInMonth(due.year * 12 + due.month - 1, paydayDay(payday)) > dueDate) months -= 1
    }
  }
  const shortfall = Math.max(0, target - balance)
  return { status: dueDate < planningDate ? 'overdue' : months === 0 ? 'before-payday' : 'ready', monthly: Math.ceil(shortfall / Math.max(1, months)), months, shortfall }
}

export function annualRecommendation(row, planningDate, payday) {
  return annualPlan(row.amount === '' ? NaN : row.amount, row.saved, row.due, planningDate, payday)
}

// Preserve the previous allocation when opening a budget saved before manual amounts.
export function prepareAnnualEntry(row, planningDate) {
  return { ...row, categoryId: '', monthlyAmount: row.monthlyAmount === undefined
    ? (annualRecommendation(row, planningDate).monthly / 100).toFixed(2)
    : row.monthlyAmount }
}

export function calculateBudget(salary, groups) {
  const income = toCents(salary) ?? 0
  let remaining = income
  const entries = []
  const sections = groups.map(group => {
    let total = 0
    for (const row of group.rows) {
      const amount = row.cents ?? toCents(row.amount) ?? 0
      total += amount
      remaining -= amount
      entries.push({ id: row.id, amount, allocated: income - remaining, remaining })
    }
    return { id: group.id, title: group.title, total, remaining }
  })
  return { salary: income, allocated: income - remaining, remaining, entries, sections }
}
