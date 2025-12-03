import React, { useState, useEffect, useMemo } from 'react'
import apiClient from '../../../../utils/auth.js'

const AnalyticsTab = ({ onNavigateToView }) => {
  const [allAnalyticsData, setAllAnalyticsData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exporting, setExporting] = useState(false)
  const [filters, setFilters] = useState({
    name: '',
    department: '',
    talent_segment: ''
  })
  const [departments, setDepartments] = useState([])
  
  // Load all analytics data once on mount
  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true)
      setError(null)
      
      try {
        const response = await apiClient.get('/api/culture/performance-evaluations/analytics')
        setAllAnalyticsData(response.data)
      } catch (err) {
        console.error('Error loading analytics:', err)
        setError(err.response?.data?.error || 'Failed to load analytics')
      } finally {
        setLoading(false)
      }
    }
    loadAnalytics()
  }, [])
  
  // Update departments list when analytics data changes
  useEffect(() => {
    if (allAnalyticsData?.evaluations) {
      const depts = [...new Set(allAnalyticsData.evaluations.map(e => e.employee_department).filter(Boolean))].sort()
      setDepartments(depts)
    }
  }, [allAnalyticsData])
  
  // Filter analytics data client-side
  const analyticsData = useMemo(() => {
    if (!allAnalyticsData) return null
    
    // Preserve the original total_employees count (all accessible employees)
    const originalTotalEmployees = allAnalyticsData.statistics?.total_employees || 0
    
    let filteredEvaluations = [...allAnalyticsData.evaluations]
    
    // Apply name filter
    if (filters.name) {
      const searchLower = filters.name.toLowerCase()
      filteredEvaluations = filteredEvaluations.filter(e => 
        e.employee_name?.toLowerCase().includes(searchLower) ||
        e.employee_role?.toLowerCase().includes(searchLower)
      )
    }
    
    // Apply department filter
    if (filters.department) {
      filteredEvaluations = filteredEvaluations.filter(e => 
        e.employee_department === filters.department
      )
    }
    
    // Apply talent segment filter
    if (filters.talent_segment) {
      filteredEvaluations = filteredEvaluations.filter(e => 
        e.talent_segment === filters.talent_segment
      )
    }
    
    // Recalculate statistics based on filtered data
    // Keep original total_employees (all accessible employees), not just filtered evaluations
    const evaluated = filteredEvaluations.filter(e => e.overall_score !== null).length
    const stars = filteredEvaluations.filter(e => e.talent_segment === 'Star').length
    const highPotential = filteredEvaluations.filter(e => e.talent_segment === 'High Potential').length
    const completionPercentage = originalTotalEmployees > 0 ? Math.round((evaluated / originalTotalEmployees) * 100) : 0
    
    return {
      ...allAnalyticsData,
      evaluations: filteredEvaluations,
      statistics: {
        total_employees: originalTotalEmployees, // Keep original count of all accessible employees
        evaluated,
        stars,
        high_potential: highPotential,
        completion_percentage: completionPercentage
      }
    }
  }, [allAnalyticsData, filters])
  
  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }
  
  const clearFilters = () => {
    setFilters({
      name: '',
      department: '',
      talent_segment: ''
    })
  }
  
  const exportToCSV = async () => {
    setExporting(true)
    setError(null)
    
    try {
      // Use filters for export API call
      const params = {}
      if (filters.name) params.name = filters.name
      if (filters.department) params.department = filters.department
      if (filters.talent_segment) params.talent_segment = filters.talent_segment
      
      const response = await apiClient.get('/api/culture/performance-evaluations/export', {
        params,
        responseType: 'blob'
      })
      
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `performance_evaluations_export_${new Date().toISOString().split('T')[0]}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (err) {
      console.error('Error exporting:', err)
      setError('Failed to export data')
    } finally {
      setExporting(false)
    }
  }
  
  const getTalentBadgeClass = (segment) => {
    switch (segment) {
      case 'Star': return 'bg-yellow-100 text-yellow-800'
      case 'High Potential': return 'bg-blue-100 text-blue-800'
      case 'Core': return 'bg-green-100 text-green-800'
      case 'Development Zone': return 'bg-red-100 text-red-800'
      default: return 'bg-slate-100 text-slate-800'
    }
  }
  
  const getScoreColor = (score) => {
    if (score === null || score === undefined) return 'text-slate-400'
    if (score >= 4.5) return 'text-yellow-600 font-semibold'
    if (score >= 3.8) return 'text-blue-600 font-semibold'
    if (score >= 3.0) return 'text-green-600 font-semibold'
    return 'text-red-600 font-semibold'
  }
  
  const formatMonthYear = (month, year) => {
    if (!month || !year) return '—'
    const date = new Date(year, month - 1, 1)
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  }
  
  const hasActiveFilters = Object.values(filters).some(v => v !== '')
  
  return (
    <div>
      {/* Statistics Cards */}
      {analyticsData?.statistics && (
        <div className="grid grid-cols-5 gap-4 mb-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
            <div className="text-3xl font-bold text-slate-900 mb-1">
              {analyticsData.statistics.total_employees}
            </div>
            <div className="text-xs uppercase text-slate-600">Total Employees</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
            <div className="text-3xl font-bold text-slate-900 mb-1">
              {analyticsData.statistics.evaluated}
            </div>
            <div className="text-xs uppercase text-slate-600">Evaluated</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
            <div className="text-3xl font-bold text-yellow-600 mb-1">
              {analyticsData.statistics.stars}
            </div>
            <div className="text-xs uppercase text-slate-600">Stars (≥4.5)</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
            <div className="text-3xl font-bold text-blue-600 mb-1">
              {analyticsData.statistics.high_potential}
            </div>
            <div className="text-xs uppercase text-slate-600">High Potential</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
            <div className="text-3xl font-bold text-green-600 mb-1">
              {analyticsData.statistics.completion_percentage}%
            </div>
            <div className="text-xs uppercase text-slate-600">Completion</div>
          </div>
        </div>
      )}
      
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 mb-6">
        <div className="flex gap-3 items-end flex-wrap">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
              Search by Name
            </label>
            <input
              type="text"
              value={filters.name}
              onChange={(e) => handleFilterChange('name', e.target.value)}
              placeholder="Search by name or role..."
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
            />
          </div>
          <div className="min-w-[150px]">
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
              Department
            </label>
            <select
              value={filters.department}
              onChange={(e) => handleFilterChange('department', e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 text-sm rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              <option value="">All Departments</option>
              {departments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>
          <div className="min-w-[150px]">
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
              Talent Segment
            </label>
            <select
              value={filters.talent_segment}
              onChange={(e) => handleFilterChange('talent_segment', e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
            >
              <option value="">All Segments</option>
              <option value="Star">Star</option>
              <option value="High Potential">High Potential</option>
              <option value="Core">Core</option>
              <option value="Development Zone">Development Zone</option>
            </select>
          </div>
          <div className="flex gap-2">
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="px-4 py-1 bg-slate-100 text-slate-700 text-sm rounded-lg hover:bg-slate-200 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
                Clear Filters
              </button>
            )}
            <button
              onClick={exportToCSV}
              disabled={exporting}
              className="px-4 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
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
          </div>
        </div>
      </div>
      
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
          {error}
        </div>
      )}
      
      {loading && (
        <div className="text-center py-12">
          <div className="flex items-center justify-center gap-3">
            <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
            <p className="text-slate-600 text-sm">Loading analytics...</p>
          </div>
        </div>
      )}
      
      {!loading && analyticsData && (
        <>
          {analyticsData.evaluations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-16 text-center">
              <svg className="w-16 h-16 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">No Evaluations Found</h3>
              <p className="text-slate-600">
                {hasActiveFilters 
                  ? 'No evaluations match your current filters. Try adjusting your search criteria.'
                  : 'No evaluations have been created yet.'}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-green-600 text-white">
                  <tr>
                    <th className="text-left p-3 text-xs font-semibold uppercase">Employee</th>
                    <th className="text-left p-3 text-xs font-semibold uppercase">Department</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Overall</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Segment</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Role</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Values</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">DNA</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Leadership</th>
                    <th className="text-center p-3 text-xs font-semibold uppercase">Last Eval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analyticsData.evaluations.map((evaluation) => (
                    <tr
                      key={evaluation.evaluation_id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{evaluation.employee_name}</div>
                        <div className="text-xs text-slate-500">{evaluation.employee_role}</div>
                      </td>
                      <td className="p-3 text-slate-700">{evaluation.employee_department}</td>
                      <td className="p-3 text-center">
                        <span className={getScoreColor(evaluation.overall_score)}>
                          {evaluation.overall_score !== null ? evaluation.overall_score.toFixed(2) : '—'}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {evaluation.talent_segment && (
                          <span className={`px-2 py-1 rounded text-xs font-semibold ${getTalentBadgeClass(evaluation.talent_segment)}`}>
                            {evaluation.talent_segment}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center text-slate-700">
                        {evaluation.role_effectiveness_score !== null ? evaluation.role_effectiveness_score.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-center text-slate-700">
                        {evaluation.values_score !== null ? evaluation.values_score.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-center text-slate-700">
                        {evaluation.dna_score !== null ? evaluation.dna_score.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-center text-slate-700">
                        {evaluation.leadership_score !== null ? evaluation.leadership_score.toFixed(2) : '—'}
                      </td>
                      <td className="p-3 text-center text-slate-600 text-sm">
                        {formatMonthYear(evaluation.period_month, evaluation.period_year)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AnalyticsTab

