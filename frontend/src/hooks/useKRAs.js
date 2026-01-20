import { useState, useEffect, useCallback, useRef } from 'react'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

// ============================================================================
// KRA Cache Management
// ============================================================================
const kraCache = new Map()
const KRA_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

const generateKraCacheKey = (offset, limit, filters) => {
  return JSON.stringify({ offset, limit, ...filters })
}

const getCachedKraData = (cacheKey) => {
  const cached = kraCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < KRA_CACHE_TTL) {
    return cached.data
  }
  kraCache.delete(cacheKey)
  return null
}

const setCachedKraData = (cacheKey, data) => {
  kraCache.set(cacheKey, { data, timestamp: Date.now() })
}

// Invalidate all KRA cache entries
export const invalidateKraCache = () => {
  kraCache.clear()
}

/**
 * Custom hook for managing Department operations
 * Provides CRUD operations and state management for Departments
 */
export const useDepartments = () => {
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Get authentication token
  const getAuthToken = useCallback(() => {
    const token = getCookie(TOKEN)
    if (!token) {
      throw new Error('No authentication token found')
    }
    return token
  }, [])

  // Make authenticated API request
  const makeRequest = useCallback(async (url, options = {}) => {
    const token = getAuthToken()
    
    const defaultOptions = {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...options.headers
      }
    }

    const response = await fetch(`${getApiBaseUrl()}${url}`, {
      ...defaultOptions,
      ...options
    })

    if (!response.ok) {
      // Try to get the error message from the response
      let errorMessage = `API Error: ${response.status} ${response.statusText}`
      try {
        const errorData = await response.json()
        if (errorData.error) {
          errorMessage = errorData.error
        }
        console.error('API Error Response:', errorData)
      } catch (e) {
        console.error('Could not parse error response:', e)
      }
      throw new Error(errorMessage)
    }

    return response.json()
  }, [getAuthToken])

  // Fetch all departments
  const fetchDepartments = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      
      const data = await makeRequest('/api/departments')
      setDepartments(data.departments || [])
      return data.departments || []
    } catch (err) {
      console.error('Error fetching departments:', err)
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }, [makeRequest])

  // Create a new department
  const createDepartment = useCallback(async (departmentData) => {
    try {
      setLoading(true)
      setError(null)
      
      const newDepartment = await makeRequest('/api/departments', {
        method: 'POST',
        body: JSON.stringify(departmentData)
      })
      
      setDepartments(prev => [...prev, newDepartment.department])
      return { success: true, data: newDepartment.department }
    } catch (err) {
      console.error('Error creating department:', err)
      setError(err.message)
      return { success: false, error: err.message }
    } finally {
      setLoading(false)
    }
  }, [makeRequest])

  // Clear error
  const clearError = useCallback(() => {
    setError(null)
  }, [])

  return {
    // State
    departments,
    loading,
    error,
    
    // Actions
    fetchDepartments,
    createDepartment,
    clearError,
    
    // Computed
    hasDepartments: departments.length > 0,
    departmentsCount: departments.length
  }
}

/**
 * Custom hook for managing KRA operations with pagination, filtering, and caching
 * Provides CRUD operations and state management for KRAs
 */
