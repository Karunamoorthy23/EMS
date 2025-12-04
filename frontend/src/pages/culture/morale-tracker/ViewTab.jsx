import React, { useState, useEffect, useMemo, useRef } from 'react'
import { getAccessibleEmployees, getEmployeeHistory, getPeerQuestions } from '../../../utils/moraleApi.js'
import LoadingSpinner from '../../../components/LoadingSpinner.jsx'

const ViewTab = () => {
  const [employees, setEmployees] = useState([])
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [periodSearchTerm, setPeriodSearchTerm] = useState('')
  const [showPeriodDropdown, setShowPeriodDropdown] = useState(false)
  const [calendarView, setCalendarView] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() })
  const periodDropdownRef = useRef(null)
  const [historyData, setHistoryData] = useState(null)
  const [peerQuestions, setPeerQuestions] = useState([])
  const [peerCategories, setPeerCategories] = useState([])
  const [loading, setLoading] = useState(false)
  const [employeesLoading, setEmployeesLoading] = useState(true)
  const [error, setError] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const employeeDropdownRef = useRef(null)

  // Fetch accessible employees and peer questions on mount
  useEffect(() => {
    const fetchData = async () => {
      setEmployeesLoading(true)
      try {
        const [employeesData, questionsData] = await Promise.all([
          getAccessibleEmployees(),
          getPeerQuestions()
        ])
        setEmployees(employeesData)
        setPeerQuestions(questionsData.questions || [])
        setPeerCategories(questionsData.categories || [])
      } catch (err) {
        setError('Failed to load data')
        console.error(err)
      } finally {
        setEmployeesLoading(false)
      }
    }
    fetchData()
  }, [])

  // Update search term when employee is selected
  useEffect(() => {
    if (selectedEmployee) {
      setEmployeeSearchTerm(selectedEmployee.name)
    } else if (!selectedEmployeeId) {
      setEmployeeSearchTerm('')
    }
  }, [selectedEmployee, selectedEmployeeId])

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

  // Set default period to current month
  useEffect(() => {
    if (!selectedPeriod) {
      const now = new Date()
      const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      setSelectedPeriod(defaultPeriod)
      const period = availablePeriods.find(p => p.value === defaultPeriod)
      if (period) {
        setPeriodSearchTerm(period.label)
      }
      setCalendarView({ year: now.getFullYear(), month: now.getMonth() })
    }
  }, [selectedPeriod, availablePeriods])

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
    const now = new Date()
    const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    setSelectedPeriod(defaultPeriod)
    const period = availablePeriods.find(p => p.value === defaultPeriod)
    if (period) {
      setPeriodSearchTerm(period.label)
    }
    setCalendarView({ year: now.getFullYear(), month: now.getMonth() })
    setShowPeriodDropdown(false)
  }

  // Fetch history when employee or period changes
  useEffect(() => {
    if (selectedEmployeeId && selectedPeriod) {
      fetchHistory()
    }
  }, [selectedEmployeeId, selectedPeriod])

  const fetchHistory = async () => {
    if (!selectedEmployeeId || !selectedPeriod) return
    const [year, month] = selectedPeriod.split('-')
    
    setLoading(true)
    setError(null)
    try {
      const data = await getEmployeeHistory(selectedEmployeeId, parseInt(month), parseInt(year))
      setHistoryData(data)
    } catch (err) {
      setError('Failed to load history')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  // Filter employees for search
  const filteredEmployees = useMemo(() => {
    if (!employeeSearchTerm.trim()) return employees
    const term = employeeSearchTerm.toLowerCase()
    return employees.filter(emp => 
      emp.name.toLowerCase().includes(term) ||
      emp.role?.toLowerCase().includes(term) ||
      emp.department?.toLowerCase().includes(term)
    )
  }, [employees, employeeSearchTerm])

  // Handle employee search change
  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
    if (!value.trim()) {
      setSelectedEmployeeId('')
      setSelectedEmployee(null)
    }
  }

  // Handle employee selection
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

  // Get score color
  const getScoreColor = (score, maxScore) => {
    if (maxScore === 5) {
      if (score >= 4) return 'text-green-600 bg-green-50'
      if (score === 3) return 'text-yellow-600 bg-yellow-50'
      return 'text-red-600 bg-red-50'
    }
    if (maxScore === 10) {
      if (score >= 9) return 'text-green-600 bg-green-50'
      if (score >= 7) return 'text-yellow-600 bg-yellow-50'
      return 'text-red-600 bg-red-50'
    }
    return 'text-slate-600 bg-slate-50'
  }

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

  return (
    <div className="space-y-6">
      {/* Employee Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
            Select Employee
          </label>
          <div className="relative" ref={employeeDropdownRef}>
            <div className="relative">
              <input
                type="text"
                value={employeeSearchTerm}
                onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                onFocus={() => setShowEmployeeDropdown(true)}
                placeholder="Search employees..."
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
                {employeesLoading ? (
                  <div className="px-3 py-4 text-sm text-slate-500 text-center flex items-center justify-left gap-2">
                    <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                    <span>Loading employees...</span>
                  </div>
                ) : filteredEmployees.length === 0 ? (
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
                placeholder="Select period..."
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
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && <LoadingSpinner message="Loading history..." fullScreen={false} />}

      {/* History Table */}
      {!loading && historyData && historyData.history && (
        <div className="space-y-6">
          {/* Core Metrics Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Core Metrics (4-Month View)</h3>
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Metric</th>
                    {historyData.history.map((item, idx) => {
                      const isCurrent = idx === 0
                      return (
                        <th key={idx} className={`px-4 py-3 text-center text-xs font-medium text-slate-500 uppercase ${isCurrent ? 'bg-green-100' : ''}`}>
                          {new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                      Morale<br/>
                      <span className="text-xs font-normal text-slate-500">1-5 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.morale_score, 5)}`}>
                            {item.entry.morale_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                      Engagement<br/>
                      <span className="text-xs font-normal text-slate-500">1-5 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.engagement_score, 5)}`}>
                            {item.entry.engagement_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                      eNPS<br/>
                      <span className="text-xs font-normal text-slate-500">0-10 scale</span>
                    </td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {item.entry ? (
                          <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full font-bold text-sm ${getScoreColor(item.entry.enps_score, 10)}`}>
                            {item.entry.enps_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">1:1 with Manager</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {item.entry ? (
                          <span className={`inline-block px-2 py-1 text-xs font-semibold rounded ${item.entry.one_on_one_occurred ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {item.entry.one_on_one_occurred ? 'Yes' : 'No'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">Skip-Level Meeting</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-center">
                        {item.entry ? (
                          <span className={`inline-block px-2 py-1 text-xs font-semibold rounded ${item.entry.skip_level_occurred ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                            {item.entry.skip_level_occurred ? 'Yes' : 'No'}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes Table */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Reviewer Notes & Session Notes</h3>
            </div>
            <div className="overflow-x-auto bg-white">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase" style={{ width: '180px' }}>Notes Type</th>
                    {historyData.history.map((item, idx) => {
                      const isCurrent = idx === 0
                      return (
                        <th key={idx} className={`px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase ${isCurrent ? 'bg-green-100' : ''}`}>
                          {new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">Assessment</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-sm text-slate-700">
                        {item.entry?.assessment_notes || <span className="text-slate-400">—</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-900">Session Notes</td>
                    {historyData.history.map((item, idx) => (
                      <td key={idx} className="px-4 py-3 text-sm text-slate-700">
                        {item.entry?.session_notes || <span className="text-slate-400">—</span>}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Peer Recognition Questions */}
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-4">
              <h3 className="text-sm font-semibold uppercase">Peer Recognition Questions</h3>
            </div>
            <div className="p-4 bg-white">
              <p className="text-sm text-slate-600 mb-4">
                All 12 questions across 6 categories. Only 3 are asked per session (others show N/A).
              </p>
              
              {peerCategories.map(category => {
                const categoryQuestions = peerQuestions.filter(q => q.category_id === category.category_id)
                const isRedFlagCategory = categoryQuestions.some(q => q.is_red_flags)
                
                return (
                  <div key={category.category_id} className={`mb-4 border rounded-lg overflow-hidden ${isRedFlagCategory ? 'border-red-300' : 'border-slate-200'}`}>
                    <div className={`px-4 py-2 text-xs font-semibold uppercase ${isRedFlagCategory ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-600'}`}>
                      Category {category.category_id}: {category.category_name}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase" style={{ width: '280px' }}>Question</th>
                            {historyData.history.map((item, idx) => {
                              const isCurrent = idx === 0
                              return (
                                <th key={idx} className={`px-4 py-2 text-left text-xs font-medium text-slate-500 uppercase ${isCurrent ? 'bg-green-100' : ''}`}>
                                  {new Date(item.period_year, item.period_month - 1).toLocaleString('default', { month: 'short', year: 'numeric' })}
                                </th>
                              )
                            })}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {categoryQuestions.map(question => {
                            const responseData = historyData.history.map(item => {
                              const peerResponse = item.peer_response
                              if (!peerResponse || !peerResponse.enabled_questions) return null
                              const qResponse = peerResponse.enabled_questions[question.question_number]
                              return qResponse || null
                            })
                            
                            return (
                              <tr key={question.question_id} className={question.is_red_flags ? 'bg-red-50' : ''}>
                                <td className="px-4 py-3 text-sm font-medium text-slate-900">
                                  <strong>{question.question_number}:</strong> {question.question_text}
                                </td>
                                {responseData.map((response, idx) => (
                                  <td key={idx} className="px-4 py-3 text-sm text-slate-700">
                                    {response ? (
                                      <div>
                                        <div className="font-medium text-green-700 mb-1">
                                          <strong>Who:</strong> {response.who_response || (response.employee_ids && response.employee_ids.length > 0 ? 'Selected employees' : 'No one currently')}
                                        </div>
                                        <div className="text-xs text-slate-600">
                                          <strong>Why:</strong> {response.why_response || '—'}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">N/A</span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && !historyData && selectedEmployeeId && (
        <div className="border border-slate-300 rounded-lg overflow-hidden">
          <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-4">
            <h3 className="text-sm font-semibold uppercase">History</h3>
          </div>
          <div className="bg-white p-8 text-center">
            <p className="text-slate-500">No history data available for this employee and period.</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default ViewTab


