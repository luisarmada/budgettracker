<script setup>
import { computed, ref, watch } from 'vue'
import MoneyInput from './components/MoneyInput.vue'
import MonthlySection from './components/MonthlySection.vue'
import CategoryPots from './components/CategoryPots.vue'
import MonthlyOverview from './components/MonthlyOverview.vue'
import { annualRecommendation, calculateBudget, formatMoney, nextPayday, toCents } from './budget.js'
import { buildCategoryPots, categoryNameError } from './categories.js'
import { loadPlanner, nextIds, savePlanner } from './persistence.js'
import { activeAnnual, budgetSections, createPlanner, monthLabel, setMonthsAhead, updateCarriedSavings } from './planner.js'

const today = new Date()
const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
const loaded = loadPlanner(todayDate)
let nextId = 1
const entry = (name = '') => ({ id: nextId++, name, amount: '', categoryId: '' })
const planner = ref(loaded.state ?? createPlanner({
  page: 'calculator', budgetDate: todayDate, salary: '', payday: '', categories: [],
  necessary: ['Rent / mortgage', 'Groceries', 'Utilities'].map(entry), monthly: [entry()], annual: [],
  spending: ['Transport', 'General', 'Holidays'].map(entry), investments: [entry('Investments')],
}, todayDate))
const ids = planner.value.months.map(month => nextIds(month.budget))
nextId = Math.max(...ids.map(value => value.entryId))
let nextCategoryId = Math.max(...ids.map(value => value.categoryId))
const selectedMonth = computed(() => planner.value.months.find(month => month.key === planner.value.selectedMonth))
const field = key => computed({ get: () => selectedMonth.value.budget[key], set: value => { selectedMonth.value.budget[key] = value } })
const page = computed({ get: () => planner.value.page, set: value => { planner.value.page = value } })
const payday = computed({ get: () => planner.value.paydayDay, set: value => { planner.value.paydayDay = value } })
const categories = field('categories')
const budgetDate = field('budgetDate')
const salary = field('salary')
const upcomingPayday = computed(() => nextPayday(payday.value, budgetDate.value))
const necessary = field('necessary')
const monthly = field('monthly')
const annual = field('annual')
const visibleAnnual = computed(() => activeAnnual(selectedMonth.value))
const spending = field('spending')
const investments = field('investments')
const saveStatus = ref(loaded.status)
const saveMessages = {
  empty: 'Autosave on',
  loaded: 'Saved on this browser',
  saved: 'Saved on this browser',
  unavailable: 'Not saved — browser storage unavailable or full',
  invalid: 'Saved data unreadable — edits will start a new save',
}
// Update only inherited savings; later months keep their own edited payments.
watch(planner, state => {
  updateCarriedSavings(state)
  saveStatus.value = savePlanner(state)
}, { deep: true, flush: 'post' })

function openMonth(key) {
  if (!planner.value.months.some(month => month.key === key)) return
  planner.value.selectedMonth = key
  page.value = 'calculator'
}
function setAnnualSavings(row, value) {
  row.saved = value
  row.carrySavings = false
}

function addAnnual() {
  annual.value.push({ id: nextId++, name: '', monthlyAmount: '', amount: '', saved: '', due: '', categoryId: '' })
}
function remove(rows, id) {
  const index = rows.findIndex(row => row.id === id)
  if (index !== -1) rows.splice(index, 1)
}

function createCategory(name, row) {
  if (categoryNameError(name, categories.value)) return
  const category = { id: `category-${nextCategoryId++}`, name: name.trim() }
  categories.value.push(category)
  if (row) row.categoryId = category.id
}
function renameCategory({ id, name }) {
  if (categoryNameError(name, categories.value, id)) return
  const category = categories.value.find(item => item.id === id)
  if (category) category.name = name.trim()
}
function removeCategory(id) {
  remove(categories.value, id)
  for (const row of monthly.value) {
    if (row.categoryId === id) row.categoryId = ''
  }
}
const categoryPots = computed(() => buildCategoryPots(categories.value, monthly.value, visibleAnnual.value, budgetDate.value, payday.value))

