import React, { useState } from 'react'

const ResourceAllocationMatrix = ({ employees, projects, allocations, searchTerm, filters }) => {
  const [expandedDepartments, setExpandedDepartments] = useState(new Set())

  // Filter employees based on search term and filters
  const filteredEmployees = employees.filter(employee => {
    if (!employee || (!employee.first_name && !employee.last_name)) return false
    
    // Create full name from first_name and last_name
    const fullName = `${employee.first_name || ''} ${employee.last_name || ''}`.trim()
    
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      const matchesSearch = 
        fullName.toLowerCase().includes(searchLower) ||
        employee.department?.toLowerCase().includes(searchLower) ||
        employee.designation?.toLowerCase().includes(searchLower)
      
      if (!matchesSearch) return false
    }

    // Resource type filter
    if (filters.resource_type && employee.designation !== filters.resource_type) {
      return false
    }

    // Skill level filter
    if (filters.skill_level) {
      const experience = employee.total_experience || 0
      const experienceYears = experience / 12
      
      switch (filters.skill_level) {
        case 'Junior':
          if (experienceYears >= 2) return false
          break
        case 'Mid':
          if (experienceYears < 2 || experienceYears >= 5) return false
          break
        case 'Senior':
          if (experienceYears < 5) return false
          break
        default:
          break
      }
    }

    return true
  })

  // Group employees by department
  const getEmployeesByDepartment = (employees) => {
    const grouped = {}
    employees.forEach(employee => {
      const department = employee.department || 'Unassigned'
      if (!grouped[department]) {
        grouped[department] = []
      }
      grouped[department].push(employee)
    })
    return grouped
  }

  // Initialize expanded departments with all departments only once
  React.useEffect(() => {
    const departments = Object.keys(getEmployeesByDepartment(filteredEmployees))
    setExpandedDepartments(prev => {
      // Only initialize if no departments are currently expanded
      if (prev.size === 0 && departments.length > 0) {
        return new Set(departments)
      }
      return prev
    })
  }, [employees]) // Use employees instead of filteredEmployees to avoid frequent re-initialization

  const toggleDepartmentExpansion = (department) => {
    setExpandedDepartments(prev => {
      const newSet = new Set(prev)
      if (newSet.has(department)) {
        newSet.delete(department)
      } else {
        newSet.add(department)
      }
      return newSet
    })
  }

  // Get employee allocations for a specific project
  const getEmployeeProjectAllocation = (employeeId, projectId) => {
    const allocation = allocations.find(
      alloc => alloc.employee_id === employeeId && alloc.project_id === projectId && alloc.status === 'Active'
    )
    return allocation ? allocation.allocation_percentage : 0
  }

  // Calculate total allocation for an employee
  const getEmployeeTotalAllocation = (employeeId) => {
    const employeeAllocations = allocations.filter(
      alloc => alloc.employee_id === employeeId && alloc.status === 'Active'
    )
    return employeeAllocations.reduce((total, alloc) => total + alloc.allocation_percentage, 0)
  }

  // Get project name by ID
  const getProjectName = (projectId) => {
    const project = projects.find(proj => proj.id === projectId)
    return project ? project.name : 'Unknown Project'
  }

  // Get allocation details for tooltip
  const getAllocationDetails = (employeeId, projectId) => {
    const allocation = allocations.find(
      alloc => alloc.employee_id === employeeId && alloc.project_id === projectId && alloc.status === 'Active'
    )
    return allocation
  }

  // Handle loading state
  if (!allocations || !Array.isArray(allocations)) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-2 text-slate-600">Loading allocation matrix...</span>
      </div>
    )
  }

  // Get top 4 projects by allocation count (using placeholder names)
  const projectAllocationCounts = projects.map(project => ({
    ...project,
    allocationCount: allocations.filter(alloc => alloc.project_id === project.id && alloc.status === 'Active').length
  })).sort((a, b) => b.allocationCount - a.allocationCount).slice(0, 4)

  // Add placeholder names
  const projectsWithPlaceholders = projectAllocationCounts.map((project, index) => ({
    ...project,
    placeholderName: `Project ${index + 1}`
  }))

  const employeesByDepartment = getEmployeesByDepartment(filteredEmployees)

  return (
    <div className="space-y-6">
      {/* Summary Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-600">Total Allocations</div>
              <div className="text-2xl font-bold text-slate-900">{allocations.filter(alloc => alloc.status === 'Active').length}</div>
            </div>
            <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-600">Over-allocated</div>
              <div className="text-2xl font-bold text-red-600">
                {filteredEmployees.filter(emp => getEmployeeTotalAllocation(emp.id) > 100).length}
              </div>
            </div>
            <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-600">Available Resources</div>
              <div className="text-2xl font-bold text-green-600">
                {filteredEmployees.filter(emp => getEmployeeTotalAllocation(emp.id) < 100).length}
              </div>
            </div>
            <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Matrix Header */}
      <div className="bg-white rounded-lg border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-200">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Resource Allocation Matrix</h3>
              <p className="text-sm text-slate-600 mt-1">
                Employee allocations across {projectsWithPlaceholders.length} projects
              </p>
            </div>
             <div className="flex gap-2">
               <button className="bg-blue-600 text-white px-4 py-2 text-sm font-medium rounded-lg hover:bg-blue-700">
                 Export Matrix
               </button>
             </div>
          </div>
        </div>

        {/* Employee Matrix Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider border-r border-slate-200">
                  Employee
                </th>
                {projectsWithPlaceholders.map((project) => (
                  <th key={project.id} className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider border-r border-slate-200 min-w-[120px]">
                    <div className="font-semibold text-slate-700">{project.placeholderName}</div>
                  </th>
                ))}
                <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider bg-slate-100">
                  Total Allocation
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {Object.entries(employeesByDepartment).map(([department, deptEmployees]) => (
                <React.Fragment key={department}>
                  {/* Department Header Row */}
                  <tr className="bg-slate-100 hover:bg-slate-100">
                    <td colSpan={projectsWithPlaceholders.length + 2} className="px-4 py-3">
                      <button
                        onClick={() => toggleDepartmentExpansion(department)}
                        className="w-full text-left flex items-center justify-between hover:bg-slate-200 rounded-lg px-2 py-1 transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <svg
                            className={`w-5 h-5 text-slate-400 transition-transform duration-200 ${
                              expandedDepartments.has(department) ? 'rotate-90' : ''
                            }`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">{department}</h3>
                            <p className="text-xs text-slate-600">{deptEmployees.length} employees</p>
                          </div>
                        </div>
                      </button>
                    </td>
                  </tr>

                  {/* Department Employees */}
                  {expandedDepartments.has(department) && deptEmployees.map((employee) => {
                    const totalAllocation = getEmployeeTotalAllocation(employee.id)
                    const isOverAllocated = totalAllocation > 100
                    
                    return (
                      <tr 
                        key={employee.id} 
                        className={`hover:bg-slate-50 transition-colors ${
                          isOverAllocated ? 'bg-red-50 hover:bg-red-100' : ''
                        }`}
                      >
                        {/* Employee Info */}
                        <td className="px-4 py-4 border-r border-slate-200">
                          <div className="space-y-1">
                            <div className="text-sm font-medium text-blue-600">{`${employee.first_name || ''} ${employee.last_name || ''}`.trim()}</div>
                            <div className="text-sm text-slate-500">{employee.designation}</div>
                          </div>
                        </td>

                        {/* Project Allocations */}
                        {projectsWithPlaceholders.map((project) => {
                          const allocation = getEmployeeProjectAllocation(employee.id, project.id)
                          const allocationDetails = getAllocationDetails(employee.id, project.id)
                          
                          return (
                            <td key={project.id} className="px-4 py-4 text-center border-r border-slate-200">
                              {allocation > 0 ? (
                                <div className="group relative">
                                  <div className={`inline-flex flex-col items-center space-y-1 px-3 py-2 rounded-lg transition-all ${
                                    allocation > 100 ? 'bg-red-100 text-red-800' :
                                    allocation > 75 ? 'bg-orange-100 text-orange-800' :
                                    allocation > 50 ? 'bg-yellow-100 text-yellow-800' :
                                    'bg-green-100 text-green-800'
                                  }`}>
                                    <div className="text-sm font-semibold">{allocation}%</div>
                                    <div className="text-xs opacity-75">{project.name}</div>
                                  </div>
                                  
                                  {/* Tooltip */}
                                  {allocationDetails && (
                                    <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10 whitespace-nowrap">
                                      <div className="font-medium">{allocationDetails.role}</div>
                                      <div>Start: {new Date(allocationDetails.start_date).toLocaleDateString()}</div>
                                      {allocationDetails.end_date && (
                                        <div>End: {new Date(allocationDetails.end_date).toLocaleDateString()}</div>
                                      )}
                                      <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-slate-900"></div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="text-slate-300 text-sm">-</div>
                              )}
                            </td>
                          )
                        })}

                        {/* Total Allocation */}
                        <td className="px-4 py-4 text-center bg-slate-50">
                          <div className={`inline-flex items-center space-x-2 px-3 py-2 rounded-lg ${
                            isOverAllocated ? 'bg-red-100 text-red-800' :
                            totalAllocation === 100 ? 'bg-green-100 text-green-800' :
                            totalAllocation > 0 ? 'bg-blue-100 text-blue-800' :
                            'bg-slate-100 text-slate-600'
                          }`}>
                            <div className="text-sm font-semibold">{totalAllocation}%</div>
                            {isOverAllocated && (
                              <svg className="w-4 h-4 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                              </svg>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* Matrix Legend */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-green-100 rounded"></div>
                <span className="text-xs text-slate-600">0-50%</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-yellow-100 rounded"></div>
                <span className="text-xs text-slate-600">51-75%</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-orange-100 rounded"></div>
                <span className="text-xs text-slate-600">76-100%</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-red-100 rounded"></div>
                <span className="text-xs text-slate-600">Over 100%</span>
              </div>
            </div>
            <div className="text-xs text-slate-500">
              {filteredEmployees.length} employees • {projectsWithPlaceholders.length} projects
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ResourceAllocationMatrix
