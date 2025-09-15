import React, { useState, useEffect, memo } from 'react'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../../utils/constants.js'

const SixWeekForecastTab = memo(({ 
  employees, 
  weeklyAllocations, 
  projects, 
  searchTerm, 
  filters, 
  forecastLoading, 
  forecastError, 
  expandedDepartments, 
  setExpandedDepartments, 
  isAuthenticated,
  fetchProjects
}) => {

  // Initialize expanded departments for forecast view
  useEffect(() => {
    if (employees.length > 0) {
      const departments = Object.keys(getEmployeesByDepartment())
      setExpandedDepartments(prev => {
        // Only initialize if no departments are currently expanded
        if (prev.size === 0 && departments.length > 0) {
          return new Set(departments)
        }
        return prev
      })
    }
  }, [employees.length])

  // Filter employees for forecast tab based on search term and filters
  const filteredEmployees = employees.filter(employee => {
    // Add safety checks for employee data
    if (!employee || (!employee.first_name && !employee.last_name)) return false
    
    // Create full name from first_name and last_name
    const fullName = `${employee.first_name || ''} ${employee.last_name || ''}`.trim()
    
    try {
      // Search term filter with null checks
      const matchesSearch = !searchTerm || 
        (fullName && fullName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (employee.designation && employee.designation.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (employee.department && employee.department.toLowerCase().includes(searchTerm.toLowerCase()))
      
      // Forecast-specific filters with safety checks
      const matchesDepartment = !filters.department || employee.department === filters.department
      const matchesRole = !filters.role || employee.designation === filters.role
      const matchesAllocationStatus = !filters.allocation_status || 
        (filters.allocation_status === 'Available' && getEmployeeWeekTotal(employee.id, new Date(), new Date()) === 0) ||
        (filters.allocation_status === 'Allocated' && getEmployeeWeekTotal(employee.id, new Date(), new Date()) > 0 && getEmployeeWeekTotal(employee.id, new Date(), new Date()) <= 100) ||
        (filters.allocation_status === 'Over-allocated' && getEmployeeWeekTotal(employee.id, new Date(), new Date()) > 100)
      const matchesProject = !filters.project || 
        weeklyAllocations.some(allocation => 
          allocation && allocation.employee_id === employee.id && allocation.project_id === parseInt(filters.project)
        )
      
      return matchesSearch && matchesDepartment && matchesRole && matchesAllocationStatus && matchesProject
    } catch (error) {
      console.error('Error filtering employee:', employee, error)
      return false
    }
  })

  // Get current week dates (6 weeks starting from current week)
  const getWeekDates = () => {
    const weeks = []
    const today = new Date()
    const currentWeekStart = new Date(today)
    currentWeekStart.setDate(today.getDate() - today.getDay()) // Start of current week (Sunday)
    
    for (let i = 0; i < 6; i++) {
      const weekStart = new Date(currentWeekStart)
      weekStart.setDate(currentWeekStart.getDate() + (i * 7))
      
      const weekEnd = new Date(weekStart)
      weekEnd.setDate(weekStart.getDate() + 6)
      
      weeks.push({
        start: weekStart,
        end: weekEnd,
        label: `Week ${i + 1}`,
        dateRange: `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}-${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      })
    }
    return weeks
  }

  // Get allocations for a specific employee and week
  const getEmployeeWeekAllocations = (employeeId, weekStart, weekEnd) => {
    if (!weeklyAllocations || !Array.isArray(weeklyAllocations)) {
      return []
    }
    
    if (!employeeId || !weekStart || !weekEnd) {
      console.warn('Invalid parameters for getEmployeeWeekAllocations:', { employeeId, weekStart, weekEnd })
      return []
    }
    
    return weeklyAllocations.filter(allocation => {
      if (!allocation || allocation.employee_id !== employeeId) return false
      
      try {
        const allocationStart = new Date(allocation.start_date)
        const allocationEnd = allocation.end_date ? new Date(allocation.end_date) : new Date('2099-12-31')
        
        // Validate dates
        if (isNaN(allocationStart.getTime()) || isNaN(allocationEnd.getTime())) {
          console.warn('Invalid date in allocation:', allocation)
          return false
        }
        
        // Check if allocation overlaps with the week
        return allocationStart <= weekEnd && allocationEnd >= weekStart
      } catch (error) {
        console.error('Error processing allocation date:', error, allocation)
        return false
      }
    })
  }

  // Calculate total allocation for an employee in a specific week
  const getEmployeeWeekTotal = (employeeId, weekStart, weekEnd) => {
    try {
      const weekAllocations = getEmployeeWeekAllocations(employeeId, weekStart, weekEnd)
      return weekAllocations.reduce((total, allocation) => {
        const percentage = allocation.allocation_percentage || 0
        return total + (typeof percentage === 'number' ? percentage : 0)
      }, 0)
    } catch (error) {
      console.error('Error calculating employee week total:', error, { employeeId, weekStart, weekEnd })
      return 0
    }
  }

  // Group employees by department
  const getEmployeesByDepartment = () => {
    const employeesToUse = filteredEmployees
    if (!employeesToUse || !Array.isArray(employeesToUse)) {
      return {}
    }
    
    const grouped = {}
    employeesToUse.forEach(employee => {
      if (!employee) return
      const dept = employee.department || 'Unassigned'
      if (!grouped[dept]) {
        grouped[dept] = []
      }
      grouped[dept].push(employee)
    })
    return grouped
  }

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

  const handleExportForecast = () => {
    const weeks = getWeekDates()
    const employeesByDept = getEmployeesByDepartment()
    
    // Create CSV data
    let csvContent = "Employee,Department,Designation"
    weeks.forEach(week => {
      csvContent += `,${week.label}`
    })
    csvContent += "\n"
    
    Object.entries(employeesByDept).forEach(([department, deptEmployees]) => {
      deptEmployees.forEach(employee => {
        csvContent += `"${employee.name}","${employee.department}","${employee.designation}"`
        weeks.forEach(week => {
          const weekAllocations = getEmployeeWeekAllocations(employee.id, week.start, week.end)
          const weekTotal = getEmployeeWeekTotal(employee.id, week.start, week.end)
          csvContent += `,"${weekTotal}%"`
        })
        csvContent += "\n"
      })
    })
    
    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `forecast-${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  if (forecastLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-lg text-slate-600">Loading forecast data...</div>
      </div>
    )
  }

  // Show a more helpful message when allocation data is missing
  if (forecastError && employees.length === 0) {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 m-6">
        <div className="text-center">
          <svg className="mx-auto h-12 w-12 text-blue-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <h3 className="text-lg font-medium text-blue-900 mb-2">Forecast Data Unavailable</h3>
          <p className="text-blue-700 mb-4">{forecastError}</p>
          <p className="text-sm text-blue-600 mb-4">
            This usually happens when the allocation service is temporarily unavailable. 
            You can still use the Projects tab normally.
          </p>
          <button 
            onClick={() => fetchProjects && fetchProjects()}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Retry Loading
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* View-specific Header */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Employee Weekly Allocation</h2>
            <p className="text-sm text-slate-600 mt-1">
              {weeklyAllocations.length === 0 && forecastError 
                ? "⚠️ Allocation data unavailable - showing employees only" 
                : "Primary Allocation Interface - Click on any cell to modify allocations"
              }
            </p>
          </div>
          <div className="flex gap-2">
            {weeklyAllocations.length > 0 && (
              <button 
                onClick={handleExportForecast}
                className="bg-blue-600 text-white px-4 py-2 text-sm font-medium rounded-lg hover:bg-blue-700"
              >
                Export Forecast
              </button>
            )}
            {weeklyAllocations.length === 0 && forecastError && (
              <button 
                onClick={() => fetchProjects && fetchProjects()}
                className="bg-orange-600 text-white px-4 py-2 text-sm font-medium rounded-lg hover:bg-orange-700"
              >
                Retry Allocation Data
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 6-Week Forecast View */}
      <WeeklyAllocationTable
        employees={filteredEmployees}
        weeklyAllocations={weeklyAllocations}
        projects={projects}
        getWeekDates={getWeekDates}
        getEmployeeWeekAllocations={getEmployeeWeekAllocations}
        getEmployeeWeekTotal={getEmployeeWeekTotal}
        getEmployeesByDepartment={getEmployeesByDepartment}
        onEditAllocation={() => {}} // This will be handled by parent
        onDeleteAllocation={() => {}} // This will be handled by parent
        expandedDepartments={expandedDepartments}
        toggleDepartmentExpansion={toggleDepartmentExpansion}
      />
    </>
  )
})

// Weekly Allocation Table Component
const WeeklyAllocationTable = ({ 
  employees, 
  weeklyAllocations, 
  projects, 
  getWeekDates, 
  getEmployeeWeekAllocations, 
  getEmployeeWeekTotal, 
  getEmployeesByDepartment,
  onEditAllocation,
  onDeleteAllocation,
  expandedDepartments,
  toggleDepartmentExpansion
}) => {
  const weeks = getWeekDates()
  const employeesByDept = getEmployeesByDepartment()

  // Add safety checks
  if (!employees || employees.length === 0) {
    return (
      <div className="p-8 text-center">
        <h3 className="text-lg font-medium text-slate-900 mb-2">No Employees Found</h3>
        <p className="text-slate-500">No employees are available for allocation.</p>
      </div>
    )
  }

  if (!weeklyAllocations || !Array.isArray(weeklyAllocations)) {
    return (
      <div className="p-8 text-center">
        <h3 className="text-lg font-medium text-slate-900 mb-2">Loading Allocations</h3>
        <p className="text-slate-500">Please wait while we load allocation data...</p>
      </div>
    )
  }

  const handleCellClick = (employeeId, weekStart, weekEnd) => {
    // This will be handled by parent component
    const allocations = getEmployeeWeekAllocations(employeeId, weekStart, weekEnd)
    const employee = employees.find(emp => emp.id === employeeId)
    const week = weeks.find(w => w.start.getTime() === weekStart.getTime())
    
    // Set the editing allocation data
    onEditAllocation({
      employeeId,
      employee,
      week,
      allocations,
      weekStart,
      weekEnd
    })
  }

  const getProjectName = (projectId) => {
    const project = projects.find(p => p.id === projectId)
    return project ? project.name : 'Unknown Project'
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider border-r border-slate-200">
              Employee
            </th>
            {weeks.map((week, index) => (
              <th key={index} className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider border-r border-slate-200">
                <div>{week.label}</div>
                <div className="text-xs text-slate-400 mt-1">{week.dateRange}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-slate-200">
          {Object.keys(employeesByDept).length === 0 ? (
            <tr>
              <td colSpan={weeks.length + 1} className="px-6 py-8 text-center text-slate-500">
                No employees found. Please check if employees are properly loaded.
              </td>
            </tr>
          ) : (
            Object.entries(employeesByDept).map(([department, deptEmployees]) => (
            <React.Fragment key={department}>
              {/* Department Header Row */}
              <tr className="bg-slate-100 cursor-pointer hover:bg-slate-200 transition-colors" onClick={() => toggleDepartmentExpansion(department)}>
                <td colSpan={weeks.length + 1} className="px-6 py-3 text-sm font-semibold text-slate-900 uppercase tracking-wider">
                  <div className="flex items-center justify-between">
                    <span>{department} ({deptEmployees.length} employees)</span>
                    <svg 
                      className={`w-4 h-4 transition-transform duration-200 ${expandedDepartments.has(department) ? 'rotate-180' : ''}`} 
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </div>
                </td>
              </tr>
              {/* Employee Rows */}
              {expandedDepartments.has(department) && deptEmployees.map((employee) => (
                <tr key={employee.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 whitespace-nowrap border-r border-slate-200">
                    <div>
                      <div className="text-sm font-medium text-blue-600">{`${employee.first_name || ''} ${employee.last_name || ''}`.trim()}</div>
                      <div className="text-sm text-slate-500">{employee.designation}</div>
                    </div>
                  </td>
                  {weeks.map((week, weekIndex) => {
                    const weekAllocations = getEmployeeWeekAllocations(employee.id, week.start, week.end)
                    const weekTotal = getEmployeeWeekTotal(employee.id, week.start, week.end)
                    
                    return (
                      <td key={weekIndex} className="px-4 py-4 border-r border-slate-200">
                        <div 
                          className="min-h-[80px] cursor-pointer hover:bg-blue-50 rounded-lg p-2 transition-colors"
                          onClick={() => handleCellClick(employee.id, week.start, week.end)}
                        >
                          {/* Project Cards */}
                          <div className="space-y-1 mb-2">
                            {weekAllocations.slice(0, 3).map((allocation, index) => (
                              <div 
                                key={allocation.id} 
                                className={`text-xs p-1 rounded border ${
                                  index % 2 === 0 ? 'bg-green-100 border-green-200' : 'bg-yellow-100 border-yellow-200'
                                }`}
                              >
                                <div className="font-medium truncate">{getProjectName(allocation.project_id)}</div>
                                <div className="text-slate-600">{allocation.allocation_percentage}%</div>
                              </div>
                            ))}
                            {weekAllocations.length > 3 && (
                              <div className="text-xs text-slate-500 text-center">
                                +{weekAllocations.length - 3} more
                              </div>
                            )}
                          </div>
                          
                          {/* Total */}
                          <div className="text-xs font-medium text-center pt-1 border-t border-slate-200">
                            Total: {weekTotal}%
                          </div>
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </React.Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

SixWeekForecastTab.displayName = 'SixWeekForecastTab'

export default SixWeekForecastTab
