<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useMasterRecipe } from '@/composables/useMasterRecipe'

const props = defineProps<{
  uuid?: string
  mode?: 'create' | 'edit'
}>()

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)
const router = useRouter()
const toast  = useToast()
const { createMasterRecipe, updateMasterRecipe, fetchMasterRecipeByUuid } = useMasterRecipe()

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

// ==================== SCHEMA ====================

const schema = z.object({
  title:       z.string().min(3, 'Minimal 3 karakter'),
  description: z.string().optional(),
  rating:      z.number().min(0).max(5),
  source:      z.string().min(1, 'Wajib diisi'),
  category_main:   z.string().optional(),
  category_sub:    z.string().optional(),
  category_author: z.string().optional(),
  flavour_pedas:                z.number().min(0).max(10),
  flavour_gurih:                z.number().min(0).max(10),
  flavour_manis:                z.number().min(0).max(10),
  flavour_berkuah:              z.number().min(0).max(10),
  flavour_toleransi_aroma_kuat: z.number().min(0).max(10),
  meta_servings:          z.number().min(0).optional(),
  meta_difficulty:        z.string().optional(),
  meta_cook_time_minutes: z.number().min(0).optional(),
  meta_prep_time_minutes: z.number().min(0).optional(),
})

type Schema = z.output<typeof schema>

// ==================== TYPES ====================

interface Ingredient {
  id:      string
  name:    string
  amount:  string
  checked: boolean
}

interface Step {
  step:              number
  title:             string
  description:       string
  duration_minutes:  number
}

// ==================== STATE ====================

const defaultState = (): Schema => ({
  title:       '',
  description: '',
  rating:      0,
  source:      'manual',
  category_main:   '',
  category_sub:    '',
  category_author: '',
  flavour_pedas:                0,
  flavour_gurih:                0,
  flavour_manis:                0,
  flavour_berkuah:              0,
  flavour_toleransi_aroma_kuat: 0,
  meta_servings:          2,
  meta_difficulty:        'Mudah',
  meta_cook_time_minutes: 30,
  meta_prep_time_minutes: 10,
})

const state            = reactive<Schema>(defaultState())
const imageFile        = ref<File | null>(null)
const existingImageUrl = ref<string | null>(null)
const isSubmitting     = ref(false)
const isLoadingData    = ref(false)

// Ingredients & Steps as structured arrays
const ingredients = ref<Ingredient[]>([])
const steps       = ref<Step[]>([])

// ==================== OPTIONS ====================

const sourceOptions = [
  { label: 'Manual',           value: 'manual'           },
  { label: 'System Generated', value: 'system_generated' },
  { label: 'AI Generated',     value: 'ai_generated'     },
]

const difficultyOptions = [
  { label: 'Mudah',  value: 'Mudah'  },
  { label: 'Sedang', value: 'Sedang' },
  { label: 'Sulit',  value: 'Sulit'  },
]

// ==================== INGREDIENT HELPERS ====================

const addIngredient = () => {
  ingredients.value.push({
    id:      `ing-${String(ingredients.value.length + 1).padStart(3, '0')}`,
    name:    '',
    amount:  '',
    checked: false,
  })
}

const removeIngredient = (index: number) => {
  ingredients.value.splice(index, 1)
  // Re-index IDs
  ingredients.value.forEach((ing, i) => {
    ing.id = `ing-${String(i + 1).padStart(3, '0')}`
  })
}

// ==================== STEP HELPERS ====================

const addStep = () => {
  steps.value.push({
    step:             steps.value.length + 1,
    title:            '',
    description:      '',
    duration_minutes: 5,
  })
}

const removeStep = (index: number) => {
  steps.value.splice(index, 1)
  // Re-number steps
  steps.value.forEach((s, i) => { s.step = i + 1 })
}

// ==================== LIFECYCLE ====================

