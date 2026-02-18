import { useUser, useLogout as useLogoutMutation } from '@services/auth'
import { getCookie } from '@utils/cookies'
import { useNavigate } from 'react-router-dom'

export const useAuth = () => {
  const { data: user, isLoading, error } = useUser()
  const logoutMutation = useLogoutMutation()
  const navigate = useNavigate()

  const isAuthenticated = () => {
    return !!getCookie('auth_token') && !!user
  }

  const logout = async () => {
    await logoutMutation.mutateAsync()
    navigate('/login')
  }

  return {
    user,
    isLoading,
    error,
    isAuthenticated,
    logout,
  }
}
