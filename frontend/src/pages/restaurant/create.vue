<script setup lang="ts">
</script>

<template>
  <UDashboardPanel id="restaurant-create">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <RestaurantForm mode="create" />
    </template>
  </UDashboardPanel>
</template>