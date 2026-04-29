<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useMasterTasteProfile } from '@/composables/useMasterTasteProfile'

const props = defineProps<{
  uuid?: string
  mode?: 'create' | 'edit'
}>()

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)

const router = useRouter()
const toast  = useToast()
const { fetchMasterByUuid, createMaster, updateMaster } = useMasterTasteProfile()

interface Rekomendasi {
  rank:       number
  name:       string
  category:   string
  tag:        string
  match_score: number
  type_mood:  string
}

const recommendations = ref<Rekomendasi[]>([])

const typeMoodOptions = [
  { label: 'Lelah',        value: 'lelah' },
  { label: 'Santai',       value: 'santai' },
  { label: 'Semangat',     value: 'semangat' },
  { label: 'Stress',       value: 'stress' },
  { label: 'Lapar Banget', value: 'lapar_banget' },
  { label: 'Senang',       value: 'senang' },
]

const addRekomendasi = () => {
  recommendations.value.push({
    rank:        recommendations.value.length + 1,
    name:        '',
    category:    '',
    tag:         '',
    match_score: 80,
    type_mood:   'santai',
  })
}

const removeRekomendasi = (index: number) => {
  recommendations.value.splice(index, 1)
  // Update rank setelah hapus
  recommendations.value.forEach((r, i) => { r.rank = i + 1 })
}

const schema = z.object({
  name:        z.string().min(3, 'Minimal 3 karakter'),
  description: z.string().optional(),
  spicy:       z.number().min(0).max(10),
  savory:      z.number().min(0).max(10),
  bear_fruit:  z.number().min(0).max(10),
  sweet:       z.number().min(0).max(10),
  strong_odor: z.number().min(0).max(10),
  tolerance:   z.number().min(0.5).max(5),
  is_active:   z.boolean(),
})

type Schema = z.output<typeof schema>

const state = reactive<Schema>({
  name:        '',
  description: '',
  spicy:       5,
  savory:      5,
  bear_fruit:  5,
  sweet:       5,
  strong_odor: 5,
  tolerance:   2.0,
  is_active:   true,
})

const isLoadingData = ref(false)
const isSubmitting  = ref(false)

const dimensiRasa = [
  { key: 'spicy',       label: 'Pedas',                icon: 'i-lucide-flame',    color: 'text-red-500' },
  { key: 'savory',      label: 'Gurih/Savory',         icon: 'i-lucide-soup',     color: 'text-orange-500' },
  { key: 'bear_fruit',  label: 'Berkuah',              icon: 'i-lucide-droplets', color: 'text-blue-500' },
  { key: 'sweet',       label: 'Manis',                icon: 'i-lucide-candy',    color: 'text-pink-500' },
  { key: 'strong_odor', label: 'Toleransi Aroma Kuat', icon: 'i-lucide-wind',     color: 'text-green-500' },
]

onMounted(async () => {
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const master       = await fetchMasterByUuid(props.uuid)
      state.name         = master.name
      state.description  = master.description ?? ''
      state.spicy        = master.spicy
      state.savory       = master.savory
      state.bear_fruit   = master.bear_fruit
      state.sweet        = master.sweet
      state.strong_odor  = master.strong_odor
      state.tolerance    = master.tolerance
      state.is_active    = master.is_active

      recommendations.value = (master.eatOuts ?? []).map(e => ({
        rank:        e.rank,
        match_score: e.match_score,
        name:        e.eatOut.title,
        category:    e.eatOut.category,
        tag:         e.eatOut.type_mood,
        type_mood:   e.eatOut.type_mood,
      }))
    } finally {
      isLoadingData.value = false
    }
  }
})

