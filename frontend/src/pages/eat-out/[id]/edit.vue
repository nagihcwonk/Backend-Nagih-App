<script setup lang="ts">
import { useRoute } from 'vue-router'

definePage({
  meta: { layout: 'default' }
})

const route = useRoute()
const uuid = (route.params as Record<string, string>).id
</script>

<template>
  <UDashboardPanel id="eat-out-edit">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <EatOutForm :uuid="uuid" mode="edit" />
    </template>
  </UDashboardPanel>
</template>