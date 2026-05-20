<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useFoodDrink, type FoodDrink } from '@/composables/useFoodDrink'
import { useRouter } from 'vue-router'
import ConfirmDelete from '@/components/base/ConfirmDelete.vue'

const UButton       = resolveComponent('UButton')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')


const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const { foodDrinks, isLoading, fetchFoodDrinks, deleteFoodDrink } = useFoodDrink()

const baseUrl          = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')
const rowSelection     = ref({})
const columnVisibility = ref()

const confirmOpen    = ref(false)
const confirmLoading = ref(false)
const selectedRow    = ref<FoodDrink | null>(null)

const confirmBulkOpen    = ref(false)
const confirmBulkLoading = ref(false)

const isDownloadingImg = ref(false)

onMounted(() => fetchFoodDrinks())

const onDeleteClick = (row: FoodDrink) => {
  selectedRow.value = row
  confirmOpen.value = true
}

const onConfirmDelete = async () => {
  if (!selectedRow.value) return
  confirmLoading.value = true
  try {
    await deleteFoodDrink(selectedRow.value.food_drink_uuid)
    toast.add({ title: 'Berhasil', description: `${selectedRow.value.title} berhasil dihapus`, color: 'success' })
    confirmOpen.value = false
    fetchFoodDrinks()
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
    await Promise.all(selectedRows.map((row: Row<FoodDrink>) => deleteFoodDrink(row.original.food_drink_uuid)))
    toast.add({ title: 'Berhasil', description: `${selectedRows.length} item berhasil dihapus`, color: 'success' })
    confirmBulkOpen.value = false
    rowSelection.value = {}
    fetchFoodDrinks()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat hapus', color: 'error' })
  } finally {
    confirmBulkLoading.value = false
  }
}

function getRowItems(row: Row<FoodDrink>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon: 'i-lucide-pencil',
      onSelect() { router.push(`/food-and-drink/${row.original.food_drink_uuid}/edit`) }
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

const columns: TableColumn<FoodDrink>[] = [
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
    header: 'Food & Drink',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-3' }, [
        row.original.image_url
          ? h('img', {
              src: `${baseUrl}${row.original.image_url}`,
              class: 'size-10 rounded-lg object-cover shrink-0',
              alt: row.original.title
            })
          : h('div', { class: 'size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0' },
              h('span', { class: 'i-lucide-utensils size-4 text-primary' })
            ),
        h('p', { class: 'font-medium text-highlighted' }, row.original.title)
      ])
  },
  {
    accessorKey: 'created_at',
    header: 'Dibuat',
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted' },
        new Date(row.original.created_at).toLocaleDateString('id-ID', {
          day: 'numeric', month: 'long', year: 'numeric'
        })
      )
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

// Export CSV
const onExportCsv = () => {
  const headers = ['No', 'Judul', 'Image URL', 'Dibuat']
  const rows = foodDrinks.value.map((item, index) => [
    index + 1,
    item.title,
    item.image_url ? `${baseUrl}${item.image_url}` : '',
    new Date(item.created_at).toLocaleDateString('id-ID'),
  ])

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${cell}"`).join(','))
    .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href     = url
  link.download = `food-and-drink-${Date.now()}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

// Download all images as zip
const onDownloadAllImages = async () => {
  const items = foodDrinks.value.filter(item => item.image_url)
  if (!items.length) {
    toast.add({ title: 'Tidak ada gambar', description: 'Tidak ada item dengan gambar', color: 'warning' })
    return
  }

  isDownloadingImg.value = true
  try {
    const JSZip = (await import('jszip')).default
    const zip   = new JSZip()

    await Promise.all(
      items.map(async (item) => {
        const url      = `${baseUrl}${item.image_url}`
        const response = await fetch(url)
        const blob     = await response.blob()
        const ext      = item.image_url!.split('.').pop()
        const filename = `${item.title.replace(/[^a-z0-9]/gi, '_')}.${ext}`
        zip.file(filename, blob)
      })
    )

    const zipBlob = await zip.generateAsync({ type: 'blob' })
    const url     = URL.createObjectURL(zipBlob)
    const link    = document.createElement('a')
    link.href     = url
    link.download = `food-and-drink-images-${Date.now()}.zip`
    link.click()
    URL.revokeObjectURL(url)

    toast.add({ title: 'Berhasil', description: `${items.length} gambar berhasil didownload`, color: 'success' })
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat download', color: 'error' })
  } finally {
    isDownloadingImg.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="food-and-drink">
    <template #header>
      <UDashboardNavbar title="Food & Drink">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <div class="flex items-center gap-2">
            <UButton
              label="Export CSV"
              color="neutral"
              variant="outline"
              icon="i-lucide-file-spreadsheet"
              @click="onExportCsv"
            />
            <UButton
              label="Download Gambar"
              color="neutral"
              variant="outline"
              icon="i-lucide-image-down"
              :loading="isDownloadingImg"
              @click="onDownloadAllImages"
            />
            <UButton label="Tambah" color="primary" icon="i-lucide-plus" to="/food-and-drink/create" />
          </div>
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <p class="text-sm text-muted">Total {{ foodDrinks.length }} item</p>

        <div class="flex items-center gap-1.5">
          <UButton
            v-if="table?.tableApi?.getFilteredSelectedRowModel().rows.length"
            label="Hapus"
            color="error"
            variant="subtle"
            icon="i-lucide-trash"
            @click="confirmBulkOpen = true"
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
        :data="foodDrinks"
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
          Total {{ foodDrinks.length }} data
        </div>
      </div>

      <ConfirmDelete
        v-model:open="confirmOpen"
        :title="`Hapus ${selectedRow?.title}?`"
        :loading="confirmLoading"
        @confirm="onConfirmDelete"
        @cancel="selectedRow = null"
      />

      <ConfirmDelete
        v-model:open="confirmBulkOpen"
        :title="`Hapus ${table?.tableApi?.getFilteredSelectedRowModel().rows.length} item?`"
        description="Semua item yang dipilih akan dihapus secara permanen."
        :loading="confirmBulkLoading"
        @confirm="onConfirmBulkDelete"
      />
    </template>
  </UDashboardPanel>
</template>