import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface Restaurant {
  id: number
  restaurant_uuid: string
  name: string
  address: string
  open_hours: string
  lat: number
  long: number
  google_maps_url?: string
  image_url?: string
  created_at: string
}

export interface RestaurantMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CreateRestaurantPayload {
  name: string
  address: string
  open_hours: string
  lat: number
  long: number
  google_maps_url?: string
  image?: File | null
}

const buildFormData = (payload: CreateRestaurantPayload): FormData => {
  const formData = new FormData()
  const { image, ...rest } = payload

  Object.entries(rest).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      formData.append(key, String(value))
    }
  })

  if (image) formData.append('image', image)

  return formData
}

export const useRestaurant = () => {
  const restaurants = ref<Restaurant[]>([])
  const meta        = ref<RestaurantMeta>({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const isLoading   = ref(false)

  const fetchRestaurants = async (query?: { page?: number; limit?: number; search?: string }) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/restaurants', { params: query })
      restaurants.value = data.data
      meta.value        = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchRestaurantByUuid = async (uuid: string): Promise<Restaurant> => {
    const { data } = await axiosInstance.get(`/restaurants/${uuid}`)
    return data.data
  }

  const createRestaurant = async (payload: CreateRestaurantPayload) => {
    const { data } = await axiosInstance.post('/restaurants', buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const updateRestaurant = async (uuid: string, payload: CreateRestaurantPayload) => {
    const { data } = await axiosInstance.put(`/restaurants/${uuid}`, buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const deleteRestaurant = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/restaurants/${uuid}`)
    return data
  }

  return {
    restaurants,
    meta,
    isLoading,
    fetchRestaurants,
    fetchRestaurantByUuid,
    createRestaurant,
    updateRestaurant,
    deleteRestaurant,
  }
}