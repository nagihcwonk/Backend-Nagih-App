<script setup lang="ts">
import { h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { useMasterTasteProfile, type MasterTasteProfile } from '@/composables/useMasterTasteProfile'
import { useRouter } from 'vue-router'
import ConfirmDelete from '@/components/base/ConfirmDelete.vue'

const UButton       = resolveComponent('UButton')
const UBadge        = resolveComponent('UBadge')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const { masters, meta, isLoading, fetchMasters, deleteMaster } = useMasterTasteProfile()

const search           = ref('')
const sourceFilter     = ref('all')
const currentPage      = ref(1)
const pageSize         = ref(10)
const confirmOpen      = ref(false)
const confirmLoading   = ref(false)
const selectedRow      = ref<MasterTasteProfile | null>(null)

const loadData = () => fetchMasters({
  page:   currentPage.value,
  limit:  pageSize.value,
  search: search.value || undefined,
  source: sourceFilter.value !== 'all' ? sourceFilter.value : undefined,
})

onMounted(() => loadData())
watch([search, sourceFilter], () => { currentPage.value = 1; loadData() })
watch(currentPage, () => loadData())

const onDeleteClick = (row: MasterTasteProfile) => {
  selectedRow.value = row
  confirmOpen.value = true
}

const onConfirmDelete = async () => {
  if (!selectedRow.value) return
  confirmLoading.value = true
  try {
    await deleteMaster(selectedRow.value.master_uuid)
    toast.add({ title: 'Berhasil', description: 'Master taste profile berhasil dihapus', color: 'success' })
    confirmOpen.value = false
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan', color: 'error' })
  } finally {
    confirmLoading.value = false
  }
}

const scoreBar = (val: number) => {
  const pct   = (val / 10) * 100
  const color = val >= 8 ? '#ef4444' : val >= 5 ? '#f97316' : '#22c55e'
  return h('div', { class: 'flex items-center gap-2' }, [
    h('div', { class: 'flex-1 bg-default rounded-full h-1.5' }, [
      h('div', {
        class: 'h-1.5 rounded-full',
        style: { width: `${pct}%`, backgroundColor: color },
      })
    ]),
    h('span', { class: 'text-xs text-muted w-6 text-right' }, val),
  ])
}

function getRowItems(row: MasterTasteProfile) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon:  'i-lucide-pencil',
      onSelect() { router.push(`/taste-profile/${row.master_uuid}/edit`) }
    },
    { type: 'separator' },
    {
      label: 'Hapus',
      icon:  'i-lucide-trash',
      color: 'error',
      onSelect() { onDeleteClick(row) }
    },
  ]
}

const columns: TableColumn<MasterTasteProfile>[] = [
  {
    accessorKey: 'name',
    header:      'Nama Profil',
    cell: ({ row }) =>
      h('div', [
        h('p', { class: 'font-medium text-highlighted' }, row.original.name),
        h('p', { class: 'text-xs text-muted' }, row.original.description ?? '-'),
      ])
  },
  {
    accessorKey: 'source',
    header:      'Sumber',
    cell: ({ row }) =>
      h(UBadge, {
        color:   row.original.source === 'ai_generated' ? 'primary' : 'neutral',
        variant: 'subtle',
        size:    'sm',
      }, () => row.original.source === 'ai_generated' ? 'AI Generate' : 'Manual')
  },
  {
    accessorKey: 'spicy',
    header:      'Pedas',
    cell: ({ row }) => scoreBar(row.original.spicy),
  },
  {
    accessorKey: 'savory',
    header:      'Gurih',
    cell: ({ row }) => scoreBar(row.original.savory),
  },
  {
    accessorKey: 'sweet',
    header:      'Manis',
    cell: ({ row }) => scoreBar(row.original.sweet),
  },
  {
    accessorKey: 'is_active',
    header:      'Status',
    cell: ({ row }) =>
      h(UBadge, {
        color:   row.original.is_active ? 'success' : 'neutral',
        variant: 'subtle',
      }, () => row.original.is_active ? 'Aktif' : 'Nonaktif')
  },
  {
    accessorKey: 'eatOuts',
    header: 'Rekomendasi',
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted' },
        `${row.original.eatOuts?.length ?? 0} makanan`
      )
  },
  {
    id:   'actions',
    cell: ({ row }) =>
      h('div', { class: 'flex justify-end' },
        h(UDropdownMenu, {
          content: { align: 'end' },
          items:   getRowItems(row.original),
        }, () =>
          h(UButton, { icon: 'i-lucide-ellipsis-vertical', color: 'neutral', variant: 'ghost' })
        )
      )
  },
]
</script>

<template>
  <UDashboardPanel id="taste-profile">
    <template #header>
      <UDashboardNavbar title="Master Taste Profile">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #right>
          <UButton
            label="Tambah"
            color="primary"
            icon="i-lucide-plus"
            to="/taste-profile/create"
          />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari profil..."
          class="max-w-sm"
        />
        <USelect
          v-model="sourceFilter"
          :items="[
            { label: 'Semua Sumber', value: 'all' },
            { label: 'Manual',       value: 'manual' },
            { label: 'AI Generate',  value: 'ai_generated' },
          ]"
          class="min-w-36"
        />
      </div>

      <UTable
        :data="masters"
        :columns="columns"
        :loading="isLoading"
        class="shrink-0"
        :ui="{
          base:  'table-fixed border-separate border-spacing-0',
          thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
          tbody: '[&>tr]:last:[&>td]:border-b-0',
          th:    'py-2 first:rounded-l-lg last:rounded-r-lg border-y border-default first:border-l last:border-r',
          td:    'border-b border-default',
        }"
      />

      <div class="flex items-center justify-between gap-3 border-t border-default pt-4 mt-auto">
        <div class="text-sm text-muted">Total {{ meta.total }} profil</div>
        <UPagination
          v-model:page="currentPage"
          :items-per-page="pageSize"
          :total="meta.total"
        />
      </div>

      <ConfirmDelete
        v-model:open="confirmOpen"
        :title="`Hapus ${selectedRow?.name}?`"
        :loading="confirmLoading"
        @confirm="onConfirmDelete"
        @cancel="selectedRow = null"
      />
    </template>
  </UDashboardPanel>
</template>