import { annualRecommendation, toCents } from './budget.js'

export function categoryNameError(name, categories, exceptId) {
  const trimmed = name.trim()
  if (!trimmed) return 'Enter a category name.'
  if (categories.some(category => category.id !== exceptId && category.name.toLowerCase() === trimmed.toLowerCase())) {
    return 'A category with this name already exists.'
  }
  return ''
}

// Category totals describe the existing budget allocations; they do not add expenses.
export function buildCategoryPots(categories, monthly, annual, planningDate, payday) {
  const pots = categories.map(category => ({ ...category, type: 'monthly', expenses: [] }))
  const annualPots = []
  const uncategorized = { id: '', name: 'Uncategorized', type: 'monthly', expenses: [] }
  const byId = new Map(pots.map(pot => [pot.id, pot]))
  const add = (row, expense) => (byId.get(row.categoryId) ?? uncategorized).expenses.push(expense)

  for (const row of monthly) {
    // Ignore the untouched placeholder row, but retain named, assigned, or invalid entries.
    if (!row.name.trim() && (row.amount === '' || row.amount == null) && !row.categoryId) continue
    const cost = toCents(row.amount)
    add(row, {
      id: row.id, name: row.name.trim() || 'Unnamed monthly subscription', type: 'monthly',
      cost, saved: 0, contribution: cost ?? 0, shortfall: 0,
      status: cost === null ? 'incomplete' : 'ready',
    })
  }
  for (const row of annual) {
    const plan = annualRecommendation(row, planningDate, payday)
    const chosen = toCents(row.monthlyAmount)
    const expense = {
      id: row.id, name: row.name.trim() || 'Unnamed annual subscription', type: 'annual',
      cost: row.amount === '' ? null : toCents(row.amount), saved: toCents(row.saved), due: row.due,
      contribution: chosen ?? 0, shortfall: plan.shortfall, months: plan.months,
      status: chosen === null ? 'incomplete' : plan.status === 'overdue' ? 'overdue' : 'ready',
      recommendationStatus: plan.status, recommended: plan.status === 'incomplete' ? null : plan.monthly,
    }
    annualPots.push({ id: `annual-${row.id}`, name: expense.name, type: 'annual', expenses: [expense] })
  }
  if (uncategorized.expenses.length) pots.push(uncategorized)

  return [...annualPots, ...pots].map(pot => {
    const complete = pot.expenses.filter(expense => expense.status !== 'incomplete')
    const monthlyBills = complete.filter(expense => expense.type === 'monthly').reduce((sum, expense) => sum + expense.contribution, 0)
    const annualExpenses = complete.filter(expense => expense.type === 'annual')
    const annualContribution = annualExpenses.reduce((sum, expense) => sum + expense.contribution, 0)
    const saved = annualExpenses.reduce((sum, expense) => sum + (expense.saved ?? 0), 0)
    const annualTarget = annualExpenses.reduce((sum, expense) => sum + (expense.cost ?? 0), 0)
    const annualShortfall = annualExpenses.reduce((sum, expense) => sum + expense.shortfall, 0)
    const transfer = monthlyBills + annualContribution
    return { ...pot, monthlyBills, annualContribution, saved, annualTarget, annualShortfall, transfer,
      balanceAfterTransfer: saved + transfer,
      incomplete: pot.expenses.some(expense => expense.status === 'incomplete'),
      detailsIncomplete: annualExpenses.some(expense => expense.recommendationStatus === 'incomplete'),
    }
  })
}
