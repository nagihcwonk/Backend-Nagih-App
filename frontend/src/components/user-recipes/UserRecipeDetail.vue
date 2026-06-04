<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMasterRecipe } from '@/composables/useMasterRecipe'

const route  = useRoute()
const router = useRouter()
const uuid   = (route.params as Record<string, string>).id

const { fetchUserRecipeByUuid } = useMasterRecipe()

const baseUrl      = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')
const recipe       = ref<any>(null)
const isLoading    = ref(false)

// ==================== PARSED DATA ====================

const parsedRecipe = computed(() => {
  if (!recipe.value) return null
  const raw = recipe.value.recipes
  try {
    let parsed = raw
    if (typeof parsed === 'string') parsed = JSON.parse(parsed)
    if (typeof parsed === 'string') parsed = JSON.parse(parsed)
    return Array.isArray(parsed) ? parsed[0] : parsed
  } catch {
    return null
  }
})

const category    = computed(() => parsedRecipe.value?.category ?? {})
const flavour     = computed(() => parsedRecipe.value?.flavour  ?? {})
const meta        = computed(() => parsedRecipe.value?.meta     ?? {})
const ingredients = computed(() => parsedRecipe.value?.ingredients ?? [])
const steps       = computed(() => parsedRecipe.value?.steps    ?? [])
const imageUrl = computed(() => {
  const url = parsedRecipe.value?.image?.thumbnail
    ?? parsedRecipe.value?.image?.full
    ?? parsedRecipe.value?.image_url
    ?? null
  if (!url) return null
  return url.startsWith('http') ? url : `${baseUrl}${url}`
})

// ==================== LIFECYCLE ====================

