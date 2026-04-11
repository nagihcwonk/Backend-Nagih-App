<script setup lang="ts">
definePage({
  meta: { layout: 'default' }
})
</script>

<template>
  <UDashboardPanel id="eat-out-create">
    <template #header>
      <UDashboardNavbar>
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <EatOutForm />
    </template>
  </UDashboardPanel>
</template>