<script setup>
import MoneyInput from './MoneyInput.vue'
import CategorySelect from './CategorySelect.vue'
import { formatMoney } from '../budget.js'
const props = defineProps({ sectionId: String, title: String, step: Number, rows: Array, balances: Array, remaining: Number, total: Number, addLabel: String, categories: Array, embedded: Boolean, remainingLabel: { type: String, default: 'Remaining' } })
defineEmits(['add', 'remove', 'create-category'])
const balanceFor = id => props.balances.find(row => row.id === id)?.remaining ?? 0
</script>

<template>
  <section :class="{ card: !embedded }" :aria-labelledby="`${sectionId}-heading`">
    <div class="section-heading"><component :is="embedded ? 'h3' : 'h2'" :id="`${sectionId}-heading`"><span v-if="step" class="step">{{ step }}</span> {{ title }}</component></div>
    <p v-if="!rows.length" class="empty">No entries yet.</p>
    <div v-if="rows.length" class="entry-grid column-headings" :class="{ 'has-category': categories }" aria-hidden="true">
      <span>Name</span><span>Monthly (£)</span><span v-if="categories" class="category-heading">Category</span><span class="remaining-heading">Remaining</span><span></span>
    </div>
    <div v-for="(row, index) in rows" :key="row.id" class="monthly-entry">
      <div class="entry-grid" :class="{ 'has-category': categories }">
        <label :for="`name-${row.id}`" class="unlabelled-field"><span class="sr-only">{{ title }} entry {{ index + 1 }} name</span><input :id="`name-${row.id}`" v-model="row.name" :placeholder="`Entry ${index + 1}`" /></label>
        <MoneyInput :id="`amount-${row.id}`" v-model="row.amount" :label="`Monthly amount for ${row.name || 'entry ' + (index + 1)} (£)`" hide-label />
        <CategorySelect v-if="categories" :id="`category-${row.id}`" v-model="row.categoryId" :categories="categories" compact hide-label @create="$emit('create-category', { name: $event, rowId: row.id })" />
        <p class="entry-balance" :class="{ negative: balanceFor(row.id) < 0 }"><span class="balance-label">Remaining </span><strong>{{ formatMoney(balanceFor(row.id)) }}</strong></p>
        <button type="button" class="remove icon-button" :aria-label="`Remove ${row.name || title + ' entry ' + (index + 1)}`" title="Remove entry" @click="$emit('remove', row.id)">×</button>
      </div>
    </div>
    <div class="section-footer">
      <button type="button" class="add" @click="$emit('add')">+ {{ addLabel }}</button>
      <div class="section-balances"><p class="section-balance">Section total <strong>{{ formatMoney(total) }}</strong></p><p class="section-balance">{{ remainingLabel }} <strong :class="{ negative: remaining < 0 }">{{ formatMoney(remaining) }}</strong></p></div>
    </div>
  </section>
</template>
