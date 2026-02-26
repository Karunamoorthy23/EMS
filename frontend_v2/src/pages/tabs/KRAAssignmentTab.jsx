import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useKRAAssignments } from '../../hooks/useKRAAssignments.js'
import { useKRAs } from '../../hooks/useKRAs.js'
import { useEmployees } from '../../context/EmployeeContext.jsx'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'
import apiClient from '../../services/axios.js'
import { MultiSelect } from '../../components/common/MultiSelect'

// Notification Component
const Notification = ({ type, message, onClose, isVisible }) => {
  if (!isVisible) return null

  const bgColor = type === 'success' ? 'bg-green-50 border-green-200' : type === 'info' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
  const textColor = type === 'success' ? 'text-green-800' : type === 'info' ? 'text-green-800' : 'text-red-800'
  const iconColor = type === 'success' ? 'text-green-700' : type === 'info' ? 'text-green-700' : 'text-red-400'
  const titleColor = type === 'success' ? 'text-green-900' : type === 'info' ? 'text-green-900' : 'text-red-900'

  return (
    <div className={`fixed top-4 right-4 z-[9999] max-w-sm w-full bg-white border-l-4 ${bgColor} shadow-lg rounded-lg p-4 transform transition-all duration-300 ease-in-out`}>
      <div className="flex items-start">
        <div className="flex-shrink-0">
          {type === 'success' ? (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
          ) : type === 'info' ? (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
          ) : (
            <svg className={`h-6 w-6 ${iconColor}`} fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
            </svg>
          )}
        </div>
        <div className="ml-3 w-0 flex-1">
          <p className={`text-sm font-semibold ${titleColor}`}>
            {type === 'success' ? 'Success!' : type === 'info' ? 'Info' : 'Error'}
          </p>
          <p className={`text-sm ${textColor} mt-1`}>
            {message}
          </p>
        </div>
        <div className="ml-4 flex-shrink-0 flex">
          <button
            onClick={onClose}
            className={`inline-flex ${textColor} hover:opacity-75 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
              type === 'success' ? 'focus:ring-green-700' : 
              type === 'info' ? 'focus:ring-green-700' : 
              'focus:ring-red-500'
            }`}
          >
            <span className="sr-only">Close</span>
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

const KRAAssignmentTab = () => {
  const { hasPermission } = usePermissions()
  const { user } = useAuth()
  const { 
    assignments, 
    loading, 
    error, 
    fetchAssignments,
    createAssignment,
    updateAssignment,
    deleteAssignment,
    bulkAssignKRAs,
    getEmployeeAssignments,
    getAvailableKRAs,
    clearError 
  } = useKRAAssignments()
  
  // Use the KRAs hook with pagination for the Available KRAs list
  const { 
    kras, 
    loading: krasLoading, 
    loadingMore: krasLoadingMore,
    pagination: krasPagination,
    initialLoadComplete: krasInitialLoadComplete,
    fetchKRAs,
    loadMoreKRAs,
    resetAndFetch: resetAndFetchKRAs
  } = useKRAs({ enablePagination: true, defaultLimit: 20 })
  
  const { getAllEmployees, loading: employeesLoading } = useEmployees()
  const employees = getAllEmployees()

  // Lightweight employee list from /api/employees/brief for search dropdown
  const [briefEmployees, setBriefEmployees] = useState([])
  const [briefEmployeesLoading, setBriefEmployeesLoading] = useState(false)

  useEffect(() => {
    const loadBriefEmployees = async () => {
      if (briefEmployeesLoading || briefEmployees.length > 0) return
      setBriefEmployeesLoading(true)
      try {
        const response = await apiClient.get('/api/employees/brief')
        setBriefEmployees(response.data.employees || [])
      } catch (err) {
        console.error('Failed to load brief employees:', err)
      } finally {
        setBriefEmployeesLoading(false)
      }
    }
    loadBriefEmployees()
  }, [briefEmployees.length, briefEmployeesLoading])

  // State management
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [filters, setFilters] = useState({
    department: [],
    role: []
  })
  const [selectedYears, setSelectedYears] = useState([]) // Multi-select year filter
  const [debouncedFilters, setDebouncedFilters] = useState({
    department: [],
    role: []
  })
  const [debouncedYears, setDebouncedYears] = useState([])
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [availableKRAs, setAvailableKRAs] = useState([])
  const [employeeAssignments, setEmployeeAssignments] = useState([])
  const [selectedKRAs, setSelectedKRAs] = useState([])
  const [loadingAssignments, setLoadingAssignments] = useState(false)
  const [showBulkAssign, setShowBulkAssign] = useState(false)
  const [showOnlyUnassigned, setShowOnlyUnassigned] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [pendingAssignments, setPendingAssignments] = useState([])
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [notification, setNotification] = useState({ isVisible: false, type: '', message: '' })
  const [deletingAssignment, setDeletingAssignment] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const [showAllEmployees, setShowAllEmployees] = useState(false)
  const employeeDropdownRef = useRef(null)
  const [expandedKRAs, setExpandedKRAs] = useState(new Set())
  const [hierarchyEmployeeIds, setHierarchyEmployeeIds] = useState(new Set()) // Employee IDs in current user's hierarchy
  const [projectTeamEmployeeIds, setProjectTeamEmployeeIds] = useState(new Set()) // Employee IDs from projects where user is PM
  const [hierarchyLoading, setHierarchyLoading] = useState(false)
  const [assignmentOrder, setAssignmentOrder] = useState([]) // Order of assignment IDs for display
  const [draggedItem, setDraggedItem] = useState(null) // Currently dragged assignment
  const [draggedOverIndex, setDraggedOverIndex] = useState(null) // Index where item is being dragged over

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

  // Helper function to show notifications
  const showNotification = (type, message) => {
    setNotification({ isVisible: true, type, message })
    // Auto-hide after 5 seconds
    setTimeout(() => {
      setNotification(prev => ({ ...prev, isVisible: false }))
    }, 5000)
  }

  const closeNotification = () => {
    setNotification(prev => ({ ...prev, isVisible: false }))
  }

  // ============================================================================
  // Fetch Filter Options from filter-cascading API (optimized - single API call)
  // ============================================================================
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

  // Get departments from fetched options (using optimized API)
  const departments = useMemo(() => {
    return filterOptions.departments || []
  }, [filterOptions.departments])

  // Get roles from fetched options with cascading based on selected departments
  const roles = useMemo(() => {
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

  // Generate year options from KRAs
  const getYearOptions = useMemo(() => {
    const allYears = new Set()
    availableKRAs.forEach(kra => {
      const year = kra.year
      if (year) {
        // Handle both string and number years
        const yearNum = typeof year === 'string' ? parseInt(year) : year
        if (!isNaN(yearNum)) allYears.add(yearNum)
      }
    })
    return Array.from(allYears).sort((a, b) => b - a).map(year => ({
      value: year.toString(),
      label: year.toString()
    }))
  }, [availableKRAs])

  // Note: selectedYears starts as empty array, which means "All Years" by default

  // Get year from KRA
  const getKraYear = (kra) => {
    const year = kra.year
    if (!year) return null
    // Handle both string and number years
    const yearNum = typeof year === 'string' ? parseInt(year) : year
    return isNaN(yearNum) ? null : yearNum
  }

  // Check if KRA matches year filter
  const kraMatchesYearFilter = (kra) => {
    const kraYear = getKraYear(kra)
    if (kraYear === null) return false
    
    // Check year filter - if no years selected, show all (default to all years)
    if (selectedYears.length > 0) {
      if (!selectedYears.includes(kraYear.toString())) {
        return false
      }
    }
    
    return true
  }

  // Get current user's employee ID from email
  const getCurrentUserEmployeeId = useMemo(() => {
    if (!user?.email) return null
    const employee = employees.find(emp => emp.email === user.email)
    return employee?.id || null
  }, [user?.email, employees])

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
        console.log('data from KRA assignment', data)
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

  // Filter employees based on filters and hierarchy permission
  const filteredEmployees = useMemo(() => {
    const baseEmployees = briefEmployees.length > 0 ? briefEmployees : employees
    let filtered = baseEmployees
    
    // Filter by hierarchy permission first (before other filters)
    // If user has 'view-all-kra-list' permission, show all employees
    // Otherwise, show only employees in their hierarchy OR from projects where they are PM
    if (!hasPermission('view-all-kra-list')) {
      // Combine hierarchy and project team employee IDs
      const allowedEmployeeIds = new Set([
        ...hierarchyEmployeeIds,
        ...projectTeamEmployeeIds
      ])
      
      // Filter to show only employees in current user's hierarchy or project teams
      if (allowedEmployeeIds.size > 0) {
        filtered = filtered.filter(emp => {
          return allowedEmployeeIds.has(emp.id)
        })
      } else {
        // If neither hierarchy nor project teams are loaded yet and user doesn't have view-all permission,
        // show empty list (will show loading state)
        filtered = []
      }
    }
    
    // Apply department and role filters, and always filter for active employees only
    return filtered.filter(emp => {
      const matchesDepartment = filters.department.length === 0 || filters.department.includes(emp.department)
      const matchesRole = filters.role.length === 0 || 
        filters.role.includes(emp.designation) || 
        filters.role.includes(emp.zoho_role)
      const matchesStatus = (emp.employee_status || 'Active') === 'Active'
      return matchesDepartment && matchesRole && matchesStatus
    })
  }, [employees, briefEmployees, filters, hasPermission, hierarchyEmployeeIds, projectTeamEmployeeIds])

  // Filter employees for search dropdown
  const searchableEmployees = useMemo(() => {
    const hasViewAllPermission = hasPermission('view-all-kra-list')
    
    if (!employeeSearchTerm.trim()) {
      // Show all employees if user has permission, otherwise show first 20 or all if showAllEmployees is true
      if (hasViewAllPermission) {
        return filteredEmployees
      }
      return showAllEmployees ? filteredEmployees : filteredEmployees.slice(0, 20)
    }
    
    // When searching, filter through all employees
    const filtered = filteredEmployees.filter(emp => {
      const fullName = `${emp.first_name} ${emp.last_name}`.toLowerCase()
      const email = emp.email?.toLowerCase() || ''
      const department = emp.department?.toLowerCase() || ''
      const designation = emp.designation?.toLowerCase() || ''
      const searchLower = employeeSearchTerm.toLowerCase()
      
      return fullName.includes(searchLower) || 
             email.includes(searchLower) || 
             department.includes(searchLower) || 
             designation.includes(searchLower)
    })
    
    // Show all results if user has permission, otherwise limit to 20
    return hasViewAllPermission ? filtered : filtered.slice(0, 20)
  }, [filteredEmployees, employeeSearchTerm, showAllEmployees, hasPermission])

  // Filter available KRAs based on search, assignment status, and other filters
  const filteredAvailableKRAs = useMemo(() => {
    let filtered = availableKRAs

    // Apply search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      filtered = filtered.filter(kra => {
        // Check KRA title
        const titleMatch = kra.kra_title?.toLowerCase().includes(searchLower) || false
        
        // Check department (handle both string and array)
        const departments = Array.isArray(kra.departments) ? kra.departments : (kra.department ? [kra.department] : [])
        const departmentMatch = departments.some(dept => 
          typeof dept === 'string' && dept.toLowerCase().includes(searchLower)
        )
        
        // Check role (handle both string and array)
        const roles = Array.isArray(kra.role) ? kra.role : (kra.role ? [kra.role] : [])
        const roleMatch = roles.some(role => 
          typeof role === 'string' && role.toLowerCase().includes(searchLower)
        )
        
        return titleMatch || departmentMatch || roleMatch
      })
    }

    // Apply department filter
    if (filters.department.length > 0) {
      filtered = filtered.filter(kra => {
        const departments = Array.isArray(kra.departments) ? kra.departments : (kra.department ? [kra.department] : [])
        return departments.some(dept => filters.department.includes(dept))
      })
    }

    // Apply role filter
    if (filters.role.length > 0) {
      filtered = filtered.filter(kra => {
        const roles = Array.isArray(kra.role) ? kra.role : (kra.role ? [kra.role] : [])
        return roles.some(role => filters.role.includes(role))
      })
    }

    // Apply unassigned filter
    if (selectedEmployee && showOnlyUnassigned) {
      const assignedKraIds = employeeAssignments.map(assignment => assignment.kra_id)
      filtered = filtered.filter(kra => !assignedKraIds.includes(kra.id))
    }

    // Apply year filter
    filtered = filtered.filter(kra => kraMatchesYearFilter(kra))

    return filtered
  }, [availableKRAs, searchTerm, filters, selectedEmployee, employeeAssignments, showOnlyUnassigned, selectedYears])

  // Load employee assignments when employee is selected
  useEffect(() => {
    if (selectedEmployee) {
      loadEmployeeAssignments(selectedEmployee.id)
    }
  }, [selectedEmployee])

  // Initialize assignment order when assignments change
  useEffect(() => {
    const allAssignments = [...employeeAssignments, ...pendingAssignments]
    const allAssignmentIds = allAssignments.map(a => a.id)
    
    // If we have assignments and no order yet, initialize from display_order
    if (allAssignments.length > 0 && assignmentOrder.length === 0) {
      // Sort by display_order (nulls last), then by created_at
      const sorted = [...allAssignments].sort((a, b) => {
        // Only consider display_order for non-pending assignments
        if (!a.isPending && !b.isPending) {
          const aOrder = a.display_order !== null && a.display_order !== undefined ? a.display_order : 999999
          const bOrder = b.display_order !== null && b.display_order !== undefined ? b.display_order : 999999
          if (aOrder !== bOrder) {
            return aOrder - bOrder
          }
          // If display_order is the same or both null, sort by created_at
          if (a.created_at && b.created_at) {
            return new Date(a.created_at) - new Date(b.created_at)
          }
        }
        // For pending items, maintain current order
        return 0
      })
      setAssignmentOrder(sorted.map(a => a.id))
      return
    }
    
    // Keep existing order for assignments that still exist
    const currentOrder = assignmentOrder.filter(id => allAssignmentIds.includes(id))
    
    // Add new assignments that aren't in the order yet
    const newAssignments = allAssignments.filter(
      assignment => !assignmentOrder.includes(assignment.id)
    )
    
    // Only update if there are new assignments
    if (newAssignments.length > 0) {
      setAssignmentOrder([...currentOrder, ...newAssignments.map(a => a.id)])
    } else if (currentOrder.length !== allAssignmentIds.length) {
      // If some assignments were removed, update the order
      setAssignmentOrder(currentOrder)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeAssignments.length, pendingAssignments.length])

  // Get ordered assignments (combining existing and pending)
  const getOrderedAssignments = () => {
    const allAssignments = [...employeeAssignments, ...pendingAssignments]
    const ordered = assignmentOrder
      .map(id => allAssignments.find(a => a.id === id))
      .filter(Boolean)
    const unordered = allAssignments.filter(
      a => !assignmentOrder.includes(a.id)
    )
    return [...ordered, ...unordered]
  }

  // Ref for infinite scroll observer for Available KRAs
  const kraLoadMoreTriggerRef = useRef(null)
  const isKrasInitialMount = useRef(true)
  
  // ============================================================================
  // Debounced Search and Filters for KRAs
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
  
  // Build filter params for KRA API
  const getKraFilterParams = useCallback(() => {
    return {
      search: debouncedSearchTerm || undefined,
      department: debouncedFilters.department.length > 0 ? debouncedFilters.department : undefined,
      role: debouncedFilters.role.length > 0 ? debouncedFilters.role : undefined,
      year: debouncedYears.length > 0 ? debouncedYears : undefined
    }
  }, [debouncedSearchTerm, debouncedFilters, debouncedYears])
  
  // Initial load and filter change handler for KRAs
  useEffect(() => {
    if (isKrasInitialMount.current) {
      isKrasInitialMount.current = false
      // Initial fetch
      resetAndFetchKRAs(getKraFilterParams())
    } else {
      // Fetch with new filters
      resetAndFetchKRAs(getKraFilterParams())
    }
  }, [debouncedSearchTerm, debouncedFilters, debouncedYears])
  
  // Infinite scroll for Available KRAs
  useEffect(() => {
    if (!kraLoadMoreTriggerRef.current || !krasPagination.hasMore || krasLoadingMore || krasLoading) return
    
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && krasPagination.hasMore && !krasLoadingMore && !krasLoading) {
          loadMoreKRAs(getKraFilterParams())
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    )
    
    observer.observe(kraLoadMoreTriggerRef.current)
    return () => observer.disconnect()
  }, [krasPagination.hasMore, krasLoadingMore, krasLoading, loadMoreKRAs, getKraFilterParams])
  
  // Update availableKRAs when kras changes
  useEffect(() => {
    setAvailableKRAs(kras)
  }, [kras])

  // Fetch user hierarchy and project team when component mounts or when employee ID changes
  useEffect(() => {
    const employeeId = getCurrentUserEmployeeId
    const canViewAll = hasPermission('view-all-kra-list')
    
    // Fetch hierarchy and project team if employee ID is available and user doesn't have view-all permission
    if (employeeId && !canViewAll) {
      fetchUserHierarchy(employeeId)
    } else {
      // If user has view-all permission, clear filters (show all)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
    }
  }, [getCurrentUserEmployeeId, fetchUserHierarchy, hasPermission, user?.email])

  // Handle click outside to close employee dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (employeeDropdownRef.current && !employeeDropdownRef.current.contains(event.target)) {
        setShowEmployeeDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])


  const loadEmployeeAssignments = async (employeeId) => {
    setLoadingAssignments(true)
    try {
      console.log('Loading employee assignments for:', employeeId)
      const result = await getEmployeeAssignments(employeeId)
      console.log('Load employee assignments result:', result)
      if (result.success) {
        console.log('Full result data:', result.data)
        console.log('Assignments from result:', result.data.data?.assignments)
        
        // Debug each assignment to check KRA data
        if (result.data.data?.assignments) {
          result.data.data.assignments.forEach((assignment, index) => {
            console.log(`Assignment ${index}:`, assignment)
            console.log(`Assignment ${index} KRA:`, assignment.kra)
          })
        }
        
        setEmployeeAssignments(result.data.data?.assignments || [])
        console.log('Set employee assignments:', result.data.data?.assignments)
      } else {
        console.error('Failed to load employee assignments:', result.error)
      }
    } catch (err) {
      console.error('Error loading employee assignments:', err)
    } finally {
      setLoadingAssignments(false)
    }
  }

  const handleEmployeeSelect = (employee) => {
    setSelectedEmployee(employee)
    setSelectedKRAs([])
    setEmployeeSearchTerm(`${employee.first_name} ${employee.last_name}`)
    setShowEmployeeDropdown(false)
  }

  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
    setShowAllEmployees(false) // Reset show all when searching
    if (!value) {
      setSelectedEmployee(null)
      setEmployeeAssignments([]) // Clear assigned KRAs when search is cleared
      setPendingAssignments([]) // Clear pending assignments as well
    }
  }

  const clearEmployeeSelection = () => {
    setSelectedEmployee(null)
    setEmployeeSearchTerm('')
    setShowEmployeeDropdown(false)
    setShowAllEmployees(false)
    setEmployeeAssignments([]) // Clear assigned KRAs when employee is cleared
    setPendingAssignments([]) // Clear pending assignments as well
    setAssignmentOrder([]) // Clear order as well
    // Note: Don't clear hierarchyEmployeeIds or projectTeamEmployeeIds here as they're needed for filtering
  }

  // Drag and drop handlers
  const handleDragStart = (e, assignmentId, index) => {
    // Check if the drag is starting from an interactive element (button, input, etc.)
    const target = e.target
    
    // If the event was already stopped (by a button's onDragStart), don't proceed
    if (e.defaultPrevented) {
      return
    }
    
    // Check if clicking directly on or inside an interactive element
    const isInteractiveElement = target.tagName === 'BUTTON' || 
                                 target.tagName === 'INPUT' || 
                                 target.tagName === 'SELECT' || 
                                 target.tagName === 'A' ||
                                 target.closest('button') || 
                                 target.closest('input') || 
                                 target.closest('select') || 
                                 target.closest('a') ||
                                 target.closest('[role="button"]')
    
    // If clicking on an interactive element (except drag handle), don't start drag
    if (isInteractiveElement && !target.closest('[data-drag-handle]')) {
      e.preventDefault()
      return
    }
    
    setDraggedItem({ id: assignmentId, index })
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/html', e.target.outerHTML)
    
    // Set opacity on the card element
    const card = e.currentTarget
    if (card) {
      card.style.opacity = '0.5'
    }
  }

  const handleDragOver = (e, index) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDraggedOverIndex(index)
  }

  const handleDragLeave = () => {
    setDraggedOverIndex(null)
  }

  const saveAssignmentOrder = async (newOrder) => {
    if (!selectedEmployee) return
    
    try {
      const token = getCookie(TOKEN)
      const orders = newOrder.map((assignmentId, index) => {
        const assignment = [...employeeAssignments, ...pendingAssignments].find(a => a.id === assignmentId)
        // Only save order for non-pending assignments
        if (assignment && !assignment.isPending) {
          return {
            assignment_id: assignmentId,
            display_order: index + 1
          }
        }
        return null
      }).filter(Boolean)
      
      if (orders.length === 0) return
      
      const response = await fetch(`${getApiBaseUrl()}/api/kra-assignments/bulk-order`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          employee_id: selectedEmployee.id,
          orders: orders
        })
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to save assignment order:', errorData.error)
      } else {
        const result = await response.json()
        console.log('Assignment order saved successfully:', result)
      }
    } catch (error) {
      console.error('Error saving assignment order:', error)
    }
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    setDraggedOverIndex(null)
    
    if (!draggedItem) return
    
    const orderedAssignments = getOrderedAssignments()
    const draggedIndex = orderedAssignments.findIndex(a => a.id === draggedItem.id)
    
    if (draggedIndex === -1 || draggedIndex === dropIndex) {
      setDraggedItem(null)
      return
    }
    
    // Create new order based on the visual order
    const newOrder = orderedAssignments.map(a => a.id)
    
    // Remove dragged item from its current position
    const draggedId = newOrder.splice(draggedIndex, 1)[0]
    
    // Insert at new position
    newOrder.splice(dropIndex, 0, draggedId)
    
    setAssignmentOrder(newOrder)
    setDraggedItem(null)
    
    // Save the new order to the database
    await saveAssignmentOrder(newOrder)
  }

  const handleDragEnd = (e) => {
    // Restore opacity on the card element
    const card = e.currentTarget
    if (card) {
      card.style.opacity = '1'
    }
    setDraggedItem(null)
    setDraggedOverIndex(null)
  }

  const handleKRAAdd = (kra) => {
    if (!hasPermission('kra-assign')) {
      alert('You do not have permission to assign KRAs.')
      return
    }

    if (!selectedEmployee) {
      alert('Please select an employee first before assigning KRAs.')
      return
    }

    // Add to pending assignments
    const newAssignment = {
      id: `pending-${Date.now()}`, // Temporary ID for pending assignments
      kra: kra,
      isPending: true
    }
    
    setPendingAssignments(prev => [...prev, newAssignment])
  }

  // Check if a KRA is already assigned or pending
  const isKRAAssigned = (kraId) => {
    const assignedKraIds = employeeAssignments.map(assignment => assignment.kra_id)
    const pendingKraIds = pendingAssignments.map(assignment => assignment.kra.id)
    return assignedKraIds.includes(kraId) || pendingKraIds.includes(kraId)
  }

  const handleKRARemove = async (assignment) => {
    if (!hasPermission('kra-assign')) {
      alert('You do not have permission to remove KRA assignments.')
      return
    }

    // Show confirmation dialog
    const isConfirmed = window.confirm(
      `Are you sure you want to remove the KRA "${assignment.kra.kra_title}" from ${selectedEmployee?.first_name} ${selectedEmployee?.last_name}?`
    )
    
    if (!isConfirmed) {
      return // User cancelled the deletion
    }

    setDeletingAssignment(assignment.id) // Set loading state

    try {
      if (assignment.isPending) {
        // Remove from pending assignments
        setPendingAssignments(prev => prev.filter(p => p.id !== assignment.id))
      } else {
        // Remove from database
        const result = await deleteAssignment(assignment.id)
        if (result.success) {
          await loadEmployeeAssignments(selectedEmployee.id)
        }
      }
    } catch (error) {
      console.error('Error removing KRA assignment:', error)
    } finally {
      setDeletingAssignment(null) // Clear loading state
    }
  }

  const handleSaveAssignments = async () => {
    if (!selectedEmployee || pendingAssignments.length === 0) return

    setSaving(true)
    try {
      const assignments = pendingAssignments.map(assignment => ({
        employee_id: selectedEmployee.id,
        kra_id: assignment.kra.id
      }))

      console.log('Saving assignments:', assignments) // Debug log
      const result = await bulkAssignKRAs(assignments)
      console.log('Save result:', result) // Debug log
      
      if (result.success) {
        // Clear pending assignments
        setPendingAssignments([])
        // Refresh employee assignments
        await loadEmployeeAssignments(selectedEmployee.id)
        console.log('Assignments saved successfully!') // Success feedback
        
        // Show success feedback
        setSaveSuccess(true)
        setTimeout(() => setSaveSuccess(false), 3000) // Hide after 3 seconds
        
        // Show info notification
        showNotification('info', 'The KRAs are stored')
      } else {
        console.error('Failed to save assignments:', result.error)
        showNotification('error', 'Failed to save KRA assignments: ' + (result.error || 'Unknown error'))
      }
    } catch (error) {
      console.error('Error saving assignments:', error)
      showNotification('error', 'Error saving KRA assignments: ' + (error.message || 'Unknown error'))
    } finally {
      setSaving(false)
    }
  }

  const handleBulkAssign = async () => {
    if (!selectedEmployee || selectedKRAs.length === 0) return

    const assignments = selectedKRAs.map(kra => ({
      employee_id: selectedEmployee.id,
      kra_id: kra.id,
      status: 'Active'
    }))

    const result = await bulkAssignKRAs(assignments)
    if (result.success) {
      setSelectedKRAs([])
      // Refresh employee assignments
      await loadEmployeeAssignments(selectedEmployee.id)
      // If showing only unassigned, the filtered list will automatically update
    }
  }

  // Removed handleKRAStatusChange as status column is no longer needed

  const toggleKRASelection = (kra) => {
    setSelectedKRAs(prev => {
      const isSelected = prev.some(selected => selected.id === kra.id)
      if (isSelected) {
        return prev.filter(selected => selected.id !== kra.id)
      } else {
        return [...prev, kra]
      }
    })
  }

  const getImpactColor = (impact) => {
    switch (impact) {
      case 'High': return 'bg-red-100 text-red-800'
      case 'Medium': return 'bg-yellow-100 text-yellow-800'
      case 'Low': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const toggleKRAExpansion = (kraId) => {
    setExpandedKRAs(prev => {
      const newSet = new Set(prev)
      if (newSet.has(kraId)) {
        newSet.delete(kraId)
      } else {
        newSet.add(kraId)
      }
      return newSet
    })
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
  useEffect(() => {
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
      
      // Also listen for scroll on scrollable containers
      const scrollableContainers = document.querySelectorAll('.overflow-auto, .overflow-y-auto')
      scrollableContainers.forEach(container => {
        container.addEventListener('scroll', handleScroll)
      })

      return () => {
        clearTimeout(timeoutId)
        document.removeEventListener('mousedown', handleClickOutside)
        window.removeEventListener('scroll', handleScroll, true)
        scrollableContainers.forEach(container => {
          container.removeEventListener('scroll', handleScroll)
        })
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

  // Removed getStatusColor as status column is no longer needed

  if (!hasPermission('kra-assign-view')) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600">You don't have permission to view KRA Assignments.</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {/* Notification */}
      <Notification
        type={notification.type}
        message={notification.message}
        onClose={closeNotification}
        isVisible={notification.isVisible}
      />

      {/* Portal Dropdown */}
      <PortalDropdown
        data={activeDropdown}
        onClose={handleDropdownClose}
        dropdownRef={dropdownRef}
      />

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
              onClick={clearError}
              className="text-red-600 hover:text-red-800 transition-colors"
              title="Dismiss error"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2">
        <div className="flex items-center justify-between">
          {/* Search Bar */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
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
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            )}
          </div>
          
          {/* Action Buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                showFilters
                  ? 'bg-green-700 text-white border-green-700'
                  : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
              </svg>
              Filters
              <svg className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Filters Panel */}
        {showFilters && (
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 mt-2">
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

                <div className="flex-1">
                  <MultiSelect
                    label="Department"
                    options={departments.map(dept => ({ value: dept, label: dept }))}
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

                <div className="flex-1">
                  <MultiSelect
                    label="Role"
                    options={roles.map(role => ({ value: role, label: role }))}
                    selectedValues={filters.role}
                    onSelectionChange={(values) => setFilters(prev => ({ ...prev, role: values }))}
                    placeholder="All Roles" 
                    searchPlaceholder="Filter roles..."
                    loading={filterOptionsLoading}
                  />
                </div>
              </div>
              
              {/* Clear Filters Button */}
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => {
                    setFilters({ department: [], role: [] })
                    // Reset to empty array (All Years)
                    setSelectedYears([])
                  }}
                  className="text-sm text-slate-600 hover:text-slate-800 transition-colors"
                  disabled={filters.department.length === 0 && filters.role.length === 0 && selectedYears.length === 0}
                >
                  Clear all filters
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Available KRAs */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Available KRAs</h3>
              {selectedEmployee && (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={showOnlyUnassigned}
                    onChange={(e) => setShowOnlyUnassigned(e.target.checked)}
                    className="rounded border-slate-300 text-green-700 focus:ring-green-700"
                  />
                  Show only unassigned
                </label>
              )}
            </div>
          </div>
          <div className="p-6 max-h-[600px] overflow-y-auto">
            {(krasLoading || !krasInitialLoadComplete) && filteredAvailableKRAs.length === 0 ? (
              <div className="flex justify-center items-center py-12">
                <div className="w-8 h-8 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                <span className="ml-3 text-slate-600">Loading KRAs...</span>
              </div>
            ) : krasInitialLoadComplete && filteredAvailableKRAs.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                {showOnlyUnassigned && selectedEmployee 
                  ? 'No unassigned KRAs available for this employee' 
                  : searchTerm || filters.department.length > 0 || filters.role.length > 0 || selectedYears.length > 0
                    ? 'No KRAs found. Try adjusting your search or filters.'
                    : 'No KRAs available'}
              </div>
            ) : (
              <div className="space-y-3">
                        {filteredAvailableKRAs.map(kra => {
                          const isAssigned = isKRAAssigned(kra.id)
                          const isExpanded = expandedKRAs.has(kra.id)
                          return (
                            <div key={kra.id} className={`border rounded-lg transition-colors ${
                              isAssigned 
                                ? 'border-slate-200 bg-slate-50 opacity-60' 
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}>
                              <div className="p-3">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3 flex-1">
                                    {/* Accordion Toggle Button */}
                                    <button
                                      onClick={() => toggleKRAExpansion(kra.id)}
                                      className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
                                      title={isExpanded ? "Collapse details" : "Expand details"}
                                    >
                                      <svg 
                                        className={`w-4 h-4 text-slate-600 transition-transform duration-200 ${
                                          isExpanded ? 'rotate-180' : ''
                                        }`} 
                                        fill="none" 
                                        stroke="currentColor" 
                                        viewBox="0 0 24 24"
                                      >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                                      </svg>
                                    </button>
                                    
                                    <div className="flex-1">
                                      <h4 className={`font-medium text-sm mb-1 ${
                                        isAssigned ? 'text-green-700' : 'text-green-700'
                                      }`}>{kra.kra_title}</h4>
                                      <div className="flex items-center gap-2 text-xs text-slate-600">
                                        <TruncatedList
                                          items={Array.isArray(kra.departments) ? kra.departments : (kra.department ? [kra.department] : [])}
                                          type="department"
                                        />
                                        <span>•</span>
                                        <TruncatedList
                                          items={Array.isArray(kra.role) ? kra.role : (kra.role ? [kra.role] : [])}
                                          type="role"
                                        />
                                        {isAssigned && <span className="text-slate-500">(Already assigned)</span>}
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <div className="flex items-center gap-2">
                                    {getKraYear(kra) && (
                                      <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                        {getKraYear(kra)}
                                      </span>
                                    )}
                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getImpactColor(kra.impact)}`}>
                                      {kra.impact}
                                    </span>
                                    {hasPermission('kra-assign') ? (
                                      <button
                                        onClick={() => !isAssigned && handleKRAAdd(kra)}
                                        disabled={isAssigned}
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                          isAssigned
                                            ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                                            : 'bg-green-700 text-white hover:bg-green-800'
                                        }`}
                                        title={isAssigned ? "Already assigned" : "Assign KRA"}
                                      >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                                        </svg>
                                      </button>
                                    ) : (
                                      <div className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center" title="No permission to assign KRAs">
                                        <svg className="w-3 h-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                                        </svg>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              
                              {/* Accordion Content */}
                              {isExpanded && (
                                <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-4">
                                  {/* Description Card */}
                                  {kra.description && (
                                    <div className="bg-white rounded-lg border border-slate-200 p-4">
                                      <h5 className="font-semibold text-sm text-slate-900 mb-2 flex items-center gap-2">
                                        <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                                        </svg>
                                        Description
                                      </h5>
                                      <p className="text-sm text-slate-700 leading-relaxed">{kra.description}</p>
                                    </div>
                                  )}
                                  
                                  {/* Expectations/KPI Card */}
                                  {kra.expectations && kra.expectations.length > 0 && (
                                    <div className="bg-white rounded-lg border border-slate-200 p-4">
                                      <h5 className="font-semibold text-sm text-slate-900 mb-3 flex items-center gap-2">
                                        <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
                                        </svg>
                                        Expectations / Outcomes
                                      </h5>
                                      <ul className="space-y-2">
                                        {kra.expectations.map((expectation, index) => (
                                          <li key={index} className="flex items-start gap-2 text-sm text-slate-700">
                                            <span className="flex-shrink-0 w-1.5 h-1.5 bg-green-700 rounded-full mt-2"></span>
                                            <span className="leading-relaxed">{expectation}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  
                                  {/* Show message if no details available */}
                                  {!kra.description && (!kra.expectations || kra.expectations.length === 0) && (
                                    <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
                                      <p className="text-sm text-slate-500">No additional details available for this KRA</p>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                        
                        {/* Infinite Scroll Trigger */}
                        <div ref={kraLoadMoreTriggerRef} className="h-4" />
                        
                        {/* Loading More Indicator */}
                        {krasLoadingMore && (
                          <div className="flex justify-center items-center py-4">
                            <div className="w-6 h-6 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                            <span className="ml-3 text-slate-600 text-sm">Loading more KRAs...</span>
                          </div>
                        )}
              </div>
            )}
          </div>
        </div>

        {/* Assigned KRAs */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Assigned KRAs for {selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '--'} 
                
              </h3>
                            {/* Employee Selection */}
                            <div className="w-64 relative" ref={employeeDropdownRef}>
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
                                      {!hasPermission('view-all-kra-list') && hierarchyEmployeeIds.size === 0 && projectTeamEmployeeIds.size === 0 && getCurrentUserEmployeeId
                                        ? 'No employees found in your hierarchy or project teams. You can only view KRA assignments for employees who report to you or are in your project teams.'
                                        : 'No employees found'}
                                    </div>
                                  ) : (
                                    <>
                                      {searchableEmployees.map(emp => (
                                        <button
                                          key={emp.id}
                                          onClick={() => handleEmployeeSelect(emp)}
                                          className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                                        >
                                          <div className="font-medium text-slate-900">
                                            {emp.first_name} {emp.last_name}
                                          </div>
                                          <div className="text-xs text-slate-500">
                                            {emp.department} • {emp.designation || emp.zoho_role}
                                          </div>
                                        </button>
                                      ))}
                                      
                                      {/* Show more button when not searching and there are more employees (only if user doesn't have view-all permission) */}
                                      {!employeeSearchTerm.trim() && !showAllEmployees && filteredEmployees.length > 20 && !hasPermission('view-all-kra-list') && (
                                        <button
                                          onClick={() => setShowAllEmployees(true)}
                                          className="w-full text-left px-3 py-2 text-sm text-green-700 hover:bg-green-50 focus:bg-green-50 focus:outline-none border-t border-slate-200"
                                        >
                                          Show all {filteredEmployees.length} employees...
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
            </div>
          </div>
          <div className="p-6">
            {loadingAssignments ? (
              <div className="flex justify-center items-center py-12">
                <div className="w-8 h-8 border-4 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                <span className="ml-3 text-slate-600">Loading assigned KRAs...</span>
              </div>
            ) : (employeeAssignments.length === 0 && pendingAssignments.length === 0) ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                {selectedEmployee ? 'No KRAs assigned to this employee' : 'Select an employee to view assigned KRAs'}
              </div>
            ) : (
              <div className="space-y-3">
                {/* Debug info */}
                {console.log('Rendering employeeAssignments:', employeeAssignments)}
                {/* Existing assignments */}
                {getOrderedAssignments().map((assignment, index) => {
                  // Safety check for KRA data
                  if (!assignment.kra) {
                    console.warn('Assignment missing KRA data:', assignment)
                    return null
                  }
                  
                  const isExpanded = expandedKRAs.has(assignment.kra.id)
                  const isPending = assignment.isPending || false
                  const isDragging = draggedItem?.id === assignment.id
                  const isDragOver = draggedOverIndex === index
                  return (
                    <div 
                      key={assignment.id} 
                      draggable={!isPending}
                      onDragStart={!isPending ? (e) => handleDragStart(e, assignment.id, index) : undefined}
                      onDragEnd={!isPending ? handleDragEnd : undefined}
                      onDragOver={!isPending ? (e) => handleDragOver(e, index) : undefined}
                      onDragLeave={!isPending ? handleDragLeave : undefined}
                      onDrop={!isPending ? (e) => handleDrop(e, index) : undefined}
                      className={`border rounded-lg transition-all ${
                        isPending ? 'cursor-default' : 'cursor-move'
                      } ${
                        isPending 
                          ? 'border-green-200 bg-green-50 hover:bg-green-100' 
                          : 'border-slate-200 hover:bg-slate-50'
                      } ${
                        isDragging ? 'opacity-50' : ''
                      } ${
                        isDragOver ? 'border-green-700 border-2 shadow-md' : ''
                      }`}
                    >
                      <div className="p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 flex-1">
                            {/* Serial Number */}
                            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-sm font-semibold text-slate-700">
                              {index + 1}
                            </div>
                            
                            {/* Accordion Toggle Button */}
                            <button
                              onClick={() => toggleKRAExpansion(assignment.kra.id)}
                              onMouseDown={(e) => e.stopPropagation()}
                              onDragStart={(e) => e.stopPropagation()}
                              className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
                              title={isExpanded ? "Collapse details" : "Expand details"}
                            >
                              <svg 
                                className={`w-4 h-4 text-slate-600 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`} 
                                fill="none" 
                                stroke="currentColor" 
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                              </svg>
                            </button>
                            
                            <div className="flex-1">
                              <h4 className="font-medium text-green-700 text-sm mb-1">{assignment.kra.kra_title}</h4>
                              <div className="flex items-center gap-2 text-xs text-slate-600">
                                <TruncatedList
                                  items={Array.isArray(assignment.kra.departments) ? assignment.kra.departments : (assignment.kra.department ? [assignment.kra.department] : [])}
                                  type="department"
                                />
                                <span>•</span>
                                <TruncatedList
                                  items={Array.isArray(assignment.kra.role) ? assignment.kra.role : (assignment.kra.role ? [assignment.kra.role] : [])}
                                  type="role"
                                />
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            {getKraYear(assignment.kra) && (
                              <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                {getKraYear(assignment.kra)}
                              </span>
                            )}
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getImpactColor(assignment.kra.impact)}`}>
                              {assignment.kra.impact}
                            </span>
                            {hasPermission('kra-assign') ? (
                              <button
                                onClick={() => handleKRARemove(assignment)}
                                disabled={deletingAssignment === assignment.id}
                                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                  deletingAssignment === assignment.id
                                    ? 'bg-red-400 cursor-not-allowed'
                                    : 'bg-red-600 hover:bg-red-700'
                                }`}
                                title={deletingAssignment === assignment.id ? "Removing..." : "Remove KRA"}
                              >
                                {deletingAssignment === assignment.id ? (
                                  <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                ) : (
                                  <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                                  </svg>
                                )}
                              </button>
                            ) : (
                              <div className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center" title="No permission to remove KRAs">
                                <svg className="w-3 h-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      
                      {/* Accordion Content */}
                      {isExpanded && (
                        <div className={`border-t p-4 space-y-4 ${
                          isPending 
                            ? 'border-green-200 bg-green-100' 
                            : 'border-slate-200 bg-slate-50'
                        }`}>
                          {/* Description Card */}
                          {assignment.kra.description && (
                            <div className="bg-white rounded-lg border border-slate-200 p-4">
                              <h5 className="font-semibold text-sm text-slate-900 mb-2 flex items-center gap-2">
                                <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                                </svg>
                                Description
                              </h5>
                              <p className="text-sm text-slate-700 leading-relaxed">{assignment.kra.description}</p>
                            </div>
                          )}
                          
                          {/* Expectations/KPI Card */}
                          {assignment.kra.expectations && assignment.kra.expectations.length > 0 && (
                            <div className="bg-white rounded-lg border border-slate-200 p-4">
                              <h5 className="font-semibold text-sm text-slate-900 mb-3 flex items-center gap-2">
                                <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
                                </svg>
                                Expectations / Outcomes
                              </h5>
                              <ul className="space-y-2">
                                {assignment.kra.expectations.map((expectation, index) => (
                                  <li key={index} className="flex items-start gap-2 text-sm text-slate-700">
                                    <span className="flex-shrink-0 w-1.5 h-1.5 bg-green-800 rounded-full mt-2"></span>
                                    <span className="leading-relaxed">{expectation}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          
                          {/* Show message if no details available */}
                          {!assignment.kra.description && (!assignment.kra.expectations || assignment.kra.expectations.length === 0) && (
                            <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
                              <p className="text-sm text-slate-500">No additional details available for this KRA</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
                            </div>
            )}
          </div>
          
          {/* Save Button */}
          {pendingAssignments.length > 0 && hasPermission('kra-assign') && (
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">
                  {pendingAssignments.length} KRA{pendingAssignments.length !== 1 ? 's' : ''} assignment
                </span>
                <button
                  onClick={handleSaveAssignments}
                  disabled={saving}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                    saving
                      ? 'bg-green-700 cursor-not-allowed'
                      : saveSuccess
                      ? 'bg-green-700 text-white'
                      : 'bg-green-700 text-white hover:bg-green-800'
                  }`}
                >
                  {saving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-white">Saving...</span>
                    </>
                  ) : saveSuccess ? (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                      </svg>
                      Saved!
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                      </svg>
                      Save Assignments
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default KRAAssignmentTab