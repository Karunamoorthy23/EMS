import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@services/axios'
import { queryKeys } from '@services/react-query'
import { getCookie, setCookie, deleteCookie } from '@utils/cookies'
import { parseJwt } from '@utils/helpers'
import { API_ENDPOINTS, ERROR_MESSAGES } from '@constants/constants'

export const useUser = () => {
  return useQuery({
    queryKey: queryKeys.auth.user,
    queryFn: async () => {
      const token = getCookie('auth_token')
      if (!token) return null
      
      const response = await apiClient.get(API_ENDPOINTS.USER_INFO)
      return response.data
    },
    enabled: !!getCookie('auth_token'),
    staleTime: Infinity,
  })
}

export const usePermissions = () => {
  return useQuery({
    queryKey: queryKeys.auth.permissions,
    queryFn: async () => {
      const response = await apiClient.get(API_ENDPOINTS.USER_INFO)
      return response.data.permissions || []
    },
    enabled: !!getCookie('auth_token'),
    staleTime: Infinity,
  })
}

export const useGoogleLogin = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (googleResponse) => {
      const payload = parseJwt(googleResponse.credential)
      
      if (!payload) {
        throw new Error('Invalid token payload')
      }
      
      const allowedDomain = import.meta.env.VITE_ALLOWED_DOMAIN || 'squareshift.co'
      if (allowedDomain && !payload.email.endsWith(`@${allowedDomain}`)) {
        throw new Error(ERROR_MESSAGES.UNAUTHORIZED_DOMAIN)
      }
      
      const response = await apiClient.post(
        API_ENDPOINTS.SSO_SUCCESS,
        { email: payload.email },
        {
          headers: {
            Authorization: `Bearer ${googleResponse.credential}`,
          },
        }
      )
      
      const { token: serviceToken } = response.data
      
      if (!serviceToken) {
        throw new Error('No service token returned from backend')
      }
      
      const servicePayload = parseJwt(serviceToken)
      
      setCookie('auth_token', serviceToken, 7)
      
      const userData = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        given_name: payload.given_name,
        family_name: payload.family_name,
        picture: payload.picture,
        email_verified: payload.email_verified,
        loginMethod: 'google_sso',
        loginTime: Date.now(),
        role: servicePayload.role,
      }
      
      localStorage.setItem('user_data', JSON.stringify(userData))
      localStorage.setItem('login_method', 'google_sso')
      
      return userData
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.user })
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.permissions })
    },
  })
}

export const useEmailLogin = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ email, password }) => {
      const response = await apiClient.post(API_ENDPOINTS.AUTH_LOGIN, {
        email,
        password,
      })
      
      const { token, user } = response.data
      
      if (!token || !user) {
        throw new Error('Invalid response from server')
      }
      
      setCookie('auth_token', token, 7)
      
      const userData = {
        ...user,
        loginMethod: 'email_password',
        loginTime: Date.now(),
      }
      
      localStorage.setItem('user_data', JSON.stringify(userData))
      localStorage.setItem('login_method', 'email_password')
      
      return userData
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.user })
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.permissions })
    },
  })
}

export const useLogout = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async () => {
      try {
        await apiClient.post(API_ENDPOINTS.AUTH_LOGOUT)
      } catch (error) {
        console.warn('Backend logout failed:', error)
      }
    },
    onSuccess: () => {
      deleteCookie('auth_token')
      localStorage.removeItem('user_data')
      localStorage.removeItem('login_method')
      localStorage.removeItem('auth_token')
      localStorage.removeItem('refresh_token')
      
      queryClient.clear()
    },
  })
}

export const useValidateToken = () => {
  return useQuery({
    queryKey: ['auth', 'validate'],
    queryFn: async () => {
      const token = getCookie('auth_token')
      if (!token) {
        throw new Error('No token found')
      }
      
      const response = await apiClient.get(API_ENDPOINTS.SSO_VALIDATE)
      return response.data
    },
    enabled: false,
  })
}
