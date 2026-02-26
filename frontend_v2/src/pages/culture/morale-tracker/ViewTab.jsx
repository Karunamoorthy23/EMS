import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { getEmployeeHistory, getPeerQuestions } from '../../../utils/moraleApi.js'
import apiClient from '../../../utils/auth.js'
import { usePermissions } from '../../../context/PermissionContext.jsx'
import { useEmployees } from '../../../context/EmployeeContext.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { getCookie } from '../../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'

const ViewTab = ({ onNavigateToEntry }) => {
  const { getAllEmployees } = useEmployees()
  const allEmployees = getAllEmployees()
  const { hasPermission } = usePermissions()

  const [briefEmployees, setBriefEmployees] = useState([])
  const [briefEmployeesLoading, setBriefEmployeesLoading] = useState(false)
  useEffect(() => {
    const load = async () => {
      if (briefEmployeesLoading || briefEmployees.length > 0) return
      setBriefEmployeesLoading(true)
      try {
        const res = await apiClient.get('/api/employees/brief')
        setBriefEmployees(res.data.employees || [])
      } catch (err) {
        console.error('Failed to load brief employees:', err)
      } finally {
        setBriefEmployeesLoading(false)
      }
    }
    load()
  }, [briefEmployees.length, briefEmployeesLoading])
  const { user } = useAuth()
  const [hierarchyEmployeeIds, setHierarchyEmployeeIds] = useState(new Set())
  const [projectTeamEmployeeIds, setProjectTeamEmployeeIds] = useState(new Set())
  const [hierarchyLoading, setHierarchyLoading] = useState(false)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  // 4-month window navigation - track the end month (most recent month in the window)
  const [windowEndMonth, setWindowEndMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const [historyData, setHistoryData] = useState(null)
  const [peerQuestions, setPeerQuestions] = useState([])
  const [peerCategories, setPeerCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const employeeDropdownRef = useRef(null)
  const [deleteConfirm, setDeleteConfirm] = useState(null) // { entryId, period }
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)
  
  // Check permissions
  const canDelete = hasPermission('culture-morale-delete')
  const canEdit = hasPermission('culture-morale-create')
  
  // Get current user's employee ID from email
  const getCurrentUserEmployeeId = useMemo(() => {
    if (!user?.email) return null
    const employee = allEmployees.find(emp => emp.email === user.email)
    return employee?.id || null
  }, [user?.email, allEmployees])
  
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
        console.warn('Failed to fetch user hierarchy')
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
  
  // Check if user has permission to view all employees
  const canViewAllEmployees = hasPermission('culture-morale-view-all')
  
  // Fetch user hierarchy and project team when component mounts or when employee ID changes
  useEffect(() => {
    const employeeId = getCurrentUserEmployeeId
    
    // Only fetch hierarchy and project team if user doesn't have permission to view all employees
    // If they have permission to view all, we don't need to fetch hierarchy/project teams
    if (employeeId && !canViewAllEmployees) {
      fetchUserHierarchy(employeeId)
    }
  }, [getCurrentUserEmployeeId, fetchUserHierarchy, user?.email, canViewAllEmployees])

  // Fetch peer questions on mount
  useEffect(() => {
    const fetchQuestions = async () => {
      try {
        const questionsData = await getPeerQuestions()
        setPeerQuestions(questionsData.questions || [])
        setPeerCategories(questionsData.categories || [])
      } catch (err) {
        setError('Failed to load questions')
        console.error(err)
      }
    }
    fetchQuestions()
  }, [])
  
  // Filter employees based on hierarchy and project teams
  const filteredEmployees = useMemo(() => {
    const baseEmployees = briefEmployees.length > 0 ? briefEmployees : allEmployees
    // If user has permission to view all employees, return all active employees (including themselves)
    if (canViewAllEmployees) {
      return baseEmployees.filter(emp => 
        (emp.employee_status || emp.status) === 'Active'
      )
    }
    
    // Combine hierarchy and project team employee IDs
    const allowedEmployeeIds = new Set([
      ...hierarchyEmployeeIds,
      ...projectTeamEmployeeIds
    ])
    
    let filtered = baseEmployees

    // Filter to show only employees in current user's hierarchy or project teams
    if (allowedEmployeeIds.size > 0) {
      filtered = filtered.filter(emp => {
        return allowedEmployeeIds.has(emp.id)
      })
    } else {
      // If hierarchy/project teams haven't loaded yet, show empty list (will show loading state)
      filtered = []
    }
    
    // Apply status filter (only active employees) and exclude current user
    return filtered.filter(emp => 
      (emp.employee_status || emp.status) === 'Active' && 
      emp.id !== getCurrentUserEmployeeId
    )
  }, [allEmployees, briefEmployees, hierarchyEmployeeIds, projectTeamEmployeeIds, canViewAllEmployees, getCurrentUserEmployeeId])
  
  // Convert filtered employees to the format expected by the component
  const employees = useMemo(() => {
    return filteredEmployees.map(emp => ({
      id: emp.id,
      name: `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
      role: emp.designation || emp.zoho_role || 'N/A',
      department: emp.department || 'N/A'
    }))
  }, [filteredEmployees])

  // Update search term when employee is selected
  useEffect(() => {
    if (selectedEmployee) {
      setEmployeeSearchTerm(selectedEmployee.name)
    } else if (!selectedEmployeeId) {
      setEmployeeSearchTerm('')
    }
  }, [selectedEmployee, selectedEmployeeId])

  // Calculate start month (3 months before end month for 4-month window)
  const windowStartMonth = useMemo(() => {
    const endDate = new Date(windowEndMonth.year, windowEndMonth.month - 1, 1)
    const startDate = new Date(endDate)
    startDate.setMonth(startDate.getMonth() - 3)
    return { year: startDate.getFullYear(), month: startDate.getMonth() + 1 }
  }, [windowEndMonth])

  // Format month for display
  const formatMonthDisplay = (year, month) => {
    const date = new Date(year, month - 1, 1)
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  }

  // Navigate the 4-month window
  const navigateWindow = (direction) => {
    setWindowEndMonth(prev => {
      const currentDate = new Date(prev.year, prev.month - 1, 1)
      const newDate = new Date(currentDate)
      newDate.setMonth(newDate.getMonth() + direction)
      return { year: newDate.getFullYear(), month: newDate.getMonth() + 1 }
    })
  }

  // Fetch history function
  const fetchHistory = useCallback(async () => {
    if (!selectedEmployeeId) return
    
    setLoading(true)
    setError(null)
    try {
      const data = await getEmployeeHistory(selectedEmployeeId, windowEndMonth.month, windowEndMonth.year)
      setHistoryData(data)
    } catch (err) {
      setError('Failed to load history')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [selectedEmployeeId, windowEndMonth])

  // Fetch history when employee or window changes
  useEffect(() => {
    if (selectedEmployeeId) {
      fetchHistory()
    }
  }, [selectedEmployeeId, fetchHistory])

  // Filter employees for search dropdown
  const searchableEmployees = useMemo(() => {
    if (!employeeSearchTerm.trim()) return employees
    
    const term = employeeSearchTerm.toLowerCase()
    return employees.filter(emp => 
      emp.name.toLowerCase().includes(term) ||
      emp.role?.toLowerCase().includes(term) ||
      emp.department?.toLowerCase().includes(term)
    )
  }, [employees, employeeSearchTerm])

  // Handle employee search change
  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
    if (!value.trim()) {
      setSelectedEmployeeId('')
      setSelectedEmployee(null)
    }
  }

  // Handle employee selection
  const handleEmployeeSelect = (emp) => {
    setSelectedEmployeeId(emp.id)
    setSelectedEmployee(emp)
    setEmployeeSearchTerm(`${emp.name}`)
    setShowEmployeeDropdown(false)
  }

  const clearEmployeeSelection = () => {
    setSelectedEmployeeId('')
    setSelectedEmployee(null)
    setEmployeeSearchTerm('')
    setShowEmployeeDropdown(false)
  }

  // Get score color
  const getScoreColor = (score, maxScore) => {
    if (maxScore === 5) {
      if (score >= 4) return 'text-green-700 bg-green-50'
      if (score === 3) return 'text-yellow-600 bg-yellow-50'
      return 'text-red-600 bg-red-50'
    }
    if (maxScore === 10) {
      if (score >= 9) return 'text-green-700 bg-green-50'
      if (score >= 7) return 'text-yellow-600 bg-yellow-50'
      return 'text-red-600 bg-red-50'
    }
    return 'text-slate-600 bg-slate-50'
  }
  
  // Handle edit - navigate to entry tab with pre-filled data
  const handleEdit = (periodYear, periodMonth) => {
    if (onNavigateToEntry && selectedEmployeeId) {
      const period = `${periodYear}-${String(periodMonth).padStart(2, '0')}`
      onNavigateToEntry(selectedEmployeeId, period)
    }
  }
  
  // Handle delete
  const handleDelete = async (entryId) => {
    setDeleting(true)
    setError(null)
    try {
      await apiClient.delete(`/api/culture/morale-entries/${entryId}`)
      setDeleteConfirm(null)
      // Reload history
      if (selectedEmployeeId) {
        await fetchHistory()
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete entry')
      console.error('Error deleting entry:', err)
    } finally {
      setDeleting(false)
    }
  }

  // Handle export to CSV
  const handleExportCSV = async () => {
    if (!selectedEmployeeId) {
      setError('Please select an employee to export')
      return
    }

    setExporting(true)
    setError(null)
    
    try {
      const params = {
        employee_id: selectedEmployeeId
      }
      
      // Export all periods for the selected employee (not just the 4-month window)
      // The backend will return all entries for this employee
      
      const response = await apiClient.get('/api/culture/morale-entries/export', {
        params,
        responseType: 'blob'
      })
      
      // Create blob and download
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      const employeeName = selectedEmployee?.name || 'employee'
      const sanitizedName = employeeName.replace(/[^a-z0-9]/gi, '_').toLowerCase()
      link.setAttribute('download', `morale_entries_${sanitizedName}_${new Date().toISOString().split('T')[0]}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Error exporting:', err)
      setError(err.response?.data?.error || 'Failed to export data')
    } finally {
      setExporting(false)
    }
  }

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (employeeDropdownRef.current && !employeeDropdownRef.current.contains(event.target)) {
        setShowEmployeeDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="space-y-6">
      {/* Employee Selection and Timeline */}
      <div className="flex gap-4 mb-6">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
            Select Employee
          </label>
          <div className="relative" ref={employeeDropdownRef}>
            <div className="relative">
              <input
                type="text"
                value={employeeSearchTerm}
                onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                onFocus={() => setShowEmployeeDropdown(true)}
                placeholder="Search employees..."
                className="block w-full px-3 py-1.5 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
              />
              {employeeSearchTerm && (
                <button
                  type="button"
                  onClick={clearEmployeeSelection}
                  className="absolute inset-y-0 right-6 flex items-center text-slate-400 hover:text-slate-600"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowEmployeeDropdown(!showEmployeeDropdown)}
                className="absolute inset-y-0 right-0 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                style={{ paddingRight: '6px' }}
              >
                <svg className={`w-4 h-4 transition-transform duration-200 ${showEmployeeDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>
            </div>
            
            {/* Dropdown */}
            {showEmployeeDropdown && (
              <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-md shadow-lg max-h-60 overflow-auto">
                {hierarchyLoading ? (
                  <div className="px-3 py-4 text-sm text-slate-500 flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                    Loading employees...
                  </div>
                ) : searchableEmployees.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-slate-500">
                    {canViewAllEmployees
                      ? 'No employees found'
                      : hierarchyEmployeeIds.size === 0 && projectTeamEmployeeIds.size === 0 && getCurrentUserEmployeeId
                      ? 'No employees found in your hierarchy or project teams. You can only view morale records for employees who report to you or are in your project teams.'
                      : 'No employees found'}
                  </div>
                ) : (
                  searchableEmployees.map(emp => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => handleEmployeeSelect(emp)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                    >
                      <div className="font-medium text-slate-900">
                        {emp.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {emp.department || 'N/A'} • {emp.role || 'N/A'}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-end gap-2">
          {/* 4-Month Window Navigation */}
          <div className="flex items-center gap-2 px-12 py-1 bg-white border border-slate-300 rounded-lg">
                <button
              onClick={() => navigateWindow(-1)}
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                  type="button"
              title="Previous month"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
                  </svg>
                </button>
            <span className="text-sm font-medium text-slate-700 min-w-[200px] text-center">
              {formatMonthDisplay(windowStartMonth.year, windowStartMonth.month)} - {formatMonthDisplay(windowEndMonth.year, windowEndMonth.month)}
            </span>
              <button
              onClick={() => navigateWindow(1)}
              className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                type="button"
              title="Next month"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                </svg>
              </button>
          </div>
          {/* Export CSV Button */}
          {selectedEmployeeId && (
            <button
              onClick={handleExportCSV}
              disabled={exporting}
              className="px-4 py-1.5 text-sm bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              type="button"
            >
              {exporting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Exporting...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                  </svg>
                  Export CSV
                </>
              )}
            </button>
          )}
        </div>
            </div>
            
      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center justify-between">
          <span>{error}</span>
                    <button
            onClick={() => setError(null)}
            className="text-red-600 hover:text-red-800"
                      type="button"
                    >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
        </div>
      )}
      
      {/* Delete Confirmation Dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Delete Entry</h3>
            <p className="text-slate-600 mb-4">
              Are you sure you want to delete the entry for period {deleteConfirm.period}? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
                    <button
                onClick={() => setDeleteConfirm(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50"
                      type="button"
                    >
                Cancel
                    </button>
                      <button
                onClick={() => handleDelete(deleteConfirm.entryId)}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
                type="button"
              >
                {deleting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Deleting...
                  </>
                ) : (
                  'Delete'
                )}
                      </button>
                  </div>
                </div>
              </div>
            )}

      {/* Empty State - No Employee Selected */}
      {!selectedEmployeeId && !loading && (
        <div className="text-center py-12 text-slate-500">
          <div className="flex flex-col items-center justify-center gap-4">
            <svg className="w-16 h-16 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
            </svg>
            <p className="text-base">Select an employee to view morale records</p>
        </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="text-center py-12">
          <div className="flex items-center justify-center gap-3">
            <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
            <p className="text-slate-600 text-sm">Loading history...</p>
          </div>
        </div>
      )}

      {/* History Table */}
      {!loading && historyData && historyData.history && (
        <div className="space-y-6">
          {/* Core Metrics Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Core Metrics (4-Month View)</h3>
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full border-collapse">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase border-r border-slate-200">Metric</th>
                    {historyData.history.map((item, idx) => {
                      const isCurrent = idx === 0
                      const hasEntry = !!item.entry
                      return (
                        <th key={idx} className={`px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase border-r border-slate-200 ${isCurrent ? 'bg-green-100' : ''}`}>
                          <div className="flex flex-col items-center gap-1">
                            <span>{new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}</span>
                            {hasEntry && (canEdit || canDelete) && (
                              <div className="flex items-center gap-1 mt-1">
                                {canEdit && (
                                  <button
                                    onClick={() => handleEdit(item.period_year, item.period_month)}
                                    className="p-1 text-green-700 hover:text-green-800 hover:bg-green-50 rounded transition-colors"
                                    title="Edit entry"
                                    type="button"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                    </svg>
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    onClick={() => setDeleteConfirm({ entryId: item.entry.entry_id, period: `${item.period_month}/${item.period_year}` })}
                                    className="p-1 text-red-600 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                                    title="Delete entry"
                                    type="button"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                    </svg>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">
                      Morale<br/>
                      <span className="text-xs font-normal text-slate-500">1-5 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center border-r border-slate-200">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.morale_score, 5)}`}>
                            {item.entry.morale_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">
                      Engagement<br/>
                      <span className="text-xs font-normal text-slate-500">1-5 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center border-r border-slate-200">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.engagement_score, 5)}`}>
                            {item.entry.engagement_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">
                      eNPS<br/>
                      <span className="text-xs font-normal text-slate-500">0-10 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center border-r border-slate-200">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.enps_score, 10)}`}>
                            {item.entry.enps_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">1:1 with Manager</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center border-r border-slate-200">
                        {item.entry ? (
                          <span className={`inline-block px-2 py-1 text-xs font-semibold rounded ${item.entry.one_on_one_occurred ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {item.entry.one_on_one_occurred ? 'Yes' : 'No'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">Skip-Level Meeting</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center border-r border-slate-200">
                        {item.entry ? (
                          <span className={`inline-block px-2 py-1 text-xs font-semibold rounded ${item.entry.skip_level_occurred ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {item.entry.skip_level_occurred ? 'Yes' : 'No'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Reviewer Notes & Session Notes</h3>
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full border-collapse">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase border-r border-slate-200" style={{ width: '180px' }}>Notes Type</th>
                    {historyData.history.map((item, idx) => {
                      const isCurrent = idx === 0
                      return (
                        <th key={idx} className={`px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase border-r border-slate-200 ${isCurrent ? 'bg-green-100' : ''}`}>
                          {new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">Assessment</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-sm text-slate-700 border-r border-slate-200">
                        {item.entry?.assessment_notes || <span className="text-slate-400">—</span>}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900 border-r border-slate-200">Session Notes</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-sm text-slate-700 border-r border-slate-200">
                        {item.entry?.session_notes || <span className="text-slate-400">—</span>}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Peer Recognition Questions */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Peer Recognition Questions</h3>
            </div>
            <div className="p-4 bg-white">
              <p className="text-sm text-slate-600 mb-4">
                All 12 questions across 6 categories. Only 3 are asked per session (others show N/A).
              </p>
              
              {peerCategories.map(category => {
                const categoryQuestions = peerQuestions.filter(q => q.category_id === category.category_id)
                const isRedFlagCategory = categoryQuestions.some(q => q.is_red_flags)
                
                return (
                  <div key={category.category_id} className={`mb-4 border rounded-lg overflow-hidden ${isRedFlagCategory ? 'border-red-300' : 'border-slate-200'}`}>
                    <div className={`px-4 py-2 text-xs font-semibold uppercase ${isRedFlagCategory ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-600'}`}>
                      Category {category.category_id}: {category.category_name}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase border-r border-slate-200" style={{ width: '280px' }}>Question</th>
                            {historyData.history.map((item, idx) => {
                              const isCurrent = idx === 0
                              return (
                                <th key={idx} className={`px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase border-r border-slate-200 ${isCurrent ? 'bg-green-100' : ''}`}>
                                  {new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                                </th>
                              )
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          {categoryQuestions.map(question => {
                            const responseData = historyData.history.map(item => {
                              const peerResponse = item.peer_response
                              if (!peerResponse || !peerResponse.enabled_questions) return null
                              const qResponse = peerResponse.enabled_questions[question.question_number]
                              return qResponse || null
                            })
                            
                            // Helper function to get employee names from IDs
                            const getEmployeeNames = (employeeIds) => {
                              if (!employeeIds || !Array.isArray(employeeIds) || employeeIds.length === 0) {
                                return []
                              }
                              return employeeIds
                                .map(id => {
                                  const emp = allEmployees.find(e => e.id === id)
                                  return emp ? `${emp.first_name || ''} ${emp.last_name || ''}`.trim() : null
                                })
                                .filter(Boolean)
                            }
                            
                            return (
                              <tr key={question.question_id} className={`border-b border-slate-200 ${question.is_red_flags ? 'bg-red-50' : ''}`}>
                                <td className="px-4 py-3 text-sm font-medium text-slate-900 border-r border-slate-200">
                                  <strong>{question.question_number}:</strong> {question.question_text}
                                </td>
                                {responseData.map((response, idx) => {
                                  // Get employee names from employee_ids
                                  const employeeNames = response?.employee_ids ? getEmployeeNames(response.employee_ids) : []
                                  const hasEmployeeIds = response?.employee_ids && response.employee_ids.length > 0
                                  
                                  return (
                                    <td key={idx} className="px-4 py-3 text-sm text-slate-700 border-r border-slate-200">
                                    {response ? (
                                      <div>
                                        <div className="font-medium text-green-700 mb-1">
                                            <strong>Who:</strong>{' '}
                                            {response.who_response ? (
                                              <span>{response.who_response}</span>
                                            ) : hasEmployeeIds ? (
                                              employeeNames.length > 0 ? (
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                  {employeeNames.map((name, nameIdx) => (
                                                    <span
                                                      key={nameIdx}
                                                      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 border border-green-200"
                                                    >
                                                      {name}
                                                    </span>
                                                  ))}
                                                </div>
                                              ) : (
                                                <span className="text-slate-500">Selected employees (names not found)</span>
                                              )
                                            ) : (
                                              <span className="text-slate-500">No one currently</span>
                                            )}
                                        </div>
                                          <div className="text-xs text-slate-600 mt-1">
                                          <strong>Why:</strong> {response.why_response || '—'}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">N/A</span>
                                    )}
                                  </td>
                                  )
                                })}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !historyData && selectedEmployeeId && (
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-green-700 text-white p-4">
            <h3 className="text-sm font-semibold uppercase">History</h3>
          </div>
          <div className="bg-white p-8 text-center">
            <p className="text-slate-500">No history data available for this employee and period.</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default ViewTab


