/**
 * Common reusable hooks for shared functionality
 * Reduces code duplication across components
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react'

/**
 * Hook for debouncing values (useful for search inputs)
 * @param {any} value - Value to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {any} - Debounced value
 */
export const useDebounce = (value, delay = 300) => {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

/**
 * Hook for managing filter state
 * @param {Object} initialFilters - Initial filter values
 * @returns {Object} - { filters, updateFilter, resetFilters, hasActiveFilters }
 */
export const useFilters = (initialFilters = {}) => {
  const [filters, setFilters] = useState(initialFilters)

  const updateFilter = useCallback((key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }, [])

  const resetFilters = useCallback(() => {
    setFilters(initialFilters)
  }, [initialFilters])

  const hasActiveFilters = useMemo(() => {
    return Object.entries(filters).some(([key, value]) => {
      if (Array.isArray(value)) return value.length > 0
      if (typeof value === 'string') return value.trim() !== ''
      return value !== null && value !== undefined
    })
  }, [filters])

  return { filters, updateFilter, resetFilters, hasActiveFilters }
}

/**
 * Hook for pagination state management
 * @param {number} initialPage - Starting page (0-indexed)
 * @param {number} pageSize - Items per page
 * @returns {Object} - Pagination state and controls
 */
export const usePagination = (initialPage = 0, pageSize = 50) => {
  const [page, setPage] = useState(initialPage)
  const [limit] = useState(pageSize)

  const offset = useMemo(() => page * limit, [page, limit])

  const nextPage = useCallback(() => {
    setPage(prev => prev + 1)
  }, [])

  const prevPage = useCallback(() => {
    setPage(prev => Math.max(0, prev - 1))
  }, [])

  const goToPage = useCallback((pageNum) => {
    setPage(Math.max(0, pageNum))
  }, [])

  const reset = useCallback(() => {
    setPage(initialPage)
  }, [initialPage])

  return { page, limit, offset, nextPage, prevPage, goToPage, reset }
}

/**
 * Hook for managing loading and error states
 * @returns {Object} - { loading, error, setLoading, setError, clearError }
 */
export const useLoadingState = () => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const clearError = useCallback(() => setError(null), [])

  const withLoading = useCallback(async (asyncFn) => {
    setLoading(true)
    setError(null)
    try {
      const result = await asyncFn()
      return result
    } catch (err) {
      setError(err.message || 'An error occurred')
      throw err
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, error, setLoading, setError, clearError, withLoading }
}

/**
 * Hook for tracking mounted state (prevents state updates on unmounted components)
 * @returns {Object} - Ref to check if component is mounted
 */
export const useMounted = () => {
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  return mountedRef
}

/**
 * Hook for managing modal/dropdown visibility
 * @param {boolean} initialState - Initial visibility state
 * @returns {Object} - { isOpen, open, close, toggle }
 */
export const useToggle = (initialState = false) => {
  const [isOpen, setIsOpen] = useState(initialState)

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen(prev => !prev), [])

  return { isOpen, open, close, toggle }
}

/**
 * Hook for managing tab state with URL sync
 * @param {string} defaultTab - Default tab value
 * @param {string} pathname - Current URL pathname
 * @param {Object} tabMappings - Object mapping path segments to tab values
 * @returns {Object} - { activeTab, setActiveTab }
 */
export const useTabState = (defaultTab, pathname = '', tabMappings = {}) => {
  const [activeTab, setActiveTab] = useState(() => {
    for (const [pathSegment, tabValue] of Object.entries(tabMappings)) {
      if (pathname.includes(pathSegment)) {
        return tabValue
      }
    }
    return defaultTab
  })

  return { activeTab, setActiveTab }
}

/**
 * Hook for previous value tracking
 * @param {any} value - Current value
 * @returns {any} - Previous value
 */
export const usePrevious = (value) => {
  const ref = useRef()
  
  useEffect(() => {
    ref.current = value
  }, [value])
  
  return ref.current
}

export default {
  useDebounce,
  useFilters,
  usePagination,
  useLoadingState,
  useMounted,
  useToggle,
  useTabState,
  usePrevious
}
