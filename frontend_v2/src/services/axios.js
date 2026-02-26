import axios from 'axios'
import { getCookie, setCookie } from '../utils/helpers.js'

const getBaseURL = () => {
  if (import.meta.env.VITE_BACKEND_BASE_URL) {
    return import.meta.env.VITE_BACKEND_BASE_URL
  }

  if (import.meta.env.VITE_APP_ENV === 'production') {
    return 'https://employee-app-475124303668.us-central1.run.app'
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname
    const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0'

    if (isLocalhost) {
      return 'http://localhost:8080'
    }

    return 'https://employee-app-475124303668.us-central1.run.app'
  }

  return 'https://employee-app-475124303668.us-central1.run.app'
}

export const apiClient = axios.create({
  baseURL: getBaseURL(),
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use(
  (config) => {
    const token = getCookie('auth_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const loginMethod = localStorage.getItem('login_method')

      if (loginMethod === 'google_sso') {
        clearAuthData()
        window.location.href = '/login'
        return Promise.reject(error)
      }

      if (loginMethod === 'email_password') {
        try {
          const response = await apiClient.post('/api/auth/refresh')
          const { token } = response.data
          
          if (token) {
            setCookie('auth_token', token, 7)
            return apiClient.request(error.config)
          }
        } catch (refreshError) {
          clearAuthData()
          window.location.href = '/login'
        }
      }
    }

    return Promise.reject(error)
  }
)

export const uploadFile = async (url, formData, onUploadProgress = null) => {
  return apiClient.post(url, formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    timeout: 120000,
    onUploadProgress
  })
}

const clearAuthData = () => {
  document.cookie = 'auth_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  localStorage.removeItem('user_data')
  localStorage.removeItem('login_method')
  localStorage.removeItem('auth_token')
  localStorage.removeItem('refresh_token')
}

export default apiClient
