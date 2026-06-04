<!-- Simpan sebagai: pages/user-recipes/[id].vue -->
<script setup lang="ts">
import UserRecipeDetail from '@/components/user-recipes/UserRecipeDetail.vue';
import { useRoute } from 'vue-router'

definePage({
  meta: { layout: 'default' }
})

const route = useRoute()
const uuid  = (route.params as Record<string, string>).id
</script>

<template>
  <UDashboardPanel id="user-recipes-detail">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <UserRecipeDetail :uuid="uuid" />
    </template>
  </UDashboardPanel>
</template>