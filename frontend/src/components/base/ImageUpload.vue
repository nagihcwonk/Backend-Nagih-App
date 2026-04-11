<script setup lang="ts">
import { ref } from 'vue'

const model = defineModel<File | null>({ default: null })

const props = defineProps<{
  existingUrl?: string | null
}>()

const preview    = ref<string | null>(props.existingUrl ?? null)
const isDragging = ref(false)
const fileInput  = ref<HTMLInputElement | null>(null)

const MAX_SIZE_MB = 2
const ACCEPTED    = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

const toast = useToast()

const handleFile = (file: File) => {
  if (!ACCEPTED.includes(file.type)) {
    toast.add({ title: 'Format tidak didukung', description: 'Gunakan JPEG, PNG, WEBP, atau GIF', color: 'error' })
    return
  }
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    toast.add({ title: 'File terlalu besar', description: `Maksimal ${MAX_SIZE_MB}MB`, color: 'error' })
    return
  }
  model.value   = file
  preview.value = URL.createObjectURL(file)
}

const onFileChange = (e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) handleFile(file)
}

const onDrop = (e: DragEvent) => {
  isDragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) handleFile(file)
}

const removeImage = () => {
  model.value   = null
  preview.value = null
  if (fileInput.value) fileInput.value.value = ''
}
</script>

<template>
  <div>
    <div v-if="preview" class="relative rounded-lg overflow-hidden border border-default">
      <img :src="preview" class="w-full max-h-56 object-cover" alt="Preview" />
      <button
        type="button"
        class="absolute top-2 right-2 bg-error text-white rounded-full p-1 hover:bg-error/80 transition"
        @click="removeImage"
      >
        <span class="i-lucide-x size-4" />
      </button>
    </div>

    <div
      v-else
      class="border-2 border-dashed rounded-lg p-10 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
      :class="isDragging ? 'border-primary bg-primary/5' : 'border-default hover:border-primary/50 hover:bg-elevated'"
      @click="fileInput?.click()"
      @dragover.prevent="isDragging = true"
      @dragleave="isDragging = false"
      @drop.prevent="onDrop"
    >
      <span class="i-lucide-image-plus size-10 text-muted" />
      <p class="text-sm font-medium text-highlighted">Klik untuk upload gambar</p>
      <p class="text-xs text-muted">JPEG, PNG, WEBP, GIF — Maks {{ MAX_SIZE_MB }}MB</p>
    </div>

    <input
      ref="fileInput"
      type="file"
      :accept="ACCEPTED.join(',')"
      class="hidden"
      @change="onFileChange"
    />
  </div>
</template>