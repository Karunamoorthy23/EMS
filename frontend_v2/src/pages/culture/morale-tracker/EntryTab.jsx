import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { getPeerQuestions, saveEntry, getEntry } from '../../../utils/moraleApi.js'
import apiClient from '../../../utils/auth.js'
import { usePermissions } from '../../../context/PermissionContext.jsx'
import { useEmployees } from '../../../context/EmployeeContext.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { getCookie } from '../../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '@constants/constants'

const EntryTab = ({ onNavigateToView, editData }) => {
  const { getAllEmployees } = useEmployees()
  const allEmployeesList = getAllEmployees()
  const { hasPermission } = usePermissions()

  const [briefEmployees, setBriefEmployees] = useState([])
  const [briefEmployeesLoading, setBriefEmployeesLoading] = useState(false)
  useEffect(() => {
    const load = async () => {
      if (briefEmployeesLoading || briefEmployees.length > 0) return
      setBriefEmployeesLoading(true)
      try {
        const res = await apiClient.get('/api/employees/brief')
        setBriefEmployees(res.data.employees || [])
      } catch (err) {
        console.error('Failed to load brief employees:', err)
      } finally {
        setBriefEmployeesLoading(false)
      }
    }
    load()
  }, [briefEmployees.length, briefEmployeesLoading])
  const { user } = useAuth()
  const [hierarchyEmployeeIds, setHierarchyEmployeeIds] = useState(new Set())
  const [projectTeamEmployeeIds, setProjectTeamEmployeeIds] = useState(new Set())
  const [hierarchyLoading, setHierarchyLoading] = useState(false)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const employeeDropdownRef = useRef(null)
  
  // Get current user's employee ID from email
  const getCurrentUserEmployeeId = useMemo(() => {
    if (!user?.email) return null
    const employee = allEmployeesList.find(emp => emp.email === user.email)
    return employee?.id || null
  }, [user?.email, allEmployeesList])
  
  // Extract all employee IDs from hierarchy tree recursively
  const extractEmployeeIdsFromTree = (node) => {
    if (!node) return []
    const ids = [node.id]
    if (node.children && node.children.length > 0) {
      node.children.forEach(child => {
        ids.push(...extractEmployeeIdsFromTree(child))
      })
    }
    return ids
  }
  
  // Fetch current user's hierarchy to get all employees under them
  const fetchUserHierarchy = useCallback(async (employeeId) => {
    if (!employeeId) return
    
    setHierarchyLoading(true)
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch hierarchy employees
      const hierarchyResponse = await fetch(`${baseUrl}/api/employee-tree/employee/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let hierarchyIds = new Set()
      if (hierarchyResponse.ok) {
        const data = await hierarchyResponse.json()
        if (data.success && data.tree) {
          // Extract all employee IDs from the tree (including the root employee)
          const employeeIds = extractEmployeeIdsFromTree(data.tree)
          hierarchyIds = new Set(employeeIds)
          setHierarchyEmployeeIds(hierarchyIds)
        }
      } else {
        console.warn('Failed to fetch user hierarchy')
      }
      
      // Fetch project team employees (employees from projects where user is PM)
      const projectTeamResponse = await fetch(`${baseUrl}/api/employee-tree/project-team-employees/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let projectTeamIds = new Set()
      if (projectTeamResponse.ok) {
        const projectData = await projectTeamResponse.json()
        if (projectData.success && projectData.employee_ids) {
          projectTeamIds = new Set(projectData.employee_ids)
          setProjectTeamEmployeeIds(projectTeamIds)
        }
      } else {
        console.warn('Failed to fetch project team employees')
      }
      
    } catch (err) {
      console.error('Error fetching user hierarchy or project team:', err)
      // If fetch fails, set empty sets (will rely on permission check)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
    } finally {
      setHierarchyLoading(false)
    }
  }, [])
  
  // Check if user has permission to view all employees
  const canViewAllEmployees = hasPermission('culture-morale-view-all')
  
  // Fetch user hierarchy and project team when component mounts or when employee ID changes
  useEffect(() => {
    const employeeId = getCurrentUserEmployeeId
    
    // Only fetch hierarchy and project team if user doesn't have permission to view all employees
    // If they have permission to view all, we don't need to fetch hierarchy/project teams
    if (employeeId && !canViewAllEmployees) {
      fetchUserHierarchy(employeeId)
    }
  }, [getCurrentUserEmployeeId, fetchUserHierarchy, user?.email, canViewAllEmployees])
  
  // Filter employees based on hierarchy and project teams
  const filteredEmployees = useMemo(() => {
    const baseEmployees = briefEmployees.length > 0 ? briefEmployees : allEmployeesList
    // If user has permission to view all employees, return all active employees (including themselves)
    if (canViewAllEmployees) {
      return baseEmployees.filter(emp => 
        (emp.employee_status || emp.status) === 'Active'
      )
    }
    
    // Combine hierarchy and project team employee IDs
    const allowedEmployeeIds = new Set([
      ...hierarchyEmployeeIds,
      ...projectTeamEmployeeIds
    ])
    
    let filtered = baseEmployees

    // Filter to show only employees in current user's hierarchy or project teams
    if (allowedEmployeeIds.size > 0) {
      filtered = filtered.filter(emp => {
        return allowedEmployeeIds.has(emp.id)
      })
    } else {
      // If hierarchy/project teams haven't loaded yet, show empty list (will show loading state)
      filtered = []
    }
    
    // Apply status filter (only active employees) and exclude current user
    return filtered.filter(emp =>
      (emp.employee_status || emp.status) === 'Active' &&
      emp.id !== getCurrentUserEmployeeId
    )
  }, [allEmployeesList, briefEmployees, hierarchyEmployeeIds, projectTeamEmployeeIds, canViewAllEmployees, getCurrentUserEmployeeId])
  
  // Convert filtered employees to the format expected by the component
  const employees = useMemo(() => {
    return filteredEmployees.map(emp => ({
      id: emp.id,
      name: `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
      role: emp.designation || emp.zoho_role || 'N/A',
      department: emp.department || 'N/A'
    }))
  }, [filteredEmployees])
  
  // For dropdown - use all employees if view-all permission, otherwise use filtered
  const allEmployees = useMemo(() => {
    const baseForAll = briefEmployees.length > 0 ? briefEmployees : allEmployeesList
    if (canViewAllEmployees) {
      return baseForAll.filter(emp =>
        (emp.employee_status || emp.status) === 'Active'
      ).map(emp => ({
        id: emp.id,
        first_name: emp.first_name,
        last_name: emp.last_name,
        name: `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
        designation: emp.designation,
        zoho_role: emp.zoho_role,
        department: emp.department
      }))
    }
    return filteredEmployees.map(emp => ({
      id: emp.id,
      first_name: emp.first_name,
      last_name: emp.last_name,
      name: `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
      designation: emp.designation,
      zoho_role: emp.zoho_role,
      department: emp.department
    }))
  }, [allEmployeesList, briefEmployees, filteredEmployees, canViewAllEmployees])
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [periodSearchTerm, setPeriodSearchTerm] = useState('')
  const [showPeriodDropdown, setShowPeriodDropdown] = useState(false)
  const [calendarView, setCalendarView] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() })
  const periodDropdownRef = useRef(null)
  const [questionsLoading, setQuestionsLoading] = useState(true)
  const [moraleScore, setMoraleScore] = useState(null)
  const [engagementScore, setEngagementScore] = useState(null)
  const [enpsScore, setEnpsScore] = useState(null)
  const [assessmentNotes, setAssessmentNotes] = useState('')
  const [sessionNotes, setSessionNotes] = useState('')
  const [oneOnOneOccurred, setOneOnOneOccurred] = useState(false)
  const [skipLevelOccurred, setSkipLevelOccurred] = useState(false)
  
  const [peerQuestions, setPeerQuestions] = useState([])
  const [enabledQuestionIds, setEnabledQuestionIds] = useState([])
  const [peerResponses, setPeerResponses] = useState({})
  
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const errorRef = useRef(null)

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
      // Format label to include month and year (e.g., "November 2025")
      const date = new Date(calendarView.year, month - 1, 1)
      const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      months.push({ 
        value, 
        label, 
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

  // Update calendar view and period search term when selected period changes
  useEffect(() => {
    if (selectedPeriod) {
      const [year, month] = selectedPeriod.split('-')
      setCalendarView({ year: parseInt(year), month: parseInt(month) - 1 })
      
      // Ensure periodSearchTerm always includes year
      const date = new Date(parseInt(year), parseInt(month) - 1, 1)
      const formattedLabel = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      setPeriodSearchTerm(formattedLabel) 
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

  // Note: employees are now filtered from EmployeeContext based on permissions

  // Fetch peer questions and randomize
  useEffect(() => {
    const fetchQuestions = async () => {
      setQuestionsLoading(true)
      try {
        const data = await getPeerQuestions()
        setPeerQuestions(data.questions || [])
        randomizeQuestions(data.questions || [])
      } catch (err) {
        setError('Failed to load questions')
      } finally {
        setQuestionsLoading(false)
      }
    }
    fetchQuestions()
  }, [])

  // Randomize questions: select 3 from 3 different categories
  const randomizeQuestions = (questions) => {
    if (questions.length < 3) return
    
    // Group by category
    const byCategory = {}
    questions.forEach(q => {
      if (!byCategory[q.category_id]) byCategory[q.category_id] = []
      byCategory[q.category_id].push(q)
    })
    
    // Select 3 different categories
    const categories = Object.keys(byCategory)
    if (categories.length < 3) return
    
    const selectedCategories = []
    while (selectedCategories.length < 3 && categories.length > 0) {
      const randomIdx = Math.floor(Math.random() * categories.length)
      selectedCategories.push(categories.splice(randomIdx, 1)[0])
    }
    
    // Select 1 question from each category
    const selected = []
    selectedCategories.forEach(catId => {
      const catQuestions = byCategory[catId]
      const randomQ = catQuestions[Math.floor(Math.random() * catQuestions.length)]
      selected.push(randomQ.question_id)
    })
    
    setEnabledQuestionIds(selected)
    
    // Initialize responses
    const responses = {}
    selected.forEach(qId => {
      const q = questions.find(q => q.question_id === qId)
      if (q) {
        responses[q.question_number] = {
          employee_ids: [],
          who_response: '',
          why_response: ''
        }
      }
    })
    setPeerResponses(responses)
  }

  // Handle editData prop - pre-fill employee and period when navigating from View tab
  useEffect(() => {
    if (editData && editData.employeeId && editData.period) {
      const emp = employees.find(e => e.id === editData.employeeId)
      if (emp) {
        setSelectedEmployeeId(editData.employeeId)
        setSelectedEmployee(emp)
        setEmployeeSearchTerm(emp.name)
      }
      setSelectedPeriod(editData.period)
      // Update period search term
      const [year, month] = editData.period.split('-')
      const date = new Date(parseInt(year), parseInt(month) - 1, 1)
      const formattedLabel = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      setPeriodSearchTerm(formattedLabel)
      // Update calendar view
      setCalendarView({ year: parseInt(year), month: parseInt(month) - 1 })
    }
  }, [editData, employees])
  
  // Load existing entry if employee+period exists
  useEffect(() => {
    if (selectedEmployeeId && selectedPeriod) {
      loadExistingEntry()
    } else {
      // Reset form
      setMoraleScore(null)
      setEngagementScore(null)
      setEnpsScore(null)
      setAssessmentNotes('')
      setSessionNotes('')
      setOneOnOneOccurred(false)
      setSkipLevelOccurred(false)
      setPeerResponses({})
      setEnabledQuestionIds([])
    }
  }, [selectedEmployeeId, selectedPeriod])

  const loadExistingEntry = async () => {
    if (!selectedPeriod) return
    const [year, month] = selectedPeriod.split('-')
    try {
      setLoading(true)
      // Set employee search term if employee is selected
      if (selectedEmployeeId) {
        const emp = employees.find(e => e.id === selectedEmployeeId)
        if (emp) {
          setSelectedEmployee(emp)
          setEmployeeSearchTerm(emp.name)
        }
      }
      
      // Try to find entry by employee+period
      const analytics = await apiClient.get('/api/culture/morale-entries/analytics', {
        params: {
          employee_id: selectedEmployeeId,
          period_month: parseInt(month),
          period_year: parseInt(year)
        }
      })
      
      if (analytics.data.entries && analytics.data.entries.length > 0) {
        const entry = analytics.data.entries[0]
        const entryData = await getEntry(entry.entry_id)
        
        // Populate form
        setMoraleScore(entryData.entry.morale_score)
        setEngagementScore(entryData.entry.engagement_score)
        setEnpsScore(entryData.entry.enps_score)
        setAssessmentNotes(entryData.entry.assessment_notes || '')
        setSessionNotes(entryData.entry.session_notes || '')
        setOneOnOneOccurred(entryData.entry.one_on_one_occurred)
        setSkipLevelOccurred(entryData.entry.skip_level_occurred)
        
        // Populate peer responses and restore enabled question IDs
        if (entryData.peer_response && entryData.peer_response.enabled_questions) {
          const savedPeerResponses = entryData.peer_response.enabled_questions
          setPeerResponses(savedPeerResponses)
          
          // Extract question numbers from saved responses and find their question IDs
          const savedQuestionNumbers = Object.keys(savedPeerResponses)
          const savedQuestionIds = peerQuestions
            .filter(q => savedQuestionNumbers.includes(q.question_number))
            .map(q => q.question_id)
          
          // Restore the exact same enabled questions that were saved
          if (savedQuestionIds.length > 0) {
            setEnabledQuestionIds(savedQuestionIds)
          }
        }
      } else {
        // No existing entry found - randomize questions for new entry
        if (peerQuestions.length > 0) {
          randomizeQuestions(peerQuestions)
        }
      }
    } catch (err) {
      // Entry doesn't exist, that's fine
      console.log('No existing entry found')
    } finally {
      setLoading(false)
    }
  }

  // Handle peer response change
  const handlePeerResponseChange = (questionNumber, field, value) => {
    setPeerResponses(prev => ({
      ...prev,
      [questionNumber]: {
        ...prev[questionNumber],
        [field]: value
      }
    }))
  }

  // Handle employee selection for "Who" field
  const handleEmployeeSelect = (questionNumber, employeeIds) => {
    handlePeerResponseChange(questionNumber, 'employee_ids', employeeIds)
    // If "No one currently" is selected (empty array), set who_response
    // The EmployeeMultiSelect component will display "No one currently" when empty
  }

  // Handle employee dropdown search and selection
  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
  }

  const handleEmployeeSelectMain = (emp) => {
    setSelectedEmployeeId(emp.id)
    setSelectedEmployee(emp)
    setEmployeeSearchTerm(`${emp.first_name} ${emp.last_name}`)
    setShowEmployeeDropdown(false)
  }

  const clearEmployeeSelection = () => {
    setSelectedEmployeeId('')
    setSelectedEmployee(null)
    setEmployeeSearchTerm('')
    setShowEmployeeDropdown(false)
  }

  // Filter employees based on search term for dropdown
  const searchableEmployees = useMemo(() => {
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

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (employeeDropdownRef.current && !employeeDropdownRef.current.contains(event.target)) {
        setShowEmployeeDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Handle submit
  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!selectedEmployeeId) {
      setError('Please select an employee')
      return
    }
    
    if (moraleScore === null || moraleScore === undefined) {
      setError('Please select a Morale score (1-5)')
      return
    }
    
    if (engagementScore === null || engagementScore === undefined) {
      setError('Please select an Engagement score (1-5)')
      return
    }
    
    if (enpsScore === null || enpsScore === undefined) {
      setError('Please select an eNPS score (0-10)')
      return
    }
    
    if (!assessmentNotes.trim()) {
      setError('Assessment notes are required')
      return
    }
    
    // Validate exactly 3 enabled questions have responses
    const enabledQuestions = peerQuestions.filter(q => enabledQuestionIds.includes(q.question_id))
    if (enabledQuestions.length !== 3) {
      setError('Please ensure 3 questions are enabled')
      return
    }
    
    setSaving(true)
    setError(null)
    setSuccess(null)
    
    try {
      // Build peer_responses object with question_number as keys
      const peerResponsesData = {}
      enabledQuestions.forEach(q => {
        const response = peerResponses[q.question_number] || {
          employee_ids: [],
          who_response: '',
          why_response: ''
        }
        peerResponsesData[q.question_number] = response
      })
      
      if (!selectedPeriod) {
        setError('Please select a period')
        setSaving(false)
        return
      }
      const [year, month] = selectedPeriod.split('-')
      
      await saveEntry({
        employee_id: selectedEmployeeId,
        period_month: parseInt(month),
        period_year: parseInt(year),
        morale_score: moraleScore,
        engagement_score: engagementScore,
        enps_score: enpsScore,
        assessment_notes: assessmentNotes,
        session_notes: sessionNotes,
        one_on_one_occurred: oneOnOneOccurred,
        skip_level_occurred: skipLevelOccurred,
        peer_responses: peerResponsesData
      })
      
      setSuccess('Entry saved successfully!')
      
      // Clear success message after 5 seconds
      setTimeout(() => setSuccess(null), 5000)
      
      setTimeout(() => {
        if (onNavigateToView) onNavigateToView()
      }, 1500)
    } catch (err) {
      console.error('Error saving entry:', err)
      const errorMessage = err.response?.data?.error || err.response?.data?.details || err.message || 'Failed to save entry'
      setError(errorMessage)
      // Auto-scroll to error
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 100)
    } finally {
      setSaving(false)
    }
  }

  // Get enabled questions
  const enabledQuestions = useMemo(() => {
    return peerQuestions.filter(q => enabledQuestionIds.includes(q.question_id))
  }, [peerQuestions, enabledQuestionIds])

  // Close period dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (periodDropdownRef.current && !periodDropdownRef.current.contains(event.target)) {
        setShowPeriodDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Auto-scroll to error when it appears
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [error])

  return (
    <div className="space-y-6">
      {error && (
        <div 
          ref={errorRef}
          className="fixed top-4 right-4 z-[9999] bg-white border-2 border-red-300 text-red-700 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 max-w-md"
        >
          <svg className="w-5 h-5 flex-shrink-0 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <span className="text-sm font-medium flex-1">{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-700 flex-shrink-0"
            type="button"
            aria-label="Close error"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
      )}
      
      {success && (
        <div className="fixed top-4 right-4 z-[9999] bg-white border-2 border-green-200 text-green-700 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 max-w-md">
          <svg className="w-5 h-5 flex-shrink-0 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <span className="text-sm font-medium flex-1">{success}</span>
          <button
            onClick={() => setSuccess(null)}
            className="text-green-700 hover:text-green-800 flex-shrink-0"
            type="button"
            aria-label="Close notification"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
      )}
      {/* Loading spinner for questions */}
      {questionsLoading && (
        <div className="text-center py-12">
          <div className="flex items-center justify-center gap-3">
            <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
            <p className="text-slate-600 text-sm">Loading Entries...</p>
          </div>
        </div>
      )}

      {!questionsLoading && (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Employee and Period Selection - Always visible */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-2">
                Employee <span className="text-red-500">*</span>
            </label>
              <div className="relative" ref={employeeDropdownRef}>
                <div className="relative">
                  <input
                    type="text"
                    value={employeeSearchTerm}
                    onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                    onFocus={() => setShowEmployeeDropdown(true)}
                    placeholder="Search employees..."
              required
                    className="block w-full px-3 py-1.5 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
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
                    {hierarchyLoading ? (
                      <div className="px-3 py-4 text-sm text-slate-500 text-center flex items-center justify-left gap-2">
                        <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                        <span>Loading employees...</span>
                      </div>
                    ) : searchableEmployees.length === 0 ? (
                      <div className="px-3 py-4 text-sm text-slate-500 text-center">
                        {canViewAllEmployees
                          ? 'No employees found'
                          : hierarchyEmployeeIds.size === 0 && projectTeamEmployeeIds.size === 0 && getCurrentUserEmployeeId
                          ? 'No employees found in your hierarchy or project teams. You can only record morale entries for employees who report to you or are in your project teams.'
                          : 'No employees found'}
                      </div>
                    ) : (
                      searchableEmployees.map(emp => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => handleEmployeeSelectMain(emp)}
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
                Evaluation Period <span className="text-red-500">*</span>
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
              required
                    className="block w-full px-3 py-1.5 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700 cursor-pointer bg-white"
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
                                ? 'bg-green-700 text-white'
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

          {/* Loading spinner for entry data */}
          {loading && (
            <div className="text-center py-8">
              <div className="flex items-center justify-center gap-3">
                <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                <p className="text-slate-600 text-sm">Loading Entries...</p>
              </div>
            </div>
          )}

          {/* Form Content - Only show when not loading entry data */}
          {!loading && (
            <>
              {/* Core Metrics */}
        <div className={`border border-slate-300 rounded-lg mb-6 ${!selectedEmployeeId ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="bg-green-700 text-white p-4 rounded-t-lg">
            <h3 className="text-sm font-semibold uppercase">Core Metrics</h3>
            </div>
          <div className="p-4 bg-slate-50/50">
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Scores assigned by reviewer based on conversation observations (not employee self-report)
            </p>

            <div className="space-y-4">
              {/* Morale Score */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                <label className="block mb-3">
                  <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide block mb-1">
                    Morale (1-5) <span className="text-red-500">*</span>
                  </span>
                  <span className="text-sm text-slate-600 font-normal normal-case">
                    How energized or drained?
                  </span>
              </label>
            <div>
                  <div className="flex gap-2 mb-2">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setMoraleScore(score)}
                        disabled={!selectedEmployeeId}
                        className={`w-10 h-10 border-2 rounded-lg font-semibold text-sm transition-all duration-200 ${
                          !selectedEmployeeId 
                            ? 'opacity-50 cursor-not-allowed'
                            : moraleScore === score
                            ? 'bg-green-700 text-white border-green-700 shadow-md scale-105'
                            : 'bg-white text-slate-900 border-slate-300 hover:border-green-700 hover:shadow-sm'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 text-[10px] text-slate-500 font-medium">
                    <span className="w-10 text-center">Critical</span>
                    <span className="w-10 text-center">Low</span>
                    <span className="w-10 text-center">Neutral</span>
                    <span className="w-10 text-center">Good</span>
                    <span className="w-10 text-center">Excellent</span>
            </div>
          </div>
        </div>

              {/* Engagement Score */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                <label className="block mb-3">
                  <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide block mb-1">
                    Engagement (1-5) <span className="text-red-500">*</span>
                  </span>
                  <span className="text-sm text-slate-600 font-normal normal-case">
                    How invested in their work?
                  </span>
                </label>
            <div>
                  <div className="flex gap-2 mb-2">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setEngagementScore(score)}
                        disabled={!selectedEmployeeId}
                        className={`w-10 h-10 border-2 rounded-lg font-semibold text-sm transition-all duration-200 ${
                          !selectedEmployeeId 
                            ? 'opacity-50 cursor-not-allowed'
                            : engagementScore === score
                            ? 'bg-green-700 text-white border-green-700 shadow-md scale-105'
                            : 'bg-white text-slate-900 border-slate-300 hover:border-green-700 hover:shadow-sm'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 text-[10px] text-slate-500 font-medium">
                    <span className="w-10 text-center">Critical</span>
                    <span className="w-10 text-center">Low</span>
                    <span className="w-10 text-center">Neutral</span>
                    <span className="w-10 text-center">Good</span>
                    <span className="w-10 text-center">Excellent</span>
                  </div>
                </div>
              </div>

              {/* eNPS Score */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                <label className="block mb-3">
                  <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide block mb-1">
                    eNPS (0-10) <span className="text-red-500">*</span>
                  </span>
                  <span className="text-sm text-slate-600 font-normal normal-case">
                    Would they recommend SquareShift?
                  </span>
              </label>
                <div className="flex gap-1 mb-2 flex-wrap">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                    const getNpsClass = (val) => {
                      if (val <= 6) return 'bg-red-50 hover:bg-red-100'
                      if (val <= 8) return 'bg-yellow-50 hover:bg-yellow-100'
                      return 'bg-green-50 hover:bg-green-100'
                    }
                    return (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setEnpsScore(score)}
                        disabled={!selectedEmployeeId}
                        className={`w-9 h-9 border-2 rounded-md font-semibold text-xs transition-all duration-200 ${
                          !selectedEmployeeId 
                            ? 'opacity-50 cursor-not-allowed'
                            : enpsScore === score
                            ? 'bg-green-700 text-white border-green-700 shadow-md scale-105'
                            : `${getNpsClass(score)} text-slate-900 border-slate-300 hover:border-green-700`
                        }`}
                      >
                        {score}
                      </button>
                    )
                  })}
                </div>
                <div className="flex gap-6 text-[10px] mt-2 font-semibold">
                  <span className="text-red-600">Detractors (0-6)</span>
                  <span className="text-yellow-600">Passives (7-8)</span>
                  <span className="text-green-700">Promoters (9-10)</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Assessment Notes */}
        <div className={`border border-slate-300 rounded-lg mb-6 ${!selectedEmployeeId ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="bg-green-700 text-white p-4 rounded-t-lg">
            <h3 className="text-sm font-semibold uppercase">Reviewer's Assessment Notes</h3>
          </div>
          <div className="p-4">
            <p className="text-sm text-slate-600 mb-3">
              Explain WHY you assigned the scores above. What did you observe?
            </p>
              <textarea
                value={assessmentNotes}
                onChange={(e) => setAssessmentNotes(e.target.value)}
                required
              disabled={!selectedEmployeeId}
                rows="4"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="Example: Employee seemed excited about new project. Energy levels higher than last month..."
              />
            </div>
        </div>

        {/* Session Notes */}
        <div className={`border border-slate-300 rounded-lg mb-6 ${!selectedEmployeeId ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="bg-green-700 text-white p-4 rounded-t-lg">
            <h3 className="text-sm font-semibold uppercase">Session Notes</h3>
          </div>
          <div className="p-4">
            <p className="text-sm text-slate-600 mb-3">
              Catch-all for anything else worth recording
            </p>
              <textarea
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
              disabled={!selectedEmployeeId}
                rows="4"
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              placeholder="Follow-ups, action items, red flags to escalate..."
              />
          </div>
        </div>

        {/* Meeting Compliance */}
        <div className={`border border-slate-300 rounded-lg mb-6 ${!selectedEmployeeId ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="bg-green-700 text-white p-4 rounded-t-lg">
            <h3 className="text-sm font-semibold uppercase">Meeting Compliance</h3>
          </div>
          <div className="p-4 bg-slate-50/50">
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Did the following meetings occur this month?
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className={`bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex items-start gap-3 transition-all duration-200 ${
                !selectedEmployeeId ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-green-700 hover:shadow-md'
              }`}>
              <input
                type="checkbox"
                checked={oneOnOneOccurred}
                onChange={(e) => setOneOnOneOccurred(e.target.checked)}
                  disabled={!selectedEmployeeId}
                  className="w-4 h-4 mt-0.5 text-green-700 border-slate-300 rounded focus:ring-green-700 focus:ring-1 disabled:opacity-50 disabled:cursor-not-allowed"
              />
                <div className="flex-1">
                  <div className="font-semibold text-sm text-slate-900 mb-1">1:1 with Direct Manager</div>
                  <div className="text-xs text-slate-600">Monthly check-in with immediate supervisor</div>
                </div>
            </label>
              <label className={`bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex items-start gap-3 transition-all duration-200 ${
                !selectedEmployeeId ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-green-700 hover:shadow-md'
              }`}>
              <input
                type="checkbox"
                checked={skipLevelOccurred}
                onChange={(e) => setSkipLevelOccurred(e.target.checked)}
                  disabled={!selectedEmployeeId}
                  className="w-4 h-4 mt-0.5 text-green-700 border-slate-300 rounded focus:ring-green-700 focus:ring-1 disabled:opacity-50 disabled:cursor-not-allowed"
              />
                <div className="flex-1">
                  <div className="font-semibold text-sm text-slate-900 mb-1">Skip-Level Meeting</div>
                  <div className="text-xs text-slate-600">Meeting with manager's manager</div>
                </div>
            </label>
            </div>
          </div>
        </div>

        {/* Peer Recognition Questions */}
        <div className={`border border-slate-300 rounded-lg mb-6 ${!selectedEmployeeId ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="bg-green-700 text-white p-4 rounded-t-lg">
            <h3 className="text-sm font-semibold uppercase">Peer Recognition Questions</h3>
          </div>
          <div className="p-4">
            <p className="text-sm text-slate-600 mb-2">
              <strong>12 total questions</strong> across 6 categories. <strong>3 are randomly enabled</strong> per session. Others are disabled and auto-filled as N/A.
            </p>
            <p className="text-xs text-green-700 mb-3 p-2 bg-green-50 rounded-md">
              <strong>Randomization purpose:</strong> Prevents survey fatigue. Over time, all questions get answered.
            </p>
          
          <div className="space-y-4">
            {peerQuestions.map(q => {
              const isEnabled = enabledQuestionIds.includes(q.question_id)
              const response = peerResponses[q.question_number] || { employee_ids: [], who_response: '', why_response: '' }
              const selectedEmployeeIds = response.employee_ids || []
              
              return (
                <div
                  key={q.question_id}
                  className={`p-4 border rounded-lg ${isEnabled ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50'} ${q.is_red_flags ? 'border-red-300 bg-red-50' : ''}`}
                >
                  <div className="flex items-start gap-2 mb-3">
                    <span className="font-semibold text-sm text-slate-900">{q.question_number}:</span>
                    <span className={`flex-1 text-sm ${isEnabled ? 'text-slate-900' : 'text-slate-400'}`}>
                      {q.question_text}
                    </span>
                    {q.is_red_flags && (
                      <span className="px-2 py-1 text-xs font-semibold text-red-700 bg-red-100 rounded">
                        Red Flag
                      </span>
                    )}
                  </div>
                  
                  {isEnabled ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-2">
                          Who (Names) *
                        </label>
                        <EmployeeMultiSelect
                          allEmployees={allEmployees}
                          selectedIds={selectedEmployeeIds}
                          onChange={(ids) => handleEmployeeSelect(q.question_number, ids)}
                          questionNumber={q.question_number}
                          disabled={!selectedEmployeeId}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-2">
                          Why *
                        </label>
                        <textarea
                          value={response.why_response || ''}
                          onChange={(e) => handlePeerResponseChange(q.question_number, 'why_response', e.target.value)}
                          required
                          disabled={!selectedEmployeeId}
                          rows="3"
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          placeholder="Explain why..."
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-slate-400 text-sm">N/A (Not enabled this period)</div>
                  )}
                </div>
              )
            })}
          </div>
          </div>
        </div>

              {/* Error/Success Messages - Removed inline messages, using fixed position notifications below */}

              {/* Submit Button */}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    randomizeQuestions(peerQuestions)
                    setSuccess(null)
                    setError(null)
                  }}
                  className="px-6 py-1.5 bg-white text-sm text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                  </svg>
                  Reset & Re-randomize
                </button>
                <button
                  type="submit"
                  disabled={saving || loading || !selectedEmployeeId || moraleScore === null || engagementScore === null || enpsScore === null}
                  className="px-4 py-1.5 bg-green-700 text-white text-sm rounded-lg hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {saving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                      Saving...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                      </svg>
                      Save Entry
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </div>
  )
}

// Employee Multi-Select Component
const EmployeeMultiSelect = ({ allEmployees, selectedIds, onChange, questionNumber, disabled = false }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef(null)

  const filteredEmployees = useMemo(() => {
    if (!searchTerm.trim()) return allEmployees.slice(0, 50)
    const term = searchTerm.toLowerCase()
    return allEmployees.filter(emp => 
      `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(term) ||
      emp.email?.toLowerCase().includes(term) ||
      emp.designation?.toLowerCase().includes(term)
    ).slice(0, 50)
  }, [allEmployees, searchTerm])

  const selectedEmployees = useMemo(() => {
    return allEmployees.filter(emp => selectedIds.includes(emp.id))
  }, [allEmployees, selectedIds])

  const toggleEmployee = (empId) => {
    if (selectedIds.includes(empId)) {
      onChange(selectedIds.filter(id => id !== empId))
    } else {
      onChange([...selectedIds, empId])
    }
  }

  const handleNoOneCurrently = () => {
    onChange([])
    setIsOpen(false)
    // Set who_response to "No one currently" when this option is selected
    // This will be handled by the parent component's handleEmployeeSelect
  }

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={dropdownRef}>
      <div
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full px-3 py-2 border border-slate-300 rounded-lg min-h-[42px] flex items-center flex-wrap gap-2 ${
          disabled 
            ? 'opacity-50 cursor-not-allowed bg-slate-50' 
            : 'cursor-pointer focus:ring-2 focus:ring-green-700 focus:border-green-700'
        }`}
      >
        {selectedIds.length === 0 ? (
          <span className="text-slate-600 font-medium">No one currently</span>
        ) : selectedEmployees.length > 0 ? (
          selectedEmployees.map(emp => (
            <span
              key={emp.id}
              className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded text-sm"
            >
              {`${emp.first_name} ${emp.last_name}`}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleEmployee(emp.id)
                }}
                className="text-green-700 hover:text-green-800"
              >
                ×
              </button>
            </span>
          ))
        ) : (
          <span className="text-slate-400">Select employees...</span>
        )}
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-60 overflow-auto">
          <div className="p-2 border-b border-slate-200">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search employees..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-green-700"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <button
            type="button"
            onClick={handleNoOneCurrently}
            className="w-full text-left px-4 py-2 hover:bg-slate-50 focus:bg-slate-50 border-b border-slate-200"
          >
            <span className="font-medium text-slate-700">No one currently</span>
          </button>
          <div className="max-h-48 overflow-auto">
            {filteredEmployees.map(emp => {
              const isSelected = selectedIds.includes(emp.id)
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => toggleEmployee(emp.id)}
                  className={`w-full text-left px-4 py-2 hover:bg-slate-50 focus:bg-slate-50 ${
                    isSelected ? 'bg-green-50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}}
                      className="w-4 h-4 text-green-700 border-slate-300 rounded focus:ring-green-700"
                    />
                    <div>
                      <div className="font-medium">{`${emp.first_name} ${emp.last_name}`}</div>
                      <div className="text-xs text-slate-500">{emp.designation || emp.department}</div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default EntryTab


