import React, { useState, useEffect, memo } from 'react'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../../utils/constants.js'

const AllocationAnalysisTab = memo(({ 
  employees, 
  weeklyAllocations, 
  projects, 
  searchTerm, 
  filters, 
  isAuthenticated 
}) => {

  // Filter allocations for analytics tab based on search term and filters
  const filteredAllocations = weeklyAllocations.filter(allocation => {
    // Add safety checks for allocation data
    if (!allocation || !allocation.employee_id || !allocation.project_id) return false
    
    try {
      const employee = employees.find(emp => emp.id === allocation.employee_id)
      const project = projects.find(proj => proj.id === allocation.project_id)
      
      if (!employee || !project) return false
      
      // Search term filter with null checks
      const employeeName = employee ? `${employee.first_name || ''} ${employee.last_name || ''}`.trim() : ''
      const matchesSearch = !searchTerm || 
        (employeeName && employeeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (employee.designation && employee.designation.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (project.name && project.name.toLowerCase().includes(searchTerm.toLowerCase()))
      
      // Analytics-specific filters
      const matchesTimePeriod = !filters.time_period || true // TODO: Implement time period filtering
      const matchesEfficiency = !filters.efficiency || true // TODO: Implement efficiency filtering
      const matchesAnalysisType = !filters.analysis_type || true // TODO: Implement analysis type filtering
      const matchesMetric = !filters.metric || true // TODO: Implement metric filtering
      
      return matchesSearch && matchesTimePeriod && matchesEfficiency && matchesAnalysisType && matchesMetric
    } catch (error) {
      console.error('Error filtering allocation:', allocation, error)
      return false
    }
  })

  return (
    <>
      {/* View-specific Header */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Allocation Analytics</h2>
            <p className="text-sm text-slate-600 mt-1">Analyze allocation patterns and efficiency metrics</p>
          </div>
          {/* <div className="flex gap-2">
            <button className="bg-white text-slate-700 border border-slate-300 px-4 py-2 text-sm font-medium rounded-lg hover:bg-slate-50">
              Export Analytics
            </button>
            <button className="bg-blue-600 text-white px-4 py-2 text-sm font-medium rounded-lg hover:bg-blue-700">
              Generate Insights
            </button>
          </div> */}
        </div>
      </div>

      {/* Analytics Content */}
      <div className="p-6">
        {filteredAllocations.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Employee</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Project</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Allocation %</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">End Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredAllocations.map((allocation) => {
                  const employee = employees.find(emp => emp.id === allocation.employee_id)
                  const project = projects.find(proj => proj.id === allocation.project_id)
                  return (
                    <tr key={allocation.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-900">{employee ? `${employee.first_name || ''} ${employee.last_name || ''}`.trim() : 'Unknown'}</div>
                        <div className="text-sm text-slate-500">{employee?.department || ''}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-900">{project?.name || 'Unknown Project'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-500">{allocation.role}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="w-16 bg-slate-200 rounded-full h-2 mr-2">
                            <div 
                              className={`h-2 rounded-full ${
                                allocation.allocation_percentage <= 25 ? 'bg-green-500' :
                                allocation.allocation_percentage <= 75 ? 'bg-yellow-500' :
                                allocation.allocation_percentage <= 100 ? 'bg-orange-500' : 'bg-red-500'
                              }`}
                              style={{ width: `${Math.min(allocation.allocation_percentage, 100)}%` }}
                            ></div>
                          </div>
                          <span className="text-sm text-slate-600">{allocation.allocation_percentage}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-500">
                          {allocation.start_date ? new Date(allocation.start_date).toLocaleDateString() : 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-500">
                          {allocation.end_date ? new Date(allocation.end_date).toLocaleDateString() : 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          allocation.status === 'Active' ? 'bg-green-100 text-green-800' :
                          allocation.status === 'Completed' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-800'
                        }`}>
                          {allocation.status}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-slate-500">No allocations found matching your criteria.</p>
          </div>
        )}
      </div>
    </>
  )
})

AllocationAnalysisTab.displayName = 'AllocationAnalysisTab'

export default AllocationAnalysisTab
