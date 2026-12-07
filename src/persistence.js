import { prepareAnnualEntry } from './budget.js'
import { createPlanner, MAX_MONTHS_AHEAD, nextMonth, validMonth } from './planner.js'

export const STORAGE_KEY = 'budgettracker:budget:v1'
const groups = ['necessary', 'monthly', 'annual', 'spending', 'investments']
const browserStorage = () => window.localStorage
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isAmount = value => typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
const isId = value => Number.isSafeInteger(value) && value > 0 && value < Number.MAX_SAFE_INTEGER
const categoryNumber = id => typeof id === 'string' && /^category-[1-9]\d*$/.test(id) ? Number(id.slice(9)) : NaN

// Preserve unfinished inputs too. Validation here protects the app's data shape,
// while the calculator continues to validate dates and monetary amounts.
export function validateBudget(state) {
  if (!isObject(state) || !isAmount(state.salary) || typeof state.budgetDate !== 'string' || !['calculator', 'pots'].includes(state.page)) return false
  if (state.payday !== undefined && typeof state.payday !== 'string') return false
  if (!Array.isArray(state.categories)) return false
  const categoryIds = new Set()
  for (const category of state.categories) {
    if (!isObject(category) || !isId(categoryNumber(category.id)) || typeof category.name !== 'string' || !category.name.trim() || categoryIds.has(category.id)) return false
    categoryIds.add(category.id)
  }
  const entryIds = new Set()
  for (const group of groups) {
    if (!Array.isArray(state[group])) return false
    for (const row of state[group]) {
      if (!isObject(row) || !isId(row.id) || entryIds.has(row.id) || typeof row.name !== 'string' || !isAmount(row.amount) || typeof row.categoryId !== 'string') return false
      if (row.categoryId && !categoryIds.has(row.categoryId)) return false
      if (group === 'annual' && (!isAmount(row.saved) || typeof row.due !== 'string')) return false
      if (group === 'annual' && row.monthlyAmount !== undefined && !isAmount(row.monthlyAmount)) return false
      if (group === 'annual' && row.carrySavings !== undefined && typeof row.carrySavings !== 'boolean') return false
      entryIds.add(row.id)
    }
  }
  return true
}

export function nextIds(state) {
  return {
    entryId: state ? groups.flatMap(group => state[group]).reduce((max, row) => Math.max(max, row.id + 1), 1) : 1,
    categoryId: state ? state.categories.reduce((max, category) => Math.max(max, categoryNumber(category.id) + 1), 1) : 1,
  }
}

export function loadBudget(getStorage = browserStorage) {
  let raw
  try {
    raw = getStorage().getItem(STORAGE_KEY)
  } catch {
    return { status: 'unavailable', state: null }
  }
  if (raw === null) return { status: 'empty', state: null }
  try {
    const saved = JSON.parse(raw)
    if (saved?.version !== 1 || !validateBudget(saved.state)) return { status: 'invalid', state: null }
    return { status: 'loaded', state: { ...saved.state, payday: saved.state.payday ?? '', annual: saved.state.annual.map(row => prepareAnnualEntry(row, saved.state.budgetDate)) } }
  } catch {
    return { status: 'invalid', state: null }
  }
}

export function saveBudget(state, getStorage = browserStorage) {
  if (!validateBudget(state)) return 'invalid'
  try {
    const serialized = JSON.stringify({ version: 1, state })
    const storage = getStorage()
    storage.setItem(STORAGE_KEY, serialized)
    return storage.getItem(STORAGE_KEY) === serialized ? 'saved' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export function validatePlanner(state) {
  if (!isObject(state) || !['calculator', 'pots', 'overview'].includes(state.page) || !isAmount(state.paydayDay)) return false
  if (!Number.isInteger(state.monthsAhead) || state.monthsAhead < 0 || state.monthsAhead > MAX_MONTHS_AHEAD) return false
  if (!Array.isArray(state.months) || state.months.length < state.monthsAhead + 1 || state.months.length > MAX_MONTHS_AHEAD + 1) return false
  for (const [index, month] of state.months.entries()) {
    if (!isObject(month) || !validMonth(month.key) || !validateBudget(month.budget) || month.budget.budgetDate !== `${month.key}-01`) return false
    if (month.projected !== (index > 0)) return false
    if (index > 0 && month.key !== nextMonth(state.months[index - 1].key)) return false
  }
  return state.months.some(month => month.key === state.selectedMonth)
}

export function loadPlanner(fallbackDate, getStorage = browserStorage) {
  let raw
  try { raw = getStorage().getItem(STORAGE_KEY) } catch { return { status: 'unavailable', state: null } }
  if (raw === null) return { status: 'empty', state: null }
  try {
    const saved = JSON.parse(raw)
    if (saved?.version === 1) {
      const legacy = loadBudget(getStorage)
      if (legacy.status !== 'loaded') return legacy
      return { status: 'loaded', state: createPlanner(legacy.state, fallbackDate) }
    }
    if (saved?.version === 2 && validatePlanner(saved.state)) return { status: 'loaded', state: saved.state }
    return { status: 'invalid', state: null }
  } catch { return { status: 'invalid', state: null } }
}

export function savePlanner(state, getStorage = browserStorage) {
  if (!validatePlanner(state)) return 'invalid'
  try {
    const serialized = JSON.stringify({ version: 2, state })
    const storage = getStorage()
    storage.setItem(STORAGE_KEY, serialized)
    return storage.getItem(STORAGE_KEY) === serialized ? 'saved' : 'unavailable'
  } catch { return 'unavailable' }
}
