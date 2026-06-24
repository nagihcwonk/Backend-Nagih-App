<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent, computed, nextTick } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useRestaurant, type Restaurant, type GeneratedRestaurantPreview } from '@/composables/useRestaurant'
import { useRouter } from 'vue-router'
import ConfirmDelete from '@/components/base/ConfirmDelete.vue'

const UButton       = resolveComponent('UButton')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const {
  restaurants,
  meta,
  isLoading,
  generatorQuota,
  fetchRestaurants,
  deleteRestaurant,
  fetchGeneratorQuota,
  previewGeneratedRestaurants,
  insertGeneratedRestaurants,
} = useRestaurant()

const baseUrl          = import.meta.env.VITE_API_BASE_URL.replace('/api/v1', '')
const search           = ref('')
const generateTextQuery = ref('')
const rowSelection     = ref({})
const columnVisibility = ref()
const currentPage      = ref(1)
const pageSize         = ref(10)
const generatedRestaurants = ref<GeneratedRestaurantPreview[]>([])
const isGeneratingPreview = ref(false)
const isSavingAllGenerated = ref(false)
const savingGeneratedIds = ref<string[]>([])
const generateModalOpen = ref(false)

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

const hasGeneratedResults = computed(() => generatedRestaurants.value.length > 0)

const isPreviewQuotaFinished = computed(() => {
  return generatorQuota.value !== null && generatorQuota.value.remaining <= 0
})

const onDeleteClick = (row: Restaurant) => {
  selectedRow.value = row
  confirmOpen.value = true
}

const onBulkDeleteClick = () => {
  confirmBulkOpen.value = true
}

