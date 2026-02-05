import React, { createContext, useContext, useState, useCallback, useRef, useMemo } from 'react'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

/**
 * Centralized data cache for Projects & Allocations page
 * Provides shared state management and caching strategy for:
 * - Customers
 * - Projects
 * - Employees
 * - Allocations
 * 
 * Features:
 * - Lazy loading: Data is fetched only when needed
 * - Caching: Reuses cached data across tabs
 * - Stale detection: Refetches when data is stale or missing
 * - Optimistic updates: Supports immediate UI updates
 */

const ProjectsDataCacheContext = createContext(null)

// Cache entry structure
const createCacheEntry = (data, timestamp) => ({
  data,
  timestamp,
  isLoading: false,
  error: null
})

// Cache TTL (Time To Live) in milliseconds
const CACHE_TTL = {
  customers: 5 * 60 * 1000, // 5 minutes
  projects: 5 * 60 * 1000, // 5 minutes
  employees: 10 * 60 * 1000, // 10 minutes (changes less frequently)
  allocations: 2 * 60 * 1000 // 2 minutes (changes more frequently)
}

export const ProjectsDataCacheProvider = ({ children }) => {
  // Cache state
  const [customersCache, setCustomersCache] = useState(() => createCacheEntry([], null))
  const [projectsCache, setProjectsCache] = useState(() => createCacheEntry([], null))
  const [employeesCache, setEmployeesCache] = useState(() => createCacheEntry([], null))
  const [allocationsCache, setAllocationsCache] = useState(() => createCacheEntry([], null))

  // Track which data sources are currently being fetched (prevent duplicate requests)
  const fetchingRef = useRef({
    customers: false,
    projects: false,
    employees: false,
    allocations: false
  })

  /**
   * Check if cache entry is stale
   */
  const isStale = useCallback((cacheEntry, dataType) => {
    if (!cacheEntry.timestamp) return true // No data cached
    const ttl = CACHE_TTL[dataType] || 5 * 60 * 1000
    return Date.now() - cacheEntry.timestamp > ttl
  }, [])

  /**
   * Fetch individual data type with error handling
   */
  const fetchDataType = useCallback(async (dataType, forceRefresh = false) => {
    const token = getCookie(TOKEN)
    if (!token) {
      throw new Error('Not authenticated')
    }

    // Check if already fetching (prevent duplicate requests)
    if (fetchingRef.current[dataType]) {
      // Wait for existing fetch to complete
      return new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          if (!fetchingRef.current[dataType]) {
            clearInterval(checkInterval)
            // Return cached data
            const cacheMap = {
              customers: customersCache,
              projects: projectsCache,
              employees: employeesCache,
              allocations: allocationsCache
            }
            resolve(cacheMap[dataType].data)
          }
        }, 100)
      })
    }

    // Check cache first (unless force refresh)
    const cacheMap = {
      customers: customersCache,
      projects: projectsCache,
      employees: employeesCache,
      allocations: allocationsCache
    }
    const currentCache = cacheMap[dataType]

    if (!forceRefresh && currentCache.data.length > 0 && !isStale(currentCache, dataType)) {
      return currentCache.data // Return cached data
    }

    // Mark as fetching
    fetchingRef.current[dataType] = true

    // Set loading state
    const setLoadingState = {
      customers: (updater) => setCustomersCache(prev => ({ ...prev, isLoading: true, error: null })),
      projects: (updater) => setProjectsCache(prev => ({ ...prev, isLoading: true, error: null })),
      employees: (updater) => setEmployeesCache(prev => ({ ...prev, isLoading: true, error: null })),
      allocations: (updater) => setAllocationsCache(prev => ({ ...prev, isLoading: true, error: null }))
    }
    setLoadingState[dataType](true)

    try {
      const baseUrl = getApiBaseUrl()
      const urlMap = {
        customers: `${baseUrl}/api/customers`,
        projects: `${baseUrl}/api/projects`,
        employees: `${baseUrl}/api/employees`,
        allocations: `${baseUrl}/api/allocations`
      }

      const response = await fetch(urlMap[dataType], {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Failed to fetch data' }))
        throw new Error(errorData.error || `Failed to fetch ${dataType}`)
      }

      const responseData = await response.json()
      
      // Extract data based on response structure
      let data = []
      if (dataType === 'customers') {
        data = responseData.customers || []
      } else if (dataType === 'projects') {
        data = responseData.projects || []
      } else if (dataType === 'employees') {
        data = responseData.employees || []
      } else if (dataType === 'allocations') {
        data = responseData.allocations || []
      }

      // Update cache
      const setCacheState = {
        customers: (entry) => setCustomersCache(createCacheEntry(entry, Date.now())),
        projects: (entry) => setProjectsCache(createCacheEntry(entry, Date.now())),
        employees: (entry) => setEmployeesCache(createCacheEntry(entry, Date.now())),
        allocations: (entry) => setAllocationsCache(createCacheEntry(entry, Date.now()))
      }
      setCacheState[dataType](data)

      return data
    } catch (error) {
      console.error(`Error fetching ${dataType}:`, error)
      
      // Set error state
      const setErrorState = {
        customers: () => setCustomersCache(prev => ({ ...prev, isLoading: false, error: error.message })),
        projects: () => setProjectsCache(prev => ({ ...prev, isLoading: false, error: error.message })),
        employees: () => setEmployeesCache(prev => ({ ...prev, isLoading: false, error: error.message })),
        allocations: () => setAllocationsCache(prev => ({ ...prev, isLoading: false, error: error.message }))
      }
      setErrorState[dataType]()

      // Return cached data if available, even if stale
      if (currentCache.data.length > 0) {
        return currentCache.data
      }
      
      throw error
    } finally {
      fetchingRef.current[dataType] = false
    }
  }, [customersCache, projectsCache, employeesCache, allocationsCache, isStale])

  /**
   * Get cached data (synchronous, returns immediately)
   */
  const getCachedData = useCallback((dataType) => {
    const cacheMap = {
      customers: customersCache,
      projects: projectsCache,
      employees: employeesCache,
      allocations: allocationsCache
    }
    return cacheMap[dataType]?.data || []
  }, [customersCache, projectsCache, employeesCache, allocationsCache])

  /**
   * Get data - returns cached if available and fresh, otherwise fetches
   */
  const getData = useCallback(async (dataType, options = {}) => {
    const { forceRefresh = false, useCache = true } = options

    // Return cached data immediately if available and fresh
    if (useCache) {
      const cached = getCachedData(dataType)
      const cacheMap = {
        customers: customersCache,
        projects: projectsCache,
        employees: employeesCache,
        allocations: allocationsCache
      }
      const currentCache = cacheMap[dataType]

      if (cached.length > 0 && !forceRefresh && !isStale(currentCache, dataType)) {
        return cached
      }
    }

    // Fetch fresh data
    return await fetchDataType(dataType, forceRefresh)
  }, [getCachedData, customersCache, projectsCache, employeesCache, allocationsCache, isStale, fetchDataType])

  /**
   * Optimistic update functions
   */
  const updateCustomers = useCallback((updater) => {
    setCustomersCache(prev => {
      const newData = typeof updater === 'function' ? updater(prev.data) : updater
      return createCacheEntry(newData, prev.timestamp) // Keep original timestamp
    })
  }, [])

  const updateProjects = useCallback((updater) => {
    setProjectsCache(prev => {
      const newData = typeof updater === 'function' ? updater(prev.data) : updater
      return createCacheEntry(newData, prev.timestamp) // Keep original timestamp
    })
  }, [])

  const updateAllocations = useCallback((updater) => {
    setAllocationsCache(prev => {
      const newData = typeof updater === 'function' ? updater(prev.data) : updater
      return createCacheEntry(newData, prev.timestamp) // Keep original timestamp
    })
  }, [])

  /**
   * Invalidate cache (mark as stale)
   */
  const invalidateCache = useCallback((dataType) => {
    const setCacheState = {
      customers: () => setCustomersCache(prev => createCacheEntry(prev.data, null)), // Set timestamp to null to force refresh
      projects: () => setProjectsCache(prev => createCacheEntry(prev.data, null)),
      employees: () => setEmployeesCache(prev => createCacheEntry(prev.data, null)),
      allocations: () => setAllocationsCache(prev => createCacheEntry(prev.data, null))
    }
    if (setCacheState[dataType]) {
      setCacheState[dataType]()
    }
  }, [])

  /**
   * Get loading and error states
   */
  const getLoadingState = useCallback((dataType) => {
    const cacheMap = {
      customers: customersCache,
      projects: projectsCache,
      employees: employeesCache,
      allocations: allocationsCache
    }
    return cacheMap[dataType]?.isLoading || false
  }, [customersCache, projectsCache, employeesCache, allocationsCache])

  const getErrorState = useCallback((dataType) => {
    const cacheMap = {
      customers: customersCache,
      projects: projectsCache,
      employees: employeesCache,
      allocations: allocationsCache
    }
    return cacheMap[dataType]?.error || null
  }, [customersCache, projectsCache, employeesCache, allocationsCache])

  // Memoize data getters
  const getCustomersMemo = useCallback((options) => getData('customers', options), [getData])
  const getProjectsMemo = useCallback((options) => getData('projects', options), [getData])
  const getEmployeesMemo = useCallback((options) => getData('employees', options), [getData])
  const getAllocationsMemo = useCallback((options) => getData('allocations', options), [getData])
  
  const refreshDataMemo = useCallback((dataType) => fetchDataType(dataType, true), [fetchDataType])
  const fetchMultipleMemo = useCallback(async (dataTypes, options = {}) => {
    const { forceRefresh = false } = options
    const results = await Promise.allSettled(
      dataTypes.map(dataType => fetchDataType(dataType, forceRefresh))
    )
    
    return results.reduce((acc, result, index) => {
      const dataType = dataTypes[index]
      acc[dataType] = result.status === 'fulfilled' ? result.value : []
      return acc
    }, {})
  }, [fetchDataType])

  const value = useMemo(() => ({
    // Data getters (async - fetches if needed)
    getCustomers: getCustomersMemo,
    getProjects: getProjectsMemo,
    getEmployees: getEmployeesMemo,
    getAllocations: getAllocationsMemo,

    // Cached data getters (sync - returns immediately)
    getCachedCustomers: () => getCachedData('customers'),
    getCachedProjects: () => getCachedData('projects'),
    getCachedEmployees: () => getCachedData('employees'),
    getCachedAllocations: () => getCachedData('allocations'),

    // Optimistic updates
    updateCustomers,
    updateProjects,
    updateAllocations,

    // Cache management
    invalidateCache,
    refreshData: refreshDataMemo,

    // Loading and error states
    isLoading: (dataType) => getLoadingState(dataType),
    getError: (dataType) => getErrorState(dataType),

    // Batch fetch (for initial load when multiple data types are needed)
    fetchMultiple: fetchMultipleMemo
  }), [
    getCustomersMemo,
    getProjectsMemo,
    getEmployeesMemo,
    getAllocationsMemo,
    getCachedData,
    updateCustomers,
    updateProjects,
    updateAllocations,
    invalidateCache,
    refreshDataMemo,
    getLoadingState,
    getErrorState,
    fetchMultipleMemo
  ])

  return (
    <ProjectsDataCacheContext.Provider value={value}>
      {children}
    </ProjectsDataCacheContext.Provider>
  )
}

export const useProjectsDataCache = () => {
  const context = useContext(ProjectsDataCacheContext)
  if (!context) {
    throw new Error('useProjectsDataCache must be used within ProjectsDataCacheProvider')
  }
  return context
}

