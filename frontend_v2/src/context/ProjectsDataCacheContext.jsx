import { createContext, useContext, useState, useCallback, useRef, useMemo } from 'react'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'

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
  
  // Pagination state for projects
  const [projectsPagination, setProjectsPagination] = useState({
    limit: 20,
    offset: 0,
    total: 0,
    hasMore: false
  })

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
   * Supports pagination for projects via limit/offset options
   */
  const fetchDataType = useCallback(async (dataType, forceRefresh = false, options = {}) => {
    const token = getCookie(TOKEN)
    if (!token) {
      throw new Error('Not authenticated')
    }

    const { limit, offset, project_tab } = options
    const isPaginationRequest = dataType === 'projects' && (limit !== undefined || offset !== undefined)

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

    // Check cache first (unless force refresh or pagination requested)
    const cacheMap = {
      customers: customersCache,
      projects: projectsCache,
      employees: employeesCache,
      allocations: allocationsCache
    }
    const currentCache = cacheMap[dataType]

    // For pagination requests with project_tab, don't use cache if project_tab changed
    // For non-pagination, use cache if available and fresh
    // If forceRefresh is true, always fetch fresh data
    if (!forceRefresh && !isPaginationRequest && currentCache.data.length > 0 && !isStale(currentCache, dataType)) {
      return currentCache.data // Return cached data
    }
    
    // For pagination requests with offset 0, always fetch (new load or tab switch)
    // For pagination requests with offset > 0, fetch to load more
    // Note: project_tab changes are handled by forceRefresh in tab switching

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
      
      // Build URL: pagination for projects only; employees/customers/allocations use base URL (load all)
      let url = ''
      if (dataType === 'projects') {
        const params = []
        if (limit !== undefined) params.push(`limit=${limit}`)
        if (offset !== undefined) params.push(`offset=${offset}`)
        if (project_tab !== undefined) params.push(`project_tab=${project_tab}`)
        const queryString = params.length > 0 ? `?${params.join('&')}` : ''
        url = `${baseUrl}/api/projects${queryString}`
      } else if (dataType === 'employees') {
        // No limit/offset: backend returns all employees
        url = `${baseUrl}/api/employees`
      } else {
        const urlMap = {
          customers: `${baseUrl}/api/customers`,
          projects: `${baseUrl}/api/projects`,
          employees: `${baseUrl}/api/employees`,
          allocations: `${baseUrl}/api/allocations`
        }
        url = urlMap[dataType]
      }

      const response = await fetch(url, {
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
        const newProjects = responseData.projects || []
        // For pagination: if offset > 0, append to existing cache (for "load more")
        // If offset is 0 or undefined, replace the cache (initial load or tab switch)
        // If forceRefresh is true, always replace cache
        if (isPaginationRequest && offset !== undefined && offset > 0 && currentCache.data.length > 0 && !forceRefresh) {
          // Append new data to existing cache (for "load more" functionality)
          data = [...currentCache.data, ...newProjects]
        } else {
          // If offset is 0, undefined, or forceRefresh is true, we replace the cache
          // This handles initial load, tab switches, and forced refreshes
          data = newProjects
        }
        
        // Update pagination state from response
        if (isPaginationRequest) {
          const total = responseData.total !== undefined ? responseData.total : (offset || 0) + newProjects.length
          const hasMore = responseData.has_more !== undefined 
            ? responseData.has_more 
            : (newProjects.length === (limit || 20) && (offset || 0) + newProjects.length < total)
          
          // If offset is 0, this is a new load (either initial or tab switch) - reset pagination
          // If offset > 0, this is "load more" - append to existing offset
          const newOffset = offset === 0 
            ? newProjects.length  // Reset to number of projects just loaded
            : (offset || 0) + newProjects.length  // Add to existing offset for "load more"
          
          setProjectsPagination(prev => ({
            limit: limit || prev.limit || 20,
            offset: newOffset,
            total: total,
            hasMore: hasMore
          }))
        }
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
   * Supports pagination options (limit, offset) for projects
   */
  const getData = useCallback(async (dataType, options = {}) => {
    const { forceRefresh = false, useCache = true, limit, offset, project_tab } = options

    // For pagination requests, always fetch (don't use cache)
    const isPaginationRequest = dataType === 'projects' && (limit !== undefined || offset !== undefined)

    // Return cached data immediately if available and fresh (unless pagination requested)
    if (useCache && !isPaginationRequest) {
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

    // Fetch fresh data with pagination and project_tab options
    return await fetchDataType(dataType, forceRefresh, { limit, offset, project_tab })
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
    const { forceRefresh = false, limit, offset } = options
    const results = await Promise.allSettled(
      dataTypes.map(dataType => {
        // Pagination only for projects; employees/customers/allocations load all (no limit/offset)
        const fetchOptions = dataType === 'projects' ? { limit, offset } : {}
        return fetchDataType(dataType, forceRefresh, fetchOptions)
      })
    )
    
    return results.reduce((acc, result, index) => {
      const dataType = dataTypes[index]
      acc[dataType] = result.status === 'fulfilled' ? result.value : []
      return acc
    }, {})
  }, [fetchDataType])

  // Helper function to load more projects (for pagination)
  const loadMoreProjects = useCallback(async (limit = 20, project_tab = undefined) => {
    if (!projectsPagination.hasMore) {
      console.log('[ProjectsDataCache] No more projects to load')
      return projectsCache.data
    }
    
    // Use pagination state offset instead of cache length for accuracy
    // This ensures we use the correct offset even after tab switches
    const currentOffset = projectsPagination.offset || projectsCache.data.length
    console.log(`[ProjectsDataCache] Loading more projects: offset=${currentOffset}, limit=${limit}, project_tab=${project_tab || 'not specified'}`)
    return await fetchDataType('projects', false, { limit, offset: currentOffset, project_tab })
  }, [projectsCache, projectsPagination, fetchDataType])
  
  // Get projects pagination info
  const getProjectsPagination = useCallback(() => {
    return projectsPagination
  }, [projectsPagination])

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
    fetchMultiple: fetchMultipleMemo,

    // Pagination helper for projects
    loadMoreProjects,
    getProjectsPagination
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
    fetchMultipleMemo,
    loadMoreProjects,
    getProjectsPagination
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

