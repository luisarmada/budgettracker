<script setup>
import { computed } from 'vue'
import { formatMoney, payDateForMonth } from '../budget.js'
import { MAX_MONTHS_AHEAD, monthLabel, monthSummary } from '../planner.js'

const props = defineProps({ months: Array, monthsAhead: Number, payday: [Number, String], selectedMonth: String })
const emit = defineEmits(['horizon', 'open'])
const visible = computed(() => props.months.slice(0, props.monthsAhead + 1).map(month => ({ ...month, summary: monthSummary(month) })))
function changeHorizon(event) {
  const count = Number(event.target.value)
  if (event.target.value !== '' && Number.isInteger(count) && count >= 0 && count <= MAX_MONTHS_AHEAD) emit('horizon', count)
  else event.target.value = props.monthsAhead
}
</script>

<template>
  <section class="card" aria-labelledby="monthly-overview-heading">
    <div class="overview-heading">
      <h2 id="monthly-overview-heading">Monthly overview</h2>
      <label for="months-ahead">Months ahead<input id="months-ahead" type="number" min="0" :max="MAX_MONTHS_AHEAD" step="1" :value="monthsAhead" @change="changeHorizon" /></label>
    </div>
    <p class="help">New months copy previous payments. Each month is editable; annual savings carry forward.</p>
    <div class="month-cards">
      <button v-for="month in visible" :key="month.key" type="button" class="month-card" :class="{ selected: month.key === selectedMonth }" :aria-label="`Open ${monthLabel(month.key)} budget`" @click="$emit('open', month.key)">
        <strong class="month-title">{{ monthLabel(month.key) }}</strong>
        <span class="muted">Payday: {{ payDateForMonth(month.key, payday) || 'Not set' }}</span>
        <span class="month-figures"><span>Take-home</span><strong>{{ formatMoney(month.summary.salary) }}</strong></span>
        <span class="month-figures"><span>Payments</span><strong>{{ formatMoney(month.summary.allocated) }}</strong></span>
        <span class="month-figures" :class="{ negative: month.summary.remaining < 0 }"><span>Remaining</span><strong>{{ formatMoney(month.summary.remaining) }}</strong></span>
        <span class="muted">Annual savings at start: {{ formatMoney(month.summary.saved) }}</span>
        <span v-if="month.summary.funded" class="muted">{{ month.summary.funded }} annual bill(s) fully funded</span>
        <span v-if="month.summary.invalid" class="warning">Provisional — invalid amounts excluded</span>
      </button>
    </div>
  </section>
</template>
