<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue'
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { useUser } from '@/composables/useUser'

const props = defineProps<{
  uuid?: string
  mode?: 'edit'
}>()

type BadgeColor = 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'

const isEdit = computed(() => props.mode === 'edit' && !!props.uuid)

const router = useRouter()
const { updateUser, fetchUserByUuid } = useUser()
const toast = useToast()

const schema = z.object({
  name:  z.string().min(3, 'Minimal 3 karakter'),
  email: z.email('Email tidak valid'),
})

type Schema = z.output<typeof schema>

const state         = reactive<Schema>({ name: '', email: '' })
const isSubmitting  = ref(false)
const isLoadingData = ref(false)

// Info readonly
const userInfo = ref<{
  status: string
  provider?: string
  is_on_boarded: boolean
  created_at: string
} | null>(null)

onMounted(async () => {
  if (isEdit.value && props.uuid) {
    isLoadingData.value = true
    try {
      const user = await fetchUserByUuid(props.uuid)
      state.name  = user.name
      state.email = user.email
      userInfo.value = {
        status:        user.status,
        provider:      user.provider,
        is_on_boarded: user.is_on_boarded,
        created_at:    user.created_at,
      }
    } finally {
      isLoadingData.value = false
    }
  }
})

const statusColor = computed((): BadgeColor => {
  const map: Record<string, BadgeColor> = {
    active:   'success',
    inactive: 'warning',
    banned:   'error',
  }
  return map[userInfo.value?.status ?? ''] ?? 'neutral'
})

const onSubmit = async (event: FormSubmitEvent<Schema>) => {
  if (!props.uuid) return
  isSubmitting.value = true
  try {
    await updateUser(props.uuid, event.data)
    toast.add({ title: 'Berhasil', description: 'User berhasil diupdate', color: 'success' })
    router.push('/user')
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
        <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" to="/user" />
        <h1 class="text-xl font-semibold text-highlighted">Edit User</h1>
      </div>
      <UButton label="Update" color="primary" type="submit" :loading="isSubmitting" />
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">

      <!-- Kiri: Form -->
      <div class="space-y-5">
        <UFormField label="Nama *" name="name">
          <UInput
            v-model="state.name"
            placeholder="Nama lengkap"
            icon="i-lucide-user"
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UFormField label="Email *" name="email">
          <UInput
            v-model="state.email"
            placeholder="email@contoh.com"
            icon="i-lucide-mail"
            class="w-full"
          />
        </UFormField>
      </div>

      <!-- Kanan: Info readonly -->
      <div v-if="userInfo" class="space-y-4">
        <div class="rounded-lg border border-default p-4 space-y-3">
          <p class="text-sm font-semibold text-highlighted">Informasi Akun</p>

          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Status</span>
            <UBadge :color="statusColor" variant="subtle" class="capitalize">
              {{ userInfo.status }}
            </UBadge>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Provider</span>
            <span class="text-sm font-medium">{{ userInfo.provider ?? 'Email' }}</span>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Onboarding</span>
            <UBadge :color="userInfo.is_on_boarded ? 'success' : 'warning'" variant="subtle">
              {{ userInfo.is_on_boarded ? 'Selesai' : 'Belum' }}
            </UBadge>
          </div>

          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Terdaftar</span>
            <span class="text-sm text-muted">
              {{ new Date(userInfo.created_at).toLocaleDateString('id-ID') }}
            </span>
          </div>
        </div>
      </div>

    </div>
  </UForm>
</template>