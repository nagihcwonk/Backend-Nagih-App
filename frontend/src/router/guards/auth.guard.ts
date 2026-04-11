// src/router/guards/auth.guard.ts
import type { RouteLocationNormalized } from 'vue-router'

const publicRoutes = ['/login', '/register']

export const authGuard = (
  to: RouteLocationNormalized,
  _from: RouteLocationNormalized,
) => {
  const token = localStorage.getItem('access_token')

  if (!token && !publicRoutes.includes(to.path)) {
    return '/login'
  }

  if (token && publicRoutes.includes(to.path)) {
    return '/'
  }

  return true
}