onMounted(async () => {
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const recipe = await fetchMasterRecipeByUuid(props.uuid)
      const cat    = recipe.category as any
      const fl     = recipe.flavour  as any
      const mt     = recipe.meta     as any

      Object.assign(state, {
        title:       recipe.title,
        description: recipe.description ?? '',
        rating:      recipe.rating,
        source:      recipe.source,
        category_main:   cat?.main   ?? '',
        category_sub:    cat?.sub    ?? '',
        category_author: cat?.author ?? '',
        flavour_pedas:                fl?.pedas                ?? 0,
        flavour_gurih:                fl?.gurih                ?? 0,
        flavour_manis:                fl?.manis                ?? 0,
        flavour_berkuah:              fl?.berkuah              ?? 0,
        flavour_toleransi_aroma_kuat: fl?.toleransi_aroma_kuat ?? 0,
        meta_servings:          mt?.servings          ?? 2,
        meta_difficulty:        mt?.difficulty        ?? 'Mudah',
        meta_cook_time_minutes: mt?.cook_time_minutes ?? 30,
        meta_prep_time_minutes: mt?.prep_time_minutes ?? 10,
      })

      if (recipe.image_url) {
        existingImageUrl.value = recipe.image_url.startsWith('http')
          ? recipe.image_url
          : `${baseUrl}${recipe.image_url}`
      }

      // Load ingredients & steps into structured arrays
      ingredients.value = Array.isArray(recipe.ingredients) ? recipe.ingredients : []
      steps.value       = Array.isArray(recipe.steps)       ? recipe.steps       : []
    } finally {
      isLoadingData.value = false
    }
  }
})

// ==================== FORM ====================

const onReset = () => {
  Object.assign(state, defaultState())
  imageFile.value        = null
  existingImageUrl.value = null
  ingredients.value      = []
  steps.value            = []
}

