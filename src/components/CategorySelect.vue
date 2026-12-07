<script setup>
import { ref } from 'vue'
import { categoryNameError } from '../categories.js'

const props = defineProps({ id: String, modelValue: [String, Number], categories: Array, compact: Boolean, hideLabel: Boolean })
const emit = defineEmits(['update:modelValue', 'create'])
const creating = ref(false)
const name = ref('')
const error = ref('')
function selectCategory(event) {
  if (event.target.value === '__new__') {
    creating.value = true
    error.value = ''
    event.target.value = props.modelValue || ''
  } else {
    emit('update:modelValue', event.target.value)
  }
}
function create() {
  error.value = categoryNameError(name.value, props.categories)
  if (error.value) return
  emit('create', name.value.trim())
  name.value = ''
  creating.value = false
}
</script>

<template>
  <div class="category-field" :class="{ 'compact-category': compact }">
    <div class="category-picker">
      <label :for="id" :class="{ 'unlabelled-field': hideLabel }"><span :class="{ 'sr-only': hideLabel }">Category</span>
        <select :id="id" :value="modelValue || ''" @change="selectCategory">
          <option value="">Uncategorized</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option>
          <option v-if="compact" value="__new__">+ New category…</option>
        </select>
      </label>
      <button v-if="!compact" type="button" class="add" :aria-expanded="creating" :aria-controls="`${id}-create`" @click="creating = !creating; error = ''">{{ creating ? 'Cancel' : '+ New category' }}</button>
    </div>
    <form v-if="creating" :id="`${id}-create`" class="inline-form" @submit.prevent="create">
      <label :for="`${id}-name`">New category name<input :id="`${id}-name`" v-model="name" placeholder="e.g. Entertainment" :aria-invalid="!!error" :aria-describedby="error ? `${id}-error` : undefined" /></label>
      <button type="submit" class="add">Create</button>
      <button v-if="compact" type="button" class="remove" @click="creating = false; error = ''">Cancel</button>
      <p v-if="error" :id="`${id}-error`" class="warning" role="alert">{{ error }}</p>
    </form>
  </div>
</template>