export const useKRAs = (options = {}) => {
  const { enablePagination = false, defaultLimit = 100 } = options
  
  const [kras, setKRAs] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [pagination, setPagination] = useState({
    offset: 0,
    limit: defaultLimit,
    totalCount: 0,
    hasMore: true
  })
  const [initialLoadComplete, setInitialLoadComplete] = useState(false)
  
  // Abort controller for cancelling requests
  const abortControllerRef = useRef(null)

  // Get authentication token
  const getAuthToken = useCallback(() => {
    const token = getCookie(TOKEN)
    if (!token) {
      throw new Error('No authentication token found')
    }
    return token
  }, [])

  // Make authenticated API request
  const makeRequest = useCallback(async (url, options = {}) => {
    const token = getAuthToken()
    
    const defaultOptions = {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...options.headers
      }
    }

    const response = await fetch(`${getApiBaseUrl()}${url}`, {
      ...defaultOptions,
      ...options
    })

    if (!response.ok) {
      // Try to get the error message from the response
      let errorMessage = `API Error: ${response.status} ${response.statusText}`
      try {
        const errorData = await response.json()
        if (errorData.error) {
          errorMessage = errorData.error
        }
        console.error('API Error Response:', errorData)
      } catch (e) {
        console.error('Could not parse error response:', e)
      }
      throw new Error(errorMessage)
    }

    return response.json()
  }, [getAuthToken])

  // Fetch KRAs with pagination and filtering
  const fetchKRAs = useCallback(async (
    offset = 0,
    limit = defaultLimit,
    filters = {},
    append = false
  ) => {
    // Cancel any in-flight requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    abortControllerRef.current = new AbortController()
    
    // Generate cache key
    const cacheKey = generateKraCacheKey(offset, limit, filters)
    
    // Check cache first
    const cachedData = getCachedKraData(cacheKey)
    if (cachedData) {
      if (append) {
        setKRAs(prev => [...prev, ...cachedData.kras])
      } else {
        setKRAs(cachedData.kras)
      }
      setPagination({
        offset: offset + cachedData.kras.length,
        limit,
        totalCount: cachedData.totalCount,
        hasMore: cachedData.hasMore
      })
      setLoading(false)
      setLoadingMore(false)
      setInitialLoadComplete(true)
      return cachedData
    }
    
    // Set loading state
    if (append) {
      setLoadingMore(true)
    } else {
      setLoading(true)
    }
    setError(null)
    
    try {
      const token = getAuthToken()
      if (!token) {
        return null
      }
      
      // Build query parameters
      const params = new URLSearchParams()
      
      if (enablePagination) {
        params.append('limit', limit.toString())
        params.append('offset', offset.toString())
      }
      
      // Add filter parameters
      if (filters.search) {
        params.append('search', filters.search)
      }
      if (filters.department && filters.department.length > 0) {
        params.append('department', filters.department.join(','))
      }
      if (filters.role && filters.role.length > 0) {
        params.append('role', filters.role.join(','))
      }
      if (filters.impact && filters.impact.length > 0) {
        params.append('impact', filters.impact.join(','))
      }
      if (filters.year && filters.year.length > 0) {
        params.append('year', filters.year.join(','))
      }
      
      const apiUrl = `${getApiBaseUrl()}/api/kras?${params.toString()}`
      
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        signal: abortControllerRef.current.signal
      })
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }
      
      const data = await response.json()
      
      // Handle both old format (array) and new format (object with pagination)
      let fetchedKras = []
      let totalCount = 0
      let hasMore = false
      
      if (Array.isArray(data)) {
        // Old format - backward compatibility
        fetchedKras = data
        totalCount = data.length
        hasMore = false
      } else {
        // New format with pagination
        fetchedKras = data.kras || []
        totalCount = data.total_count || fetchedKras.length
        hasMore = data.has_more || false
      }
      
      // Cache the response
      const cacheData = {
        kras: fetchedKras,
        totalCount,
        hasMore
      }
      setCachedKraData(cacheKey, cacheData)
      
      // Update state
      if (append) {
        setKRAs(prev => [...prev, ...fetchedKras])
      } else {
        setKRAs(fetchedKras)
      }
      
      setPagination({
        offset: offset + fetchedKras.length,
        limit,
        totalCount,
        hasMore
      })
      
      setLoading(false)
      setLoadingMore(false)
      setInitialLoadComplete(true)
      
      return cacheData
    } catch (err) {
      if (err.name === 'AbortError') {
        return null
      }
      console.error('Error fetching KRAs:', err)
      setError(err.message)
      setLoading(false)
      setLoadingMore(false)
      setInitialLoadComplete(true)
      throw err
    }
  }, [getAuthToken, enablePagination, defaultLimit])

  // Load more KRAs (for infinite scroll)
  const loadMoreKRAs = useCallback(async (filters = {}) => {
    if (!pagination.hasMore || loadingMore) {
      return null
    }
    return fetchKRAs(pagination.offset, pagination.limit, filters, true)
  }, [pagination, loadingMore, fetchKRAs])

  // Reset pagination and refetch
  const resetAndFetch = useCallback(async (filters = {}) => {
    // Cancel any pending requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    
    // Reset state
    setKRAs([])
    setPagination({
      offset: 0,
      limit: defaultLimit,
      totalCount: 0,
      hasMore: true
    })
    setInitialLoadComplete(false)
    
    // Fetch fresh data
    return fetchKRAs(0, defaultLimit, filters, false)
  }, [fetchKRAs, defaultLimit])

  // Create a new KRA
  const createKRA = useCallback(async (kraData) => {
    try {
      setError(null)
      
      console.log('Creating KRA with data:', kraData)
      
      const newKRA = await makeRequest('/api/kras', {
        method: 'POST',
        body: JSON.stringify(kraData)
      })
      
      // Invalidate cache and add to local state
      invalidateKraCache()
      setKRAs(prev => [...prev, newKRA])
      setPagination(prev => ({
        ...prev,
        totalCount: prev.totalCount + 1
      }))
      
      return { success: true, data: newKRA }
    } catch (err) {
      console.error('Error creating KRA:', err)
      setError(err.message)
      return { success: false, error: err.message }
    }
  }, [makeRequest])

  // Update an existing KRA
  const updateKRA = useCallback(async (kraId, kraData) => {
    try {
      setError(null)
      
      const updatedKRA = await makeRequest(`/api/kras/${kraId}`, {
        method: 'PUT',
        body: JSON.stringify(kraData)
      })
      
      // Invalidate cache and update local state
      invalidateKraCache()
      setKRAs(prev => prev.map(kra => kra.id === kraId ? updatedKRA : kra))
      
      return { success: true, data: updatedKRA }
    } catch (err) {
      console.error('Error updating KRA:', err)
      setError(err.message)
      return { success: false, error: err.message }
    }
  }, [makeRequest])

  // Delete a KRA
  const deleteKRA = useCallback(async (kraId) => {
    try {
      setError(null)
      
      await makeRequest(`/api/kras/${kraId}`, {
        method: 'DELETE'
      })
      
      // Invalidate cache and update local state
      invalidateKraCache()
      setKRAs(prev => prev.filter(kra => kra.id !== kraId))
      setPagination(prev => ({
        ...prev,
        totalCount: Math.max(0, prev.totalCount - 1)
      }))
      
      return { success: true }
    } catch (err) {
      console.error('Error deleting KRA:', err)
      setError(err.message)
      return { success: false, error: err.message }
    }
  }, [makeRequest])

  // Import KRAs from Excel
  const importKRAs = useCallback(async (file) => {
    try {
      setLoading(true)
      setError(null)
      
      const formData = new FormData()
      formData.append('file', file)
      
      const token = getAuthToken()
      const response = await fetch(`${getApiBaseUrl()}/api/kras/import`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      })

      if (!response.ok) {
        throw new Error(`API Error: ${response.status} ${response.statusText}`)
      }

      const result = await response.json()
      
      // Invalidate cache and refresh KRAs after import
      invalidateKraCache()
      await resetAndFetch()
      
      return { success: true, data: result }
    } catch (err) {
      console.error('Error importing KRAs:', err)
      setError(err.message)
      return { success: false, error: err.message }
    } finally {
      setLoading(false)
    }
  }, [getAuthToken, resetAndFetch])

  // Clear error
  const clearError = useCallback(() => {
    setError(null)
  }, [])

  // Refresh KRAs (invalidate cache and refetch)
  const refresh = useCallback((filters = {}) => {
    console.log('useKRAs: refresh() called, invalidating cache and fetching KRAs...')
    invalidateKraCache()
    return resetAndFetch(filters)
  }, [resetAndFetch])

  // Auto-fetch KRAs on mount (without pagination by default for backward compatibility)
  useEffect(() => {
    if (!enablePagination) {
      fetchKRAs()
    }
  }, []) // Empty deps - only on mount for backward compatibility

  return {
    // State
    kras,
    loading,
    loadingMore,
    error,
    pagination,
    initialLoadComplete,
    
    // Actions
    fetchKRAs,
    loadMoreKRAs,
    resetAndFetch,
    createKRA,
    updateKRA,
    deleteKRA,
    importKRAs,
    refresh,
    clearError,
    invalidateCache: invalidateKraCache,
    
    // Computed
    hasKRAs: kras.length > 0,
    krasCount: kras.length
  }
}

export default useKRAs
