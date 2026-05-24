<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useMasterRecipe, type MasterRecipe } from '@/composables/useMasterRecipe'
import { useRouter } from 'vue-router'

const UButton       = resolveComponent('UButton')
const UBadge        = resolveComponent('UBadge')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const { masterRecipes, meta, isLoading, fetchMasterRecipes, deleteMasterRecipe } = useMasterRecipe()

const search           = ref('')
const rowSelection     = ref({})
const columnVisibility = ref()
const currentPage      = ref(1)
const pageSize         = ref(10)

const confirmOpen    = ref(false)
const confirmLoading = ref(false)
const selectedRow    = ref<MasterRecipe | null>(null)

const confirmBulkOpen    = ref(false)
const confirmBulkLoading = ref(false)

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

const buildQuery = () => ({
  page:   currentPage.value,
  limit:  pageSize.value,
  search: search.value || undefined,
})

const loadData = () => fetchMasterRecipes(buildQuery())

onMounted(() => loadData())

watch([search], () => {
  currentPage.value = 1
  loadData()
})

watch(currentPage, () => loadData())

const onDeleteClick = (row: MasterRecipe) => {
  selectedRow.value = row
  confirmOpen.value = true
}

const onBulkDeleteClick = () => {
  confirmBulkOpen.value = true
}

const onConfirmDelete = async () => {
  if (!selectedRow.value) return
  confirmLoading.value = true
  try {
    await deleteMasterRecipe(selectedRow.value.recipe_uuid)
    toast.add({ title: 'Berhasil', description: `${selectedRow.value.title} berhasil dihapus`, color: 'success' })
    confirmOpen.value = false
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan', color: 'error' })
  } finally {
    confirmLoading.value = false
  }
}

const onConfirmBulkDelete = async () => {
  const selectedRows = table.value?.tableApi?.getFilteredSelectedRowModel().rows ?? []
  confirmBulkLoading.value = true
  try {
    await Promise.all(selectedRows.map((row: Row<MasterRecipe>) => deleteMasterRecipe(row.original.recipe_uuid)))
    toast.add({ title: 'Berhasil', description: `${selectedRows.length} recipe berhasil dihapus`, color: 'success' })
    confirmBulkOpen.value = false
    rowSelection.value    = {}
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat hapus', color: 'error' })
  } finally {
    confirmBulkLoading.value = false
  }
}

function getRowItems(row: Row<MasterRecipe>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon:  'i-lucide-pencil',
      onSelect() { router.push(`/master-recipes/${row.original.recipe_uuid}/edit`) }
    },
    { type: 'separator' },
    {
      label:    'Hapus',
      icon:     'i-lucide-trash',
      color:    'error',
      onSelect() { onDeleteClick(row.original) }
    }
  ]
}

