import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useLocation } from 'react-router-dom'
import ResourceAllocationMatrix from '../components/ResourceAllocationMatrix.jsx'
import SavedFiltersManager from '../components/SavedFiltersManager.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { usePermissions } from '../context/PermissionContext.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'
import { getWeekNumber, getCurrentWeekRange, isAllocationInCurrentWeek } from '../utils/calculationUtils.js'

// Import tab components directly to prevent flickering
import ProjectsTab from './tabs/ProjectsTab.jsx'
import SixWeekForecastTab from './tabs/SixWeekForecastTab.jsx'
import AllocationAnalysisTab from './tabs/AllocationAnalysisTab.jsx'
import OverallUtilizationTab from './tabs/OverallUtilizationTab.jsx'
import CustomerProjectsTab from './tabs/CustomerProjectsTab.jsx'
import AIFilterChatbot from '../components/AIFilterChatbot.jsx'
// import GanttChartTab from './tabs/GanttChartTab.jsx'

// Import shared filter components
import { MultiSelect } from '../components/common/MultiSelect'
import UtilizationPercentageFilter from '../components/filters/UtilizationFilter.jsx'
import WeekFilter from '../components/filters/WeekFilter.jsx'


const TABLE_VIEW_MAPPING = {
  'customer-projects' : 'customers',
  'projects' : 'projects',
  'utilization' : 'project_allocations'
}

const AI_FILER_ENABLED_VIEW  = Object.keys(TABLE_VIEW_MAPPING); 

const ADDITIONAL_FIELDS_MAPPING = {
  'utilization' : [
        "employee_employee_id",
        "employee_name",
        "project_name"
    ]
}

// CSS for animations
const animationStyles = `
  @keyframes fade-in {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .animate-fade-in {
    animation: fade-in 0.2s ease-out;
  }
  
  .tab-content {
    transition: opacity 0.15s ease-in-out;
  }
  
  .tab-content.loading {
    opacity: 0.7;
  }
  
  .tab-content.loaded {
    opacity: 1;
  }
  
  /* Custom scrollbar styles for MultiSelect dropdowns */
  .scrollbar-thin {
    scrollbar-width: thin;
  }
  
  .scrollbar-thin::-webkit-scrollbar {
    width: 6px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 3px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 3px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
  
  .scrollbar-thumb-gray-300::-webkit-scrollbar-thumb {
    background: #d1d5db;
  }
  
  .scrollbar-track-gray-100::-webkit-scrollbar-track {
    background: #f3f4f6;
  }
  
  .hover\\:scrollbar-thumb-gray-400:hover::-webkit-scrollbar-thumb {
    background: #9ca3af;
  }
  
  /* Select dropdown option styling - green theme */
  select option {
    background-color: white;
    color: #1e293b;
  }
  
  select option:checked {
    background-color: #166534 !important; /* green-800 */
    color: white !important;
  }
  
  select option:hover {
    background-color: #dcfce7 !important; /* green-100 */
    color: #166534 !important; /* green-800 */
  }
  
  /* For selected option in dropdown (when dropdown is open) */
  select:focus option:checked {
    background-color: #166534 !important; /* green-800 */
    color: white !important;
  }
`

// Removed inline MultiSelect component - now using shared component
// Removed inline UtilizationPercentageFilter - now using extracted component
// Removed inline WeekFilter - now using extracted component

// Extracted PartialLoadingWarning component to prevent recreation on every render
const PartialLoadingWarning = React.memo(({ forecastError, onRetry }) => {
  if (!forecastError) return null
  
  return (
    <div className="mb-4 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
      <div className="flex items-start">
        <div className="flex-shrink-0">
          <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        </div>
        <div className="ml-3">
          <h3 className="text-sm font-medium text-yellow-800">
            Some features may be limited
          </h3>
          <div className="mt-2 text-sm text-yellow-700">
            <p>{forecastError}</p>
            <p className="mt-1">The Projects tab will work normally, but allocation features may be unavailable.</p>
          </div>
          <div className="mt-3">
            <button
              onClick={onRetry}
              className="text-sm bg-yellow-100 text-yellow-800 px-3 py-1 rounded-md hover:bg-yellow-200 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    </div>
  )
})

PartialLoadingWarning.displayName = 'PartialLoadingWarning'

// Fetch a single data type from API (no cache)
const fetchProjectsData = async (dataType, token, options = {}) => {
  const baseUrl = getApiBaseUrl()
  const { limit, offset, project_tab } = options
  let url = ''
  if (dataType === 'customers') {
    debugger; 
    url = `${baseUrl}/api/customers`
  } else if (dataType === 'projects') {
    debugger;
    const params = []
    if (limit !== undefined) params.push(`limit=${limit}`)
    if (offset !== undefined) params.push(`offset=${offset}`)
    if (project_tab !== undefined) params.push(`project_tab=${project_tab}`)
    url = `${baseUrl}/api/projects${params.length ? `?${params.join('&')}` : ''}`
  } else if (dataType === 'employees') {
    // No limit/offset: backend returns all employees
    url = `${baseUrl}/api/employees`
  } else if (dataType === 'allocations') {
    url = `${baseUrl}/api/allocations`
  } else {
    throw new Error(`Unknown data type: ${dataType}`)
  }
  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Failed to fetch' }))
    throw new Error(err.error || `Failed to fetch ${dataType}`)
  }
  const data = await response.json()
  if (dataType === 'customers') return data.customers || []
  if (dataType === 'projects') return data
  if (dataType === 'employees') return data.employees || []
  if (dataType === 'allocations') return data.allocations || []
  return []
}

