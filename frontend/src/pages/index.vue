<script setup lang="ts">
</script>

<template>
  <UDashboardPanel id="home">
    <template #header>
      <UDashboardNavbar title="Home">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="flex flex-col items-center justify-center h-full min-h-[60vh] gap-6">
        <img
          src="@/assets/images/mascot.png"
          alt="Nagih Mascot"
          class="w-48 h-48 object-contain"
        />
        <div class="text-center space-y-2">
          <h1 class="text-3xl font-bold text-highlighted">Coming Soon</h1>
          <p class="text-muted text-sm">Dashboard sedang dalam pengembangan. Stay tuned! 🚀</p>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>