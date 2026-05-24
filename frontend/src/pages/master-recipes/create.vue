<script setup lang="ts">
definePage({
  meta: { layout: 'default' }
})
</script>

<template>
  <UDashboardPanel id="master-recipes-create">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <MasterRecipeForm />
    </template>
  </UDashboardPanel>
</template>