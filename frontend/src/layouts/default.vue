<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useStorage } from '@vueuse/core'
import type { NavigationMenuItem } from '@nuxt/ui'

const toast = useToast()
const route = useRoute()
const open = ref(false)

const links = computed(() => [[
  {
    label: 'Home',
    icon: 'i-lucide-house',
    to: '/',
    active: route.path === '/',
    onSelect: () => { open.value = false }
  },
  {
    label: 'User',
    icon: 'i-lucide-users',
    to: '/user',
    active: route.path === '/user' || route.path.startsWith('/user/'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Taste Profile',
    icon: 'i-lucide-sparkles',
    to: '/taste-profile',
    active: route.path.startsWith('/taste-profile'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Eat Out',
    icon: 'i-lucide-utensils',
    to: '/eat-out',
    active: route.path.startsWith('/eat-out'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Restoran',
    icon: 'i-lucide-store',
    to: '/restaurant',
    active: route.path.startsWith('/restaurant'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Master Resep General',
    icon: 'i-lucide-cooking-pot',
    to: '/master-recipes',
    active: route.path.startsWith('/master-recipes'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Master Resep User',
    icon: 'i-lucide-book-user',
    to: '/user-recipes',
    active: route.path.startsWith('/user-recipes'),
    onSelect: () => { open.value = false }
  },
  {
    label: 'Food And Drink',
    icon: 'i-lucide-chef-hat',
    to: '/food-and-drink',
    active: route.path.startsWith('/food-and-drink'),
    onSelect: () => { open.value = false }
  }
]] satisfies NavigationMenuItem[][])

const groups = computed(() => [{
  id: 'links',
  label: 'Go to',
  items: links.value.flat()
}, 
// {
//   id: 'code',
//   label: 'Code',
//   items: [{
//     id: 'source',
//     label: 'View page source',
//     icon: 'simple-icons:github',
//     to: `https://github.com/nuxt-ui-templates/dashboard-vue/blob/main/src/pages${route.path === '/' ? '/index' : route.path}.vue`,
//     target: '_blank'
//   }]
// }
])

const cookie = useStorage('cookie-consent', 'pending')
if (cookie.value !== 'accepted') {
  toast.add({
    title: 'We use first-party cookies to enhance your experience on our website.',
    duration: 0,
    close: false,
    actions: [{
      label: 'Accept',
      color: 'neutral',
      variant: 'outline',
      onClick: () => { cookie.value = 'accepted' }
    }, {
      label: 'Opt out',
      color: 'neutral',
      variant: 'ghost'
    }]
  })
}
</script>

<template>
  <UDashboardGroup unit="rem" storage="local">
    <UDashboardSidebar
      id="default"
      v-model:open="open"
      collapsible
      resizable
      class="bg-elevated/25"
      :ui="{ footer: 'lg:border-t lg:border-default' }"
    >
      <template #header="{ collapsed }">
        <TeamsMenu :collapsed="collapsed" />
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton :collapsed="collapsed" class="bg-transparent ring-default" />

        <!-- Cukup satu UNavigationMenu karena links[1] sudah dicomment semua -->
        <UNavigationMenu
          :collapsed="collapsed"
          :items="links[0]"
          orientation="vertical"
          tooltip
          popover
        />
      </template>

      <template #footer="{ collapsed }">
        <UserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <UDashboardSearch :groups="groups" />

    <RouterView :key="route.fullPath"  />

    <NotificationsSlideover />
  </UDashboardGroup>
</template>