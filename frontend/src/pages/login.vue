<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent, AuthFormField } from '@nuxt/ui'
import { useAuth } from '@/composables/useAuth'

const { login } = useAuth()

const fields: AuthFormField[] = [{
  name: 'email',
  type: 'email',
  label: 'Email',
  placeholder: 'Enter your email',
  required: true,
  defaultValue: 'admin@example.com'
}, {
  name: 'name',
  type: 'text',
  label: 'Username',
  placeholder: 'Enter your username',
  required: true,
  defaultValue: 'admin'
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
  } catch (error) {
    console.log(error)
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