onMounted(async () => {
  isLoading.value = true
  try {
    const res    = await fetchUserRecipeByUuid(uuid)
    recipe.value = res
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div v-if="isLoading" class="flex items-center justify-center py-20">
    <UIcon name="i-lucide-loader-circle" class="animate-spin size-8 text-muted" />
  </div>

  <div v-else-if="!recipe" class="flex items-center justify-center py-20">
    <p class="text-muted">Recipe tidak ditemukan</p>
  </div>

  <div v-else class="space-y-6">

    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-3">
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/user-recipes" />
        <div>
          <h1 class="text-xl font-semibold text-highlighted">{{ parsedRecipe?.title ?? 'Detail User Recipe' }}</h1>
          <p class="text-sm text-muted">{{ recipe.user?.name }} • {{ recipe.user?.email }}</p>
        </div>
      </div>
      <UBadge :label="recipe.session_id" color="neutral" variant="subtle" />
    </div>

    <!-- Info Dasar + Image -->
    <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
      <div class="space-y-4">

        <!-- Title & Request -->
        <div class="space-y-1">
          <p class="text-xs text-muted font-medium">Judul Resep</p>
          <p class="text-base font-semibold text-highlighted">{{ parsedRecipe?.title ?? '-' }}</p>
        </div>
        <div class="space-y-1">
          <p class="text-xs text-muted font-medium">Request Message</p>
          <p class="text-sm text-default">{{ recipe.request_message ?? '-' }}</p>
        </div>
        <div class="space-y-1">
          <p class="text-xs text-muted font-medium">Deskripsi</p>
          <p class="text-sm text-default">{{ parsedRecipe?.description ?? '-' }}</p>
        </div>

        <!-- Rating & Cook Percentage -->
        <div class="grid grid-cols-2 gap-4">
          <div class="space-y-1">
            <p class="text-xs text-muted font-medium">Rating</p>
            <div class="flex items-center gap-1">
              <UIcon name="i-lucide-star" class="size-4 text-yellow-500" />
              <span class="text-sm font-medium">{{ parsedRecipe?.rating ?? 0 }}</span>
            </div>
          </div>
          <div class="space-y-1">
            <p class="text-xs text-muted font-medium">Cook %</p>
            <UBadge :label="`${parsedRecipe?.cook_percentage ?? 0}%`" color="success" variant="subtle" />
          </div>
        </div>

        <!-- Kategori -->
        <div class="space-y-1">
          <p class="text-xs text-muted font-medium">Kategori</p>
          <div class="flex gap-2 flex-wrap">
            <UBadge v-if="category.main"   :label="category.main"   color="primary" variant="subtle" />
            <UBadge v-if="category.sub"    :label="category.sub"    color="neutral" variant="subtle" />
            <UBadge v-if="category.author" :label="category.author" color="neutral" variant="outline" />
          </div>
        </div>

        <!-- Created At -->
        <div class="space-y-1">
          <p class="text-xs text-muted font-medium">Dibuat</p>
          <p class="text-sm text-default">{{ new Date(recipe.created_at).toLocaleString('id-ID') }}</p>
        </div>
      </div>

      <!-- Image -->
      <div class="space-y-2">
        <p class="text-sm font-medium text-highlighted">Gambar Resep</p>
        <div v-if="imageUrl" class="rounded-lg overflow-hidden border border-default">
          <img :src="imageUrl" :alt="parsedRecipe?.title" class="w-full object-cover max-h-64" />
        </div>
        <div v-else class="rounded-lg border border-dashed border-default flex items-center justify-center h-40 bg-elevated/20">
          <div class="text-center">
            <UIcon name="i-lucide-image-off" class="size-8 text-muted mx-auto mb-1" />
            <p class="text-xs text-muted">Tidak ada gambar</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Meta -->
    <div class="space-y-3">
      <p class="text-sm font-semibold text-highlighted">Meta</p>
      <div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div class="rounded-lg border border-default p-3 space-y-1">
          <p class="text-xs text-muted">Porsi</p>
          <p class="text-sm font-medium">{{ meta.servings ?? '-' }}</p>
        </div>
        <div class="rounded-lg border border-default p-3 space-y-1">
          <p class="text-xs text-muted">Kesulitan</p>
          <p class="text-sm font-medium">{{ meta.difficulty ?? '-' }}</p>
        </div>
        <div class="rounded-lg border border-default p-3 space-y-1">
          <p class="text-xs text-muted">Waktu Masak</p>
          <p class="text-sm font-medium">{{ meta.cook_time_minutes ?? '-' }} mnt</p>
        </div>
        <div class="rounded-lg border border-default p-3 space-y-1">
          <p class="text-xs text-muted">Persiapan</p>
          <p class="text-sm font-medium">{{ meta.prep_time_minutes ?? '-' }} mnt</p>
        </div>
      </div>
    </div>

    <!-- Flavour -->
    <div class="space-y-3">
      <p class="text-sm font-semibold text-highlighted">Flavour Score</p>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div v-for="(val, key) in flavour" :key="key" class="rounded-lg border border-default p-3 space-y-1">
          <p class="text-xs text-muted capitalize">{{ key }}</p>
          <p class="text-sm font-medium">{{ val }} / 10</p>
        </div>
      </div>
    </div>

    <!-- Ingredients -->
    <div class="space-y-3">
      <p class="text-sm font-semibold text-highlighted">Bahan-bahan ({{ ingredients.length }})</p>
      <div v-if="ingredients.length === 0" class="border border-dashed border-default rounded-lg p-8 text-center">
        <p class="text-sm text-muted">Tidak ada bahan</p>
      </div>
      <div v-else class="border border-default rounded-lg overflow-hidden">
        <div class="grid grid-cols-12 gap-3 px-4 py-2 bg-elevated/50 border-b border-default text-xs font-medium text-muted">
          <div class="col-span-1">#</div>
          <div class="col-span-6">Nama Bahan</div>
          <div class="col-span-5">Takaran</div>
        </div>
        <div
          v-for="(ing, index) in ingredients"
          :key="ing.id ?? index"
          class="grid grid-cols-12 gap-3 px-4 py-3 border-b border-default last:border-b-0 items-center"
        >
          <div class="col-span-1 text-xs text-muted font-mono" :key="String(ing.id ?? index)"></div>
          <div class="col-span-6 text-sm">{{ ing.name }}</div>
          <div class="col-span-5 text-sm text-muted">{{ ing.amount }}</div>
        </div>
      </div>
    </div>

    <!-- Steps -->
    <div class="space-y-3">
      <p class="text-sm font-semibold text-highlighted">Langkah Memasak ({{ steps.length }})</p>
      <div v-if="steps.length === 0" class="border border-dashed border-default rounded-lg p-8 text-center">
        <p class="text-sm text-muted">Tidak ada langkah</p>
      </div>
      <div v-else class="space-y-3">
        <div
          v-for="(step, index) in steps"
          :key="step.step ?? index"
          class="border border-default rounded-lg p-4"
        >
          <div class="flex items-start gap-3">
            <div class="flex-shrink-0 size-7 rounded-full bg-primary flex items-center justify-center mt-0.5">
              <span class="text-xs font-bold text-white" :key="String(step.step ?? index)"></span>
            </div>
            <div class="flex-1 space-y-1">
              <div class="flex items-center justify-between">
                <p class="text-sm font-medium text-highlighted">{{ step.title }}</p>
                <span class="text-xs text-muted">{{ step.duration_minutes }} mnt</span>
              </div>
              <p class="text-sm text-default">{{ step.description }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>