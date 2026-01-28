import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { getApiBaseUrl, TOKEN } from '../../utils/constants.js'
import { getCookie } from '../../utils/helpers.js'
import * as XLSX from 'xlsx'

// ============================================================================
// Constants
// ============================================================================
const DEFAULT_LIMIT = 20
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

// ============================================================================
// Cache Utility
// ============================================================================
const allocationsCache = new Map()

const generateCacheKey = (params) => {
  const sortedParams = Object.keys(params)
    .sort()
    .map(key => `${key}=${params[key] || ''}`)
    .join('&')
  return `allocations_${sortedParams}`
}

const getCachedData = (key) => {
  const cached = allocationsCache.get(key)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  return null
}

const setCacheData = (key, data) => {
  allocationsCache.set(key, { data, timestamp: Date.now() })
}

const invalidateAllocationsCache = () => {
  allocationsCache.clear()
}

// Multi-Select Component
const MultiSelect = ({
  label,
  options,
  selectedValues,
  onSelectionChange,
  placeholder = "Select options...",
  searchPlaceholder = "Filter options..."
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
        setSearchTerm('')
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Filter options based on search term
  const filteredOptions = options.filter(option =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Handle option selection
  const handleOptionToggle = (value) => {
    const currentValues = selectedValues || []
    const newSelection = currentValues.includes(value)
      ? currentValues.filter(v => v !== value)
      : [...currentValues, value]
    
    // Ensure no duplicates
    const uniqueSelection = [...new Set(newSelection)]
    onSelectionChange(uniqueSelection)
  }

  // Handle select all
  const handleSelectAll = () => {
    const currentValues = selectedValues || []
    const filteredValues = filteredOptions.map(opt => opt.value)
    const allFilteredSelected = filteredValues.every(value => currentValues.includes(value))
    
    if (allFilteredSelected) {
      // Deselect all filtered options
      onSelectionChange(currentValues.filter(v => !filteredValues.includes(v)))
    } else {
      // Select all filtered options
      const newSelection = [...new Set([...currentValues, ...filteredValues])]
      onSelectionChange(newSelection)
    }
  }

  // Get display text for selected values
  const getDisplayText = () => {
    const currentValues = selectedValues || []
    if (currentValues.length === 0) return placeholder
    if (currentValues.length === 1) {
      const option = options.find(opt => opt.value === currentValues[0])
      if (!option) return placeholder
      return option.label
    }
    return `${currentValues.length} selected`
  }

  // Check if all filtered options are selected
  const currentValues = selectedValues || []
  const allFilteredSelected = filteredOptions.length > 0 && 
    filteredOptions.every(opt => currentValues.includes(opt.value))

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="block text-sm font-medium text-slate-700 mb-2">{label}</label>
      
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800 bg-white text-left flex items-center justify-between"
      >
        <span className="text-black">
          {getDisplayText()}
        </span>
        <svg 
          className={`w-4 h-4 text-black transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
        </svg>
      </button>

      {/* Selected Tags */}
      {currentValues.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {currentValues.map((value, index) => {
            const option = options.find(opt => opt.value === value)
            if (!option) return null
            
            return (
              <span
                key={value}
                className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 text-xs rounded-md"
              >
                {option.label}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleOptionToggle(value)
                  }}
                  className="text-green-700 hover:text-green-800"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </span>
            )
          })}
        </div>
      )}

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-66 overflow-hidden">
          {/* Search Input */}
          <div className="p-3 border-b border-slate-200">
            <div className="relative">
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-3 py-2 pl-8 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800 text-sm"
                onClick={(e) => e.stopPropagation()}
              />
              <svg className="absolute left-2 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-2.5 w-4 h-4 text-gray-400 hover:text-gray-600"
                >
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Select All Option */}
          {filteredOptions.length > 0 && (
            <div className="p-2 border-b border-slate-200">
              <label className="flex items-center gap-2 px-2 py-1 hover:bg-gray-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={handleSelectAll}
                  className="rounded border-gray-300 text-green-800 focus:ring-green-800"
                />
                <span className="text-sm font-medium text-black">
                  {allFilteredSelected ? 'Deselect All' : 'Select All'}
                </span>
              </label>
            </div>
          )}

          {/* Options List */}
          <div className="max-h-48 overflow-y-auto scrollbar-thin">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500">No options found</div>
            ) : (
              filteredOptions.map((option, index) => (
                <label
                  key={option.value}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={currentValues.includes(option.value)}
                    onChange={() => handleOptionToggle(option.value)}
                    className="rounded border-gray-300 text-green-800 focus:ring-green-800"
                  />
                  <span className="text-sm text-black">{option.label}</span>
                </label>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const OverallKRAAllocationsTab = () => {
  const { hasPermission } = usePermissions()
  const { user } = useAuth()
  const [allEmployees, setAllEmployees] = useState([])
  const [employeesLoading, setEmployeesLoading] = useState(false)
  
  // ============================================================================
  // State Management
  // ============================================================================
  const [allocations, setAllocations] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [initialLoadComplete, setInitialLoadComplete] = useState(false)
  
  // Pagination state
  const [pagination, setPagination] = useState({
    offset: 0,
    limit: DEFAULT_LIMIT,
    hasMore: true,
    totalCount: 0
  })
  
  // Filter state
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedYears, setSelectedYears] = useState([])
  const [selectedQuarters, setSelectedQuarters] = useState([])
  const [selectedDepartments, setSelectedDepartments] = useState([])
  const [selectedRoles, setSelectedRoles] = useState([])
  const [selectedLocations, setSelectedLocations] = useState([])
  
  // Debounced filter state
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [debouncedYears, setDebouncedYears] = useState([])
  const [debouncedQuarters, setDebouncedQuarters] = useState([])
  const [debouncedDepartments, setDebouncedDepartments] = useState([])
  const [debouncedRoles, setDebouncedRoles] = useState([])
  const [debouncedLocations, setDebouncedLocations] = useState([])
  
  // UI state
  const [showFilters, setShowFilters] = useState(false)
  const [expandedEmployees, setExpandedEmployees] = useState(new Set())
  const [expandedKRAs, setExpandedKRAs] = useState(new Set())
  const [generating, setGenerating] = useState(false)
  const [sortOrder, setSortOrder] = useState(null)
  const [showGoalDetailModal, setShowGoalDetailModal] = useState(false)
  const [selectedGoal, setSelectedGoal] = useState(null)
  
  // Hierarchy state
  const [hierarchyEmployeeIds, setHierarchyEmployeeIds] = useState(new Set())
  const [projectTeamEmployeeIds, setProjectTeamEmployeeIds] = useState(new Set())
  const [currentUserEmployeeId, setCurrentUserEmployeeId] = useState(null)
  const [hierarchyLoading, setHierarchyLoading] = useState(false)
  
  // Refs
  const loadMoreTriggerRef = useRef(null)
  const isInitialMount = useRef(true)
  const abortControllerRef = useRef(null)

  // ============================================================================
  // Fetch Employees from /api/employees/brief
  // ============================================================================
  
  useEffect(() => {
    const fetchEmployees = async () => {
      setEmployeesLoading(true)
      try {
        const token = getCookie(TOKEN)
        if (!token) return
        
        const response = await fetch(`${getApiBaseUrl()}/api/employees/brief`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          const data = await response.json()
          setAllEmployees(data.employees || [])
        } else {
          console.error('Failed to fetch employees:', response.statusText)
        }
      } catch (error) {
        console.error('Error fetching employees:', error)
      } finally {
        setEmployeesLoading(false)
      }
    }
    
    fetchEmployees()
  }, [])

  // ============================================================================
  // Debouncing Effects
  // ============================================================================
  
  // Debounce search term (500ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm)
    }, 500)
    return () => clearTimeout(timer)
  }, [searchTerm])
  
  // Debounce year filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedYears(selectedYears)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedYears])
  
  // Debounce quarter filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuarters(selectedQuarters)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedQuarters])
  
  // Debounce department filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDepartments(selectedDepartments)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedDepartments])
  
  // Debounce role filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRoles(selectedRoles)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedRoles])
  
  // Debounce location filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedLocations(selectedLocations)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedLocations])

  // ============================================================================
  // Filter Options (Dynamic)
  // ============================================================================

  // Get all departments from employees (dynamic filter options)
  const getFilteredDepartments = useMemo(() => {
    return [...new Set(allEmployees.map(emp => emp.department).filter(Boolean))].sort()
  }, [allEmployees])

  // Get designations/roles based on selected departments (cascading filter)
  const getFilteredRoles = useMemo(() => {
    if (selectedDepartments.length === 0) {
      // If no department selected, show all designations from employees
      return [...new Set(allEmployees
        .map(emp => emp.designation)
        .filter(Boolean)
      )].sort()
    } else {
      // Only show designations that belong to selected departments
      return [...new Set(allEmployees
        .filter(emp =>
          emp.department &&
          selectedDepartments.includes(emp.department) &&
          emp.designation
        )
        .map(emp => emp.designation)
        .filter(Boolean)
      )].sort()
    }
  }, [allEmployees, selectedDepartments])

  // Get unique locations for filter dropdown (exactly like Skills.jsx)
  const getFilteredLocations = useMemo(() => {
    return [...new Set(allEmployees.map(emp => emp.city || emp.location).filter(Boolean))].sort()
  }, [allEmployees])

  // Generate year options dynamically from KRA years in allocations (only show years from created KRAs)
  const getYearOptions = useMemo(() => {
    const allYears = new Set()
    allocations.forEach(alloc => {
      const kraAllocations = alloc.allocation_data?.kra_allocations || []
      kraAllocations.forEach(kra => {
        const kraYear = kra.kra_year
        if (kraYear !== null && kraYear !== undefined) {
          // Handle both string and number years
          const yearNum = typeof kraYear === 'string' ? parseInt(kraYear) : kraYear
          if (!isNaN(yearNum)) {
            allYears.add(yearNum)
          }
        }
      })
    })
    
    // Only return years from actual KRAs (no default fallback)
    return Array.from(allYears).sort((a, b) => b - a).map(year => ({
      value: year.toString(),
      label: year.toString()
    }))
  }, [allocations])

  // Note: selectedYears starts as empty array, which means "All Years" by default

  // Quarter options
  const quarterOptions = [
    { value: 'Q1', label: 'Q1 (January - March)' },
    { value: 'Q2', label: 'Q2 (April - June)' },
    { value: 'Q3', label: 'Q3 (July - September)' },
    { value: 'Q4', label: 'Q4 (October - December)' }
  ]

  // Get current user's employee ID from email
  // Since brief API doesn't include email, we need to fetch it separately
  const getCurrentUserEmployeeId = useMemo(() => {
    // We'll fetch this separately via useEffect below
    return null
  }, [user?.email])
  
  // Fetch current user's employee ID separately
  useEffect(() => {
    const fetchCurrentUserEmployeeId = async () => {
      if (!user?.email) return
      
      try {
        const token = getCookie(TOKEN)
        if (!token) return
        
        // Fetch current user's employee data by email
        const response = await fetch(`${getApiBaseUrl()}/api/employees?email=${encodeURIComponent(user.email)}&limit=1`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          const data = await response.json()
          const employee = data.employees?.[0]
          if (employee) {
            setCurrentUserEmployeeId(employee.id)
          }
        }
      } catch (error) {
        console.error('Error fetching current user employee ID:', error)
      }
    }
    
    fetchCurrentUserEmployeeId()
  }, [user?.email])

  // Extract all employee IDs from hierarchy tree recursively
  const extractEmployeeIdsFromTree = (node) => {
    if (!node) return []
    const ids = [node.id]
    if (node.children && node.children.length > 0) {
      node.children.forEach(child => {
        ids.push(...extractEmployeeIdsFromTree(child))
      })
    }
    return ids
  }

  // Fetch current user's hierarchy to get all employees under them
  const fetchUserHierarchy = useCallback(async (employeeId) => {
    if (!employeeId) return
    
    setHierarchyLoading(true)
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch hierarchy employees
      const hierarchyResponse = await fetch(`${baseUrl}/api/employee-tree/employee/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let hierarchyIds = new Set()
      if (hierarchyResponse.ok) {
        const data = await hierarchyResponse.json()
        if (data.success && data.tree) {
          // Extract all employee IDs from the tree (including the root employee)
          const employeeIds = extractEmployeeIdsFromTree(data.tree)
          hierarchyIds = new Set(employeeIds)
          setHierarchyEmployeeIds(hierarchyIds)
        }
      } else {
        console.warn('Failed to fetch user hierarchy, will show all employees if permission allows')
      }
      
      // Fetch project team employees (employees from projects where user is PM)
      const projectTeamResponse = await fetch(`${baseUrl}/api/employee-tree/project-team-employees/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let projectTeamIds = new Set()
      if (projectTeamResponse.ok) {
        const projectData = await projectTeamResponse.json()
        if (projectData.success && projectData.employee_ids) {
          projectTeamIds = new Set(projectData.employee_ids)
          setProjectTeamEmployeeIds(projectTeamIds)
        }
      } else {
        console.warn('Failed to fetch project team employees')
      }
      
    } catch (err) {
      console.error('Error fetching user hierarchy or project team:', err)
      // If fetch fails, set empty sets (will rely on permission check)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
    } finally {
      setHierarchyLoading(false)
    }
  }, [])

  // ============================================================================
  // Build Filter Params for API
  // ============================================================================
  const getFilterParams = useCallback(() => {
    return {
      search: debouncedSearchTerm || undefined,
      year: debouncedYears.length > 0 ? debouncedYears.join(',') : undefined,
      quarter: debouncedQuarters.length > 0 ? debouncedQuarters.join(',') : undefined,
      department: debouncedDepartments.length > 0 ? debouncedDepartments.join(',') : undefined,
      role: debouncedRoles.length > 0 ? debouncedRoles.join(',') : undefined,
      location: debouncedLocations.length > 0 ? debouncedLocations.join(',') : undefined
    }
  }, [debouncedSearchTerm, debouncedYears, debouncedQuarters, debouncedDepartments, debouncedRoles, debouncedLocations])

  // ============================================================================
  // Fetch Allocations with Pagination
  // ============================================================================
  const fetchAllocations = useCallback(async (isLoadMore = false) => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('No authentication token')
      return
    }
    
    // Cancel any pending request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    abortControllerRef.current = new AbortController()
    
    const currentOffset = isLoadMore ? pagination.offset + pagination.limit : 0
    const filterParams = getFilterParams()
    
    // Generate cache key
    const cacheKey = generateCacheKey({
      offset: currentOffset,
      limit: DEFAULT_LIMIT,
      ...filterParams
    })
    
    // Check cache for non-load-more requests
    if (!isLoadMore) {
      const cachedData = getCachedData(cacheKey)
      if (cachedData) {
        setAllocations(cachedData.allocations)
        setPagination({
          offset: cachedData.offset,
          limit: cachedData.limit || DEFAULT_LIMIT,
          hasMore: cachedData.has_more,
          totalCount: cachedData.total_count
        })
        setInitialLoadComplete(true)
        setLoading(false)
        return
      }
    }
    
    // Set loading state
    if (isLoadMore) {
      setLoadingMore(true)
    } else {
      setLoading(true)
    }
    setError(null)
    
    try {
      const baseUrl = getApiBaseUrl()
      
      // Build URL with params
      const params = new URLSearchParams()
      params.append('limit', DEFAULT_LIMIT.toString())
      params.append('offset', currentOffset.toString())
      
      if (filterParams.search) params.append('search', filterParams.search)
      if (filterParams.year) params.append('year', filterParams.year)
      if (filterParams.quarter) params.append('quarter', filterParams.quarter)
      if (filterParams.department) params.append('department', filterParams.department)
      if (filterParams.role) params.append('role', filterParams.role)
      if (filterParams.location) params.append('location', filterParams.location)
      
      const url = `${baseUrl}/api/overall-kra-allocations?${params.toString()}`
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        signal: abortControllerRef.current.signal
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }
      
      const data = await response.json()
      
      // Update state
      if (isLoadMore) {
        // Append to existing allocations
        setAllocations(prev => {
          const existingIds = new Set(prev.map(a => a.id))
          const newAllocations = data.allocations.filter(a => !existingIds.has(a.id))
          return [...prev, ...newAllocations]
        })
      } else {
        // Replace allocations
        setAllocations(data.allocations || [])
        // Cache the data
        setCacheData(cacheKey, data)
      }
      
      setPagination({
        offset: data.offset || currentOffset,
        limit: data.limit || DEFAULT_LIMIT,
        hasMore: data.has_more || false,
        totalCount: data.total_count || 0
      })
      
      setInitialLoadComplete(true)
      
    } catch (err) {
      if (err.name === 'AbortError') {
        return // Ignore aborted requests
      }
      console.error('Error fetching allocations:', err)
      setError(err.message || 'Failed to fetch allocations')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [pagination.offset, pagination.limit, getFilterParams])

  // Load more allocations (for infinite scroll)
  const loadMoreAllocations = useCallback(() => {
    if (!pagination.hasMore || loadingMore || loading) return
    fetchAllocations(true)
  }, [pagination.hasMore, loadingMore, loading, fetchAllocations])

  // Reset and fetch with new filters
  const resetAndFetch = useCallback(() => {
    setAllocations([])
    setPagination(prev => ({ ...prev, offset: 0, hasMore: true }))
    setInitialLoadComplete(false)
    fetchAllocations(false)
  }, [fetchAllocations])

  // ============================================================================
  // Effects
  // ============================================================================
  
  // Initial load on component mount
  useEffect(() => {
    // Fetch on initial mount
    fetchAllocations(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount
  
  // Filter change handler (after initial load)
  useEffect(() => {
    // Skip on initial mount - the above effect handles that
    if (isInitialMount.current) {
      isInitialMount.current = false
      return
    }
    // Filters changed, reset and fetch
    resetAndFetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchTerm, debouncedYears, debouncedQuarters, debouncedDepartments, debouncedRoles, debouncedLocations])

  // Infinite scroll with IntersectionObserver
  useEffect(() => {
    if (!loadMoreTriggerRef.current || !pagination.hasMore || loadingMore || loading) return
    
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && pagination.hasMore && !loadingMore && !loading) {
          loadMoreAllocations()
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    )
    
    observer.observe(loadMoreTriggerRef.current)
    return () => observer.disconnect()
  }, [pagination.hasMore, loadingMore, loading, loadMoreAllocations])

  // Generate allocations
  const handleGenerateAllocations = async () => {
    if (!hasPermission('kra-edit')) {
      alert('You do not have permission to generate allocations.')
      return
    }

    // For generation, we need at least one year
    if (selectedYears.length === 0) {
      alert('Please select at least one year to generate allocations.')
      return
    }

    setGenerating(true)
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Generate for each selected year
      let totalCreated = 0
      let totalUpdated = 0
      
      for (const year of selectedYears) {
        const response = await fetch(`${baseUrl}/api/overall-kra-allocations/generate`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            year: parseInt(year)
          })
        })
        
        if (response.ok) {
          const data = await response.json()
          totalCreated += data.created || 0
          totalUpdated += data.updated || 0
        } else {
          const errorData = await response.json()
          console.error(`Error generating allocations for year ${year}:`, errorData.error)
        }
      }
      
      alert(`Successfully generated allocations! Created: ${totalCreated}, Updated: ${totalUpdated}`)
      await fetchAllocations() // Refresh the list
    } catch (err) {
      console.error('Error generating allocations:', err)
      setError('Failed to generate allocations')
    } finally {
      setGenerating(false)
    }
  }

  // Fetch user hierarchy when current user employee ID is available
  useEffect(() => {
    const canViewAll = hasPermission('view-all-kra-list')
    
    if (canViewAll) {
      // If user has view-all permission, clear filters (show all)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
      return
    }
    
    // Fetch hierarchy and project team if employee ID is available
    if (currentUserEmployeeId) {
      fetchUserHierarchy(currentUserEmployeeId)
    }
  }, [currentUserEmployeeId, fetchUserHierarchy, hasPermission])

  // Helper to get quarter from date
  const getQuarterFromDate = (dateString) => {
    if (!dateString) return null
    const date = new Date(dateString)
    const month = date.getMonth() + 1 // 1-12
    if (month <= 3) return 'Q1'
    if (month <= 6) return 'Q2'
    if (month <= 9) return 'Q3'
    return 'Q4'
  }

  // Extract numeric weight from a goal, supporting multiple possible field names
  const getGoalWeight = (goal) => {
    const possibleKeys = [
      'weight',
      'weightage',
      'weightage_percentage',
      'weightage_percent',
      'goal_weight'
    ]
    for (const key of possibleKeys) {
      if (goal && goal[key] !== undefined && goal[key] !== null) {
        const raw = goal[key]
        if (typeof raw === 'number') {
          if (!Number.isNaN(raw)) return raw
        } else if (typeof raw === 'string') {
          // Extract first float from strings like "20%", "20.5 percent"
          const match = raw.match(/\d+(?:\.\d+)?/)
          if (match) {
            const num = parseFloat(match[0])
            if (!Number.isNaN(num)) return num
          }
        }
      }
    }
    return null
  }

  // Helper to check if goal matches quarter filter
  const goalMatchesQuarterFilter = (goal) => {
    if (!goal.start_date) return false
    
    const goalQuarter = getQuarterFromDate(goal.start_date)
    
    // Check quarter filter
    if (selectedQuarters.length > 0 && !selectedQuarters.includes(goalQuarter)) {
      return false
    }
    
    return true
  }


  // Toggle sort order
  const handleSortToggle = () => {
    if (sortOrder === null) {
      setSortOrder('desc') // Start with descending (highest rating first)
    } else if (sortOrder === 'desc') {
      setSortOrder('asc') // Then ascending (lowest rating first)
    } else {
      setSortOrder(null) // Then no sort
    }
  }

  // Check if KRA matches year filter
  const kraMatchesYearFilter = (kra) => {
    const kraYear = kra.kra_year
    if (kraYear === null || kraYear === undefined) return false
    
    // Handle both string and number years
    const yearNum = typeof kraYear === 'string' ? parseInt(kraYear) : kraYear
    if (isNaN(yearNum)) return false
    
    // Check year filter - if no years selected, show all (default to all years)
    if (selectedYears.length > 0) {
      if (!selectedYears.includes(yearNum.toString())) {
        return false
      }
    }
    
    return true
  }

  // Calculate weighted average rating for a KRA (completed goals only)
  // Using Boosted Weighted Rating Formula: Σ(Rᵢ × Wᵢ) / 100
  // Where Rᵢ = Rating of each goal (out of 5), Wᵢ = Weight of each goal (in %)
  const calculateKraWeightedRating = (kra) => {
    const goals = kra.goals || []
    const goalsForKra = goals.filter(g =>
      (g?.status || '').toLowerCase() === 'completed' &&
      g?.goal_rating !== undefined && g?.goal_rating !== null &&
      !Number.isNaN(Number(g.goal_rating))
    )

    if (goalsForKra.length === 0) return null

    let weightedSum = 0
    goalsForKra.forEach(goal => {
      let weight = getGoalWeight(goal)
      const rating = Number(goal.goal_rating)
      
      // Skip if weight or rating is invalid
      if (weight === null || Number.isNaN(weight) || Number.isNaN(rating)) {
        return
      }
      
      // Multiply each goal's rating by its weight (weight is already in percentage)
      weightedSum += weight * rating
    })

    // Divide by 100 because weights are percentage-based
    // Formula: Σ(Rᵢ × Wᵢ) / 100
    const overallRating = weightedSum / 100
    
    // Ensure within 0-5 range
    return Math.max(0, Math.min(5, overallRating))
  }

  // Calculate weighted average self rating for a KRA (completed goals only)
  // Using the same formula as manager's rating but with self_rating
  const calculateKraWeightedSelfRating = (kra) => {
    const goals = kra.goals || []
    const goalsForKra = goals.filter(g =>
      (g?.status || '').toLowerCase() === 'completed' &&
      g?.self_rating !== undefined && g?.self_rating !== null &&
      !Number.isNaN(Number(g.self_rating))
    )

    if (goalsForKra.length === 0) return null

    let weightedSum = 0
    goalsForKra.forEach(goal => {
      let weight = getGoalWeight(goal)
      const selfRating = Number(goal.self_rating)
      
      // Skip if weight or self rating is invalid
      if (weight === null || Number.isNaN(weight) || Number.isNaN(selfRating)) {
        return
      }
      
      // Multiply each goal's self rating by its weight (weight is already in percentage)
      weightedSum += weight * selfRating
    })

    // Divide by 100 because weights are percentage-based
    // Formula: Σ(Rᵢ × Wᵢ) / 100
    const overallRating = weightedSum / 100
    
    // Ensure within 0-5 range
    return Math.max(0, Math.min(5, overallRating))
  }

  // Calculate overall rating for an employee (average of all KRA ratings)
  const calculateOverallRating = (kraAllocations) => {
    if (!kraAllocations || kraAllocations.length === 0) return 0
    
    const ratings = kraAllocations
      .map(kra => {
        // Use calculated weighted rating if available, otherwise use kra_rating
        const calculatedRating = calculateKraWeightedRating(kra)
        return calculatedRating !== null ? calculatedRating : kra.kra_rating
      })
      .filter(rating => rating !== null && rating !== undefined && !Number.isNaN(rating))
    
    if (ratings.length === 0) return 0
    
    const sum = ratings.reduce((a, b) => a + b, 0)
    return (sum / ratings.length).toFixed(2)
  }

  // Calculate overall self rating for an employee (average of all KRA self ratings)
  const calculateOverallSelfRating = (kraAllocations) => {
    if (!kraAllocations || kraAllocations.length === 0) return 0
    
    const selfRatings = kraAllocations
      .map(kra => {
        // Use calculated weighted self rating if available
        const calculatedSelfRating = calculateKraWeightedSelfRating(kra)
        return calculatedSelfRating
      })
      .filter(rating => rating !== null && rating !== undefined && !Number.isNaN(rating))
    
    if (selfRatings.length === 0) return 0
    
    const sum = selfRatings.reduce((a, b) => a + b, 0)
    return (sum / selfRatings.length).toFixed(2)
  }

  // Allocations are now filtered by backend - only apply hierarchy permission and sorting on frontend
  const filteredAllocations = useMemo(() => {
    let filtered = allocations

    // Filter by hierarchy permission (frontend only)
    // If user has 'view-all-kra-list' permission, show all employees
    // Otherwise, show only employees in their hierarchy OR from projects where they are PM
    if (!hasPermission('view-all-kra-list')) {
      const allowedEmployeeIds = new Set([
        ...hierarchyEmployeeIds,
        ...projectTeamEmployeeIds
      ])
      
      if (allowedEmployeeIds.size > 0) {
        filtered = filtered.filter(alloc => {
          const employee = alloc.employee
          if (!employee) return false
          return allowedEmployeeIds.has(employee.id)
        })
      } else if (currentUserEmployeeId) {
        filtered = filtered.filter(alloc => {
          const employee = alloc.employee
          return employee && employee.id === currentUserEmployeeId
        })
      } else {
        filtered = []
      }
    }

    // Sort by overall rating if sort order is set
    if (sortOrder) {
      filtered = [...filtered].sort((a, b) => {
        const kraAllocationsA = a.allocation_data?.kra_allocations || []
        const kraAllocationsB = b.allocation_data?.kra_allocations || []
        const ratingA = parseFloat(calculateOverallRating(kraAllocationsA)) || 0
        const ratingB = parseFloat(calculateOverallRating(kraAllocationsB)) || 0
        
        if (sortOrder === 'desc') {
          return ratingB - ratingA
        } else {
          return ratingA - ratingB
        }
      })
    }

    return filtered
  }, [allocations, sortOrder, hasPermission, hierarchyEmployeeIds, projectTeamEmployeeIds, currentUserEmployeeId])

  // Get display years text
  const getYearsDisplayText = () => {
    if (selectedYears.length === 0) return 'All Years'
    if (selectedYears.length === 1) return selectedYears[0]
    return `${selectedYears.length} years`
  }

  // Get display quarters text
  const getQuartersDisplayText = () => {
    if (selectedQuarters.length === 0) return 'All Quarters'
    if (selectedQuarters.length === 1) {
      const quarter = quarterOptions.find(q => q.value === selectedQuarters[0])
      return quarter ? quarter.label.split(' ')[0] : selectedQuarters[0]
    }
    return `${selectedQuarters.length} quarters selected`
  }

  // Clear all filters
  const clearFilters = useCallback(() => {
    setSearchTerm('')
    setSelectedYears([])
    setSelectedQuarters([])
    setSelectedDepartments([])
    setSelectedRoles([])
    setSelectedLocations([])
    invalidateAllocationsCache()
  }, [])

  // Count active filters (excluding search term)
  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (selectedYears.length > 0 && selectedYears.length < getYearOptions.length) count++
    if (selectedQuarters.length > 0) count++
    if (selectedDepartments.length > 0) count++
    if (selectedRoles.length > 0) count++
    if (selectedLocations.length > 0) count++
    return count
  }, [selectedYears, selectedQuarters, selectedDepartments, selectedRoles, selectedLocations, getYearOptions.length])

  // Export allocations to Excel
  const handleExportAllocations = () => {
    try {
      if (filteredAllocations.length === 0) {
        alert('No data to export. Please adjust your filters.')
        return
      }

      // Build export data array
      const exportData = []

      // Iterate through filtered allocations
      filteredAllocations.forEach((allocation) => {
        const employee = allocation.employee
        if (!employee) return

        const kraAllocations = allocation.allocation_data?.kra_allocations || []
        
        // Get KRA years (semicolon-separated)
        const kraYears = [...new Set(
          kraAllocations
            .map(kra => kra.kra_year)
            .filter(year => year !== null && year !== undefined)
            .map(year => typeof year === 'string' ? year : year.toString())
        )].sort().join(';')

        // Build Goals Count column: "KRA title1 - goals: N; KRA title2 - goals: N; ..."
        const goalsCountList = kraAllocations
          .map(kra => {
            const kraTitle = kra.kra_name || kra.kra_title || 'N/A'
            const goalsCount = (kra.goals || []).length
            return `${kraTitle} - goals: ${goalsCount}`
          })
          .join('; ')

        // Calculate overall goals count (sum of all goals across all KRAs)
        const overallGoalsCount = kraAllocations.reduce((total, kra) => {
          return total + (kra.goals || []).length
        }, 0)

        // Calculate overall self rating (weighted average across all KRAs)
        const selfRatings = kraAllocations
          .map(kra => calculateKraWeightedSelfRating(kra))
          .filter(rating => rating !== null && rating !== undefined)
        
        const overallSelfRating = selfRatings.length > 0
          ? (selfRatings.reduce((sum, rating) => sum + rating, 0) / selfRatings.length).toFixed(2)
          : ''

        // Calculate overall manager rating (weighted average across all KRAs)
        const managerRatings = kraAllocations
          .map(kra => {
            const calculatedRating = calculateKraWeightedRating(kra)
            return calculatedRating !== null ? calculatedRating : kra.kra_rating
          })
          .filter(rating => rating !== null && rating !== undefined && !Number.isNaN(rating))
        
        const overallManagerRating = managerRatings.length > 0
          ? (managerRatings.reduce((sum, rating) => sum + rating, 0) / managerRatings.length).toFixed(2)
          : ''


        exportData.push({
          'Employee ID': employee.employee_id || employee.id || '',
          'Employee Name': `${employee.first_name || ''} ${employee.last_name || ''}`.trim(),
          'Reporting Manager': employee.reporting_manager_name || '',
          'Designation': employee.designation || employee.title || '',
          'Department': employee.department || '',
          'KRA List Count': kraAllocations.length,
          'KRA Years': kraYears || '',
          'Goals Count': goalsCountList || '',
          'Overall Goals Count': overallGoalsCount,
          'Self Rating': overallSelfRating || '',
          'Manager Rating': overallManagerRating || ''
        })
      })

      if (exportData.length === 0) {
        alert('No data to export. Please adjust your filters.')
        return
      }

      // Create worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData)

      // Set column widths
      const columnWidths = [
        { wch: 12 }, // Employee ID
        { wch: 25 }, // Employee Name
        { wch: 20 }, // Reporting Manager
        { wch: 20 }, // Designation
        { wch: 20 }, // Department
        { wch: 12 }, // KRA List Count
        { wch: 20 }, // KRA Years
        { wch: 50 }, // Goals Count
        { wch: 18 }, // Overall Goals Count
        { wch: 12 }, // Self Rating
        { wch: 14 }  // Manager Rating
      ]
      worksheet['!cols'] = columnWidths

      // Create workbook
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'KRA Allocations')

      // Generate filename with current date
      const date = new Date()
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      const filename = `kra_allocations_export_${dateStr}.xlsx`

      // Download file
      XLSX.writeFile(workbook, filename)
    } catch (err) {
      console.error('Error exporting allocations:', err)
      alert('Failed to export allocations. Please try again.')
    }
  }

  // Toggle employee expansion
  const toggleEmployeeExpansion = (employeeId) => {
    setExpandedEmployees(prev => {
      const newSet = new Set(prev)
      if (newSet.has(employeeId)) {
        newSet.delete(employeeId)
      } else {
        newSet.add(employeeId)
      }
      return newSet
    })
  }

  // Toggle KRA expansion
  const toggleKRAExpansion = (employeeId, kraId) => {
    const key = `${employeeId}-${kraId}`
    setExpandedKRAs(prev => {
      const newSet = new Set(prev)
      if (newSet.has(key)) {
        newSet.delete(key)
      } else {
        newSet.add(key)
      }
      return newSet
    })
  }

  // Expand all KRAs for all employees
  const expandAllKRAs = () => {
    const allKRAKeys = new Set()
    const allEmployeeIds = new Set()
    
    filteredAllocations.forEach((allocation) => {
      const employee = allocation.employee
      if (!employee) return
      
      const employeeId = employee.id
      allEmployeeIds.add(employeeId) // Add employee ID to expand employees
      
      const kraAllocations = allocation.allocation_data?.kra_allocations || []
      
      kraAllocations.forEach((kra, kraIndex) => {
        const kraKey = `${employeeId}-${kra.kra_id || kraIndex}`
        allKRAKeys.add(kraKey)
      })
    })
    
    // Expand both employees and KRAs
    setExpandedEmployees(allEmployeeIds)
    setExpandedKRAs(allKRAKeys)
  }

  // Collapse all KRAs
  const collapseAllKRAs = () => {
    setExpandedEmployees(new Set())
    setExpandedKRAs(new Set())
  }

  // Toggle expand/collapse all KRAs
  const toggleExpandAllKRAs = () => {
    const allKRAKeys = new Set()
    const allEmployeeIds = new Set()
    
    filteredAllocations.forEach((allocation) => {
      const employee = allocation.employee
      if (!employee) return
      
      const employeeId = employee.id
      allEmployeeIds.add(employeeId)
      
      const kraAllocations = allocation.allocation_data?.kra_allocations || []
      
      kraAllocations.forEach((kra, kraIndex) => {
        const kraKey = `${employeeId}-${kra.kra_id || kraIndex}`
        allKRAKeys.add(kraKey)
      })
    })
    
    // Check if both employees and KRAs are all expanded
    const allEmployeesExpanded = allEmployeeIds.size > 0 && Array.from(allEmployeeIds).every(id => expandedEmployees.has(id))
    const allKRAsExpanded = allKRAKeys.size > 0 && Array.from(allKRAKeys).every(key => expandedKRAs.has(key))
    const allExpanded = allEmployeesExpanded && allKRAsExpanded
    
    if (allExpanded) {
      collapseAllKRAs()
    } else {
      expandAllKRAs()
    }
  }

  // Check if all KRAs and employees are expanded
  const areAllKRAsExpanded = useMemo(() => {
    const allKRAKeys = new Set()
    const allEmployeeIds = new Set()
    
    filteredAllocations.forEach((allocation) => {
      const employee = allocation.employee
      if (!employee) return
      
      const employeeId = employee.id
      allEmployeeIds.add(employeeId)
      
      const kraAllocations = allocation.allocation_data?.kra_allocations || []
      
      kraAllocations.forEach((kra, kraIndex) => {
        const kraKey = `${employeeId}-${kra.kra_id || kraIndex}`
        allKRAKeys.add(kraKey)
      })
    })
    
    // Check if both employees and KRAs are all expanded
    const allEmployeesExpanded = allEmployeeIds.size > 0 && Array.from(allEmployeeIds).every(id => expandedEmployees.has(id))
    const allKRAsExpanded = allKRAKeys.size > 0 && Array.from(allKRAKeys).every(key => expandedKRAs.has(key))
    
    return allEmployeesExpanded && allKRAsExpanded
  }, [filteredAllocations, expandedKRAs, expandedEmployees])

  // Format date helper
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  // Get status color helper
  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return 'bg-green-100 text-green-800'
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'on-hold':
      case 'on_hold':
        return 'bg-yellow-100 text-yellow-800'
      case 'pending':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  // Format status display text
  const formatStatusDisplay = (status) => {
    if (!status) return 'N/A'
    if (status.toLowerCase() === 'in_progress' || status.toLowerCase() === 'in-progress') {
      return 'In Progress'
    }
    return status
  }

  // Check if description is long (more than 2 lines)
  const isLongDescription = (text) => {
    if (!text) return false
    // Rough estimate: if text is longer than ~100 characters, it's likely more than 2 lines
    return text.length > 100
  }

  // Handle goal click to show details in modal
  const handleGoalClick = (goal, kra, employee) => {
    setSelectedGoal({
      ...goal,
      kra_name: kra.kra_name,
      employee_name: `${employee.first_name} ${employee.last_name}`,
      employee_id: employee.employee_id || employee.id
    })
    setShowGoalDetailModal(true)
  }

  // Render fractional star rating (supports halves) e.g., 3.5, 2.08
  // Using the same SVG format as EmployeeProfile.jsx
  const renderFractionalStarRating = (rating) => {
    if (!rating || rating === 0) return null
    
    const stars = []
    const starPath = "M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
    
    for (let i = 0; i < 5; i++) {
      const remainder = rating - i
      const fillPercent = Math.max(0, Math.min(1, remainder)) * 100
      stars.push(
        <span key={i} className="relative inline-block w-4 h-4" style={{ lineHeight: 0 }}>
          {/* Background star (unfilled) */}
          <svg
            className="absolute inset-0 w-4 h-4 text-gray-300"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d={starPath} />
          </svg>
          {/* Foreground star (filled portion) */}
          <svg
            className="absolute inset-0 w-4 h-4 text-yellow-400"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
            style={{ clipPath: `inset(0 ${100 - fillPercent}% 0 0)` }}
          >
            <path d={starPath} />
          </svg>
        </span>
      )
    }
    return <div className="flex items-center gap-0.5">{stars}</div>
  }

  // Render star rating (for goals - simple version)
  const renderStarRating = (rating) => {
    if (!rating || rating === 0) return null
    
    const stars = []
    const fullStars = Math.floor(rating)
    const hasHalfStar = rating % 1 >= 0.5
    
    for (let i = 0; i < 5; i++) {
      const isFilled = i < fullStars || (i === fullStars && hasHalfStar)
      stars.push(
        <svg
          key={i}
          className={`w-4 h-4 ${isFilled ? 'text-yellow-400' : 'text-gray-300'}`}
          fill="currentColor"
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      )
    }
    
    return (
      <div className="flex items-center gap-0.5">
        {stars}
        <span className="text-xs text-slate-600 ml-1">({rating}/5)</span>
      </div>
    )
  }

  if (!hasPermission('kra-view')) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600">You don't have permission to view Overall KRA Allocations.</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <p className="text-red-800">Error: {error}</p>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-red-600 hover:text-red-800 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Filters and Actions */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-2 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 flex-1">
              {/* <h2 className="text-base font-semibold text-slate-900">Overall KRA ratings</h2> */}
              
              {/* Search Input */}
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                </div>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search Employee..."
                  className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              {/* Total Employees Count */}
              <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg">
                <svg className="w-3.5 h-3.5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <span className="text-slate-900 font-semibold">
                  {filteredAllocations.length}
                  {pagination.totalCount > filteredAllocations.length && ` / ${pagination.totalCount}`}
                </span>
                <span className="text-slate-600">Employee{pagination.totalCount !== 1 ? 's' : ''} with KRA</span>
              </div>

              {/* Expand/Collapse All KRA Button */}
              {filteredAllocations.length > 0 && (
                <button
                  onClick={toggleExpandAllKRAs}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  title={areAllKRAsExpanded ? "Collapse All KRAs" : "Expand All KRAs to show all goals"}
                >
                  {areAllKRAsExpanded ? (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7"/>
                      </svg>
                      Collapse All KRA
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/>
                      </svg>
                      Expand All KRA
                    </>
                  )}
                </button>
              )}

              {/* Sort Button */}
              <button
                onClick={handleSortToggle}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 border ${
                  sortOrder === null
                    ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    : sortOrder === 'desc'
                    ? 'bg-green-800 text-white border-green-800'
                    : 'bg-green-700 text-white border-green-700'
                }`}
                title={sortOrder === null ? 'Sort by rating' : sortOrder === 'desc' ? 'Sorting: Highest first' : 'Sorting: Lowest first'}
              >
                {sortOrder === 'desc' ? (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"/>
                  </svg>
                ) : sortOrder === 'asc' ? (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10l7-7m0 0l7 7m-7-7v18"/>
                  </svg>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/>
                  </svg>
                )}
                <span className="text-xs">Sort</span>
              </button>

              {/* Export Button */}
              <button
                onClick={handleExportAllocations}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 border bg-green-800 text-white border-green-800 hover:bg-green-900"
                title="Export to Excel"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
                <span className="text-xs">Export</span>
              </button>
              
              {/* Filters Button */}
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 border ${
                  showFilters || activeFiltersCount > 0
                    ? 'bg-green-700 text-white border-green-700'
                    : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
                </svg>
                Filters
                {activeFiltersCount > 0 && (
                  <span className="bg-white text-green-700 text-xs font-bold px-1.5 py-0.5 rounded-full">
                    {activeFiltersCount}
                  </span>
                )}
                <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Filters Panel */}
        {showFilters && (
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Filter Options</h3>
              <button
                onClick={() => setShowFilters(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div className="px-4 py-3">
              <div className="flex flex-col md:flex-row gap-3">
                {/* Year Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Year"
                    options={getYearOptions}
                    selectedValues={selectedYears}
                    onSelectionChange={setSelectedYears}
                    placeholder={selectedYears.length === 0 || selectedYears.length === getYearOptions.length ? "All Years" : `${selectedYears.length} selected`}
                    searchPlaceholder="Filter years..."
                  />
                </div>
                
                {/* Quarter Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Quarter"
                    options={quarterOptions}
                    selectedValues={selectedQuarters}
                    onSelectionChange={setSelectedQuarters}
                    placeholder="All Quarters"
                    searchPlaceholder="Filter quarters..."
                  />
                </div>

                {/* Department Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Department"
                    options={getFilteredDepartments.map(dept => ({ value: dept, label: dept }))}
                    selectedValues={selectedDepartments}
                    onSelectionChange={(values) => {
                      // When department changes, clear role filter if selected roles are no longer valid
                      setSelectedDepartments(values)
                      if (values.length === 0 ||
                        selectedRoles.length === 0 ||
                        selectedRoles.some(role => {
                          // Check if this role still exists in the new department filter
                          const roleExists = allEmployees.some(emp =>
                            emp.designation === role &&
                            (values.length === 0 || values.includes(emp.department))
                          )
                          return !roleExists
                        })) {
                        // Keep valid roles, remove invalid ones
                        if (values.length > 0) {
                          const validRoles = selectedRoles.filter(role => {
                            return allEmployees.some(emp =>
                              emp.designation === role &&
                              values.includes(emp.department)
                            )
                          })
                          setSelectedRoles(validRoles)
                        }
                        // If no departments selected, keep all roles
                      }
                    }}
                    placeholder="All Departments"
                    searchPlaceholder="Filter departments..."
                  />
                </div>

                {/* Role Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Role"
                    options={getFilteredRoles.map(role => ({ value: role, label: role }))}
                    selectedValues={selectedRoles}
                    onSelectionChange={setSelectedRoles}
                    placeholder={selectedDepartments.length > 0 ? "Filtered by Department" : "All Roles"}
                    searchPlaceholder="Filter roles/designations..."
                  />
                </div>

                {/* Location Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Location"
                    options={getFilteredLocations.map(location => ({ value: location, label: location }))}
                    selectedValues={selectedLocations}
                    onSelectionChange={setSelectedLocations}
                    placeholder="All Locations"
                    searchPlaceholder="Filter locations..."
                  />
                </div>

              </div>
              
              {/* Clear Filters Button */}
              <div className="mt-3 flex justify-end">
                <button
                  onClick={clearFilters}
                  className="text-sm text-slate-600 hover:text-slate-800 transition-colors"
                  disabled={activeFiltersCount === 0 && !searchTerm}
                >
                  Clear all filters
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Filters Display */}
        {activeFiltersCount > 0 ? (
          <div className="px-4 py-3 border-b border-slate-200">
            <div className="flex items-center gap-2 text-sm text-slate-600 flex-wrap">
              <span className="font-medium">Active Filters:</span>
              {selectedYears.length > 0 && getYearOptions.length > 0 && selectedYears.length < getYearOptions.length && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedYears.length === 1 ? selectedYears[0] : `${selectedYears.length} years`}
                </span>
              )}
              {selectedQuarters.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {getQuartersDisplayText()}
                </span>
              )}
              {selectedDepartments.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedDepartments.length === 1 ? selectedDepartments[0] : `${selectedDepartments.length} departments`}
                </span>
              )}
              {selectedRoles.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedRoles.length === 1 ? selectedRoles[0] : `${selectedRoles.length} roles`}
                </span>
              )}
              {selectedLocations.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedLocations.length === 1 ? selectedLocations[0] : `${selectedLocations.length} locations`}
                </span>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Allocations List */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-4">
          {(loading || hierarchyLoading || !initialLoadComplete) ? (
            <div className="flex justify-center items-center py-12">
              <div className="w-8 h-8 border-4 border-green-200 border-t-green-800 rounded-full animate-spin"></div>
              <span className="ml-3 text-slate-600">Loading allocations...</span>
            </div>
          ) : filteredAllocations.length === 0 ? (
            <div className="text-center py-12">
              <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">No Allocations Found</h3>
              <p className="text-slate-600 mb-4">
                {searchTerm
                  ? 'No employees match your search criteria'
                  : !hasPermission('view-all-kra-list') && hierarchyEmployeeIds.size === 0 && projectTeamEmployeeIds.size === 0 && currentUserEmployeeId
                    ? 'No employees found in your hierarchy or project teams. You can only view KRA allocations for employees who report to you or are in your project teams.'
                    : selectedYears.length === 0 && selectedQuarters.length === 0
                      ? 'Please select at least one filter (Year or Quarter) to view allocations, or click "Generate Allocations" to create them.'
                      : 'No allocations found matching the selected filters. Click "Generate Allocations" to create them.'
                }
              </p>
              {hasPermission('kra-edit') && !searchTerm && selectedYears.length > 0 && (
                <button
                  onClick={handleGenerateAllocations}
                  disabled={generating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-green-800 text-white rounded-lg hover:bg-green-900 transition-colors disabled:opacity-50"
                >
                  Generate Allocations
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAllocations.map((allocation) => {
                const employee = allocation.employee
                if (!employee) return null
                
                const employeeId = employee.id
                const isExpanded = expandedEmployees.has(employeeId)
                const kraAllocations = allocation.allocation_data?.kra_allocations || []
                const overallRating = calculateOverallRating(kraAllocations)
                const overallSelfRating = calculateOverallSelfRating(kraAllocations)
                
                return (
                  <div key={allocation.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                    {/* Employee Header */}
                    <button
                      onClick={() => toggleEmployeeExpansion(employeeId)}
                      className="w-full text-left p-3 hover:bg-slate-50 transition-colors flex justify-between items-center"
                    >
                      <div className="flex items-center gap-2">
                        <svg
                          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                        </svg>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-semibold text-slate-900">
                              {employee.first_name} {employee.last_name}
                            </span>
                            <span className="text-xs text-slate-500">
                              ({employee.employee_id || `EMP-${employee.id}`})
                            </span>
                          </div>
                          {kraAllocations.length > 0 && (
                            <span className="px-1.5 py-0.5 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
                              {kraAllocations.length} KRA{kraAllocations.length !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {/* Self Rating */}
                        {overallSelfRating > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-500">Self:</span>
                            {renderFractionalStarRating(parseFloat(overallSelfRating))}
                            <span className="text-sm font-semibold text-slate-900">({overallSelfRating}/5)</span>
                          </div>
                        )}
                        {/* Manager Rating */}
                        {overallRating > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-slate-500">Manager:</span>
                            {renderFractionalStarRating(parseFloat(overallRating))}
                            <span className="text-sm font-semibold text-slate-900">({overallRating}/5)</span>
                          </div>
                        )}
                      </div>
                    </button>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50 p-3 space-y-2">
                        {kraAllocations.length === 0 ? (
                          <p className="text-sm text-slate-500 text-center py-4">
                            No KRA allocations found for this employee
                          </p>
                        ) : (
                          kraAllocations.map((kra, kraIndex) => {
                            const goalsCount = kra.goals?.length || 0
                            const kraKey = `${employeeId}-${kra.kra_id || kraIndex}`
                            const isKRAExpanded = expandedKRAs.has(kraKey)
                            // Calculate accurate KRA rating using weighted formula
                            const kraWeightedRating = calculateKraWeightedRating(kra)
                            const kraSelfRating = calculateKraWeightedSelfRating(kra)
                            const kraRating = kraWeightedRating !== null ? kraWeightedRating : kra.kra_rating
                            
                            return (
                              <div key={kra.kra_id || kraIndex} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                                {/* KRA Header - Clickable to toggle goals */}
                                <button
                                  onClick={() => toggleKRAExpansion(employeeId, kra.kra_id || kraIndex)}
                                  className="w-full text-left p-2.5 hover:bg-slate-50 transition-colors flex justify-between items-center"
                                >
                                  <div className="flex items-center gap-2 flex-1">
                                    <svg
                                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isKRAExpanded ? 'rotate-90' : ''}`}
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                                    </svg>
                                    <div className="flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-sm font-medium text-slate-900">
                                          KRA: {kra.kra_name}
                                        </span>
                                        {goalsCount > 0 && (
                                          <span className="px-1.5 py-0.5 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
                                            {goalsCount} Goal{goalsCount !== 1 ? 's' : ''}
                                          </span>
                                        )}
                                        {(kra.kra_year || allocation.year) && (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                                            {kra.kra_year || allocation.year}
                                          </span>
                                        )}
                                        {(() => {
                                          return (
                                            <div className="flex items-center gap-2">
                                              {/* Self Rating */}
                                              {kraSelfRating !== null && (
                                                <div className="flex items-center gap-1">
                                                  <span className="text-[10px] text-slate-500">Self:</span>
                                                  {renderFractionalStarRating(kraSelfRating)}
                                                  <span className="text-[10px] text-slate-600">({kraSelfRating.toFixed(2)}/5)</span>
                                                </div>
                                              )}
                                              {/* Manager's Rating */}
                                              {kraRating && (
                                                <div className="flex items-center gap-1">
                                                  <span className="text-[10px] text-slate-500">Manager:</span>
                                                  {renderFractionalStarRating(kraRating)}
                                                  <span className="text-[10px] text-slate-600">({Number(kraRating).toFixed(2)}/5)</span>
                                                </div>
                                              )}
                                            </div>
                                          )
                                        })()}
                                      </div>
                                    </div>
                                  </div>
                                </button>
                                
                                {/* Goals Table - Collapsible */}
                                {isKRAExpanded && (
                                  <div className="border-t border-slate-200 bg-slate-50">
                                    {goalsCount > 0 ? (
                                      <div className="p-2">
                                        <div className="overflow-x-auto">
                                          <table className="w-full text-xs table-fixed">
                                            <thead className="bg-slate-100">
                                              <tr>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '250px' }}>Goal Description</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '80px' }}>Quarter</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '110px' }}>Start Date</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '110px' }}>End Date</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '100px' }}>Status</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '90px' }}>Weightage</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '120px' }}>Self Rating</th>
                                                <th className="px-2 py-1.5 text-left font-semibold text-slate-700 text-xs" style={{ width: '120px' }}>Rating</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200 bg-white">
                                              {kra.goals.map((goal, goalIndex) => (
                                                  <tr 
                                                    key={goal.goal_id || goalIndex} 
                                                    onClick={() => handleGoalClick(goal, kra, employee)}
                                                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                                                    title="Click to view full goal details"
                                                  >
                                                    <td className="px-2 py-2" style={{ width: '250px' }}>
                                                      <div className="flex items-start gap-2">
                                                        <svg className="w-3.5 h-3.5 text-green-800 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                                                        </svg>
                                                        <span 
                                                          className="text-slate-900 text-xs flex-1"
                                                          style={{
                                                            display: '-webkit-box',
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: 'vertical',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis'
                                                          }}
                                                        >
                                                          {goal.goal_description}
                                                        </span>
                                                      </div>
                                                      {isLongDescription(goal.goal_description) && (
                                                        <span className="text-green-700 text-[10px] mt-0.5 block ml-6">Click to view full description...</span>
                                                      )}
                                                    </td>
                                                    <td className="px-2 py-2" style={{ width: '80px' }}>
                                                      {goal.quarter ? (
                                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                                                          {goal.quarter}
                                                        </span>
                                                      ) : (
                                                        <span className="text-slate-400 text-xs">N/A</span>
                                                      )}
                                                    </td>
                                                    <td className="px-2 py-2 text-slate-600 text-xs" style={{ width: '110px' }}>{formatDate(goal.start_date)}</td>
                                                    <td className="px-2 py-2 text-slate-600 text-xs" style={{ width: '110px' }}>{formatDate(goal.end_date)}</td>
                                                    <td className="px-2 py-2" style={{ width: '100px' }}>
                                                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(goal.status)}`}>
                                                        {formatStatusDisplay(goal.status)}
                                                      </span>
                                                    </td>
                                                    <td className="px-2 py-2 text-slate-600 text-xs" style={{ width: '90px' }}>{goal.weightage ? `${goal.weightage}%` : '0%'}</td>
                                                    <td className="px-2 py-2" style={{ width: '120px' }}>
                                                      {goal.self_rating ? (
                                                        renderStarRating(goal.self_rating)
                                                      ) : (
                                                        <span className="text-slate-400 text-xs">Not rated</span>
                                                      )}
                                                    </td>
                                                    <td className="px-2 py-2" style={{ width: '120px' }}>
                                                      {goal.goal_rating ? (
                                                        <div className="flex items-center gap-0.5">
                                                          {renderFractionalStarRating(goal.goal_rating)}
                                                          <span className="text-xs text-slate-600 ml-0.5">({goal.goal_rating}/5)</span>
                                                        </div>
                                                      ) : (
                                                        <span className="text-slate-400 text-xs">Not rated</span>
                                                      )}
                                                    </td>
                                                  </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="p-3">
                                        <p className="text-sm text-slate-500 italic text-center">No goals assigned</p>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
              
              {/* Infinite Scroll Trigger */}
              <div ref={loadMoreTriggerRef} className="h-4" />
              
              {/* Loading More Indicator */}
              {loadingMore && (
                <div className="flex justify-center items-center py-4">
                  <div className="w-6 h-6 border-4 border-green-200 border-t-green-800 rounded-full animate-spin"></div>
                  <span className="ml-3 text-slate-600 text-sm">Loading more allocations...</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Goal Detail Modal */}
      {showGoalDetailModal && selectedGoal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" style={{marginTop: '0px'}}>
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="px-6 py-3 border-b border-slate-200 bg-green-800">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">GOAL DETAILS</h3>
                <button
                  onClick={() => {
                    setShowGoalDetailModal(false)
                    setSelectedGoal(null)
                  }}
                  className="text-white hover:text-gray-200 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            
            <div className="px-6 py-4 space-y-6">
              {/* Employee & KRA Info */}
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-200">
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Employee</label>
                  <p className="text-sm font-semibold text-slate-900 mt-1">
                    {selectedGoal.employee_name}
                    {selectedGoal.employee_id && (
                      <span className="text-xs text-slate-500 ml-2">({selectedGoal.employee_id})</span>
                    )}
                  </p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">KRA</label>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{selectedGoal.kra_name || 'N/A'}</p>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">DESCRIPTION:</label>
                <div className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-slate-50 text-slate-900 whitespace-pre-wrap">
                  {selectedGoal.goal_description || 'N/A'}
                </div>
              </div>
              
              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Quarter</label>
                  <p className="text-sm text-slate-900 mt-1">
                    {selectedGoal.quarter ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                        {selectedGoal.quarter}
                      </span>
                    ) : 'N/A'}
                  </p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Status</label>
                  <p className="text-sm text-slate-900 mt-1">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(selectedGoal.status)}`}>
                      {formatStatusDisplay(selectedGoal.status)}
                    </span>
                  </p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Start Date</label>
                  <p className="text-sm text-slate-900 mt-1">{formatDate(selectedGoal.start_date)}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">End Date</label>
                  <p className="text-sm text-slate-900 mt-1">{formatDate(selectedGoal.end_date)}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Weightage</label>
                  <p className="text-sm text-slate-900 mt-1">{selectedGoal.weightage ? `${selectedGoal.weightage}%` : '0%'}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase">Rated By</label>
                  <p className="text-sm text-slate-900 mt-1">
                    {selectedGoal.rating_given_by && selectedGoal.rating_given_by !== 'N/A' ? selectedGoal.rating_given_by : '-'}
                  </p>
                </div>
              </div>

              {/* Ratings */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200">
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase mb-2 block">Self Rating</label>
                  {selectedGoal.self_rating ? (
                    <div className="flex items-center gap-2">
                      {renderStarRating(selectedGoal.self_rating)}
                      <span className="text-sm font-semibold text-slate-900">({selectedGoal.self_rating}/5)</span>
                    </div>
                  ) : (
                    <span className="text-sm text-slate-400">Not rated</span>
                  )}
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 uppercase mb-2 block">Manager Rating</label>
                  {selectedGoal.goal_rating ? (
                    <div className="flex items-center gap-2">
                      {renderFractionalStarRating(selectedGoal.goal_rating)}
                      <span className="text-sm font-semibold text-slate-900">({selectedGoal.goal_rating}/5)</span>
                    </div>
                  ) : (
                    <span className="text-sm text-slate-400">Not rated</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OverallKRAAllocationsTab
