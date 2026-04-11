<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
const uuid = (route.params as Record<string, string>).id
</script>

<template>
  <UDashboardPanel id="restaurant-edit">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <RestaurantForm :uuid="uuid" mode="edit" />
    </template>
  </UDashboardPanel>
</template>