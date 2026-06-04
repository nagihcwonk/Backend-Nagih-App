<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useEatOut } from '@/composables/useEatOut'
import InputRupiah from '../base/InputRupiah.vue'

const props = defineProps<{
  uuid?: string
  mode?: 'create' | 'edit'
}>()

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

const router = useRouter()
const { createEatOut, updateEatOut, fetchEatOutByUuid, fetchRestaurants, restaurants } = useEatOut()
const toast = useToast()

const schema = z.object({
  title:                z.string().min(3, 'Minimal 3 karakter'),
  title_friendly:       z.string().min(3, 'Minimal 3 karakter'),
  description:          z.string().optional(),
  category:             z.string().min(1, 'Wajib diisi'),
  type_mood:            z.string().min(1, 'Wajib diisi'),
  price:                z.number().min(0, 'Minimal 0'),
  rating:               z.number().min(0).max(5),
  image_url:            z.string().optional(),
  is_halal:             z.boolean(),
  is_near:              z.boolean(),
  is_top_rating:        z.boolean(),
  score_pedas:          z.number().min(0).max(10),
  score_gurih:          z.number().min(0).max(10),
  score_berkuah:        z.number().min(0).max(10),
  score_manis:          z.number().min(0).max(10),
  score_toleransi_aroma: z.number().min(0).max(10),
})

type Schema = z.output<typeof schema>

const defaultState = (): Schema => ({
  title:                '',
  title_friendly:       '',
  description:          '',
  category:             '',
  type_mood:            '',
  price:                0,
  rating:               0,
  is_halal:             true,
  is_near:              false,
  is_top_rating:        false,
  image_url:            '' as string,
  score_pedas:          0,
  score_gurih:          0,
  score_berkuah:        0,
  score_manis:          0,
  score_toleransi_aroma: 0,
})

const state                 = reactive<Schema>(defaultState())
const imageFile             = ref<File | null>(null)
const description           = ref('')
const selectedRestaurant    = ref<{ label: string; value: string } | undefined>(undefined)
const isSubmitting          = ref(false)
const isLoadingData         = ref(false)

const typeMoodOptions = [
  { label: 'Lelah', value: 'lelah' },
  { label: 'Santai', value: 'santai' },
  { label: 'Semangat',   value: 'semangat' },
  { label: 'Stress',   value: 'stress' },
  { label: 'Lapar Banget',   value: 'lapar_banget' },
  { label: 'Senang',   value: 'senang' },
]

const restaurantOptions = computed(() =>
  restaurants.value.map(r => ({ label: r.name, value: r.restaurant_uuid }))
)

const existingImageUrl = computed(() =>
  state.image_url ? `${baseUrl}${state.image_url}` : null
)

onMounted(async () => {
  await fetchRestaurants()
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const eatOut = await fetchEatOutByUuid(props.uuid)
      Object.assign(state, {
        title:                eatOut.title,
        title_friendly:       eatOut.title_friendly,
        description:          eatOut.description ?? '',
        category:             eatOut.category,
        type_mood:            eatOut.type_mood,
        price:                eatOut.price,
        rating:               eatOut.rating,
        image_url:            eatOut.image_url ?? '',
        is_halal:             eatOut.is_halal,
        is_near:              eatOut.is_near,
        is_top_rating:        eatOut.is_top_rating,
        score_pedas:          eatOut.score_pedas,
        score_gurih:          eatOut.score_gurih,
        score_berkuah:        eatOut.score_berkuah,
        score_manis:          eatOut.score_manis,
        score_toleransi_aroma: eatOut.score_toleransi_aroma,
      })
      description.value           = eatOut.description ?? ''
      const restaurantUuid = Array.isArray(eatOut.restaurants)
        ? eatOut.restaurants[0]?.restaurant?.restaurant_uuid
        : (eatOut.restaurants as any)?.restaurant_uuid

      // Cari dari restaurants.value langsung (bukan restaurantOptions computed)
      const match = restaurants.value.find(r => r.restaurant_uuid === restaurantUuid)
      selectedRestaurant.value = match
        ? { label: match.name, value: match.restaurant_uuid }
        : restaurantUuid
          ? { label: restaurantUuid, value: restaurantUuid } // fallback sementara
          : undefined
    } finally {
      isLoadingData.value = false
    }
  }
})

