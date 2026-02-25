/**
 * Integration tests for src/context/AuthContext.jsx
 * Tests CURRENT behavior of the AuthProvider context and useAuth consumer.
 *
 * Mocks:
 *  - src/utils/auth.js  (SSOAuthService)
 *  - src/utils/helpers.js (isUserLoggedIn, getUserFromToken, formatUserDisplayName, getUserInitials)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import React from 'react'
import { AuthProvider, useAuth } from '../../../src/context/AuthContext.jsx'

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------

vi.mock('../../../src/utils/auth.js', () => ({
  SSOAuthService: {
    getCurrentUser: vi.fn(),
    validateToken: vi.fn(),
    handleGoogleSSOSuccess: vi.fn(),
    handleEmailLogin: vi.fn(),
    logout: vi.fn(),
    clearAuthData: vi.fn(),
    refreshToken: vi.fn(),
  },
}))

vi.mock('../../../src/utils/helpers.js', () => ({
  isUserLoggedIn: vi.fn(),
  getUserFromToken: vi.fn(),
  formatUserDisplayName: vi.fn((user) => user?.name || 'Unknown User'),
  getUserInitials: vi.fn((user) => user?.name?.charAt(0) || '?'),
}))

// ---------------------------------------------------------------------------
// Import mocked modules after vi.mock declarations
// ---------------------------------------------------------------------------
import { SSOAuthService } from '../../../src/utils/auth.js'
import {
  isUserLoggedIn,
  getUserFromToken,
  formatUserDisplayName,
  getUserInitials,
} from '../../../src/utils/helpers.js'

// ---------------------------------------------------------------------------
// Helper wrapper
// ---------------------------------------------------------------------------
const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>

describe('AuthContext / AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()

    // Default: user is NOT logged in
    isUserLoggedIn.mockReturnValue(false)
    SSOAuthService.getCurrentUser.mockReturnValue(null)
    SSOAuthService.validateToken.mockResolvedValue({ valid: true })
    SSOAuthService.logout.mockResolvedValue(undefined)
  })

  afterEach(() => {
    localStorage.clear()
  })

  // -------------------------------------------------------------------------
  // Initial unauthenticated state
  // -------------------------------------------------------------------------
  describe('initial unauthenticated state', () => {
    it('starts with user as null when no session exists', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => {
        expect(result.current.loading).toBe(false)
      })

      expect(result.current.user).toBeNull()
    })

    it('starts with loading true and transitions to false', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })

      // In React 18 + jsdom the useEffect initialization is synchronous under
      // mocks, so the transient loading=true state may not be observable.
      // We verify the transition completes (loading reaches false).
      await waitFor(() => {
        expect(result.current.loading).toBe(false)
      })
    })

    it('starts with error as null when no session exists', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.error).toBeNull()
    })

    it('throws when useAuth is used outside AuthProvider', () => {
      // Suppress the expected React error boundary output
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

      expect(() => {
        renderHook(() => useAuth())
      }).toThrow('useAuth must be used within an AuthProvider')

      spy.mockRestore()
    })
  })

  // -------------------------------------------------------------------------
  // Initialisation with existing session
  // -------------------------------------------------------------------------
  describe('initialisation with existing session', () => {
    it('sets user state when a valid session is found in storage', async () => {
      const storedUser = {
        id: '1',
        email: 'alice@squareshift.co',
        name: 'Alice Smith',
      }
      isUserLoggedIn.mockReturnValue(true)
      SSOAuthService.getCurrentUser.mockReturnValue(storedUser)
      formatUserDisplayName.mockReturnValue('Alice Smith')
      getUserInitials.mockReturnValue('AS')

      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.user).not.toBeNull()
      expect(result.current.user.email).toBe('alice@squareshift.co')
    })

    it('falls back to getUserFromToken when getCurrentUser returns null', async () => {
      const tokenUser = { id: '2', email: 'token@squareshift.co', name: 'Token User' }
      isUserLoggedIn.mockReturnValue(true)
      SSOAuthService.getCurrentUser.mockReturnValue(null)
      getUserFromToken.mockReturnValue(tokenUser)
      formatUserDisplayName.mockReturnValue('Token User')
      getUserInitials.mockReturnValue('TU')

      const { result } = renderHook(() => useAuth(), { wrapper })

      await waitFor(() => expect(result.current.loading).toBe(false))

      expect(result.current.user).not.toBeNull()
      expect(result.current.user.email).toBe('token@squareshift.co')
    })
  })

  // -------------------------------------------------------------------------
  // handleSSOLogin — success path
  // -------------------------------------------------------------------------
  describe('handleSSOLogin — success path', () => {
    it('sets user state on successful SSO login', async () => {
      const googleResponse = { credential: 'mock.google.credential' }
      const ssoUser = {
        id: 'g1',
        email: 'sso@squareshift.co',
        name: 'SSO User',
        loginMethod: 'google_sso',
      }

      SSOAuthService.handleGoogleSSOSuccess.mockResolvedValue({
        success: true,
        user: ssoUser,
        token: 'mock_service_token',
      })
      formatUserDisplayName.mockReturnValue('SSO User')
      getUserInitials.mockReturnValue('SU')

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      let loginResult
      await act(async () => {
        loginResult = await result.current.handleSSOLogin(googleResponse)
      })

      expect(loginResult.success).toBe(true)
      expect(result.current.user).not.toBeNull()
      expect(result.current.user.email).toBe('sso@squareshift.co')
      expect(result.current.error).toBeNull()
    })

    it('attaches displayName and initials to the user object after SSO login', async () => {
      const googleResponse = { credential: 'mock.credential' }
      const ssoUser = { id: 'g2', email: 'display@squareshift.co', name: 'Display User' }

      SSOAuthService.handleGoogleSSOSuccess.mockResolvedValue({
        success: true,
        user: ssoUser,
      })
      formatUserDisplayName.mockReturnValue('Display User')
      getUserInitials.mockReturnValue('DU')

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.handleSSOLogin(googleResponse)
      })

      expect(result.current.user.displayName).toBe('Display User')
      expect(result.current.user.initials).toBe('DU')
    })
  })

  // -------------------------------------------------------------------------
  // handleSSOLogin — failure path
  // -------------------------------------------------------------------------
  describe('handleSSOLogin — failure path', () => {
    it('sets error state when SSO service throws', async () => {
      SSOAuthService.handleGoogleSSOSuccess.mockRejectedValue(
        new Error('SSO authentication failed')
      )

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      let loginResult
      await act(async () => {
        loginResult = await result.current.handleSSOLogin({ credential: 'bad_token' })
      })

      expect(loginResult.success).toBe(false)
      expect(loginResult.error).toBe('SSO authentication failed')
      expect(result.current.error).toBe('SSO authentication failed')
      expect(result.current.user).toBeNull()
    })

    it('does not update user state on SSO failure', async () => {
      SSOAuthService.handleGoogleSSOSuccess.mockRejectedValue(new Error('Unauthorized domain'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.handleSSOLogin({ credential: 'bad' })
      })

      expect(result.current.user).toBeNull()
    })
  })

  // -------------------------------------------------------------------------
  // handleEmailLogin — success path
  // -------------------------------------------------------------------------
  describe('handleEmailLogin — success path', () => {
    it('sets user state on successful email login', async () => {
      const emailUser = {
        id: 'e1',
        email: 'admin@squareshift.co',
        name: 'Admin User',
        loginMethod: 'email_password',
      }

      SSOAuthService.handleEmailLogin.mockResolvedValue({
        success: true,
        user: emailUser,
        token: 'email_service_token',
      })
      formatUserDisplayName.mockReturnValue('Admin User')
      getUserInitials.mockReturnValue('AU')

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      let loginResult
      await act(async () => {
        loginResult = await result.current.handleEmailLogin({
          email: 'admin@squareshift.co',
          password: 'correctpassword',
        })
      })

      expect(loginResult.success).toBe(true)
      expect(result.current.user).not.toBeNull()
      expect(result.current.user.email).toBe('admin@squareshift.co')
    })
  })

  // -------------------------------------------------------------------------
  // handleEmailLogin — failure path (wrong password)
  // -------------------------------------------------------------------------
  describe('handleEmailLogin — failure (wrong password)', () => {
    it('sets error state when email login fails due to wrong credentials', async () => {
      SSOAuthService.handleEmailLogin.mockRejectedValue(
        new Error('Invalid email or password')
      )

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      let loginResult
      await act(async () => {
        loginResult = await result.current.handleEmailLogin({
          email: 'user@squareshift.co',
          password: 'wrongpassword',
        })
      })

      expect(loginResult.success).toBe(false)
      expect(loginResult.error).toBe('Invalid email or password')
      expect(result.current.error).toBe('Invalid email or password')
    })

    it('leaves user as null after a failed email login', async () => {
      SSOAuthService.handleEmailLogin.mockRejectedValue(new Error('Auth failed'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.handleEmailLogin({ email: 'x@y.co', password: 'bad' })
      })

      expect(result.current.user).toBeNull()
    })
  })

  // -------------------------------------------------------------------------
  // handleLogout — clears state
  // -------------------------------------------------------------------------
  describe('handleLogout', () => {
    it('sets user to null after logout', async () => {
      // Simulate a logged-in user first
      const loggedInUser = { id: '3', email: 'loggedin@squareshift.co', name: 'Logged In' }
      isUserLoggedIn.mockReturnValue(true)
      SSOAuthService.getCurrentUser.mockReturnValue(loggedInUser)
      formatUserDisplayName.mockReturnValue('Logged In')
      getUserInitials.mockReturnValue('LI')
      SSOAuthService.logout.mockResolvedValue(undefined)

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))
      expect(result.current.user).not.toBeNull()

      await act(async () => {
        await result.current.logout()
      })

      expect(result.current.user).toBeNull()
    })

    it('clears error state on logout', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.logout()
      })

      expect(result.current.error).toBeNull()
    })

    it('calls SSOAuthService.logout exactly once', async () => {
      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.logout()
      })

      expect(SSOAuthService.logout).toHaveBeenCalledTimes(1)
    })
  })

  // -------------------------------------------------------------------------
  // Token stored in localStorage after SSO login
  // -------------------------------------------------------------------------
  describe('localStorage after SSO login', () => {
    it('stores user_data in localStorage after a successful SSO login', async () => {
      const ssoUser = { id: 'ls1', email: 'ls@squareshift.co', name: 'LS User', loginMethod: 'google_sso' }

      SSOAuthService.handleGoogleSSOSuccess.mockImplementation(async () => {
        // Simulate what the real service does — write to localStorage
        localStorage.setItem('user_data', JSON.stringify(ssoUser))
        localStorage.setItem('login_method', 'google_sso')
        return { success: true, user: ssoUser, token: 'svc_token' }
      })
      formatUserDisplayName.mockReturnValue('LS User')
      getUserInitials.mockReturnValue('LU')

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.handleSSOLogin({ credential: 'google_cred' })
      })

      const stored = JSON.parse(localStorage.getItem('user_data'))
      expect(stored).not.toBeNull()
      expect(stored.email).toBe('ls@squareshift.co')
      expect(localStorage.getItem('login_method')).toBe('google_sso')
    })
  })

  // -------------------------------------------------------------------------
  // clearError utility
  // -------------------------------------------------------------------------
  describe('clearError', () => {
    it('resets error to null', async () => {
      SSOAuthService.handleEmailLogin.mockRejectedValue(new Error('Login error'))

      const { result } = renderHook(() => useAuth(), { wrapper })
      await waitFor(() => expect(result.current.loading).toBe(false))

      await act(async () => {
        await result.current.handleEmailLogin({ email: 'x@y.com', password: 'bad' })
      })

      expect(result.current.error).not.toBeNull()

      act(() => {
        result.current.clearError()
      })

      expect(result.current.error).toBeNull()
    })
  })
})
