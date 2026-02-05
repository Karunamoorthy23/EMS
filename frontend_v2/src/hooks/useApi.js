/**
 * Custom hooks for API data fetching with caching
 * Prevents duplicate API calls and provides consistent loading/error states
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import apiClient from '../utils/auth.js'

// Simple in-memory cache for API responses
const apiCache = new Map()
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes default TTL

/**
 * Get cached data if still valid
 * @param {string} key - Cache key
 * @returns {any|null} - Cached data or null
 */
const getCachedData = (key) => {
  const cached = apiCache.get(key)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  return null
}

/**
 * Set data in cache
 * @param {string} key - Cache key
 * @param {any} data - Data to cache
 */
const setCachedData = (key, data) => {
  apiCache.set(key, { data, timestamp: Date.now() })
}

/**
 * Clear specific cache entry or all cache
 * @param {string} key - Optional cache key to clear
 */
export const clearApiCache = (key = null) => {
  if (key) {
    apiCache.delete(key)
  } else {
    apiCache.clear()
  }
}

/**
 * Generic API fetch hook with caching
 * @param {string} endpoint - API endpoint
 * @param {Object} options - Options for the hook
 * @returns {Object} - { data, loading, error, refetch }
 */
export const useApiData = (endpoint, options = {}) => {
  const {
    enabled = true,
    cacheKey = endpoint,
    transform = (data) => data,
    initialData = null,
    skipCache = false,
    dependencies = []
  } = options

  const [data, setData] = useState(initialData)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const mountedRef = useRef(true)

  const fetchData = useCallback(async (forceRefresh = false) => {
    if (!enabled || !endpoint) return

    // Check cache first (unless force refresh or skipCache)
    if (!forceRefresh && !skipCache) {
      const cached = getCachedData(cacheKey)
      if (cached !== null) {
        setData(transform(cached))
        return
      }
    }

    setLoading(true)
    setError(null)

    try {
      const response = await apiClient.get(endpoint)
      const responseData = response.data

      if (mountedRef.current) {
        // Cache the raw response
        if (!skipCache) {
          setCachedData(cacheKey, responseData)
        }
        setData(transform(responseData))
      }
    } catch (err) {
      console.error(`Error fetching ${endpoint}:`, err)
      if (mountedRef.current) {
        setError(err.message || 'Failed to fetch data')
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }, [endpoint, enabled, cacheKey, transform, skipCache])

  useEffect(() => {
    mountedRef.current = true
    fetchData()
    return () => {
      mountedRef.current = false
    }
  }, [fetchData, ...dependencies])

  const refetch = useCallback(() => fetchData(true), [fetchData])

  return { data, loading, error, refetch }
}

/**
 * Hook for fetching projects list
 * @returns {Object} - { projects, loading, error, refetch }
 */
export const useProjects = () => {
  const { data, loading, error, refetch } = useApiData('/api/projects/minimal', {
    cacheKey: 'projects-minimal',
    transform: (data) => data.projects || [],
    initialData: []
  })

  return { projects: data, loading, error, refetch }
}

/**
 * Hook for fetching allocations
 * @param {string} projectName - Optional project name to filter
 * @returns {Object} - { allocations, loading, error, refetch }
 */
export const useAllocations = (projectName = null) => {
  const { data, loading, error, refetch } = useApiData('/api/allocations', {
    cacheKey: 'allocations',
    transform: (data) => {
      const allAllocations = data.allocations || []
      if (projectName) {
        return allAllocations.filter(
          alloc => alloc.project_name === decodeURIComponent(projectName)
        )
      }
      return allAllocations
    },
    initialData: [],
    dependencies: [projectName]
  })

  return { allocations: data, loading, error, refetch }
}

/**
 * Hook for fetching skills list
 * @returns {Object} - { skills, loading, error, refetch }
 */
export const useSkills = () => {
  const { data, loading, error, refetch } = useApiData('/api/skills', {
    cacheKey: 'skills',
    transform: (data) => data.skills || [],
    initialData: []
  })

  return { skills: data, loading, error, refetch }
}

/**
 * Hook for fetching audit logs
 * @returns {Object} - { logs, loading, error, refetch }
 */
export const useAuditLogs = () => {
  const { data, loading, error, refetch } = useApiData('/api/audit-logs', {
    cacheKey: 'audit-logs',
    transform: (data) => data.logs || [],
    initialData: []
  })

  return { logs: data, loading, error, refetch }
}

/**
 * Hook for fetching employees list
 * @returns {Object} - { employees, loading, error, refetch }
 */
export const useEmployeesList = () => {
  const { data, loading, error, refetch } = useApiData('/api/employees', {
    cacheKey: 'employees',
    transform: (data) => data.employees || [],
    initialData: []
  })

  return { employees: data, loading, error, refetch }
}

/**
 * Hook for fetching single employee by ID
 * @param {string|number} employeeId - Employee ID
 * @returns {Object} - { employee, loading, error, refetch }
 */
export const useEmployee = (employeeId) => {
  const { data, loading, error, refetch } = useApiData(
    employeeId ? `/api/employees/${employeeId}` : null,
    {
      cacheKey: `employee-${employeeId}`,
      transform: (data) => data.employee || data,
      initialData: null,
      enabled: !!employeeId
    }
  )

  return { employee: data, loading, error, refetch }
}

/**
 * Hook for fetching pending updates count
 * @returns {Object} - { count, loading, error, refetch }
 */
export const usePendingUpdatesCount = () => {
  const { data, loading, error, refetch } = useApiData('/api/pending-updates/count', {
    cacheKey: 'pending-updates-count',
    transform: (data) => data.count || 0,
    initialData: 0,
    skipCache: true // Always fetch fresh count
  })

  return { count: data, loading, error, refetch }
}

/**
 * Hook for fetching pending updates list
 * @returns {Object} - { updates, totalCount, loading, error, refetch }
 */
export const usePendingUpdates = () => {
  const { data, loading, error, refetch } = useApiData(
    '/api/pending-updates?status=PENDING&limit=50',
    {
      cacheKey: 'pending-updates',
      transform: (data) => ({
        updates: data.pending_updates || [],
        totalCount: data.total_count || 0
      }),
      initialData: { updates: [], totalCount: 0 },
      skipCache: true // Always fetch fresh data
    }
  )

  return { 
    updates: data.updates, 
    totalCount: data.totalCount, 
    loading, 
    error, 
    refetch 
  }
}

export default {
  useApiData,
  useProjects,
  useAllocations,
  useSkills,
  useAuditLogs,
  useEmployeesList,
  useEmployee,
  usePendingUpdatesCount,
  usePendingUpdates,
  clearApiCache
}
