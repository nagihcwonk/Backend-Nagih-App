<script setup lang="ts">
import { ref } from 'vue'
import { useEatOut } from '@/composables/useEatOut'

const props = defineProps<{ id: number; title: string }>()
const emit = defineEmits<{ success: [] }>()

const { deleteEatOut } = useEatOut()
const toast = useToast()
const open = ref(false)

const onDelete = async () => {
  try {
    await deleteEatOut(props.id)
    toast.add({ title: 'Berhasil', description: `${props.title} berhasil dihapus`, color: 'success' })
    open.value = false
    emit('success')
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan', color: 'error' })
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`Hapus ${title}?`"
    description="Tindakan ini tidak bisa dibatalkan."
  >
    <slot />

    <template #body>
      <div class="flex justify-end gap-2">
        <UButton label="Batal" color="neutral" variant="subtle" @click="open = false" />
        <UButton label="Hapus" color="error" variant="solid" loading-auto @click="onDelete" />
      </div>
    </template>
  </UModal>
</template>