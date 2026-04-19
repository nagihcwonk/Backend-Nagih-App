<script setup lang="ts">
const props = defineProps<{
  title?: string
  description?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <UModal v-model:open="open" :dismissible="!loading">
    <template #content>
      <div class="p-6 space-y-4">
        <!-- Icon -->
        <div class="flex items-center justify-center size-12 rounded-full bg-error/10 mx-auto">
          <span class="i-lucide-trash-2 size-6 text-error" />
        </div>

        <!-- Text -->
        <div class="text-center space-y-1">
          <h3 class="text-base font-semibold text-highlighted">
            {{ title ?? 'Hapus Data?' }}
          </h3>
          <p class="text-sm text-muted">
            {{ description ?? 'Tindakan ini tidak bisa dibatalkan. Data akan dihapus secara permanen.' }}
          </p>
        </div>

        <!-- Actions -->
        <div class="flex gap-2 pt-2">
          <UButton
            label="Batal"
            color="neutral"
            variant="outline"
            class="flex-1 justify-center"
            :disabled="loading"
            @click="emit('cancel'); open = false"
          />
          <UButton
            label="Hapus"
            color="error"
            class="flex-1 justify-center"
            :loading="loading"
            @click="emit('confirm')"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>