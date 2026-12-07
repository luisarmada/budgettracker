<script setup>
import { computed } from 'vue'
import { toCents } from '../budget.js'
const props = defineProps({ id: String, label: String, modelValue: [String, Number], hideLabel: Boolean })
defineEmits(['update:modelValue'])
const invalid = computed(() => toCents(props.modelValue) === null)
</script>

<template>
  <label :for="id" :class="{ 'unlabelled-field': hideLabel }"><span :class="{ 'sr-only': hideLabel }">{{ label }}</span>
    <input :id="id" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" :value="modelValue" :aria-invalid="invalid" :aria-describedby="invalid ? `${id}-error` : undefined" @input="$emit('update:modelValue', $event.target.value)" />
    <span v-if="invalid" :id="`${id}-error`" class="warning">Enter a non-negative amount with up to two decimal places.</span>
  </label>
</template>
