// composables/useAuth.ts
import axiosInstance from '@/libs/axios'
import { useRouter } from 'vue-router'

export interface LoginPayload {
  email: string
  name: string
  password: string
}

export const useAuth = () => {
  const router = useRouter()

  const login = async (payload: LoginPayload) => {
    try {
      const { data } = await axiosInstance.post('/auth/login', payload)
  
      localStorage.setItem('access_token', data.data.access_token)
      localStorage.setItem('refresh_token', data.data.refresh_token)
      localStorage.setItem('user', JSON.stringify(data.data.user))
  
      router.push('/')
    } catch (error: any) {
      // Jangan handle di sini, lempar ke caller (login.vue)
      throw error
    }
  }

  const logout = async () => {
    try {
      await axiosInstance.post('/auth/logout')
    } catch (error) {
      console.warn('Logout request failed:', error)
    } finally {
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
  }

  return { login, logout }
}