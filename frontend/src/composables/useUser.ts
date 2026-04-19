import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface User {
  id: number
  user_uuid: string
  email: string
  name: string
  status: string
  provider?: string
  is_on_boarded: boolean
  created_at: string
  deleted_at?: string | null
}

export interface UserMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface UpdateUserPayload {
  name?: string
  email?: string
  status?: string
}

export interface UpdateStatusPayload {
  status: string
}

export interface ChangePasswordPayload {
  old_password: string
  new_password: string
  confirm_password: string
}

export const useUser = () => {
  const users    = ref<User[]>([])
  const meta     = ref<UserMeta>({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const isLoading = ref(false)

  const fetchUsers = async (query?: { page?: number; limit?: number; search?: string; status?: string }) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/users', { params: query })
      users.value = data.data
      meta.value  = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchUserByUuid = async (uuid: string): Promise<User> => {
    const { data } = await axiosInstance.get(`/users/${uuid}`)
    return data.data
  }

  const updateUser = async (uuid: string, payload: UpdateUserPayload) => {
    const { data } = await axiosInstance.put(`/users/${uuid}`, payload)
    return data
  }

  const updateStatus = async (uuid: string, payload: UpdateStatusPayload) => {
    const { data } = await axiosInstance.patch(`/users/${uuid}/status`, payload)
    return data
  }

  const deleteUser = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/users/${uuid}`)
    return data
  }

  const changePassword = async (payload: ChangePasswordPayload) => {
    const { data } = await axiosInstance.patch('/users/me/change-password', payload)
    return data
  }

  return {
    users,
    meta,
    isLoading,
    fetchUsers,
    fetchUserByUuid,
    updateUser,
    updateStatus,
    deleteUser,
    changePassword,
  }
}