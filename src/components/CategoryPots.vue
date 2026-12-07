<script setup>
import { computed, ref } from 'vue'
import { formatMoney } from '../budget.js'
import { categoryNameError } from '../categories.js'

const props = defineProps({ categories: Array, pots: Array })
const emit = defineEmits(['create', 'rename', 'remove', 'edit-budget'])
const name = ref('')
const error = ref('')
const editingId = ref(null)
const editName = ref('')
const editError = ref('')
const transfer = computed(() => props.pots.reduce((sum, pot) => sum + pot.transfer, 0))
const incomplete = computed(() => props.pots.some(pot => pot.incomplete))
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dueLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime()) ? dateFormat.format(new Date(`${value}T12:00:00`)) : 'Due date needed'
function create() {
  error.value = categoryNameError(name.value, props.categories)
  if (error.value) return
  emit('create', name.value.trim())
  name.value = ''
}
function rename() {
  editError.value = categoryNameError(editName.value, props.categories, editingId.value)
  if (editError.value) return
  emit('rename', { id: editingId.value, name: editName.value.trim() })
  editingId.value = null
}
</script>

<template>
  <div class="pots-page">
    <section class="card" aria-labelledby="pots-heading">
      <div class="pots-intro">
        <h2 id="pots-heading">Subscription pots</h2>
        <div class="transfer-total"><span class="muted">{{ incomplete ? 'This month (provisional)' : 'Total this month' }}</span><strong>{{ formatMoney(transfer) }}</strong></div>
      </div>
      <p class="help">Planned balance = annual savings + transfer, before bills.</p>
      <p v-if="incomplete" class="warning">Incomplete or invalid entries excluded.</p>
      <button type="button" class="add" @click="$emit('edit-budget')">Edit subscriptions</button>
    </section>

    <section class="card" aria-labelledby="manage-categories-heading">
      <h2 id="manage-categories-heading">Monthly categories</h2>
      <form class="inline-form" @submit.prevent="create">
        <label for="new-category">Category name<input id="new-category" v-model="name" placeholder="e.g. Entertainment" :aria-invalid="!!error" :aria-describedby="error ? 'new-category-error' : undefined" /></label>
        <button type="submit" class="add">+ Add category</button>
        <p v-if="error" id="new-category-error" class="warning" role="alert">{{ error }}</p>
      </form>
      <p v-if="!categories.length" class="empty">No categories.</p>
      <ul class="category-list">
        <li v-for="category in categories" :key="category.id">
          <form v-if="editingId === category.id" class="inline-form" @submit.prevent="rename">
            <label :for="`rename-${category.id}`">Category name<input :id="`rename-${category.id}`" v-model="editName" :aria-invalid="!!editError" :aria-describedby="editError ? 'rename-error' : undefined" /></label>
            <button type="submit" class="add">Save</button>
            <button type="button" class="remove" @click="editingId = null">Cancel</button>
            <p v-if="editError" id="rename-error" class="warning" role="alert">{{ editError }}</p>
          </form>
          <template v-else>
            <span>{{ category.name }}</span>
            <div class="category-actions">
              <button type="button" class="text-button" :aria-label="`Rename ${category.name}`" @click="editingId = category.id; editName = category.name; editError = ''">Rename</button>
              <button type="button" class="remove" :aria-label="`Remove category ${category.name}; expenses become uncategorized`" title="Expenses become uncategorized" @click="$emit('remove', category.id)">Remove</button>
            </div>
          </template>
        </li>
      </ul>
    </section>

    <section v-for="pot in pots" :key="pot.id" class="card" :aria-labelledby="`pot-heading-${pot.id || 'unassigned'}`">
      <div class="pots-intro">
        <div><h2 :id="`pot-heading-${pot.id || 'unassigned'}`">{{ pot.name }}</h2><p class="help">{{ pot.type === 'annual' ? 'Annual pot' : `${pot.expenses.length} monthly expense${pot.expenses.length === 1 ? '' : 's'}` }}</p></div>
        <div class="transfer-total"><span class="muted">{{ pot.incomplete ? 'Provisional transfer this month' : 'Transfer this month' }}</span><strong>{{ formatMoney(pot.transfer) }}</strong></div>
      </div>
      <p v-if="!pot.id" class="warning">Category needed.</p>
      <p v-if="pot.incomplete" class="warning">Incomplete entries excluded.</p>
      <p v-if="pot.detailsIncomplete" class="help">Recommendation unavailable. Your chosen monthly amount is included.</p>
      <p v-if="!pot.expenses.length" class="empty">No subscriptions.</p>
      <template v-else>
        <dl class="pot-metrics" :class="{ 'annual-metrics': pot.type === 'annual' }">
          <div v-if="pot.type !== 'annual'"><dt>Monthly bills</dt><dd>{{ formatMoney(pot.monthlyBills) }}</dd></div>
          <div v-if="pot.type === 'annual'"><dt>Annual allocation</dt><dd>{{ formatMoney(pot.annualContribution) }}</dd></div>
          <div v-if="pot.type === 'annual'"><dt>Already saved</dt><dd>{{ formatMoney(pot.saved) }}</dd></div>
          <div class="balance-metric"><dt>Balance after transfer</dt><dd>{{ formatMoney(pot.balanceAfterTransfer) }}</dd></div>
        </dl>
        <div class="table-scroll" role="region" :aria-label="`${pot.name} expense breakdown`" tabindex="0">
          <table class="expenses-table">
            <caption class="sr-only">Expenses covered</caption>
            <thead><tr><th scope="col">Expense</th><th scope="col">Cost</th><th scope="col">Already saved</th><th scope="col">Allocate this month</th></tr></thead>
            <tbody>
              <tr v-for="expense in pot.expenses" :key="`${expense.type}-${expense.id}`">
                <th scope="row"><span>{{ expense.name }}</span><span class="muted">{{ expense.type === 'monthly' ? 'Monthly bill' : `Annual · ${dueLabel(expense.due)}` }}</span><span v-if="expense.status === 'incomplete'" class="warning">Invalid monthly amount — edit in calculator</span><span v-else-if="expense.status === 'overdue'" class="warning">Overdue</span><span v-else-if="expense.recommendationStatus === 'before-payday' && expense.shortfall > 0" class="warning">Due before next payday</span><span v-if="expense.type === 'annual' && expense.recommended !== null" class="muted">Suggested {{ formatMoney(expense.recommended) }} {{ expense.months ? '/ payday' : 'now' }}</span></th>
                <td>{{ expense.cost === null ? '—' : formatMoney(expense.cost) }}<span class="muted">{{ expense.type === 'monthly' ? 'per month' : 'per year' }}</span></td>
                <td>{{ expense.type === 'monthly' ? '—' : expense.saved === null ? 'Invalid amount' : formatMoney(expense.saved) }}</td>
                <td>{{ expense.status === 'incomplete' ? 'Not calculated' : formatMoney(expense.contribution) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="pot.type === 'annual' && !pot.detailsIncomplete && !pot.incomplete" class="help">Annual total {{ formatMoney(pot.annualTarget) }} · Still to save {{ formatMoney(pot.annualShortfall) }}</p>
      </template>
    </section>
  </div>
</template>
