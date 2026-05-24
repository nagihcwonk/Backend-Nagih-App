import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface MasterRecipe {
  id:          number
  recipe_uuid: string
  title:       string
  category:    Record<string, any>
  description: string
  image_url:   string | null
  meta:        Record<string, any>
  ingredients: any[]
  steps:       any[]
  flavour:     Record<string, any>
  rating:      number
  source:      string
  created_at:  string
  updated_at:  string
  deleted_at:  string | null
}

export interface UserRecipe {
  id:              number
  recipe_uuid:     string
  user_id:         number
  session_id:      string
  request_message: string
  recipes:         any[]
  created_at:      string
  user: {
    id:        number
    user_uuid: string
    name:      string
    email:     string
  }
}

export interface RecipeMeta {
  total:      number
  page:       number
  limit:      number
  totalPages: number
}

export interface MasterRecipeQuery {
  page?:   number
  limit?:  number
  search?: string
}

export interface UserRecipeQuery {
  page?:    number
  limit?:   number
  search?:  string
  user_id?: number
}

export interface CreateMasterRecipePayload {
  title:        string
  category?:    Record<string, any>
  description?: string
  image_url?:   string
  meta?:        Record<string, any>
  ingredients?: any[]
  steps?:       any[]
  flavour?:     Record<string, any>
  rating?:      number
  source?:      string
}

export const useMasterRecipe = () => {
  const masterRecipes = ref<MasterRecipe[]>([])
  const userRecipes   = ref<UserRecipe[]>([])
  const meta          = ref<RecipeMeta>({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const isLoading     = ref(false)

  // ==================== MASTER RECIPE ====================

  const fetchMasterRecipes = async (query?: MasterRecipeQuery) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/master-recipes', { params: query })
      masterRecipes.value = data.data
      meta.value          = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchMasterRecipeByUuid = async (uuid: string): Promise<MasterRecipe> => {
    const { data } = await axiosInstance.get(`/master-recipes/${uuid}`)
    return data.data
  }

  const createMasterRecipe = async (payload: CreateMasterRecipePayload | FormData) => {
    const isFormData = payload instanceof FormData
    const { data } = await axiosInstance.post('/master-recipes', payload, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
    })
    return data
  }

  const updateMasterRecipe = async (uuid: string, payload: CreateMasterRecipePayload | FormData) => {
    const isFormData = payload instanceof FormData
    const { data } = await axiosInstance.put(`/master-recipes/${uuid}`, payload, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
    })
    return data
  }

  const deleteMasterRecipe = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/master-recipes/${uuid}`)
    return data
  }

  // ==================== USER RECIPE ====================

  const fetchUserRecipes = async (query?: UserRecipeQuery) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/master-recipes/user-recipes/list', { params: query })
      userRecipes.value = data.data
      meta.value        = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchUserRecipeByUuid = async (uuid: string): Promise<UserRecipe> => {
    const { data } = await axiosInstance.get(`/master-recipes/user-recipes/${uuid}`)
    return data.data
  }

  return {
    masterRecipes,
    userRecipes,
    meta,
    isLoading,
    fetchMasterRecipes,
    fetchMasterRecipeByUuid,
    createMasterRecipe,
    updateMasterRecipe,
    deleteMasterRecipe,
    fetchUserRecipes,
    fetchUserRecipeByUuid,
  }
}