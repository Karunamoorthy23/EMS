import { useState, useEffect } from 'react'
import Header from '../components/Header.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

// Custom styles for dropdown options with rounded corners and hover effects
const dropdownStyles = `
  /* Enhanced select field styling */
  .ProjectAllocations .enhanced-select {
    appearance: none !important;
    background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e") !important;
    background-position: right 12px center !important;
    background-repeat: no-repeat !important;
    background-size: 16px !important;
    padding-right: 40px !important;
    border-radius: 12px !important;
    transition: all 0.2s ease-in-out !important;
    border: 2px solid #e2e8f0 !important;
    padding: 12px 16px !important;
    font-size: 14px !important;
    font-weight: 500 !important;
    color: #334155 !important;
    background-color: white !important;
    width: 100% !important;
  }
  
  .ProjectAllocations .enhanced-select:hover {
    border-color: #3b82f6 !important;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
  }
  
  .ProjectAllocations .enhanced-select:focus {
    border-color: #3b82f6 !important;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
    outline: none !important;
  }
  
  .ProjectAllocations .enhanced-select option {
    padding: 12px 16px !important;
    font-size: 14px !important;
    font-weight: 500 !important;
    color: #334155 !important;
    background-color: white !important;
    border: none !important;
    line-height: 1.5 !important;
    border-radius: 8px !important;
    margin: 2px 4px !important;
    transition: all 0.15s ease-in-out !important;
  }
  
  .ProjectAllocations .enhanced-select option:hover {
    background-color: #e0f2fe !important;
    color: #0369a1 !important;
  }
  
  .ProjectAllocations .enhanced-select option:checked {
    background-color: #3b82f6 !important;
    color: white !important;
    font-weight: 600 !important;
  }
  
  .ProjectAllocations .enhanced-select:disabled {
    background-color: #f8fafc !important;
    color: #94a3b8 !important;
    cursor: not-allowed !important;
    border-color: #e2e8f0 !important;
  }
  
  .ProjectAllocations .enhanced-select:disabled option {
    background-color: #f8fafc !important;
    color: #94a3b8 !important;
  }
  
  /* Custom dropdown container styling */
  .ProjectAllocations .custom-dropdown {
    position: relative;
  }
  
  .ProjectAllocations .custom-dropdown-options {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    background: white;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
    z-index: 50;
    max-height: 200px;
    overflow-y: auto;
    margin-top: 4px;
  }
  
  .ProjectAllocations .custom-dropdown-option {
    padding: 12px 16px;
    cursor: pointer;
    transition: all 0.15s ease-in-out;
    border-radius: 8px;
    margin: 2px 8px;
    font-size: 14px;
    font-weight: 500;
    color: #334155;
  }
  
  .ProjectAllocations .custom-dropdown-option:hover {
    background-color: #e0f2fe;
    color: #0369a1;
    transform: translateX(4px);
  }
  
  .ProjectAllocations .custom-dropdown-option.selected {
    background-color: #3b82f6;
    color: white;
    font-weight: 600;
  }
`

