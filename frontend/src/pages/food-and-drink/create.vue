<script setup lang="ts">
</script>

<template>
  <UDashboardPanel id="food-and-drink-create">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <FoodDrinkForm mode="create" />
    </template>
  </UDashboardPanel>
</template>