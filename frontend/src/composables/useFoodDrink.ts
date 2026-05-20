import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface FoodDrink {
  id: number
  food_drink_uuid: string
  title: string
  image_url?: string
  created_at: string
}

export interface CreateFoodDrinkPayload {
  title: string
  image?: File | null
}

const buildFormData = (payload: CreateFoodDrinkPayload): FormData => {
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

export const useFoodDrink = () => {
  const foodDrinks = ref<FoodDrink[]>([])
  const isLoading  = ref(false)

  const fetchFoodDrinks = async () => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/food-drinks')
      foodDrinks.value = data.data
    } finally {
      isLoading.value = false
    }
  }

  const fetchFoodDrinkByUuid = async (uuid: string): Promise<FoodDrink> => {
    const { data } = await axiosInstance.get(`/food-drinks/${uuid}`)
    return data.data
  }

  const createFoodDrink = async (payload: CreateFoodDrinkPayload) => {
    const { data } = await axiosInstance.post('/food-drinks', buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const updateFoodDrink = async (uuid: string, payload: CreateFoodDrinkPayload) => {
    const { data } = await axiosInstance.put(`/food-drinks/${uuid}`, buildFormData(payload), {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return data
  }

  const deleteFoodDrink = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/food-drinks/${uuid}`)
    return data
  }

  return {
    foodDrinks,
    isLoading,
    fetchFoodDrinks,
    fetchFoodDrinkByUuid,
    createFoodDrink,
    updateFoodDrink,
    deleteFoodDrink,
  }
}