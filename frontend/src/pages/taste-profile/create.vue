<!-- pages/master-taste-profile/create.vue -->
<script setup lang="ts"></script>
<template>
  <UDashboardPanel id="taste-profile-create">
    <template #header>
      <UDashboardNavbar>
        <template #leading><UDashboardSidebarCollapse /></template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <MasterTasteProfileForm mode="create" />
    </template>
  </UDashboardPanel>
</template>