const openGenerateModal = async () => {
  generateModalOpen.value = true

  try {
    await fetchGeneratorQuota()
  } catch {
    toast.add({
      title: 'Gagal mengambil quota',
      description: 'Quota generate preview belum bisa ditampilkan',
      color: 'warning'
    })
  }

  await nextTick()
  const input = document.getElementById('restaurant-generate-input') as HTMLInputElement | null
  input?.focus()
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

const isGeneratedSaving = (googlePlaceId: string) => savingGeneratedIds.value.includes(googlePlaceId)

const setGeneratedSaving = (googlePlaceId: string, saving: boolean) => {
  if (saving) {
    if (!savingGeneratedIds.value.includes(googlePlaceId)) {
      savingGeneratedIds.value = [...savingGeneratedIds.value, googlePlaceId]
    }
    return
  }

  savingGeneratedIds.value = savingGeneratedIds.value.filter(id => id !== googlePlaceId)
}

const removeGeneratedItems = (googlePlaceIds: string[]) => {
  generatedRestaurants.value = generatedRestaurants.value.filter(
    item => !googlePlaceIds.includes(item.google_place_id)
  )
}

const onGeneratePreview = async () => {
  if (!generateTextQuery.value.trim()) {
    toast.add({ title: 'Text query wajib diisi', description: 'Contoh: KFC Grand Indonesia', color: 'warning' })
    return
  }

  isGeneratingPreview.value = true
  try {
    const data = await previewGeneratedRestaurants({ textQuery: generateTextQuery.value.trim() })
    generatedRestaurants.value = data
    toast.add({
      title: 'Preview berhasil dibuat',
      description: `${data.length} restoran ditemukan dari Google Places`,
      color: 'success'
    })
  } catch (error: any) {
    const responseData = error?.response?.data

    if (responseData?.quota) {
      generatorQuota.value = responseData.quota
    }

    toast.add({
      title: 'Gagal generate preview',
      description: responseData?.message ?? 'Terjadi kesalahan saat mengambil data Google Places',
      color: 'error'
    })
  } finally {
    isGeneratingPreview.value = false
  }
}

const onInsertGeneratedItem = async (item: GeneratedRestaurantPreview) => {
  setGeneratedSaving(item.google_place_id, true)
  try {
    await insertGeneratedRestaurants([item])
    toast.add({
      title: 'Berhasil disimpan',
      description: `${item.name} berhasil masuk ke database restaurant`,
      color: 'success'
    })
    removeGeneratedItems([item.google_place_id])
    loadData()
  } catch (error: any) {
    toast.add({
      title: 'Gagal simpan restaurant',
      description: error?.response?.data?.message ?? 'Terjadi kesalahan saat menyimpan restaurant',
      color: 'error'
    })
  } finally {
    setGeneratedSaving(item.google_place_id, false)
  }
}

const onInsertAllGenerated = async () => {
  if (!generatedRestaurants.value.length) return

  isSavingAllGenerated.value = true
  try {
    const items = [...generatedRestaurants.value]
    await insertGeneratedRestaurants(items)
    toast.add({
      title: 'Semua preview berhasil disimpan',
      description: `${items.length} restaurant berhasil dimasukkan ke database`,
      color: 'success'
    })
    generatedRestaurants.value = []
    loadData()
  } catch (error: any) {
    toast.add({
      title: 'Gagal simpan semua preview',
      description: error?.response?.data?.message ?? 'Terjadi kesalahan saat menyimpan semua data',
      color: 'error'
    })
  } finally {
    isSavingAllGenerated.value = false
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
          <div class="flex items-center gap-2">
            <UButton
              label="Generate Restaurant"
              color="neutral"
              variant="outline"
              icon="i-lucide-sparkles"
              @click="openGenerateModal"
            />
            <UButton label="Restoran" color="primary" icon="i-lucide-plus" to="/restaurant/create" />
          </div>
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

      <UModal v-model:open="generateModalOpen" :ui="{ content: 'sm:max-w-4xl' }">
        <template #content>
          <div class="p-6 space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-lg font-semibold text-highlighted">Generate Restaurant Dari Google Places</h3>
                <p class="text-sm text-muted">Masukkan `textQuery` seperti `KFC Grand Indonesia`, tampilkan preview dulu, lalu simpan ke database.</p>
              </div>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                @click="generateModalOpen = false"
              />
            </div>

            <div
              v-if="generatorQuota"
              class="rounded-lg border border-default bg-elevated/40 px-4 py-3 text-sm"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-muted">
                  Sisa generate preview hari ini:
                  <strong class="text-highlighted">
                    {{ generatorQuota.remaining }}/{{ generatorQuota.limit }}
                  </strong>
                </span>
                <span class="text-xs text-muted">
                  Reset {{ generatorQuota.reset_at }} · {{ generatorQuota.timezone }}
                </span>
              </div>
            </div>

            <div class="flex flex-col gap-3 lg:flex-row lg:items-end">
              <UFormField label="Text Query" class="flex-1">
                <UInput
                  id="restaurant-generate-input"
                  v-model="generateTextQuery"
                  icon="i-lucide-search"
                  placeholder="Contoh: KFC Grand Indonesia"
                  class="w-full"
                  @keydown.enter.prevent="onGeneratePreview"
                />
              </UFormField>

              <UButton
                label="Generate Preview"
                icon="i-lucide-sparkles"
                :loading="isGeneratingPreview"
                :disabled="isPreviewQuotaFinished"
                @click="onGeneratePreview"
              />
            </div>

            <div
              v-if="isPreviewQuotaFinished"
              class="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error"
            >
              Limit generate preview hari ini sudah habis. Coba lagi besok setelah reset.
            </div>

            <div v-if="hasGeneratedResults" class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="text-sm text-muted">
                  {{ generatedRestaurants.length }} hasil preview dari Google Places
                </div>
                <UButton
                  label="Simpan Semua"
                  icon="i-lucide-database"
                  color="primary"
                  variant="soft"
                  :loading="isSavingAllGenerated"
                  @click="onInsertAllGenerated"
                />
              </div>

              <div class="grid max-h-[60vh] gap-3 overflow-y-auto pr-1">
                <div
                  v-for="item in generatedRestaurants"
                  :key="item.google_place_id"
                  class="rounded-xl border border-default p-4"
                >
                  <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div class="flex min-w-0 items-start gap-3">
                      <img
                        v-if="item.image_url"
                        :src="item.image_url.startsWith('/uploads') ? `${baseUrl}${item.image_url}` : item.image_url"
                        :alt="item.name"
                        class="size-20 rounded-xl object-cover shrink-0"
                      />
                      <div
                        v-else
                        class="size-20 rounded-xl bg-primary/10 flex items-center justify-center shrink-0"
                      >
                        <span class="i-lucide-store size-7 text-primary" />
                      </div>

                      <div class="min-w-0 space-y-2">
                        <div>
                          <p class="font-medium text-highlighted">{{ item.name }}</p>
                          <p class="text-sm text-muted">{{ item.address }}</p>
                        </div>

                        <div class="flex flex-wrap gap-2 text-xs text-muted">
                          <span class="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-1">
                            <span class="i-lucide-clock size-3.5" />
                            {{ item.open_hours }}
                          </span>
                          <span class="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-1">
                            <span class="i-lucide-star size-3.5" />
                            {{ item.rating || 0 }}
                          </span>
                          <span class="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-1 font-mono">
                            {{ item.lat }}, {{ item.long }}
                          </span>
                        </div>

                        <div v-if="item.types?.length" class="flex flex-wrap gap-1.5">
                          <UBadge
                            v-for="type in item.types"
                            :key="`${item.google_place_id}-${type}`"
                            :label="type"
                            color="neutral"
                            variant="subtle"
                          />
                        </div>

                        <a
                          v-if="item.google_maps_url"
                          :href="item.google_maps_url"
                          target="_blank"
                          class="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                        >
                          <span class="i-lucide-map-pin size-4" />
                          Buka Maps
                        </a>
                      </div>
                    </div>

                    <div class="flex shrink-0 items-center gap-2">
                      <UButton
                        label="Simpan"
                        icon="i-lucide-database"
                        color="primary"
                        :loading="isGeneratedSaving(item.google_place_id)"
                        @click="onInsertGeneratedItem(item)"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
