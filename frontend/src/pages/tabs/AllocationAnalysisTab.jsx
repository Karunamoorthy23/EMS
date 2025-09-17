import React, { useState, useEffect, memo, useMemo } from 'react'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../../utils/constants.js'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js'
import { Bar, Doughnut } from 'react-chartjs-2'

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
)

const AllocationAnalysisTab = memo(({ 
  employees, 
  weeklyAllocations, 
  projects, 
  searchTerm, 
  filters, 
  isAuthenticated 
}) => {
  // Time period state
  const [timePeriod, setTimePeriod] = useState('30_days')
  const [customDateRange, setCustomDateRange] = useState({
    start: '',
    end: ''
  })

  // Time period options
  const timePeriodOptions = [
    { value: '30_days', label: 'Last 30 Days' },
    { value: 'quarter', label: 'Current Quarter' },
    { value: '6_months', label: 'Last 6 Months' },
    { value: 'ytd', label: 'Year to Date' },
    { value: 'custom', label: 'Custom Range' }
  ]

  // Get date range based on selected time period
  const getDateRange = () => {
    const now = new Date()
    const startOfYear = new Date(now.getFullYear(), 0, 1)
    
    switch (timePeriod) {
      case '30_days':
        const thirtyDaysAgo = new Date(now)
        thirtyDaysAgo.setDate(now.getDate() - 30)
        return { start: thirtyDaysAgo, end: now }
      
      case 'quarter':
        const currentQuarter = Math.floor(now.getMonth() / 3)
        const quarterStart = new Date(now.getFullYear(), currentQuarter * 3, 1)
        return { start: quarterStart, end: now }
      
      case '6_months':
        const sixMonthsAgo = new Date(now)
        sixMonthsAgo.setMonth(now.getMonth() - 6)
        return { start: sixMonthsAgo, end: now }
      
      case 'ytd':
        return { start: startOfYear, end: now }
      
      case 'custom':
        return {
          start: customDateRange.start ? new Date(customDateRange.start) : null,
          end: customDateRange.end ? new Date(customDateRange.end) : null
        }
      
      default:
        return { start: thirtyDaysAgo, end: now }
    }
  }

  // Filter allocations based on time period and other filters
  const filteredAllocations = useMemo(() => {
    const { start, end } = getDateRange()
    
    return weeklyAllocations.filter(allocation => {
      // Add safety checks for allocation data
      if (!allocation || !allocation.employee_id || !allocation.project_id) return false
      
      try {
        const employee = employees.find(emp => emp.id === allocation.employee_id)
        const project = projects.find(proj => proj.id === allocation.project_id)
        
        if (!employee || !project) return false
        
        // Time period filter
        if (start && end) {
          const allocationStart = new Date(allocation.start_date)
          const allocationEnd = allocation.end_date ? new Date(allocation.end_date) : new Date()
          
          // Check if allocation overlaps with the selected time period
          if (allocationEnd < start || allocationStart > end) return false
        }
        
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
  }, [weeklyAllocations, employees, projects, searchTerm, filters, timePeriod, customDateRange])

  // Calculate key metrics
  const analyticsMetrics = useMemo(() => {
    if (!filteredAllocations.length || !employees.length) {
      return {
        overallUtilization: 0,
        billableUtilization: 0,
        overAllocatedCount: 0,
        benchCapacityPercentage: 0,
        totalEmployees: employees.length,
        activeAllocations: 0
      }
    }

    // Group allocations by employee
    const employeeAllocations = {}
    filteredAllocations.forEach(allocation => {
      if (!employeeAllocations[allocation.employee_id]) {
        employeeAllocations[allocation.employee_id] = []
      }
      employeeAllocations[allocation.employee_id].push(allocation)
    })

    // Calculate metrics
    let totalAllocationPercentage = 0
    let totalBillableAllocationPercentage = 0
    let overAllocatedCount = 0
    let employeesWithAllocations = 0
    let totalBillableAllocations = 0

    Object.entries(employeeAllocations).forEach(([employeeId, allocations]) => {
      const employee = employees.find(emp => emp.id === parseInt(employeeId))
      if (!employee) return

      employeesWithAllocations++
      
      // Calculate total allocation for this employee
      const totalAllocation = allocations.reduce((sum, alloc) => {
        if (alloc.status === 'Active') {
          return sum + (alloc.allocation_percentage || 0)
        }
        return sum
      }, 0)

      totalAllocationPercentage += totalAllocation

      // Calculate billable allocation
      const billableAllocation = allocations.reduce((sum, alloc) => {
        if (alloc.status === 'Active' && alloc.billable) {
          return sum + (alloc.allocation_percentage || 0)
        }
        return sum
      }, 0)

      totalBillableAllocationPercentage += billableAllocation
      if (allocations.some(alloc => alloc.billable)) {
        totalBillableAllocations++
      }

      // Check for over-allocation
      if (totalAllocation > 100) {
        overAllocatedCount++
      }
    })

    const totalEmployees = employees.length
    const activeAllocations = filteredAllocations.filter(alloc => alloc.status === 'Active').length
    const employeesWithNoAllocations = totalEmployees - employeesWithAllocations

    return {
      overallUtilization: employeesWithAllocations > 0 ? (totalAllocationPercentage / employeesWithAllocations) : 0,
      billableUtilization: employeesWithAllocations > 0 ? (totalBillableAllocationPercentage / employeesWithAllocations) : 0,
      overAllocatedCount,
      benchCapacityPercentage: totalEmployees > 0 ? (employeesWithNoAllocations / totalEmployees) * 100 : 0,
      totalEmployees,
      activeAllocations,
      employeesWithAllocations
    }
  }, [filteredAllocations, employees])

  // Calculate department utilization
  const departmentUtilization = useMemo(() => {
    const deptStats = {}
    
    employees.forEach(employee => {
      const dept = employee.department || 'Unknown'
      if (!deptStats[dept]) {
        deptStats[dept] = {
          totalEmployees: 0,
          totalAllocation: 0,
          employeesWithAllocations: 0
        }
      }
      deptStats[dept].totalEmployees++
    })

    filteredAllocations.forEach(allocation => {
      const employee = employees.find(emp => emp.id === allocation.employee_id)
      if (!employee) return
      
      const dept = employee.department || 'Unknown'
      if (allocation.status === 'Active') {
        deptStats[dept].totalAllocation += allocation.allocation_percentage || 0
        deptStats[dept].employeesWithAllocations++
      }
    })

    return Object.entries(deptStats).map(([dept, stats]) => ({
      department: dept,
      utilization: stats.employeesWithAllocations > 0 ? (stats.totalAllocation / stats.employeesWithAllocations) : 0,
      totalEmployees: stats.totalEmployees,
      employeesWithAllocations: stats.employeesWithAllocations
    })).sort((a, b) => b.utilization - a.utilization)
  }, [filteredAllocations, employees])

  // Calculate allocation distribution
  const allocationDistribution = useMemo(() => {
    const buckets = {
      '0-25%': 0,
      '26-50%': 0,
      '51-75%': 0,
      '76-100%': 0,
      'Over 100%': 0
    }

    const employeeAllocations = {}
    filteredAllocations.forEach(allocation => {
      if (!employeeAllocations[allocation.employee_id]) {
        employeeAllocations[allocation.employee_id] = []
      }
      employeeAllocations[allocation.employee_id].push(allocation)
    })

    Object.entries(employeeAllocations).forEach(([employeeId, allocations]) => {
      const totalAllocation = allocations.reduce((sum, alloc) => {
        if (alloc.status === 'Active') {
          return sum + (alloc.allocation_percentage || 0)
        }
        return sum
      }, 0)

      if (totalAllocation <= 25) buckets['0-25%']++
      else if (totalAllocation <= 50) buckets['26-50%']++
      else if (totalAllocation <= 75) buckets['51-75%']++
      else if (totalAllocation <= 100) buckets['76-100%']++
      else buckets['Over 100%']++
    })

    return buckets
  }, [filteredAllocations])


  // Chart data for department utilization
  const departmentChartData = {
    labels: departmentUtilization.map(dept => dept.department),
    datasets: [
      {
        label: 'Utilization %',
        data: departmentUtilization.map(dept => dept.utilization),
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(139, 92, 246, 0.8)',
          'rgba(236, 72, 153, 0.8)',
        ],
        borderColor: [
          'rgba(59, 130, 246, 1)',
          'rgba(16, 185, 129, 1)',
          'rgba(245, 158, 11, 1)',
          'rgba(239, 68, 68, 1)',
          'rgba(139, 92, 246, 1)',
          'rgba(236, 72, 153, 1)',
        ],
        borderWidth: 1,
      },
    ],
  }

  // Chart data for allocation distribution
  const distributionChartData = {
    labels: Object.keys(allocationDistribution),
    datasets: [
      {
        data: Object.values(allocationDistribution),
        backgroundColor: [
          'rgba(34, 197, 94, 0.8)',
          'rgba(59, 130, 246, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(139, 92, 246, 0.8)',
        ],
        borderColor: [
          'rgba(34, 197, 94, 1)',
          'rgba(59, 130, 246, 1)',
          'rgba(245, 158, 11, 1)',
          'rgba(239, 68, 68, 1)',
          'rgba(139, 92, 246, 1)',
        ],
        borderWidth: 1,
      },
    ],
  }

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
      },
      title: {
        display: true,
        text: 'Department Utilization',
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          callback: function(value) {
            return value + '%'
          }
        }
      },
    },
  }

  const distributionChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
      },
      title: {
        display: true,
        text: 'Allocation Distribution',
      },
    },
  }

  // Export function
  const handleExport = () => {
    const exportData = {
      metrics: analyticsMetrics,
      departmentUtilization,
      allocationDistribution,
      timePeriod,
      generatedAt: new Date().toISOString()
    }
    
    const dataStr = JSON.stringify(exportData, null, 2)
    const dataBlob = new Blob([dataStr], { type: 'application/json' })
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = `allocation-analytics-${new Date().toISOString().split('T')[0]}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      {/* Header with Time Period Selector */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Allocation Analytics Dashboard</h2>
            <p className="text-sm text-slate-600 mt-1">Comprehensive analysis of resource allocation patterns and efficiency metrics</p>
          </div>
          <div className="flex gap-3 items-center">
            {/* Time Period Selector */}
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-700">Time Period:</label>
              <select
                value={timePeriod}
                onChange={(e) => setTimePeriod(e.target.value)}
                className="px-3 py-1 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {timePeriodOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Custom Date Range */}
            {timePeriod === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customDateRange.start}
                  onChange={(e) => setCustomDateRange(prev => ({ ...prev, start: e.target.value }))}
                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={customDateRange.end}
                  onChange={(e) => setCustomDateRange(prev => ({ ...prev, end: e.target.value }))}
                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                />
              </div>
            )}
            
            <button
              onClick={handleExport}
              className="bg-blue-600 text-white border border-slate-300 px-4 py-2 text-sm font-medium rounded-lg hover:bg-blue-700"
            >
              Export Analytics
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Content */}
      <div className="p-6 space-y-6">
        {/* Executive Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Overall Utilization</p>
                <p className="text-2xl font-semibold text-slate-900">{analyticsMetrics.overallUtilization.toFixed(1)}%</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Billable Utilization</p>
                <p className="text-2xl font-semibold text-slate-900">{analyticsMetrics.billableUtilization.toFixed(1)}%</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Over-allocated Resources</p>
                <p className="text-2xl font-semibold text-slate-900">{analyticsMetrics.overAllocatedCount}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Bench Capacity</p>
                <p className="text-2xl font-semibold text-slate-900">{analyticsMetrics.benchCapacityPercentage.toFixed(1)}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Department Utilization Chart */}
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Utilization by Department</h3>
            <div className="h-80">
              <Bar data={departmentChartData} options={chartOptions} />
            </div>
          </div>

          {/* Allocation Distribution Chart */}
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Allocation Distribution</h3>
            <div className="h-80">
              <Doughnut data={distributionChartData} options={distributionChartOptions} />
            </div>
          </div>
        </div>

        {/* Additional Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <h4 className="text-sm font-medium text-slate-600 mb-2">Total Employees</h4>
            <p className="text-3xl font-bold text-slate-900">{analyticsMetrics.totalEmployees}</p>
            <p className="text-sm text-slate-500 mt-1">{analyticsMetrics.employeesWithAllocations} with allocations</p>
          </div>
          
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <h4 className="text-sm font-medium text-slate-600 mb-2">Active Allocations</h4>
            <p className="text-3xl font-bold text-slate-900">{analyticsMetrics.activeAllocations}</p>
            <p className="text-sm text-slate-500 mt-1">Currently active</p>
          </div>
          
          <div className="bg-white p-6 rounded-lg border border-slate-200">
            <h4 className="text-sm font-medium text-slate-600 mb-2">Time Period</h4>
            <p className="text-lg font-semibold text-slate-900">
              {timePeriodOptions.find(opt => opt.value === timePeriod)?.label}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {filteredAllocations.length} allocations found
            </p>
          </div>
        </div>

        {/* Department Details Table */}
        {departmentUtilization.length > 0 && (
          <div className="bg-white rounded-lg border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">Department Breakdown</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Department</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Utilization</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Total Employees</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">With Allocations</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Bench</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {departmentUtilization.map((dept, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-900">{dept.department}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="w-20 bg-slate-200 rounded-full h-2 mr-3">
                            <div 
                              className={`h-2 rounded-full ${
                                dept.utilization <= 25 ? 'bg-green-500' :
                                dept.utilization <= 75 ? 'bg-yellow-500' :
                                dept.utilization <= 100 ? 'bg-orange-500' : 'bg-red-500'
                              }`}
                              style={{ width: `${Math.min(dept.utilization, 100)}%` }}
                            ></div>
                          </div>
                          <span className="text-sm text-slate-600">{dept.utilization.toFixed(1)}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                        {dept.totalEmployees}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                        {dept.employeesWithAllocations}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                        {dept.totalEmployees - dept.employeesWithAllocations}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  )
})

AllocationAnalysisTab.displayName = 'AllocationAnalysisTab'

export default AllocationAnalysisTab