const Projects = () => {
  const location = useLocation()
  const { isAuthenticated } = useAuth()
  const { hasPermission, loading: permissionsLoading } = usePermissions()
  // Initialize with null to prevent loading 'projects' tab data before we determine the correct default tab
  const [currentView, setCurrentView] = useState(null) // 'projects', 'utilization', 'matrix', 'forecast', 'analytics', 'customer-projects'
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showFilters, setShowFilters] = useState(false)
  const [showAIFilter, setShowAIFilter] = useState(false)
  const [isAIDataFetched, setAIDataFetched] = useState(false);
  const [savedFiltersRefreshTrigger, setSavedFiltersRefreshTrigger] = useState(0)
  
  // State for utilization timeline view
  const [utilizationViewState, setUtilizationViewState] = useState({
    viewType: 'month',
    currentDate: new Date()
  })
  const [filters, setFilters] = useState({
    // Projects filters
    status: '',
    department: '',
    project_manager: '',
    project_type: '',
    priority: '',
    // Forecast filters
    role: '',
    allocation_status: '',
    project: '',
    // Matrix filters
    resource_type: '',
    utilization: '',
    availability: '',
    skill_level: '',
    // Analytics filters
    time_period: '',
    efficiency: '',
    analysis_type: '',
    metric: '',
    // Utilization filters
    utilization_percentage: '', // Keep for backward compatibility
    city: '',
    // Multi-select filters for utilization
    selected_parent_departments: [],
    selected_departments: [],
    selected_projects: [],
    selected_roles: [],
    selected_project_types: [],
    selected_locations: [],
    selected_utilization_ranges: [], // New: array of selected predefined ranges
    custom_utilization_range: null, // New: { min, max } or null
    // Multi-select filters for projects view
    selected_projects_projects: [],
    selected_project_types_projects: [],
    selected_practices_projects: [],
    selected_project_managers_projects: [],
    // Multi-select filters for matrix view
    selected_projects_matrix: [],
    selected_project_types_matrix: [],
    selected_practices_matrix: [],
    // Multi-select filters for forecast view
    selected_parent_departments_forecast: [],
    selected_departments_forecast: [],
    selected_roles_forecast: [],
    selected_projects_forecast: [],
    selected_project_types_forecast: [],
    selected_practices_forecast: [],
    // Multi-select filters for utilization view
    selected_practices_utilization: [],
    // Customer filter for utilization view
    selected_customers: [],
    // Customer projects filters
    account_status: '',
    // Week-based filter for utilization view (multi-select)
    selected_weeks: (() => {
      // Default to current week instead of all weeks
      const { start: currentWeekStart, end: currentWeekEnd } = getCurrentWeekRange()
      const weekNumber = getWeekNumber(currentWeekStart)
      
      return [{
        start: new Date(currentWeekStart),
        end: new Date(currentWeekEnd),
        label: `Week ${weekNumber} (${currentWeekStart.getDate()}-${currentWeekEnd.getDate()})`
      }]
    })() // Default to current week, otherwise contains array of { start, end, label }
  })

  // Local state for UI (synced with cache)
  const [projects, setProjects] = useState([])
  const [employees, setEmployees] = useState([])
  const [customers, setCustomers] = useState([])
  const [weeklyAllocations, setWeeklyAllocations] = useState([])
  const [aiData, setAiData] = useState([]);
  
  // Track which tabs have loaded their data
  const [loadedTabs, setLoadedTabs] = useState(new Set())
  
  // Loading states per data type
  const [loadingStates, setLoadingStates] = useState({
    customers: false,
    projects: false,
    employees: false,
    allocations: false
  })

  // Projects pagination (for Projects tab "load more")
  const [projectsPagination, setProjectsPagination] = useState({
    limit: 20,
    offset: 0,
    total: 0,
    hasMore: false
  })

  // Callback function to update allocations optimistically (without refetching)
  const updateAllocations = useCallback((updater) => {
    setWeeklyAllocations(prev => typeof updater === 'function' ? updater(prev) : updater)
  }, [])

  // Callback function to update projects optimistically (without refetching)
  const updateProjects = useCallback((updater) => {
    setProjects(prev => typeof updater === 'function' ? updater(prev) : updater)
  }, [])

  // Callback function to update customers optimistically (without refetching)
  const updateCustomers = useCallback((updater) => {
    setCustomers(prev => typeof updater === 'function' ? updater(prev) : updater)
  }, [])

  // Helper function to check if allocation overlaps with selected weeks - memoized with useCallback
  const isAllocationInSelectedWeeks = useCallback((allocation, selectedWeeks) => {
    if (!selectedWeeks || selectedWeeks.length === 0) {
      return true // No weeks selected means "ALL weeks" (fallback case)
    }
    
    if (!allocation.start_date || !allocation.end_date) return false
    
    const allocationStart = new Date(allocation.start_date)
    const allocationEnd = new Date(allocation.end_date)
    
    // Check if allocation overlaps with any of the selected weeks
    return selectedWeeks.some(selectedWeek => {
      if (!selectedWeek.start || !selectedWeek.end) return false
      
      const weekStart = new Date(selectedWeek.start)
      const weekEnd = new Date(selectedWeek.end)
      
      return allocationStart <= weekEnd && allocationEnd >= weekStart
    })
  }, [])

  // Helper function to calculate employee count for each project - memoized with useCallback
  const getProjectEmployeeCount = useCallback((projectId) => {
    if (!employees.length || !weeklyAllocations.length) return 0
    
    // Get selected weeks from filters
    const selectedWeeks = filters.selected_weeks || []
    
    // Get unique employee IDs who have allocations for this project and selected weeks
    const employeeIds = new Set()
    weeklyAllocations.forEach(allocation => {
      if (allocation && allocation.project_id === projectId && allocation.employee_id) {
        // Only include allocations that overlap with selected weeks
        if (isAllocationInSelectedWeeks(allocation, selectedWeeks)) {
          employeeIds.add(allocation.employee_id)
        }
      }
    })
    
    return employeeIds.size
  }, [employees.length, weeklyAllocations, filters.selected_weeks, isAllocationInSelectedWeeks])

  // Helper function to calculate utilization count for each project - memoized with useCallback
  const getProjectUtilizationCount = useCallback((projectId) => {
    if (!employees.length || !weeklyAllocations.length) return 0
    
    // Get selected weeks from filters
    const selectedWeeks = filters.selected_weeks || []
    
    // Filter allocations for this project and selected weeks
    const projectAllocations = weeklyAllocations.filter(allocation => {
      if (!allocation || allocation.project_id !== projectId || !allocation.employee_id) {
        return false
      }
      
      // Only include allocations that overlap with selected weeks
      return isAllocationInSelectedWeeks(allocation, selectedWeeks)
    })
    
    if (projectAllocations.length === 0) return 0
    
    // Group allocations by employee to handle multiple weeks
    const employeeAllocations = {}
    projectAllocations.forEach(allocation => {
      const empId = allocation.employee_id
      if (!employeeAllocations[empId]) {
        employeeAllocations[empId] = []
      }
      employeeAllocations[empId].push(allocation.allocation_percentage || 0)
    })
    
    // Calculate average allocation percentage for each employee
    const employeeAvgAllocations = Object.keys(employeeAllocations).map(empId => {
      const percentages = employeeAllocations[empId]
      const average = percentages.reduce((sum, pct) => sum + pct, 0) / percentages.length
      return average
    })
    
    // Sum all average allocations to get total utilization percentage
    const totalUtilizationPercentage = employeeAvgAllocations.reduce((sum, avg) => sum + avg, 0)
    
    // Convert to utilization count (total percentage / 100)
    const utilizationCount = Math.round((totalUtilizationPercentage / 100) * 100) / 100 // Round to 2 decimal places
    
    return utilizationCount
  }, [employees.length, weeklyAllocations, filters.selected_weeks, isAllocationInSelectedWeeks])

  // Helper function to get projects filtered by selected customers - memoized
  const getFilteredProjectsByCustomer = useMemo(() => {
    // If no customers are selected, show all projects
    if (!filters.selected_customers || filters.selected_customers.length === 0) {
      return projects
    }
    
    // Filter projects to only show those belonging to selected customers
    return projects.filter(project => 
      filters.selected_customers.includes(project.customer_id)
    )
  }, [projects, filters.selected_customers])
  // Overall loading state (true if any data type is loading)
  const loading = useMemo(() => {
    return Object.values(loadingStates).some(state => state === true)
  }, [loadingStates])
  
  const [error, setError] = useState(null)
  const [forecastLoading, setForecastLoading] = useState(false)
  const [forecastError, setForecastError] = useState(null)
  const [expandedDepartments, setExpandedDepartments] = useState(new Set())
  const [expandedProjects, setExpandedProjects] = useState(new Set())
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [selectedProject, setSelectedProject] = useState(null)
  const [editingAllocation, setEditingAllocation] = useState(null)
  const [projectTeamMembers, setProjectTeamMembers] = useState({})
  const [newProject, setNewProject] = useState({
    name: '',
    description: '',
    status: 'Planning',
    start_date: '',
    end_date: '',
    progress_percentage: 0,
    budget: '',
    spent_budget: 0,
    project_manager_id: null,
    project_type: '',
    custom_project_type: '',
    customer_id: null,
    practice: '',
    practice_other: '',
    priority: ''
  })

  // Fetch individual API with detailed error handling
  const fetchWithErrorHandling = async (url, dataType, token) => {
    try {
      
      const response = await fetch(url, {
        headers: { 
          'Authorization': `Bearer ${token}`, 
          'Content-Type': 'application/json' 
        }
      })
      
      
      if (!response.ok) {
        // Log detailed error information for debugging
        const errorText = await response.text().catch(() => 'Unable to read error response')
        console.error(`❌ ${dataType} API Error:`, {
          status: response.status,
          statusText: response.statusText,
          url: url,
          errorBody: errorText
        })
        
        throw new Error(`${dataType} API returned ${response.status}: ${response.statusText}`)
      }
      
      const data = await response.json()
      return { success: true, data }
      
    } catch (err) {
      console.error(`💥 ${dataType} fetch failed:`, err)
      return { 
        success: false, 
        error: err.message,
        dataType 
      }
    }
  }

  /**
   * Lazy load data for a specific tab
   * Only fetches data that hasn't been loaded yet or is stale
   */
  const loadTabData = useCallback(async (tabName) => {
    if (!isAuthenticated()) {
      setError('Please log in to view projects')
      return
    }

    // Define data requirements for each tab
    // CRITICAL: Only include 'projects' in requirements for the 'projects' tab
    // For other tabs, projects are optional and will be used from cache if available
    const tabDataRequirements = {
      'customer-projects': ['customers', 'employees'], // Removed 'projects' - will use cache if available
      'projects': ['projects', 'employees', 'customers'],
      'utilization': ['allocations', 'employees', 'customers'], // Removed 'projects' - will use cache if available
      'matrix': ['allocations', 'employees'], // Removed 'projects' - will use cache if available
      'forecast': ['allocations', 'employees'], // Removed 'projects' - will use cache if available
      'analytics': ['allocations', 'employees'] // Removed 'projects' - will use cache if available
    }

    const requiredDataTypes = tabDataRequirements[tabName] || []
    if (requiredDataTypes.length === 0) return

    // Check if tab has already loaded or we already have required data in state
    const hasAllRequiredData = requiredDataTypes.every(dataType => {
      if (dataType === 'customers') return customers.length > 0
      if (dataType === 'projects') return projects.length > 0
      if (dataType === 'employees') return employees.length > 0
      if (dataType === 'allocations') return weeklyAllocations.length > 0
      return false
    })

    if (loadedTabs.has(tabName) || hasAllRequiredData) {
      if (!loadedTabs.has(tabName)) {
        setLoadedTabs(prev => new Set([...prev, tabName]))
      }
      return
    }

    try {
      // Set loading states (only for data types that will actually be fetched)
      setLoadingStates(prev => {
        const newStates = { ...prev }
        requiredDataTypes.forEach(type => {
          newStates[type] = true
        })
        return newStates
      })
      setError(null)
      setForecastError(null)
      setAiData([])

      // Fetch required data types (projects are NOT in requiredDataTypes for non-'projects' tabs)
      // This ensures projects API is NEVER called for tabs other than 'projects'
      const dataTypesToFetch = requiredDataTypes // No filtering needed - 'projects' is already excluded
      
      // CRITICAL: Double-check that 'projects' is not in dataTypesToFetch for non-'projects' tabs
      // This is a safety check to prevent accidental projects API calls
      if (tabName !== 'projects' && dataTypesToFetch.includes('projects')) {
        console.error(`[Projects.jsx] ERROR: 'projects' found in dataTypesToFetch for tab: ${tabName}. This should never happen!`)
        // Remove 'projects' from the array as a safety measure
        dataTypesToFetch.splice(dataTypesToFetch.indexOf('projects'), 1)
      }
      
      const token = getCookie(TOKEN)
      if (!token) {
        setLoadingStates(prev => ({ ...prev, customers: false, projects: false, employees: false, allocations: false }))
        return
      }

      const fetchPromises = dataTypesToFetch.map(async (dataType) => {
        try {
          let data
          if (dataType === 'customers') {
            data = await fetchProjectsData('customers', token)
          } else if (dataType === 'projects') {
            if (tabName !== 'projects') {
              return { success: false, dataType: 'projects', error: 'Projects fetch blocked for non-projects tab' }
            }
            const res = await fetchProjectsData('projects', token, { limit: 20, offset: 0, project_tab: 'active' })
            data = res.projects || []
            setProjectsPagination({
              limit: res.limit ?? 20,
              offset: data.length,
              total: res.total ?? data.length,
              hasMore: res.has_more ?? false
            })
          } else if (dataType === 'employees') {
            data = await fetchProjectsData('employees', token)
          } else if (dataType === 'allocations') {
            data = await fetchProjectsData('allocations', token)
          } else {
            throw new Error(`Unknown data type: ${dataType}`)
          }

          if (dataType === 'projects' && Array.isArray(data)) {
            setProjects(data)
          } else if (dataType === 'customers') setCustomers(data)
          else if (dataType === 'employees') setEmployees(data)
          else if (dataType === 'allocations') setWeeklyAllocations(data)

          return { success: true, dataType }
        } catch (err) {
          console.error(`Error loading ${dataType}:`, err)
          return { success: false, dataType, error: err.message }
        }
      })

      const results = await Promise.allSettled(fetchPromises)
      
      // Check for errors
      const errors = []
      results.forEach((result, index) => {
        if (result.status === 'rejected' || (result.value && !result.value.success)) {
          const dataType = dataTypesToFetch[index] // Use filtered array
          const errorMsg = result.status === 'rejected' 
            ? result.reason?.message 
            : result.value?.error
          errors.push(`${dataType}: ${errorMsg || 'Failed to load'}`)
        }
      })

      if (errors.length > 0) {
        // Only set error if critical data failed
        const criticalTypes = ['projects', 'customers']
        const hasCriticalError = errors.some(err => 
          criticalTypes.some(type => err.includes(type))
        )
        if (hasCriticalError) {
          setError(`Failed to load: ${errors.join(', ')}`)
        }
      }

      // Mark tab as loaded
      setLoadedTabs(prev => new Set([...prev, tabName]))

    } catch (err) {
      console.error('Error loading tab data:', err)
      setError(`Unexpected error: ${err.message}`)
    } finally {
      // Clear loading states (only for data types that were actually fetched)
      setLoadingStates(prev => {
        const newStates = { ...prev }
        requiredDataTypes.forEach(type => {
          newStates[type] = false
        })
        return newStates
      })
    }
  }, [isAuthenticated, loadedTabs])

  // Load data when tab changes
  // CRITICAL: Only load data if currentView is set (not null) to prevent loading 'projects' before default tab is determined
  useEffect(() => {
    if (isAuthenticated() && currentView) {
      loadTabData(currentView)
    }
  }, [currentView, isAuthenticated, loadTabData])

  // Legacy fetchAllData for backward compatibility (used by retry buttons)
  const fetchAllData = useCallback(async () => {
    if (!isAuthenticated()) {
      setError('Please log in to view projects')
      return
    }
    const token = getCookie(TOKEN)
    if (!token) return
    try {
      setLoadingStates({ customers: true, projects: true, employees: true, allocations: true })
      setError(null)
      setForecastError(null)
      setAiData([])
      const [customersData, projectsRes, employeesData, allocationsData] = await Promise.all([
        fetchProjectsData('customers', token),
        fetchProjectsData('projects', token, { limit: 20, offset: 0, project_tab: 'active' }),
        fetchProjectsData('employees', token),
        fetchProjectsData('allocations', token)
      ])
      setCustomers(customersData)
      setProjects(projectsRes.projects || [])
      setProjectsPagination({
        limit: projectsRes.limit ?? 20,
        offset: (projectsRes.projects || []).length,
        total: projectsRes.total ?? 0,
        hasMore: projectsRes.has_more ?? false
      })
      setEmployees(employeesData)
      setWeeklyAllocations(allocationsData)
      setLoadedTabs(new Set(['customer-projects', 'projects', 'utilization', 'matrix', 'forecast', 'analytics']))
    } catch (err) {
      console.error('Error fetching all data:', err)
      setError(`Unexpected error: ${err.message}`)
    } finally {
      setLoadingStates({ customers: false, projects: false, employees: false, allocations: false })
    }
  }, [isAuthenticated])

  // Legacy fetchProjects for backward compatibility
  const fetchProjects = useCallback(async () => {
    if (!isAuthenticated()) {
      setError('Please log in to view projects')
      return
    }
    const token = getCookie(TOKEN)
    if (!token) return
    try {
      setLoadingStates(prev => ({ ...prev, projects: true }))
      const res = await fetchProjectsData('projects', token, { limit: 20, offset: 0, project_tab: 'active' })
      const list = res.projects || []
      setProjects(list)
      setProjectsPagination({
        limit: res.limit ?? 20,
        offset: list.length,
        total: res.total ?? 0,
        hasMore: res.has_more ?? false
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingStates(prev => ({ ...prev, projects: false }))
    }
  }, [isAuthenticated])

  // Load more projects (pagination for Projects tab)
  const loadMoreProjects = useCallback(async (limit = 20, project_tab = undefined) => {
    if (!projectsPagination.hasMore) return projects
    const token = getCookie(TOKEN)
    if (!token) return projects
    const currentOffset = projectsPagination.offset ?? projects.length
    const res = await fetchProjectsData('projects', token, { limit, offset: currentOffset, project_tab })
    const newList = res.projects || []
    setProjects(prev => [...prev, ...newList])
    setProjectsPagination(prev => ({
      limit: res.limit ?? limit,
      offset: currentOffset + newList.length,
      total: res.total ?? prev.total,
      hasMore: res.has_more ?? false
    }))
    return [...projects, ...newList]
  }, [projectsPagination.hasMore, projectsPagination.offset, projects.length])

  const getProjectsPagination = useCallback(() => projectsPagination, [projectsPagination])

  // Fetch projects with options (for tab switch in Projects tab)
  const getProjects = useCallback(async (options = {}) => {
    const token = getCookie(TOKEN)
    if (!token) return []
    const { limit = 20, offset = 0, project_tab } = options
    const res = await fetchProjectsData('projects', token, { limit, offset, project_tab })
    const list = res.projects || []
    if (offset === 0) {
      setProjects(list)
      setProjectsPagination({
        limit: res.limit ?? limit,
        offset: list.length,
        total: res.total ?? 0,
        hasMore: res.has_more ?? false
      })
    }
    return list
  }, [])

  // Handler for retry in PartialLoadingWarning - MUST be before any conditional returns (Rules of Hooks)
  const handlePartialLoadingRetry = useCallback(() => {
    setForecastError(null)
    fetchAllData()
  }, [fetchAllData])

  // Set default tab based on location state (from navigation) or permissions
  // CRITICAL: Only set the tab once to prevent multiple API calls
  useEffect(() => {
    // Don't override if currentView is already set (unless it's from location state)
    if (currentView !== null && !(location.state && location.state.activeTab)) {
      return // Tab already set, don't change it
    }
    
    // First, check if there's a specific tab requested via location state
    if (location.state && location.state.activeTab) {
      setCurrentView(location.state.activeTab)
      return
    }
    
    // Otherwise, set default tab based on permissions
    if (hasPermission) {
      if (hasPermission('view-account-dashboard')) {
        setCurrentView('customer-projects')
      } else if (hasPermission('view-project-dashboard')) {
        setCurrentView('projects')
      } else if (hasPermission('view-allocations-dashboard')) {
        setCurrentView('utilization')
      } else if (hasPermission('view-this-week-dashboard')) {
        setCurrentView('matrix')
      } else if (hasPermission('view-six-weeks-dashboard')) {
        setCurrentView('forecast')
      } else if (hasPermission('view-allocation-analysis-dashboard')) {
        setCurrentView('analytics')
      }
    }
  }, [hasPermission, location.state, currentView])

  // Memoize budget calculations to prevent unnecessary recalculations
  const budgetStats = useMemo(() => {
    const totalBudget = projects.reduce((sum, project) => {
      return sum + (project.budget || 0)
    }, 0)

    const totalSpent = projects.reduce((sum, project) => {
      // Use actual spent_budget from database, default to 0 if not set
      return sum + (project.spent_budget || 0)
    }, 0)

    return { totalBudget, totalSpent }
  }, [projects])

  // Memoize active allocations count for forecast view
  const activeAllocationsCount = useMemo(() => {
    const employeesWithAllocations = new Set()
    weeklyAllocations.forEach(allocation => {
      if (allocation.status === 'Active') {
        employeesWithAllocations.add(allocation.employee_id)
      }
    })
    return employeesWithAllocations.size
  }, [weeklyAllocations])

  // Memoize over-allocated count for matrix view - uses imported utilities
  const overAllocatedCount = useMemo(() => {
    const { start: weekStart, end: weekEnd } = getCurrentWeekRange()
    
    // Filter to current week allocations only
    const currentWeekAllocations = weeklyAllocations.filter(allocation => 
      allocation.status === 'Active' && isAllocationInCurrentWeek(allocation, weekStart, weekEnd)
    )

    // Group allocations by employee
    const employeeAllocations = {}
    currentWeekAllocations.forEach(allocation => {
      if (!employeeAllocations[allocation.employee_id]) {
        employeeAllocations[allocation.employee_id] = []
      }
      employeeAllocations[allocation.employee_id].push(allocation)
    })

    let count = 0
    employees.forEach(employee => {
      const allocations = employeeAllocations[employee.id] || []
      
      if (allocations.length > 0) {
        // Consolidate allocations by project - keep only the latest one for each project
        const consolidatedAllocations = allocations.reduce((acc, allocation) => {
          const existingAllocation = acc.find(accAlloc => accAlloc.project_id === allocation.project_id)
          
          if (!existingAllocation) {
            acc.push(allocation)
          } else {
            const existingDate = new Date(existingAllocation.start_date)
            const currentDate = new Date(allocation.start_date)
            
            if (currentDate > existingDate) {
              const index = acc.findIndex(accAlloc => accAlloc.project_id === allocation.project_id)
              acc[index] = allocation
            }
          }
          
          return acc
        }, [])
        
        // Calculate total allocation for this employee
        const totalAllocation = consolidatedAllocations.reduce((sum, alloc) => {
          return sum + (alloc.allocation_percentage || 0)
        }, 0)

        if (totalAllocation > 100) {
          count++
        }
      }
    })
    
    return count
  }, [weeklyAllocations, employees])

  // Memoize total projects count for customer-projects view
  const totalProjectsCount = useMemo(() => {
    return customers.reduce((sum, customer) => {
      return sum + (customer.project_count || 0)
    }, 0)
  }, [customers])

  // Memoize filter options to avoid recalculating on every render
  const filterOptions = useMemo(() => ({
    // Project manager options
    projectManagers: Array.from(new Set(employees
      .filter(emp => projects.some(project => project.project_manager_id === emp.id))
      .map(emp => emp.id)))
      .map(empId => {
        const emp = employees.find(e => e.id === empId)
        return emp ? { value: emp.id, label: `${emp.first_name} ${emp.last_name}` } : null
      })
      .filter(Boolean)
      .sort((a, b) => a.label.localeCompare(b.label)),
    
    // Project options
    projects: projects.map(project => ({ value: project.id, label: project.name })),
    
    // Project type options
    projectTypes: Array.from(new Set(projects.map(project => project.project_type).filter(Boolean)))
      .sort()
      .map(type => ({ value: type, label: type })),
    
    // Practice options
    practices: Array.from(new Set(projects.map(project => project.practice).filter(Boolean)))
      .sort()
      .map(practice => ({ value: practice, label: practice })),
    
    // Parent department options
    parentDepartments: Array.from(new Set(employees.map(emp => emp.parent_department).filter(Boolean)))
      .sort()
      .map(dept => ({ value: dept, label: dept })),
    
    // Location options
    locations: Array.from(new Set(employees.map(emp => emp.city || emp.work_location_state).filter(Boolean)))
      .sort()
      .map(location => ({ value: location, label: location })),
    
    // Customer options
    customers: customers.map(customer => ({ value: customer.id, label: customer.name }))
  }), [employees, projects, customers])

  // Memoize format currency function
  const formatCurrency = useCallback((amount) => {
    if (!amount) return '$0'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }, [])

  // Smooth tab switching function
  const handleTabSwitch = useCallback((newView) => {
    if (newView === currentView) return
    setCurrentView(newView)
    setShowFilters(false)
    setShowAIFilter(false)
    setAIDataFetched(false)
    setAiData([])
  }, [currentView])

  // Handler to refresh saved filters across all instances
  const handleSavedFiltersChanged = useCallback(() => {
    setSavedFiltersRefreshTrigger(prev => prev + 1)
  }, [])

  // Helper function to get default current week - uses imported utilities
  const getDefaultCurrentWeek = useCallback(() => {
    const { start: currentWeekStart, end: currentWeekEnd } = getCurrentWeekRange()
    const weekNumber = getWeekNumber(currentWeekStart)
    
    return [{
      start: new Date(currentWeekStart),
      end: new Date(currentWeekEnd),
      label: `Week ${weekNumber} (${currentWeekStart.getDate()}-${currentWeekEnd.getDate()})`
    }]
  }, [])

  // Handler for AI filter apply - memoized with useCallback
  const handleAIFilterApply = useCallback(async (aiFilters) => {
    console.log('Applying AI filters:', aiFilters)

    // If no filters, clear AI filtered results
    if (!aiFilters || aiFilters.length === 0) {
      setAiData([])
      setAIDataFetched(false)
      return
    }

    try {
      // Fetch filtered employees from backend
      const token = getCookie(TOKEN)
      if (!token) {
        console.error('No authentication token found')
        return
      }

      const response = await fetch(`${getApiBaseUrl()}/api/ai/filter-apply`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          filters: aiFilters, 
          tableName: TABLE_VIEW_MAPPING[currentView],
          additionalFields: ADDITIONAL_FIELDS_MAPPING[currentView] || []
        })
      })

      if (response.ok) {
        const data = await response.json()
        setAiData(data.data)
        console.log('Filtered data received:', data)
      } else {
        console.error('Error applying filters:', response.statusText)
        throw new Error('Failed to apply filters')
      }
    } catch (error) {
      console.error('Error fetching filtered employees:', error)
      throw error // Re-throw to let AIFilterChatbot handle the error message
    } finally {
      setAIDataFetched(true)
    }
  }, [currentView])

  // Handler for chatbot close - memoized with useCallback
  const onChatbotClose = useCallback(() => {
    setShowAIFilter(false)
    setAIDataFetched(false)
  }, [])

  const showAIData = useMemo(() => {
    return showAIFilter && isAIDataFetched
  }, [isAIDataFetched, showAIFilter])

  // Determine loading state for current tab
  const getTabLoadingState = useCallback(() => {
    // Match the same requirements as loadTabData (projects only for 'projects' tab)
    const tabDataRequirements = {
      'customer-projects': ['customers', 'employees'],
      'projects': ['projects', 'employees', 'customers'],
      'utilization': ['allocations', 'employees', 'customers'],
      'matrix': ['allocations', 'employees'],
      'forecast': ['allocations', 'employees'],
      'analytics': ['allocations', 'employees']
    }
    
    const requiredDataTypes = tabDataRequirements[currentView] || []
    return requiredDataTypes.some(dataType => loadingStates[dataType] === true)
  }, [currentView, loadingStates])

  // Memoize common props to prevent unnecessary re-renders
  const commonProps = useMemo(() => ({
    // Data (read-only for child components)
    projects: showAIData ? aiData : projects,
    employees,
    customers: showAIData ? aiData : customers,
    weeklyAllocations: showAIData ? aiData : weeklyAllocations,

    // UI State
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    expandedProjects,
    setExpandedProjects,
    showFilters,
    setShowFilters,
    filters,
    setFilters,
    showCreateModal,
    setShowCreateModal,
    editingProject,
    setEditingProject,
    selectedProject,
    setSelectedProject,
    newProject,
    setNewProject,
    projectTeamMembers,
    setProjectTeamMembers,

    // Loading states - pass tab-specific loading state
    loading: getTabLoadingState(),
    error,
    forecastLoading,
    setForecastLoading,
    forecastError,
    setForecastError,
    expandedDepartments,
    setExpandedDepartments,
    editingAllocation,
    setEditingAllocation,

    // Functions
    isAuthenticated,
    fetchProjects: fetchAllData,
    updateAllocations,
    updateProjects,
    updateCustomers,
    loadMoreProjects,
    getProjectsPagination,
    getProjects
  }), [showAIData, aiData, projects, employees, customers, weeklyAllocations, searchTerm, statusFilter, expandedProjects, showFilters, filters, showCreateModal, editingProject, selectedProject, newProject, projectTeamMembers, getTabLoadingState, error, forecastLoading, forecastError, expandedDepartments, editingAllocation, isAuthenticated, fetchAllData, updateAllocations, updateProjects, updateCustomers, loadMoreProjects, getProjectsPagination, getProjects])


  const filteredEmployees = useMemo(() => {
    if(showAIData) {
      const currentEmployeeIds = aiData.map(allocation => allocation.employee_id);
      return employees.filter(emp => currentEmployeeIds.includes(emp.id));
    }
    return employees;
  }, [employees, showAIData, aiData])


    const filteredProjects = useMemo(() => {
    if(showAIData) {
    const currentProjectIds = aiData.map(allocation => allocation.project_id);
      return projects.filter(project => currentProjectIds.includes(project.id));
    }
    return projects;
  }, [projects, showAIData, aiData])

  // Handler for retry in PartialLoadingWarning - memoized with useCallback
  // MUST be defined before any early returns to follow Rules of Hooks

  // Render all tabs but only show the active one to prevent flickering
  const renderTabContent = () => {
    return (
      <>
        {currentView === 'projects' && hasPermission('view-project-dashboard') && (
          <div>
            <ProjectsTab {...commonProps} />
          </div>
        )}
        {currentView === 'utilization' && hasPermission('view-allocations-dashboard') && (
          <div>
            <OverallUtilizationTab 
              {...commonProps}
              employees={filteredEmployees}
              projects={filteredProjects}
              onViewChange={setUtilizationViewState}
            />
          </div>
        )}
        {currentView === 'matrix' && hasPermission('view-this-week-dashboard') && (
          <div className="p-6">
            <ResourceAllocationMatrix 
              employees={employees}
              projects={projects}
              allocations={weeklyAllocations}
              searchTerm={searchTerm}
              filters={filters}
              loading={getTabLoadingState()}
            />
          </div>
        )}
        {currentView === 'forecast' && hasPermission('view-six-weeks-dashboard') && (
          <div>
            <SixWeekForecastTab {...commonProps} />
          </div>
        )}
        {currentView === 'analytics' && hasPermission('view-allocation-analysis-dashboard') && (
          <div>
            <AllocationAnalysisTab {...commonProps} />
          </div>
        )}
        {currentView === 'customer-projects' && hasPermission('view-account-dashboard') && (
          <div>
            <CustomerProjectsTab {...commonProps} filters={filters} />
          </div>
        )}
        {/* Gantt chart moved to Project Details > Timeline */}
      </>
    )
  }

  // Show loader while permissions are being fetched
  if (permissionsLoading) {
    return (
      <div>
        
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-700 mx-auto mb-4"></div>
              <p className="text-slate-600">Loading Projects...</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Check permissions - only after loading is complete
  const hasAnyPermission = hasPermission('view-account-dashboard') || 
                          hasPermission('view-project-dashboard') || 
                          hasPermission('view-allocations-dashboard') || 
                          hasPermission('view-this-week-dashboard') || 
                          hasPermission('view-six-weeks-dashboard') || 
                          hasPermission('view-allocation-analysis-dashboard')

  if (!hasAnyPermission) {
    return (
      <div>
        
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
            <div className="mx-auto w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-12 h-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
            <p className="text-slate-600">You don't have permission to view Projects & Allocations.</p>
            <p className="text-sm text-slate-400 mt-2">Please contact your administrator for access.</p>
          </div>
        </div>
      </div>
    )
  }

  // Don't block UI with full-page loader - let tabs show their own loading states

  if (error) {
    return (
      <div>
        
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="text-red-800">Error: {error}</div>
            <button 
              onClick={fetchProjects}
              className="mt-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <style>{animationStyles}</style>
      
      
      <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-4">
        {/* Partial Loading Warning */}
        <PartialLoadingWarning forecastError={forecastError} onRetry={handlePartialLoadingRetry} />
        {/* Header Section */}
        <div className="mb-4">    
          <h1 className="text-xl font-bold text-slate-900 mb-2">Projects & Allocations</h1>
          <p className="text-slate-600 text-md">Manage and track all company projects with enhanced visibility and control</p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-1 mb-2 bg-slate-100 p-1 rounded-lg">
          {/* Customer Projects Tab */}
          {hasPermission('view-account-dashboard') && (
            <button
              onClick={() => handleTabSwitch('customer-projects')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'customer-projects'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
              </svg>
              Accounts
            </button>
          )}
          {/* Projects Tab */}
          {hasPermission('view-project-dashboard') && (
            <button
              onClick={() => handleTabSwitch('projects')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'projects'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/>
              </svg>
              Projects
            </button>
          )}

          {/* Utilization Forecast Tab */}
          {hasPermission('view-allocations-dashboard') && (
            <button
              onClick={() => handleTabSwitch('utilization')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'utilization'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
              Allocations
            </button>
          )}

          {/* Current Allocations Tab */}
          {hasPermission('view-this-week-dashboard') && (
            <button
              onClick={() => handleTabSwitch('matrix')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'matrix'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>
              </svg>
              This Week
            </button>
          )}

          {/* 6-week View Tab */}
          {hasPermission('view-six-weeks-dashboard') && (
            <button
              onClick={() => handleTabSwitch('forecast')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'forecast'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
              6-weeks
            </button>
          )}

          {/* Allocation Analysis(TBD) Tab */}
          {hasPermission('view-allocation-analysis-dashboard') && (
            <button
              onClick={() => handleTabSwitch('analytics')}
              className={`flex items-center gap-2 px-4 text-sm font-medium transition-all duration-200 ${
                currentView === 'analytics'
                  ? 'border-b-2 border-green-700 text-green-700'
                  : 'text-slate-600 hover:text-slate-900 hover:border-b-2 hover:border-slate-300'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
              </svg>
              Allocation Analysis(TBD)
            </button>
          )}
        </div>


        {/* Dynamic Content Section */}
        {hasPermission('view-filter-container') && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Dynamic Header Panel */}
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
              {/* Search Bar and Filter - Flex Start */}
              <div className="flex items-center gap-3">
                <div className="relative flex items-center bg-white border border-slate-300 rounded-lg px-3 py-2 min-w-[300px]">
                  <svg className="w-4 h-4 text-slate-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                  <input
                    type="text"
                    placeholder={
                      currentView === 'projects' ? "Search projects..." :
                      currentView === 'forecast' ? "Search employees..." :
                      currentView === 'matrix' ? "Search resources..." :
                      currentView === 'utilization' ? "Search employees..." :
                      currentView === 'customer-projects' ? "Search customers..." :
                      "Search allocations..."
                    }
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 outline-none text-sm pr-6"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 transition-colors"
                      title="Clear search"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  )}
                </div>
                                  {
                  (AI_FILER_ENABLED_VIEW.includes(currentView) && !showFilters) ? <button
                      onClick={() => {
                        setShowAIFilter(!showAIFilter)
                        if (showAIFilter) {
                          setShowFilters(false) // Hide regular filters when AI filter is shown
                        }
                      }}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${showAIFilter
                        ? 'bg-green-700 text-white border-green-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                      AI Filter
                    </button> : null
                  }
                
                {/* Filter Button */}
                {
                  !showAIFilter &&
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                      showFilters || Object.values(filters).some(filter => 
                        Array.isArray(filter) ? filter.length > 0 : filter !== ''
                      )
                            ? 'bg-green-700 text-white border-green-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
                    </svg>
                    Filters
                    {/* {Object.values(filters).filter(filter => 
                      Array.isArray(filter) ? filter.length > 0 : filter !== ''
                    ).length > 0 && (
                      <span className="bg-white text-green-700 px-2 py-0.5 rounded-full text-xs font-bold">
                        {Object.values(filters).filter(filter => 
                          Array.isArray(filter) ? filter.length > 0 : filter !== ''
                        ).length}
                      </span>
                    )} */}
                    <svg className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </button>
                }

                {/* Custom Filters Pills - Only show for utilization view */}
                {currentView === 'utilization' && (
                  <SavedFiltersManager
                    currentFilters={{
                      selected_parent_departments: filters.selected_parent_departments,
                      selected_departments: filters.selected_departments,
                      selected_roles: filters.selected_roles,
                      allocation_status: filters.allocation_status,
                      selected_projects: filters.selected_projects,
                      utilization_percentage: filters.utilization_percentage,
                      selected_utilization_ranges: filters.selected_utilization_ranges,
                      custom_utilization_range: filters.custom_utilization_range,
                      selected_project_types: filters.selected_project_types,
                      selected_practices_utilization: filters.selected_practices_utilization,
                      selected_locations: filters.selected_locations,
                      selected_weeks: filters.selected_weeks
                    }}
                    onApplyFilter={(savedFilters) => {
                      // Create a new filters object that replaces the saved filter keys
                      const newFilters = { ...filters }
                      
                      // Apply each saved filter key-value pair
                      Object.keys(savedFilters).forEach(key => {
                        newFilters[key] = savedFilters[key]
                      })
                      
                      setFilters(newFilters)
                    }}
                    pageContext="overall_utilization"
                    mode="apply"
                    onFiltersChanged={handleSavedFiltersChanged}
                    refreshTrigger={savedFiltersRefreshTrigger}
                  />
                )}
              </div>
              
              {/* Section Summary Cards - Flex End */}
              <div className="flex gap-4">
                {currentView === 'projects' && (
                  <>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Total Budget</div>
                      <div className="text-lg font-bold text-green-900">{formatCurrency(budgetStats.totalBudget)}</div>
                    </div>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Total Spent</div>
                      <div className="text-lg font-bold text-green-900">{formatCurrency(budgetStats.totalSpent)}</div>
                    </div>
                  </>
                )}
                {currentView === 'forecast' && (
                  <>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Total Employees</div>
                      <div className="text-lg font-bold text-green-900">{employees.length}</div>
                    </div>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Active Allocations</div>
                      <div className="text-lg font-bold text-green-900">{activeAllocationsCount}</div>
                    </div>
                  </>
                )}
                {currentView === 'matrix' && (
                  <>
                    <div className="bg-red-50 rounded-lg px-4 py-2 border border-red-200">
                      <div className="text-sm font-medium text-red-600">Over Allocated Count</div>
                      <div className="text-lg font-bold text-red-900">{overAllocatedCount}</div>
                    </div>
                  </>
                )}
                {currentView === 'analytics' && (
                  <>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Allocation Efficiency</div>
                      <div className="text-lg font-bold text-green-900">92%</div>
                    </div>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-indigo-600">Over-allocated</div>
                      <div className="text-lg font-bold text-indigo-900">3</div>
                    </div>
                  </>
                )}
                {currentView === 'customer-projects' && (
                  <>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Total Customers</div>
                      <div className="text-lg font-bold text-green-900">{customers.length}</div>
                    </div>
                    <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                      <div className="text-sm font-medium text-green-700">Total Projects</div>
                      <div className="text-lg font-bold text-green-900">{totalProjectsCount}</div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Expandable Filters Panel */}
          {showFilters && hasPermission('view-filter-container') && (
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 animate-fade-in">
              <div className="flex items-center justify-between mb-4">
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
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Dynamic Filters Based on Current View */}
                {currentView === 'projects' && (
                  <>
                    {/* Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Status</label>
                      <select 
                        value={filters.status}
                        onChange={(e) => setFilters({...filters, status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Status</option>
                        <option value="Planning">Planning</option>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                        <option value="On Hold">On Hold</option>
                      </select>
                    </div>


                    {/* Project Manager Multi-Select Filter */}
                    <MultiSelect
                      label="Project Manager"
                      options={filterOptions.projectManagers}
                      selectedValues={filters.selected_project_managers_projects || []}
                      onSelectionChange={(values) => setFilters({...filters, selected_project_managers_projects: values})}
                      placeholder="All Managers"
                      searchPlaceholder="Filter project managers..."
                    />

                    {/* Project Multi-Select Filter */}
                    <MultiSelect
                      label="Project"
                      options={filterOptions.projects}
                      selectedValues={filters.selected_projects_projects || []}
                      onSelectionChange={(values) => setFilters({...filters, selected_projects_projects: values})}
                      placeholder="All Projects"
                      searchPlaceholder="Filter projects..."
                    />

                    {/* Project Type Multi-Select Filter */}
                    <MultiSelect
                      label="Project Type"
                      options={filterOptions.projectTypes}
                      selectedValues={filters.selected_project_types_projects}
                      onSelectionChange={(values) => setFilters({...filters, selected_project_types_projects: values})}
                      placeholder="All Types"
                      searchPlaceholder="Filter project types..."
                    />

                    {/* Practice Multi-Select Filter */}
                    <MultiSelect
                      label="Practice"
                      options={filterOptions.practices}
                      selectedValues={filters.selected_practices_projects}
                      onSelectionChange={(values) => setFilters({...filters, selected_practices_projects: values})}
                      placeholder="All Practices"
                      searchPlaceholder="Filter practices..."
                    />

                    {/* Priority Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Priority</label>
                      <select 
                        value={filters.priority}
                        onChange={(e) => setFilters({...filters, priority: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Priorities</option>
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                    </div>
                  </>
                )}

                {currentView === 'forecast' && (
                  <>
                    {/* Parent Department Multi-Select Filter */}
                    <MultiSelect
                      label="Parent Department"
                      options={filterOptions.parentDepartments}
                      selectedValues={filters.selected_parent_departments_forecast}
                      onSelectionChange={(values) => {
                        // When parent department changes, filter departments and clear invalid selections
                        const newFilters = { ...filters, selected_parent_departments_forecast: values }
                        
                        // If parent department is cleared, keep all departments but remove invalid selections
                        if (values.length === 0) {
                          // No parent department selected, allow all departments
                          setFilters(newFilters)
                        } else {
                          // Parent department selected, filter departments
                          // Remove department selections that don't belong to selected parent departments
                          const validDepartments = filters.selected_departments_forecast.filter(dept => {
                            return employees.some(emp => 
                              emp.department === dept &&
                              emp.parent_department &&
                              values.includes(emp.parent_department)
                            )
                          })
                          newFilters.selected_departments_forecast = validDepartments
                          
                          // Also update role filter based on new parent department and department filter
                          // Filter roles to only show those from departments within selected parent departments
                          const validRoles = filters.selected_roles_forecast.filter(role => {
                            return employees.some(emp => {
                              const roleMatches = (emp.designation === role || emp.title === role)
                              const parentDeptMatches = emp.parent_department && 
                                values.includes(emp.parent_department)
                              
                              // If department is also selected, further filter by department
                              if (validDepartments.length > 0) {
                                return roleMatches && 
                                       parentDeptMatches && 
                                       emp.department && 
                                       validDepartments.includes(emp.department)
                              } else {
                                // Only parent department selected, show roles from any department within parent
                                return roleMatches && parentDeptMatches
                              }
                            })
                          })
                          newFilters.selected_roles_forecast = validRoles
                        }
                        setFilters(newFilters)
                      }}
                      placeholder="All Parent Departments"
                      searchPlaceholder="Filter parent departments..."
                    />

                    {/* Department Multi-Select Filter */}
                    <MultiSelect
                      label="Department"
                      options={Array.from(new Set(employees
                        .filter(emp => {
                          // If parent departments are selected, only include departments from those parent departments
                          if (filters.selected_parent_departments_forecast && filters.selected_parent_departments_forecast.length > 0) {
                            return emp.parent_department && 
                                   filters.selected_parent_departments_forecast.includes(emp.parent_department)
                          }
                          return true
                        })
                        .map(emp => emp.department)
                        .filter(Boolean)))
                        .sort()
                        .map(dept => ({ value: dept, label: dept }))}
                      selectedValues={filters.selected_departments_forecast}
                      onSelectionChange={(values) => {
                        // When department changes, clear role filter if selected roles are no longer valid
                        const newFilters = { ...filters, selected_departments_forecast: values }
                        if (values.length === 0 || 
                            filters.selected_roles_forecast.length === 0 || 
                            filters.selected_roles_forecast.some(role => {
                              // Check if this role still exists in the new department filter
                              const roleExists = employees.some(emp => 
                                emp.designation === role &&
                                (values.length === 0 || values.includes(emp.department))
                              )
                              return !roleExists
                            })) {
                          // Keep valid roles, remove invalid ones
                          // Consider both parent department and department filters
                          if (values.length > 0 || filters.selected_parent_departments_forecast.length > 0) {
                            const validRoles = filters.selected_roles_forecast.filter(role => {
                              return employees.some(emp => {
                                const roleMatches = (emp.designation === role || emp.title === role)
                                
                                // If parent department is selected, check parent department match
                                if (filters.selected_parent_departments_forecast.length > 0) {
                                  const parentDeptMatches = emp.parent_department && 
                                    filters.selected_parent_departments_forecast.includes(emp.parent_department)
                                  
                                  // If department is also selected, check both
                                  if (values.length > 0) {
                                    return roleMatches && 
                                           parentDeptMatches && 
                                           emp.department && 
                                           values.includes(emp.department)
                                  } else {
                                    // Only parent department selected
                                    return roleMatches && parentDeptMatches
                                  }
                                } else {
                                  // No parent department, just check department
                                  return roleMatches && 
                                         emp.department && 
                                         values.includes(emp.department)
                                }
                              })
                            })
                            newFilters.selected_roles_forecast = validRoles
                          } else {
                            // If no departments or parent departments selected, keep all roles
                          }
                        }
                        setFilters(newFilters)
                      }}
                      placeholder={filters.selected_parent_departments_forecast.length > 0 ? "All Departments" : "All Departments"}
                      searchPlaceholder="Filter departments..."
                    />

                    {/* Role Multi-Select Filter */}
                    <MultiSelect
                      label="Role"
                      options={Array.from(new Set(employees
                        .filter(emp => {
                          // Only active employees
                          const isActive = (emp.employee_status || 'Active') === 'Active'
                          if (!isActive) return false
                          
                          // If parent department is selected, filter by parent department first
                          if (filters.selected_parent_departments_forecast && filters.selected_parent_departments_forecast.length > 0) {
                            const matchesParentDept = emp.parent_department && 
                              filters.selected_parent_departments_forecast.includes(emp.parent_department)
                            
                            // If department is also selected, further filter by department
                            if (filters.selected_departments_forecast && filters.selected_departments_forecast.length > 0) {
                              return matchesParentDept && 
                                     emp.department && 
                                     filters.selected_departments_forecast.includes(emp.department) &&
                                     (emp.designation || emp.title)
                            } else {
                              // Only parent department selected, show roles from departments within parent department
                              return matchesParentDept && (emp.designation || emp.title)
                            }
                          } else {
                            // No parent department selected
                            // If department is selected, filter by department
                            if (filters.selected_departments_forecast && filters.selected_departments_forecast.length > 0) {
                              return emp.department && 
                                     filters.selected_departments_forecast.includes(emp.department) &&
                                     (emp.designation || emp.title)
                            } else {
                              // No filters, show all roles
                              return emp.designation || emp.title
                            }
                          }
                        })
                        .map(emp => emp.designation || emp.title)
                        .filter(Boolean)))
                        .sort()
                        .map(role => ({ value: role, label: role }))}
                      selectedValues={filters.selected_roles_forecast}
                      onSelectionChange={(values) => setFilters({...filters, selected_roles_forecast: values})}
                      placeholder={filters.selected_parent_departments_forecast.length > 0 || filters.selected_departments_forecast.length > 0 ? "All Roles" : "All Roles"}
                      searchPlaceholder="Filter roles..."
                    />

                    {/* Allocation Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Allocation Status</label>
                      <select 
                        value={filters.allocation_status}
                        onChange={(e) => setFilters({...filters, allocation_status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Status</option>
                        <option value="Available">Available</option>
                        <option value="Allocated">Allocated</option>
                      </select>
                    </div>

                    {/* Project Type Multi-Select Filter */}
                    <MultiSelect
                      label="Project Type"
                      options={filterOptions.projectTypes}
                      selectedValues={filters.selected_project_types_forecast}
                      onSelectionChange={(values) => setFilters({...filters, selected_project_types_forecast: values})}
                      placeholder="All Types"
                      searchPlaceholder="Filter project types..."
                    />

                    {/* Practice Multi-Select Filter */}
                    <MultiSelect
                      label="Practice"
                      options={filterOptions.practices}
                      selectedValues={filters.selected_practices_forecast}
                      onSelectionChange={(values) => setFilters({...filters, selected_practices_forecast: values})}
                      placeholder="All Practices"
                      searchPlaceholder="Filter practices..."
                    />
                  </>
                )}

                {currentView === 'matrix' && (
                  <>
                    {/* Utilization Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Utilization</label>
                      <select 
                        value={filters.utilization}
                        onChange={(e) => setFilters({...filters, utilization: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Levels</option>
                        <option value="available">Available (0%)</option>
                        <option value="low">Low (1-50%)</option>
                        <option value="medium">Medium (51-100%)</option>
                        <option value="high">High (100%+)</option>
                      </select>
                    </div>
                    
                    {/* Allocation Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Allocation Status</label>
                      <select 
                        value={filters.allocation_status}
                        onChange={(e) => setFilters({...filters, allocation_status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Status</option>
                        <option value="available">Available</option>
                        <option value="allocated">Allocated</option>
                      </select>
                    </div>

                    {/* Project Multi-Select Filter */}
                    <MultiSelect
                      label="Project"
                      options={filterOptions.projects}
                      selectedValues={filters.selected_projects_matrix}
                      onSelectionChange={(values) => setFilters({...filters, selected_projects_matrix: values})}
                      placeholder="All Projects"
                      searchPlaceholder="Filter projects..."
                    />

                    {/* Project Type Multi-Select Filter */}
                    <MultiSelect
                      label="Project Type"
                      options={filterOptions.projectTypes}
                      selectedValues={filters.selected_project_types_matrix}
                      onSelectionChange={(values) => setFilters({...filters, selected_project_types_matrix: values})}
                      placeholder="All Types"
                      searchPlaceholder="Filter project types..."
                    />

                    {/* Practice Multi-Select Filter */}
                    <MultiSelect
                      label="Practice"
                      options={filterOptions.practices}
                      selectedValues={filters.selected_practices_matrix}
                      onSelectionChange={(values) => setFilters({...filters, selected_practices_matrix: values})}
                      placeholder="All Practices"
                      searchPlaceholder="Filter practices..."
                    />
                  </>
                )}

                {currentView === 'utilization' && (
                  <>
                    {/* Week Filter */}
                    <WeekFilter
                      selectedWeeks={filters.selected_weeks}
                      onWeekChange={(weeks) => setFilters({...filters, selected_weeks: weeks})}
                      currentDate={utilizationViewState.currentDate}
                      viewType={utilizationViewState.viewType}
                    />

                    {/* Parent Department Multi-Select Filter */}
                    <MultiSelect
                      label="Parent Department"
                      options={filterOptions.parentDepartments}
                      selectedValues={filters.selected_parent_departments}
                      onSelectionChange={(values) => {
                        // When parent department changes, filter departments and clear invalid selections
                        const newFilters = { ...filters, selected_parent_departments: values }
                        
                        // If parent department is cleared, keep all departments but remove invalid selections
                        if (values.length === 0) {
                          // No parent department selected, allow all departments
                          setFilters(newFilters)
                        } else {
                          // Parent department selected, filter departments
                          // Remove department selections that don't belong to selected parent departments
                          const validDepartments = filters.selected_departments.filter(dept => {
                            return employees.some(emp => 
                              emp.department === dept &&
                              emp.parent_department &&
                              values.includes(emp.parent_department)
                            )
                          })
                          newFilters.selected_departments = validDepartments
                          
                          // Also update role filter based on new parent department and department filter
                          // Filter roles to only show those from departments within selected parent departments
                          const validRoles = filters.selected_roles.filter(role => {
                            return employees.some(emp => {
                              const roleMatches = (emp.designation === role || emp.title === role)
                              const parentDeptMatches = emp.parent_department && 
                                values.includes(emp.parent_department)
                              
                              // If department is also selected, further filter by department
                              if (validDepartments.length > 0) {
                                return roleMatches && 
                                       parentDeptMatches && 
                                       emp.department && 
                                       validDepartments.includes(emp.department)
                              } else {
                                // Only parent department selected, show roles from any department within parent
                                return roleMatches && parentDeptMatches
                              }
                            })
                          })
                          newFilters.selected_roles = validRoles
                        }
                        setFilters(newFilters)
                      }}
                      placeholder="All Parent Departments"
                      searchPlaceholder="Filter parent departments..."
                    />

                    {/* Department Multi-Select Filter */}
                    <MultiSelect
                      label="Department"
                      options={Array.from(new Set(employees
                        .filter(emp => {
                          // If parent departments are selected, only include departments from those parent departments
                          if (filters.selected_parent_departments && filters.selected_parent_departments.length > 0) {
                            return emp.parent_department && 
                                   filters.selected_parent_departments.includes(emp.parent_department)
                          }
                          return true
                        })
                        .map(emp => emp.department)
                        .filter(Boolean)))
                        .sort()
                        .map(dept => ({ value: dept, label: dept }))}
                      selectedValues={filters.selected_departments}
                      onSelectionChange={(values) => {
                        // When department changes, clear role filter if selected roles are no longer valid
                        const newFilters = { ...filters, selected_departments: values }
                        if (values.length === 0 || 
                            filters.selected_roles.length === 0 || 
                            filters.selected_roles.some(role => {
                              // Check if this role still exists in the new department filter
                              const roleExists = employees.some(emp => 
                                emp.designation === role &&
                                (values.length === 0 || values.includes(emp.department))
                              )
                              return !roleExists
                            })) {
                          // Keep valid roles, remove invalid ones
                          // Consider both parent department and department filters
                          if (values.length > 0 || filters.selected_parent_departments.length > 0) {
                            const validRoles = filters.selected_roles.filter(role => {
                              return employees.some(emp => {
                                const roleMatches = (emp.designation === role || emp.title === role)
                                
                                // If parent department is selected, check parent department match
                                if (filters.selected_parent_departments.length > 0) {
                                  const parentDeptMatches = emp.parent_department && 
                                    filters.selected_parent_departments.includes(emp.parent_department)
                                  
                                  // If department is also selected, check both
                                  if (values.length > 0) {
                                    return roleMatches && 
                                           parentDeptMatches && 
                                           emp.department && 
                                           values.includes(emp.department)
                                  } else {
                                    // Only parent department selected
                                    return roleMatches && parentDeptMatches
                                  }
                                } else {
                                  // No parent department, just check department
                                  return roleMatches && 
                                         emp.department && 
                                         values.includes(emp.department)
                                }
                              })
                            })
                            newFilters.selected_roles = validRoles
                          } else {
                            // If no departments or parent departments selected, keep all roles
                          }
                        }
                        setFilters(newFilters)
                      }}
                      placeholder={filters.selected_parent_departments.length > 0 ? "All Departments" : "All Departments"}
                      searchPlaceholder="Filter departments..."
                    />

                    {/* Role Multi-Select Filter */}
                    <MultiSelect
                      label="Role"
                      options={Array.from(new Set(employees
                        .filter(emp => {
                          // Only active employees
                          const isActive = (emp.employee_status || 'Active') === 'Active'
                          if (!isActive) return false
                          
                          // If parent department is selected, filter by parent department first
                          if (filters.selected_parent_departments && filters.selected_parent_departments.length > 0) {
                            const matchesParentDept = emp.parent_department && 
                              filters.selected_parent_departments.includes(emp.parent_department)
                            
                            // If department is also selected, further filter by department
                            if (filters.selected_departments && filters.selected_departments.length > 0) {
                              return matchesParentDept && 
                                     emp.department && 
                                     filters.selected_departments.includes(emp.department) &&
                                     (emp.designation || emp.title)
                            } else {
                              // Only parent department selected, show roles from departments within parent department
                              return matchesParentDept && (emp.designation || emp.title)
                            }
                          } else {
                            // No parent department selected
                            // If department is selected, filter by department
                            if (filters.selected_departments && filters.selected_departments.length > 0) {
                              return emp.department && 
                                     filters.selected_departments.includes(emp.department) &&
                                     (emp.designation || emp.title)
                            } else {
                              // No filters, show all roles
                              return emp.designation || emp.title
                            }
                          }
                        })
                        .map(emp => emp.designation || emp.title)
                        .filter(Boolean)))
                        .sort()
                        .map(role => ({ value: role, label: role }))}
                      selectedValues={filters.selected_roles}
                      onSelectionChange={(values) => setFilters({...filters, selected_roles: values})}
                      placeholder={filters.selected_parent_departments.length > 0 || filters.selected_departments.length > 0 ? "All Roles" : "All Roles"}
                      searchPlaceholder="Filter roles..."
                    />

                    {/* Allocation Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Allocation Status</label>
                      <select 
                        value={filters.allocation_status}
                        onChange={(e) => setFilters({...filters, allocation_status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Status</option>
                        <option value="Available">Available</option>
                        <option value="Allocated">Allocated</option>
                      </select>
                    </div>


                    {/* Utilization Percentage Filter - Multi-select with Custom Range */}
                    <UtilizationPercentageFilter
                      selectedRanges={filters.selected_utilization_ranges}
                      customRange={filters.custom_utilization_range}
                      onRangesChange={(ranges) => setFilters({...filters, selected_utilization_ranges: ranges})}
                      onCustomRangeChange={(customRange) => setFilters({...filters, custom_utilization_range: customRange})}
                    />

                    {/* Project Type Multi-Select Filter */}
                    <MultiSelect
                      label="Project Type"
                      options={filterOptions.projectTypes}
                      selectedValues={filters.selected_project_types}
                      onSelectionChange={(values) => setFilters({...filters, selected_project_types: values})}
                      placeholder="All Types"
                      searchPlaceholder="Filter project types..."
                    />

                    {/* Practice Multi-Select Filter */}
                    <MultiSelect
                      label="Practice"
                      options={filterOptions.practices}
                      selectedValues={filters.selected_practices_utilization}
                      onSelectionChange={(values) => setFilters({...filters, selected_practices_utilization: values})}
                      placeholder="All Practices"
                      searchPlaceholder="Filter practices..."
                    />

                    {/* Location Multi-Select Filter */}
                    <MultiSelect
                      label="Location"
                      options={filterOptions.locations}
                      selectedValues={filters.selected_locations}
                      onSelectionChange={(values) => setFilters({...filters, selected_locations: values})}
                      placeholder="All Locations"
                      searchPlaceholder="Filter locations..."
                    />

                    {/* Customer Multi-Select Filter */}
                    <MultiSelect
                      label="Customer"
                      options={filterOptions.customers}
                      selectedValues={filters.selected_customers}
                      onSelectionChange={(values) => {
                        // Clear project selections when customer selection changes
                        setFilters({
                          ...filters, 
                          selected_customers: values,
                          selected_projects: [] // Clear project selections
                        })
                      }}
                      placeholder="All Customers"
                      searchPlaceholder="Filter customers..."
                    />
                    {/* Project Multi-Select Filter */}
                    <MultiSelect
                        label="Project"
                        options={getFilteredProjectsByCustomer.map(project => ({ value: project.id, label: project.name }))}
                        selectedValues={filters.selected_projects}
                        onSelectionChange={(values) => setFilters({...filters, selected_projects: values})}
                        placeholder="All Projects"
                        searchPlaceholder="Filter projects..."
                        getEmployeeCount={getProjectEmployeeCount}
                        getUtilizationCount={getProjectUtilizationCount}
                      />
                  </>
                )}

                {/* Analytics and forecast filters still go here... */}

                {currentView === 'analytics' && (
                  <>
                    {/* Time Period Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Time Period</label>
                      <select 
                        value={filters.time_period}
                        onChange={(e) => setFilters({...filters, time_period: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Periods</option>
                        <option value="week">This Week</option>
                        <option value="month">This Month</option>
                        <option value="quarter">This Quarter</option>
                        <option value="year">This Year</option>
                      </select>
                    </div>

                    {/* Efficiency Range Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Efficiency Range</label>
                      <select 
                        value={filters.efficiency}
                        onChange={(e) => setFilters({...filters, efficiency: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Ranges</option>
                        <option value="low">Low (0-50%)</option>
                        <option value="medium">Medium (51-80%)</option>
                        <option value="high">High (81-100%)</option>
                      </select>
                    </div>

                    {/* Analysis Type Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Analysis Type</label>
                      <select 
                        value={filters.analysis_type}
                        onChange={(e) => setFilters({...filters, analysis_type: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Types</option>
                        <option value="utilization">Utilization</option>
                        <option value="efficiency">Efficiency</option>
                        <option value="capacity">Capacity</option>
                        <option value="bottlenecks">Bottlenecks</option>
                      </select>
                    </div>

                    {/* Metric Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Metric</label>
                      <select 
                        value={filters.metric}
                        onChange={(e) => setFilters({...filters, metric: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Metrics</option>
                        <option value="allocation">Allocation %</option>
                        <option value="productivity">Productivity</option>
                        <option value="cost">Cost</option>
                        <option value="quality">Quality</option>
                      </select>
                    </div>

                    {/* Project Type Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Project Type</label>
                      <select 
                        value={filters.project_type}
                        onChange={(e) => setFilters({...filters, project_type: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Types</option>
                        {Array.from(new Set(projects.map(project => project.project_type).filter(Boolean)))
                          .sort()
                          .map(type => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                      </select>
                    </div>
                  </>
                )}

                {currentView === 'customer-projects' && (
                  <>
                    {/* Customer Name Multi-Select Filter */}
                    <MultiSelect
                      label="Customer Name"
                      options={filterOptions.customers}
                      selectedValues={filters.selected_customers}
                      onSelectionChange={(values) => setFilters({...filters, selected_customers: values})}
                      placeholder="All Customers"
                      searchPlaceholder="Filter customers..."
                    />

                    {/* Account Status Filter */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Status</label>
                      <select 
                        value={filters.account_status}
                        onChange={(e) => setFilters({...filters, account_status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                      >
                        <option value="">All Status</option>
                        <option value="Planning">Planning</option>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                        <option value="Onhold">Onhold</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {/* Create Filter Button - Only show for utilization view */}
              {currentView === 'utilization' && (
                <div className="mt-6 pt-4 border-t border-slate-300">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-900">Save Current Filter Configuration</h3>
                  </div>
                  <SavedFiltersManager
                    currentFilters={{
                      selected_departments: filters.selected_departments,
                      selected_roles: filters.selected_roles,
                      allocation_status: filters.allocation_status,
                      selected_projects: filters.selected_projects,
                      utilization_percentage: filters.utilization_percentage,
                      selected_utilization_ranges: filters.selected_utilization_ranges,
                      custom_utilization_range: filters.custom_utilization_range,
                      selected_project_types: filters.selected_project_types,
                      selected_practices_utilization: filters.selected_practices_utilization,
                      selected_locations: filters.selected_locations,
                      selected_weeks: filters.selected_weeks
                    }}
                    onApplyFilter={(savedFilters) => {
                      // Create a new filters object that replaces the saved filter keys
                      const newFilters = { ...filters }
                      
                      // Apply each saved filter key-value pair
                      Object.keys(savedFilters).forEach(key => {
                        newFilters[key] = savedFilters[key]
                      })
                      
                      setFilters(newFilters)
                    }}
                    pageContext="overall_utilization"
                    mode="create"
                    onFiltersChanged={handleSavedFiltersChanged}
                    refreshTrigger={savedFiltersRefreshTrigger}
                  />
                </div>
              )}

              {/* Clear Filters Button */}
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => setFilters({
                    status: '', department: '', project_manager: '', project_type: '', priority: '',
                    role: '', allocation_status: '', project: '',
                    resource_type: '', utilization: '', availability: '', skill_level: '',
                    time_period: '', efficiency: '', analysis_type: '', metric: '',
                    utilization_percentage: '', city: '',
                    selected_departments: [], selected_projects: [],
                    selected_roles: [], selected_project_types: [], selected_locations: [],
                    selected_parent_departments: [],
                    selected_utilization_ranges: [], custom_utilization_range: null,
                    selected_project_types_projects: [], selected_practices_projects: [],
                    selected_projects_projects: [], selected_project_managers_projects: [],
                    selected_projects_matrix: [], selected_project_types_matrix: [], selected_practices_matrix: [],
                    selected_parent_departments_forecast: [],
                    selected_departments_forecast: [], selected_roles_forecast: [],
                    selected_projects_forecast: [], selected_project_types_forecast: [], selected_practices_forecast: [],
                    selected_practices_utilization: [], selected_weeks: getDefaultCurrentWeek()
                  })}
                  className="text-sm text-slate-600 hover:text-slate-800 transition-colors"
                >
                  Clear all filters
                </button>
              </div>
            </div>
          )}

          {/* Tab Content */}
          <div className="tab-content">
            {renderTabContent()}
            {showAIFilter ? (
        <AIFilterChatbot
          onClose={onChatbotClose}
          onApplyFilters={handleAIFilterApply}
          tableName={TABLE_VIEW_MAPPING[currentView]}
          defaultMessage={`Hello! How can I help you filter the data today?`}
        />
      ) : null}
          </div>
                </div>
                )}
                {/* permission denied message */}
            </div>
    </div>
  )
}

export default Projects