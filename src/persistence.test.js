import test from 'node:test'
import assert from 'node:assert/strict'
import { loadBudget, nextIds, saveBudget, STORAGE_KEY, validateBudget } from './persistence.js'

function storage() {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

function budget() {
  return {
    page: 'pots', budgetDate: '2026-12-07', salary: '3200.50', payday: '2026-12-25',
    categories: [{ id: 'category-4', name: 'Entertainment & hobbies 🎵' }],
    necessary: [{ id: 1, name: 'Rent', amount: '1100', categoryId: '' }],
    monthly: [{ id: 9, name: 'Music', amount: '10.99', categoryId: 'category-4' }],
    annual: [{ id: 12, name: 'Membership', monthlyAmount: '30', amount: '120', saved: '30', due: '2027-03-01', categoryId: '' }],
    spending: [{ id: 15, name: 'Holidays', amount: '100', categoryId: '' }],
    investments: [{ id: 20, name: 'Investments', amount: '200', categoryId: '' }],
  }
}

test('a complete budget restores exactly, including categories, dates, balances, and page', () => {
  const saved = storage()
  const state = budget()
  assert.equal(saveBudget(state, () => saved), 'saved')
  assert.deepEqual(loadBudget(() => saved), { status: 'loaded', state })
  assert.deepEqual(nextIds(loadBudget(() => saved).state), { entryId: 21, categoryId: 5 })
})

test('edits and deletions replace the saved state, including empty lists and unfinished values', () => {
  const saved = storage()
  const state = budget()
  saveBudget(state, () => saved)
  state.salary = ''
  state.budgetDate = ''
  state.monthly = []
  state.annual[0].due = ''
  state.annual[0].amount = '-1'
  state.annual[0].saved = ''
  state.annual[0].categoryId = ''
  state.categories = []
  assert.equal(saveBudget(state, () => saved), 'saved')
  assert.deepEqual(loadBudget(() => saved).state, state)
})

test('new users get empty storage status and fresh identifiers', () => {
  assert.deepEqual(loadBudget(() => storage()), { status: 'empty', state: null })
  assert.deepEqual(nextIds(null), { entryId: 1, categoryId: 1 })
})

test('corrupted or unsupported saved data does not crash or get overwritten on load', () => {
  const saved = storage()
  for (const raw of ['not json', 'null', JSON.stringify({ version: 2, state: budget() }), JSON.stringify({ version: 1, state: {} })]) {
    saved.setItem(STORAGE_KEY, raw)
    assert.deepEqual(loadBudget(() => saved), { status: 'invalid', state: null })
    assert.equal(saved.getItem(STORAGE_KEY), raw)
  }
})

test('invalid shapes, duplicate IDs, and missing category references are rejected', () => {
  for (const change of [
    state => { state.monthly = null },
    state => { state.monthly[0].name = {} },
    state => { state.monthly[0].id = 1 },
    state => { state.monthly[0].categoryId = 'missing' },
    state => { state.categories.push({ ...state.categories[0] }) },
    state => { state.annual[0].saved = null },
    state => { state.annual[0].monthlyAmount = {} },
    state => { state.salary = Infinity },
    state => { state.page = 'missing' },
    state => { state.payday = 25 },
  ]) {
    const state = budget()
    change(state)
    assert.equal(validateBudget(state), false)
  }
})

test('blocked storage access reports failure for both loading and saving', () => {
  const blocked = () => { throw new Error('Access blocked') }
  assert.deepEqual(loadBudget(blocked), { status: 'unavailable', state: null })
  assert.equal(saveBudget(budget(), blocked), 'unavailable')
})

test('quota failures retain the previous save and silent write failures are detected', () => {
  const saved = storage()
  saveBudget(budget(), () => saved)
  const previous = saved.getItem(STORAGE_KEY)
  const full = { getItem: saved.getItem, setItem: () => { throw new Error('Quota exceeded') } }
  assert.equal(saveBudget({ ...budget(), salary: '5000' }, () => full), 'unavailable')
  assert.equal(saved.getItem(STORAGE_KEY), previous)
  assert.equal(saveBudget(budget(), () => ({ getItem: () => null, setItem: () => {} })), 'unavailable')
})

test('budgets larger than a cookie can be saved', () => {
  const state = budget()
  state.monthly = Array.from({ length: 100 }, (_, index) => ({ id: index + 100, name: `Subscription ${index}`, amount: '5.50', categoryId: 'category-4' }))
  assert.ok(JSON.stringify(state).length > 4096)
  const saved = storage()
  assert.equal(saveBudget(state, () => saved), 'saved')
  assert.deepEqual(loadBudget(() => saved).state, state)
})

test('legacy annual entries restore their previous calculated allocation as an editable amount', () => {
  const saved = storage()
  const state = budget()
  delete state.annual[0].monthlyAmount
  state.annual[0].categoryId = 'category-4'
  saved.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }))
  const loaded = loadBudget(() => saved)
  assert.equal(loaded.status, 'loaded')
  assert.deepEqual(loaded.state.annual[0], { ...state.annual[0], monthlyAmount: '30.00', categoryId: '' })
})

test('manual amounts including zero and blank survive reload without recomputation', () => {
  const saved = storage()
  for (const chosen of ['12.34', '0', '', '-1']) {
    const state = budget()
    state.annual[0].monthlyAmount = chosen
    state.annual[0].amount = '999'
    assert.equal(saveBudget(state, () => saved), 'saved')
    assert.equal(loadBudget(() => saved).state.annual[0].monthlyAmount, chosen)
  }
})

test('payday edits and clearing are saved; older budgets restore with no assumed payday', () => {
  const saved = storage()
  const state = budget()
  for (const payday of ['2026-12-31', '']) {
    state.payday = payday
    assert.equal(saveBudget(state, () => saved), 'saved')
    assert.equal(loadBudget(() => saved).state.payday, payday)
    assert.equal(loadBudget(() => saved).state.annual[0].monthlyAmount, '30')
  }
  delete state.payday
  saved.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }))
  const restored = loadBudget(() => saved)
  assert.equal(restored.status, 'loaded')
  assert.deepEqual(restored.state, { ...state, payday: '' })
})
