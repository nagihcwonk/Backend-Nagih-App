<!-- components/base/InputRupiah.vue -->
<script setup lang="ts">
import { ref, watch } from 'vue'

const model = defineModel<number>({ default: 0 })

const { formatRupiah, parseRupiah } = useRupiah()

const displayValue = ref(formatRupiah(model.value))

watch(() => model.value, (val) => {
  // Update display hanya kalau bukan dari user input
  const parsed = parseRupiah(displayValue.value)
  if (parsed !== val) {
    displayValue.value = formatRupiah(val)
  }
})

const onInput = (e: Event) => {
  const raw = (e.target as HTMLInputElement).value
  const numeric = parseRupiah(raw)
  model.value = numeric
  displayValue.value = formatRupiah(numeric)
}
</script>

<template>
  <UInput
    :model-value="displayValue"
    icon="i-lucide-banknote"
    class="w-full"
    @input="onInput"
  />
</template>