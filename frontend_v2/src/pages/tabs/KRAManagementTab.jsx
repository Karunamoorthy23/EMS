import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useKRAs } from '../../hooks/useKRAs.js'
import KRAForm from '../../components/KRAForm.jsx'
import KRAImport from '../../components/KRAImport.jsx'
import { MultiSelect } from '../../components/common/MultiSelect'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'

const KRAManagementTab = ({ onRefresh: parentOnRefresh }) => {
  const { hasPermission } = usePermissions()
  const { user } = useAuth()
  
  // Use the KRAs hook with pagination enabled
  const {
    kras,
    loading,
    loadingMore,
    error: fetchError,
    pagination,
    initialLoadComplete,
    fetchKRAs,
    loadMoreKRAs,
    resetAndFetch,
    createKRA,
    updateKRA,
    deleteKRA,
    refresh,
    invalidateCache
  } = useKRAs({ enablePagination: true, defaultLimit: 20 })

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [filters, setFilters] = useState({
    department: [],
    role: [],
    impact: []
  })
  const [debouncedFilters, setDebouncedFilters] = useState({
    department: [],
    role: [],
    impact: []
  })
  const [selectedYears, setSelectedYears] = useState([]) // Multi-select year filter
  const [debouncedYears, setDebouncedYears] = useState([])
  const [expandedKRA, setExpandedKRA] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [editingKRA, setEditingKRA] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [showImport, setShowImport] = useState(false)
  
  // Filter options state (fetched from minimal endpoints)
  const [filterOptions, setFilterOptions] = useState({
    departments: [],
    roles: []
  })
  const [filterOptionsLoading, setFilterOptionsLoading] = useState(true)
  
  // Cascading filter data (department -> roles mapping)
  const [cascadingData, setCascadingData] = useState({
    department_roles: {} // Map of department -> [roles]
  })
  
  // Ref for infinite scroll observer
  const loadMoreTriggerRef = useRef(null)
  const isInitialMount = useRef(true)

  // ============================================================================
  // Debounced Search and Filters
  // ============================================================================
  
  // Debounce search term (500ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm)
    }, 500)
    return () => clearTimeout(timer)
  }, [searchTerm])
  
  // Debounce filters (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFilters(filters)
    }, 300)
    return () => clearTimeout(timer)
  }, [filters])
  
  // Debounce year filter (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedYears(selectedYears)
    }, 300)
    return () => clearTimeout(timer)
  }, [selectedYears])

  // ============================================================================
  // Data Fetching
  // ============================================================================
  
  // Fetch filter options from filter-cascading API (optimized - single API call)
  useEffect(() => {
    const fetchFilterOptions = async () => {
      const token = getCookie(TOKEN)
      if (!token) {
        setFilterOptionsLoading(false)
        return
      }

      try {
        setFilterOptionsLoading(true)
        const apiBaseUrl = getApiBaseUrl()

        // Fetch cascading data (contains all departments and roles)
        const cascadingRes = await fetch(`${apiBaseUrl}/api/employees/filter-cascading`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })

        if (cascadingRes.ok) {
          const cascadingResponse = await cascadingRes.json()
          const departmentRoles = cascadingResponse.department_roles || {}
          
          // Extract all unique departments from department_roles keys
          const allDepartments = Object.keys(departmentRoles).sort()
          
          // Extract all unique roles from all department_roles values
          const allRoles = [...new Set(Object.values(departmentRoles).flat())].sort()
          
          setCascadingData({
            department_roles: departmentRoles
          })
          
          setFilterOptions({
            departments: allDepartments,
            roles: allRoles
          })
        } else {
          // Fallback: set empty arrays if API fails
          setCascadingData({ department_roles: {} })
          setFilterOptions({ departments: [], roles: [] })
        }
      } catch (error) {
        console.error('Error fetching filter options:', error)
        setCascadingData({ department_roles: {} })
        setFilterOptions({ departments: [], roles: [] })
      } finally {
        setFilterOptionsLoading(false)
      }
    }

    fetchFilterOptions()
  }, [])
  
  // Build filter params for API
  const getFilterParams = useCallback(() => {
    return {
      search: debouncedSearchTerm || undefined,
      department: debouncedFilters.department.length > 0 ? debouncedFilters.department : undefined,
      role: debouncedFilters.role.length > 0 ? debouncedFilters.role : undefined,
      impact: debouncedFilters.impact.length > 0 ? debouncedFilters.impact : undefined,
      year: debouncedYears.length > 0 ? debouncedYears : undefined
    }
  }, [debouncedSearchTerm, debouncedFilters, debouncedYears])
  
  // Initial load and filter change handler
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false
      // Initial fetch
      resetAndFetch(getFilterParams())
    } else {
      // Fetch with new filters
      resetAndFetch(getFilterParams())
    }
  }, [debouncedSearchTerm, debouncedFilters, debouncedYears])
  
  // Infinite scroll with IntersectionObserver
  useEffect(() => {
    if (!loadMoreTriggerRef.current || !pagination.hasMore || loadingMore || loading) return
    
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && pagination.hasMore && !loadingMore && !loading) {
          loadMoreKRAs(getFilterParams())
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    )
    
    observer.observe(loadMoreTriggerRef.current)
    return () => observer.disconnect()
  }, [pagination.hasMore, loadingMore, loading, loadMoreKRAs, getFilterParams])

  // Get departments from fetched options (using optimized API)
  const getFilteredDepartments = useMemo(() => {
    return filterOptions.departments || []
  }, [filterOptions.departments])

  // Get roles from fetched options with cascading based on selected departments
  const getFilteredRoles = useMemo(() => {
    // If no departments selected, show all roles
    if (filters.department.length === 0) {
      return filterOptions.roles || []
    }
    
    // If departments are selected, show only roles that belong to those departments
    const availableRoles = new Set()
    filters.department.forEach(dept => {
      const rolesForDept = cascadingData.department_roles[dept] || []
      rolesForDept.forEach(role => availableRoles.add(role))
    })
    
    // If cascading data is available and we have roles, use them
    // Otherwise fall back to all roles
    if (availableRoles.size > 0) {
      return Array.from(availableRoles).sort()
    }
    
    // Fallback to all roles if cascading data not available yet
    return filterOptions.roles || []
  }, [filterOptions.roles, filters.department, cascadingData.department_roles])

  // Impact options
  const impacts = ['Low', 'Medium', 'High']

  // Generate year options from KRAs (use all loaded KRAs)
  const getYearOptions = useMemo(() => {
    const allYears = new Set()
    kras.forEach(kra => {
      const year = kra.year
      if (year) {
        // Handle both string and number years
        const yearNum = typeof year === 'string' ? parseInt(year) : year
        if (!isNaN(yearNum)) allYears.add(yearNum)
      }
    })
    // Also add common years if no KRAs loaded yet
    if (allYears.size === 0) {
      const currentYear = new Date().getFullYear()
      for (let y = currentYear; y >= currentYear - 3; y--) {
        allYears.add(y)
      }
    }
    return Array.from(allYears).sort((a, b) => b - a).map(year => ({
      value: year.toString(),
      label: year.toString()
    }))
  }, [kras])

  // Note: selectedYears starts as empty array, which means "All Years" by default

  // Get year from KRA
  const getKraYear = (kra) => {
    const year = kra.year
    if (!year) return null
    // Handle both string and number years
    const yearNum = typeof year === 'string' ? parseInt(year) : year
    return isNaN(yearNum) ? null : yearNum
  }

  // Count active filters (including year multi-select, but NOT search term)
  const activeFiltersCount = Object.entries(filters).filter(([key, value]) => {
    return Array.isArray(value) ? value.length > 0 : value !== ''
  }).length + (selectedYears.length > 0 && selectedYears.length < getYearOptions.length ? 1 : 0)

  // KRAs are already filtered by backend, just use them directly
  const filteredKRAs = kras

  const clearFilters = () => {
    setSearchTerm('')
    setFilters({
      department: [],
      role: [],
      impact: []
    })
    // Reset to empty array (All Years)
    setSelectedYears([])
    // Invalidate cache and refetch
    invalidateCache()
  }

  const toggleExpand = (kraId) => {
    setExpandedKRA(expandedKRA === kraId ? null : kraId)
  }

  const handleImpactChange = async (kra, newImpact) => {
    if (hasPermission('kra-edit')) {
      await updateKRA(kra.id, { impact: newImpact })
    }
  }

  const handleEdit = (kra) => {
    setEditingKRA(kra)
    setShowForm(true)
  }

  const handleAdd = () => {
    setEditingKRA(null)
    setShowForm(true)
  }

  const handleFormSubmit = async (kraData) => {
    setFormLoading(true)
    try {
      if (editingKRA) {
        const result = await updateKRA(editingKRA.id, kraData)
        if (result.success) {
          setShowForm(false)
          setEditingKRA(null)
        }
        return result
      } else {
        const result = await createKRA(kraData)
        if (result.success) {
          setShowForm(false)
        }
        return result
      }
    } finally {
      setFormLoading(false)
    }
  }

  const handleFormClose = () => {
    setShowForm(false)
    setEditingKRA(null)
  }

  const handleImport = () => {
    setShowImport(true)
  }

  const handleImportClose = () => {
    setShowImport(false)
  }

  const handleImportComplete = (result) => {
    // Refresh the KRAs list after successful import
    console.log('Import completed:', result)
    invalidateCache()
    resetAndFetch(getFilterParams())
  }

  const handleDelete = async (kraId) => {
    if (window.confirm('Are you sure you want to delete this KRA?')) {
      await deleteKRA(kraId)
    }
  }

  const handleExport = () => {
    if (!hasPermission('kra-export')) {
      alert('You do not have permission to export KRA data.')
      return
    }

    if (filteredKRAs.length === 0) {
      alert('No KRAs to export.')
      return
    }

    // Prepare export data in the same format as import template
    const exportData = filteredKRAs.map(kra => {
      // Handle multiple departments - support both array and single value
      const departments = Array.isArray(kra.departments) 
        ? kra.departments 
        : (kra.department ? [kra.department] : [])
      const departmentStr = departments.filter(Boolean).join(';')
      
      // Handle multiple roles - support both array and single value
      const roles = Array.isArray(kra.role) 
        ? kra.role 
        : (kra.role ? [kra.role] : [])
      const roleStr = roles.filter(Boolean).join(';')
      
      return {
        'KRA Title': kra.kra_title || '',
        'Department': departmentStr,
        'Role': roleStr,
        'Year': kra.year || '',
        'Impact': kra.impact || 'Low',
        'Description': kra.description || '',
        'Expectations': kra.expectations && kra.expectations.length > 0
          ? kra.expectations.join(';')
          : ''
      }
    })

    // Convert to CSV format (same as import template)
    const headers = ['KRA Title', 'Department', 'Role', 'Year', 'Impact', 'Description', 'Expectations']
    const csvContent = [
      headers.join(','),
      ...exportData.map(row =>
        headers.map(header => {
          const value = row[header] || ''
          // Escape quotes and wrap in quotes if contains comma, quote, or newline
          const escaped = value.toString().replace(/"/g, '""')
          return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped
        }).join(',')
      )
    ].join('\n')

    // Add BOM for proper UTF-8 encoding (same as import template)
    const BOM = '\uFEFF'
    const csvWithBOM = BOM + csvContent

    // Create and download file
    const blob = new Blob([csvWithBOM], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `KRA_Export_${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    // Clean up the URL object
    setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  // Function to get impact level styling based on permission and impact value
  const getImpactStyling = (hasEditPermission, impact) => {
    if (!hasEditPermission) {
      return 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
    }

    switch (impact) {
      case 'High':
        return 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200'
      case 'Medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-200'
      default:
        return 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200'
    }
  }

  // Portal Dropdown Component
  const PortalDropdown = ({ data, onClose, dropdownRef }) => {
    if (!data) return null

    const { items, type, position } = data
    const totalCount = items.length
    const positionAbove = position.positionAbove || false

    return createPortal(
      <div
        ref={dropdownRef}
        className="fixed z-[9999]"
        style={{
          top: `${position.top}px`,
          left: `${position.left}px`,
        }}
        onMouseEnter={() => setIsMouseOverDropdown(true)}
        onMouseLeave={() => setIsMouseOverDropdown(false)}
      >
        <div className={`bg-white rounded-lg shadow-xl border border-slate-200 p-2 text-xs w-48 relative ${positionAbove ? 'mb-2' : 'mt-2'}`}>
          {/* Arrow - positioned at top when below badge, at bottom when above badge */}
          {positionAbove ? (
            // Arrow pointing down (at bottom of dropdown)
            <div className="absolute left-3 -bottom-1 w-2 h-2 bg-white border-b border-r border-slate-200 transform rotate-45"></div>
          ) : (
            // Arrow pointing up (at top of dropdown)
            <div className="absolute left-3 -top-1 w-2 h-2 bg-white border-t border-l border-slate-200 transform rotate-45"></div>
          )}

          <div className="flex items-center justify-between mb-1 pb-1 border-b border-slate-100">
            <div className="font-semibold text-slate-900 capitalize">
              All {type}s ({totalCount})
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 transition-colors p-0.5"
              title="Close"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <ul 
            className="space-y-1 max-h-60 overflow-y-auto overflow-x-hidden pr-1 scrollable-dropdown" 
            style={{ scrollbarWidth: 'thin', scrollbarColor: '#cbd5e1 #f1f5f9' }}
            onScroll={(e) => {
              // Stop scroll event from bubbling to window listeners
              e.stopPropagation()
            }}
          >
            {items.map((item, idx) => (
              <li key={idx} className="text-slate-700 px-1 py-0.5 hover:bg-slate-50 rounded">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>,
      document.body
    )
  }

  // State for portal dropdown
  const [activeDropdown, setActiveDropdown] = useState(null)
  const [isMouseOverDropdown, setIsMouseOverDropdown] = useState(false)
  const dropdownRef = useRef(null)

  const handleDropdownOpen = (event, items, type) => {
    // Create a unique key for comparison (type + items joined)
    const itemsKey = items.join('|')
    const currentKey = activeDropdown ? `${activeDropdown.type}|${activeDropdown.items.join('|')}` : null
    
    // If clicking the same dropdown, close it
    if (activeDropdown && activeDropdown.type === type && currentKey === `${type}|${itemsKey}`) {
      setActiveDropdown(null)
      return
    }

    // Calculate position immediately - getBoundingClientRect works correctly even when row is expanded
    const rect = event.currentTarget.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const viewportWidth = window.innerWidth
    
    // Estimate dropdown dimensions (header + items + padding)
    // Header: ~40px, each item: ~24px, max-height: 160px (max-h-40 = 10rem = 160px)
    const estimatedDropdownHeight = Math.min(40 + (items.length * 24), 200) // Max ~200px
    const dropdownWidth = 192 // w-48 = 12rem = 192px
    
    // Check if dropdown would overflow bottom of viewport
    const spaceBelow = viewportHeight - rect.bottom
    const spaceAbove = rect.top
    const shouldPositionAbove = spaceBelow < estimatedDropdownHeight && spaceAbove > spaceBelow
    
    // Calculate vertical position
    let top
    if (shouldPositionAbove) {
      // Position above the badge
      top = rect.top - estimatedDropdownHeight - 4 // 4px gap above the badge
    } else {
      // Position below the badge (default)
      top = rect.bottom + 4 // 4px gap below the badge
    }
    
    // Ensure dropdown doesn't go above viewport
    top = Math.max(8, top) // At least 8px from top
    
    // Check horizontal overflow
    let left = rect.left
    const spaceRight = viewportWidth - rect.left
    const spaceLeft = rect.left
    
    // If dropdown would overflow right, align to right edge of badge
    if (spaceRight < dropdownWidth && spaceLeft > spaceRight) {
      left = rect.right - dropdownWidth
    }
    
    // Ensure dropdown doesn't go outside viewport
    left = Math.max(8, Math.min(left, viewportWidth - dropdownWidth - 8))
    
    // For fixed positioning, use viewport coordinates directly (getBoundingClientRect already gives viewport coords)
    setActiveDropdown({
      items,
      type,
      position: {
        top,
        left,
        positionAbove: shouldPositionAbove // Pass this to adjust arrow position
      }
    })
  }

  const handleDropdownClose = () => {
    setActiveDropdown(null)
    setIsMouseOverDropdown(false)
  }

  // Close dropdown when clicking outside or scrolling
  React.useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if click is on the badge button (to toggle)
      const isBadgeClick = event.target.closest('.dropdown-badge')
      if (isBadgeClick) {
        return // Let the badge's onClick handle it
      }

      // Check if click is inside the dropdown
      if (dropdownRef.current && dropdownRef.current.contains(event.target)) {
        return // Click is inside dropdown, don't close
      }

      // Click is outside, close the dropdown
      setActiveDropdown(null)
    }

    const handleScroll = (event) => {
      // Don't close if mouse is over the dropdown (user is interacting with it)
      if (isMouseOverDropdown) {
        return
      }
      
      // Check if scroll is happening inside the dropdown
      if (dropdownRef.current) {
        const scrollableList = dropdownRef.current.querySelector('ul.scrollable-dropdown')
        const target = event.target || event.currentTarget
        
        // Check if the scroll event is from the dropdown's scrollable list
        if (scrollableList && (target === scrollableList || scrollableList.contains(target))) {
          return // Don't close if scrolling inside the dropdown list
        }
        
        // Check if the scroll is happening anywhere inside the dropdown container
        if (dropdownRef.current.contains(target)) {
          return // Don't close if scrolling inside the dropdown
        }
      }
      
      // Close dropdown when scrolling outside
      setActiveDropdown(null)
    }

    if (activeDropdown) {
      // Use a small delay to avoid closing immediately when opening
      const timeoutId = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside)
      }, 100)

      // Add scroll listeners to window and all scrollable containers
      window.addEventListener('scroll', handleScroll, true) // Use capture phase to catch all scroll events
      
      // Also listen for scroll on the table container
      const tableContainer = document.querySelector('.overflow-x-auto')
      if (tableContainer) {
        tableContainer.addEventListener('scroll', handleScroll)
      }

      return () => {
        clearTimeout(timeoutId)
        document.removeEventListener('mousedown', handleClickOutside)
        window.removeEventListener('scroll', handleScroll, true)
        if (tableContainer) {
          tableContainer.removeEventListener('scroll', handleScroll)
        }
      }
    }
  }, [activeDropdown])

  // Helper component for truncated list with click dropdown
  const TruncatedList = ({ items, type }) => {
    if (!items || !Array.isArray(items) || items.length === 0) return <span className="text-slate-400 text-xs">N/A</span>

    // Filter out empty/null values
    const validItems = items.filter(Boolean)
    if (validItems.length === 0) return <span className="text-slate-400 text-xs">N/A</span>

    if (validItems.length === 1) {
      return <span className="text-slate-700">{validItems[0]}</span>
    }

    // Show at least 2 items before showing count
    const displayedItems = validItems.slice(0, 2)
    const remainingCount = validItems.length - 2
    
    // If only 2 items, show both without badge
    if (validItems.length === 2) {
      return (
        <span className="text-slate-700">
          {displayedItems.join(', ')}
        </span>
      )
    }

    // Compare arrays by value, not reference
    const itemsKey = validItems.join('|')
    const activeKey = activeDropdown ? `${activeDropdown.type}|${activeDropdown.items.join('|')}` : null
    const isActive = activeDropdown && activeDropdown.type === type && activeKey === `${type}|${itemsKey}`

    return (
      <div className="flex items-center gap-1">
        <span className="text-slate-700 truncate max-w-[200px]" title={displayedItems.join(', ')}>
          {displayedItems.join(', ')}
        </span>
        <button
          type="button"
          className={`dropdown-badge inline-flex items-center justify-center text-xs font-bold px-1.5 py-0.5 rounded-full transition-colors ${
            isActive
              ? 'bg-green-700 text-white'
              : 'bg-green-100 text-green-700 hover:bg-green-200'
          }`}
          onClick={(e) => {
            e.stopPropagation()
            handleDropdownOpen(e, validItems, type)
          }}
          title={`Click to view ${remainingCount} more ${type}${remainingCount > 1 ? 's' : ''}`}
        >
          +{remainingCount}
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200">
      {/* Portal Dropdown */}
      <PortalDropdown
        data={activeDropdown}
        onClose={handleDropdownClose}
        dropdownRef={dropdownRef}
      />

      {/* Search and Filters Bar */}
      <div className="p-2 border-b border-slate-200">
        <div className="flex items-center justify-between">
          {/* Search Bar */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search KRAs..."
              className="input-field pl-10 text-sm py-2 shadow-sm w-96"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            {/* Filters Button */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                showFilters || activeFiltersCount > 0
                  ? 'bg-green-700 text-white border-green-700'
                  : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              Filters
              {activeFiltersCount > 0 && (
                <span className="bg-white text-green-700 text-xs font-bold px-1.5 py-0.5 rounded-full">
                  {activeFiltersCount}
                </span>
              )}
              <svg className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>


            <button
              onClick={handleImport}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Import
            </button>

            {hasPermission('kra-export') && (
              <button
                onClick={handleExport}
                className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Export
              </button>
            )}


            <button
              onClick={handleAdd}
              disabled={!hasPermission('kra-add')}
              className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${hasPermission('kra-add')
                ? 'text-white bg-green-800 hover:bg-green-900'
                : 'text-slate-400 bg-slate-100 cursor-not-allowed'
                }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add KRA
            </button>

          </div>
        </div>

        {/* Expandable Filters Panel */}
        {showFilters && (
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 mt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Filter Options</h3>
              <button
                onClick={() => setShowFilters(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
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

                {/* Department Filter */}
                <div className="flex-1">
                  <MultiSelect
                    label="Department"
                    options={getFilteredDepartments.map(dept => ({ value: dept, label: dept }))}
                    selectedValues={filters.department}
                    onSelectionChange={(values) => {
                      // When department changes, filter roles and clear invalid role selections
                      const newFilters = { ...filters, department: values }
                      
                      // If roles are selected, validate them against new departments
                      if (filters.role.length > 0 && values.length > 0) {
                        const validRoles = new Set()
                        values.forEach(dept => {
                          const rolesForDept = cascadingData.department_roles[dept] || []
                          rolesForDept.forEach(role => validRoles.add(role))
                        })
                        
                        // Keep only roles that are valid for selected departments
                        const filteredRoles = filters.role.filter(role => validRoles.has(role))
                        newFilters.role = filteredRoles
                      } else if (values.length === 0) {
                        // If no departments selected, keep all roles
                        // Don't clear roles when clearing departments
                      }
                      
                      setFilters(newFilters)
                    }}
                    placeholder="All Departments"
                    searchPlaceholder="Filter departments..."
                    loading={filterOptionsLoading}
                  />
                </div>

                {/* Role Filter */}
                <div className="flex-1">
                  <MultiSelect
                    label="Role"
                    options={getFilteredRoles.map(role => ({ value: role, label: role }))}
                    selectedValues={filters.role}
                    onSelectionChange={(values) => setFilters({ ...filters, role: values })}
                    placeholder="All Roles"
                    searchPlaceholder="Filter roles/designations..."
                    loading={filterOptionsLoading}
                  />
                </div>

                {/* Impact Filter */}
                <div className="flex-1">
                  <MultiSelect
                    label="Impact"
                    options={impacts.map(impact => ({ value: impact, label: impact }))}
                    selectedValues={filters.impact}
                    onSelectionChange={(values) => setFilters({ ...filters, impact: values })}
                    placeholder="All Impact Levels"
                    searchPlaceholder="Filter impact levels..."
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
      </div>

      {/* KRA Table */}
      <div className="overflow-x-auto rounded-b-xl">
        {(loading || !initialLoadComplete) && filteredKRAs.length === 0 ? (
          <div className="flex justify-center items-center py-12">
            <div className="w-8 h-8 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
            <span className="ml-3 text-slate-600">Loading KRAs...</span>
          </div>
        ) : initialLoadComplete && filteredKRAs.length === 0 ? (
          <div className="text-center py-12">
            <svg className="mx-auto h-12 w-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-slate-900">No KRAs found</h3>
            <p className="mt-1 text-sm text-slate-500">
              {searchTerm || filters.department.length > 0 || filters.role.length > 0 || filters.impact.length > 0 || selectedYears.length > 0
                ? 'Try adjusting your search or filters.'
                : 'Get started by adding your first KRA.'
              }
            </p>
            {!searchTerm && filters.department.length === 0 && filters.role.length === 0 && filters.impact.length === 0 && selectedYears.length === 0 && hasPermission('kra-add') && (
              <div className="mt-6">
                <button
                  onClick={handleAdd}
                  disabled={!hasPermission('kra-add')}
                  className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${hasPermission('kra-add')
                    ? 'text-white bg-green-700 hover:bg-green-800'
                    : 'text-slate-400 bg-slate-100 cursor-not-allowed'
                    }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Add KRA
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
          <table className="w-full text-sm">
            <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
              <tr>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">KRA Title</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Department</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Role</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Year</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Impact</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredKRAs.map((kra) => (
                <React.Fragment key={kra.id}>
                  <tr
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => toggleExpand(kra.id)}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleExpand(kra.id)
                          }}
                          className="text-slate-400 hover:text-slate-600 transition-colors p-1"
                          title={expandedKRA === kra.id ? 'Collapse details' : 'Expand details'}
                        >
                          <svg
                            className={`w-4 h-4 transition-transform duration-200 ${expandedKRA === kra.id ? 'rotate-90' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                        <span className="text-green-700 font-medium">{kra.kra_title}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <TruncatedList
                        items={Array.isArray(kra.departments) ? kra.departments : (kra.department ? [kra.department] : [])}
                        type="department"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <TruncatedList
                        items={Array.isArray(kra.role) ? kra.role : (kra.role ? [kra.role] : [])}
                        type="role"
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {kra.year ? (
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                          {kra.year}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">N/A</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={kra.impact}
                        onChange={(e) => {
                          e.stopPropagation()
                          handleImpactChange(kra, e.target.value)
                        }}
                        onClick={(e) => e.stopPropagation()}
                        disabled={!hasPermission('kra-edit')}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all duration-200 ${getImpactStyling(hasPermission('kra-edit'), kra.impact)}`}
                      >
                        {impacts.map(impact => (
                          <option key={impact} value={impact} className="bg-white text-slate-700">{impact}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>

                        <button
                          onClick={() => handleEdit(kra)}
                          disabled={!hasPermission('kra-edit')}
                          className={`p-1 transition-colors ${hasPermission('kra-edit')
                            ? 'text-green-700 hover:text-green-800'
                            : 'text-slate-400 cursor-not-allowed'
                            }`}
                          title={hasPermission('kra-edit') ? "Edit KRA" : "No permission to edit KRA"}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>


                        <button
                          onClick={() => handleDelete(kra.id)}
                          disabled={!hasPermission('kra-delete')}
                          className={`p-1 transition-colors ${hasPermission('kra-delete')
                            ? 'text-red-600 hover:text-red-800'
                            : 'text-slate-400 cursor-not-allowed'
                            }`}
                          title={hasPermission('kra-delete') ? "Delete KRA" : "No permission to delete KRA"}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>

                      </div>
                    </td>
                  </tr>

                  {/* Expandable Details Row */}
                  {expandedKRA === kra.id && (
                    <tr>
                      <td colSpan="6" className="px-4 py-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* KRA Description Card */}
                          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                            <div className="flex items-center gap-2 mb-3">
                              <div className="w-2 h-2 bg-green-700 rounded-full"></div>
                              <h4 className="font-semibold text-slate-900 text-sm">
                                KRA Description
                              </h4>
                            </div>
                            <p className="text-slate-700 text-sm leading-relaxed">
                              {kra.description || 'No description provided'}
                            </p>
                          </div>

                          {/* Expectations Card */}
                          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                            <div className="flex items-center gap-2 mb-3">
                              <div className="w-2 h-2 bg-green-700 rounded-full"></div>
                              <h4 className="font-semibold text-slate-900 text-sm">
                                Expectations / Outcomes
                              </h4>
                            </div>
                            {kra.expectations && kra.expectations.length > 0 ? (
                              <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm">
                                {kra.expectations.map((exp, index) => (
                                  <li key={index}>{exp}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-slate-500 text-sm">No expectations defined</p>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
          
          {/* Infinite Scroll Trigger */}
          <div ref={loadMoreTriggerRef} className="h-4" />
          
          {/* Loading More Indicator */}
          {loadingMore && (
            <div className="flex justify-center items-center py-4">
              <div className="w-6 h-6 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
              <span className="ml-3 text-slate-600 text-sm">Loading more KRAs...</span>
            </div>
          )}
          
        </>
        )}
      </div>
      
      {/* Error Display */}
      {fetchError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mt-4">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            <p className="text-red-800">{fetchError}</p>
            <button
              onClick={() => resetAndFetch(getFilterParams())}
              className="ml-4 px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 text-sm"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* KRA Form Modal */}
      <KRAForm
        isOpen={showForm}
        onClose={handleFormClose}
        onSubmit={handleFormSubmit}
        editingKRA={editingKRA}
        loading={formLoading}
        existingKRAs={kras}
        filterOptions={filterOptions}
        cascadingData={cascadingData}
        filterOptionsLoading={filterOptionsLoading}
      />

      {/* KRA Import Modal */}
      <KRAImport
        isOpen={showImport}
        onClose={handleImportClose}
        onImportComplete={handleImportComplete}
      />
    </div>
  )
}

export default KRAManagementTab