const scoreColor = (val: number) => {
  if (val >= 8) return 'bg-red-500'
  if (val >= 5) return 'bg-orange-400'
  return 'bg-green-400'
}

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  isSubmitting.value = true
  try {
    const payload = {
      ...event.data,
      recommendations: recommendations.value,
    }
    if (isEdit.value && props.uuid) {
      await updateMaster(props.uuid, payload)
      toast.add({ title: 'Berhasil', description: 'Master taste profile berhasil diupdate', color: 'success' })
    } else {
      await createMaster(payload)
      toast.add({ title: 'Berhasil', description: 'Master taste profile berhasil ditambahkan', color: 'success' })
    }
    router.push('/taste-profile')
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan', color: 'error' })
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
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/taste-profile" />
        <h1 class="text-xl font-semibold text-highlighted">
          {{ isEdit ? 'Edit Master Taste Profile' : 'Tambah Master Taste Profile' }}
        </h1>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Reset" color="neutral" variant="outline" type="button"
          @click="Object.assign(state, { spicy: 5, savory: 5, bear_fruit: 5, sweet: 5, strong_odor: 5 })" />
        <UButton :label="isEdit ? 'Update' : 'Simpan'" color="primary" type="submit" :loading="isSubmitting" />
      </div>
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">

      <!-- Kiri: Info + Score -->
      <div class="space-y-5">
        <UFormField label="Nama Profil *" name="name">
          <UInput
            v-model="state.name"
            placeholder="Pecinta Pedas Gurih"
            icon="i-lucide-sparkles"
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UFormField label="Deskripsi" name="description">
          <UTextarea
            v-model="state.description"
            placeholder="Profil untuk user yang suka rasa pedas dan gurih..."
            :rows="2"
            class="w-full"
          />
        </UFormField>

        <div class="flex items-center justify-between">
          <UFormField label="Toleransi Matching (±)" name="tolerance" hint="Range: 0.5 - 5.0">
            <UInput
              v-model.number="state.tolerance"
              type="number"
              step="0.5"
              min="0.5"
              max="5"
              class="w-32"
            />
          </UFormField>

          <UFormField label="Status" name="is_active">
            <div class="flex items-center gap-2">
              <USwitch v-model="state.is_active" />
              <span class="text-sm text-muted">{{ state.is_active ? 'Aktif' : 'Nonaktif' }}</span>
            </div>
          </UFormField>
        </div>

        <!-- Dimensi Rasa Sliders -->
        <div class="space-y-4 pt-2">
          <p class="text-sm font-semibold text-highlighted">Dimensi Rasa (0-10)</p>

          <div v-for="dim in dimensiRasa" :key="dim.key" class="space-y-1.5">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <UIcon :name="dim.icon" :class="['size-4', dim.color]" />
                <span class="text-sm font-medium">{{ dim.label }}</span>
              </div>
              <span class="text-sm font-bold">{{ (state as any)[dim.key] }}/10</span>
            </div>
            <div class="w-full bg-default rounded-full h-2">
              <div
                :class="['h-2 rounded-full transition-all', scoreColor((state as any)[dim.key])]"
                :style="{ width: `${((state as any)[dim.key] / 10) * 100}%` }"
              />
            </div>
            <input
              v-model.number="(state as any)[dim.key]"
              type="range"
              min="0"
              max="10"
              step="0.5"
              class="w-full accent-primary"
            />
          </div>
        </div>
      </div>

      <!-- Kanan: Preview -->
      <div class="space-y-4">
        <p class="text-sm font-semibold text-highlighted">Preview Profil</p>

        <div class="rounded-lg border border-default p-5 space-y-4">
          <div class="text-center">
            <h3 class="text-lg font-bold text-highlighted">{{ state.name || 'Nama Profil' }}</h3>
            <p class="text-sm text-muted mt-1">{{ state.description || '-' }}</p>
          </div>

          <div class="space-y-3">
            <div v-for="dim in dimensiRasa" :key="dim.key" class="flex items-center gap-3">
              <UIcon :name="dim.icon" :class="['size-4 shrink-0', dim.color]" />
              <div class="flex-1">
                <div class="flex justify-between text-xs mb-1">
                  <span class="text-muted">{{ dim.label }}</span>
                  <span class="font-medium">{{ (state as any)[dim.key] }}/10</span>
                </div>
                <div class="w-full bg-default rounded-full h-1.5">
                  <div
                    :class="['h-1.5 rounded-full', scoreColor((state as any)[dim.key])]"
                    :style="{ width: `${((state as any)[dim.key] / 10) * 100}%` }"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="pt-2 border-t border-default">
            <p class="text-xs text-muted">
              Toleransi matching: <span class="font-medium">±{{ state.tolerance }}</span>
            </p>
            <p class="text-xs text-muted mt-1">
              Range matching pedas: 
              <span class="font-medium">
                {{ Math.max(0, state.spicy - state.tolerance).toFixed(1) }} - 
                {{ Math.min(10, state.spicy + state.tolerance).toFixed(1) }}
              </span>
            </p>
          </div>
        </div>
      </div>

    </div>

    <div class="mt-8 space-y-4">
      <div class="flex items-center justify-between">
        <p class="text-sm font-semibold text-highlighted">
          Rekomendasi Makanan
          <span class="text-muted font-normal">({{ recommendations.length }}/10)</span>
        </p>
        <UButton
          v-if="recommendations.length < 10"
          label="Tambah"
          icon="i-lucide-plus"
          color="primary"
          variant="subtle"
          size="sm"
          type="button"
          @click="addRekomendasi"
        />
      </div>

      <div v-if="recommendations.length === 0" class="text-center py-8 text-muted text-sm border border-dashed border-default rounded-lg">
        Belum ada rekomendasi. Klik "Tambah" untuk menambahkan.
      </div>

      <div class="space-y-3">
        <div
          v-for="(rec, index) in recommendations"
          :key="index"
          class="border border-default rounded-lg p-4"
        >
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <span class="size-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                {{ rec.rank }}
              </span>
              <span class="text-sm font-medium text-highlighted">{{ rec.name || 'Nama makanan...' }}</span>
            </div>
            <UButton
              icon="i-lucide-trash"
              color="error"
              variant="ghost"
              size="xs"
              type="button"
              @click="removeRekomendasi(index)"
            />
          </div>

          <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
            <UFormField label="Nama Makanan *">
              <UInput
                v-model="rec.name"
                placeholder="Soto Betawi"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Kategori">
              <UInput
                v-model="rec.category"
                placeholder="Sup / Nasi / Mie"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Tag Rasa">
              <UInput
                v-model="rec.tag"
                placeholder="Gurih / Pedas"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Match Score (%)">
              <UInput
                v-model.number="rec.match_score"
                type="number"
                min="0"
                max="100"
                size="sm"
                class="w-full"
              />
            </UFormField>

            <UFormField label="Type Mood">
              <USelect
                v-model="rec.type_mood"
                :items="typeMoodOptions"
                size="sm"
                class="w-full"
              />
            </UFormField>
          </div>
        </div>
      </div>
    </div>
  </UForm>
</template>