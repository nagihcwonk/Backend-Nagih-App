<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useColorMode } from '@vueuse/core'
import DefaultLayout from './layouts/default.vue'
import BlankLayout from './layouts/blank.vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const colorMode = useColorMode()
const themeColor = computed(() => colorMode.value === 'dark' ? '#18181b' : '#ffffff')

const layout = computed(() => {
  return route.meta.layout === 'blank' ? BlankLayout : DefaultLayout
})


useHead({
  meta: [
    { name: 'theme-color', content: themeColor }
  ]
})
</script>

<template>
  <Suspense>
    <UApp :toaster="{ position: 'top-right' }">
      <RouterView :is="layout" />
    </UApp>
  </Suspense>
</template>
