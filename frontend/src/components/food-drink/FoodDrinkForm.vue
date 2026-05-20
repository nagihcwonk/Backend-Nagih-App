<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useFoodDrink } from '@/composables/useFoodDrink'

const props = defineProps<{
  uuid?: string
  mode?: 'create' | 'edit'
}>()

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

const router = useRouter()
const { createFoodDrink, updateFoodDrink, fetchFoodDrinkByUuid } = useFoodDrink()
const toast = useToast()

const schema = z.object({
  title: z.string().min(3, 'Minimal 3 karakter'),
})

type Schema = z.output<typeof schema>

const state         = reactive<Schema>({ title: '' })
const imageFile     = ref<File | null>(null)
const existingImage = ref<string | null>(null)
const isSubmitting  = ref(false)
const isLoadingData = ref(false)

onMounted(async () => {
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const foodDrink     = await fetchFoodDrinkByUuid(props.uuid)
      state.title         = foodDrink.title
      existingImage.value = foodDrink.image_url
        ? `${baseUrl}${foodDrink.image_url}`
        : null
    } finally {
      isLoadingData.value = false
    }
  }
})

const onImageChange = (file: File | null) => {
  imageFile.value = file
  if (file && !isEdit.value) {
    const name = file.name.replace(/[-_]/g, ' ')
    state.title = name
  }
}

const onReset = () => {
  state.title         = ''
  imageFile.value     = null
  existingImage.value = null
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  isSubmitting.value = true
  try {
    if (isEdit.value && props.uuid) {
      await updateFoodDrink(props.uuid, { ...event.data, image: imageFile.value })
      toast.add({ title: 'Berhasil', description: 'Food & drink berhasil diupdate', color: 'success' })
    } else {
      await createFoodDrink({ ...event.data, image: imageFile.value })
      toast.add({ title: 'Berhasil', description: 'Food & drink berhasil ditambahkan', color: 'success' })
    }
    router.push('/food-and-drink')
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan, coba lagi', color: 'error' })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div v-if="isLoadingData" class="flex items-center justify-center py-20">
    <UIcon name="i-lucide-loader-circle" class="animate-spin size-8 text-muted" />
  </div>

  <UForm v-else :schema="schema" :state="state" @submit="onSubmit">

    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-3">
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/food-and-drink" />
        <h1 class="text-xl font-semibold text-highlighted">
          {{ isEdit ? 'Edit Food & Drink' : 'Tambah Food & Drink' }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Reset" color="neutral" variant="outline" type="button" @click="onReset" />
        <UButton
          :label="isEdit ? 'Update' : 'Simpan'"
          color="primary"
          type="submit"
          :loading="isSubmitting"
        />
      </div>
    </div>

    <!-- 2 Kolom -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">

      <!-- Kiri: Image Upload -->
      <div class="rounded-xl border border-default bg-background p-6 space-y-3">
        <div>
          <p class="text-sm font-medium text-highlighted">Foto</p>
          <p class="text-xs text-muted mt-0.5">JPEG, PNG, WEBP — Maks 2MB</p>
        </div>
        <ImageUpload
          :model-value="imageFile"
          :existing-url="existingImage"
          @update:model-value="onImageChange"
        />
      </div>

      <!-- Kanan: Form Input -->
      <div class="rounded-xl border border-default bg-background p-6 space-y-5">
        <div>
          <p class="text-sm font-medium text-highlighted">Informasi</p>
          <p class="text-xs text-muted mt-0.5">Isi detail food & drink</p>
        </div>

        <USeparator />

        <UFormField label="Judul *" name="title" hint="Bisa diisi otomatis dari nama file">
          <UInput
            v-model="state.title"
            placeholder="Contoh: Nasi Goreng Spesial"
            icon="i-lucide-utensils"
            class="w-full"
            size="lg"
          />
        </UFormField>
      </div>

    </div>
  </UForm>
</template>