const onReset = () => {
  Object.assign(state, defaultState())
  imageFile.value             = null
  description.value           = ''
  selectedRestaurant.value    = undefined
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  isSubmitting.value = true

  try {
    if (isEdit.value && props.uuid) {
      await updateEatOut(props.uuid, {
        ...event.data,
        description: description.value,
        image: imageFile.value,
        restaurantIds: selectedRestaurant.value ? [selectedRestaurant.value.value] : []
      })
      toast.add({ title: 'Berhasil', description: 'Eat out berhasil diupdate', color: 'success' })
    } else {
      await createEatOut({
        ...event.data,
        description: description.value,
        image: imageFile.value,
        restaurantIds: selectedRestaurant.value ? [selectedRestaurant.value.value] : []
      })
      toast.add({ title: 'Berhasil', description: 'Eat out berhasil ditambahkan', color: 'success' })
    }
    router.push('/eat-out')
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

    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-3">
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/eat-out" />
        <h1 class="text-xl font-semibold text-highlighted">
          {{ isEdit ? 'Edit Eat Out' : 'Tambah Eat Out' }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Reset" color="neutral" variant="outline" type="button" @click="onReset" />
        <UButton :label="isEdit ? 'Update' : 'Submit'" color="primary" type="submit" :loading="isSubmitting" />
      </div>
    </div>

    <div class="space-y-6">

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField name="title">
          <UInput v-model="state.title" placeholder="Name IDN" icon="i-lucide-pencil-line" class="w-full" size="lg" />
        </UFormField>
        <UFormField name="title_friendly">
          <UInput v-model="state.title_friendly" placeholder="Name ENG / Title Friendly" icon="i-lucide-pencil-line" class="w-full" size="lg" />
        </UFormField>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <UFormField label="Category *" name="category" hint="Pilih satu kategori yang sesuai">
          <UInput v-model="state.category" placeholder="Pilih kategori..." class="w-full" />
        </UFormField>
        <UFormField label="Type Mood *" name="type_mood">
          <USelect v-model="state.type_mood" :items="typeMoodOptions" placeholder="Pilih mood..." class="w-full" />
        </UFormField>
      </div>

      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div class="space-y-6">
          <div class="space-y-1">
            <label class="text-sm font-medium text-highlighted">Halal</label>
            <div class="flex items-center gap-3">
              <USwitch v-model="state.is_halal" />
              <span class="text-sm text-muted">{{ state.is_halal ? 'Ya' : 'Tidak' }}</span>
            </div>
            <p class="text-xs text-muted">Tandai jika makanan ini termasuk kategori halal</p>
          </div>
          <div class="space-y-1">
            <label class="text-sm font-medium text-highlighted">Near</label>
            <div class="flex items-center gap-3">
              <USwitch v-model="state.is_near" />
              <span class="text-sm text-muted">{{ state.is_near ? 'Ya' : 'Tidak' }}</span>
            </div>
          </div>
          <div class="space-y-1">
            <label class="text-sm font-medium text-highlighted">Top Rating</label>
            <div class="flex items-center gap-3">
              <USwitch v-model="state.is_top_rating" />
              <span class="text-sm text-muted">{{ state.is_top_rating ? 'Ya' : 'Tidak' }}</span>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Harga (Rp)" name="price">
              <InputRupiah v-model="state.price" />
            </UFormField>
            <UFormField label="Rating (0-5)" name="rating">
              <UInput v-model.number="state.rating" type="number" step="0.1" placeholder="4.8" class="w-full" />
            </UFormField>
          </div>
          <div class="space-y-2">
            <label class="text-sm font-medium text-highlighted">Tersedia di Restoran</label>
            <USelectMenu
              v-model="selectedRestaurant"
              :items="restaurantOptions"
              placeholder="Pilih restoran..."
              class="w-full"
            />
          </div>
        </div>

        <div class="space-y-2">
          <label class="text-sm font-medium text-highlighted">Image</label>
          <ImageUpload v-model="imageFile" :existing-url="isEdit ? existingImageUrl : null" />
          <p class="text-xs text-muted">Upload gambar untuk representasi makanan ini</p>
        </div>
      </div>

      <div class="space-y-3">
        <p class="text-sm font-semibold text-highlighted">Flavor Score (0-10)</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <UFormField label="Pedas" name="score_pedas">
            <UInput v-model.number="state.score_pedas" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Gurih" name="score_gurih">
            <UInput v-model.number="state.score_gurih" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Berkuah" name="score_berkuah">
            <UInput v-model.number="state.score_berkuah" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Manis" name="score_manis">
            <UInput v-model.number="state.score_manis" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Toleransi Aroma" name="score_toleransi_aroma">
            <UInput v-model.number="state.score_toleransi_aroma" type="number" step="0.1" class="w-full" />
          </UFormField>
        </div>
      </div>

      <div class="space-y-2">
        <label class="text-sm font-medium text-highlighted">Description</label>
        <RichTextEditor v-model="description" />
        <p class="text-xs text-muted">Tuliskan deskripsi lengkap makanan ini</p>
      </div>

    </div>
  </UForm>
</template>