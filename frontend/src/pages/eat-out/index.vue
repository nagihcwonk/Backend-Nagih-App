<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useEatOut, type EatOut } from '@/composables/useEatOut'
import { useRouter } from 'vue-router'

const UButton       = resolveComponent('UButton')
const UBadge        = resolveComponent('UBadge')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const { eatOuts, meta, isLoading, fetchEatOuts, deleteEatOut } = useEatOut()

const search             = ref('')
const moodFilter         = ref('all')
const halalFilter        = ref('all')
const rowSelection       = ref({})
const columnVisibility   = ref()
const currentPage        = ref(1)
const pageSize           = ref(10)

const confirmOpen    = ref(false)
const confirmLoading = ref(false)
const selectedRow    = ref<EatOut | null>(null)

const confirmBulkOpen    = ref(false)
const confirmBulkLoading = ref(false)

const baseUrl = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')

// Build query params dari semua filter
const buildQuery = () => ({
  page:      currentPage.value,
  limit:     pageSize.value,
  search:    search.value || undefined,
  type_mood: moodFilter.value !== 'all' ? moodFilter.value : undefined,
  is_halal:  halalFilter.value === 'halal' ? true : halalFilter.value === 'non-halal' ? false : undefined,
})

const loadData = () => fetchEatOuts(buildQuery())

onMounted(() => loadData())

// Watch semua filter, reset ke page 1
watch([search, moodFilter, halalFilter], () => {
  currentPage.value = 1
  loadData()
})

watch(currentPage, () => loadData())

const onDeleteClick = (row: EatOut) => {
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
    await deleteEatOut(selectedRow.value.eat_out_uuid)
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
    await Promise.all(selectedRows.map(row => deleteEatOut(row.original.eat_out_uuid)))
    toast.add({ title: 'Berhasil', description: `${selectedRows.length} eat out berhasil dihapus`, color: 'success' })
    confirmBulkOpen.value = false
    rowSelection.value = {}
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat hapus', color: 'error' })
  } finally {
    confirmBulkLoading.value = false
  }
}

function getRowItems(row: Row<EatOut>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon: 'i-lucide-pencil',
      onSelect() { router.push(`/eat-out/${row.original.eat_out_uuid}/edit`) }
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

const columns: TableColumn<EatOut>[] = [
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
    header: 'Nama Makanan',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-3' }, [
        row.original.image_url
          ? h('img', {
              src: `${baseUrl}${row.original.image_url}`,
              class: 'size-10 rounded-lg object-cover shrink-0',
              alt: row.original.title
            })
          : h('div', { class: 'size-10 rounded-lg bg-elevated shrink-0 flex items-center justify-center' },
              h('span', { class: 'i-lucide-utensils size-4 text-muted' })
            ),
        h('div', [
          h('p', { class: 'font-medium text-highlighted' }, row.original.title),
          h('p', { class: 'text-xs text-muted' }, row.original.title_friendly),
        ])
      ])
  },
  { accessorKey: 'category', header: 'Kategori' },
  {
    accessorKey: 'price',
    header: 'Harga',
    cell: ({ row }) => h('span', `Rp ${row.original.price.toLocaleString('id-ID')}`)
  },
  {
    accessorKey: 'rating',
    header: 'Rating',
    cell: ({ row }) => h('span', { class: 'font-medium' }, `⭐ ${row.original.rating}`)
  },
  {
    accessorKey: 'is_halal',
    header: 'Halal',
    cell: ({ row }) =>
      h(UBadge, { variant: 'subtle', color: row.original.is_halal ? 'success' : 'neutral' },
        () => row.original.is_halal ? 'Halal' : 'Non-Halal')
  },
  {
    accessorKey: 'type_mood',
    header: 'Mood',
    cell: ({ row }) => h(UBadge, { variant: 'outline', color: 'primary' }, () => row.original.type_mood)
  },
  {
    accessorKey: 'restaurants',
    header: 'Restoran',
    cell: ({ row }) => h('span', { class: 'text-sm text-muted' }, `${row.original.restaurants.length} restoran`)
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
  <UDashboardPanel id="eat-out">
    <template #header>
      <UDashboardNavbar title="Eat Out">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton label="Eat Out" color="primary" icon="i-lucide-plus" to="/eat-out/create" />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <!-- Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari makanan..."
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

          <USelect
            v-model="moodFilter"
            :items="[
              { label: 'Semua Mood', value: 'all' },
              { label: 'Comfort', value: 'comfort' },
              { label: 'Healthy', value: 'healthy' },
              { label: 'Spicy', value: 'spicy' },
              { label: 'Sweet', value: 'sweet' },
            ]"
            placeholder="Filter mood"
            class="min-w-32"
          />

          <USelect
            v-model="halalFilter"
            :items="[
              { label: 'Semua', value: 'all' },
              { label: 'Halal', value: 'halal' },
              { label: 'Non-Halal', value: 'non-halal' },
            ]"
            placeholder="Filter halal"
            class="min-w-28"
          />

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
        :data="eatOuts"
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
        :title="`Hapus ${selectedRow?.title}?`"
        :loading="confirmLoading"
        @confirm="onConfirmDelete"
        @cancel="selectedRow = null"
      />

      <!-- Bulk delete -->
      <ConfirmDelete
        v-model:open="confirmBulkOpen"
        :title="`Hapus ${table?.tableApi?.getFilteredSelectedRowModel().rows.length} eat out?`"
        description="Semua eat out yang dipilih akan dihapus secara permanen."
        :loading="confirmBulkLoading"
        @confirm="onConfirmBulkDelete"
      />
    </template>
  </UDashboardPanel>
</template>