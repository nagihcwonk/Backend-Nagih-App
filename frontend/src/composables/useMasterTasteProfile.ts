import { ref } from 'vue'
import axiosInstance from '@/libs/axios'

export interface MasterTasteProfile {
  id:              number
  master_uuid:     string
  name:            string
  description:     string | null
  spicy:           number
  savory:          number
  bear_fruit:      number
  sweet:           number
  strong_odor:     number
  tolerance:       number
  eatOuts: Array<{
    rank:        number
    match_score: number
    eatOut: {
      eat_out_uuid: string
      title:        string
      category:     string
      type_mood:    string
      restaurants:  any[]
    }
  }>
  is_active:       boolean
  source:          string
  created_at:      string
  updated_at:      string
}

export interface MasterTasteProfileMeta {
  total:      number
  page:       number
  limit:      number
  totalPages: number
}

export const useMasterTasteProfile = () => {
  const masters   = ref<MasterTasteProfile[]>([])
  const meta      = ref<MasterTasteProfileMeta>({ total: 0, page: 1, limit: 10, totalPages: 1 })
  const isLoading = ref(false)

  const fetchMasters = async (query?: {
    page?:   number
    limit?:  number
    search?: string
    source?: string
  }) => {
    isLoading.value = true
    try {
      const { data } = await axiosInstance.get('/master-taste-profile', { params: query })
      masters.value = data.data
      meta.value    = data.meta
    } finally {
      isLoading.value = false
    }
  }

  const fetchMasterByUuid = async (uuid: string): Promise<MasterTasteProfile> => {
    const { data } = await axiosInstance.get(`/master-taste-profile/${uuid}`)
    return data.data
  }

  const createMaster = async (payload: Partial<MasterTasteProfile>) => {
    const { data } = await axiosInstance.post('/master-taste-profile', payload)
    return data
  }

  const updateMaster = async (uuid: string, payload: Partial<MasterTasteProfile>) => {
    const { data } = await axiosInstance.put(`/master-taste-profile/${uuid}`, payload)
    return data
  }

  const deleteMaster = async (uuid: string) => {
    const { data } = await axiosInstance.delete(`/master-taste-profile/${uuid}`)
    return data
  }

  return {
    masters,
    meta,
    isLoading,
    fetchMasters,
    fetchMasterByUuid,
    createMaster,
    updateMaster,
    deleteMaster,
  }
}