const buildFormData = (data: Schema): FormData => {
  const formData = new FormData()

  formData.append('title',       data.title)
  formData.append('description', data.description ?? '')
  formData.append('rating',      String(data.rating))
  formData.append('source',      data.source)

  formData.append('category', JSON.stringify({
    main:   data.category_main,
    sub:    data.category_sub,
    author: data.category_author,
  }))

  formData.append('flavour', JSON.stringify({
    pedas:                data.flavour_pedas,
    gurih:                data.flavour_gurih,
    manis:                data.flavour_manis,
    berkuah:              data.flavour_berkuah,
    toleransi_aroma_kuat: data.flavour_toleransi_aroma_kuat,
  }))

  formData.append('meta', JSON.stringify({
    servings:          data.meta_servings,
    difficulty:        data.meta_difficulty,
    cook_time_minutes: data.meta_cook_time_minutes,
    prep_time_minutes: data.meta_prep_time_minutes,
  }))

  // Serialize structured arrays back to JSON
  formData.append('ingredients', JSON.stringify(ingredients.value))
  formData.append('steps',       JSON.stringify(steps.value))

  if (imageFile.value) formData.append('image', imageFile.value)

  return formData
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  isSubmitting.value = true
  try {
    const formData = buildFormData(event.data)
    if (isEdit.value && props.uuid) {
      await updateMasterRecipe(props.uuid, formData)
      toast.add({ title: 'Berhasil', description: 'Recipe berhasil diupdate', color: 'success' })
    } else {
      await createMasterRecipe(formData)
      toast.add({ title: 'Berhasil', description: 'Recipe berhasil ditambahkan', color: 'success' })
    }
    router.push('/master-recipes')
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
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/master-recipes" />
        <h1 class="text-xl font-semibold text-highlighted">
          {{ isEdit ? 'Edit Master Recipe' : 'Tambah Master Recipe' }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Reset" color="neutral" variant="outline" type="button" @click="onReset" />
        <UButton :label="isEdit ? 'Update' : 'Simpan'" color="primary" type="submit" :loading="isSubmitting" />
      </div>
    </div>

    <div class="space-y-6">

      <!-- Info Dasar + Image -->
      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div class="space-y-4">
          <UFormField label="Judul Resep *" name="title">
            <UInput v-model="state.title" placeholder="Nasi Goreng Spesial" icon="i-lucide-chef-hat" class="w-full" size="lg" />
          </UFormField>
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Rating (0-5)" name="rating">
              <UInput v-model.number="state.rating" type="number" step="0.1" min="0" max="5" class="w-full" />
            </UFormField>
            <UFormField label="Sumber" name="source">
              <USelect v-model="state.source" :items="sourceOptions" class="w-full" />
            </UFormField>
          </div>
          <UFormField label="Deskripsi" name="description">
            <UTextarea v-model="state.description" placeholder="Deskripsi resep..." :rows="3" class="w-full" />
          </UFormField>
        </div>
        <div class="space-y-2">
          <label class="text-sm font-medium text-highlighted">Gambar Resep</label>
          <ImageUpload v-model="imageFile" :existing-url="existingImageUrl" />
          <p class="text-xs text-muted">JPEG, PNG, WEBP — Maks 5MB</p>
        </div>
      </div>

      <!-- Category -->
      <div class="space-y-3">
        <p class="text-sm font-semibold text-highlighted">Kategori</p>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Main" name="category_main">
            <UInput v-model="state.category_main" placeholder="Jajanan" class="w-full" />
          </UFormField>
          <UFormField label="Sub" name="category_sub">
            <UInput v-model="state.category_sub" placeholder="Siomay" class="w-full" />
          </UFormField>
          <UFormField label="Author" name="category_author">
            <UInput v-model="state.category_author" placeholder="Rumahan" class="w-full" />
          </UFormField>
        </div>
      </div>

      <!-- Meta -->
      <div class="space-y-3">
        <p class="text-sm font-semibold text-highlighted">Meta</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <UFormField label="Porsi" name="meta_servings">
            <UInput v-model.number="state.meta_servings" type="number" class="w-full" />
          </UFormField>
          <UFormField label="Kesulitan" name="meta_difficulty">
            <USelect v-model="state.meta_difficulty" :items="difficultyOptions" class="w-full" />
          </UFormField>
          <UFormField label="Waktu Masak (mnt)" name="meta_cook_time_minutes">
            <UInput v-model.number="state.meta_cook_time_minutes" type="number" class="w-full" />
          </UFormField>
          <UFormField label="Waktu Persiapan (mnt)" name="meta_prep_time_minutes">
            <UInput v-model.number="state.meta_prep_time_minutes" type="number" class="w-full" />
          </UFormField>
        </div>
      </div>

      <!-- Flavour -->
      <div class="space-y-3">
        <p class="text-sm font-semibold text-highlighted">Flavour Score (0-10)</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <UFormField label="Pedas" name="flavour_pedas">
            <UInput v-model.number="state.flavour_pedas" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Gurih" name="flavour_gurih">
            <UInput v-model.number="state.flavour_gurih" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Manis" name="flavour_manis">
            <UInput v-model.number="state.flavour_manis" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Berkuah" name="flavour_berkuah">
            <UInput v-model.number="state.flavour_berkuah" type="number" step="0.1" class="w-full" />
          </UFormField>
          <UFormField label="Toleransi Aroma" name="flavour_toleransi_aroma_kuat">
            <UInput v-model.number="state.flavour_toleransi_aroma_kuat" type="number" step="0.1" class="w-full" />
          </UFormField>
        </div>
      </div>

      <!-- ==================== INGREDIENTS TABLE ==================== -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-semibold text-highlighted">Bahan-bahan</p>
            <p class="text-xs text-muted">{{ ingredients.length }} bahan ditambahkan</p>
          </div>
          <UButton
            label="Tambah Bahan"
            icon="i-lucide-plus"
            color="primary"
            variant="subtle"
            size="sm"
            type="button"
            @click="addIngredient"
          />
        </div>

        <div v-if="ingredients.length === 0" class="border border-dashed border-default rounded-lg p-8 text-center">
          <UIcon name="i-lucide-shopping-basket" class="size-8 text-muted mx-auto mb-2" />
          <p class="text-sm text-muted">Belum ada bahan. Klik "Tambah Bahan" untuk mulai.</p>
        </div>

        <div v-else class="border border-default rounded-lg overflow-hidden">
          <!-- Table Header -->
          <div class="grid grid-cols-12 gap-3 px-4 py-2 bg-elevated/50 border-b border-default text-xs font-medium text-muted">
            <div class="col-span-1">#</div>
            <div class="col-span-5">Nama Bahan</div>
            <div class="col-span-5">Takaran</div>
            <div class="col-span-1"></div>
          </div>

          <!-- Table Rows -->
          <div
            v-for="(ing, index) in ingredients"
            :key="ing.id"
            class="grid grid-cols-12 gap-3 px-4 py-2 border-b border-default last:border-b-0 items-center hover:bg-elevated/30 transition-colors"
          >
            <div class="col-span-1">
              <span class="text-xs text-muted font-mono">{{ index + 1 }}</span>
            </div>
            <div class="col-span-5">
              <UInput
                v-model="ing.name"
                placeholder="Siomay ikan"
                size="sm"
                class="w-full"
              />
            </div>
            <div class="col-span-5">
              <UInput
                v-model="ing.amount"
                placeholder="10 buah"
                size="sm"
                class="w-full"
              />
            </div>
            <div class="col-span-1 flex justify-end">
              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="xs"
                type="button"
                @click="removeIngredient(index)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== STEPS TABLE ==================== -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm font-semibold text-highlighted">Langkah Memasak</p>
            <p class="text-xs text-muted">{{ steps.length }} langkah ditambahkan</p>
          </div>
          <UButton
            label="Tambah Langkah"
            icon="i-lucide-plus"
            color="primary"
            variant="subtle"
            size="sm"
            type="button"
            @click="addStep"
          />
        </div>

        <div v-if="steps.length === 0" class="border border-dashed border-default rounded-lg p-8 text-center">
          <UIcon name="i-lucide-list-ordered" class="size-8 text-muted mx-auto mb-2" />
          <p class="text-sm text-muted">Belum ada langkah. Klik "Tambah Langkah" untuk mulai.</p>
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(step, index) in steps"
            :key="step.step"
            class="border border-default rounded-lg p-4 hover:border-primary/30 transition-colors"
          >
            <div class="flex items-start gap-3">
              <!-- Step Number Badge -->
              <div class="flex-shrink-0 size-7 rounded-full bg-primary flex items-center justify-center mt-1">
                <span class="text-xs font-bold text-white">{{ index + 1 }}</span>
              </div>

              <div class="flex-1 space-y-3">
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div class="sm:col-span-2">
                    <label class="text-xs text-muted mb-1 block">Judul Langkah</label>
                    <UInput
                      v-model="step.title"
                      placeholder="Siapkan kukusan & pelengkap"
                      size="sm"
                      class="w-full"
                    />
                  </div>
                  <div>
                    <label class="text-xs text-muted mb-1 block">Durasi (menit)</label>
                    <UInput
                      v-model.number="step.duration_minutes"
                      type="number"
                      min="0"
                      size="sm"
                      class="w-full"
                    />
                  </div>
                </div>
                <div>
                  <label class="text-xs text-muted mb-1 block">Deskripsi Langkah</label>
                  <UTextarea
                    v-model="step.description"
                    placeholder="Panaskan kukusan. Kukus kentang dan kol hingga empuk..."
                    :rows="2"
                    size="sm"
                    class="w-full"
                  />
                </div>
              </div>

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                size="xs"
                type="button"
                class="flex-shrink-0 mt-1"
                @click="removeStep(index)"
              />
            </div>
          </div>
        </div>
      </div>

    </div>
  </UForm>
</template>