<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
const uuid = (route.params as Record<string, string>).id
</script>

<template>
  <UDashboardPanel id="user-edit">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <UserForm :uuid="uuid" mode="edit" />
    </template>
  </UDashboardPanel>
</template>