const columns: TableColumn<MasterRecipe>[] = [
  {
    id: 'select',
    header: ({ table }) =>
      h(UCheckbox, {
        'modelValue': table.getIsSomePageRowsSelected() ? 'indeterminate' : table.getIsAllPageRowsSelected(),
        'onUpdate:modelValue': (value: boolean | 'indeterminate') => table.toggleAllPageRowsSelected(!!value),
        'ariaLabel': 'Select all'
      }),
    cell: ({ row }) =>
      h(UCheckbox, {
        'modelValue': row.getIsSelected(),
        'onUpdate:modelValue': (value: boolean | 'indeterminate') => row.toggleSelected(!!value),
        'ariaLabel': 'Select row'
      })
  },
  {
    accessorKey: 'title',
    header:      'Judul Resep',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-3' }, [
        row.original.image_url
          ? h('img', {
              src:   row.original.image_url.startsWith('http')
                ? row.original.image_url
                : `${baseUrl}${row.original.image_url}`,
              class: 'size-10 rounded-lg object-cover shrink-0',
              alt:   row.original.title,
            })
          : h('div', { class: 'size-10 rounded-lg bg-elevated shrink-0 flex items-center justify-center' },
              h('span', { class: 'i-lucide-chef-hat size-4 text-muted' })
            ),
        h('div', [
          h('p', { class: 'font-medium text-highlighted' }, row.original.title),
          h('p', { class: 'text-xs text-muted' }, (row.original.category as any)?.main ?? '-'),
        ])
      ])
  },
  {
    accessorKey: 'rating',
    header:      'Rating',
    cell: ({ row }) => h('span', { class: 'font-medium' }, `⭐ ${row.original.rating}`)
  },
  {
    accessorKey: 'ingredients',
    header:      'Bahan',
    cell: ({ row }) => h('span', { class: 'text-sm text-muted' }, `${row.original.ingredients.length} bahan`)
  },
  {
    accessorKey: 'steps',
    header:      'Langkah',
    cell: ({ row }) => h('span', { class: 'text-sm text-muted' }, `${row.original.steps.length} langkah`)
  },
  {
    accessorKey: 'total_likes',
    header:      'Likes',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-1.5' }, [
        h('span', { class: 'i-lucide-heart size-3.5 text-error' }),
        h('span', { class: 'text-sm font-medium' }, (row.original as any).total_likes ?? 0),
      ])
  },
  {
    accessorKey: 'source',
    header:      'Sumber',
    cell: ({ row }) =>
      h(UBadge, {
        variant: 'subtle',
        color:   row.original.source === 'manual' ? 'primary' : 'warning',
      }, () => row.original.source)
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
  <UDashboardPanel id="master-recipes">
    <template #header>
      <UDashboardNavbar title="Master Recipe">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton label="Tambah Recipe" color="primary" icon="i-lucide-plus" to="/master-recipes/create" />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <!-- Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari recipe..."
          class="max-w-sm"
        />
        <div class="flex flex-wrap items-center gap-1.5">
          <UButton
            v-if="table?.tableApi?.getFilteredSelectedRowModel().rows.length"
            label="Hapus"
            color="error"
            variant="subtle"
            icon="i-lucide-trash"
            @click="onBulkDeleteClick"
          >
            <template #trailing>
              <UKbd>{{ table?.tableApi?.getFilteredSelectedRowModel().rows.length }}</UKbd>
            </template>
          </UButton>
          <UDropdownMenu
            :items="
              table?.tableApi
                ?.getAllColumns()
                .filter((column: any) => column.getCanHide())
                .map((column: any) => ({
                  label: column.id,
                  type: 'checkbox' as const,
                  checked: column.getIsVisible(),
                  onUpdateChecked(checked: boolean) {
                    table?.tableApi?.getColumn(column.id)?.toggleVisibility(!!checked)
                  },
                  onSelect(e?: Event) { e?.preventDefault() }
                }))
            "
            :content="{ align: 'end' }"
          >
            <UButton label="Display" color="neutral" variant="outline" trailing-icon="i-lucide-settings-2" />
          </UDropdownMenu>
        </div>
      </div>

      <!-- Table -->
      <UTable
        ref="table"
        v-model:row-selection="rowSelection"
        v-model:column-visibility="columnVisibility"
        :data="masterRecipes"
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

      <!-- Confirm Delete -->
      <ConfirmDelete
        v-model:open="confirmOpen"
        :title="`Hapus ${selectedRow?.title}?`"
        :loading="confirmLoading"
        @confirm="onConfirmDelete"
        @cancel="selectedRow = null"
      />
      <ConfirmDelete
        v-model:open="confirmBulkOpen"
        :title="`Hapus ${table?.tableApi?.getFilteredSelectedRowModel().rows.length} recipe?`"
        description="Semua recipe yang dipilih akan dihapus secara permanen."
        :loading="confirmBulkLoading"
        @confirm="onConfirmBulkDelete"
      />
    </template>
  </UDashboardPanel>
</template>