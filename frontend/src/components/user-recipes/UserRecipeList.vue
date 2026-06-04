<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useMasterRecipe, type UserRecipe } from '@/composables/useMasterRecipe'
import { useRouter } from 'vue-router'

const UButton       = resolveComponent('UButton')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const table  = useTemplateRef('table')

const { userRecipes, meta, isLoading, fetchUserRecipes } = useMasterRecipe()

const search       = ref('')
const currentPage  = ref(1)
const pageSize     = ref(10)

const buildQuery = () => ({
  page:   currentPage.value,
  limit:  pageSize.value,
  search: search.value || undefined,
})

const loadData = () => fetchUserRecipes(buildQuery())

onMounted(() => loadData())

watch([search], () => {
  currentPage.value = 1
  loadData()
})
watch(currentPage, () => loadData())

function getRowItems(row: Row<UserRecipe>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Lihat Detail',
      icon:  'i-lucide-eye',
      onSelect() { router.push(`/user-recipes/${row.original.recipe_uuid}/edit`) }
    },
  ]
}

const columns: TableColumn<UserRecipe>[] = [
  {
    accessorKey: 'request_message',
    header:      'Permintaan',
    cell: ({ row }) =>
      h('p', { class: 'font-medium text-highlighted max-w-xs truncate' }, row.original.request_message)
  },
  {
    accessorKey: 'user',
    header:      'User',
    cell: ({ row }) =>
      h('div', [
        h('p', { class: 'font-medium text-sm' }, row.original.user.name),
        h('p', { class: 'text-xs text-muted' }, row.original.user.email),
      ])
  },
  {
    accessorKey: 'recipes',
    header:      'Jumlah Resep',
    cell: ({ row }) => h('span', { class: 'text-sm text-muted' }, `${row.original.recipes.length} resep`)
  },
  {
    accessorKey: 'created_at',
    header:      'Dibuat',
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted' },
        new Date(row.original.created_at).toLocaleDateString('id-ID', {
          day: 'numeric', month: 'short', year: 'numeric'
        })
      )
  },
  {
    id: 'actions',
    cell: ({ row }) =>
      h('div', { class: 'flex justify-end' },
        h(UDropdownMenu, {
          content: { align: 'end' },
          items:   getRowItems(row),
        }, () =>
          h(UButton, { icon: 'i-lucide-ellipsis-vertical', color: 'neutral', variant: 'ghost' })
        )
      )
  }
]
</script>

<template>
  <UDashboardPanel id="user-recipes">
    <template #header>
      <UDashboardNavbar title="Recipe Per User">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <!-- Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari permintaan resep..."
          class="max-w-sm"
        />
      </div>

      <!-- Table -->
      <UTable
        ref="table"
        :data="userRecipes"
        :columns="columns"
        :loading="isLoading"
        class="shrink-0"
        :ui="{
          base: 'table-fixed border-separate border-spacing-0',
          thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
          tbody: '[&>tr]:last:[&>td]:border-b-0',
          th: 'py-2 first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
          td: 'border-b border-default',
          separator: 'h-0'
        }"
      />

      <!-- Footer -->
      <div class="flex items-center justify-between gap-3 border-t border-default pt-4 mt-auto">
        <div class="text-sm text-muted">Total {{ meta.total }} data</div>
        <UPagination v-model:page="currentPage" :items-per-page="pageSize" :total="meta.total" />
      </div>
    </template>
  </UDashboardPanel>
</template>