const ProjectAllocations = () => {
  const { isAuthenticated } = useAuth()
  const [allocations, setAllocations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [editingAllocation, setEditingAllocation] = useState(null)
  const [selectedProject, setSelectedProject] = useState(null)
  const [newAllocation, setNewAllocation] = useState({
    employee_id: '',
    project_id: '',
    role: '',
    allocation_percentage: 100,
    start_date: '',
    end_date: '',
    status: 'Active'
  })

  // State for projects and employees
  const [projects, setProjects] = useState([])
  const [availableEmployees, setAvailableEmployees] = useState([])
  const [allEmployees, setAllEmployees] = useState([])
  const [employeeRoles, setEmployeeRoles] = useState([])
  const [selectedRole, setSelectedRole] = useState('')
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [filteredEmployees, setFilteredEmployees] = useState([])
  const [selectionMode, setSelectionMode] = useState('role') // 'role' or 'name'
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedProjectForDates, setSelectedProjectForDates] = useState(null)

  // Fetch allocations from API
  const fetchAllocations = async () => {
    if (!isAuthenticated()) {
      setError('Please log in to view allocations')
      setLoading(false)
      return
    }

    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication token not found')
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      const response = await fetch(`${getApiBaseUrl()}/api/allocations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch allocations')
      }
      
      const data = await response.json()
      setAllocations(data.allocations || [])
    } catch (err) {
      setError(err.message)
      console.error('Error fetching allocations:', err)
    } finally {
      setLoading(false)
    }
  }

  // Fetch projects from API
  const fetchProjects = async () => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/projects`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch projects')
      }
      
      const data = await response.json()
      setProjects(data.projects || [])
    } catch (err) {
      console.error('Error fetching projects:', err)
    }
  }

  // Fetch available employees from API
  const fetchAvailableEmployees = async (roleFilter = '') => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const url = roleFilter 
        ? `${getApiBaseUrl()}/api/allocations/available-employees?role=${encodeURIComponent(roleFilter)}`
        : `${getApiBaseUrl()}/api/allocations/available-employees`
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch available employees')
      }
      
      const data = await response.json()
      setAvailableEmployees(data.employees || [])
    } catch (err) {
      console.error('Error fetching available employees:', err)
    }
  }

  // Fetch all employees for name-based search
  const fetchAllEmployees = async () => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/allocations/available-employees`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch employees')
      }
      
      const data = await response.json()
      return data.employees || []
    } catch (err) {
      console.error('Error fetching employees:', err)
      return []
    }
  }

  // Fetch employee roles from API
  const fetchEmployeeRoles = async () => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/employees/roles`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch employee roles')
      }
      
      const data = await response.json()
      setEmployeeRoles(data.roles || [])
    } catch (err) {
      console.error('Error fetching employee roles:', err)
    }
  }

  useEffect(() => {
    if (isAuthenticated()) {
      fetchAllocations()
      fetchProjects()
      fetchAvailableEmployees()
      fetchEmployeeRoles()
      // Fetch all employees for name-based search
      fetchAllEmployees().then(employees => {
        setAllEmployees(employees)
        setFilteredEmployees(employees)
      })
    } else {
      setLoading(false)
      setError('Please log in to view allocations')
    }
  }, [isAuthenticated])

  // Handle role selection change
  const handleRoleChange = (role) => {
    setSelectedRole(role)
    setNewAllocation({...newAllocation, employee_id: '', role: role})
    fetchAvailableEmployees(role)
  }

  // Handle employee search
  const handleEmployeeSearch = (searchTerm) => {
    setEmployeeSearchTerm(searchTerm)
    setShowEmployeeDropdown(true)
    if (searchTerm.trim() === '') {
      setFilteredEmployees(allEmployees)
    } else {
      const filtered = allEmployees.filter(emp => 
        emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.employee_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.email.toLowerCase().includes(searchTerm.toLowerCase())
      )
      setFilteredEmployees(filtered)
    }
  }

  // Handle employee selection by name
  const handleEmployeeSelect = (employee) => {
    setNewAllocation({
      ...newAllocation,
      employee_id: employee.id,
      role: employee.designation || ''
    })
    setSelectedRole(employee.designation || '')
    setEmployeeSearchTerm(employee.name)
    setSelectionMode('name')
    setShowEmployeeDropdown(false)
  }

  // Handle selection mode change
  const handleSelectionModeChange = (mode) => {
    setSelectionMode(mode)
    setShowEmployeeDropdown(false)
    if (mode === 'role') {
      setEmployeeSearchTerm('')
      setNewAllocation({...newAllocation, employee_id: ''})
    } else {
      setSelectedRole('')
      setNewAllocation({...newAllocation, employee_id: '', role: ''})
    }
  }

  // Validate employee allocation
  const validateEmployeeAllocation = (employeeId, allocationPercentage) => {
    const currentAllocations = allocations.filter(a => a.employee_id === employeeId)
    const currentTotal = currentAllocations.reduce((sum, a) => sum + a.allocation_percentage, 0)
    const newTotal = currentTotal + allocationPercentage
    
    if (newTotal > 100) {
      const availableAllocation = 100 - currentTotal
      return {
        isValid: false,
        message: `This employee is already ${currentTotal}% allocated. Maximum available allocation: ${availableAllocation}%`
      }
    }
    return { isValid: true }
  }

  // Validate dates against project timeline
  const validateProjectDates = (projectId, startDate, endDate) => {
    const project = projects.find(p => p.id === projectId)
    if (!project) return { isValid: true }

    const projectStart = new Date(project.start_date)
    const projectEnd = new Date(project.end_date)
    const allocationStart = new Date(startDate)
    const allocationEnd = endDate ? new Date(endDate) : null

    if (allocationStart < projectStart) {
      return {
        isValid: false,
        message: `Start date cannot be before project start date (${project.start_date})`
      }
    }

    if (allocationEnd && allocationEnd > projectEnd) {
      return {
        isValid: false,
        message: `End date cannot be after project end date (${project.end_date})`
      }
    }

    if (allocationEnd && allocationEnd < allocationStart) {
      return {
        isValid: false,
        message: 'End date cannot be before start date'
      }
    }

    return { isValid: true }
  }

  // Handle project selection for date validation
  const handleProjectSelection = (projectId) => {
    const project = projects.find(p => p.id === projectId)
    setSelectedProjectForDates(project)
    setNewAllocation({...newAllocation, project_id: projectId})
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active':
        return 'bg-green-100 text-green-800'
      case 'Planning':
        return 'bg-yellow-100 text-yellow-800'
      case 'Completed':
        return 'bg-blue-100 text-blue-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  // Helper function to format dates in "dd Month yyyy" format
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    
    const date = new Date(dateString)
    if (isNaN(date.getTime())) return 'Invalid Date'
    
    const day = date.getDate().toString().padStart(2, '0')
    const month = date.toLocaleDateString('en-US', { month: 'short' })
    const year = date.getFullYear()
    return `${day} ${month} ${year}`
  }

  // Helper function to format date range
  const formatDateRange = (startDate, endDate) => {
    const start = formatDate(startDate)
    const end = formatDate(endDate)
    return `${start} - ${end}`
  }

  const handleCreateAllocation = async () => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication token not found')
      return
    }

    // Validate employee allocation
    if (newAllocation.employee_id) {
      const allocationValidation = validateEmployeeAllocation(
        newAllocation.employee_id, 
        newAllocation.allocation_percentage
      )
      if (!allocationValidation.isValid) {
        alert(allocationValidation.message)
        return
      }
    }

    // Validate dates against project timeline
    if (newAllocation.project_id && newAllocation.start_date) {
      const dateValidation = validateProjectDates(
        newAllocation.project_id,
        newAllocation.start_date,
        newAllocation.end_date
      )
      if (!dateValidation.isValid) {
        alert(dateValidation.message)
        return
      }
    }

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/allocations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(newAllocation)
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create allocation')
      }
      
      const data = await response.json()
      setAllocations([...allocations, data.allocation])
      setNewAllocation({
        employee_id: '',
        project_id: '',
        role: '',
        allocation_percentage: 100,
        start_date: '',
        end_date: '',
        status: 'Active'
      })
      setSelectedRole('')
      setEmployeeSearchTerm('')
      setSelectionMode('role')
      setShowEmployeeDropdown(false)
      setSelectedProjectForDates(null)
      setShowCreateModal(false)
      // Refresh available employees (no role filter when modal closes)
      fetchAvailableEmployees()
      // Refresh allocations to ensure we have the latest data
      fetchAllocations()
    } catch (err) {
      setError(err.message)
      console.error('Error creating allocation:', err)
    }
  }

  const handleEditAllocation = (allocation) => {
    setEditingAllocation(allocation.id)
  }

  const handleUpdateAllocation = async (id, updatedData) => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication token not found')
      return
    }

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/allocations/${id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updatedData)
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update allocation')
      }
      
      const data = await response.json()
      setAllocations(allocations.map(allocation => 
        allocation.id === id ? data.allocation : allocation
      ))
      setEditingAllocation(null)
      // Refresh available employees with current role filter
      fetchAvailableEmployees(selectedRole)
    } catch (err) {
      setError(err.message)
      console.error('Error updating allocation:', err)
    }
  }

  const handleDeleteAllocation = async (id) => {
    if (window.confirm('Are you sure you want to delete this allocation?')) {
      const token = getCookie(TOKEN)
      if (!token) {
        setError('Authentication token not found')
        return
      }

      try {
        const response = await fetch(`${getApiBaseUrl()}/api/allocations/${id}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (!response.ok) {
          throw new Error('Failed to delete allocation')
        }
        
        setAllocations(allocations.filter(allocation => allocation.id !== id))
        // Refresh available employees with current role filter
        fetchAvailableEmployees(selectedRole)
      } catch (err) {
        setError(err.message)
        console.error('Error deleting allocation:', err)
      }
    }
  }

  const handleProjectClick = (project) => {
    setSelectedProject(project)
  }

  const handleAllocateEmployee = (employee, project) => {
    // Calculate current total allocation for this employee
    const currentAllocations = allocations.filter(a => a.employee_id === employee.id)
    const currentTotal = currentAllocations.reduce((sum, a) => sum + a.allocation_percentage, 0)
    
    // Calculate available allocation percentage
    const availableAllocation = 100 - currentTotal
    
    if (availableAllocation <= 0) {
      alert('This employee is already fully allocated (100%) across all projects.')
      return
    }
    
    // Use available allocation or 50% as default, whichever is smaller
    const allocationPercentage = Math.min(availableAllocation, 50)
    
    const newAllocation = {
      employee_id: employee.id,
      project_id: project.id,
      role: employee.designation || 'Team Member',
      allocation_percentage: allocationPercentage,
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      status: 'Active'
    }
    
    // Call the API to create the allocation
    handleCreateAllocationWithData(newAllocation)
  }
  
  const handleCreateAllocationWithData = async (allocationData) => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication token not found')
      return
    }

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/allocations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(allocationData)
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create allocation')
      }
      
      const data = await response.json()
      setAllocations([...allocations, data.allocation])
      // Refresh available employees with current role filter
      fetchAvailableEmployees(selectedRole)
      // Refresh allocations to ensure we have the latest data
      fetchAllocations()
    } catch (err) {
      setError(err.message)
      console.error('Error creating allocation:', err)
    }
  }

  // Filter allocations based on search term
  const filteredAllocations = allocations.filter(allocation => {
    if (!searchTerm) return true
    const searchLower = searchTerm.toLowerCase()
    return (
      allocation.employee_name?.toLowerCase().includes(searchLower) ||
      allocation.employee_employee_id?.toLowerCase().includes(searchLower) ||
      allocation.project_name?.toLowerCase().includes(searchLower) ||
      allocation.role?.toLowerCase().includes(searchLower)
    )
  })

  // Calculate stats
  const totalAllocations = allocations.length
  const activeAllocations = allocations.filter(a => a.status === 'Active').length
  const totalAllocationPercentage = allocations.reduce((sum, a) => sum + a.allocation_percentage, 0)
  
  // Helper function to get employee's total allocation
  const getEmployeeTotalAllocation = (employeeId) => {
    return allocations
      .filter(a => a.employee_id === employeeId)
      .reduce((sum, a) => sum + a.allocation_percentage, 0)
  }
  
  // Get unique employee IDs and check for over-allocation
  const uniqueEmployeeIds = [...new Set(allocations.map(a => a.employee_id))]
  const overAllocatedEmployees = uniqueEmployeeIds.filter(empId => getEmployeeTotalAllocation(empId) > 100)

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg text-slate-600">Loading allocations...</div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="text-red-800">Error: {error}</div>
            <button 
              onClick={fetchAllocations}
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
    <div className="ProjectAllocations min-h-screen bg-slate-100">
      <style>{dropdownStyles}</style>
      <Header />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Project Allocations</h1>
          <p className="text-slate-600">Manage employee project assignments and resource allocation</p>
        </div>

        {/* Over-allocation Warning */}
        {overAllocatedEmployees.length > 0 && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
              </svg>
              <div>
                <h3 className="text-sm font-medium text-red-800">Over-allocation Warning</h3>
                <p className="text-sm text-red-700 mt-1">
                  {overAllocatedEmployees.length} employee(s) have total allocations exceeding 100%. 
                  Please review and adjust their allocations.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Total Allocations</p>
                <p className="text-2xl font-bold text-slate-900">{totalAllocations}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Active Allocations</p>
                <p className="text-2xl font-bold text-slate-900">{activeAllocations}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Projects Overview */}
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Projects Overview</h2>
          
        </div>

        {/* Allocations Table */}
        <div className="bg-white rounded-lg shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex justify-between items-center ">
              <h2 className="text-lg font-semibold text-slate-900">All Allocations</h2>
              
              {/* Search Bar - Centered */}
              <div className="relative flex-1 max-w-md mx-8">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                </div>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
                  placeholder="Search allocations"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  >
                    <svg className="h-5 w-5 text-slate-400 hover:text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                )}
              </div>
              
              <button
                onClick={() => setShowCreateModal(true)}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
              >
                + Add Allocation
              </button>
            </div>
            
            {searchTerm && (
              <div className="text-sm text-slate-600 mb-4">
                Showing {filteredAllocations.length} of {allocations.length} allocations
              </div>
            )}
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Employee
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Project
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Allocation
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Timeline
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredAllocations.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-8 text-center text-slate-500">
                      {searchTerm ? 'No allocations found matching your search.' : 'No allocations found.'}
                    </td>
                  </tr>
                ) : (
                  filteredAllocations.map((allocation) => (
                    <tr key={allocation.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {allocation.employee_name}
                        </div>
                        <div className="text-sm text-slate-500">
                          {allocation.employee_employee_id}
                        </div>
                        {getEmployeeTotalAllocation(allocation.employee_id) > 100 && (
                          <div className="text-xs text-red-600 font-medium mt-1">
                            ⚠️ Total: {getEmployeeTotalAllocation(allocation.employee_id)}%
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {allocation.project_name}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {allocation.role}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-16 bg-slate-200 rounded-full h-2 mr-2">
                        <div 
                          className="bg-blue-600 h-2 rounded-full" 
                          style={{ width: `${allocation.allocation_percentage}%` }}
                        ></div>
                      </div>
                      <span className="text-sm text-slate-600">{allocation.allocation_percentage}%</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(allocation.status)}`}>
                        {allocation.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {formatDateRange(allocation.start_date, allocation.end_date)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleEditAllocation(allocation)}
                          className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50 transition-colors"
                          title="Edit Allocation"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteAllocation(allocation.id)}
                          className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50 transition-colors"
                          title="Remove Allocation"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Allocation Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-lg">
              <h3 className="text-lg font-semibold mb-4">Create New Allocation</h3>
              <div className="space-y-4">
                {/* Selection Mode Toggle */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Select Employee By:</label>
                  <div className="flex space-x-4">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="selectionMode"
                        value="role"
                        checked={selectionMode === 'role'}
                        onChange={(e) => handleSelectionModeChange(e.target.value)}
                        className="mr-2"
                      />
                      <span className="text-sm">Role</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="selectionMode"
                        value="name"
                        checked={selectionMode === 'name'}
                        onChange={(e) => handleSelectionModeChange(e.target.value)}
                        className="mr-2"
                      />
                      <span className="text-sm">Name</span>
                    </label>
                  </div>
                </div>

                {/* Role-based Selection */}
                {selectionMode === 'role' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                      <select
                        value={selectedRole}
                        onChange={(e) => handleRoleChange(e.target.value)}
                        className="enhanced-select"
                      >
                        <option value="">Select Role</option>
                        {employeeRoles.map(role => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Employee</label>
                      <select
                        value={newAllocation.employee_id}
                        onChange={(e) => setNewAllocation({...newAllocation, employee_id: parseInt(e.target.value)})}
                        className={`enhanced-select ${!selectedRole ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''}`}
                        disabled={!selectedRole}
                      >
                        <option value="">{selectedRole ? 'Select Employee' : 'Select a role first'}</option>
                        {availableEmployees.map(emp => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.employee_id}) - Available: {emp.available_allocation}%
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {/* Name-based Selection */}
                {selectionMode === 'name' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Search Employee</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={employeeSearchTerm}
                        onChange={(e) => handleEmployeeSearch(e.target.value)}
                        onFocus={() => setShowEmployeeDropdown(true)}
                        onBlur={() => setTimeout(() => setShowEmployeeDropdown(false), 200)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
                        placeholder="Search by name, employee ID, or email..."
                      />
                      {showEmployeeDropdown && employeeSearchTerm && filteredEmployees.length > 0 && (
                        <div className="custom-dropdown-options">
                          {filteredEmployees.slice(0, 10).map(emp => (
                            <div
                              key={emp.id}
                              onClick={() => handleEmployeeSelect(emp)}
                              className="custom-dropdown-option"
                            >
                              <div className="text-sm font-medium">{emp.name}</div>
                              <div className="text-xs opacity-75 mt-1">
                                {emp.employee_id} • {emp.designation} • Available: {emp.available_allocation}%
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {newAllocation.employee_id && (
                      <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded-lg">
                        <div className="text-sm text-green-800">
                          Selected: {allEmployees.find(emp => emp.id === newAllocation.employee_id)?.name}
                          {selectedRole && (
                            <span className="block text-xs text-green-600">Role: {selectedRole}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Project</label>
                  <select
                    value={newAllocation.project_id}
                    onChange={(e) => handleProjectSelection(parseInt(e.target.value))}
                    className="enhanced-select"
                  >
                    <option value="">Select Project</option>
                    {projects.map(project => (
                      <option key={project.id} value={project.id}>
                        {project.name} ({project.status}) - {formatDate(project.start_date)} - {formatDate(project.end_date)}
                      </option>
                    ))}
                  </select>
                  {selectedProjectForDates && (
                    <div className="mt-1 text-xs text-slate-600">
                      Project Timeline: {formatDate(selectedProjectForDates.start_date)} - {formatDate(selectedProjectForDates.end_date)}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Allocation Percentage</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={newAllocation.allocation_percentage}
                      onChange={(e) => setNewAllocation({...newAllocation, allocation_percentage: parseInt(e.target.value)})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={newAllocation.start_date}
                      onChange={(e) => setNewAllocation({...newAllocation, start_date: e.target.value})}
                      className={`w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 ${
                        !newAllocation.project_id ? 'bg-slate-100 cursor-not-allowed' : ''
                      }`}
                      disabled={!newAllocation.project_id}
                      min={selectedProjectForDates?.start_date}
                      max={selectedProjectForDates?.end_date}
                    />
                    {!newAllocation.project_id && (
                      <div className="text-xs text-slate-500 mt-1">Select a project first</div>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
                    <input
                      type="date"
                      value={newAllocation.end_date}
                      onChange={(e) => setNewAllocation({...newAllocation, end_date: e.target.value})}
                      className={`w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 ${
                        !newAllocation.project_id ? 'bg-slate-100 cursor-not-allowed' : ''
                      }`}
                      disabled={!newAllocation.project_id}
                      min={newAllocation.start_date || selectedProjectForDates?.start_date}
                      max={selectedProjectForDates?.end_date}
                    />
                    {!newAllocation.project_id && (
                      <div className="text-xs text-slate-500 mt-1">Select a project first</div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={newAllocation.status}
                    onChange={(e) => setNewAllocation({...newAllocation, status: e.target.value})}
                    className="enhanced-select"
                  >
                    <option value="Planning">Planning</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowCreateModal(false)
                    setSelectedRole('')
                    setEmployeeSearchTerm('')
                    setSelectionMode('role')
                    setShowEmployeeDropdown(false)
                    setSelectedProjectForDates(null)
                    setNewAllocation({
                      employee_id: '',
                      project_id: '',
                      role: '',
                      allocation_percentage: 100,
                      start_date: '',
                      end_date: '',
                      status: 'Active'
                    })
                  }}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateAllocation}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create Allocation
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Allocation Modal */}
        {editingAllocation && (
          <EditAllocationModal
            allocation={allocations.find(a => a.id === editingAllocation)}
            onUpdate={handleUpdateAllocation}
            onCancel={() => setEditingAllocation(null)}
          />
        )}

        {/* Project Allocation Modal */}
        {selectedProject && (
          <ProjectAllocationModal
            project={selectedProject}
            allocations={allocations.filter(a => a.project_id === selectedProject.id)}
            availableEmployees={availableEmployees}
            onAllocateEmployee={handleAllocateEmployee}
            onClose={() => setSelectedProject(null)}
          />
        )}
      </div>
    </div>
  )
}

// Edit Allocation Modal Component
const EditAllocationModal = ({ allocation, onUpdate, onCancel }) => {
  const [editData, setEditData] = useState({ ...allocation })

  const handleSave = () => {
    onUpdate(allocation.id, editData)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <h3 className="text-lg font-semibold mb-4">Edit Allocation</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Employee ID</label>
            <input
              type="text"
              value={editData.employee_id}
              onChange={(e) => setEditData({...editData, employee_id: parseInt(e.target.value)})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Project ID</label>
            <input
              type="text"
              value={editData.project_id}
              onChange={(e) => setEditData({...editData, project_id: parseInt(e.target.value)})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
            <input
              type="text"
              value={editData.role}
              onChange={(e) => setEditData({...editData, role: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Allocation Percentage</label>
            <input
              type="number"
              min="1"
              max="100"
              value={editData.allocation_percentage}
              onChange={(e) => setEditData({...editData, allocation_percentage: parseInt(e.target.value)})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={editData.start_date}
                onChange={(e) => setEditData({...editData, start_date: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={editData.end_date}
                onChange={(e) => setEditData({...editData, end_date: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select
              value={editData.status}
              onChange={(e) => setEditData({...editData, status: e.target.value})}
              className="enhanced-select"
            >
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-slate-600 hover:text-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  )
}

// Project Allocation Modal Component
const ProjectAllocationModal = ({ project, allocations, availableEmployees, onAllocateEmployee, onClose }) => {
  const getStatusColor = (status) => {
    switch (status) {
      case 'Active':
        return 'bg-green-100 text-green-800'
      case 'Planning':
        return 'bg-yellow-100 text-yellow-800'
      case 'Completed':
        return 'bg-blue-100 text-blue-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  // Filter available employees (not already allocated to this project)
  const unallocatedEmployees = availableEmployees.filter(emp => 
    !allocations.some(allocation => allocation.employee_id === emp.id)
  )

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-6xl max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-semibold text-slate-900">{project.name}</h3>
            <p className="text-slate-600 mt-1">Manage team allocations for this project</p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Current Team Members */}
          <div>
            <h4 className="text-lg font-medium text-slate-900 mb-4">Current Team ({allocations.length})</h4>
            {allocations.length > 0 ? (
              <div className="space-y-3">
                {allocations.map((allocation) => (
                  <div key={allocation.id} className="bg-slate-50 rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-medium text-slate-900">{allocation.employee_name}</div>
                        <div className="text-xs text-slate-500">{allocation.employee_employee_id}</div>
                        <div className="text-xs text-slate-600 mt-1">{allocation.role}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-slate-900">{allocation.allocation_percentage}%</div>
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(allocation.status)}`}>
                          {allocation.status}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2">
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div 
                          className="bg-blue-600 h-2 rounded-full" 
                          style={{ width: `${allocation.allocation_percentage}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-slate-50 rounded-lg">
                <svg className="mx-auto h-12 w-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
                <h3 className="mt-2 text-sm font-medium text-slate-900">No team members</h3>
                <p className="mt-1 text-sm text-slate-500">No employees are currently allocated to this project.</p>
              </div>
            )}
          </div>

          {/* Available Employees */}
          <div>
            <h4 className="text-lg font-medium text-slate-900 mb-4">Available Employees ({unallocatedEmployees.length})</h4>
            {unallocatedEmployees.length > 0 ? (
              <div className="space-y-3">
                {unallocatedEmployees.map((employee) => (
                  <div key={employee.id} className="bg-white border border-slate-200 rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-sm font-medium text-slate-900">{employee.name}</div>
                        <div className="text-xs text-slate-500">{employee.id}</div>
                        <div className="text-xs text-slate-600 mt-1">{employee.role}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-slate-600">Available: {100 - employee.currentAllocation}%</div>
                        <button
                          onClick={() => onAllocateEmployee(employee, project)}
                          className={`mt-2 px-3 py-1 text-xs rounded transition-colors ${
                            employee.currentAllocation >= 100 
                              ? 'bg-slate-300 text-slate-500 cursor-not-allowed' 
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                          disabled={employee.currentAllocation >= 100}
                        >
                          {employee.currentAllocation >= 100 ? 'Fully Allocated' : 'Allocate'}
                        </button>
                      </div>
                    </div>
                    <div className="mt-2">
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div 
                          className="bg-green-600 h-2 rounded-full" 
                          style={{ width: `${100 - employee.currentAllocation}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 bg-slate-50 rounded-lg">
                <svg className="mx-auto h-12 w-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z"/>
                </svg>
                <h3 className="mt-2 text-sm font-medium text-slate-900">No available employees</h3>
                <p className="mt-1 text-sm text-slate-500">All employees are already allocated to this project.</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default ProjectAllocations