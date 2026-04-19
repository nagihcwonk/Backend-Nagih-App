<script setup lang="ts">
import { useTemplateRef, h, ref, onMounted, watch, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { type Row } from '@tanstack/table-core'
import { useUser, type User } from '@/composables/useUser'
import { useRouter } from 'vue-router'
import ConfirmDelete from '@/components/base/ConfirmDelete.vue'

const UButton       = resolveComponent('UButton')
const UBadge        = resolveComponent('UBadge')
const UCheckbox     = resolveComponent('UCheckbox')
const UDropdownMenu = resolveComponent('UDropdownMenu')

const router = useRouter()
const toast  = useToast()
const table  = useTemplateRef('table')

const { users, meta, isLoading, fetchUsers, deleteUser, updateStatus } = useUser()

const search           = ref('')
const statusFilter     = ref('all')
const rowSelection     = ref({})
const columnVisibility = ref()
const currentPage      = ref(1)
const pageSize         = ref(10)

const confirmOpen    = ref(false)
const confirmLoading = ref(false)
const selectedRow    = ref<User | null>(null)

const confirmBulkOpen    = ref(false)
const confirmBulkLoading = ref(false)

const loadData = () => fetchUsers({
  page:   currentPage.value,
  limit:  pageSize.value,
  search: search.value || undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
})

onMounted(() => loadData())

watch([search, statusFilter], () => {
  currentPage.value = 1
  loadData()
})

watch(currentPage, () => loadData())

const onDeleteClick = (row: User) => {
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
    await deleteUser(selectedRow.value.user_uuid)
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
    await Promise.all(selectedRows.map(row => deleteUser(row.original.user_uuid)))
    toast.add({ title: 'Berhasil', description: `${selectedRows.length} user berhasil dihapus`, color: 'success' })
    confirmBulkOpen.value = false
    rowSelection.value = {}
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan saat hapus', color: 'error' })
  } finally {
    confirmBulkLoading.value = false
  }
}

const onUpdateStatus = async (uuid: string, status: string) => {
  try {
    await updateStatus(uuid, { status })
    toast.add({ title: 'Berhasil', description: `Status berhasil diubah ke ${status}`, color: 'success' })
    loadData()
  } catch {
    toast.add({ title: 'Gagal', description: 'Terjadi kesalahan', color: 'error' })
  }
}

function getRowItems(row: Row<User>) {
  return [
    { type: 'label', label: 'Aksi' },
    {
      label: 'Edit',
      icon: 'i-lucide-pencil',
      onSelect() { router.push(`/user/${row.original.user_uuid}/edit`) }
    },
    { type: 'separator' },
    {
      label: 'Set Active',
      icon: 'i-lucide-check-circle',
      disabled: row.original.status === 'active',
      onSelect() { onUpdateStatus(row.original.user_uuid, 'active') }
    },
    {
      label: 'Set Inactive',
      icon: 'i-lucide-pause-circle',
      disabled: row.original.status === 'inactive',
      onSelect() { onUpdateStatus(row.original.user_uuid, 'inactive') }
    },
    {
      label: 'Ban User',
      icon: 'i-lucide-ban',
      color: 'error',
      disabled: row.original.status === 'banned',
      onSelect() { onUpdateStatus(row.original.user_uuid, 'banned') }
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

const statusColorMap: Record<string, any> = {
  active:   'success',
  inactive: 'warning',
  banned:   'error',
}

const columns: TableColumn<User>[] = [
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
    header: 'User',
    cell: ({ row }) =>
      h('div', { class: 'flex items-center gap-3' }, [
        h('div', { class: 'size-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0' },
          h('span', { class: 'i-lucide-user size-4 text-primary' })
        ),
        h('div', [
          h('p', { class: 'font-medium text-highlighted' }, row.original.name),
          h('p', { class: 'text-xs text-muted' }, row.original.email),
        ])
      ])
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) =>
      h(UBadge, {
        color: statusColorMap[row.original.status] ?? 'neutral',
        variant: 'subtle',
        class: 'capitalize',
      }, () => row.original.status)
  },
  {
    accessorKey: 'provider',
    header: 'Provider',
    cell: ({ row }) =>
      h('span', { class: 'text-sm' }, row.original.provider ?? 'Email')
  },
  {
    accessorKey: 'is_on_boarded',
    header: 'Onboarding',
    cell: ({ row }) =>
      h(UBadge, {
        color: row.original.is_on_boarded ? 'success' : 'warning',
        variant: 'subtle',
      }, () => row.original.is_on_boarded ? 'Selesai' : 'Belum')
  },
  {
    accessorKey: 'created_at',
    header: 'Terdaftar',
    cell: ({ row }) =>
      h('span', { class: 'text-sm text-muted' },
        new Date(row.original.created_at).toLocaleDateString('id-ID')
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
</script>

<template>
  <UDashboardPanel id="user">
    <template #header>
      <UDashboardNavbar title="User">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="flex flex-wrap items-center justify-between gap-1.5 mb-4">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari user..."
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
            v-model="statusFilter"
            :items="[
              { label: 'Semua Status', value: 'all' },
              { label: 'Active', value: 'active' },
              { label: 'Inactive', value: 'inactive' },
              { label: 'Banned', value: 'banned' },
            ]"
            placeholder="Filter status"
            class="min-w-32"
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

      <UTable
        ref="table"
        v-model:row-selection="rowSelection"
        v-model:column-visibility="columnVisibility"
        :data="users"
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
        <div class="text-sm text-muted">Total {{ meta.total }} user</div>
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
        :title="`Hapus ${table?.tableApi?.getFilteredSelectedRowModel().rows.length} user?`"
        description="Semua user yang dipilih akan dihapus secara permanen."
        :loading="confirmBulkLoading"
        @confirm="onConfirmBulkDelete"
      />
    </template>
  </UDashboardPanel>
</template>