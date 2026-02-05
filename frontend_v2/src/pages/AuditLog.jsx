import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { usePermissions } from '../context/PermissionContext.jsx'
import Header from '../components/Header.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

const AuditLog = () => {
  const { user } = useAuth()
  const { hasPermission, loading: permissionsLoading } = usePermissions()
  const [auditLogs, setAuditLogs] = useState([]) // Current page data
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filters, setFilters] = useState({
    action_type: '',
    page_name: '',
    start_date: '',
    end_date: ''
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 50,
    total_count: 0,
    total_pages: 0,
    has_next: false,
    has_prev: false
  })
  const [stats, setStats] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [availablePages, setAvailablePages] = useState([])
  const [availableActionTypes, setAvailableActionTypes] = useState([])
  const [loadingPage, setLoadingPage] = useState(null) // Track which page button is loading
  const [isInitialMount, setIsInitialMount] = useState(true) // Track initial mount to prevent double loading on search

  // Fetch audit logs with pagination and filters from backend - memoized
  const fetchAuditLogs = useCallback(async (page = 1, filterValues = filters, search = debouncedSearchTerm, showPageLoading = false, showFullLoading = true) => {
    try {
      if (showFullLoading) {
        setLoading(true)
      }
      if (showPageLoading) {
        setLoadingPage(page)
      }
      const token = getCookie(TOKEN)
      
      if (!token) {
        setError('Please log in to view audit logs.')
        if (showFullLoading) {
          setLoading(false)
        }
        return
      }
      
      const apiBaseUrl = getApiBaseUrl()
      
      // Build query parameters
      const params = new URLSearchParams({
        page: page.toString(),
        per_page: '50'
      })
      
      if (filterValues.action_type) {
        params.append('action_type', filterValues.action_type)
      }
      if (filterValues.page_name) {
        params.append('page_name', filterValues.page_name)
      }
      if (filterValues.start_date) {
        params.append('start_date', filterValues.start_date)
      }
      if (filterValues.end_date) {
        params.append('end_date', filterValues.end_date)
      }
      if (search) {
        params.append('search', search)
      }
      
      const apiUrl = `${apiBaseUrl}/api/audit-logs?${params.toString()}`
      
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        let errorData
        try {
          errorData = await response.json()
        } catch (parseError) {
          console.error('Failed to parse error response:', parseError)
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        
        if (errorData.code === 'TABLE_NOT_FOUND') {
          setError('Audit log table not found. Please run database migration to enable audit logging.')
          return
        }
        if (errorData.code === 'NO_TOKEN' || errorData.code === 'INVALID_TOKEN') {
          setError('Please log in to view audit logs.')
          return
        }
        throw new Error(errorData.error || 'Failed to fetch audit logs')
      }
      
      const data = await response.json()
      
      // Update state with fetched data
      setAuditLogs(data.audit_logs || [])
      setPagination(data.pagination || {
        current_page: 1,
        per_page: 50,
        total_count: 0,
        total_pages: 0,
        has_next: false,
        has_prev: false
      })
      
    } catch (err) {
      setError(err.message)
    } finally {
      if (showFullLoading) {
        setLoading(false)
      }
      setLoadingPage(null)
    }
  }, [])

  // Fetch available pages - memoized
  const fetchAvailablePages = useCallback(async () => {
    try {
      const token = getCookie(TOKEN)
      if (!token) {
        return
      }
      
      const apiBaseUrl = getApiBaseUrl()
      const pagesUrl = `${apiBaseUrl}/api/audit-logs/pages`
      
      const response = await fetch(pagesUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setAvailablePages(data.pages || [])
      }
    } catch (err) {
      console.error('Error fetching available pages:', err)
    }
  }, [])

  // Fetch available action types - memoized
  const fetchAvailableActionTypes = useCallback(async () => {
    try {
      const token = getCookie(TOKEN)
      if (!token) {
        return
      }
      
      const apiBaseUrl = getApiBaseUrl()
      const actionTypesUrl = `${apiBaseUrl}/api/audit-logs/action-types`
      
      const response = await fetch(actionTypesUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setAvailableActionTypes(data.action_types || [])
      }
    } catch (err) {
      console.error('Error fetching available action types:', err)
    }
  }, [])

  // Fetch audit statistics - memoized
  const fetchStats = useCallback(async () => {
    try {
      const token = getCookie(TOKEN)
      console.log('Fetching stats with token:', token ? 'Token exists' : 'No token')
      
      if (!token) {
        console.log('No token available for stats')
        return
      }
      
      const apiBaseUrl = getApiBaseUrl()
      const statsUrl = `${apiBaseUrl}/api/audit-logs/stats`
      console.log('Stats API URL:', statsUrl)
      
      const response = await fetch(statsUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      console.log('Stats response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        // Process stats to group action types
        const processedStats = {
          ...data,
          actions_by_type: {
            CREATE: (data.actions_by_type?.CREATE || 0) + (data.actions_by_type?.BULK_IMPORT || 0),
            EDIT: (data.actions_by_type?.EDIT || 0) + (data.actions_by_type?.ASSIGN_HIERARCHY || 0) + (data.actions_by_type?.UNASSIGN_HIERARCHY || 0),
            DELETE: data.actions_by_type?.DELETE || 0
          }
        }
        setStats(processedStats)
      } else {
        const errorData = await response.json()
        if (errorData.code === 'TABLE_NOT_FOUND') {
          setError('Audit log table not found. Please run database migration to enable audit logging.')
        }
      }
    } catch (err) {
      console.error('Error fetching stats:', err)
      setError('Failed to connect to audit log service. Please check if the backend is running.')
    }
  }, [])

  // Convert datetime-local format to ISO format for backend
  // datetime-local gives local time, but database stores UTC, so we need to convert
  const convertDateTimeToISO = (dateTimeValue) => {
    if (!dateTimeValue) return ''
    
    // datetime-local format: YYYY-MM-DDTHH:mm (local time, no timezone)
    // Parse the components
    const [datePart, timePart] = dateTimeValue.split('T')
    if (!datePart || !timePart) {
      console.error('Invalid datetime format:', dateTimeValue)
      return dateTimeValue
    }
    
    const [year, month, day] = datePart.split('-').map(Number)
    const [hours, minutes] = timePart.split(':').map(Number)
    const seconds = 0
    
    // Create a Date object in local timezone
    // Note: month is 0-indexed in JavaScript Date
    // This creates a date in the user's local timezone
    const localDate = new Date(year, month - 1, day, hours, minutes, seconds)
    
    // Check if date is valid
    if (isNaN(localDate.getTime())) {
      console.error('Invalid datetime value:', dateTimeValue)
      return dateTimeValue
    }
    
    // Convert to UTC and format as ISO string (YYYY-MM-DDTHH:MM:SS)
    // getUTC* methods automatically handle the timezone conversion
    const utcYear = localDate.getUTCFullYear()
    const utcMonth = String(localDate.getUTCMonth() + 1).padStart(2, '0')
    const utcDay = String(localDate.getUTCDate()).padStart(2, '0')
    const utcHours = String(localDate.getUTCHours()).padStart(2, '0')
    const utcMinutes = String(localDate.getUTCMinutes()).padStart(2, '0')
    const utcSeconds = String(localDate.getUTCSeconds()).padStart(2, '0')
    
    const utcDateTime = `${utcYear}-${utcMonth}-${utcDay}T${utcHours}:${utcMinutes}:${utcSeconds}`
    
    // Return UTC datetime in ISO format (naive, no timezone indicator)
    // This will be compared with database UTC timestamps
    return utcDateTime
  }

  // Handle filter changes - trigger API call - memoized
  const handleFilterChange = useCallback((key, value) => {
    setFilters(prevFilters => {
      const newFilters = {
        ...prevFilters,
        [key]: value
      }
      
      // Convert date values to ISO format for backend
      const filtersForAPI = {
        ...newFilters,
        start_date: newFilters.start_date ? convertDateTimeToISO(newFilters.start_date) : '',
        end_date: newFilters.end_date ? convertDateTimeToISO(newFilters.end_date) : ''
      }
      
      // Reset to page 1 when filters change - without showing full page loading
      fetchAuditLogs(1, filtersForAPI, debouncedSearchTerm, false, false)
      
      return newFilters
    })
  }, [fetchAuditLogs, debouncedSearchTerm])

  // Clear filters - memoized
  const clearFilters = useCallback(() => {
    const clearedFilters = {
      action_type: '',
      page_name: '',
      start_date: '',
      end_date: ''
    }
    // Update filter state immediately (no reload)
    setFilters(clearedFilters)
    setSearchTerm('')
    setDebouncedSearchTerm('')
    // Fetch data without showing full page loading - just update the data smoothly
    fetchAuditLogs(1, clearedFilters, '', false, false)
  }, [fetchAuditLogs])

  // Handle pagination - fetch new page from backend - memoized
  const handlePageChange = useCallback((newPage) => {
    fetchAuditLogs(newPage, filters, debouncedSearchTerm, true)
  }, [fetchAuditLogs, filters, debouncedSearchTerm])

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm)
    }, 500) // 500ms debounce delay

    return () => clearTimeout(timer)
  }, [searchTerm])

  // Fetch data when debounced search term changes
  useEffect(() => {
    // Skip the effect on initial mount - let the main useEffect handle initial load
    if (isInitialMount) {
      setIsInitialMount(false)
      return
    }
    
    // When search term changes (including clearing), fetch without full page loading
    fetchAuditLogs(1, filters, debouncedSearchTerm, false, false)
  }, [debouncedSearchTerm])


  // Format timestamp - memoized
  const formatTimestamp = useCallback((timestamp) => {
    return new Date(timestamp).toLocaleString()
  }, [])

  // Format action type for display - memoized
  const formatActionType = useCallback((action) => {
    switch (action) {
      case 'CREATE':
        return 'Create'
      case 'EDIT':
        return 'Edit'
      case 'DELETE':
        return 'Delete'
      case 'BULK_IMPORT':
        return 'BULK IMPORT'
      case 'ASSIGN_HIERARCHY':
        return 'ASSIGN HIERARCHY'
      case 'UNASSIGN_HIERARCHY':
        return 'UNASSIGN HIERARCHY'
      default:
        return action
    }
  }, [])

  // Get action color - memoized
  const getActionColor = useCallback((action) => {
    switch (action) {
      case 'CREATE':
        return 'text-green-700 bg-green-100'
      case 'EDIT':
        return 'text-green-700 bg-green-100'
      case 'DELETE':
        return 'text-red-600 bg-red-100'
      case 'BULK_IMPORT':
        return 'text-green-700 bg-green-100'
      case 'ASSIGN_HIERARCHY':
        return 'text-green-700 bg-green-100'
      case 'UNASSIGN_HIERARCHY':
        return 'text-orange-600 bg-orange-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }, [])

  useEffect(() => {
    // Only fetch data if user has permission and permissions are loaded
    if (!permissionsLoading && hasPermission('audit-log-view')) {
      fetchAuditLogs(1, filters, '')
      fetchStats()
      fetchAvailablePages()
      fetchAvailableActionTypes()
    }
  }, [permissionsLoading]) // Only depend on permissionsLoading, check permission inside

  // Show loader while permissions are being fetched
  if (permissionsLoading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-700 mx-auto mb-4"></div>
              <p className="text-slate-600">Loading Audit Log...</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Check permissions - only after loading is complete
  if (!hasPermission('audit-log-view')) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
            <div className="mx-auto w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-12 h-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
            <p className="text-slate-600">You don't have permission to view Audit Log.</p>
            <p className="text-sm text-slate-400 mt-2">Please contact your administrator for access.</p>
          </div>
        </div>
      </div>
    )
  }

  if (loading && auditLogs.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-700 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading audit logs...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
        {/* Header */}
        <div className="mb-2">
          <h1 className="text-xl font-bold text-gray-900">Audit Log</h1>
          <p className="mt-2 text-gray-600">
            Track all your actions across the system
          </p>
        </div>

        {/* Statistics Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-2">
            <div className="bg-white rounded-lg shadow p-2">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                    <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-500">Total Actions</p>
                  <p className="text-medium font-semibold text-gray-900">{stats.total_actions}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-2">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                    <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                  </div>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-500">Created</p>
                  <p className="text-medium font-semibold text-gray-900">{stats.actions_by_type.CREATE || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-2">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                    <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </div>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-500">Edited</p>
                  <p className="text-medium font-semibold text-gray-900">{stats.actions_by_type.EDIT || 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-2">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                    <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </div>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-500">Deleted</p>
                  <p className="text-medium font-semibold text-gray-900">{stats.actions_by_type.DELETE || 0}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filters and Actions */}
        <div className="bg-white rounded-lg shadow mb-6">
          <div className="p-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-4 flex-1">
                {/* Search Bar */}
                <div className="flex-1 max-w-md">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by user name or email..."
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                    showFilters || filters.action_type || filters.page_name || filters.start_date || filters.end_date
                      ? 'bg-green-700 text-white border-green-700'
                      : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.414A1 1 0 013 6.707V4z" />
                  </svg>
                  Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fetchAuditLogs(1, filters, debouncedSearchTerm)
                    fetchStats()
                    fetchAvailablePages()
                    fetchAvailableActionTypes()
                  }}
                  disabled={loading}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <svg className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  {loading ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
            </div>

            {/* Filters Panel */}
            {showFilters && (
              <div className="border-t pt-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Action Type</label>
                    <select
                      value={filters.action_type}
                      onChange={(e) => handleFilterChange('action_type', e.target.value)}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                    >
                      <option value="">All Actions</option>
                      {availableActionTypes.map((actionType) => (
                        <option key={actionType} value={actionType}>
                          {formatActionType(actionType)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Page</label>
                    <select
                      value={filters.page_name}
                      onChange={(e) => handleFilterChange('page_name', e.target.value)}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                    >
                      <option value="">All Pages</option>
                      {availablePages.map((page) => (
                        <option key={page} value={page}>
                          {page}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                    <input
                      type="datetime-local"
                      value={filters.start_date}
                      onChange={(e) => handleFilterChange('start_date', e.target.value)}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                    <input
                      type="datetime-local"
                      value={filters.end_date}
                      onChange={(e) => handleFilterChange('end_date', e.target.value)}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end space-x-3 mt-4">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
                  >
                    Clear All Filters
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md p-4 mb-6">
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">Error</h3>
                <div className="mt-2 text-sm text-red-700">{error}</div>
              </div>
            </div>
          </div>
        )}

        {/* Audit Logs Table */}
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    User Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Action Page
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Action Performed
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Timestamp
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {log.user_name || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {log.user_email || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {log.action_page || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getActionColor(log.action_performed)}`}>
                        {formatActionType(log.action_performed)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatTimestamp(log.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Empty State */}
          {auditLogs.length === 0 && !loading && (
            <div className="text-center py-12">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">No audit logs found</h3>
              <p className="mt-1 text-sm text-gray-500">
                {Object.values(filters).some(f => f) || debouncedSearchTerm
                  ? 'Try adjusting your filters or search to see more results.'
                  : 'Your activity will appear here as you use the system.'
                }
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {auditLogs.length > 0 && (
          <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6 mt-6">
            <div className="flex-1 flex justify-between sm:hidden">
              <button
                onClick={() => handlePageChange(pagination.current_page - 1)}
                disabled={!pagination.has_prev}
                className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                onClick={() => handlePageChange(pagination.current_page + 1)}
                disabled={!pagination.has_next}
                className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
            <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-gray-700">
                  Showing{' '}
                  <span className="font-medium">
                    {((pagination.current_page - 1) * pagination.per_page) + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-medium">
                    {Math.min(pagination.current_page * pagination.per_page, pagination.total_count)}
                  </span>{' '}
                  of{' '}
                  <span className="font-medium">{pagination.total_count}</span>{' '}
                  results
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                  {/* First page button */}
                  <button
                    onClick={() => handlePageChange(1)}
                    disabled={pagination.current_page === 1 || loadingPage !== null}
                    className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="First page"
                  >
                    <span className="sr-only">First</span>
                    {loadingPage === 1 ? (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M15.707 15.707a1 1 0 01-1.414 0l-5-5a1 1 0 010-1.414l5-5a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 010 1.414zm-6 0a1 1 0 01-1.414 0l-5-5a1 1 0 010-1.414l5-5a1 1 0 011.414 1.414L5.414 10l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                  
                  {/* Previous page button */}
                  <button
                    onClick={() => handlePageChange(pagination.current_page - 1)}
                    disabled={!pagination.has_prev || loadingPage !== null}
                    className="relative inline-flex items-center px-2 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Previous page"
                  >
                    <span className="sr-only">Previous</span>
                    {loadingPage === pagination.current_page - 1 ? (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                  
                  {/* Page numbers */}
                  {(() => {
                    const pages = []
                    const totalPages = pagination.total_pages
                    const currentPage = pagination.current_page
                    
                    // Show up to 5 page numbers
                    let startPage = Math.max(1, currentPage - 2)
                    let endPage = Math.min(totalPages, currentPage + 2)
                    
                    // Adjust if we're near the beginning or end
                    if (endPage - startPage < 4) {
                      if (startPage === 1) {
                        endPage = Math.min(totalPages, startPage + 4)
                      } else {
                        startPage = Math.max(1, endPage - 4)
                      }
                    }
                    
                    for (let i = startPage; i <= endPage; i++) {
                      const isCurrentPage = i === currentPage
                      const isLoading = loadingPage === i
                      pages.push(
                        <button
                          key={i}
                          onClick={() => handlePageChange(i)}
                          disabled={loadingPage !== null}
                          className={`relative inline-flex items-center justify-center px-4 py-2 border text-sm font-medium ${
                            isCurrentPage
                              ? 'z-10 bg-green-700 border-green-700 text-white'
                              : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                          } ${loadingPage !== null ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {isLoading ? (
                            <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                          ) : (
                            i
                          )}
                        </button>
                      )
                    }
                    
                    return pages
                  })()}
                  
                  {/* Next page button */}
                  <button
                    onClick={() => handlePageChange(pagination.current_page + 1)}
                    disabled={!pagination.has_next || loadingPage !== null}
                    className="relative inline-flex items-center px-2 py-2 border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Next page"
                  >
                    <span className="sr-only">Next</span>
                    {loadingPage === pagination.current_page + 1 ? (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                  
                  {/* Last page button */}
                  <button
                    onClick={() => handlePageChange(pagination.total_pages)}
                    disabled={pagination.current_page === pagination.total_pages || loadingPage !== null}
                    className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Last page"
                  >
                    <span className="sr-only">Last</span>
                    {loadingPage === pagination.total_pages ? (
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414zm6 0a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414-1.414L14.586 10l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                </nav>
                
                {/* Page input and total items */}
                <div className="flex items-center space-x-2 ml-4">
                  <input
                    type="number"
                    min="1"
                    max={pagination.total_pages}
                    value={pagination.current_page}
                    onChange={(e) => {
                      const page = parseInt(e.target.value)
                      if (page >= 1 && page <= pagination.total_pages) {
                        handlePageChange(page)
                      }
                    }}
                    disabled={loadingPage !== null}
                    className="w-16 px-2 py-1 text-sm border border-gray-300 rounded text-center disabled:opacity-50 disabled:cursor-not-allowed"
                    placeholder="Page"
                  />
                  <span className="text-sm text-gray-500">
                    of {pagination.total_count} items
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default AuditLog
