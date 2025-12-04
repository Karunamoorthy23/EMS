import React, { useState, useEffect, useMemo, useRef } from 'react'
import { getAccessibleEmployees, getAnalytics, exportToCSV } from '../../../utils/moraleApi.js'
import LoadingSpinner from '../../../components/LoadingSpinner.jsx'

const AnalyticsTab = ({ onNavigateToView }) => {
  const [employees, setEmployees] = useState([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const employeeDropdownRef = useRef(null)
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [periodSearchTerm, setPeriodSearchTerm] = useState('')
  const [showPeriodDropdown, setShowPeriodDropdown] = useState(false)
  const [calendarView, setCalendarView] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() })
  const periodDropdownRef = useRef(null)
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState(null)

  // Fetch accessible employees
  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const data = await getAccessibleEmployees()
        setEmployees(data)
      } catch (err) {
        setError('Failed to load employees')
      }
    }
    fetchEmployees()
  }, [])

  // Generate list of periods (last 24 months)
  const availablePeriods = useMemo(() => {
    const periods = []
    const now = new Date()
    for (let i = 0; i < 24; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const year = date.getFullYear()
      const month = date.getMonth() + 1
      const monthStr = String(month).padStart(2, '0')
      const value = `${year}-${monthStr}`
      const monthName = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      periods.push({ value, label: monthName, year, month })
    }
    return periods
  }, [])

  // Generate calendar months for the current view year
  const calendarMonths = useMemo(() => {
    const months = []
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    for (let i = 0; i < 12; i++) {
      const month = i + 1
      const monthStr = String(month).padStart(2, '0')
      const value = `${calendarView.year}-${monthStr}`
      const isSelected = selectedPeriod === value
      const isCurrentMonth = calendarView.year === new Date().getFullYear() && month === new Date().getMonth() + 1
      months.push({ 
        value, 
        label: monthNames[i], 
        month, 
        year: calendarView.year,
        isSelected,
        isCurrentMonth
      })
    }
    return months
  }, [calendarView.year, selectedPeriod])

  // Navigate calendar year
  const navigateCalendarYear = (direction) => {
    setCalendarView(prev => ({
      ...prev,
      year: prev.year + direction
    }))
  }

  // Update calendar view when selected period changes
  useEffect(() => {
    if (selectedPeriod) {
      const [year, month] = selectedPeriod.split('-')
      setCalendarView({ year: parseInt(year), month: parseInt(month) - 1 })
    }
  }, [selectedPeriod])

  const handlePeriodSelect = (period) => {
    setSelectedPeriod(period.value)
    setPeriodSearchTerm(period.label)
    setShowPeriodDropdown(false)
    if (period.year) {
      setCalendarView({ year: period.year, month: period.month - 1 })
    }
  }

  const handlePeriodInputClick = () => {
    setShowPeriodDropdown(true)
  }

  const clearPeriodSelection = () => {
    setSelectedPeriod('')
    setPeriodSearchTerm('')
    setShowPeriodDropdown(false)
  }

  // Fetch analytics when filters change
  useEffect(() => {
    if (employees.length > 0) {
      fetchAnalytics()
    }
  }, [selectedEmployeeId, selectedPeriod])

  const fetchAnalytics = async () => {
    setLoading(true)
    setError(null)
    try {
      const filters = {}
      if (selectedEmployeeId) filters.employee_id = selectedEmployeeId
      if (selectedPeriod) {
        const [year, month] = selectedPeriod.split('-')
        filters.period_month = parseInt(month)
        filters.period_year = parseInt(year)
      }
      
      const data = await getAnalytics(filters)
      setAnalytics(data)
    } catch (err) {
      setError('Failed to load analytics')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const filters = {}
      if (selectedEmployeeId) filters.employee_id = selectedEmployeeId
      if (selectedPeriod) {
        const [year, month] = selectedPeriod.split('-')
        filters.period_month = parseInt(month)
        filters.period_year = parseInt(year)
      }
      
      const data = await exportToCSV(filters)
      
      // Create blob and download
      const blob = new Blob([data.csv_data], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = data.filename || 'morale_export.csv'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError('Failed to export data')
      console.error(err)
    } finally {
      setExporting(false)
    }
  }

  // Handle employee search and selection
  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
    if (!value.trim()) {
      setSelectedEmployeeId('')
      setSelectedEmployee(null)
    }
  }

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

  // Filter employees based on search term
  const filteredEmployees = useMemo(() => {
    if (!employeeSearchTerm.trim()) {
      return employees
    }
    const term = employeeSearchTerm.toLowerCase()
    return employees.filter(emp => 
      emp.name.toLowerCase().includes(term) ||
      emp.role?.toLowerCase().includes(term) ||
      emp.department?.toLowerCase().includes(term)
    )
  }, [employees, employeeSearchTerm])

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (employeeDropdownRef.current && !employeeDropdownRef.current.contains(event.target)) {
        setShowEmployeeDropdown(false)
      }
      if (periodDropdownRef.current && !periodDropdownRef.current.contains(event.target)) {
        setShowPeriodDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const getScoreColor = (score, maxScore) => {
    if (maxScore === 5) {
      if (score >= 4) return 'text-green-600'
      if (score === 3) return 'text-yellow-600'
      return 'text-red-600'
    }
    if (maxScore === 10) {
      if (score >= 9) return 'text-green-600'
      if (score >= 7) return 'text-yellow-600'
      return 'text-red-600'
    }
    return 'text-slate-600'
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Filters</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
              Employee
            </label>
            <div className="relative" ref={employeeDropdownRef}>
              <div className="relative">
                <input
                  type="text"
                  value={employeeSearchTerm}
                  onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                  onFocus={() => setShowEmployeeDropdown(true)}
                  placeholder="All Employees"
                  className="block w-full px-3 py-1.5 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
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
                  <button
                    type="button"
                    onClick={() => {
                      clearEmployeeSelection()
                      setShowEmployeeDropdown(false)
                    }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none font-medium text-slate-700"
                  >
                    All Employees
                  </button>
                  {filteredEmployees.length === 0 ? (
                    <div className="px-3 py-4 text-sm text-slate-500 text-center">
                      No employees found
                    </div>
                  ) : (
                    filteredEmployees.map(emp => (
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

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
              Evaluation Period
            </label>
            <div className="relative" ref={periodDropdownRef}>
              <div className="relative">
                <input
                  type="text"
                  value={periodSearchTerm}
                  readOnly
                  onClick={handlePeriodInputClick}
                  onFocus={() => setShowPeriodDropdown(true)}
                  placeholder="All Periods"
                  className="block w-full px-3 py-1.5 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500 cursor-pointer bg-white"
                />
                {periodSearchTerm && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      clearPeriodSelection()
                    }}
                    className="absolute inset-y-0 right-6 flex items-center text-slate-400 hover:text-slate-600"
                    type="button"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowPeriodDropdown(!showPeriodDropdown)
                  }}
                  className="absolute inset-y-0 right-0 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                  style={{ paddingRight: '6px' }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                </button>
              </div>
              
              {/* Calendar Dropdown */}
              {showPeriodDropdown && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-md shadow-lg">
                  <div className="p-3">
                    <button
                      type="button"
                      onClick={() => {
                        clearPeriodSelection()
                        setShowPeriodDropdown(false)
                      }}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none font-medium text-slate-700 border-b border-slate-200 mb-2"
                    >
                      All Periods
                    </button>
                    {/* Year Navigation */}
                    <div className="flex items-center justify-between mb-3">
                      <button
                        onClick={() => navigateCalendarYear(-1)}
                        className="p-1 hover:bg-slate-100 rounded transition-colors"
                        type="button"
                      >
                        <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
                        </svg>
                      </button>
                      <div className="font-semibold text-sm text-slate-900">{calendarView.year}</div>
                      <button
                        onClick={() => navigateCalendarYear(1)}
                        className="p-1 hover:bg-slate-100 rounded transition-colors"
                        type="button"
                      >
                        <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                        </svg>
                      </button>
                    </div>
                    
                    {/* Month Grid */}
                    <div className="grid grid-cols-3 gap-2">
                      {calendarMonths.map(month => (
                        <button
                          key={month.value}
                          onClick={() => handlePeriodSelect(month)}
                          className={`px-3 py-2 text-xs font-medium rounded-md transition-colors ${
                            month.isSelected
                              ? 'bg-green-600 text-white'
                              : month.isCurrentMonth
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {month.label.substring(0, 3)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-end">
            <button
              onClick={handleExport}
              disabled={exporting}
              className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && <LoadingSpinner message="Loading analytics..." fullScreen={false} />}

      {/* Stats Grid */}
      {!loading && analytics && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
              <div className="text-3xl font-bold text-slate-900">{analytics.total_entries || 0}</div>
              <div className="text-xs uppercase text-slate-600 mt-1">Total Entries</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
              <div className={`text-3xl font-bold ${getScoreColor(analytics.avg_morale || 0, 5)}`}>
                {analytics.avg_morale ? analytics.avg_morale.toFixed(2) : '0.00'}
              </div>
              <div className="text-xs uppercase text-slate-600 mt-1">Avg Morale</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
              <div className={`text-3xl font-bold ${getScoreColor(analytics.avg_engagement || 0, 5)}`}>
                {analytics.avg_engagement ? analytics.avg_engagement.toFixed(2) : '0.00'}
              </div>
              <div className="text-xs uppercase text-slate-600 mt-1">Avg Engagement</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-5 text-center">
              <div className={`text-3xl font-bold ${getScoreColor(analytics.avg_enps || 0, 10)}`}>
                {analytics.avg_enps ? analytics.avg_enps.toFixed(2) : '0.00'}
              </div>
              <div className="text-xs uppercase text-slate-600 mt-1">Avg eNPS</div>
            </div>
          </div>

          {/* Entries Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900">All Entries</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Employee</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Period</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Morale</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Engagement</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">eNPS</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">1:1</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase">Skip-Level</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Notes Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analytics.entries && analytics.entries.length > 0 ? (
                    analytics.entries.map((entry, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 cursor-pointer" onClick={() => {
                        if (onNavigateToView) {
                          // Navigate to view tab with this employee selected
                          onNavigateToView()
                        }
                      }}>
                        <td className="px-4 py-3 text-sm text-slate-900">{entry.employee_name}</td>
                        <td className="px-4 py-3 text-sm text-center text-slate-700">
                          {new Date(entry.period_year, entry.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-semibold text-sm ${getScoreColor(entry.morale_score, 5)} bg-slate-50`}>
                            {entry.morale_score}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-semibold text-sm ${getScoreColor(entry.engagement_score, 5)} bg-slate-50`}>
                            {entry.engagement_score}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-semibold text-sm ${getScoreColor(entry.enps_score, 10)} bg-slate-50`}>
                            {entry.enps_score}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-sm ${entry.one_on_one_occurred ? 'text-green-600' : 'text-slate-400'}`}>
                            {entry.one_on_one_occurred ? '✓' : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-sm ${entry.skip_level_occurred ? 'text-green-600' : 'text-slate-400'}`}>
                            {entry.skip_level_occurred ? '✓' : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-600">{entry.assessment_notes || '—'}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" className="px-4 py-8 text-center text-slate-500">
                        No entries found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Empty State */}
      {!loading && !analytics && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <p className="text-slate-500">No analytics data available.</p>
        </div>
      )}
    </div>
  )
}

export default AnalyticsTab