const annualPots = computed(() => visibleAnnual.value.map(row => ({ ...row, plan: annualRecommendation(row, budgetDate.value, payday.value) })))
const sections = computed(() => budgetSections(selectedMonth.value))
const budget = computed(() => calculateBudget(salary.value, sections.value))
const overviewSections = computed(() => {
  const monthlyTotal = budget.value.sections.find(section => section.id === 'monthly')?.total ?? 0
  return budget.value.sections
    .filter(section => section.id !== 'monthly')
    .map(section => section.id === 'annual'
      ? { id: 'subscriptions', title: 'Subscriptions', total: section.total + monthlyTotal }
      : section)
})
const invalidAmounts = computed(() => [salary.value, ...necessary.value.map(r => r.amount), ...monthly.value.map(r => r.amount), ...visibleAnnual.value.map(r => r.monthlyAmount), ...spending.value.map(r => r.amount), ...investments.value.map(r => r.amount)].some(value => toCents(value) === null))
const remaining = id => budget.value.entries.find(row => row.id === id)?.remaining ?? 0
const sectionBalance = id => budget.value.sections.find(section => section.id === id)?.remaining ?? 0
const sectionTotal = id => budget.value.sections.find(section => section.id === id)?.total ?? 0
</script>

<template>
  <main class="dashboard">
    <header class="page-header">
      <div>
        <h1>{{ page === 'calculator' ? 'Budget calculator' : page === 'overview' ? 'Monthly overview' : 'Categories & pots' }}</h1>
      </div>
      <label v-if="page !== 'overview'" class="date-field" for="selected-month">Month<select id="selected-month" :value="planner.selectedMonth" @change="planner.selectedMonth = $event.target.value"><option v-for="month in planner.months" :key="month.key" :value="month.key">{{ monthLabel(month.key) }}</option></select></label>
    </header>
    <nav class="page-nav" aria-label="Budget pages">
      <button type="button" :aria-pressed="page === 'calculator'" @click="page = 'calculator'">Calculator</button>
      <button type="button" :aria-pressed="page === 'pots'" @click="page = 'pots'">Categories &amp; pots</button>
      <button type="button" :aria-pressed="page === 'overview'" @click="page = 'overview'">Monthly overview</button>
    </nav>
    <MonthlyOverview v-if="page === 'overview'" :months="planner.months" :months-ahead="planner.monthsAhead" :payday="payday" :selected-month="planner.selectedMonth" @horizon="setMonthsAhead(planner, $event)" @open="openMonth" />
    <CategoryPots v-else-if="page === 'pots'" :categories="categories" :pots="categoryPots" @create="createCategory" @rename="renameCategory" @remove="removeCategory" @edit-budget="page = 'calculator'" />
    <div v-else class="layout">
      <div class="steps">
        <section class="card salary-card" aria-labelledby="salary-heading">
          <div class="section-heading"><h2 id="salary-heading"><span class="step">1</span> Monthly salary</h2></div>
          <MoneyInput id="salary" v-model="salary" label="Take-home pay (£ / month)" />
          <label for="payday">Payday (day of month)<input id="payday" v-model="payday" type="number" min="1" max="31" step="1" placeholder="e.g. 25" aria-describedby="payday-schedule" /></label>
          <p id="payday-schedule" class="help payday-schedule">{{ upcomingPayday ? `Monthly · Next: ${upcomingPayday}` : 'Set payday for annual recommendations.' }}</p>
        </section>
        <MonthlySection section-id="necessary" title="Necessary expenses" :step="2" :rows="necessary" :balances="budget.entries" :remaining="sectionBalance('necessary')" :total="sectionTotal('necessary')" add-label="Add expense" @add="necessary.push(entry())" @remove="remove(necessary, $event)" />
        <section class="card" aria-labelledby="subscriptions-heading">
          <div class="section-heading"><h2 id="subscriptions-heading"><span class="step">3</span> Subscriptions</h2></div>
          <section aria-labelledby="annual-heading">
          <div class="section-heading"><h3 id="annual-heading">Annual</h3></div>
          <p v-if="!visibleAnnual.length" class="empty">{{ annual.length ? 'Annual bills fully funded.' : 'No subscriptions.' }}</p>
          <div v-if="visibleAnnual.length" class="entry-grid column-headings" aria-hidden="true"><span>Name</span><span>Monthly (£)</span><span class="remaining-heading">Remaining</span><span></span></div>
          <article v-for="(row, index) in visibleAnnual" :key="row.id" class="annual-pot">
            <div class="entry-grid">
              <label :for="`annual-name-${row.id}`" class="unlabelled-field"><span class="sr-only">Annual subscription {{ index + 1 }} name</span><input :id="`annual-name-${row.id}`" v-model="row.name" placeholder="e.g. Car insurance" /></label>
              <MoneyInput :id="`annual-monthly-${row.id}`" v-model="row.monthlyAmount" :label="`Monthly amount for ${row.name || 'annual subscription ' + (index + 1)} (£)`" hide-label />
              <p class="entry-balance" :class="{ negative: remaining(row.id) < 0 }"><span class="balance-label">Remaining </span><strong>{{ formatMoney(remaining(row.id)) }}</strong></p>
              <button type="button" class="remove icon-button" :aria-label="`Remove ${row.name || 'annual subscription ' + (index + 1)}`" title="Remove subscription" @click="remove(annual, row.id)">×</button>
            </div>
            <details class="calculation-note recommendation">
              <summary>Recommendation<span v-if="annualPots[index].plan.status !== 'incomplete'"> · {{ formatMoney(annualPots[index].plan.monthly) }} {{ annualPots[index].plan.months ? '/ payday' : 'now' }}</span></summary>
              <div class="pot-fields">
                <MoneyInput :id="`annual-cost-${row.id}`" v-model="row.amount" label="Annual cost (£)" />
                <MoneyInput :id="`annual-saved-${row.id}`" :model-value="row.saved" label="Saved for this bill (£)" @update:model-value="setAnnualSavings(row, $event)" />
                <label :for="`annual-due-${row.id}`">Due date<input :id="`annual-due-${row.id}`" v-model="row.due" type="date" /></label>
              </div>
              <p v-if="annualPots[index].plan.status === 'incomplete'" class="help">Set payday, annual cost, and valid dates for a recommendation. Your monthly amount still applies.</p>
              <template v-else>
                <div class="section-footer"><span>Suggested <strong>{{ formatMoney(annualPots[index].plan.monthly) }}</strong> {{ annualPots[index].plan.months ? '/ payday' : 'now' }}</span><button type="button" class="add" @click="row.monthlyAmount = (annualPots[index].plan.monthly / 100).toFixed(2)">Use recommendation</button></div>
                <p class="help">{{ annualPots[index].plan.shortfall === 0 ? 'Fully funded.' : `${formatMoney(annualPots[index].plan.shortfall)} to save · ${annualPots[index].plan.months} payday(s) on or before the due date.` }}</p>
                <p v-if="annualPots[index].plan.status === 'overdue'" class="warning">Overdue — recommendation covers the shortfall now.</p>
                <p v-else-if="annualPots[index].plan.status === 'before-payday' && annualPots[index].plan.shortfall > 0" class="warning">Due before your next payday — shortfall needed now.</p>
              </template>
            </details>
          </article>
          <div class="section-footer"><button type="button" class="add" @click="addAnnual">+ Add subscription</button><div class="section-balances"><p class="section-balance">Section total <strong>{{ formatMoney(sectionTotal('annual')) }}</strong></p><p class="section-balance">After annual <strong :class="{ negative: sectionBalance('annual') < 0 }">{{ formatMoney(sectionBalance('annual')) }}</strong></p></div></div>
          </section>
          <hr class="subscription-divider" />
          <MonthlySection section-id="monthly" title="Monthly" embedded :rows="monthly" :categories="categories" :balances="budget.entries" :remaining="sectionBalance('monthly')" :total="sectionTotal('monthly')" remaining-label="After monthly" add-label="Add subscription" @add="monthly.push(entry())" @remove="remove(monthly, $event)" @create-category="createCategory($event.name, monthly.find(row => row.id === $event.rowId))" />
        </section>
        <MonthlySection section-id="spending" title="Spending pots" :step="4" :rows="spending" :balances="budget.entries" :remaining="sectionBalance('spending')" :total="sectionTotal('spending')" add-label="Add pot" @add="spending.push(entry())" @remove="remove(spending, $event)" />
        <MonthlySection section-id="investments" title="Investments" :step="5" :rows="investments" :balances="budget.entries" :remaining="sectionBalance('investments')" :total="sectionTotal('investments')" add-label="Add investment" @add="investments.push(entry())" @remove="remove(investments, $event)" />
      </div>
      <aside class="summary card" aria-labelledby="summary-heading">
        <h2 id="summary-heading">Your monthly plan</h2>
        <p class="muted">{{ invalidAmounts ? 'Provisional remaining' : 'Remaining' }}</p>
        <p class="amount" :class="{ negative: budget.remaining < 0 }" aria-live="polite">{{ formatMoney(budget.remaining) }}</p>
        <p v-if="budget.remaining < 0" class="warning">{{ formatMoney(-budget.remaining) }} over budget.</p>
        <p v-if="invalidAmounts" class="warning">Invalid amounts excluded.</p>
        <dl class="totals">
          <div><dt>Take-home salary</dt><dd>{{ formatMoney(budget.salary) }}</dd></div>
          <div v-for="section in overviewSections" :key="section.id"><dt>{{ section.title }}</dt><dd>−{{ formatMoney(section.total) }}</dd></div>
        </dl>
      </aside>
    </div>
    <footer>GBP · <span role="status" :class="{ warning: ['unavailable', 'invalid'].includes(saveStatus) }">{{ saveMessages[saveStatus] }}</span></footer>
  </main>
</template>
