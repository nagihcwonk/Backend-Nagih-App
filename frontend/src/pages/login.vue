<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent, AuthFormField } from '@nuxt/ui'
import { useAuth } from '@/composables/useAuth'

const { login } = useAuth()
const toast = useToast()

const fields: AuthFormField[] = [{
  name: 'email',
  type: 'email',
  label: 'Email',
  placeholder: 'Enter your email',
  required: true,
  defaultValue: 'admin@nagih.tech'
}, {
  name: 'name',
  type: 'text',
  label: 'Username',
  placeholder: 'Enter your username',
  required: true,
  defaultValue: 'Admin Nagih'
}, {
  name: 'password',
  label: 'Password',
  type: 'password',
  placeholder: 'Enter your password',
  required: true,
  defaultValue: 'password123'
}]

const schema = z.object({
  email: z.email('Invalid email'),
  name: z.string().min(3, 'Username minimal 3 karakter'),
  password: z.string('Password is required').min(8, 'Must be at least 8 characters')
})

type Schema = z.output<typeof schema>

const onSubmit = async (payload: FormSubmitEvent<Schema>) => {
  try {
    await login(payload.data)
  } catch (error: any) {
    const status  = error?.response?.status
    const message = error?.response?.data?.message

    if (status === 401) {
      toast.add({
        title: 'Login Gagal',
        description: message ?? 'Email atau password salah',
        color: 'error',
      })
    } else if (status === 404) {
      toast.add({
        title: 'Akun Tidak Ditemukan',
        description: 'Email tidak terdaftar',
        color: 'error',
      })
    } else {
      toast.add({
        title: 'Terjadi Kesalahan',
        description: message ?? 'Silakan coba lagi',
        color: 'error',
      })
    }
  }
}
</script>

<template>
  <div class="flex flex-col items-center justify-center min-h-screen gap-4 p-4">
    <UPageCard class="w-full max-w-md">
      <UAuthForm
        :schema="schema"
        title="Login"
        description="Enter your credentials to access your account."
        icon="i-lucide-user"
        :fields="fields"
        @submit="onSubmit"
      />
    </UPageCard>
  </div>
</template>

<route lang="yaml">
meta:
  layout: blank
</route>