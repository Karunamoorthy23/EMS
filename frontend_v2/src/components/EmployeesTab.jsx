import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { getApiBaseUrl } from '@constants/constants'
import { useClickOutside } from '../hooks/useClickOutside.js'
import { EmployeeRow, RoleFilterDropdown, RoleAssignmentModal } from './EmployeesTab/index.js'

// Reusable icon components to avoid inline SVG duplication
const SearchIcon = ({ className = "h-5 w-5" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
  </svg>
)

const FilterIcon = ({ className = "h-4 w-4" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.414A1 1 0 013 6.707V4z"/>
  </svg>
)

const ErrorIcon = () => (
  <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
  </svg>
)

const CloseIcon = ({ className = "h-3 w-3" }) => (
  <svg className={className} viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
  </svg>
)

const EmptyStateIcon = () => (
  <svg className="mx-auto h-12 w-12 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
  </svg>
)

const EmployeesTab = () => {
  // State management
  const [employees, setEmployees] = useState([])
  const [roles, setRoles] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasInitialLoaded, setHasInitialLoaded] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [formData, setFormData] = useState({ role_ids: [] })
  const [error, setError] = useState('')
  const [showError, setShowError] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [removingRole, setRemovingRole] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [roleSearchTerm, setRoleSearchTerm] = useState('')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState([])
  const [showRoleFilter, setShowRoleFilter] = useState(false)
  
  // Pagination state
  const [pagination, setPagination] = useState({ offset: 0, limit: 20, hasMore: true })
  const [loadingMore, setLoadingMore] = useState(false)
  const loadMoreTriggerRef = useRef(null)
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')

  // Debounce search term
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(employeeSearchTerm)
    }, 500)
    return () => clearTimeout(timer)
  }, [employeeSearchTerm])

  // Custom hook for click outside - replaces manual event listener
  const roleFilterRef = useClickOutside(
    useCallback(() => setShowRoleFilter(false), []),
    showRoleFilter
  )

  // Fetch data when filters change
  useEffect(() => {
    fetchData(0, false)
  }, [debouncedSearchTerm, selectedRoleFilter])

  // Memoized API base URL
  const apiBaseUrl = useMemo(() => getApiBaseUrl(), [])

  // Fetch employees and roles data
  const fetchData = useCallback(async (currentOffset = 0, append = false) => {
    try {
      const token = localStorage.getItem('adminToken')
      if (append) setLoadingMore(true); else setLoading(true)
      
      // Build query parameters
      const params = new URLSearchParams({
        offset: currentOffset,
        limit: pagination.limit,
        search: debouncedSearchTerm
      })
      
      // Add role filters if any
      selectedRoleFilter.forEach(roleId => {
        params.append('role_ids', roleId)
      })

      // Fetch employees and roles in parallel only on initial load
      const requests = [
        fetch(`${apiBaseUrl}/admin/employees/role-management?${params.toString()}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]

      // Only fetch roles once on initial load
      const isInitialLoad = currentOffset === 0 && !append
      if (isInitialLoad) {
        requests.push(
          fetch(`${apiBaseUrl}/admin/roles`, {
            headers: { 'Authorization': `Bearer ${token}` }
          }).catch(err => {
            console.warn('Roles endpoint not available:', err)
            return { ok: false }
          })
        )
      }
      
      const responses = await Promise.all(requests)
      const employeesResponse = responses[0]
      const rolesResponse = isInitialLoad ? responses[1] : null

      if (employeesResponse.ok) {
        const data = await employeesResponse.json()
        const newEmployees = data.employees || []
        
        if (append) {
          setEmployees(prev => [...prev, ...newEmployees])
        } else {
          setEmployees(newEmployees)
        }

        const hasMore = data.pagination 
          ? data.pagination.has_more 
          : (data.has_more !== undefined ? data.has_more : newEmployees.length === pagination.limit)
        
        setPagination(prev => ({
          ...prev,
          offset: currentOffset + newEmployees.length,
          hasMore
        }))
        
        setHasInitialLoaded(true)
        setError('')
        setShowError(false)
      } else {
        console.error('Failed to fetch employees:', employeesResponse.status)
        setError('Failed to fetch employee data')
        setShowError(true)
      }

      if (rolesResponse && rolesResponse.ok) {
        const rolesData = await rolesResponse.json()
        setRoles(rolesData)
      } else if (isInitialLoad) {
        console.warn('Roles not available, using empty array')
        setRoles([])
      }

    } catch (err) {
      console.error('Network error:', err)
      setError('Network error')
      setShowError(true)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [apiBaseUrl, pagination.limit, debouncedSearchTerm, selectedRoleFilter])

  // Fetch more employees for infinite scroll
  const fetchMoreEmployees = useCallback(() => {
    if (!loading && !loadingMore && pagination.hasMore) {
      fetchData(pagination.offset, true)
    }
  }, [loading, loadingMore, pagination, fetchData])

  // Set up intersection observer for infinite scroll
  useEffect(() => {
    if (!loadMoreTriggerRef.current || !pagination.hasMore || loading) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore) {
          fetchMoreEmployees()
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    )

    observer.observe(loadMoreTriggerRef.current)
    return () => observer.disconnect()
  }, [pagination.hasMore, loading, loadingMore, fetchMoreEmployees])

  // Handle form submission for role assignment
  const handleSubmit = useCallback(async (e) => {
    if (e) e.preventDefault()
    setError('')
    setIsUpdating(true)

    try {
      const token = localStorage.getItem('adminToken')
      const response = await fetch(`${apiBaseUrl}/admin/employees/${selectedEmployee.id}/roles`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      })

      if (response.ok) {
        setShowModal(false)
        setSelectedEmployee(null)
        setFormData({ role_ids: [] })
        fetchData(0, false)
      } else {
        const data = await response.json()
        setError(data.error || 'Failed to update employee roles')
        setShowError(true)
      }
    } catch (err) {
      setError('Network error')
      setShowError(true)
    } finally {
      setIsUpdating(false)
    }
  }, [apiBaseUrl, selectedEmployee, formData, fetchData])

  // Handle opening the edit roles modal
  const handleEditRoles = useCallback((employee) => {
    setSelectedEmployee(employee)
    setFormData({
      role_ids: employee.role ? [employee.role.id] : []
    })
    setRoleSearchTerm('')
    setShowModal(true)
  }, [])

  // Handle removing a role from an employee
  const handleRemoveRole = useCallback(async (employeeId, roleId) => {
    if (!window.confirm('Are you sure you want to remove this role from the employee?')) {
      return
    }

    setRemovingRole(roleId)
    try {
      const token = localStorage.getItem('adminToken')
      const response = await fetch(`${apiBaseUrl}/admin/employees/${employeeId}/roles/${roleId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      })

      if (response.ok) {
        fetchData(0, false)
      } else {
        const data = await response.json()
        setError(data.error || 'Failed to remove role')
        setShowError(true)
      }
    } catch (err) {
      setError('Network error')
      setShowError(true)
    } finally {
      setRemovingRole(null)
    }
  }, [apiBaseUrl, fetchData])

  // Handle role filter toggle
  const handleRoleFilterToggle = useCallback((roleId) => {
    setSelectedRoleFilter(prev => 
      prev.includes(roleId) 
        ? prev.filter(id => id !== roleId)
        : [...prev, roleId]
    )
  }, [])

  // Clear all role filters
  const clearRoleFilter = useCallback(() => {
    setSelectedRoleFilter([])
  }, [])

  // Close error message
  const closeError = useCallback(() => {
    setShowError(false)
  }, [])

  // Close modal
  const closeModal = useCallback(() => {
    setShowModal(false)
  }, [])

  // Handle role search change
  const handleRoleSearchChange = useCallback((value) => {
    setRoleSearchTerm(value)
  }, [])

  // Handle role selection in modal
  const handleRoleSelect = useCallback((roleIds) => {
    setFormData({ role_ids: roleIds })
  }, [])

  // Toggle role filter dropdown
  const toggleRoleFilter = useCallback(() => {
    setShowRoleFilter(prev => !prev)
  }, [])

  // Memoized filtered employees - now just returns employees from backend
  const filteredEmployees = useMemo(() => {
    return employees
  }, [employees])

  // Memoized filtered roles for modal - prevents recalculation on every render
  const filteredRoles = useMemo(() => {
    if (!roleSearchTerm) return roles
    const searchLower = roleSearchTerm.toLowerCase()
    return roles.filter(role => 
      role.role_name?.toLowerCase().includes(searchLower) ||
      role.role_description?.toLowerCase().includes(searchLower)
    )
  }, [roles, roleSearchTerm])


  // Initial load state - only show full spinner on absolute first mount
  const isInitialLoad = loading && !hasInitialLoaded && !loadingMore

  if (isInitialLoad) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-700"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Error Message */}
      {error && showError && (
        <div className="bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex">
            <div className="flex-shrink-0">
              <ErrorIcon />
            </div>
            <div className="ml-3 flex-1">
              <h3 className="text-sm font-medium text-red-800">{error}</h3>
            </div>
            <div className="ml-auto pl-3">
              <div className="-mx-1.5 -my-1.5">
                <button
                  onClick={closeError}
                  className="inline-flex bg-red-50 rounded-md p-1.5 text-red-500 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2 focus:ring-offset-red-50"
                >
                  <span className="sr-only">Dismiss</span>
                  <CloseIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Employees Table */}
      <div className="card p-6 animate-slide-in">
        {/* Header inside table */}
        <div className="mb-6 pb-6 border-b border-slate-200">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Employee Role Management</h1>
              <p className="text-slate-600 mt-1">Assign and manage roles for employees</p>
            </div>
          </div>
        </div>
        
        {/* Employee Search Bar and Filter */}
        <div className="mb-6">
          <div className="flex gap-3">
            {/* Search Input */}
            <div className="flex-1 relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <SearchIcon className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search employees by name, email, or ID..."
                value={employeeSearchTerm}
                onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                className="block w-full pl-10 pr-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-green-700"
              />
            </div>
            
            {/* Filter Button */}
            <div className="relative" ref={roleFilterRef}>
              <button
                onClick={toggleRoleFilter}
                className="inline-flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors bg-green-700 border-green-700 text-white hover:bg-green-700 text-sm"
              >
                <FilterIcon />
                Filter by Role
                {selectedRoleFilter.length > 0 && (
                  <span className="bg-white text-green-700 text-xs px-2 py-0.5 rounded-full">
                    {selectedRoleFilter.length}
                  </span>
                )}
              </button>
              
              {/* Role Filter Dropdown */}
              {showRoleFilter && (
                <RoleFilterDropdown
                  roles={roles}
                  selectedRoleFilter={selectedRoleFilter}
                  onRoleFilterToggle={handleRoleFilterToggle}
                  onClearFilter={clearRoleFilter}
                />
              )}
            </div>
          </div>
        </div>

        {filteredEmployees.length === 0 ? (
          <div className="text-center py-12">
            <EmptyStateIcon />
            <h3 className="mt-2 text-sm font-medium text-slate-900">
              {employeeSearchTerm ? 'No employees found' : 'No employees'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {employeeSearchTerm ? 'Try adjusting your search criteria.' : 'No employees found in the system.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border-2 border-slate-200 shadow-sm relative">
            {/* Table Loading Overlay */}
            {loading && !loadingMore && employees.length > 0 && (
              <div className="absolute inset-0 bg-white/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
                <div className="flex flex-col items-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-700"></div>
                  <span className="mt-2 text-sm font-medium text-slate-600">Updating results...</span>
                </div>
              </div>
            )}
            <table className="w-full text-sm">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                <tr>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Employee ID</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Name</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Email</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Roles</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredEmployees.map((employee) => (
                  <EmployeeRow
                    key={employee.id}
                    employee={employee}
                    removingRole={removingRole}
                    onRemoveRole={handleRemoveRole}
                    onEditRoles={handleEditRoles}
                  />
                ))}
              </tbody>
            </table>
            
            {/* Load more trigger */}
            <div ref={loadMoreTriggerRef} className="h-4 w-full" />
            
            {loadingMore && (
              <div className="flex justify-center items-center py-4 border-t border-slate-200 bg-slate-50">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-green-700 mr-2"></div>
                <span className="text-sm text-slate-600">Loading more employees...</span>
              </div>
            )}
            
            {!pagination.hasMore && filteredEmployees.length > 0 && (
              <div className="text-center py-4 text-slate-500 text-sm border-t border-slate-200 bg-slate-50">
                All employees loaded
              </div>
            )}
          </div>
        )}
      </div>

      {/* Role Assignment Modal */}
      {showModal && (
        <RoleAssignmentModal
          selectedEmployee={selectedEmployee}
          filteredRoles={filteredRoles}
          roleSearchTerm={roleSearchTerm}
          formData={formData}
          isUpdating={isUpdating}
          onClose={closeModal}
          onRoleSearchChange={handleRoleSearchChange}
          onRoleSelect={handleRoleSelect}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  )
}

export default EmployeesTab
