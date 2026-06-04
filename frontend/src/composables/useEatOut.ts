import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface RestaurantMapping {
  id: number
  restaurant_uuid: string
  name: string
  address: string
  open_hours: string
  lat: number
  long: number
}

export interface EatOut {
  id: number
  eat_out_uuid: string
  title: string
  title_friendly: string
  description?: string
  category: string
  type_mood: string
  price: number
  rating: number
  image_url?: string
  is_halal: boolean
  is_near: boolean
  is_top_rating: boolean
  score_pedas: number
  score_gurih: number
  score_berkuah: number
  score_manis: number
  score_toleransi_aroma: number
  restaurants: { restaurant: RestaurantMapping }[]
}

export interface EatOutMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface EatOutQuery {
  page?: number
  limit?: number
  search?: string
  type_mood?: string
  is_halal?: boolean | string
  is_near?: boolean | string
  is_top_rating?: boolean | string
  category?: string
}

export interface CreateEatOutPayload {
  title: string
  title_friendly: string
  description?: string
  category: string
  type_mood: string
  price: number
  rating: number
  image?: File | null
  image_url?: string
  is_halal: boolean
  is_near: boolean
  is_top_rating: boolean
  score_pedas: number
  score_gurih: number
  score_berkuah: number
  score_manis: number
  score_toleransi_aroma: number
  restaurantIds?: string[]
}

export interface CreateRestaurantMappingPayload {
  name: string
  address: string
  open_hours: string
  lat: number
  long: number
}

const buildFormData = (payload: CreateEatOutPayload): FormData => {
  const formData = new FormData()
  const { image, restaurantIds, image_url, ...rest } = payload
  
  const plainRest = JSON.parse(JSON.stringify(rest))

  if (restaurantIds?.length) {
    restaurantIds.forEach(uuid => {
      console.log('appending restaurantIds:', uuid)
      formData.append('restaurantIds', uuid)
    })
  }

  Object.entries(plainRest).forEach(([key, value]) => {
    formData.append(key, String(value))
  })

  if (image) {
    formData.append('image', image)
  }

  return formData
}

export const useEatOut = () => {
  const eatOuts     = ref<EatOut[]>([])
  const restaurants = ref<RestaurantMapping[]>([])
  const meta        = ref<EatOutMeta>({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const isLoading   = ref(false)

  const fetchEatOuts = async (query?: EatOutQuery) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/eat-out', { params: query })
      eatOuts.value = data.data
      meta.value    = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchEatOutByUuid = async (uuid: string): Promise<EatOut> => {
    const { data } = await axiosInstance.get(`/eat-out/${uuid}`)
    return data.data
  }

  const fetchRestaurants = async () => {
    const { data } = await axiosInstance.get('/restaurants', { params: { limit: 1000 } })
    restaurants.value = data.data
  }

  const createEatOut = async (payload: CreateEatOutPayload) => {
    const { data } = await axiosInstance.post('/eat-out', buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const updateEatOut = async (uuid: string, payload: CreateEatOutPayload) => {
    const { data } = await axiosInstance.put(`/eat-out/${uuid}`, buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const deleteEatOut = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/eat-out/${uuid}`)
    return data
  }

  const createRestaurant = async (payload: CreateRestaurantMappingPayload) => {
    const { data } = await axiosInstance.post('/restaurants', payload)
    return data
  }

  const deleteRestaurant = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/restaurants/${uuid}`)
    return data
  }

  return {
    eatOuts,
    restaurants,
    meta,
    isLoading,
    fetchEatOuts,
    fetchEatOutByUuid,
    fetchRestaurants,
    createEatOut,
    updateEatOut,
    deleteEatOut,
    createRestaurant,
    deleteRestaurant,
  }
}