<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useRestaurant } from '@/composables/useRestaurant'

const props = defineProps<{
  uuid?: string
  mode?: 'create' | 'edit'
}>()

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

const router = useRouter()
const { createRestaurant, updateRestaurant, fetchRestaurantByUuid } = useRestaurant()
const toast = useToast()

const schema = z.object({
  name:       z.string().min(3, 'Minimal 3 karakter'),
  address:    z.string().min(5, 'Minimal 5 karakter'),
  open_hours: z.string().min(1, 'Wajib diisi'),
  lat:        z.number(),
  long:       z.number(),
  google_maps_url: z.string().url('URL tidak valid').optional().or(z.literal('')),
})

type Schema = z.output<typeof schema>

const defaultState = (): Schema => ({
  name:       '',
  address:    '',
  open_hours: '',
  lat:        0,
  long:       0,
  google_maps_url: '',
})

const state         = reactive<Schema>(defaultState())
const imageFile     = ref<File | null>(null)
const existingImage = ref<string | null>(null)
const isSubmitting  = ref(false)
const isLoadingData = ref(false)

const hasCoordinate = computed(() => state.lat !== 0 && state.long !== 0)

const mapUrl = computed(() =>
  `https://www.openstreetmap.org/export/embed.html?bbox=${state.long - 0.01},${state.lat - 0.01},${state.long + 0.01},${state.lat + 0.01}&layer=mapnik&marker=${state.lat},${state.long}`
)

onMounted(async () => {
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const restaurant = await fetchRestaurantByUuid(props.uuid)
      state.name       = restaurant.name
      state.address    = restaurant.address
      state.open_hours = restaurant.open_hours
      state.lat        = restaurant.lat
      state.long       = restaurant.long
      state.google_maps_url = restaurant.google_maps_url ?? ''
      existingImage.value = restaurant.image_url
        ? `${baseUrl}${restaurant.image_url}`
        : null
    } finally {
      isLoadingData.value = false
    }
  }
})

const onReset = () => {
  state.name       = ''
  state.address    = ''
  state.open_hours = ''
  state.lat        = 0
  state.long       = 0
  state.google_maps_url = ''
  imageFile.value     = null
  existingImage.value = null
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  isSubmitting.value = true
  try {
    if (isEdit.value && props.uuid) {
      await updateRestaurant(props.uuid, { ...event.data, image: imageFile.value })
      toast.add({ title: 'Berhasil', description: 'Restoran berhasil diupdate', color: 'success' })
    } else {
      await createRestaurant({ ...event.data, image: imageFile.value })
      toast.add({ title: 'Berhasil', description: 'Restoran berhasil ditambahkan', color: 'success' })
    }
    router.push('/restaurant')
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
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/restaurant" />
        <h1 class="text-xl font-semibold text-highlighted">
          {{ isEdit ? 'Edit Restoran' : 'Tambah Restoran' }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Reset" color="neutral" variant="outline" type="button" @click="onReset" />
        <UButton :label="isEdit ? 'Update' : 'Simpan'" color="primary" type="submit" :loading="isSubmitting" />
      </div>
    </div>

    <!-- 2 Kolom -->
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">

      <!-- Kiri: Form Input -->
      <div class="space-y-5">
        <UFormField label="Nama Restoran *" name="name">
          <UInput
            v-model="state.name"
            placeholder="Soto Betawi Kenangan"
            icon="i-lucide-store"
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UFormField label="Alamat *" name="address">
          <UTextarea
            v-model="state.address"
            placeholder="Jl. Contoh No. 1, Jakarta Selatan"
            class="w-full"
            :rows="3"
          />
        </UFormField>

        <UFormField label="Jam Buka *" name="open_hours" hint="Contoh: 07:00-21:00">
          <UInput
            v-model="state.open_hours"
            placeholder="07:00-21:00"
            icon="i-lucide-clock"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Link Google Maps" name="google_maps_url" hint="Opsional">
          <UInput
            v-model="state.google_maps_url"
            placeholder="https://maps.app.goo.gl/xxx"
            icon="i-lucide-map"
            class="w-full"
          />
        </UFormField>

        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Latitude" name="lat" hint="Contoh: -6.2146">
            <UInput
              v-model.number="state.lat"
              type="number"
              step="0.0001"
              placeholder="-6.2146"
              icon="i-lucide-map-pin"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Longitude" name="long" hint="Contoh: 106.8451">
            <UInput
              v-model.number="state.long"
              type="number"
              step="0.0001"
              placeholder="106.8451"
              icon="i-lucide-map-pin"
              class="w-full"
            />
          </UFormField>
        </div>

        <!-- Image Upload -->
        <div class="space-y-2">
          <label class="text-sm font-medium text-highlighted">Foto Restoran</label>
          <ImageUpload v-model="imageFile" :existing-url="existingImage" />
          <p class="text-xs text-muted">Upload foto restoran (JPEG, PNG, WEBP — Maks 2MB)</p>
        </div>
      </div>

      <!-- Kanan: Preview Maps -->
      <div class="space-y-2">
        <label class="text-sm font-medium text-highlighted">Preview Lokasi</label>

        <div
          v-if="hasCoordinate"
          class="rounded-lg overflow-hidden border border-default"
          style="height: 340px"
        >
          <iframe
            :src="mapUrl"
            class="w-full h-full"
            frameborder="0"
          />
        </div>

        <div
          v-else
          class="rounded-lg border-2 border-dashed border-default flex flex-col items-center justify-center gap-3 text-muted"
          style="height: 340px"
        >
          <span class="i-lucide-map size-12" />
          <p class="text-sm text-center px-4">Isi Latitude & Longitude untuk melihat preview peta</p>
        </div>

        <p v-if="hasCoordinate" class="text-xs text-muted">
          📍 Koordinat: {{ state.lat }}, {{ state.long }}
        </p>
      </div>

    </div>
  </UForm>
</template>