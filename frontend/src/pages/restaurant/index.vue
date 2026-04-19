<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useRestaurant, type Restaurant } from '@/composables/useRestaurant'
import { useRouter } from 'vue-router'
import ConfirmDelete from '@/components/base/ConfirmDelete.vue'

const UButton       = resolveComponent('UButton')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const { restaurants, meta, isLoading, fetchRestaurants, deleteRestaurant } = useRestaurant()

const baseUrl          = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')
const search           = ref('')
const rowSelection     = ref({})
const columnVisibility = ref()
const currentPage      = ref(1)
const pageSize         = ref(10)

const confirmOpen    = ref(false)
const confirmLoading = ref(false)
const selectedRow    = ref<Restaurant | null>(null)

const confirmBulkOpen    = ref(false)
const confirmBulkLoading = ref(false)

const loadData = () => fetchRestaurants({
  page:   currentPage.value,
  limit:  pageSize.value,
  search: search.value || undefined,
})

onMounted(() => loadData())

watch(search, () => {
  currentPage.value = 1
  loadData()
})

watch(currentPage, () => loadData())

const onDeleteClick = (row: Restaurant) => {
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
    await deleteRestaurant(selectedRow.value.restaurant_uuid)
    toast.add({ title: 'Berhasil', description: `${selectedRow.value.name} berhasil dihapus`, color: 'success' })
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
    await Promise.all(selectedRows.map(row => deleteRestaurant(row.original.restaurant_uuid)))
    toast.add({ title: 'Berhasil', description: `${selectedRows.length} restoran berhasil dihapus`, color: 'success' })
    confirmBulkOpen.value = false
    rowSelection.value = {}
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat hapus', color: 'error' })
  } finally {
    confirmBulkLoading.value = false
  }
}

function getRowItems(row: Row<Restaurant>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon: 'i-lucide-pencil',
      onSelect() { router.push(`/restaurant/${row.original.restaurant_uuid}/edit`) }
    },
    { type: 'separator' },
    {
      label: 'Hapus',
      icon: 'i-lucide-trash',
      color: 'error',
      onSelect() { onDeleteClick(row.original) }
    }
  ]
}

const columns: TableColumn<Restaurant>[] = [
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
    accessorKey: 'name',
    header: 'Nama Restoran',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-3' }, [
        row.original.image_url
          ? h('img', {
              src: `${baseUrl}${row.original.image_url}`,
              class: 'size-10 rounded-lg object-cover shrink-0',
              alt: row.original.name
            })
          : h('div', { class: 'size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0' },
              h('span', { class: 'i-lucide-store size-4 text-primary' })
            ),
        h('div', [
          h('p', { class: 'font-medium text-highlighted' }, row.original.name),
          h('p', { class: 'text-xs text-muted' }, row.original.address),
        ])
      ])
  },
  {
    accessorKey: 'open_hours',
    header: 'Jam Buka',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-1.5' }, [
        h('span', { class: 'i-lucide-clock size-3.5 text-muted' }),
        h('span', row.original.open_hours)
      ])
  },
  {
  accessorKey: 'google_maps_url',
    header: 'Google Maps',
    cell: ({ row }) =>
      row.original.google_maps_url
        ? h('a', {
            href: row.original.google_maps_url,
            target: '_blank',
            class: 'flex items-center gap-1 text-primary hover:underline text-sm'
          }, [
            h('span', { class: 'i-lucide-map-pin size-3.5' }),
            h('span', 'Buka Maps')
          ])
        : h('span', { class: 'text-muted text-sm' }, '-')
  },
  {
    accessorKey: 'lat',
    header: 'Koordinat',
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted font-mono' },
        `${row.original.lat}, ${row.original.long}`)
  },
  {
    id: 'actions',
    cell: ({ row }) =>
      h('div', { class: 'flex justify-end' },
        h(UDropdownMenu, {
          content: { align: 'end' },
          items: getRowItems(row)
        }, () =>
          h(UButton, { icon: 'i-lucide-ellipsis-vertical', color: 'neutral', variant: 'ghost' })
        )
      )
  }
]
</script>

<template>
  <UDashboardPanel id="restaurant">
    <template #header>
      <UDashboardNavbar title="Restoran">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton label="Restoran" color="primary" icon="i-lucide-plus" to="/restaurant/create" />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari restoran..."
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

      <UTable
        ref="table"
        v-model:row-selection="rowSelection"
        v-model:column-visibility="columnVisibility"
        :data="restaurants"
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

      <div class="flex items-center justify-between gap-3 border-t border-default pt-4 mt-auto">
        <div class="text-sm text-muted">
          Total {{ meta.total }} data
        </div>
        <UPagination
          v-model:page="currentPage"
          :items-per-page="pageSize"
          :total="meta.total"
        />
      </div>

      <!-- Single delete -->
      <ConfirmDelete
        v-model:open="confirmOpen"
        :title="`Hapus ${selectedRow?.name}?`"
        :loading="confirmLoading"
        @confirm="onConfirmDelete"
        @cancel="selectedRow = null"
      />

      <!-- Bulk delete -->
      <ConfirmDelete
        v-model:open="confirmBulkOpen"
        :title="`Hapus ${table?.tableApi?.getFilteredSelectedRowModel().rows.length} restoran?`"
        description="Semua restoran yang dipilih akan dihapus secara permanen."
        :loading="confirmBulkLoading"
        @confirm="onConfirmBulkDelete"
      />
    </template>
  </UDashboardPanel>
</template>